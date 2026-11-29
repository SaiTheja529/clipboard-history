// Loads main.js against a stand-in for Electron.
// The stand-in clipboard returns Promises, as Electron 45 does.
const Module = require('module');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAIN = path.join(__dirname, '..', '..', 'main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot({
  saved, images = {}, clip = 'before-start', registers = true, screenshots = true,
} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cliptest-'));
  if (saved) fs.writeFileSync(path.join(dir, 'history.json'), JSON.stringify(saved));
  if (Object.keys(images).length) fs.mkdirSync(path.join(dir, 'images'));
  for (const [name, content] of Object.entries(images)) {
    fs.writeFileSync(path.join(dir, 'images', name), content);
  }
  const s = {
    clip, png: null, handle: {}, on: {}, hidden: 0, appHidden: 0, visible: false,
    windowOptions: null, windowEvents: {}, workspaces: null, menu: null, shortcut: null,
    warnings: [], appCalls: [], dir,
  };
  class BrowserWindow {
    constructor(options) { s.windowOptions = options; this.webContents = { send() {} }; }
    loadFile() {}
    on(event, handler) { s.windowEvents[event] = handler; }
    isVisible() { return s.visible; }
    center() {}
    show() { s.visible = true; }
    focus() {}
    hide() { s.visible = false; s.hidden++; }
    setVisibleOnAllWorkspaces(...a) { s.workspaces = a; }
  }
  class ClipboardItem {
    constructor(data) { this.data = data; this.types = Object.keys(data); }
    async getType(type) { return this.data[type]; }
  }
  const picture = (bytes) => ({
    isEmpty: () => false,
    getSize: () => ({ width: 10, height: 10 }),
    resize: () => picture(Buffer.from('thumb')),
    toPNG: () => Buffer.concat([Buffer.from('as-png:'), bytes]),
  });
  const electron = {
    app: {
      getPath: () => dir, quit() {},
      setPath: (name, value) => { s.appCalls.push(['setPath', name, value]); },
      requestSingleInstanceLock: () => { s.appCalls.push(['lock']); return true; },
      whenReady: () => Promise.resolve(), on() {}, dock: { hide() {} },
      hide: () => { s.appHidden++; },
    },
    BrowserWindow,
    ClipboardItem,
    Tray: class { setTitle() {} on() {} setContextMenu(menu) { s.menu = menu; } },
    Menu: { buildFromTemplate: (t) => t },
    clipboard: {
      has: async () => false,
      readText: async () => s.clip,
      writeText: async (t) => { s.clip = t; s.png = null; },
      read: async () => (s.png
        ? [new ClipboardItem({ 'image/png': new Blob([s.png]) })] : []),
      write: async ([item]) => {
        s.clip = '';
        s.written = item.types;
        s.png = Buffer.from(await (await item.getType('image/png')).arrayBuffer());
      },
    },
    globalShortcut: {
      register: (_key, callback) => { s.shortcut = callback; return registers; },
      unregisterAll() {},
    },
    ipcMain: { handle: (c, f) => { s.handle[c] = f; }, on: (c, f) => { s.on[c] = f; } },
    nativeImage: { createEmpty: () => ({}), createFromBuffer: picture },
  };
  // Never watch the real screenshot folder from a test.
  const screenshotModule = {
    run: async () => '',
    screenshotFolder: async () => dir,
    isScreenshot: async () => false,
    createScreenshotWatcher: () => ({ start: async () => screenshots, stop() {} }),
  };
  // No real helper process in these tests: the clipboard is read on every check.
  const counterModule = {
    createChangeCounter: () => ({ start() {}, stop() {}, count: () => null }),
  };
  const realLoad = Module._load;
  const realWarn = console.warn;
  Module._load = function (request, ...rest) {
    if (request === 'electron') return electron;
    if (request === './src/screenshot-watcher') return screenshotModule;
    if (request === './src/change-counter') return counterModule;
    return realLoad.call(this, request, ...rest);
  };
  console.warn = (...a) => s.warnings.push(a.join(' '));
  delete require.cache[MAIN];
  require(MAIN);
  await sleep(50);
  Module._load = realLoad;
  console.warn = realWarn;
  s.history = () => s.handle['get-history']();
  return s;
}

module.exports = { boot, sleep };
