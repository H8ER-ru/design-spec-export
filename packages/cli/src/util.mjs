import fs from 'node:fs';
import path from 'node:path';

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));

export const c = {
    red: paint(31),
    green: paint(32),
    yellow: paint(33),
    dim: paint(2),
    bold: paint(1),
};

export const r1 = (n) => Math.round(n * 10) / 10;
export const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** --key value | --flag | positional */
export function parseArgs(argv) {
    const args = { _: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith('--')) {
            const eq = a.indexOf('=');
            if (eq > 0) {
                args[a.slice(2, eq)] = a.slice(eq + 1);
                continue;
            }
            const key = a.slice(2);
            const next = argv[i + 1];
            if (next === undefined || next.startsWith('--')) args[key] = true;
            else args[key] = argv[++i];
        } else args._.push(a);
    }
    return args;
}

/** Where specs live and where pages are served; everything is relative to the working directory */
export function resolveContext(args = {}, cwd = process.cwd()) {
    const specsDir = path.resolve(cwd, args.dir ?? process.env.DESIGN_SPECS_DIR ?? 'design-specs');
    const baseUrl = String(args['base-url'] ?? process.env.DESIGN_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    return {
        cwd,
        specsDir,
        baseUrl,
        rel: (p) => path.relative(cwd, p) || '.',
    };
}

export function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export function cssColorToRgba(css) {
    const m = String(css).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
}

export function rgbToHex([r, g, b]) {
    return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** Design color (with paint opacity) vs a computed CSS color: the largest channel difference, 0..255 */
export function colorDiff(specHex, specOpacity, cssColor) {
    const actual = cssColorToRgba(cssColor);
    if (!actual) return { diff: 255, actual: cssColor };
    const expected = hexToRgb(specHex);
    const expectedA = specOpacity ?? 1;
    const diff = Math.max(...expected.map((v, i) => Math.abs(v - actual[i])), Math.abs(expectedA - actual[3]) * 255);
    const actualStr = rgbToHex(actual) + (actual[3] < 1 ? ` a=${r1(actual[3])}` : '');
    return { diff, actual: actualStr };
}

/** Depth-first walk; ignored layers are skipped together with their children */
export function walk(node, ignore, cb, parentIgnored = false) {
    const ignored = parentIgnored || ignore.includes(node.name) || ignore.includes(node.id);
    if (!ignored) cb(node);
    for (const child of node.children ?? []) walk(child, ignore, cb, ignored);
}

export function findSpecNode(root, key) {
    let found = null;
    walk(root, [], (n) => {
        if (!found && (n.id === key || n.name === key)) found = n;
    });
    return found;
}

/** figma.com/design/<fileKey>/...?node-id=12-345 → { fileKey, nodeId: '12:345' } */
export function parseFigmaLink(link) {
    const nodeMatch = link.match(/[?&]node-id=([^&#]+)/);
    if (!nodeMatch) throw new Error('The link has no node-id: copy a link to the frame (Copy link to selection)');
    const branch = link.match(/\/branch\/([^/?#]+)/);
    const file = link.match(/figma\.com\/(?:design|file|proto)\/([^/?#]+)/);
    return {
        fileKey: branch ? branch[1] : file ? file[1] : null,
        nodeId: decodeURIComponent(nodeMatch[1]).replace(/-/g, ':'),
    };
}

export const isFigmaLink = (s) => /^https?:\/\/([\w-]+\.)?figma\.com\//.test(s);
