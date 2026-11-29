# Stage 1 (safety and images) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep copied images and screenshots, never save items marked secret, and rebuild the popup as layout B in violet.

**Architecture:** The main process gets three small modules: a history store, a clipboard watcher and a screenshot watcher. Each takes what it needs as arguments, so it can be tested without Electron. `main.js` wires them to the window; the popup keeps its logic in a pure `view-model.js` and its drawing in `renderer.js`.

**Tech Stack:** Electron 45.5.0, plain JavaScript (CommonJS), Node 24 built-in test runner. No new libraries.

**Spec:** `docs/superpowers/specs/2026-11-29-stage1-safety-images-design.md`

## Global Constraints

- No new libraries.
- Electron 45 clipboard calls (`has`, `read`, `readText`, `write`, `writeText`) return Promises. Always `await` them.
- Clipboard is checked every `500` ms; its contents are read only when the change number from `src/change-counter.js` has moved, or on every check if there is no number (added after the final review).
- Secret marks: `org.nspasteboard.ConcealedType`, `org.nspasteboard.TransientType`.
- Limits: `100` unpinned text items, `50` unpinned images, images over `20 * 1024 * 1024` bytes skipped. Pinned items don't count.
- Files in the screenshot folder are never changed, moved or deleted.
- Existing text history is never lost.
- Data files mode `0o600`, `images` folder `0o700`.
- Window `760 × 490`, violet `#6b4ee6`, system font, light and dark follow macOS.
- Never log clipboard contents.

## Review Focus

1. A password is copied while a check is already running: it must not be saved (Task 3).
2. `history.json` is damaged and the app is restarted twice: old images must still be on disk (Task 2).
3. An image is picked from history: no second copy appears in the list (Task 3).
4. An old screenshot is renamed inside the folder: it is not recorded (Task 4).
5. Arrows are pressed quickly across images: the large preview shows the selected one (Task 6).

## Shared types

```js
// Stored entry (history.json)
Item = { id: number, type: 'text'|'image', pinned: boolean, time: number,
         text?: string,                                   // text items
         hash?: string, file?: string, thumb?: string,    // image items (file names inside images/)
         width?: number, height?: number, source?: 'clipboard'|'screenshot' }

// Sent to the popup
ViewItem = { id, type, pinned, time,
             text: string,               // content, or 'Screenshot' / 'Image'
             width?: number, height?: number, thumbUrl?: string }

// Returned by the image decoder
Decoded = { ext: 'png'|'jpg', width: number, height: number, thumbBytes: Buffer }
```

---

### Task 0: Project setup

**Files:**
- Create: `.gitignore`, `test/helpers/electron-stub.js`, `test/main.test.js`
- Modify: `package.json`

**Interfaces:**
- Produces: `npm test`; `boot(options)` in `test/helpers/electron-stub.js`, which loads `main.js` against a fake Electron and returns its state.

- [ ] **Step 1:** Run `git init`. Create `.gitignore` with `node_modules/`, `.superpowers/`, `.DS_Store`. Commit the current code and docs: `chore: start version control`.
- [ ] **Step 2:** Add the script `"test": "node --test --test-force-exit test/*.test.js"`.
- [ ] **Step 3:** Move the earlier throwaway tests from the session scratchpad (`main.test.js`, 7 tests) into `test/main.test.js`, with the stand-in in `test/helpers/electron-stub.js`. If the scratchpad file is gone, rewrite the seven: saves copied text once each newest first; choosing an item copies and closes; broken entries dropped; shortcut warning; shown over full-screen apps; focus returned after choosing; focus returned after Escape.
- [ ] **Step 4:** Run `npm test`. Expected: 7 pass.
- [ ] **Step 5:** Commit: `test: keep the main process tests`.

---

### Task 1: Check the five unknowns

**Files:**
- Create: `docs/superpowers/plans/2026-11-29-stage1-check-results.md`
- Throwaway scripts go in the scratchpad, not the project.

**Interfaces:**
- Produces: confirmed calls used by Tasks 3 to 5.

Ask the user to quit the running app first, and to say when the clipboard may be overwritten. Restore clipboard text afterwards.

- [ ] **Step 1 (images):** In real Electron, write a PNG with `clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })])`, then read it back through `clipboard.read()` and `item.getType('image/png')`. Pass: same width and height.
- [ ] **Step 2 (secret marks):** For both marks, `clipboard.has('electron application/osclipboard;format="<mark>"')` is `true` after the mark is written and `false` after ordinary `writeText`. If a password manager is installed, ask the user to copy a dummy entry and check it too.
- [ ] **Step 3 (screenshot mark):** Ask the user to press Cmd+Shift+4. Pass: `xattr -p com.apple.metadata:kMDItemIsScreenCapture <that file>` exits 0.
- [ ] **Step 4 (cost):** With a full-screen screenshot on the clipboard, time 20 rounds of mark checks, read and SHA-256. Pass: average at most 25 ms.
- [ ] **Step 5 (permission):** Read the screenshot folder from the app and note which app name macOS asks about.
- [ ] **Step 6:** Write each result in the results file. **If any of steps 1 to 4 fails, stop and tell the user.** Commit: `docs: record stage 1 checks`.

---

### Task 2: History store

**Files:**
- Create: `src/history.js`, `test/history.test.js`

**Interfaces:**
- Produces: `createHistory({ dir: string, now?: () => number })` returning:
  `load()`, `items(): Item[]` (newest first), `get(id): Item|undefined`, `addText(text): Item`,
  `addImage({ bytes, ext, width, height, thumbBytes, source }): Item|null`,
  `touch(id)`, `togglePin(id)`, `remove(id)`, `clearUnpinned()`,
  `imagePath(name): string`. Every change saves.
- Also exports `MAX_TEXT = 100`, `MAX_IMAGES = 50`, `MAX_IMAGE_BYTES = 20 * 1024 * 1024`.

- [ ] **Step 1: Write the failing tests** (each uses a fresh temp folder; `img(n)` builds `addImage` input with distinct bytes):

```js
test('adding the same text again moves it up and keeps id and pin', () => {
  const a = h.addText('a'); h.togglePin(a.id); h.addText('b'); h.addText('a');
  assert.deepStrictEqual(h.items().map(i => i.text), ['a', 'b']);
  assert.strictEqual(h.items()[0].id, a.id);
  assert.strictEqual(h.items()[0].pinned, true);
});
test('same image bytes are stored once', () => { h.addImage(img(1)); h.addImage(img(1));
  assert.strictEqual(h.items().length, 1); });
test('images over 20 MB are skipped', () => {
  assert.strictEqual(h.addImage({ ...img(1), bytes: Buffer.alloc(MAX_IMAGE_BYTES + 1) }), null); });
test('limits count unpinned items by type and delete image files', () => {
  // pin the first image, add 51 more images and 101 texts
  assert.strictEqual(images.length, 51);   // 50 unpinned + 1 pinned
  assert.strictEqual(texts.length, 100);
  assert.strictEqual(fs.readdirSync(imagesDir).length, 102); // file + thumbnail each
});
test('remove and clearUnpinned delete image files; pinned stay', ...); // assert file existence
test('ids stay unique when the clock does not move', ...);             // now: () => 5, two adds, ids differ
test('old entries become text items and broken ones are skipped', ...);
  // saved [{id:1,text:'x',pinned:false,time:1},{id:2,text:{},time:2}] -> one item, type 'text'
test('entries with a missing image are dropped and unused files removed', ...);
test('damaged history is kept and its images survive two restarts', () => {
  // history.json = '{oops', images/a.png exists; load(); addText('n'); new store; load()
  assert.ok(names.some(n => /^history\.corrupt-\d+\.json$/.test(n)));
  assert.ok(names.some(n => /^images\.corrupt-\d+$/.test(n)));   // a.png is inside
});
test('no unused files are removed when history.json is absent', ...);
test('files are private', ...); // history.json and image mode & 0o777 === 0o600
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, cannot find `../src/history`.
- [ ] **Step 3:** Implement. Image `hash` is SHA-256 of `bytes`; files are `<hash>.<ext>` and `<hash>.thumb.png`. Save by writing `history.json.tmp` then renaming. On damaged data (bad JSON, not an array, or a read error other than "file not found") rename both `history.json` and `images/` with the same `.corrupt-<time>` suffix. Use only the base name of stored file names.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: history store for text and images`.

---

### Task 3: Image decoder and clipboard watcher

**Files:**
- Create: `src/image.js`, `src/clipboard-watcher.js`, `test/image.test.js`, `test/clipboard-watcher.test.js`

**Interfaces:**
- Consumes: `history.addText`, `history.addImage`.
- Produces: `createDecoder(nativeImage): (bytes: Buffer) => Decoded|null` (thumbnail height 64; type from the file's first bytes).
- Produces: `createClipboardWatcher({ clipboard, decode, history, intervalMs = 500 })` returning `start(): Promise<void>`, `stop()`, `checkOnce(): Promise<void>`, `writeAndRemember(write: () => Promise<void>): Promise<void>`.

- [ ] **Step 1: Write the failing tests** with a fake clipboard whose state is `{ text, png, marks }`:

```js
test('decoder rejects bytes that are not PNG or JPEG', ...);        // null
test('decoder reports type, size and thumbnail', ...);              // fake nativeImage
test('text wins when the clipboard has text and an image', ...);    // one text item
test('an image alone becomes an image item from the clipboard', ...); // source 'clipboard'
for (const mark of ['org.nspasteboard.ConcealedType', 'org.nspasteboard.TransientType'])
  test(`nothing is saved when marked ${mark}`, ...);                // no items
test('a secret that arrives during a check is not saved', async () => {
  // fake readText: sets the concealed mark and returns 'hunter2'
  await w.checkOnce(); assert.strictEqual(h.items().length, 0);
});
test('copying A, a secret, then A again moves A to the top', ...);
test('what is on the clipboard at start is not recorded', ...);
test('an image written from history is not recorded again', async () => {
  // fake write stores slightly different bytes, as a real re-encode might
  await Promise.all([w.writeAndRemember(write), w.checkOnce()]);
  assert.strictEqual(h.items().length, 1);
});
test('a failed read is survived and the next check works', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3:** Implement. Check both marks **before and after** reading; if either is set, save nothing and forget the last content. Compare by text, or by SHA-256 of the PNG. Run `checkOnce` and `writeAndRemember` through one promise queue so they never overlap. Schedule the next check only after the current one ends.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: record text and images, skip secrets`.

---

### Task 4: Screenshot watcher

**Files:**
- Create: `src/screenshot-watcher.js`, `test/screenshot-watcher.test.js`

**Interfaces:**
- Consumes: `decode`, `history.addImage`.
- Produces: `screenshotFolder({ exec, home, desktop }): Promise<string>`, where `exec(file, args): Promise<string>`.
- Produces: `isScreenshot(filePath, exec): Promise<boolean>` using `/usr/bin/xattr`.
- Produces: `createScreenshotWatcher({ dir, history, decode, isScreenshot, settleMs = 300 })` returning `start(): Promise<boolean>` (false when the folder can't be read) and `stop()`.

- [ ] **Step 1: Write the failing tests** against a temp folder:

```js
test('uses the macOS location, expanding ~', ...);
test('falls back to the Desktop when unset or not a folder', ...);
test('a new marked PNG is recorded as a screenshot', ...);   // source 'screenshot'
test('files already there are ignored', ...);
test('renaming an old file does not record it', ...);        // 0 items
test('unmarked, hidden and non-PNG/JPEG files are ignored', ...);
test('a file still being written is read once complete', ...); // stored bytes equal final bytes
test('the folder is left exactly as it was', ...);           // names and contents unchanged
test('start returns false when the folder cannot be read', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. Use `fs.watch`, then list the folder and handle unseen names. A file counts only if it was created after `start()`. Wait until its size is above zero and unchanged for `settleMs`. Run external commands with `execFile`, never through a shell. Read `defaults read com.apple.screencapture location` for the folder.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: record new screenshots`.

---

### Task 5: Connect everything in the main process

**Files:**
- Modify: `main.js`, `preload.js`, `test/main.test.js`, `test/helpers/electron-stub.js`

**Interfaces:**
- Consumes: everything from Tasks 2 to 4.
- Produces `window.api`: `getHistory(): Promise<ViewItem[]>`, `getImage(id): Promise<string|null>` (data URL), `copyItem(id)`, `togglePin(id): Promise<ViewItem[]>`, `deleteItem(id): Promise<ViewItem[]>`, `hide()`, `onRefresh(cb)`.

- [ ] **Step 1: Write the failing tests** (replace `./src/screenshot-watcher` with a fake so tests never watch the real Desktop):

```js
test('popup receives labels and thumbnails for images', ...);  // text 'Screenshot', thumbUrl starts 'data:image/png;base64,'
test('get-image returns the full picture, or null for unknown ids', ...);
test('choosing an image writes image/png, moves it to the top, closes', ...);
test('pressing the shortcut again closes and returns focus', ...); // appHidden 1
test('clicking elsewhere only hides the popup', ...);              // appHidden 0
test('window is 760 by 490 with a translucent background', ...);   // vibrancy 'popover'
test('menu says when screenshots are unavailable', ...);           // disabled item 'Screenshots unavailable (no folder access)'
test('clear history keeps pinned items', ...);
```

- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Rewrite `main.js` to use the modules, removing its own list, saving and watching code. Window options add `vibrancy: 'popover'`, `visualEffectState: 'active'`, `backgroundColor: '#00000000'`. `copy-item` runs inside `writeAndRemember`, converts JPEG to PNG, then calls `touch` and `dismissWindow`. Return plain objects over IPC (drop the JSON strings).
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: wire images and screenshots into the app`.

---

### Task 6: New popup (layout B, violet)

**Files:**
- Create: `renderer/view-model.js`, `test/view-model.test.js`
- Rewrite: `renderer/index.html`, `renderer/style.css`, `renderer/renderer.js`
- Reference: `.superpowers/brainstorm/61421-1795925603/content/layouts.html` (layout B)

**Interfaces:**
- Consumes: `window.api` from Task 5.
- Produces (browser global `viewModel`, also `module.exports`):
  `visibleItems(items, query, filter: 'all'|'text'|'images'|'pinned'): ViewItem[]`,
  `timeAgo(time, now): string`,
  `keyAction(event): {type:'move',delta}|{type:'copy'}|{type:'pick',index}|{type:'pin'}|{type:'delete'}|{type:'close'}|null`,
  `latestOnly(fn): (arg) => Promise<result|undefined>` (undefined when a newer call replaced it).

- [ ] **Step 1: Write the failing tests:**

```js
test('pinned first, then newest; filters and search apply', ...); // query 'screen' matches screenshots
test('time wording', () => {
  assert.deepStrictEqual([30e3, 120e3, 3600e3, 25 * 3600e3, 72 * 3600e3].map(d => timeAgo(0, d)),
    ['just now', '2 min ago', '1 hr ago', 'yesterday', '3 days ago']);
});
test('keys', ...); // ArrowDown/Up -> move ±1; Enter -> copy; Cmd+1 -> pick 0; Cmd+9 -> pick 8;
  // Cmd+P -> pin; Cmd+Backspace -> delete; Escape -> close; plain 'p' -> null;
  // Enter while composing text, or on a button -> null
test('a slow older preview never replaces a newer one', ...); // first resolves last -> undefined
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `view-model.js`.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Build the page from the mockup: search, filters, list, preview pane, key footer. Security rule: `default-src 'self'; img-src 'self' data:`. Colours follow `prefers-color-scheme`, accent `#6b4ee6`, background see-through enough for the window's translucency. Rules:
  - A single click only selects. Enter, double-click, the Copy button and `⌘1` to `⌘9` copy.
  - Selecting changes classes only and does not rebuild the list, so double-click works.
  - Clicks leave keyboard focus in the search box.
  - Text goes in with `textContent`; rows show the first 200 characters, the preview the first 20,000.
  - `onRefresh` clears search, sets filter All and selects the first row.
  - Empty list: "Nothing here yet. Copy something and it will appear." With a search: "No matches. Try another word."
  - Footer: `↑↓` Move, `↩` Copy, `⌘P` Pin, `⌘⌫` Delete, `esc` Close.
- [ ] **Step 6:** Load the page in a test browser with a fake `window.api`; take light and dark screenshots and compare them with mockup B. Exercise every key and button. Expected: no console errors.
- [ ] **Step 7:** Commit: `feat: new popup with image preview`.

---

### Task 7: Check the whole app

**Files:**
- Modify: `docs/superpowers/plans/2026-11-29-stage1-check-results.md`

- [ ] **Step 1:** Run `npm test`. Expected: all pass, 0 fail.
- [ ] **Step 2:** Copy `history.json` in `~/Library/Application Support/clipboard-history/` to `history.before-stage1.json` there.
- [ ] **Step 3:** In real Electron with a separate temp data folder, check: text and image recorded; a marked item absent; picking an image puts it back on the clipboard once; the popup closes and the previous app is in front; no page errors.
- [ ] **Step 4:** Ask the user to run `npm start` and confirm: old text history is present; Cmd+Shift+4 screenshot appears and pastes into another app; browser "Copy Image" does the same; a password-manager copy does not appear; light and dark look right; every shortcut works; the popup opens without a visible delay with a full history.
- [ ] **Step 5:** Record the results, including anything not checked. Commit: `docs: stage 1 verification`.
