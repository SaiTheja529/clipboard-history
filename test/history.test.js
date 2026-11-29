const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHistory, MAX_IMAGE_BYTES } = require('../src/history');

function fresh(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hist-'));
  const open = () => { const h = createHistory({ dir, ...options }); h.load(); return h; };
  return { dir, open, h: open(), file: path.join(dir, 'history.json'), images: path.join(dir, 'images') };
}
const img = (n) => ({
  bytes: Buffer.from(`image-${n}`), ext: 'png', width: 10, height: 20,
  thumbBytes: Buffer.from(`thumb-${n}`), source: 'clipboard',
});

test('adding the same text again moves it up and keeps id and pin', () => {
  const { h } = fresh();
  const a = h.addText('a'); h.togglePin(a.id); h.addText('b'); h.addText('a');
  assert.deepStrictEqual(h.items().map((i) => i.text), ['a', 'b']);
  assert.strictEqual(h.items()[0].id, a.id);
  assert.strictEqual(h.items()[0].pinned, true);
});

test('changes survive a restart', () => {
  const { h, open } = fresh({ now: () => 5 });
  h.addText('a'); h.addImage(img(1)); h.addText('b');
  assert.deepStrictEqual(open().items(), h.items());
});

test('same image bytes are stored once', () => {
  const { h } = fresh();
  h.addImage(img(1)); h.addImage(img(1));
  assert.strictEqual(h.items().length, 1);
});

test('an image entry has its files, size and source', () => {
  const { h } = fresh();
  const item = h.addImage({ ...img(1), source: 'screenshot' });
  assert.strictEqual(item.type, 'image');
  assert.strictEqual(item.source, 'screenshot');
  assert.deepStrictEqual([item.width, item.height], [10, 20]);
  assert.deepStrictEqual(fs.readFileSync(h.imagePath(item.file)), img(1).bytes);
  assert.deepStrictEqual(fs.readFileSync(h.imagePath(item.thumb)), img(1).thumbBytes);
});

test('images over 20 MB are skipped', () => {
  const { h } = fresh();
  assert.strictEqual(h.addImage({ ...img(1), bytes: Buffer.alloc(MAX_IMAGE_BYTES + 1) }), null);
  assert.strictEqual(h.items().length, 0);
});

test('limits count unpinned items by type and delete image files', () => {
  const { h, images } = fresh();
  const first = h.addImage(img(0)); h.togglePin(first.id);
  for (let n = 1; n <= 51; n++) h.addImage(img(n));
  for (let n = 0; n < 101; n++) h.addText(`t${n}`);
  const of = (type) => h.items().filter((i) => i.type === type);
  assert.strictEqual(of('image').length, 51);
  assert.strictEqual(of('text').length, 100);
  assert.ok(h.get(first.id));
  assert.strictEqual(fs.readdirSync(images).length, 102);
});

test('remove and clearUnpinned delete image files; pinned stay', () => {
  const { h, images } = fresh();
  const a = h.addImage(img(1)); const b = h.addImage(img(2)); h.addImage(img(3)); h.addText('x');
  h.togglePin(b.id);
  h.remove(a.id);
  assert.ok(!fs.existsSync(h.imagePath(a.file)) && !fs.existsSync(h.imagePath(a.thumb)));
  h.clearUnpinned();
  assert.deepStrictEqual(h.items().map((i) => i.id), [b.id]);
  assert.deepStrictEqual(fs.readdirSync(images).sort(), [b.file, b.thumb].sort());
});

test('ids stay unique when the clock does not move', () => {
  const { h } = fresh({ now: () => 5 });
  assert.notStrictEqual(h.addText('a').id, h.addText('b').id);
});

test('old entries become text items and broken ones are skipped', () => {
  const { file, open } = fresh();
  fs.writeFileSync(file, JSON.stringify([
    { id: 1, text: 'x', pinned: false, time: 1 }, { id: 2, text: {}, time: 2 }, null,
  ]));
  assert.deepStrictEqual(open().items(), [{ id: 1, type: 'text', text: 'x', pinned: false, time: 1 }]);
});

test('entries with a missing image are dropped and unused files removed', () => {
  const { h, open, images } = fresh();
  const gone = h.addImage(img(1)); const kept = h.addImage(img(2));
  fs.rmSync(h.imagePath(gone.file));
  fs.writeFileSync(path.join(images, 'stray.png'), 's');
  assert.deepStrictEqual(open().items().map((i) => i.id), [kept.id]);
  assert.deepStrictEqual(fs.readdirSync(images).sort(), [kept.file, kept.thumb].sort());
});

for (const [name, content] of [['not JSON', '{oops'], ['not a list', '{"a":1}']]) {
  test(`damaged history (${name}) is kept and its images survive two restarts`, () => {
    const { dir, file, images, open } = fresh();
    fs.mkdirSync(images);
    fs.writeFileSync(path.join(images, 'a.png'), 'a');
    fs.writeFileSync(file, content);
    open().addText('n');
    assert.deepStrictEqual(open().items().map((i) => i.text), ['n']);
    const names = fs.readdirSync(dir);
    const saved = names.find((n) => /^history\.corrupt-\d+\.json$/.test(n));
    const folder = names.find((n) => /^images\.corrupt-\d+$/.test(n));
    assert.strictEqual(fs.readFileSync(path.join(dir, saved), 'utf8'), content);
    assert.ok(fs.existsSync(path.join(dir, folder, 'a.png')));
  });
}

test('no unused files are removed when history.json is absent', () => {
  const { images, open } = fresh();
  fs.mkdirSync(images);
  fs.writeFileSync(path.join(images, 'a.png'), 'a');
  open();
  assert.ok(fs.existsSync(path.join(images, 'a.png')));
});

test('files are private, including an existing history file', () => {
  const { h, file, images, open } = fresh();
  const mode = (p) => fs.statSync(p).mode & 0o777;
  const item = h.addImage(img(1));
  assert.strictEqual(mode(file), 0o600);
  assert.strictEqual(mode(images), 0o700);
  assert.strictEqual(mode(h.imagePath(item.file)), 0o600);
  assert.strictEqual(mode(h.imagePath(item.thumb)), 0o600);
  fs.chmodSync(file, 0o644);
  open();
  assert.strictEqual(mode(file), 0o600);
});
