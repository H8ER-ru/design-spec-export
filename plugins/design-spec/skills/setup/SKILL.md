---
name: setup
description: Set up Design Spec Export for Figma in the current project (specs folder, Chromium for Playwright) and explain how to install the Design Spec Export Figma plugin.
disable-model-invocation: true
---

# Set up Design Spec Export for Figma

1. From the project root run `npx -y design-spec-export init`. It creates `design-specs/` and adds
   `design-specs/**/.check/` to `.gitignore`. (Rules for other agents: `--cursor`, `--agents-md`; not needed in Claude Code.)
2. Run `npx playwright install chromium` (one-time browser download, about 100 MB): ask the user first.
3. Tell the user how to install the Figma plugin:
   - From the Figma Community: search for "Design Spec Export" and run it (once it is published).
   - Or from source: clone https://github.com/H8ER-ru/design-spec-export, run `npm install && npm run build`,
     then in Figma Desktop: Plugins → Development → Import plugin from manifest… →
     `packages/figma-plugin/manifest.json`.
4. Ask which URL the dev server runs on. If it is not `http://localhost:3000`, suggest `DESIGN_BASE_URL`
   or full URLs in `check.json`.
5. Finish with the next step: `/design-spec:figma-export <task> <link>`.
