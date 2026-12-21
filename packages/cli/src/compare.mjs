import { colorDiff, findSpecNode, norm, r1, walk } from './util.mjs';

/**
 * Text layers of the design vs text elements found on the page.
 * A layer is matched by its content; among equal texts the nearest one wins.
 */
export function compareTexts(spec, texts, cfg) {
    const tol = cfg.tolerance;
    const specTexts = [];
    walk(spec.root, cfg.ignore, (n) => n.type === 'TEXT' && norm(n.text) && specTexts.push(n));

    const used = new Set();
    const results = [];
    for (const node of specTexts) {
        const want = norm(node.text);
        const candidates = texts
            .map((t, i) => ({ t, i }))
            .filter(({ t, i }) => !used.has(i) && (t.text === want || t.text.toLowerCase() === want.toLowerCase()));
        if (!candidates.length) {
            results.push({ node, missing: true });
            continue;
        }
        const dist = ({ t }) => Math.hypot(t.box.x - node.x, t.box.y - node.y);
        candidates.sort((a, b) => dist(a) - dist(b));
        const { t, i } = candidates[0];
        used.add(i);

        const s = node.style;
        const issues = [];
        const num = (label, actual, expected, eps, unit = 'px') => {
            if (typeof expected !== 'number' || typeof actual !== 'number') return;
            if (Math.abs(actual - expected) > eps) issues.push(`${label} ${r1(actual)}${unit} → ${r1(expected)}${unit}`);
        };
        num('font-size', t.fontSize, s.fontSize, 0.5);
        num('font-weight', t.fontWeight, s.fontWeight, 0, '');
        if (s.lineHeight !== 'auto') {
            if (t.lineHeight === 'normal') issues.push(`line-height normal → ${r1(s.lineHeight)}px`);
            else num('line-height', t.lineHeight, s.lineHeight, 0.5);
        }
        num('letter-spacing', t.letterSpacing, s.letterSpacing, 0.15);
        if (s.color) {
            const { diff, actual } = colorDiff(s.color, s.colorOpacity, t.color);
            if (diff > tol.color) issues.push(`color ${actual} → ${s.color}${s.colorOpacity ? ` a=${s.colorOpacity}` : ''}`);
        }
        const family = s.fontFamily.toLowerCase().replace(/[\s_-]/g, '');
        if (!t.fontFamily.toLowerCase().replace(/[\s_-]/g, '').includes(family)) {
            issues.push(`font-family "${t.fontFamily.split(',')[0]}" → "${s.fontFamily}"`);
        }
        if (s.textCase === 'UPPER' && t.textTransform !== 'uppercase') issues.push('text-transform → uppercase');

        // Position: compare the edge the text is aligned to
        const ax = node.align === 'CENTER' ? t.box.x + t.box.w / 2 : node.align === 'RIGHT' ? t.box.x + t.box.w : t.box.x;
        const ex = node.align === 'CENTER' ? node.x + node.w / 2 : node.align === 'RIGHT' ? node.x + node.w : node.x;
        const pos = [];
        if (Math.abs(ax - ex) > tol.pos) pos.push(`x ${ax - ex > 0 ? '+' : ''}${r1(ax - ex)}`);
        if (Math.abs(t.box.y - node.y) > tol.pos) pos.push(`y ${t.box.y - node.y > 0 ? '+' : ''}${r1(t.box.y - node.y)}`);
        if (Math.abs(t.box.h - node.h) > tol.pos) pos.push(`h ${r1(t.box.h)} → ${r1(node.h)}`);
        if (node.autoResize === 'WIDTH_AND_HEIGHT' && Math.abs(t.box.w - node.w) > tol.pos + 1) {
            pos.push(`w ${r1(t.box.w)} → ${r1(node.w)}`);
        }
        if (pos.length) issues.push(`offset: ${pos.join(', ')}`);

        results.push({ node, dom: `${t.tag}${t.cls ? '.' + t.cls : ''}`, issues });
    }
    return results;
}

/** Layers from `map` (or [data-figma] elements) vs the computed box and styles of their elements */
export function compareBlocks(spec, blocks, cfg) {
    const tol = cfg.tolerance;
    const results = [];
    for (const [key, b] of Object.entries(blocks)) {
        const node = findSpecNode(spec.root, key);
        if (!node) {
            results.push({ key, issues: [`no layer "${key}" in the design`] });
            continue;
        }
        if (!b) {
            results.push({ key, issues: [`selector ${cfg.map[key]} not found on the page`] });
            continue;
        }
        const issues = [];
        const num = (label, actual, expected, eps = tol.px) => {
            if (typeof expected !== 'number') return;
            if (Math.abs(actual - expected) > eps) issues.push(`${label} ${r1(actual)} → ${r1(expected)}`);
        };
        num('width', b.box.w, node.w);
        num('height', b.box.h, node.h);
        num('x', b.box.x, node.x, tol.pos);
        num('y', b.box.y, node.y, tol.pos);
        if (node.layout) {
            const p = node.layout.padding;
            if (p.some((v, i) => Math.abs(v - b.padding[i]) > tol.px)) {
                issues.push(`padding ${b.padding.map(r1).join(' ')} → ${p.join(' ')}`);
            }
            const gap = node.layout.mode === 'HORIZONTAL' ? b.columnGap : b.rowGap;
            if (gap !== null && node.layout.primaryAlign !== 'SPACE_BETWEEN') num('gap', gap, node.layout.gap);
            if (gap === null && node.layout.gap > 0) issues.push(`gap not set → ${node.layout.gap} (or margins on children)`);
        }
        const radius =
            node.radius === undefined ? [0, 0, 0, 0] : Array.isArray(node.radius) ? node.radius : Array(4).fill(node.radius);
        // A huge CSS radius (9999px) equals a pill in the design
        const half = Math.min(node.w, node.h) / 2;
        if (radius.some((v, i) => Math.abs(Math.min(v, half) - Math.min(b.radius[i], half)) > tol.px)) {
            issues.push(`border-radius ${b.radius.map(r1).join(' ')} → ${radius.join(' ')}`);
        }
        const fill = node.fills?.find((f) => f.type === 'SOLID');
        if (fill) {
            const { diff, actual } = colorDiff(fill.color, fill.opacity, b.background);
            if (diff > tol.color) {
                issues.push(
                    `background ${actual} → ${fill.color}${fill.opacity ? ` a=${fill.opacity}` : ''}${fill.token ? ` (${fill.token})` : ''}`,
                );
            }
        }
        if (node.stroke) {
            const w = Array.isArray(node.stroke.weight) ? node.stroke.weight : Array(4).fill(node.stroke.weight);
            if (w.some((v, i) => Math.abs(v - b.border[i]) > 0.5) && node.stroke.align !== 'OUTSIDE') {
                issues.push(`border-width ${b.border.join(' ')} → ${w.join(' ')}`);
            }
            const sp = node.stroke.paints.find((p) => p.type === 'SOLID');
            if (sp && b.border.some(Boolean)) {
                const { diff, actual } = colorDiff(sp.color, sp.opacity, b.borderColor);
                if (diff > tol.color) issues.push(`border-color ${actual} → ${sp.color}`);
            }
        }
        if (node.effects?.some((e) => e.type === 'DROP_SHADOW') && b.boxShadow === 'none') {
            const e = node.effects.find((x) => x.type === 'DROP_SHADOW');
            issues.push(`box-shadow none → ${e.x}px ${e.y}px ${e.blur}px ${e.spread}px ${e.color} a=${e.a}`);
        }
        results.push({ key, node, issues });
    }
    return results;
}
