import fs from 'node:fs';
import path from 'node:path';
import { c, findSpecNode, isFigmaLink, parseFigmaLink, readJson } from './util.mjs';

const hasSpec = (dir) => fs.existsSync(path.join(dir, 'spec.json'));

/** All exported frames: <specsDir>/<task>/<frame>/spec.json */
export function listSpecDirs(ctx) {
    if (!fs.existsSync(ctx.specsDir)) return [];
    return fs
        .readdirSync(ctx.specsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .flatMap((t) =>
            fs
                .readdirSync(path.join(ctx.specsDir, t.name), { withFileTypes: true })
                .filter((d) => d.isDirectory() && hasSpec(path.join(ctx.specsDir, t.name, d.name)))
                .map((d) => path.join(ctx.specsDir, t.name, d.name)),
        );
}

/** Frames exported for this link: the frame itself first, then frames that contain the linked layer */
export function findByLink(ctx, link) {
    const { fileKey, nodeId } = parseFigmaLink(link);
    const exact = [];
    const containing = [];
    for (const dir of listSpecDirs(ctx)) {
        const spec = readJson(path.join(dir, 'spec.json'));
        if (fileKey && spec.meta.fileKey && spec.meta.fileKey !== fileKey) continue;
        if (spec.meta.nodeId === nodeId) {
            exact.push(dir);
            continue;
        }
        const layer = findSpecNode(spec.root, nodeId);
        if (layer) containing.push({ dir, layer: layer.name });
    }
    return { fileKey, nodeId, exact, containing };
}

export const notExportedHint = (nodeId) =>
    `Frame ${nodeId} is not exported yet. Run \`design-spec-export receive\`, open the Design Spec Export plugin in Figma, ` +
    'paste the link and press "Export by link".';

function resolveLink(ctx, link) {
    const { nodeId, exact, containing } = findByLink(ctx, link);
    if (exact.length) return exact;
    if (containing.length) {
        const { dir, layer } = containing[0];
        console.log(c.yellow(`Node ${nodeId} ("${layer}") is part of the exported frame ${ctx.rel(dir)}; checking the whole frame`));
        return [dir];
    }
    throw new Error(notExportedHint(nodeId));
}

/** A frame folder, a task folder (all its frames), a path inside the specs folder, or a Figma link */
export function resolveTargets(ctx, target) {
    if (isFigmaLink(target)) return resolveLink(ctx, target);
    const abs = path.resolve(ctx.cwd, target);
    if (hasSpec(abs)) return [abs];
    if (!fs.existsSync(abs)) {
        const inSpecs = path.join(ctx.specsDir, target);
        if (inSpecs !== abs && fs.existsSync(inSpecs)) return resolveTargets(ctx, inSpecs);
        throw new Error(`No such folder: ${target}`);
    }
    return fs
        .readdirSync(abs, { withFileTypes: true })
        .filter((d) => d.isDirectory() && hasSpec(path.join(abs, d.name)))
        .map((d) => path.join(abs, d.name));
}

/** `find <link>`: prints the frame folder; exit code 1 when it is not exported */
export function findCommand(ctx, args) {
    const { nodeId, exact, containing } = findByLink(ctx, args._[0] ?? '');
    if (exact.length) exact.forEach((d) => console.log(ctx.rel(d)));
    else if (containing.length) containing.forEach(({ dir, layer }) => console.log(`${ctx.rel(dir)}  (contains "${layer}")`));
    else {
        console.error(notExportedHint(nodeId));
        return 1;
    }
    return 0;
}
