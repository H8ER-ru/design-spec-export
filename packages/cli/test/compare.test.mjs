import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS } from '../src/check.mjs';
import { compareBlocks, compareTexts } from '../src/compare.mjs';

const style = { chars: 5, fontFamily: 'Inter', fontWeight: 600, fontSize: 24, lineHeight: 32, letterSpacing: 0, color: '#18181b' };
const spec = {
    meta: {},
    root: {
        id: '1:1',
        name: 'Card',
        type: 'FRAME',
        x: 0,
        y: 0,
        w: 360,
        h: 200,
        radius: 16,
        fills: [{ type: 'SOLID', color: '#ffffff' }],
        layout: { mode: 'VERTICAL', padding: [24, 24, 24, 24], gap: 12, primaryAlign: 'MIN', counterAlign: 'MIN' },
        children: [{ id: '1:2', name: 'Title', type: 'TEXT', text: 'Hello', align: 'LEFT', x: 24, y: 24, w: 100, h: 32, style }],
    },
};
const domText = {
    text: 'Hello',
    tag: 'h2',
    cls: 'title',
    box: { x: 24, y: 24, w: 60, h: 32 },
    fontSize: 24,
    lineHeight: 32,
    fontWeight: 600,
    letterSpacing: 0,
    fontFamily: 'Inter, sans-serif',
    color: 'rgb(24, 24, 27)',
    textTransform: 'none',
};
const domBlock = {
    box: { x: 0, y: 0, w: 360, h: 200 },
    padding: [24, 24, 24, 24],
    rowGap: 12,
    columnGap: 12,
    radius: [16, 16, 16, 16],
    background: 'rgb(255, 255, 255)',
    border: [0, 0, 0, 0],
    borderColor: 'rgb(0, 0, 0)',
    boxShadow: 'none',
};

test('matching text has no issues', () => {
    const [r] = compareTexts(spec, [domText], DEFAULTS);
    assert.deepEqual(r.issues, []);
});

test('text differences are reported', () => {
    const [r] = compareTexts(spec, [{ ...domText, fontSize: 20, box: { ...domText.box, y: 30 } }], DEFAULTS);
    assert.ok(r.issues.some((i) => i.startsWith('font-size 20px → 24px')));
    assert.ok(r.issues.some((i) => i.includes('y +6')));
});

test('missing and ignored texts', () => {
    assert.equal(compareTexts(spec, [], DEFAULTS)[0].missing, true);
    assert.equal(compareTexts(spec, [], { ...DEFAULTS, ignore: ['Title'] }).length, 0);
});

test('block comparison', () => {
    assert.deepEqual(compareBlocks(spec, { Card: domBlock }, DEFAULTS)[0].issues, []);
    const [r] = compareBlocks(spec, { Card: { ...domBlock, padding: [20, 24, 24, 24], background: 'rgb(0, 0, 0)' } }, DEFAULTS);
    assert.ok(r.issues.some((i) => i.startsWith('padding')));
    assert.ok(r.issues.some((i) => i.startsWith('background')));
    assert.match(compareBlocks(spec, { Nope: domBlock }, DEFAULTS)[0].issues[0], /no layer/);
});
