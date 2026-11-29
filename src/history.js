// The clipboard history: the list, its limits, saving, and the image files.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_TEXT = 100;
const MAX_IMAGES = 50;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const LIMITS = { text: MAX_TEXT, image: MAX_IMAGES };

function createHistory({ dir, now = Date.now }) {
  const dataFile = path.join(dir, 'history.json');
  const imagesDir = path.join(dir, 'images');
  let list = []; // most recent first
  let lastId = 0;

  const imagePath = (name) => path.join(imagesDir, path.basename(name));

  function save() {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${dataFile}.tmp`;
    fs.rmSync(tmp, { force: true });
    fs.writeFileSync(tmp, JSON.stringify(list), { mode: 0o600 });
    fs.renameSync(tmp, dataFile); // replaced in one step
  }

  function deleteFiles(item) {
    for (const name of [item.file, item.thumb]) {
      if (name) fs.rmSync(imagePath(name), { force: true });
    }
  }

  // Keep every pinned item, and the newest unpinned items of each type.
  function trim() {
    const count = { text: 0, image: 0 };
    list = list.filter((item) => {
      if (item.pinned || ++count[item.type] <= LIMITS[item.type]) return true;
      deleteFiles(item);
      return false;
    });
  }

  // A saved entry, tidied up, or null if it can't be used.
  function usable(entry) {
    if (!entry || typeof entry.id !== 'number') return null;
    const type = entry.type ?? 'text';
    if (type === 'text') return typeof entry.text === 'string' ? { ...entry, type } : null;
    if (type !== 'image' || typeof entry.file !== 'string') return null;
    return fs.existsSync(imagePath(entry.file)) ? entry : null;
  }

  // Keep a damaged history, and its images, out of harm's way.
  function setAside() {
    const stamp = now();
    fs.renameSync(dataFile, path.join(dir, `history.corrupt-${stamp}.json`));
    if (fs.existsSync(imagesDir)) fs.renameSync(imagesDir, `${imagesDir}.corrupt-${stamp}`);
  }

  function removeUnusedImages() {
    if (!fs.existsSync(imagesDir)) return;
    const used = new Set(list.flatMap((i) => [i.file, i.thumb]));
    for (const name of fs.readdirSync(imagesDir)) {
      if (!used.has(name)) fs.rmSync(imagePath(name), { force: true });
    }
  }

  function load() {
    list = [];
    let data;
    try {
      data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') setAside();
      return;
    }
    if (!Array.isArray(data)) return setAside();
    fs.chmodSync(dataFile, 0o600);
    list = data.map(usable).filter(Boolean).sort((a, b) => b.time - a.time);
    lastId = list.reduce((max, i) => Math.max(max, i.id), 0);
    removeUnusedImages();
  }

  const get = (id) => list.find((i) => i.id === id);

  function add(fields) {
    const time = now();
    lastId = Math.max(time, lastId + 1);
    const item = { id: lastId, pinned: false, time, ...fields };
    list.unshift(item);
    trim();
    save();
    return item;
  }

  // Move an item to the top.
  function touch(id) {
    const item = get(id);
    if (!item) return;
    item.time = now();
    list = [item, ...list.filter((i) => i !== item)];
    save();
  }

  function addText(text) {
    const existing = list.find((i) => i.type === 'text' && i.text === text);
    if (!existing) return add({ type: 'text', text });
    touch(existing.id);
    return existing;
  }

  function addImage({ bytes, ext, width, height, thumbBytes, source }) {
    if (bytes.length > MAX_IMAGE_BYTES) return null;
    const hash = crypto.createHash('sha256').update(bytes).digest('hex');
    const existing = list.find((i) => i.hash === hash);
    if (existing) {
      existing.source = source;
      touch(existing.id);
      return existing;
    }
    fs.mkdirSync(imagesDir, { recursive: true, mode: 0o700 });
    const file = `${hash}.${ext === 'jpg' ? 'jpg' : 'png'}`;
    const thumb = `${hash}.thumb.png`;
    fs.writeFileSync(imagePath(file), bytes, { mode: 0o600 });
    fs.writeFileSync(imagePath(thumb), thumbBytes, { mode: 0o600 });
    return add({ type: 'image', hash, file, thumb, width, height, source });
  }

  function togglePin(id) {
    const item = get(id);
    if (!item) return;
    item.pinned = !item.pinned;
    save();
  }

  function removeWhere(unwanted) {
    list = list.filter((item) => {
      if (!unwanted(item)) return true;
      deleteFiles(item);
      return false;
    });
    save();
  }

  return {
    load,
    items: () => list.slice(),
    get,
    addText,
    addImage,
    touch,
    togglePin,
    remove: (id) => removeWhere((i) => i.id === id),
    clearUnpinned: () => removeWhere((i) => !i.pinned),
    imagePath,
  };
}

module.exports = { createHistory, MAX_TEXT, MAX_IMAGES, MAX_IMAGE_BYTES };
