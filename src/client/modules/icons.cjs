"use strict";

const jsx = require("react/jsx-runtime");
let UiPrimitives = null;
try {
  UiPrimitives = require("@deepseek-ai/dsh-client-ui-primitives");
} catch {}

function ExternalAgentIcon({ size = 16 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    children: [
      jsx.jsx('rect', { x: 2, y: 2.5, width: 12, height: 4.5, rx: 1.5 }),
      jsx.jsx('rect', { x: 2, y: 9, width: 12, height: 4.5, rx: 1.5 }),
      jsx.jsx('circle', { cx: 4.5, cy: 4.75, r: 0.7, fill: 'currentColor', stroke: 'none' }),
      jsx.jsx('circle', { cx: 4.5, cy: 11.25, r: 0.7, fill: 'currentColor', stroke: 'none' }),
    ],
  });
}

function classifyOsPlatform(platform, hostType) {
  const raw = String(platform || '').trim().toLowerCase();
  if (/win32|windows|cygwin|msys|mingw/.test(raw)) return 'windows';
  if (/darwin|macos|mac\b|osx|apple/.test(raw)) return 'apple';
  if (/linux|ubuntu|debian|centos|fedora|arch|alpine|rhel|gnu/.test(raw)) return 'linux';
  if (hostType === 'local' && typeof navigator !== 'undefined') {
    const nav = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
    if (nav.includes('win')) return 'windows';
    if (nav.includes('mac') || nav.includes('darwin')) return 'apple';
    if (nav.includes('linux')) return 'linux';
  }
  return 'server';
}

function OsIcon({ platform, hostType, size = 13.5, className = 'dab-host-icon' }) {
  const kind = classifyOsPlatform(platform, hostType);
  const baseProps = {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    className,
    'aria-hidden': 'true',
    'data-os-icon': kind,
    style: { flexShrink: 0, display: 'inline-block' },
  };

  if (kind === 'windows') {
    return jsx.jsxs('svg', {
      ...baseProps,
      fill: 'currentColor',
      children: [
        jsx.jsx('rect', { x: 1.75, y: 1.75, width: 5.5, height: 5.5, rx: 0.65 }),
        jsx.jsx('rect', { x: 8.75, y: 1.75, width: 5.5, height: 5.5, rx: 0.65 }),
        jsx.jsx('rect', { x: 1.75, y: 8.75, width: 5.5, height: 5.5, rx: 0.65 }),
        jsx.jsx('rect', { x: 8.75, y: 8.75, width: 5.5, height: 5.5, rx: 0.65 }),
      ],
    });
  }

  if (kind === 'apple') {
    return jsx.jsxs('svg', {
      ...baseProps,
      fill: 'currentColor',
      children: [
        jsx.jsx('path', {
          d: 'M10.15 1.35c-.72.08-1.56.52-2.04 1.12-.44.52-.82 1.32-.68 2.1.8.04 1.62-.42 2.08-1.02.44-.56.78-1.36.64-2.2Z',
        }),
        jsx.jsx('path', {
          d: 'M12.68 8.38c-.02-1.66 1.36-2.46 1.42-2.5-.78-1.14-1.98-1.3-2.4-1.32-1.02-.1-2 .6-2.52.6-.52 0-1.32-.58-2.18-.56-1.12.02-2.16.66-2.74 1.66-1.18 2.04-.3 5.06.84 6.72.56.82 1.22 1.72 2.1 1.68.84-.04 1.16-.54 2.18-.54s1.3.54 2.2.52c.9-.02 1.48-.82 2.02-1.64.64-.94.9-1.84.92-1.88-.02-.02-1.82-.7-1.84-2.74Z',
        }),
      ],
    });
  }

  if (kind === 'linux') {
    return jsx.jsx('svg', {
      ...baseProps,
      fill: 'currentColor',
      children: jsx.jsx('path', {
        fillRule: 'evenodd',
        clipRule: 'evenodd',
        d: 'M8 1.3C9.7 1.3 10.6 2.5 10.5 4.2C10.45 4.8 10.6 5.3 11.1 5.9C12.3 7.2 13.4 9.1 13.0 10.4C12.75 11.1 12.1 11.1 11.6 10.5C11.55 11.7 11.2 12.6 10.5 13.1C11.3 13.3 12.1 13.7 12.1 14.25C12.1 14.65 11.4 14.8 10.3 14.75C9.4 14.7 8.8 14.4 8.5 13.85C8.18 13.92 7.82 13.92 7.5 13.85C7.2 14.4 6.6 14.7 5.7 14.75C4.6 14.8 3.9 14.65 3.9 14.25C3.9 13.7 4.7 13.3 5.5 13.1C4.8 12.6 4.45 11.7 4.4 10.5C3.9 11.1 3.25 11.1 3.0 10.4C2.6 9.1 3.7 7.2 4.9 5.9C5.4 5.3 5.55 4.8 5.5 4.2C5.4 2.5 6.3 1.3 8 1.3ZM8 6.65C6.55 6.65 5.6 8.0 5.6 9.9C5.6 11.6 6.6 12.65 8 12.65C9.4 12.65 10.4 11.6 10.4 9.9C10.4 8.0 9.45 6.65 8 6.65ZM7.0 2.9A0.55 0.55 0 1 0 7.0 4.0A0.55 0.55 0 1 0 7.0 2.9ZM9.0 2.9A0.55 0.55 0 1 0 9.0 4.0A0.55 0.55 0 1 0 9.0 2.9ZM8 4.3L9.15 4.9L8 5.55L6.85 4.9Z',
      }),
    });
  }

  return jsx.jsxs('svg', {
    ...baseProps,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.45,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    children: [
      jsx.jsx('rect', { x: 1.75, y: 2.5, width: 12.5, height: 11, rx: 2 }),
      jsx.jsx('polyline', { points: '4.75,6.25 7.25,8.25 4.75,10.25' }),
      jsx.jsx('line', { x1: 8.75, y1: 10.25, x2: 11.25, y2: 10.25 }),
    ],
  });
}

function FolderOutlineIcon({ size = 15, className = 'dab-dir-icon' }) {
  return jsx.jsx('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.35,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': 'true',
    children: jsx.jsx('path', {
      d: 'M2 4.25A1.25 1.25 0 0 1 3.25 3h3.05c.36 0 .7.16.93.44l.78.96c.14.17.35.27.57.27h4.17A1.25 1.25 0 0 1 14 5.92v5.83A1.25 1.25 0 0 1 12.75 13h-9.5A1.25 1.25 0 0 1 2 11.75V4.25Z',
    }),
  });
}

function DriveOutlineIcon({ size = 15, className = 'dab-dir-icon' }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.35,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': 'true',
    children: [
      jsx.jsx('rect', { x: 2, y: 4, width: 12, height: 8, rx: 1.75 }),
      jsx.jsx('line', { x1: 2, y1: 9.25, x2: 14, y2: 9.25 }),
      jsx.jsx('circle', { cx: 11.5, cy: 10.65, r: 0.65, fill: 'currentColor', stroke: 'none' }),
    ],
  });
}

function NativePickerIcon({ size = 13.5 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.35,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    style: { flexShrink: 0 },
    children: [
      jsx.jsx('path', { d: 'M2 4.25A1.25 1.25 0 0 1 3.25 3h2.9c.34 0 .66.15.88.4l.72.85c.14.16.34.25.55.25h4.45A1.25 1.25 0 0 1 14 5.75V7' }),
      jsx.jsx('path', { d: 'M2 4.25v7.5A1.25 1.25 0 0 0 3.25 13h9.5A1.25 1.25 0 0 0 14 11.75l.65-3.9A.75.75 0 0 0 13.91 7H4.1a1 1 0 0 0-.98.8L2 12.2' }),
    ],
  });
}

function CloseIcon({ size = 14 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    'aria-hidden': 'true',
    children: [
      jsx.jsx('line', { x1: 4, y1: 4, x2: 12, y2: 12 }),
      jsx.jsx('line', { x1: 12, y1: 4, x2: 4, y2: 12 }),
    ],
  });
}

function PlusIcon({ size = 12.5 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round',
    'aria-hidden': 'true',
    style: { flexShrink: 0 },
    children: [
      jsx.jsx('line', { x1: 8, y1: 3, x2: 8, y2: 13 }),
      jsx.jsx('line', { x1: 3, y1: 8, x2: 13, y2: 8 }),
    ],
  });
}

function CheckCircleIcon({ size = 14 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.45,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    style: { flexShrink: 0 },
    children: [
      jsx.jsx('circle', { cx: 8, cy: 8, r: 6 }),
      jsx.jsx('polyline', { points: '5.5,8.2 7.2,9.9 10.6,6.4' }),
    ],
  });
}

function XCircleIcon({ size = 14 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.45,
    strokeLinecap: 'round',
    'aria-hidden': 'true',
    style: { flexShrink: 0 },
    children: [
      jsx.jsx('circle', { cx: 8, cy: 8, r: 6 }),
      jsx.jsx('line', { x1: 5.8, y1: 5.8, x2: 10.2, y2: 10.2 }),
      jsx.jsx('line', { x1: 10.2, y1: 5.8, x2: 5.8, y2: 10.2 }),
    ],
  });
}

function CopyOutlineIcon({ size = 14 }) {
  return jsx.jsxs('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
    children: [
      jsx.jsx('rect', { x: 5.5, y: 5.5, width: 8, height: 8, rx: 1.5 }),
      jsx.jsx('path', { d: 'M3.5 10.5h-.25A1.25 1.25 0 0 1 2 9.25v-6A1.25 1.25 0 0 1 3.25 2h6A1.25 1.25 0 0 1 10.5 3.25v.25' }),
    ],
  });
}

function ExternalToolCategoryIcon({ category, size = 14 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  if (category === 'command') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('polyline', { points: '3,5.25 6.75,8.25 3,11.25' }),
        jsx.jsx('line', { x1: 8, y1: 11.25, x2: 13, y2: 11.25 }),
      ],
    });
  }

  if (category === 'read') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('path', { d: 'M3.5 2.25h6l3 3v8.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-10.5a1 1 0 0 1 1-1Z' }),
        jsx.jsx('polyline', { points: '9.5,2.25 9.5,5.25 12.5,5.25' }),
        jsx.jsx('line', { x1: 5.5, y1: 8.25, x2: 10.5, y2: 8.25 }),
        jsx.jsx('line', { x1: 5.5, y1: 11, x2: 9, y2: 11 }),
      ],
    });
  }

  if (category === 'edit') {
    const NativeEdit = UiPrimitives?.IconEditOutlineRegular;
    if (NativeEdit) return jsx.jsx(NativeEdit, { size });
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('path', { d: 'M11.2 2.5a1.5 1.5 0 0 1 2.12 2.12L6 11.95l-3 .75.75-3L11.2 2.5Z' }),
        jsx.jsx('line', { x1: 9.5, y1: 4.2, x2: 11.6, y2: 6.3 }),
      ],
    });
  }

  if (category === 'write') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('path', { d: 'M3.5 2.25h6l3 3v8.5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-10.5a1 1 0 0 1 1-1Z' }),
        jsx.jsx('line', { x1: 8, y1: 7.25, x2: 8, y2: 11.75 }),
        jsx.jsx('line', { x1: 5.75, y1: 9.5, x2: 10.25, y2: 9.5 }),
      ],
    });
  }

  if (category === 'search') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('circle', { cx: 7.25, cy: 7.25, r: 4.5 }),
        jsx.jsx('line', { x1: 10.6, y1: 10.6, x2: 13.75, y2: 13.75 }),
      ],
    });
  }

  if (category === 'glob') {
    return jsx.jsx(FolderOutlineIcon, { size, className: '' });
  }

  if (category === 'web') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('circle', { cx: 8, cy: 8, r: 5.75 }),
        jsx.jsx('ellipse', { cx: 8, cy: 8, rx: 2.6, ry: 5.75 }),
        jsx.jsx('line', { x1: 2.35, y1: 8, x2: 13.65, y2: 8 }),
      ],
    });
  }

  if (category === 'subagent') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('circle', { cx: 4.25, cy: 3.75, r: 1.5 }),
        jsx.jsx('circle', { cx: 4.25, cy: 12.25, r: 1.5 }),
        jsx.jsx('circle', { cx: 11.75, cy: 10, r: 1.5 }),
        jsx.jsx('line', { x1: 4.25, y1: 5.25, x2: 4.25, y2: 10.75 }),
        jsx.jsx('path', { d: 'M4.25 6.5c0 2 2 3.5 6 3.5' }),
      ],
    });
  }

  if (category === 'mcp') {
    return jsx.jsxs('svg', {
      ...common,
      children: [
        jsx.jsx('rect', { x: 2.25, y: 2.25, width: 4.75, height: 4.75, rx: 1 }),
        jsx.jsx('rect', { x: 9, y: 2.25, width: 4.75, height: 4.75, rx: 1 }),
        jsx.jsx('rect', { x: 2.25, y: 9, width: 4.75, height: 4.75, rx: 1 }),
        jsx.jsx('rect', { x: 9, y: 9, width: 4.75, height: 4.75, rx: 1 }),
      ],
    });
  }

  return jsx.jsxs('svg', {
    ...common,
    children: [
      jsx.jsx('path', { d: 'M10.4 3.1a3 3 0 0 0-3.6 3.9L3.1 10.7a1.5 1.5 0 0 0 2.1 2.1l3.7-3.7a3 3 0 0 0 3.9-3.6l-1.7 1.7-2.4-.7-.7-2.4 1.7-1.7Z' }),
    ],
  });
}

function ChevronDownTiny({ size = 13 }) {
  return jsx.jsx('svg', {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: 'dab-ext-tool-chevron',
    'aria-hidden': 'true',
    children: jsx.jsx('polyline', { points: '4,6 8,10 12,6' }),
  });
}

module.exports = {
  ExternalAgentIcon,
  classifyOsPlatform,
  OsIcon,
  FolderOutlineIcon,
  DriveOutlineIcon,
  NativePickerIcon,
  CloseIcon,
  PlusIcon,
  CheckCircleIcon,
  XCircleIcon,
  CopyOutlineIcon,
  ExternalToolCategoryIcon,
  ChevronDownTiny,
};
