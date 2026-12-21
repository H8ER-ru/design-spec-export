import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { c } from './util.mjs';

const TEMPLATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'agent-rule.md');
const MARKER = '<!-- design-spec-export -->';
const GITIGNORE_LINE = 'design-specs/**/.check/';

function ensureLine(file, line) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (text.split(/\r?\n/).includes(line)) return false;
    fs.writeFileSync(file, text + (text && !text.endsWith('\n') ? '\n' : '') + line + '\n');
    return true;
}

/** Appends the rule to a Markdown file (AGENTS.md, CLAUDE.md) once */
function appendRule(file, rule) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (text.includes(MARKER)) return false;
    fs.writeFileSync(file, text + (text ? '\n\n' : '') + `${MARKER}\n${rule.replace(/^# /, '## ')}`);
    return true;
}

/**
 * `init [--cursor] [--agents-md] [--claude-md] [--force]`:
 * creates the specs folder, ignores check output and optionally installs the agent rule.
 */
export function init(ctx, args) {
    const done = (msg) => console.log(c.green('✓'), msg);
    const skip = (msg) => console.log(c.dim('· ' + msg));

    fs.mkdirSync(ctx.specsDir, { recursive: true });
    const keep = path.join(ctx.specsDir, '.gitkeep');
    if (!fs.readdirSync(ctx.specsDir).length) fs.writeFileSync(keep, '');
    done(`${ctx.rel(ctx.specsDir)}/`);

    const ignoreLine = path.relative(ctx.cwd, ctx.specsDir).split(path.sep).join('/') + '/**/.check/';
    const gitignore = path.join(ctx.cwd, '.gitignore');
    if (ensureLine(gitignore, ignoreLine.startsWith('..') ? GITIGNORE_LINE : ignoreLine)) done('.gitignore: check output ignored');
    else skip('.gitignore already ignores check output');

    const rule = fs.readFileSync(TEMPLATE, 'utf8');
    if (args.cursor) {
        const file = path.join(ctx.cwd, '.cursor', 'rules', 'design-spec-export.mdc');
        if (fs.existsSync(file) && !args.force) skip(`${ctx.rel(file)} exists (--force to overwrite)`);
        else {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            const front = '---\ndescription: Build UI from Figma frames exported to design-specs and verify with design-spec-export\nalwaysApply: true\n---\n\n';
            fs.writeFileSync(file, front + rule);
            done(ctx.rel(file));
        }
    }
    for (const [flag, name] of [
        ['agents-md', 'AGENTS.md'],
        ['claude-md', 'CLAUDE.md'],
    ]) {
        if (!args[flag]) continue;
        const file = path.join(ctx.cwd, name);
        if (appendRule(file, rule)) done(`${name}: rule added`);
        else skip(`${name} already has the rule`);
    }
    if (!args.cursor && !args['agents-md'] && !args['claude-md']) {
        console.log(c.dim('Agent rule: add --cursor, --agents-md or --claude-md (Claude Code users: install the plugin instead).'));
    }
    console.log('\nNext: npx playwright install chromium, then npx design-spec-export receive');
    return 0;
}
