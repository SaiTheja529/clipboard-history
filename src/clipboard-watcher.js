// Decides what to record from the clipboard.
const crypto = require('crypto');

// Marks that apps such as password managers put on secret or short-lived copies.
const SECRET_MARKS = ['org.nspasteboard.ConcealedType', 'org.nspasteboard.TransientType'];
const rawFormat = (type) => `electron application/osclipboard;format="${type}"`;

// changeCount gives the clipboard's change number, or null if it isn't known.
function createClipboardWatcher({
  clipboard, decode, history, intervalMs = 500, changeCount = () => null,
}) {
  let lastKey = null;
  let lastCount = null;
  let queue = Promise.resolve();
  let running = false;
  let timer;

  // Runs one job at a time, so a check never overlaps a write.
  function exclusive(job) {
    const result = queue.then(job);
    queue = result.catch(() => {});
    return result;
  }

  async function isSecret() {
    for (const mark of SECRET_MARKS) {
      if (await clipboard.has(rawFormat(mark))) return true;
    }
    return false;
  }

  async function readPng() {
    for (const item of await clipboard.read()) {
      if (item.types.includes('image/png')) {
        const blob = await item.getType('image/png');
        return Buffer.from(await blob.arrayBuffer());
      }
    }
    return null;
  }

  async function readContent() {
    const text = await clipboard.readText();
    if (text) return { key: `text:${text}`, text };
    const bytes = await readPng();
    if (!bytes) return null;
    return { key: `image:${crypto.createHash('sha256').update(bytes).digest('hex')}`, bytes };
  }

  // The marks are checked before and after reading, in case the clipboard changes in between.
  async function snapshot() {
    if (await isSecret()) return { secret: true };
    const content = await readContent();
    if (await isSecret()) return { secret: true };
    return content;
  }

  function record({ text, bytes }) {
    if (text) return history.addText(text);
    const decoded = decode(bytes);
    if (decoded) history.addImage({ bytes, ...decoded, source: 'clipboard' });
  }

  const checkOnce = () => exclusive(async () => {
    // Taken before reading, so a change made during the read is seen next time.
    const count = changeCount();
    if (count !== null && count === lastCount) return;
    const found = await snapshot();
    if (!found) return; // the content may still be arriving, so look again
    if (found.secret) {
      lastKey = null;
    } else if (found.key !== lastKey) {
      record(found);
      lastKey = found.key;
    }
    lastCount = count;
  });

  async function remember() {
    lastKey = (await snapshot())?.key ?? null;
  }

  const report = (err) => console.error('Could not check the clipboard:', err.message);

  async function tick() {
    await checkOnce().catch(report);
    if (running) timer = setTimeout(tick, intervalMs); // next check starts after this one ends
  }

  return {
    checkOnce,
    async start() {
      running = true;
      await exclusive(remember).catch(report); // don't record what is already there
      if (running) timer = setTimeout(tick, intervalMs);
    },
    stop() {
      running = false;
      clearTimeout(timer);
    },
    writeAndRemember: (write) => exclusive(async () => {
      await write();
      await remember();
    }),
  };
}

module.exports = { createClipboardWatcher };
