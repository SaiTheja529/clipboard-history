const test = require('node:test');
const assert = require('node:assert');
const { boot, sleep } = require('./helpers/electron-stub');

test('saves copied text as text, once each, newest first', async () => {
  const s = await boot();
  s.clip = 'first';
  await sleep(1200);
  s.clip = 'second';
  await sleep(1200);
  assert.deepStrictEqual(s.history().map((i) => i.text), ['second', 'first']);
});

test('choosing an item puts it on the clipboard and closes the popup', async () => {
  const s = await boot({ saved: [{ id: 1, text: 'old one', pinned: false, time: 1 }] });
  assert.ok(s.on['copy-item'], 'no copy-item handler');
  await s.on['copy-item']({}, 1);
  assert.strictEqual(s.clip, 'old one');
  assert.strictEqual(s.hidden, 1);
});

test('drops saved entries that have no real text', async () => {
  const s = await boot({
    saved: [
      { id: 1, text: {}, pinned: false, time: 1 },
      { id: 2, text: 'keep me', pinned: true, time: 2 },
    ],
  });
  assert.deepStrictEqual(s.history().map((i) => i.text), ['keep me']);
});

test('warns when the shortcut cannot be registered', async () => {
  const s = await boot({ registers: false });
  assert.ok(s.warnings.some((w) => w.includes('CommandOrControl+Shift+H')), 'no warning');
});

test('popup is allowed over full-screen apps', async () => {
  const s = await boot();
  assert.deepStrictEqual(s.workspaces, [true, { visibleOnFullScreen: true }]);
});

test('choosing an item hands focus back to the previous app', { skip: process.platform !== 'darwin' }, async () => {
  const s = await boot({ saved: [{ id: 1, text: 'old one', pinned: false, time: 1 }] });
  await s.on['copy-item']({}, 1);
  assert.strictEqual(s.appHidden, 1);
});

test('Escape closes the popup and hands focus back', { skip: process.platform !== 'darwin' }, async () => {
  const s = await boot();
  s.on['hide']({});
  assert.strictEqual(s.hidden, 1);
  assert.strictEqual(s.appHidden, 1);
});
