import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { c, readJson } from './util.mjs';

/** The Figma plugin only knows this address (see networkAccess in its manifest.json) */
export const PORT = 4545;
export const CHECK_SCHEMA_URL =
    'https://raw.githubusercontent.com/H8ER-ru/design-spec-export/main/packages/spec-schema/check.schema.json';

/** Writes one exported frame; returns its folder. Frames with the same name do not overwrite each other. */
export function saveExport(ctx, { ticket, slug, spec, png }) {
    if (!/^[A-Za-z0-9_-]+$/.test(ticket ?? '')) throw new Error('bad ticket');
    if (!/^[a-z0-9-]+$/.test(slug ?? '')) throw new Error('bad slug');
    let dir = path.join(ctx.specsDir, ticket, slug);
    for (let n = 2; ; n++) {
        const existing = path.join(dir, 'spec.json');
        if (!fs.existsSync(existing)) break;
        if (readJson(existing).meta.nodeId === spec.meta.nodeId) break;
        dir = path.join(ctx.specsDir, ticket, `${slug}-${n}`);
    }
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'spec.json'), JSON.stringify(spec, null, 2) + '\n');
    fs.writeFileSync(path.join(dir, `reference@${spec.meta.scale ?? 2}x.png`), Buffer.from(png, 'base64'));
    const checkPath = path.join(dir, 'check.json');
    if (!fs.existsSync(checkPath)) {
        const check = {
            $schema: CHECK_SCHEMA_URL,
            url: null,
            selector: null,
            device: spec.root.w < 768 ? 'mobile' : 'desktop',
        };
        fs.writeFileSync(checkPath, JSON.stringify(check, null, 2) + '\n');
    }
    return dir;
}

/** Largest accepted upload: a tall frame at 2x is tens of MB once base64-encoded */
export const MAX_BODY = 100 * 1024 * 1024;

/**
 * Who may talk to the receiver. Figma plugin UIs run in a sandboxed iframe, so their requests carry `Origin: null`;
 * tools such as curl send no Origin. Any other origin is a web page trying to write into the project.
 */
export function isAllowedOrigin(origin) {
    return origin === undefined || origin === 'null' || /^https:\/\/([\w-]+\.)?figma\.com$/.test(origin);
}

/** Only loopback host names: blocks DNS rebinding (evil.example resolving to 127.0.0.1) */
export function isAllowedHost(host) {
    const name = String(host ?? '').replace(/:\d+$/, '');
    return ['localhost', '127.0.0.1', '[::1]'].includes(name);
}

/** `receive`: a local HTTP endpoint the Figma plugin posts frames to */
export function receive(ctx, { port = PORT, quiet = false } = {}) {
    const server = http.createServer((req, res) => {
        const origin = req.headers.origin;
        const send = (code, body) => {
            res.writeHead(code, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(body));
        };
        if (!isAllowedHost(req.headers.host)) return send(403, { error: 'forbidden host' });
        if (!isAllowedOrigin(origin)) return send(403, { error: 'forbidden origin' });
        if (origin) {
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Vary', 'Origin');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.setHeader('Access-Control-Allow-Private-Network', 'true');
        }
        if (req.method === 'OPTIONS') return send(204, {});
        if (req.method === 'GET' && req.url === '/ping') return send(200, { ok: true });
        if (req.method !== 'POST' || req.url !== '/save') return send(404, { error: 'not found' });
        if (Number(req.headers['content-length']) > MAX_BODY) return send(413, { error: 'too large' });

        const chunks = [];
        let size = 0;
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY) {
                send(413, { error: 'too large' });
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
                const dir = saveExport(ctx, body);
                const { root, meta } = body.spec;
                if (!quiet) console.log(c.green('✓'), ctx.rel(dir), c.dim(`${root.w}×${root.h}`), meta.url ?? '');
                send(200, { ok: true, dir: ctx.rel(dir) });
            } catch (e) {
                if (!quiet) console.error(c.red('✗'), e.message);
                send(400, { error: e.message });
            }
        });
    });
    server.on('error', (e) => {
        if (e.code === 'EADDRINUSE') console.error(c.red(`Port ${port} is busy: is another receiver already running?`));
        else console.error(c.red(e.message));
        process.exit(2);
    });
    server.listen(port, '127.0.0.1', () => {
        if (quiet) return;
        console.log(`Receiver listens on http://localhost:${port} and writes to ${ctx.rel(ctx.specsDir)}/`);
        console.log('In Figma run the Design Spec Export plugin, paste a frame link or select frames, press Export. Ctrl+C to stop.');
    });
    return server;
}
