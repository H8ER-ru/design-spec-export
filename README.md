# figma-spec-check

**Build UI from Figma without MCP, then prove it matches the design.**

A Figma plugin exports a frame to `spec.json` (exact sizes, positions, auto layout paddings and gaps, radii,
colors with variable tokens, shadows, text styles) plus a `reference@2x.png`. A CLI opens your page in Playwright
and compares it with the frame: texts, blocks and pixels. Your AI agent builds from the numbers and reruns the
check until it prints `Result: OK`.

- **No Figma MCP, REST API or Dev Mode.** The data comes straight from the Plugin API, so there are no rate limits,
  no tokens and no paid seat requirements.
- **Works with any agent.** A Claude Code plugin, a Cursor rule or a plain `AGENTS.md` snippet.
- **Local.** Frames are stored in your repository and checked as often as you like.

```
Figma ──(Design Spec Export plugin)──► design-specs/<task>/<frame>/spec.json + reference@2x.png + check.json
                                                              │
your page on localhost ──(npx figma-spec-check check)─────────┴──► report + .check/compare.png
```

[Документация на русском](docs/ru/README.md)

> **Status: 0.1, pre-release.** The npm package and the Figma Community plugin are not published yet;
> until then use them from source (see [Development](#development)).

## Quick start

### 1. Install

**Claude Code**

```
/plugin marketplace add H8ER-ru/figma-spec-check
/plugin install figma-spec@figma-spec-check
```

(On Claude Code 2.1.275 or later: `/plugin install figma-spec --marketplace H8ER-ru/figma-spec-check`.)
Then run `/figma-spec:setup` in your project.

**Cursor, Codex and other agents**

```bash
npx figma-spec-check init --cursor      # or --agents-md, --claude-md
npx playwright install chromium
```

**Figma plugin**: install **Design Spec Export** from the Figma Community, or import
`packages/figma-plugin/manifest.json` in Figma Desktop (Plugins → Development → Import plugin from manifest…)
after building it.

### 2. Export a frame

```bash
npx figma-spec-check receive    # keep it running; the plugin posts frames here (localhost:4545)
```

In Figma: Plugins → Design Spec Export → enter a task name (`DEV-123`) → paste a frame link
(right click → Copy link to selection) → **Export by link**. Or leave the link empty, select frames and press
**Export selection**. Without the receiver the plugin downloads the files instead.
The receiver listens on 127.0.0.1 only and refuses requests from web pages (any `Origin` other than the plugin's)
and uploads over 100 MB.

You get `design-specs/DEV-123/<frame>/spec.json`, `reference@2x.png` and `check.json`.
Exporting the frame again updates `spec.json` and the picture and keeps your `check.json`.

### 3. Check

Set `url` in `check.json`, start your dev server and run:

```bash
npx figma-spec-check check design-specs/DEV-123                          # every frame of the task
npx figma-spec-check check design-specs/DEV-123/main --url /pricing      # one frame, override url
npx figma-spec-check check 'https://www.figma.com/design/AbC/...?node-id=12-345'
npx figma-spec-check find  'https://www.figma.com/design/AbC/...?node-id=12-345'
```

```
design-specs/DEV-123/main http://localhost:3000/pricing  375×812 @2x mobile
Pixels: 1.84% differ (threshold 3.0%)  → design-specs/DEV-123/main/.check/compare.png
Texts: found 12/12, with differences 1
  ✗ "Get started" button.cta
      font-size 14px → 16px
Blocks: 2, with differences 1
  ✗ Card
      padding 20 24 24 24 → 24 24 24 24
Result: differences found
```

Values read `actual → expected`. Exit codes: `0` match, `1` differences, `2` error. Results go to
`<frame>/.check/` (`report.json`, `actual.png`, `diff.png`, `compare.png`: design | page | difference).

## What is compared

- **Texts.** Every text layer is looked up on the page by its content (the nearest match wins). Compared:
  font-size, font-weight, line-height, letter-spacing, color, font-family, uppercase and the position inside the frame.
- **Blocks.** Layers listed in `map` (or elements with `data-figma="<layer>"`): size, position, padding, gap,
  border-radius, background, border and shadow.
- **Pixels.** Share of differing pixels against `threshold`, with `compare.png`.

The viewport width is the frame width, the device scale factor is 2, frames narrower than 768 px use a mobile user agent.
Animations and transitions are disabled.

## check.json

```jsonc
{
  "url": "/pricing",                   // path from the base URL, or a full URL (required)
  "selector": null,                    // element that matches the frame; null: the page from the top
  "device": "mobile",                  // mobile | desktop
  "viewport": { "width": 375, "height": 812 },
  "waitFor": ".pricing-card",          // wait for this selector before the screenshot
  "hide": [".cookie-banner"],          // hide on the page (visibility: hidden)
  "ignore": ["Status bar", "Home indicator"], // layers not compared
  "crop": { "top": 44, "bottom": 0 },  // cut from the reference (iOS status bar and so on)
  "map": {                             // layer name or id → CSS selector inside `selector`
    "Button/Primary": ".cta",
    "12:345": ".card:first-child"
  },
  "threshold": 0.03,                   // allowed share of differing pixels
  "tolerance": { "px": 1, "pos": 2, "color": 10 },
  "storageState": "e2e/.auth/user.json" // Playwright storage state for pages behind auth (relative to cwd)
}
```

Full schema: [`packages/spec-schema/check.schema.json`](packages/spec-schema/check.schema.json)
(new `check.json` files reference it, so editors autocomplete it). The `spec.json` format:
[`spec.schema.json`](packages/spec-schema/spec.schema.json), TypeScript types in
[`index.d.ts`](packages/spec-schema/index.d.ts).

The base URL comes from `--base-url`, then `DESIGN_BASE_URL`, then `http://localhost:3000`. The specs folder
comes from `--dir`, then `DESIGN_SPECS_DIR`, then `./design-specs`.

**Dynamic data** (names, prices, dates) differs from the design: such texts show up as "not on the page" and the
pixel diff grows. Check those places through `map`, add layers to `ignore` and raise `threshold`.

**Components without a page** are easiest to check in Storybook:
`"url": "http://localhost:6006/iframe.html?id=<story>&viewMode=story"`, `"selector": "#storybook-root"`.

## Repository layout

| Path | What |
| --- | --- |
| [`packages/cli`](packages/cli) | npm package `figma-spec-check`: `receive`, `check`, `find`, `init` |
| [`packages/figma-plugin`](packages/figma-plugin) | Design Spec Export Figma plugin (TypeScript, built with esbuild) |
| [`packages/spec-schema`](packages/spec-schema) | JSON Schemas and types for `spec.json` and `check.json` |
| [`plugins/figma-spec`](plugins/figma-spec) | Claude Code plugin (skills `design-check`, `figma-export`, `setup`) |
| [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) | Makes this repository a Claude Code marketplace |
| [`examples/demo`](examples/demo) | Demo page with an exported frame, used by the end-to-end test |

## Development

```bash
npm install
npx playwright install chromium
npm run build        # Figma plugin → packages/figma-plugin/dist/code.js
npm run typecheck
npm test             # CLI unit tests
npm run e2e          # CLI against examples/demo
```

Run the CLI from source: `node packages/cli/bin/figma-spec-check.mjs <command>`.
Try the Claude Code plugin locally: `claude --plugin-dir ./plugins/figma-spec`.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
