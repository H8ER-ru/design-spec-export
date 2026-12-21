/**
 * Runs inside the browser (page.evaluate): must stay self-contained, no imports or closures.
 * Collects text elements and the boxes/styles of mapped blocks, relative to `selector` (or the page).
 */
export function collectInPage({ selector, mapSelectors }) {
    const root = selector ? document.querySelector(selector) : document.body;
    if (!root) return { error: `selector ${selector} not found` };
    const origin = selector ? root.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY };
    const box = (r) => ({ x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height });
    const norm = (s) => s.replace(/\s+/g, ' ').trim();

    const texts = [];
    const all = root.querySelectorAll('*');
    for (const el of [root, ...all]) {
        if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'svg'].includes(el.tagName)) continue;
        const hasOwnText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!hasOwnText) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const lineHeight = cs.lineHeight === 'normal' ? 'normal' : parseFloat(cs.lineHeight);
        // Range rects cover the glyphs (font ascent + descent), while a Figma text box is lines × line-height:
        // grow each line to its line-height, centered the way CSS lays out the half-leading
        let textBox = box(r);
        if (lineHeight !== 'normal') {
            const lines = [];
            for (const lr of range.getClientRects()) {
                if (!lr.width || !lr.height) continue;
                if (!lines.some((l) => Math.abs(l.top - lr.top) < lineHeight / 2)) lines.push(lr);
            }
            if (lines.length) {
                const first = lines.reduce((a, b) => (b.top < a.top ? b : a));
                const top = first.top - (lineHeight - first.height) / 2;
                textBox = { ...textBox, y: top - origin.top, h: lines.length * lineHeight };
            }
        }
        texts.push({
            text: norm(el.textContent),
            tag: el.tagName.toLowerCase(),
            cls: (el.getAttribute('class') ?? '').split(/\s+/).slice(0, 2).join('.'),
            figma: el.closest('[data-figma]')?.getAttribute('data-figma') ?? null,
            box: textBox,
            fontSize: parseFloat(cs.fontSize),
            lineHeight,
            fontWeight: Number(cs.fontWeight),
            letterSpacing: cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing),
            fontFamily: cs.fontFamily,
            color: cs.color,
            textTransform: cs.textTransform,
        });
    }

    const blocks = {};
    const describe = (el) => {
        const cs = getComputedStyle(el);
        return {
            box: box(el.getBoundingClientRect()),
            padding: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat),
            rowGap: cs.rowGap === 'normal' ? null : parseFloat(cs.rowGap),
            columnGap: cs.columnGap === 'normal' ? null : parseFloat(cs.columnGap),
            flexDirection: cs.display.includes('flex') ? cs.flexDirection : null,
            radius: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(
                parseFloat,
            ),
            background: cs.backgroundColor,
            border: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map(parseFloat),
            borderColor: cs.borderTopColor,
            boxShadow: cs.boxShadow,
        };
    };
    for (const [key, sel] of Object.entries(mapSelectors)) {
        // The frame itself can be mapped too (its selector matches the root element)
        const el = !sel ? null : root !== document.body && root.matches(sel) ? root : root.querySelector(sel);
        blocks[key] = el ? describe(el) : null;
    }
    for (const el of root.querySelectorAll('[data-figma]')) {
        const key = el.getAttribute('data-figma');
        if (!(key in blocks)) blocks[key] = describe(el);
    }
    return { texts, blocks };
}
