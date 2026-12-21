# Contributing

Thanks for helping out! Issues and pull requests are welcome.

## Setup

```bash
npm install
npx playwright install chromium
```

## Before a pull request

```bash
npm run typecheck   # Figma plugin types
npm run build       # Figma plugin bundle
npm test            # CLI unit tests
npm run e2e         # CLI against examples/demo
```

CI runs the same commands plus `claude plugin validate .`. Releases: [RELEASING.md](RELEASING.md).

## Where things are

- `packages/cli`: the `design-spec-export` CLI. Plain ESM JavaScript, no build step. `src/page.mjs` runs inside the
  browser, so it must stay self-contained.
- `packages/figma-plugin`: the Figma plugin. Test changes in Figma Desktop: `npm run watch -w @design-spec-export/figma-plugin`,
  then Plugins → Development → Import plugin from manifest… → `packages/figma-plugin/manifest.json`.
- `packages/spec-schema`: the `spec.json` / `check.json` contract. A change in what the plugin writes must be
  reflected in `index.d.ts` and the JSON Schemas, and the CLI must keep reading older files.
- `plugins/design-spec`: the Claude Code plugin (skills only; the work is done by the CLI).
  Try it with `claude --plugin-dir ./plugins/design-spec`.

## Style

- Keep messages and docs in English; the Russian guide lives in `docs/ru/`.
- Report differences as `actual → expected`.
