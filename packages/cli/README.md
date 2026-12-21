# design-spec-export

The CLI of **Design Spec Export for Figma**. Export Figma frames to `spec.json` with the **Design Spec Export** plugin (no MCP, no REST API) and check your page
against the design with Playwright: texts, blocks and pixels.

```bash
npx design-spec-export init --cursor          # specs folder + agent rule (or --agents-md, --claude-md)
npx playwright install chromium
npx design-spec-export receive                # receiver for the Figma plugin
npx design-spec-export check design-specs/DEV-123
npx design-spec-export find 'https://www.figma.com/design/…?node-id=12-345'
```

Docs, the Figma plugin and the Claude Code plugin: https://github.com/H8ER-ru/design-spec-export
