// Loads main.js against a stand-in for Electron.
// The stand-in clipboard returns Promises, as Electron 45 does.
const Module = require('module');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MAIN = path.join(__dirname, '..', '..', 'main.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot({ saved, clip = 'before-start', registers = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cliptest-'));
  const file = path.join(dir, 'history.json');
  if (saved) fs.writeFileSync(file, JSON.stringify(saved));
  const s = { clip, handle: {}, on: {}, hidden: 0, appHidden: 0, workspaces: null, warnings: [] };
  class BrowserWindow {
    loadFile() {}
    on() {}
    hide() { s.hidden++; }
    setVisibleOnAllWorkspaces(...a) { s.workspaces = a; }
  }
  const electron = {
    app: {
      getPath: () => dir, requestSingleInstanceLock: () => true, quit() {},
      whenReady: () => Promise.resolve(), on() {}, dock: { hide() {} }, hide: () => { s.appHidden++; },
    },
    BrowserWindow,
    Tray: class { setTitle() {} on() {} setContextMenu() {} },
    Menu: { buildFromTemplate: (t) => t },
    clipboard: {
      readText: async () => s.clip,
      writeText: async (t) => { s.clip = t; },
    },
    globalShortcut: { register: () => registers, unregisterAll() {} },
    ipcMain: { handle: (c, f) => { s.handle[c] = f; }, on: (c, f) => { s.on[c] = f; } },
    nativeImage: { createEmpty: () => ({}) },
  };
  const realLoad = Module._load;
  const realWarn = console.warn;
  Module._load = function (req, ...rest) {
    return req === 'electron' ? electron : realLoad.call(this, req, ...rest);
  };
  console.warn = (...a) => s.warnings.push(a.join(' '));
  delete require.cache[MAIN];
  require(MAIN);
  await sleep(50);
  Module._load = realLoad;
  console.warn = realWarn;
  s.history = () => JSON.parse(s.handle['get-history']());
  return s;
}

module.exports = { boot, sleep };
