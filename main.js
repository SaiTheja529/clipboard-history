const {
  app, BrowserWindow, Tray, Menu, clipboard, ClipboardItem,
  globalShortcut, ipcMain, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { createHistory } = require('./src/history');
const { createDecoder } = require('./src/image');
const { createClipboardWatcher } = require('./src/clipboard-watcher');
const { createChangeCounter } = require('./src/change-counter');
const screenshots = require('./src/screenshot-watcher');

const SHORTCUT = 'CommandOrControl+Shift+H';

let history, changeCounter, clipboardWatcher, screenshotWatcher;
let tray, win;

function createWindow() {
  win = new BrowserWindow({
    width: 760,
    height: 490,
    show: false,
    // A panel floats over the app you are in, even full screen, without taking over from it.
    // An ordinary window activates this app, and macOS can then jump to another screen.
    type: 'panel',
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    vibrancy: 'popover', // translucent Mac background
    visualEffectState: 'active',
    backgroundColor: '#00000000',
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

function setMenu({ screenshotsAvailable }) {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show history', click: toggleWindow },
    { label: 'Clear history', click: () => history.clearUnpinned() },
    { type: 'separator' },
    ...(screenshotsAvailable
      ? []
      : [{ label: 'Screenshots unavailable (no folder access)', enabled: false }]),
    { label: 'Quit', click: () => app.quit() },
  ]));
}

function createTray() {
  tray = new Tray(nativeImage.createEmpty());
  tray.setTitle('📋'); // emoji as the menu bar icon, no image file needed
  tray.on('click', toggleWindow);
  setMenu({ screenshotsAvailable: true });
}

async function watchScreenshots(decode) {
  const { run, screenshotFolder, isScreenshot, createScreenshotWatcher } = screenshots;
  const dir = await screenshotFolder({
    exec: run, home: app.getPath('home'), desktop: app.getPath('desktop'),
  });
  screenshotWatcher = createScreenshotWatcher({
    dir, history, decode, isScreenshot: (file) => isScreenshot(file, run),
  });
  if (await screenshotWatcher.start()) return;
  console.warn(`Cannot read the screenshot folder ${dir}. Screenshots will not be recorded.`);
  setMenu({ screenshotsAvailable: false });
}

// ---- What the popup sees ----

// A stored image as a data URL, or null if the file can't be read.
function dataUrl(name) {
  try {
    const type = name.endsWith('.jpg') ? 'jpeg' : 'png';
    const bytes = fs.readFileSync(history.imagePath(name));
    return `data:image/${type};base64,${bytes.toString('base64')}`;
  } catch {
    return null;
  }
}

function toView({ id, type, text, pinned, time, width, height, source, thumb }) {
  if (type === 'text') return { id, type, text, pinned, time };
  return {
    id, type, pinned, time, width, height,
    text: source === 'screenshot' ? 'Screenshot' : 'Image',
    thumbUrl: (thumb && dataUrl(thumb)) || undefined,
  };
}

const viewItems = () => history.items().map(toView);

async function putOnClipboard(item) {
  if (item.type === 'text') return clipboard.writeText(item.text);
  let bytes = fs.readFileSync(history.imagePath(item.file));
  if (item.file.endsWith('.jpg')) bytes = nativeImage.createFromBuffer(bytes).toPNG();
  const png = new Blob([bytes], { type: 'image/png' });
  return clipboard.write([new ClipboardItem({ 'image/png': png })]);
}

// ---- IPC: messages from the UI ----

ipcMain.handle('get-history', viewItems);

ipcMain.handle('get-image', (_e, id) => {
  const item = history.get(id);
  return item?.type === 'image' ? dataUrl(item.file) : null;
});

ipcMain.on('copy-item', async (_e, id) => {
  const item = history.get(id);
  if (!item) return;
  try {
    await clipboardWatcher.writeAndRemember(() => putOnClipboard(item));
  } catch (err) {
    console.error('Could not copy the item:', err.code || err.message);
    return;
  }
  history.touch(id);
  win.hide();
});

ipcMain.handle('toggle-pin', (_e, id) => {
  history.togglePin(id);
  return viewItems();
});

ipcMain.handle('delete-item', (_e, id) => {
  history.remove(id);
  return viewItems();
});

ipcMain.on('hide', () => win.hide());

// ---- App lifecycle ----
function start() {
  if (process.platform === 'darwin') app.dock.hide(); // menu bar app only
  history = createHistory({ dir: app.getPath('userData') });
  history.load();
  const decode = createDecoder(nativeImage);
  changeCounter = createChangeCounter();
  changeCounter.start();
  clipboardWatcher = createClipboardWatcher({
    clipboard, decode, history, changeCount: changeCounter.count,
  });
  createWindow();
  createTray();
  if (!globalShortcut.register(SHORTCUT, toggleWindow)) {
    console.warn(`Could not register the shortcut ${SHORTCUT}. Another app may be using it.`);
  }
  clipboardWatcher.start();
  watchScreenshots(decode).catch((err) => console.error('Screenshots failed:', err.message));
}

// The installed app is called "Clipboard History" but keeps using the same data folder.
// Set before the single-copy lock, which lives in that folder.
app.setPath('userData', path.join(app.getPath('appData'), 'clipboard-history'));

// A second copy of the app quits at once, without touching the history.
if (app.requestSingleInstanceLock()) app.whenReady().then(start);
else app.quit();

app.on('window-all-closed', (e) => e.preventDefault()); // keep running in tray
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  clipboardWatcher?.stop();
  changeCounter?.stop();
  screenshotWatcher?.stop();
});
