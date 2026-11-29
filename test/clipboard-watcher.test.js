const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHistory } = require('../src/history');
const { createClipboardWatcher } = require('../src/clipboard-watcher');

const CONCEALED = 'org.nspasteboard.ConcealedType';
const TRANSIENT = 'org.nspasteboard.TransientType';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fakeClipboard() {
  const c = {
    state: { text: '', png: null, marks: new Set() },
    set(next) { c.state = { text: '', png: null, marks: new Set(), ...next }; },
    has: async (format) => [...c.state.marks]
      .some((m) => format === `electron application/osclipboard;format="${m}"`),
    readText: async () => c.state.text,
    read: async () => (c.state.png
      ? [{ types: ['image/png'], getType: async () => new Blob([c.state.png]) }]
      : []),
  };
  return c;
}

function setup(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-'));
  const history = createHistory({ dir });
  history.load();
  const clipboard = fakeClipboard();
  const decode = () => ({ ext: 'png', width: 1, height: 1, thumbBytes: Buffer.from('t') });
  const watcher = createClipboardWatcher({ clipboard, decode, history, ...options });
  const texts = () => history.items().map((i) => i.text);
  return { history, clipboard, watcher, texts };
}

test('text wins when the clipboard has text and an image', async () => {
  const { clipboard, watcher, history } = setup();
  clipboard.set({ text: 'cell', png: Buffer.from('p') });
  await watcher.checkOnce();
  assert.deepStrictEqual(history.items().map((i) => i.type), ['text']);
});

test('an image alone becomes an image item from the clipboard', async () => {
  const { clipboard, watcher, history } = setup();
  clipboard.set({ png: Buffer.from('p') });
  await watcher.checkOnce();
  await watcher.checkOnce();
  assert.strictEqual(history.items().length, 1);
  assert.strictEqual(history.items()[0].type, 'image');
  assert.strictEqual(history.items()[0].source, 'clipboard');
});

test('an empty clipboard records nothing', async () => {
  const { watcher, history } = setup();
  await watcher.checkOnce();
  assert.strictEqual(history.items().length, 0);
});

for (const mark of [CONCEALED, TRANSIENT]) {
  test(`nothing is saved when marked ${mark}`, async () => {
    const { clipboard, watcher, history } = setup();
    clipboard.set({ text: 'hunter2', marks: new Set([mark]) });
    await watcher.checkOnce();
    assert.strictEqual(history.items().length, 0);
  });
}

test('a secret that arrives during a check is not saved', async () => {
  const { clipboard, watcher, history } = setup();
  clipboard.readText = async () => {
    clipboard.state.marks.add(CONCEALED);
    return 'hunter2';
  };
  await watcher.checkOnce();
  assert.strictEqual(history.items().length, 0);
});

test('copying A, a secret, then A again moves A to the top', async () => {
  const { clipboard, watcher, texts, history } = setup();
  clipboard.set({ text: 'A' }); await watcher.checkOnce();
  history.addText('B');
  clipboard.set({ text: 's', marks: new Set([CONCEALED]) }); await watcher.checkOnce();
  clipboard.set({ text: 'A' }); await watcher.checkOnce();
  assert.deepStrictEqual(texts(), ['A', 'B']);
});

test('what is on the clipboard at start is not recorded', async () => {
  const { clipboard, watcher, texts } = setup({ intervalMs: 5 });
  clipboard.set({ text: 'before' });
  await watcher.start();
  await sleep(30);
  clipboard.set({ text: 'after' });
  await sleep(30);
  watcher.stop();
  assert.deepStrictEqual(texts(), ['after']);
});

test('an image written from history is not recorded again', async () => {
  const { clipboard, watcher, history } = setup();
  clipboard.set({ png: Buffer.from('original') }); await watcher.checkOnce();
  clipboard.set({ text: 'other' }); await watcher.checkOnce();
  // The picture reaches the clipboard before the write has finished.
  const write = async () => { clipboard.set({ png: Buffer.from('re-encoded') }); await sleep(20); };
  const writing = watcher.writeAndRemember(write);
  await sleep(5);
  await Promise.all([writing, watcher.checkOnce()]);
  await watcher.checkOnce();
  assert.strictEqual(history.items().length, 2);
});

test('a failed read is survived and the next check works', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { clipboard, watcher, texts } = setup({ intervalMs: 5 });
  await watcher.start();
  const readText = clipboard.readText;
  let failures = 0;
  clipboard.readText = async () => {
    if (failures++ === 0) throw new Error('busy');
    return readText();
  };
  clipboard.set({ text: 'later' });
  await sleep(40);
  watcher.stop();
  assert.deepStrictEqual(texts(), ['later']);
});

test('a failed write does not block later checks', async () => {
  const { clipboard, watcher, texts } = setup();
  await assert.rejects(watcher.writeAndRemember(async () => { throw new Error('no'); }));
  clipboard.set({ text: 'x' });
  await watcher.checkOnce();
  assert.deepStrictEqual(texts(), ['x']);
});

// A change number lets the watcher skip reading a clipboard that has not changed.
function counted(first = 1) {
  const change = { number: first, reads: 0 };
  const made = setup({ changeCount: () => change.number });
  const readText = made.clipboard.readText;
  made.clipboard.readText = async () => { change.reads++; return readText(); };
  return { ...made, change };
}

test('an unchanged clipboard is not read again', async () => {
  const { clipboard, watcher, texts, change } = counted();
  clipboard.set({ text: 'a' });
  for (let n = 0; n < 3; n++) await watcher.checkOnce();
  assert.strictEqual(change.reads, 1);
  clipboard.set({ text: 'b' }); change.number = 2;
  await watcher.checkOnce();
  assert.strictEqual(change.reads, 2);
  assert.deepStrictEqual(texts(), ['b', 'a']);
});

test('an unchanged secret is not read again', async () => {
  const { clipboard, watcher, change, history } = counted();
  clipboard.set({ text: 's', marks: new Set([CONCEALED]) });
  let checks = 0;
  const has = clipboard.has;
  clipboard.has = async (format) => { checks++; return has(format); };
  await watcher.checkOnce();
  const first = checks;
  await watcher.checkOnce();
  assert.strictEqual(checks, first);
  assert.strictEqual(change.reads, 0);
  assert.strictEqual(history.items().length, 0);
});

test('without a change number every check reads', async () => {
  const { clipboard, watcher, change } = counted(null);
  clipboard.set({ text: 'a' });
  for (let n = 0; n < 3; n++) await watcher.checkOnce();
  assert.strictEqual(change.reads, 3);
});

test('an empty read is tried again, as the content may still be arriving', async () => {
  const { clipboard, watcher, texts } = counted();
  await watcher.checkOnce();
  clipboard.set({ text: 'late' });
  await watcher.checkOnce();
  assert.deepStrictEqual(texts(), ['late']);
});

test('a failed read is tried again with the same number', async () => {
  const { clipboard, watcher, texts } = counted();
  clipboard.set({ text: 'a' });
  const readText = clipboard.readText;
  let failed = false;
  clipboard.readText = async () => {
    if (!failed) { failed = true; throw new Error('busy'); }
    return readText();
  };
  await assert.rejects(watcher.checkOnce());
  await watcher.checkOnce();
  assert.deepStrictEqual(texts(), ['a']);
});

test('a change during a read is picked up next time', async () => {
  const { clipboard, watcher, texts, change } = counted();
  clipboard.set({ text: 'a' });
  const readText = clipboard.readText;
  clipboard.readText = async () => {
    const text = await readText();
    if (change.number === 1) { change.number = 2; clipboard.set({ text: 'b' }); }
    return text;
  };
  await watcher.checkOnce();
  await watcher.checkOnce();
  assert.deepStrictEqual(texts(), ['b', 'a']);
});
