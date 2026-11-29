const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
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

// A panel never takes over from the app you are in, so the app must not hide itself:
// only the popup closes, and your screen stays where it is.
test('choosing an item closes only the popup', async () => {
  const s = await boot({ saved: [{ id: 1, text: 'old one', pinned: false, time: 1 }] });
  await s.on['copy-item']({}, 1);
  assert.strictEqual(s.hidden, 1);
  assert.strictEqual(s.appHidden, 0);
});

test('Escape closes only the popup', async () => {
  const s = await boot();
  s.on['hide']({});
  assert.strictEqual(s.hidden, 1);
  assert.strictEqual(s.appHidden, 0);
});

test('the popup is a panel, which opens without taking over from your app', async () => {
  const s = await boot();
  assert.strictEqual(s.windowOptions.type, 'panel');
});

const picture = {
  saved: [
    { id: 1, type: 'image', file: 'a.png', thumb: 'a.thumb.png', hash: 'a', width: 30, height: 20, source: 'screenshot', pinned: false, time: 1 },
    { id: 2, type: 'text', text: 'newer', pinned: false, time: 2 },
  ],
  images: { 'a.png': 'full', 'a.thumb.png': 'small' },
};
const dataUrl = (content) => `data:image/png;base64,${Buffer.from(content).toString('base64')}`;

test('popup receives labels and thumbnails for images', async () => {
  const s = await boot(picture);
  assert.deepStrictEqual(s.history()[1], {
    id: 1, type: 'image', text: 'Screenshot', width: 30, height: 20,
    thumbUrl: dataUrl('small'), pinned: false, time: 1,
  });
});

test('get-image returns the full picture, or null for unknown ids', async () => {
  const s = await boot(picture);
  assert.strictEqual(s.handle['get-image']({}, 1), dataUrl('full'));
  assert.strictEqual(s.handle['get-image']({}, 2), null);
  assert.strictEqual(s.handle['get-image']({}, 99), null);
});

test('choosing an image writes image/png, moves it to the top, closes', async () => {
  const s = await boot(picture);
  await s.on['copy-item']({}, 1);
  assert.deepStrictEqual(s.written, ['image/png']);
  assert.strictEqual(s.png.toString(), 'full');
  assert.strictEqual(s.hidden, 1);
  await sleep(700); // the watcher must not record it as a new item
  assert.deepStrictEqual(s.history().map((i) => i.id), [1, 2]);
});

test('a saved JPEG is put on the clipboard as PNG', async () => {
  const s = await boot({
    saved: [{ id: 1, type: 'image', file: 'a.jpg', thumb: 'a.thumb.png', hash: 'a', pinned: false, time: 1 }],
    images: { 'a.jpg': 'jpeg', 'a.thumb.png': 'small' },
  });
  await s.on['copy-item']({}, 1);
  assert.strictEqual(s.png.toString(), 'as-png:jpeg');
});

test('pressing the shortcut again closes only the popup', async () => {
  const s = await boot();
  s.shortcut();
  assert.strictEqual(s.visible, true);
  s.shortcut();
  assert.strictEqual(s.visible, false);
  assert.strictEqual(s.appHidden, 0);
});

test('clicking elsewhere only hides the popup', async () => {
  const s = await boot();
  s.shortcut();
  s.windowEvents.blur();
  assert.strictEqual(s.visible, false);
  assert.strictEqual(s.appHidden, 0);
});

test('window is 760 by 490 with a translucent background', async () => {
  const { windowOptions: o } = await boot();
  assert.deepStrictEqual(
    [o.width, o.height, o.vibrancy, o.visualEffectState, o.backgroundColor],
    [760, 490, 'popover', 'active', '#00000000'],
  );
});

test('menu says when screenshots are unavailable', async () => {
  const label = 'Screenshots unavailable (no folder access)';
  const off = await boot({ screenshots: false });
  assert.strictEqual(off.menu.find((i) => i.label === label).enabled, false);
  const on = await boot();
  assert.strictEqual(on.menu.find((i) => i.label === label), undefined);
});

test('clear history keeps pinned items', async () => {
  const s = await boot({ saved: [
    { id: 1, text: 'pinned', pinned: true, time: 1 }, { id: 2, text: 'gone', pinned: false, time: 2 },
  ] });
  s.menu.find((i) => i.label === 'Clear history').click();
  assert.deepStrictEqual(s.history().map((i) => i.text), ['pinned']);
});

test('pin and delete return the updated list', async () => {
  const s = await boot(picture);
  assert.strictEqual(s.handle['toggle-pin']({}, 2).find((i) => i.id === 2).pinned, true);
  assert.deepStrictEqual(s.handle['delete-item']({}, 1).map((i) => i.id), [2]);
});

// The installed app has a different name, but must find the same history.
test('the data folder keeps its name, and is set before the single-copy lock', async () => {
  const s = await boot();
  assert.deepStrictEqual(s.appCalls, [
    ['setPath', 'userData', path.join(s.dir, 'clipboard-history')],
    ['lock'],
  ]);
});
