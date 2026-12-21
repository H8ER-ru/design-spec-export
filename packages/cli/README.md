# figma-spec-check

Export Figma frames to `spec.json` with the **Design Spec Export** plugin (no MCP, no REST API) and check your page
against the design with Playwright: texts, blocks and pixels.

```bash
npx figma-spec-check init --cursor          # specs folder + agent rule (or --agents-md, --claude-md)
npx playwright install chromium
npx figma-spec-check receive                # receiver for the Figma plugin
npx figma-spec-check check design-specs/DEV-123
npx figma-spec-check find 'https://www.figma.com/design/…?node-id=12-345'
```

Docs, the Figma plugin and the Claude Code plugin: https://github.com/H8ER-ru/figma-spec-check
