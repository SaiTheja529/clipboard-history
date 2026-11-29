const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHistory } = require('../src/history');
const {
  screenshotFolder, isScreenshot, createScreenshotWatcher,
} = require('../src/screenshot-watcher');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const temp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));
async function until(condition) {
  for (let n = 0; n < 200 && !condition(); n++) await sleep(10);
}

async function setup(t, { before = () => {}, settleMs = 20 } = {}) {
  const dir = temp('shots-');
  before(dir);
  await sleep(10);
  const history = createHistory({ dir: temp('shothist-') });
  history.load();
  const decode = () => ({ ext: 'png', width: 1, height: 1, thumbBytes: Buffer.from('t') });
  const watcher = createScreenshotWatcher({
    dir, history, decode, settleMs,
    isScreenshot: async (file) => !path.basename(file).startsWith('plain'),
  });
  assert.strictEqual(await watcher.start(), true);
  t.after(() => watcher.stop());
  const put = (name, content = name) => fs.writeFileSync(path.join(dir, name), content);
  return { dir, history, put };
}

test('uses the macOS location, expanding ~', async () => {
  const home = temp('home-');
  fs.mkdirSync(path.join(home, 'Shots'));
  const calls = [];
  const exec = async (...args) => { calls.push(args); return '~/Shots\n'; };
  assert.strictEqual(await screenshotFolder({ exec, home, desktop: '/d' }), path.join(home, 'Shots'));
  assert.deepStrictEqual(calls,
    [['/usr/bin/defaults', ['read', 'com.apple.screencapture', 'location']]]);
});

test('falls back to the Desktop when unset or not a folder', async () => {
  const unset = async () => { throw new Error('does not exist'); };
  const missing = async () => '/no/such/folder';
  const empty = async () => '\n';
  for (const exec of [unset, missing, empty]) {
    assert.strictEqual(await screenshotFolder({ exec, home: '/h', desktop: '/d' }), '/d');
  }
});

test('the screenshot mark decides what is a screenshot', async () => {
  const calls = [];
  assert.strictEqual(await isScreenshot('/a b.png', async (...a) => { calls.push(a); }), true);
  assert.strictEqual(await isScreenshot('/x.png', async () => { throw new Error('none'); }), false);
  assert.deepStrictEqual(calls,
    [['/usr/bin/xattr', ['-p', 'com.apple.metadata:kMDItemIsScreenCapture', '/a b.png']]]);
});

test('a new marked PNG is recorded as a screenshot', async (t) => {
  const { history, put } = await setup(t);
  put('Screenshot 1.png');
  await until(() => history.items().length);
  assert.strictEqual(history.items().length, 1);
  assert.strictEqual(history.items()[0].source, 'screenshot');
});

// A Mac folder watcher can miss changes made just after it starts.
test('a screenshot taken before folder notices begin is still recorded', async (t) => {
  t.mock.method(fs, 'watch', () => ({ on() {}, close() {} }));
  const { history, put } = await setup(t);
  put('Screenshot early.png');
  await until(() => history.items().length);
  assert.strictEqual(history.items().length, 1);
});

test('files already there are ignored', async (t) => {
  const { history, put } = await setup(t, {
    before: (dir) => fs.writeFileSync(path.join(dir, 'old.png'), 'old'),
  });
  put('old.png', 'old, touched');
  await sleep(150);
  assert.strictEqual(history.items().length, 0);
});

test('renaming an old file does not record it', async (t) => {
  const { dir, history } = await setup(t, {
    before: (d) => fs.writeFileSync(path.join(d, 'old.png'), 'old'),
  });
  fs.renameSync(path.join(dir, 'old.png'), path.join(dir, 'renamed.png'));
  await sleep(150);
  assert.strictEqual(history.items().length, 0);
});

test('a screenshot removed from history stays removed when renamed', async (t) => {
  const { dir, history, put } = await setup(t);
  put('shot.png');
  await until(() => history.items().length);
  history.remove(history.items()[0].id);
  fs.renameSync(path.join(dir, 'shot.png'), path.join(dir, 'renamed.png'));
  await sleep(150);
  assert.strictEqual(history.items().length, 0);
});

test('unmarked, hidden and non-PNG/JPEG files are ignored', async (t) => {
  const { history, put } = await setup(t);
  put('plain.png'); put('.hidden.png'); put('notes.txt'); put('movie.mov');
  await sleep(150);
  assert.strictEqual(history.items().length, 0);
});

test('a file still being written is read once complete', async (t) => {
  const { dir, history, put } = await setup(t, { settleMs: 80 });
  put('slow.png', 'a');
  for (const part of 'bcd') {
    await sleep(25);
    fs.appendFileSync(path.join(dir, 'slow.png'), part);
  }
  await until(() => history.items().length);
  await sleep(150);
  assert.strictEqual(history.items().length, 1);
  assert.strictEqual(fs.readFileSync(history.imagePath(history.items()[0].file), 'utf8'), 'abcd');
});

test('the folder is left exactly as it was', async (t) => {
  const { dir, history, put } = await setup(t);
  put('shot.png', 'pixels');
  await until(() => history.items().length);
  history.remove(history.items()[0].id);
  assert.deepStrictEqual(fs.readdirSync(dir), ['shot.png']);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'shot.png'), 'utf8'), 'pixels');
});

test('start returns false when the folder cannot be read', async () => {
  const watcher = createScreenshotWatcher({ dir: '/no/such/folder' });
  assert.strictEqual(await watcher.start(), false);
  watcher.stop();
});
