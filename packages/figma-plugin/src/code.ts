// Design Spec Export: serializes frames to spec.json + reference@2x.png through the Plugin API
// (no REST API, no Dev Mode, no MCP limits). The local receiver is `design-spec-export receive`.
import type { Effect, Paint as SpecPaint, Spec, SpecNode, TextStyle } from '@design-spec-export/schema';

const SCALE = 2;
const SKIP_CHILDREN = ['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'POLYGON'];

figma.showUI(__html__, { width: 360, height: 380, themeColors: true });

const r2 = (n: number) => Math.round(n * 100) / 100;
const toHex = (c: RGB | RGBA) =>
    '#' +
    [c.r, c.g, c.b]
        .map((v) =>
            Math.round(v * 255)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('');

// Cyrillic transliteration; other scripts fall back to stripped diacritics
const TRANSLIT: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k',
    л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
    ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function slugify(name: string): string {
    const s = name
        .toLowerCase()
        .split('')
        .map((ch) => (TRANSLIT[ch] !== undefined ? TRANSLIT[ch] : ch))
        .join('')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return s || 'frame';
}

async function variableName(alias: VariableAlias | undefined): Promise<string | undefined> {
    if (!alias || !alias.id) return undefined;
    try {
        const v = await figma.variables.getVariableByIdAsync(alias.id);
        return v ? v.name : undefined;
    } catch (e) {
        return undefined;
    }
}

async function serializePaints(list: readonly Paint[] | PluginAPI['mixed'] | undefined): Promise<SpecPaint[] | undefined> {
    if (!list || list === figma.mixed) return undefined;
    const out: SpecPaint[] = [];
    for (const p of list as readonly Paint[]) {
        if (p.visible === false) continue;
        const item: SpecPaint = { type: p.type };
        if (p.opacity !== undefined && p.opacity !== 1) item.opacity = r2(p.opacity);
        if (p.type === 'SOLID') {
            item.color = toHex(p.color);
            const token = await variableName(p.boundVariables && p.boundVariables.color);
            if (token) item.token = token;
        } else if (p.type.indexOf('GRADIENT') === 0) {
            item.stops = (p as GradientPaint).gradientStops.map((s) => ({ color: toHex(s.color), a: r2(s.color.a), pos: r2(s.position) }));
        }
        out.push(item);
    }
    return out.length ? out : undefined;
}

function lineHeightPx(lh: LineHeight, fontSize: number): number | 'auto' {
    if (!lh || lh.unit === 'AUTO') return 'auto';
    if (lh.unit === 'PIXELS') return r2(lh.value);
    return r2((fontSize * lh.value) / 100);
}

function letterSpacingPx(ls: LetterSpacing, fontSize: number): number {
    if (!ls) return 0;
    if (ls.unit === 'PIXELS') return r2(ls.value);
    return r2((fontSize * ls.value) / 100);
}

async function serializeText(node: TextNode, o: SpecNode) {
    o.text = node.characters;
    o.align = node.textAlignHorizontal;
    o.autoResize = node.textAutoResize;
    const segments = node.getStyledTextSegments([
        'fontSize',
        'fontName',
        'fontWeight',
        'lineHeight',
        'letterSpacing',
        'fills',
        'textCase',
        'textDecoration',
    ]);
    const styles: TextStyle[] = [];
    for (const s of segments) {
        const fills = await serializePaints(s.fills);
        const solid = fills && fills.find((f) => f.type === 'SOLID');
        styles.push({
            chars: s.characters.length,
            fontFamily: s.fontName.family,
            fontStyle: s.fontName.style,
            fontWeight: s.fontWeight,
            fontSize: r2(s.fontSize),
            lineHeight: lineHeightPx(s.lineHeight, s.fontSize),
            letterSpacing: letterSpacingPx(s.letterSpacing, s.fontSize),
            color: solid ? solid.color : undefined,
            colorOpacity: solid && solid.opacity !== undefined ? solid.opacity : undefined,
            colorToken: solid ? solid.token : undefined,
            textCase: s.textCase !== 'ORIGINAL' ? (s.textCase as TextStyle['textCase']) : undefined,
            decoration: s.textDecoration !== 'NONE' ? (s.textDecoration as TextStyle['decoration']) : undefined,
        });
    }
    // Dominant style: the segment with the most characters
    o.style = styles.reduce((a, b) => (b.chars > a.chars ? b : a), styles[0]);
    if (styles.length > 1) o.styles = styles;
}

type Box = { x: number; y: number };

async function serializeNode(node: SceneNode, rootBox: Box): Promise<SpecNode | null> {
    if (node.visible === false) return null;
    const o: SpecNode = { id: node.id, name: node.name, type: node.type };
    const bb = node.absoluteBoundingBox;
    if (bb) {
        o.x = r2(bb.x - rootBox.x);
        o.y = r2(bb.y - rootBox.y);
        o.w = r2(bb.width);
        o.h = r2(bb.height);
    }
    if ('opacity' in node && node.opacity !== 1) o.opacity = r2(node.opacity);

    if ('layoutMode' in node && node.layoutMode !== 'NONE') {
        o.layout = {
            mode: node.layoutMode,
            padding: [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map(r2) as [number, number, number, number],
            gap: r2(node.itemSpacing),
            primaryAlign: node.primaryAxisAlignItems,
            counterAlign: node.counterAxisAlignItems,
        };
        if (node.layoutWrap === 'WRAP') {
            o.layout.wrap = true;
            o.layout.counterGap = r2(node.counterAxisSpacing || 0);
        }
    }
    try {
        if ('layoutSizingHorizontal' in node) o.sizing = [node.layoutSizingHorizontal, node.layoutSizingVertical];
    } catch (e) {
        // not available on every node
    }

    if ('cornerRadius' in node) {
        if (node.cornerRadius === figma.mixed) {
            const n = node as RectangleCornerMixin & SceneNode;
            o.radius = [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius].map(r2) as [number, number, number, number];
        } else if (node.cornerRadius && node.cornerRadius > 0) {
            o.radius = r2(node.cornerRadius);
        }
    }

    if (node.type !== 'TEXT' && 'fills' in node) {
        const fills = await serializePaints(node.fills);
        if (fills) o.fills = fills;
    }
    if ('strokes' in node && node.strokes && node.strokes.length) {
        const paints = await serializePaints(node.strokes);
        if (paints) {
            const n = node as MinimalStrokesMixin & Partial<IndividualStrokesMixin>;
            o.stroke = {
                paints,
                weight:
                    n.strokeWeight === figma.mixed
                        ? [n.strokeTopWeight!, n.strokeRightWeight!, n.strokeBottomWeight!, n.strokeLeftWeight!]
                        : (n.strokeWeight as number),
                align: n.strokeAlign,
            };
        }
    }
    if ('effects' in node && node.effects && node.effects.length) {
        const effects: Effect[] = node.effects
            .filter((e) => e.visible !== false)
            .map((e) =>
                e.type === 'DROP_SHADOW' || e.type === 'INNER_SHADOW'
                    ? {
                          type: e.type,
                          color: toHex(e.color),
                          a: r2(e.color.a),
                          x: e.offset.x,
                          y: e.offset.y,
                          blur: e.radius,
                          spread: e.spread || 0,
                      }
                    : { type: e.type, radius: 'radius' in e ? e.radius : undefined },
            );
        if (effects.length) o.effects = effects;
    }

    if (node.type === 'INSTANCE') {
        try {
            const mc = await node.getMainComponentAsync();
            if (mc) {
                o.component = mc.parent && mc.parent.type === 'COMPONENT_SET' ? mc.parent.name + ' / ' + mc.name : mc.name;
            }
        } catch (e) {
            // component from an unavailable library
        }
    }

    if (node.type === 'TEXT') {
        await serializeText(node, o);
    } else if ('children' in node && SKIP_CHILDREN.indexOf(node.type) === -1) {
        const children: SpecNode[] = [];
        for (const child of node.children) {
            const c = await serializeNode(child, rootBox);
            if (c) children.push(c);
        }
        if (children.length) o.children = children;
    }
    return o;
}

/** figma.com/design/<fileKey>/...?node-id=12-345 → the node (its page is loaded when needed) */
async function nodesFromLink(link: string): Promise<SceneNode[]> {
    const nodeMatch = link.match(/[?&]node-id=([^&#]+)/);
    if (!nodeMatch) throw new Error('The link has no node-id: copy a link to the frame (Copy link to selection)');
    const nodeId = decodeURIComponent(nodeMatch[1]).replace(/-/g, ':');
    const branch = link.match(/\/branch\/([^/?#]+)/);
    const file = link.match(/figma\.com\/(?:design|file|proto)\/([^/?#]+)/);
    const linkKey = branch ? branch[1] : file ? file[1] : null;
    if (linkKey && figma.fileKey && linkKey !== figma.fileKey) {
        throw new Error('The link is from another file: open it in Figma and run the plugin there');
    }
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node) throw new Error('Node ' + nodeId + ' is not in this file');
    if (node.type === 'PAGE' || node.type === 'DOCUMENT') throw new Error('The link points to a page, a frame link is needed');
    const page = pageOf(node);
    if (page && page !== figma.currentPage) await page.loadAsync();
    return [node as SceneNode];
}

function pageOf(node: BaseNode): PageNode | null {
    let page = node.parent;
    while (page && page.type !== 'PAGE') page = page.parent;
    return page as PageNode | null;
}

function postSelection() {
    const sel = figma.currentPage.selection;
    figma.ui.postMessage({ type: 'selection', count: sel.length, names: sel.map((n) => n.name) });
}

figma.on('selectionchange', postSelection);

type UiMessage = { type: 'init' } | { type: 'export'; ticket: string; link: string };

figma.ui.onmessage = async (msg: UiMessage) => {
    if (msg.type === 'init') {
        const ticket = (await figma.clientStorage.getAsync('ticket')) || '';
        figma.ui.postMessage({ type: 'init', ticket });
        postSelection();
        return;
    }
    if (msg.type !== 'export') return;

    const ticket = String(msg.ticket || '').trim();
    await figma.clientStorage.setAsync('ticket', ticket);
    let selection: readonly SceneNode[];
    try {
        selection = msg.link ? await nodesFromLink(msg.link) : figma.currentPage.selection;
    } catch (e) {
        figma.ui.postMessage({ type: 'error', message: (e as Error).message });
        return;
    }
    selection = selection.filter((n) => n.absoluteBoundingBox);
    if (!selection.length) {
        figma.ui.postMessage({ type: 'error', message: 'Paste a frame link or select a frame' });
        return;
    }

    const usedSlugs: Record<string, number> = {};
    for (const node of selection) {
        try {
            let slug = slugify(node.name);
            usedSlugs[slug] = (usedSlugs[slug] || 0) + 1;
            if (usedSlugs[slug] > 1) slug += '-' + usedSlugs[slug];

            const tree = await serializeNode(node, node.absoluteBoundingBox!);
            const fileKey = figma.fileKey;
            const page = pageOf(node);
            const spec: Spec = {
                meta: {
                    name: node.name,
                    nodeId: node.id,
                    fileKey: fileKey,
                    link: msg.link || undefined,
                    page: page ? page.name : figma.currentPage.name,
                    url: fileKey
                        ? 'https://www.figma.com/design/' + fileKey + '/?node-id=' + node.id.replace(/:/g, '-')
                        : undefined,
                    exportedAt: new Date().toISOString(),
                    scale: SCALE,
                },
                root: tree!,
            };
            const png = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: SCALE } });
            figma.ui.postMessage({ type: 'item', ticket, slug, name: node.name, spec, png });
        } catch (e) {
            figma.ui.postMessage({ type: 'error', message: node.name + ': ' + (e instanceof Error ? e.message : e) });
        }
    }
    figma.ui.postMessage({ type: 'done', count: selection.length });
};
