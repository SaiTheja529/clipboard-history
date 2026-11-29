const test = require('node:test');
const assert = require('node:assert');
const { visibleItems, timeAgo, keyAction, latestOnly } = require('../renderer/view-model');

const items = [
  { id: 1, type: 'text', text: 'Old pinned', pinned: true, time: 1 },
  { id: 2, type: 'image', text: 'Screenshot', pinned: false, time: 2 },
  { id: 3, type: 'image', text: 'Image', pinned: false, time: 3 },
  { id: 4, type: 'text', text: 'new screen name', pinned: false, time: 4 },
];
const ids = (query, filter) => visibleItems(items, query, filter).map((i) => i.id);

test('pinned first, then newest; filters and search apply', () => {
  assert.deepStrictEqual(ids('', 'all'), [1, 4, 3, 2]);
  assert.deepStrictEqual(ids('', 'text'), [1, 4]);
  assert.deepStrictEqual(ids('', 'images'), [3, 2]);
  assert.deepStrictEqual(ids('', 'pinned'), [1]);
  assert.deepStrictEqual(ids('SCREEN', 'all'), [4, 2]);
  assert.deepStrictEqual(ids('screen', 'images'), [2]);
});

test('time wording', () => {
  assert.deepStrictEqual(
    [30e3, 120e3, 3600e3, 25 * 3600e3, 72 * 3600e3].map((d) => timeAgo(0, d)),
    ['just now', '2 min ago', '1 hr ago', 'yesterday', '3 days ago'],
  );
});

test('keys', () => {
  const act = (key, extra = {}) => keyAction({ key, target: { tagName: 'INPUT' }, ...extra });
  const cmd = { metaKey: true };
  assert.deepStrictEqual(act('ArrowDown'), { type: 'move', delta: 1 });
  assert.deepStrictEqual(act('ArrowUp'), { type: 'move', delta: -1 });
  assert.deepStrictEqual(act('Enter'), { type: 'copy' });
  assert.deepStrictEqual(act('1', cmd), { type: 'pick', index: 0 });
  assert.deepStrictEqual(act('9', cmd), { type: 'pick', index: 8 });
  assert.deepStrictEqual(act('p', cmd), { type: 'pin' });
  assert.deepStrictEqual(act('Backspace', cmd), { type: 'delete' });
  assert.deepStrictEqual(act('Escape'), { type: 'close' });
  for (const nothing of [
    act('p'), act('1'), act('0', cmd), act('Backspace'), act('a', cmd),
    act('Enter', { isComposing: true }), act('Escape', { isComposing: true }),
    act('Enter', { target: { tagName: 'BUTTON' } }), act('Enter', { repeat: true }),
  ]) assert.strictEqual(nothing, null);
});

test('a slow older preview never replaces a newer one', async () => {
  const finish = {};
  const load = latestOnly((id) => new Promise((resolve) => { finish[id] = resolve; }));
  const first = load(1);
  const second = load(2);
  finish[2]('two');
  finish[1]('one');
  assert.strictEqual(await first, undefined);
  assert.strictEqual(await second, 'two');
});
