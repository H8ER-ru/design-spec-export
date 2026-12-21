# Design Spec Export (Figma plugin)

Serializes the selected frames (or a frame by link) to `spec.json` + `reference@2x.png` and sends them to
`design-spec-export receive` on `http://localhost:4545`. Without the receiver it downloads the files.

```bash
npm run build      # → dist/code.js
npm run watch
npm run typecheck
```

Figma Desktop → Plugins → Development → Import plugin from manifest… → `manifest.json`.

Before publishing to the Figma Community: Figma assigns the plugin `id` when the plugin is created in its
publishing flow; put that id into `manifest.json`.

Listing icon (128×128) for the Community page: `assets/icon-128.png`; source: `../../assets/icon.svg`.
