const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('events');
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const { createChangeCounter } = require('../src/change-counter');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mac = { skip: process.platform !== 'darwin' };

function fakeHelper() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stdout.setEncoding = () => {};
  child.killed = false;
  child.kill = () => { child.killed = true; };
  const clock = { time: 1000 };
  const counter = createChangeCounter({
    spawn: () => child, now: () => clock.time, platform: 'darwin',
  });
  counter.start();
  return { child, counter, clock, say: (text) => child.stdout.emit('data', text) };
}

test('reports the latest number, even when a line arrives in pieces', () => {
  const { counter, say } = fakeHelper();
  assert.strictEqual(counter.count(), null);
  say('41\n42\n4');
  assert.strictEqual(counter.count(), 42);
  say('3\n');
  assert.strictEqual(counter.count(), 43);
  say('not a number\n');
  assert.strictEqual(counter.count(), 43);
});

test('gives no number once the helper has been silent for 3 seconds', () => {
  const { counter, say, clock } = fakeHelper();
  say('7\n');
  clock.time += 2999;
  assert.strictEqual(counter.count(), 7);
  clock.time += 1;
  assert.strictEqual(counter.count(), null);
});

for (const event of ['exit', 'error']) {
  test(`gives no number after the helper reports "${event}"`, (t) => {
    t.mock.method(console, 'warn', () => {});
    const { child, counter, say } = fakeHelper();
    say('7\n');
    child.emit(event, new Error('gone'));
    assert.strictEqual(counter.count(), null);
  });
}

test('stop ends the helper', () => {
  const { child, counter, say } = fakeHelper();
  say('7\n');
  counter.stop();
  assert.strictEqual(child.killed, true);
  assert.strictEqual(counter.count(), null);
});

test('does nothing away from a Mac', () => {
  const counter = createChangeCounter({
    platform: 'linux', spawn: () => assert.fail('should not start a helper'),
  });
  counter.start();
  assert.strictEqual(counter.count(), null);
});

// These two start the real helper. It only reads the clipboard's change number.
test('the real helper reports a number and stops', mac, async () => {
  let child;
  const counter = createChangeCounter({ spawn: (...a) => { child = spawn(...a); return child; } });
  counter.start();
  for (let n = 0; n < 100 && counter.count() === null; n++) await sleep(50);
  assert.ok(Number.isInteger(counter.count()) && counter.count() > 0);
  const exited = new Promise((r) => child.once('exit', r));
  counter.stop();
  await exited;
});

test('the real helper exits when the app dies without stopping it', mac, async () => {
  const modulePath = path.join(__dirname, '..', 'src', 'change-counter');
  const app = `
    const { spawn } = require('child_process');
    const { createChangeCounter } = require(${JSON.stringify(modulePath)});
    let child;
    const counter = createChangeCounter({ spawn: (...a) => (child = spawn(...a)) });
    counter.start();
    setInterval(() => {
      if (counter.count() === null) return;
      require('fs').writeSync(1, String(child.pid));
      process.kill(process.pid, 'SIGKILL');
    }, 50);`;
  const pid = Number(spawnSync(process.execPath, ['-e', app], { timeout: 8000 }).stdout);
  assert.ok(pid > 0);
  const alive = () => { try { process.kill(pid, 0); return true; } catch { return false; } };
  for (let n = 0; n < 60 && alive(); n++) await sleep(50);
  assert.strictEqual(alive(), false);
});
