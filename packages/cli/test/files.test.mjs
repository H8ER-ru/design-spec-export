import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { findByLink, resolveTargets } from '../src/find.mjs';
import { init } from '../src/init.mjs';
import { saveExport } from '../src/receive.mjs';
import { resolveContext } from '../src/util.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'design-spec-export-'));
const spec = (nodeId) => ({
    meta: { name: 'Main', nodeId, fileKey: 'KEY', page: 'P', exportedAt: '2026-01-01T00:00:00Z', scale: 2 },
    root: { id: nodeId, name: 'Main', type: 'FRAME', w: 375, h: 800, children: [{ id: '9:9', name: 'Inner', type: 'FRAME' }] },
});

test('saveExport writes files, keeps check.json and separates same-named frames', () => {
    const ctx = resolveContext({}, tmp());
    const dir = saveExport(ctx, { ticket: 'DEV-1', slug: 'main', spec: spec('1:2'), png: '' });
    assert.ok(fs.existsSync(path.join(dir, 'reference@2x.png')));
    const check = JSON.parse(fs.readFileSync(path.join(dir, 'check.json'), 'utf8'));
    assert.equal(check.device, 'mobile');
    fs.writeFileSync(path.join(dir, 'check.json'), '{"url":"/x"}');
    assert.equal(saveExport(ctx, { ticket: 'DEV-1', slug: 'main', spec: spec('1:2'), png: '' }), dir);
    assert.equal(fs.readFileSync(path.join(dir, 'check.json'), 'utf8'), '{"url":"/x"}');
    assert.equal(path.basename(saveExport(ctx, { ticket: 'DEV-1', slug: 'main', spec: spec('3:4'), png: '' })), 'main-2');
    assert.throws(() => saveExport(ctx, { ticket: '../x', slug: 'main', spec: spec('1:2'), png: '' }), /bad ticket/);
});

test('find by link and resolve targets', () => {
    const ctx = resolveContext({}, tmp());
    const dir = saveExport(ctx, { ticket: 'DEV-1', slug: 'main', spec: spec('1:2'), png: '' });
    assert.deepEqual(findByLink(ctx, 'https://www.figma.com/design/KEY/f?node-id=1-2').exact, [dir]);
    assert.equal(findByLink(ctx, 'https://www.figma.com/design/KEY/f?node-id=9-9').containing[0].layer, 'Inner');
    assert.deepEqual(findByLink(ctx, 'https://www.figma.com/design/OTHER/f?node-id=1-2').exact, []);
    assert.deepEqual(resolveTargets(ctx, 'DEV-1'), [dir]);
    assert.deepEqual(resolveTargets(ctx, 'design-specs/DEV-1/main'), [dir]);
});

test('init creates the specs folder and rules once', () => {
    const cwd = tmp();
    const ctx = resolveContext({}, cwd);
    const log = console.log;
    console.log = () => {};
    try {
        init(ctx, { cursor: true, 'agents-md': true });
        init(ctx, { cursor: true, 'agents-md': true });
    } finally {
        console.log = log;
    }
    assert.ok(fs.existsSync(path.join(cwd, 'design-specs', '.gitkeep')));
    assert.equal(fs.readFileSync(path.join(cwd, '.gitignore'), 'utf8'), 'design-specs/**/.check/\n');
    assert.ok(fs.existsSync(path.join(cwd, '.cursor', 'rules', 'design-spec-export.mdc')));
    const agents = fs.readFileSync(path.join(cwd, 'AGENTS.md'), 'utf8');
    assert.equal(agents.split('<!-- design-spec-export -->').length, 2);
});
