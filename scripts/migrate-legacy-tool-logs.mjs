#!/usr/bin/env node
/**
 * Offline migration tool for pre-1.4.3 historical DSH session logs containing
 * non-`ignorable` `agent-bridge/tool` (or `plugin:agent-bridge/tool`) records.
 *
 * Background:
 *   DSH v4 persistence replay fails closed on any unknown session event that
 *   lacks `ignorable: true` or omits the `plugin:` namespace prefix.
 *   This script upgrades those records in-place to:
 *     `{ ...record, type: 'plugin:agent-bridge/tool', ignorable: true }`
 *   preserving `seq`, `time`, and `data` intact (monotonic `seq` & UI tool
 *   rows remain 100% preserved).
 *
 * Supports both:
 *   - DSH v4 concatenated checksummed Zstandard logs (`*.jsonl.zstd`)
 *     (strictly preserves Frame 0 single-line header & leaves untouched frames
 *      byte-identical; refuses torn/corrupt logs safely)
 *   - Plain uncompressed JSONL session logs (`*.jsonl`)
 *
 * Usage:
 *   node scripts/migrate-legacy-tool-logs.mjs                      # dry-run across $DSH_HOME
 *   node scripts/migrate-legacy-tool-logs.mjs --apply              # migrate with .bak backups
 *   node scripts/migrate-legacy-tool-logs.mjs --dsh-home ~/.dsh    # custom DSH_HOME
 *   node scripts/migrate-legacy-tool-logs.mjs --path <file-or-dir> # specific file/directory
 *   node scripts/migrate-legacy-tool-logs.mjs --apply --no-backup  # skip .bak files
 *   node scripts/migrate-legacy-tool-logs.mjs --json               # JSON output
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

export const ZSTD_MAGIC = 0xfd2fb528;
export const LEGACY_TOOL_TYPE = 'agent-bridge/tool';
export const MODERN_TOOL_TYPE = 'plugin:agent-bridge/tool';

const HAS_ZSTD = typeof zlib.zstdDecompressSync === 'function' && typeof zlib.zstdCompressSync === 'function';
const ZSTD_UNAVAILABLE = 'Zstandard log migration requires Node.js >=22.15 with built-in zlib Zstd support.';

export function compressZstdChecksummedFrame(input) {
  if (!HAS_ZSTD) throw new Error(ZSTD_UNAVAILABLE);
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return zlib.zstdCompressSync(buf, {
    params: {
      [zlib.constants.ZSTD_c_checksumFlag]: 1,
    },
  });
}

/**
 * RFC 8878 structural frame scanner matching DSH v4's concatenated Zstd
 * session log container. Never guesses frame boundaries via naive magic search.
 */
export function scanZstdFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (offset < buffer.length) {
    const start = offset;
    if (buffer.length - offset < 4) {
      return { frames, tornStart: start };
    }
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`corrupt Zstandard session log: invalid frame magic at byte ${offset}`);
    }
    offset += 4;
    if (offset === buffer.length) {
      return { frames, tornStart: start };
    }
    const descriptor = buffer.readUInt8(offset);
    offset += 1;
    if ((descriptor & 0x18) !== 0) {
      throw new Error(`corrupt Zstandard session log: reserved frame-header bit at byte ${offset - 1}`);
    }
    const contentSizeFlag = descriptor >>> 6;
    const singleSegment = (descriptor & 0x20) !== 0;
    const checksum = (descriptor & 0x04) !== 0;
    const dictionaryFlag = descriptor & 0x03;
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag;
    const contentSizeBytes = contentSizeFlag === 0
      ? (singleSegment ? 1 : 0)
      : (1 << contentSizeFlag);
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes;
    if (buffer.length - offset < remainingHeaderBytes) {
      return { frames, tornStart: start };
    }
    offset += remainingHeaderBytes;

    for (;;) {
      if (buffer.length - offset < 3) {
        return { frames, tornStart: start };
      }
      const blockHeader = buffer.readUIntLE(offset, 3);
      offset += 3;
      const lastBlock = (blockHeader & 1) !== 0;
      const blockType = (blockHeader >>> 1) & 3;
      const blockSize = blockHeader >>> 3;
      if (blockType === 3) {
        throw new Error(`corrupt Zstandard session log: reserved block type at byte ${offset - 3}`);
      }
      const payloadBytes = blockType === 1 ? 1 : blockSize;
      if (buffer.length - offset < payloadBytes) {
        return { frames, tornStart: start };
      }
      offset += payloadBytes;
      if (lastBlock) break;
    }

    if (checksum) {
      if (buffer.length - offset < 4) {
        return { frames, tornStart: start };
      }
      offset += 4;
    }
    frames.push({ start, end: offset });
  }
  return { frames, tornStart: undefined };
}

/**
 * Inspect and upgrade a single JSONL line if it is a pre-1.4.3 non-ignorable
 * `agent-bridge/tool` or `plugin:agent-bridge/tool` record.
 */
export function transformSessionLine(rawLine) {
  if (!rawLine || !rawLine.includes(LEGACY_TOOL_TYPE)) {
    return { changed: false, line: rawLine, reason: null };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawLine);
  } catch {
    return { changed: false, line: rawLine, reason: null };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { changed: false, line: rawLine, reason: null };
  }

  if (parsed.type === LEGACY_TOOL_TYPE) {
    const upgraded = {
      ...parsed,
      type: MODERN_TOOL_TYPE,
      ignorable: true,
    };
    return {
      changed: true,
      line: JSON.stringify(upgraded),
      reason: 'upgraded_legacy_type',
    };
  }

  if (parsed.type === MODERN_TOOL_TYPE && parsed.ignorable !== true) {
    const fixed = {
      ...parsed,
      ignorable: true,
    };
    return {
      changed: true,
      line: JSON.stringify(fixed),
      reason: 'added_ignorable_flag',
    };
  }

  return { changed: false, line: rawLine, reason: null };
}

function splitJsonlPreserveEnding(text) {
  const hasTrailingNewline = text.endsWith('\n');
  const body = hasTrailingNewline ? text.slice(0, -1) : text;
  const lines = body.length === 0 ? [] : body.split('\n');
  return { lines, hasTrailingNewline };
}

function joinJsonlPreserveEnding(lines, hasTrailingNewline) {
  if (lines.length === 0) return '';
  return lines.join('\n') + (hasTrailingNewline ? '\n' : '');
}

function formatBackupStamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    date.getFullYear() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    '-' +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

function atomicWriteBuffer(targetPath, dataBuffer, { createBackup = true } = {}) {
  let backupPath = null;
  if (createBackup && fs.existsSync(targetPath)) {
    backupPath = `${targetPath}.bak.${formatBackupStamp()}`;
    let suffix = 0;
    while (fs.existsSync(backupPath)) {
      suffix += 1;
      backupPath = `${targetPath}.bak.${formatBackupStamp()}.${suffix}`;
    }
    fs.copyFileSync(targetPath, backupPath);
  }
  const tmpPath = `${targetPath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  try {
    fs.writeFileSync(tmpPath, dataBuffer);
    try {
      fs.renameSync(tmpPath, targetPath);
    } catch {
      fs.writeFileSync(targetPath, dataBuffer);
      try { fs.unlinkSync(tmpPath); } catch {}
    }
  } catch (err) {
    try { fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
  return backupPath;
}

/**
 * Analyze (and optionally migrate) a single DSH session log file (`.jsonl` or `.jsonl.zstd`).
 */
export function migrateSessionLogFile(filePath, { apply = false, backup = true } = {}) {
  const absPath = path.resolve(filePath);
  const lower = absPath.toLowerCase();
  const isZstd = lower.endsWith('.jsonl.zstd');
  const isPlain = lower.endsWith('.jsonl');
  if (!isZstd && !isPlain) {
    return {
      filePath: absPath,
      format: 'unknown',
      status: 'skipped_unsupported',
      totalLines: 0,
      migratedRecords: 0,
      upgradedLegacyType: 0,
      addedIgnorableFlag: 0,
      backupPath: null,
    };
  }

  if (isZstd) {
    if (!HAS_ZSTD) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_unsupported',
        error: ZSTD_UNAVAILABLE,
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }
    const rawBuf = fs.readFileSync(absPath);
    if (rawBuf.length === 0) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_empty',
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }

    let scanned;
    try {
      scanned = scanZstdFrames(rawBuf);
    } catch (err) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_corrupt',
        error: err?.message || String(err),
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }

    if (scanned.frames.length === 0) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_empty',
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }

    if (scanned.tornStart !== undefined) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_torn',
        error: `检测到未完整落盘的尾部 Zstd 帧（byte ${scanned.tornStart}），已跳过以防破坏正在写入的会话日志`,
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }

    // Validate Frame 0 strict single-line header invariant
    let headerPlain;
    try {
      headerPlain = zlib.zstdDecompressSync(rawBuf.subarray(scanned.frames[0].start, scanned.frames[0].end));
    } catch (err) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_corrupt',
        error: `首帧解压失败：${err?.message || err}`,
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }
    if (headerPlain.length === 0 || headerPlain.indexOf(10) !== headerPlain.length - 1) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'skipped_corrupt',
        error: '首帧不满足 DSH v4 单行头记录约束，已跳过',
        totalLines: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }

    let totalLines = 1;
    let migratedRecords = 0;
    let upgradedLegacyType = 0;
    let addedIgnorableFlag = 0;
    let modifiedFrameCount = 0;
    const outputFrames = [rawBuf.subarray(scanned.frames[0].start, scanned.frames[0].end)];

    for (let i = 1; i < scanned.frames.length; i++) {
      const frame = scanned.frames[i];
      const rawFrame = rawBuf.subarray(frame.start, frame.end);
      let plainText;
      try {
        plainText = zlib.zstdDecompressSync(rawFrame).toString('utf8');
      } catch (err) {
        return {
          filePath: absPath,
          format: 'zstd',
          status: 'skipped_corrupt',
          error: `第 ${i} 帧解压失败：${err?.message || err}`,
          totalLines,
          migratedRecords: 0,
          upgradedLegacyType: 0,
          addedIgnorableFlag: 0,
          backupPath: null,
        };
      }

      const { lines, hasTrailingNewline } = splitJsonlPreserveEnding(plainText);
      totalLines += lines.length;
      let frameChanged = false;
      const nextLines = new Array(lines.length);
      for (let j = 0; j < lines.length; j++) {
        const res = transformSessionLine(lines[j]);
        nextLines[j] = res.line;
        if (res.changed) {
          frameChanged = true;
          migratedRecords += 1;
          if (res.reason === 'upgraded_legacy_type') upgradedLegacyType += 1;
          else if (res.reason === 'added_ignorable_flag') addedIgnorableFlag += 1;
        }
      }

      if (!frameChanged) {
        outputFrames.push(rawFrame);
      } else {
        modifiedFrameCount += 1;
        const rebuiltText = joinJsonlPreserveEnding(nextLines, hasTrailingNewline);
        outputFrames.push(compressZstdChecksummedFrame(Buffer.from(rebuiltText, 'utf8')));
      }
    }

    if (migratedRecords === 0) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'clean',
        totalLines,
        totalFrames: scanned.frames.length,
        modifiedFrames: 0,
        migratedRecords: 0,
        upgradedLegacyType: 0,
        addedIgnorableFlag: 0,
        backupPath: null,
      };
    }

    if (!apply) {
      return {
        filePath: absPath,
        format: 'zstd',
        status: 'needs_migration',
        totalLines,
        totalFrames: scanned.frames.length,
        modifiedFrames: modifiedFrameCount,
        migratedRecords,
        upgradedLegacyType,
        addedIgnorableFlag,
        backupPath: null,
      };
    }

    const assembled = Buffer.concat(outputFrames);
    // Round-trip verification before committing to disk
    const verified = scanZstdFrames(assembled);
    if (verified.tornStart !== undefined || verified.frames.length !== scanned.frames.length) {
      throw new Error(`回写前自检失败（帧数不匹配）：${absPath}`);
    }
    let verifiedLines = 0;
    for (let i = 0; i < verified.frames.length; i++) {
      const f = verified.frames[i];
      const dec = zlib.zstdDecompressSync(assembled.subarray(f.start, f.end));
      if (i === 0 && (dec.length === 0 || dec.indexOf(10) !== dec.length - 1)) {
        throw new Error(`回写前自检失败（首帧头破坏）：${absPath}`);
      }
      const { lines } = splitJsonlPreserveEnding(dec.toString('utf8'));
      verifiedLines += lines.length;
      for (const l of lines) {
        if (transformSessionLine(l).changed) {
          throw new Error(`回写前自检失败（仍残留未迁移记录）：${absPath}`);
        }
      }
    }
    if (verifiedLines !== totalLines) {
      throw new Error(`回写前自检失败（行数不一致 ${verifiedLines} !== ${totalLines}）：${absPath}`);
    }

    const backupPath = atomicWriteBuffer(absPath, assembled, { createBackup: backup });
    return {
      filePath: absPath,
      format: 'zstd',
      status: 'migrated',
      totalLines,
      totalFrames: scanned.frames.length,
      modifiedFrames: modifiedFrameCount,
      migratedRecords,
      upgradedLegacyType,
      addedIgnorableFlag,
      backupPath,
    };
  }

  // Plain uncompressed `.jsonl`
  const rawText = fs.readFileSync(absPath, 'utf8');
  if (!rawText) {
    return {
      filePath: absPath,
      format: 'jsonl',
      status: 'skipped_empty',
      totalLines: 0,
      migratedRecords: 0,
      upgradedLegacyType: 0,
      addedIgnorableFlag: 0,
      backupPath: null,
    };
  }
  const { lines, hasTrailingNewline } = splitJsonlPreserveEnding(rawText);
  let migratedRecords = 0;
  let upgradedLegacyType = 0;
  let addedIgnorableFlag = 0;
  const nextLines = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const res = transformSessionLine(lines[i]);
    nextLines[i] = res.line;
    if (res.changed) {
      migratedRecords += 1;
      if (res.reason === 'upgraded_legacy_type') upgradedLegacyType += 1;
      else if (res.reason === 'added_ignorable_flag') addedIgnorableFlag += 1;
    }
  }

  if (migratedRecords === 0) {
    return {
      filePath: absPath,
      format: 'jsonl',
      status: 'clean',
      totalLines: lines.length,
      migratedRecords: 0,
      upgradedLegacyType: 0,
      addedIgnorableFlag: 0,
      backupPath: null,
    };
  }

  if (!apply) {
    return {
      filePath: absPath,
      format: 'jsonl',
      status: 'needs_migration',
      totalLines: lines.length,
      migratedRecords,
      upgradedLegacyType,
      addedIgnorableFlag,
      backupPath: null,
    };
  }

  const rebuilt = joinJsonlPreserveEnding(nextLines, hasTrailingNewline);
  const verifiedSplit = splitJsonlPreserveEnding(rebuilt);
  if (verifiedSplit.lines.length !== lines.length) {
    throw new Error(`回写前自检失败（行数不一致）：${absPath}`);
  }
  for (const l of verifiedSplit.lines) {
    if (transformSessionLine(l).changed) {
      throw new Error(`回写前自检失败（仍残留未迁移记录）：${absPath}`);
    }
  }

  const backupPath = atomicWriteBuffer(absPath, Buffer.from(rebuilt, 'utf8'), { createBackup: backup });
  return {
    filePath: absPath,
    format: 'jsonl',
    status: 'migrated',
    totalLines: lines.length,
    migratedRecords,
    upgradedLegacyType,
    addedIgnorableFlag,
    backupPath,
  };
}

function isSessionLogFilename(name) {
  if (!name || name.includes('.bak.') || name.includes('.tmp.')) return false;
  const lower = name.toLowerCase();
  return lower.endsWith('.jsonl.zstd') || lower.endsWith('.jsonl');
}

function walkForLogs(dirPath, out, maxDepth = 6, depth = 0) {
  if (depth > maxDepth || !fs.existsSync(dirPath)) return;
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    const full = path.join(dirPath, ent.name);
    if (ent.isDirectory()) {
      walkForLogs(full, out, maxDepth, depth + 1);
    } else if (ent.isFile() && isSessionLogFilename(ent.name)) {
      out.push(full);
    }
  }
}

export function discoverSessionLogFiles({ dshHome = '', explicitPaths = [] } = {}) {
  const found = [];
  if (Array.isArray(explicitPaths) && explicitPaths.length > 0) {
    for (const p of explicitPaths) {
      const resolved = path.resolve(p);
      if (!fs.existsSync(resolved)) continue;
      const st = fs.statSync(resolved);
      if (st.isFile()) {
        if (isSessionLogFilename(path.basename(resolved))) found.push(resolved);
      } else if (st.isDirectory()) {
        walkForLogs(resolved, found);
      }
    }
    return [...new Set(found)].sort();
  }

  const root = path.resolve(dshHome || process.env.DSH_HOME || path.join(os.homedir(), '.dsh'));
  walkForLogs(path.join(root, 'sessions'), found);
  const profilesDir = path.join(root, 'profiles');
  if (fs.existsSync(profilesDir)) {
    try {
      for (const ent of fs.readdirSync(profilesDir, { withFileTypes: true })) {
        if (ent.isDirectory()) {
          walkForLogs(path.join(profilesDir, ent.name, 'sessions'), found);
        }
      }
    } catch {}
  }
  return [...new Set(found)].sort();
}

export function runMigration({ dshHome = '', explicitPaths = [], apply = false, backup = true } = {}) {
  const files = discoverSessionLogFiles({ dshHome, explicitPaths });
  const results = [];
  let scannedFiles = 0;
  let filesNeedingMigration = 0;
  let migratedFiles = 0;
  let totalMigratedRecords = 0;
  let skippedFiles = 0;

  for (const file of files) {
    scannedFiles += 1;
    const res = migrateSessionLogFile(file, { apply, backup });
    results.push(res);
    if (res.status === 'needs_migration') {
      filesNeedingMigration += 1;
      totalMigratedRecords += res.migratedRecords;
    } else if (res.status === 'migrated') {
      migratedFiles += 1;
      totalMigratedRecords += res.migratedRecords;
    } else if (res.status.startsWith('skipped_')) {
      skippedFiles += 1;
    }
  }

  return {
    ok: true,
    mode: apply ? 'apply' : 'dry-run',
    scannedFiles,
    filesNeedingMigration,
    migratedFiles,
    skippedFiles,
    totalMigratedRecords,
    results,
  };
}

function parseCliArgs(argv) {
  const opts = {
    apply: false,
    backup: true,
    json: false,
    help: false,
    dshHome: '',
    explicitPaths: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--apply') opts.apply = true;
    else if (arg === '--no-backup') opts.backup = false;
    else if (arg === '--json') opts.json = true;
    else if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--dsh-home' && argv[i + 1]) opts.dshHome = argv[++i];
    else if ((arg === '--path' || arg === '--dir') && argv[i + 1]) opts.explicitPaths.push(argv[++i]);
    else if (!arg.startsWith('-')) opts.explicitPaths.push(arg);
  }
  return opts;
}

function printHelp() {
  console.log([
    'Usage: node scripts/migrate-legacy-tool-logs.mjs [options]',
    '',
    'Offline migration utility for pre-1.4.3 DSH session logs containing',
    'non-ignorable `agent-bridge/tool` records (supports `.jsonl.zstd` & `.jsonl`).',
    ZSTD_UNAVAILABLE,
    '',
    'Options:',
    '  --apply            Apply changes in-place (default is dry-run)',
    '  --no-backup        Skip creating `.bak.<timestamp>` sibling backups on --apply',
    '  --dsh-home <dir>   Override DSH home directory (defaults to $DSH_HOME or ~/.dsh)',
    '  --path <path>      Target a specific log file or directory (repeatable)',
    '  --json             Output full machine-readable JSON report',
    '  -h, --help         Show this help message',
  ].join('\n'));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  const summary = runMigration(opts);
  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`[migrate-legacy-tool-logs] mode=${summary.mode} scanned=${summary.scannedFiles} affected=${opts.apply ? summary.migratedFiles : summary.filesNeedingMigration} records=${summary.totalMigratedRecords} skipped=${summary.skippedFiles}`);
    for (const r of summary.results) {
      if (r.status === 'clean') continue;
      const extra = r.error
        ? ` (${r.error})`
        : (r.migratedRecords > 0 ? ` (${r.migratedRecords} records${r.backupPath ? `, backup=${path.basename(r.backupPath)}` : ''})` : '');
      console.log(`  [${r.status}] ${r.filePath}${extra}`);
    }
    if (!opts.apply && summary.filesNeedingMigration > 0) {
      console.log('\nDry-run only. Re-run with `--apply` to migrate these files safely (with automatic `.bak.*` backups).');
    }
  }
}
