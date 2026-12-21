# Releasing

The npm package `design-spec-export` (from `packages/cli`) is published by
[`.github/workflows/release.yml`](.github/workflows/release.yml) when a `v*` tag is pushed.
It uses npm trusted publishing, so there is no npm token in the repository, and npm attaches provenance
(the package page links the exact commit and workflow run).

## One-time setup

1. On npmjs.com open **design-spec-export → Settings → Trusted publishing**, choose **GitHub Actions** and fill in:
   - Organization or user: `H8ER-ru`
   - Repository: `design-spec-export`
   - Workflow filename: `release.yml`
   - Environment name: `npm`

   The first publish through the workflow must happen within 2 days of saving, or the setting expires.
2. Optional: on GitHub, **Settings → Environments → New environment** → `npm`, and add yourself as a required
   reviewer, so every release waits for your click. Without this GitHub creates the environment on the first run.
3. Optional, after the first release went through: in the package settings on npmjs.com, require two-factor
   authentication and disallow tokens, so only the workflow (and you with 2FA) can publish.

## A release

```bash
npm version patch -w design-spec-export --no-git-tag-version   # or minor / major
```

Keep the Claude Code plugin in step when its skills changed: `version` in
`plugins/design-spec/.claude-plugin/plugin.json` and in `.claude-plugin/marketplace.json`.

```bash
git commit -am "Release v0.1.1"
git tag v0.1.1
git push && git push --tags
```

The workflow checks that the tag matches `packages/cli/package.json`, runs the type check, build, unit and e2e tests,
then publishes. A published version cannot be replaced; fix forward with the next version.

## Figma plugin

The Figma plugin is published by hand from Figma Desktop through its Publish flow, after `npm run build`
(it uploads `packages/figma-plugin/dist/code.js` and `ui.html`). The plugin id in
`packages/figma-plugin/manifest.json` was assigned by Figma; keep it, it links new versions to the published plugin.
