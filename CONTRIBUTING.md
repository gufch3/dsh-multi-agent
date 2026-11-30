# Contributing

## Code layout

- `src/` contains the host plugin, storage, SSH routing, engine drivers, and DSH service bridges.
- `src/client/modules/*.cjs` contains the client source. `scripts/build-client.mjs` combines the modules into `src/client/settings-ui.js`. Make client changes in the modules and include the regenerated bundle in your PR.
- `test/smoke.mjs` covers runtime behavior, the client bundle, and release privacy. Run it from a Git checkout with Git available on PATH.

## Local checks

```sh
npm run build:client
npm run check:client
npm test
npm pack --dry-run
```

Node.js 20 is the supported baseline. Use Node.js 22.15 or newer with built-in zlib Zstandard support to migrate legacy compressed logs and exercise the Zstd frame fixtures. The plain JSONL migration checks also run on Node.js 20. The migration CLI skips compressed input with a version message when the Zstd APIs are unavailable.

The privacy test checks tracked and non-ignored untracked files, including documentation and CI. For a local audit, set `DSH_BRIDGE_FORBIDDEN_PATTERNS` to a comma-separated list of case-insensitive JavaScript regex sources. Plain words also work. Keep that list local and omit it from PRs and logs.

## Pull requests

- Describe the user-visible impact, any compatibility changes, and the checks you ran.
- Put user-visible client copy in both dictionaries in `i18n.cjs` and render it through the locale helpers. Keep CJK text out of client source outside the dictionaries. Use the existing monochrome icons and avoid colored emoji.
- Update both READMEs when behavior or setup changes. Add a changelog entry for user-facing changes.
- Verify the client build and smoke tests on Node.js 20 and 22. Inspect the npm dry-run to confirm that only runtime files, the bundle patch, and release documentation ship.
- Use generic fixtures and remove personal identifiers, private paths, machine names, and credentials before submitting.
