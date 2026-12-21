// End-to-end check of the CLI against the demo page.
// The demo spec is hand-written (it mirrors what the Figma plugin exports for index.html);
// the reference picture is rendered here, so the pixel step is stable across machines and fonts.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = path.resolve(here, '../../packages/cli/bin/design-spec-export.mjs');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'design-spec-export-e2e-'));
fs.cpSync(path.join(here, 'design-specs'), path.join(work, 'design-specs'), { recursive: true });
const frameDir = path.join(work, 'design-specs', 'DEMO', 'card');

const server = http.createServer((req, res) => {
    const file = path.join(here, new URL(req.url, 'http://x').pathname);
    if (!file.startsWith(here) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end();
        return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

// Async on purpose: this process also serves the demo page
const run = (...args) =>
    new Promise((resolve) => {
        const child = spawn(process.execPath, [bin, ...args, '--base-url', baseUrl], {
            cwd: work,
            env: { ...process.env, NO_COLOR: '1' },
        });
        let stdout = '';
        child.stdout.on('data', (d) => (stdout += d));
        child.stdout.pipe(process.stdout);
        child.stderr.pipe(process.stderr);
        child.on('close', (status) => resolve({ status, stdout }));
    });
const report = () => JSON.parse(fs.readFileSync(path.join(frameDir, '.check', 'report.json'), 'utf8'));

try {
    // Reference: the page as it should look
    const browser = await chromium.launch();
    const context = await browser.newContext({
        viewport: { width: 440, height: 400 },
        deviceScaleFactor: 2,
        userAgent: devices['Desktop Chrome'].userAgent,
    });
    const page = await context.newPage();
    await page.goto(baseUrl + '/index.html');
    await page.evaluate(() => document.fonts.ready);
    fs.writeFileSync(path.join(frameDir, 'reference@2x.png'), await page.locator('.card').screenshot());
    await browser.close();

    console.log('▶ matching page');
    let r = await run('check', 'design-specs/DEMO');
    assert.equal(r.status, 0, 'matching page must pass');
    assert.equal(report().ok, true);

    console.log('\n▶ broken page');
    r = await run('check', 'design-specs/DEMO', '--url', '/index.html?broken');
    assert.equal(r.status, 1, 'broken page must fail');
    const rep = report();
    const issues = (key) => rep.blocks.find((b) => b.key === key).issues.join('; ');
    assert.match(issues('Card'), /padding 20 24 24 24 → 24 24 24 24/);
    assert.match(issues('Button'), /background #1d4ed8 → #2563eb/);
    assert.ok(rep.texts.find((t) => t.text === 'Pro plan').issues.some((i) => i.includes('y -4')));

    console.log('\n▶ find by link');
    r = await run('find', 'https://www.figma.com/design/DEMOFILEKEY/Demo?node-id=1-4');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /design-specs\/DEMO\/card/);

    console.log('\ne2e: OK');
} finally {
    server.close();
    fs.rmSync(work, { recursive: true, force: true });
}
