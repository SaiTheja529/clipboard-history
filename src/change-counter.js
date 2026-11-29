// Tells the app the Mac's clipboard change number, so the clipboard is read only
// when it has changed. Electron doesn't offer the number, so a small helper made
// with the built-in osascript tool reports it. It never reads the contents.
const childProcess = require('child_process');

// Reports the number every quarter second, and ends if the app that started it is gone.
const SCRIPT = `
ObjC.import('AppKit');
ObjC.import('unistd');
var out = $.NSFileHandle.fileHandleWithStandardOutput;
var pasteboard = $.NSPasteboard.generalPasteboard;
var parent = $.getppid();
while ($.getppid() === parent) {
  out.writeData($(String(pasteboard.changeCount) + '\\n').dataUsingEncoding($.NSUTF8StringEncoding));
  delay(0.25);
}`;

function createChangeCounter({
  spawn = childProcess.spawn, now = Date.now, platform = process.platform, staleMs = 3000,
} = {}) {
  let child = null;
  let latest = null;
  let heardAt = 0;
  let partial = '';

  function hear(chunk) {
    const lines = (partial + chunk).split('\n');
    partial = lines.pop();
    const last = lines.filter((line) => /^\d+$/.test(line)).pop();
    if (last === undefined) return;
    latest = Number(last);
    heardAt = now();
  }

  function lost() {
    if (!child) return; // stopped on purpose
    child = null;
    latest = null;
    console.warn('The clipboard helper stopped. The clipboard will be read every time instead.');
  }

  return {
    start() {
      if (platform !== 'darwin') return;
      child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', '-e', SCRIPT], {
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', hear);
      child.on('error', lost);
      child.on('exit', lost);
    },
    // The latest number, or null when it can't be relied on.
    count: () => (latest !== null && now() - heardAt < staleMs ? latest : null),
    stop() {
      const running = child;
      child = null;
      latest = null;
      running?.kill();
    },
  };
}

module.exports = { createChangeCounter };
