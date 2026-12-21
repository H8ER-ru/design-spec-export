# Building UI from Figma (Design Spec Export for Figma)

Figma frames are exported by the Design Spec Export plugin to `design-specs/<task>/<frame>/`:
`spec.json` (exact sizes, paddings, colors, text styles, variable tokens), `reference@2x.png` and `check.json`.
Docs: https://github.com/H8ER-ru/design-spec-export

- Before building a UI task look in `design-specs/<task>/`: take sizes, paddings, colors and text styles from
  `spec.json`, not by eye from the picture. Map variable tokens (`token`, `colorToken`) to the project's tokens.
- Do not call Figma MCP or the REST API for data that is in `spec.json`. Use them only for assets (icons, images).
- Given a Figma link, first run `npx design-spec-export find '<link>'`. If the frame is not exported, start
  `npx design-spec-export receive` in the background and ask the user to paste the link into the plugin and press
  "Export by link".
- A component without a page is easier to check in Storybook: in `check.json` set
  `"url": "http://localhost:6006/iframe.html?id=<story>&viewMode=story"` and `"selector": "#storybook-root"`.
- After changes run `npx design-spec-export check design-specs/<task>` (the dev server must be running; base URL is
  `DESIGN_BASE_URL`, default http://localhost:3000) and fix until it prints `Result: OK`. Look at `.check/compare.png`.
  Before the first run fill at least `url` in `check.json`; for blocks without text add `map` (layer → CSS selector)
  instead of putting `data-figma` into production code.
- Do not chase differences caused by dynamic data or intentional deviations from the design: list them in
  `ignore` / `threshold` and tell the user.
