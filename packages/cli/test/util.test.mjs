import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colorDiff, parseArgs, parseFigmaLink } from '../src/util.mjs';

test('parseFigmaLink reads fileKey and node-id', () => {
    assert.deepEqual(parseFigmaLink('https://www.figma.com/design/AbC123/My-file?node-id=12-345&t=x'), {
        fileKey: 'AbC123',
        nodeId: '12:345',
    });
    assert.equal(parseFigmaLink('https://www.figma.com/design/AbC/x/branch/BrK/y?node-id=1-2').fileKey, 'BrK');
    assert.equal(parseFigmaLink('https://www.figma.com/design/AbC/x?node-id=I12-345%3B67-89').nodeId, 'I12:345;67:89');
    assert.throws(() => parseFigmaLink('https://www.figma.com/design/AbC/x'), /node-id/);
});

test('colorDiff compares channels and alpha', () => {
    assert.equal(colorDiff('#ff0000', undefined, 'rgb(255, 0, 0)').diff, 0);
    assert.equal(colorDiff('#ff0000', undefined, 'rgb(250, 0, 0)').diff, 5);
    assert.equal(colorDiff('#000000', 0.5, 'rgba(0, 0, 0, 0.5)').diff, 0);
    assert.equal(colorDiff('#000000', undefined, 'transparent').diff, 255);
});

test('parseArgs handles flags, values and positionals', () => {
    assert.deepEqual(parseArgs(['a', '--url', '/x', '--headed', '--dir=specs', 'b']), {
        _: ['a', 'b'],
        url: '/x',
        headed: true,
        dir: 'specs',
    });
});
