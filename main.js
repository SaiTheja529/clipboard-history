const {
  app, BrowserWindow, Tray, Menu, clipboard,
  globalShortcut, ipcMain, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');

const MAX_UNPINNED = 100;
const POLL_MS = 500;
const SHORTCUT = 'CommandOrControl+Shift+H';

let history = [];
let lastText = '';
let tray, win;

const dbFile = () => path.join(app.getPath('userData'), 'history.json');

function load() {
  try {
    history = JSON.parse(fs.readFileSync(dbFile(), 'utf8'))
      .filter(i => typeof i.text === 'string'); // skip broken entries
  } catch { history = []; }
}
function save() {
  fs.writeFileSync(dbFile(), JSON.stringify(history));
}

function addItem(text) {
  const existing = history.find(i => i.text === text);
  history = history.filter(i => i.text !== text);
  history.unshift({
    id: Date.now(),
    text,
    pinned: existing ? existing.pinned : false,
    time: Date.now(),
  });
  const pinned = history.filter(i => i.pinned);
  const rest = history.filter(i => !i.pinned).slice(0, MAX_UNPINNED);
  history = [...pinned, ...rest].sort((a, b) => b.time - a.time);
  save();
}

async function checkClipboard() {
  try {
    const text = await clipboard.readText();
    if (text && text !== lastText) {
      lastText = text;
      addItem(text);
    }
  } catch (err) {
    console.error('Could not check the clipboard:', err);
  }
  setTimeout(checkClipboard, POLL_MS); // next check starts after this one ends
}

async function watchClipboard() {
  try { lastText = await clipboard.readText(); } // don't record what was there at startup
  catch (err) { console.error('Could not read the clipboard:', err); }
  setTimeout(checkClipboard, POLL_MS);
}

function createWindow() {
  win = new BrowserWindow({
    width: 420,
    height: 520,
    show: false,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); // show over full-screen apps
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('blur', () => win.hide()); // close popup when you click elsewhere
}

function toggleWindow() {
  if (win.isVisible()) {
    win.hide();
  } else {
    win.center();
    win.webContents.send('refresh');
    win.show();
    win.focus();
  }
}

// Close the popup and give focus back to the app you came from
function dismissWindow() {
  win.hide();
  if (process.platform === 'darwin') app.hide();
}

function createTray() {
  tray = new Tray(nativeImage.createEmpty());
  tray.setTitle('📋'); // emoji as the menu bar icon, no image file needed
  tray.on('click', toggleWindow);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show history', click: toggleWindow },
    { label: 'Clear history', click: () => { history = history.filter(i => i.pinned); save(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

// ---- IPC: messages from the UI ----

ipcMain.handle('get-history', () => JSON.stringify(history));

ipcMain.on('copy-item', async (_e, id) => {
  const item = history.find(i => i.id === id);
  if (!item) return;
  await clipboard.writeText(item.text);
  dismissWindow();
});

ipcMain.handle('toggle-pin', (_e, id) => {
  const item = history.find(i => i.id === id);
  if (item) { item.pinned = !item.pinned; save(); }
  return JSON.stringify(history);
});

ipcMain.handle('delete-item', (_e, id) => {
  history = history.filter(i => i.id !== id);
  save();
  return JSON.stringify(history);
});

ipcMain.on('hide', dismissWindow);

// ---- App lifecycle ----
if (!app.requestSingleInstanceLock()) app.quit();

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock.hide(); // menu bar app only
  load();
  createWindow();
  createTray();
  watchClipboard();
  if (!globalShortcut.register(SHORTCUT, toggleWindow)) {
    console.warn(`Could not register the shortcut ${SHORTCUT}. Another app may be using it.`);
  }
});

app.on('window-all-closed', (e) => e.preventDefault()); // keep running in tray
app.on('will-quit', () => globalShortcut.unregisterAll());