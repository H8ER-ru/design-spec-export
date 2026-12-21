import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { isAllowedHost, isAllowedOrigin, receive } from '../src/receive.mjs';
import { resolveContext } from '../src/util.mjs';

const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'design-spec-export-recv-'));
let server;
let port;

before(async () => {
    server = receive(resolveContext({}, cwd), { port: 0, quiet: true });
    await new Promise((r) => server.once('listening', r));
    port = server.address().port;
});
after(() => server.close());

/** Raw request so Host and Origin can be set freely */
function request({ method = 'GET', url = '/ping', headers = {}, body } = {}) {
    return new Promise((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { host: `localhost:${port}`, ...headers } }, (res) => {
            let data = '';
            res.on('data', (d) => (data += d));
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

const spec = { meta: { nodeId: '1:1', scale: 2 }, root: { w: 100, h: 100 } };
const payload = JSON.stringify({ ticket: 'T-1', slug: 'home', spec, png: '' });

test('origin and host rules', () => {
    assert.ok(isAllowedOrigin(undefined));
    assert.ok(isAllowedOrigin('null'));
    assert.ok(isAllowedOrigin('https://www.figma.com'));
    assert.ok(!isAllowedOrigin('https://evil.example'));
    assert.ok(!isAllowedOrigin('https://figma.com.evil.example'));
    assert.ok(isAllowedHost('localhost:4545'));
    assert.ok(isAllowedHost('127.0.0.1:4545'));
    assert.ok(!isAllowedHost('evil.example:4545'));
});

test('the Figma plugin (Origin: null) can save', async () => {
    const pre = await request({ method: 'OPTIONS', url: '/save', headers: { origin: 'null' } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers['access-control-allow-origin'], 'null');
    const r = await request({ method: 'POST', url: '/save', headers: { origin: 'null', 'content-type': 'application/json' }, body: payload });
    assert.equal(r.status, 200);
    assert.ok(fs.existsSync(path.join(cwd, 'design-specs', 'T-1', 'home', 'spec.json')));
});

test('web pages and rebinding hosts are refused', async () => {
    const evil = await request({ method: 'POST', url: '/save', headers: { origin: 'https://evil.example' }, body: payload });
    assert.equal(evil.status, 403);
    assert.equal(evil.headers['access-control-allow-origin'], undefined);
    const rebinding = await request({ headers: { host: `evil.example:${port}` } });
    assert.equal(rebinding.status, 403);
});

test('oversized uploads are refused', async () => {
    const r = await request({ method: 'POST', url: '/save', headers: { 'content-length': String(200 * 1024 * 1024) } });
    assert.equal(r.status, 413);
});
