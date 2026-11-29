// Records new screenshots from the folder macOS saves them in. It only ever reads that folder.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { MAX_IMAGE_BYTES } = require('./history');

const SCREENSHOT_MARK = 'com.apple.metadata:kMDItemIsScreenCapture';
const PICTURE = /\.(png|jpe?g)$/i;
const MAX_WAITS = 100;

// Runs a command directly (no shell) and resolves with its output.
const run = (file, args) => new Promise((resolve, reject) => {
  execFile(file, args, (err, stdout) => (err ? reject(err) : resolve(stdout)));
});

async function screenshotFolder({ exec, home, desktop }) {
  try {
    const out = await exec('/usr/bin/defaults', ['read', 'com.apple.screencapture', 'location']);
    const dir = out.trim().replace(/^~(?=$|\/)/, home);
    if (dir && fs.statSync(dir).isDirectory()) return dir;
  } catch { /* no folder set, or it is gone */ }
  return desktop;
}

const isScreenshot = (filePath, exec) =>
  exec('/usr/bin/xattr', ['-p', SCREENSHOT_MARK, filePath]).then(() => true, () => false);

function createScreenshotWatcher({
  dir, history, decode, isScreenshot: marked, settleMs = 300, catchUpMs = 1000,
}) {
  const handled = new Set(); // file ids, so a rename isn't seen as a new file
  let startedAt = 0;
  let folderWatcher;
  let catchUp;

  const statOf = (file) => fs.promises.stat(file).catch(() => null);
  const pause = () => new Promise((r) => setTimeout(r, settleMs));

  // Resolves once the file has stopped growing, or null if it vanishes or never settles.
  async function settled(file) {
    let size = -1;
    for (let n = 0; n < MAX_WAITS && folderWatcher; n++) {
      const stat = await statOf(file);
      if (!stat) return null;
      if (stat.size > 0 && stat.size === size) return stat;
      size = stat.size;
      await pause();
    }
    return null;
  }

  // Returns false if the file should be looked at again later.
  async function take(file) {
    const stat = await settled(file);
    if (!stat || !(await marked(file))) return false;
    if (stat.size > MAX_IMAGE_BYTES) return true;
    const bytes = await fs.promises.readFile(file);
    const decoded = decode(bytes);
    if (!decoded || !folderWatcher) return false;
    history.addImage({ bytes, ...decoded, source: 'screenshot' });
    return true;
  }

  async function consider(name) {
    if (name.startsWith('.') || !PICTURE.test(name)) return;
    const file = path.join(dir, name);
    const stat = await statOf(file);
    if (!stat || stat.birthtimeMs < startedAt || handled.has(stat.ino)) return;
    handled.add(stat.ino);
    try {
      if (!(await take(file))) handled.delete(stat.ino);
    } catch (err) {
      handled.delete(stat.ino);
      console.error('Could not record a screenshot:', err.code || err.message);
    }
  }

  async function scan() {
    const names = await fs.promises.readdir(dir).catch(() => []);
    await Promise.all(names.map(consider));
  }

  return {
    async start() {
      try {
        // Reading the folder is what makes macOS ask for access.
        for (const name of await fs.promises.readdir(dir)) {
          const stat = await statOf(path.join(dir, name));
          if (stat) handled.add(stat.ino);
        }
        startedAt = Date.now();
        folderWatcher = fs.watch(dir, scan);
        folderWatcher.on('error', (err) => console.error('Stopped watching screenshots:', err.code));
        // Notices take a moment to begin, so look once more for anything missed.
        catchUp = setTimeout(scan, catchUpMs);
        return true;
      } catch {
        return false;
      }
    },
    stop() {
      clearTimeout(catchUp);
      folderWatcher?.close();
      folderWatcher = null;
    },
  };
}

module.exports = { run, screenshotFolder, isScreenshot, createScreenshotWatcher };
