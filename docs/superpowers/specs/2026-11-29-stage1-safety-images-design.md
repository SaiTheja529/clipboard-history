# Stage 1 design: safety and images

Date: 2026-11-29. Status: waiting for approval.

## Why

Make the app useful enough that Mac users choose it. Today it keeps only text, and it saves passwords along with everything else.

The three stages, in order:

1. **Safety and images** (this document).
2. **Daily use:** auto-paste, start at login, settings screen, copied files, packaging as a normal Mac app.
3. **Developer tools:** recognise links, code, colours and JSON, convert them before pasting, saved snippets.

## Goals

- Copied images appear in history.
- New screenshots appear in history, including normal Cmd+Shift+3 and Cmd+Shift+4 ones.
- Picking an image and pressing Cmd+V pastes it into another app.
- Items a password manager marks as secret are never saved.
- The popup looks very good, like a polished Mac app, and is quick to use.

**Not in this stage:** everything in stages 2 and 3, searching for text inside images, syncing between devices, and encrypting the saved history.

**Must never happen:**

- A file in the screenshot folder is changed, moved or deleted.
- Existing text history is lost.
- The app makes the Mac noticeably slower.

## Approaches considered

| Question | Options | Choice |
|---|---|---|
| Capturing screenshots | Clipboard only (misses normal screenshots). Clipboard plus screenshot folder (needs folder access). The app takes its own screenshots (needs screen recording access, repeats what macOS does). | **Clipboard plus screenshot folder.** You picked this. |
| Storing images | Separate image files plus the history list. Images inside the history list (the list gets huge and is rewritten on every copy). A database (new library to install). | **Separate files.** Proposed, no change requested. |
| Large pictures left on the clipboard | A: read only when the change number moves (needs a helper process). B: check pictures less often (still costly, new pictures can be late). C: leave it. | **A.** You picked this after the review. |
| Popup layout | A: single column (images take height, fewer items fit). B: list with large preview (wider window). C: bottom shelf (fewest items on screen). | **B, in violet.** You picked this from the mockups. |

## How it behaves

### Recording from the clipboard

- Checked every half second. The contents are read only when the Mac's clipboard change number has moved. A small helper (the built-in `osascript` tool) reports that number and never reads the contents. If the helper stops, the contents are read on every check. *Changed after the review: reading a large TIFF picture every half second used up to 72% of a processor core. You approved this.*
- If it is marked `org.nspasteboard.ConcealedType` or `org.nspasteboard.TransientType` (secret or temporary), nothing is saved.
- Otherwise, if it has plain text, a text item is saved. So spreadsheet cells, which carry both text and a picture, stay text.
- Otherwise, if it has an image, an image item is saved.
- Whatever is on the clipboard when the app starts is not recorded.
- Copying something already in history moves it to the top and keeps its pin. Images are matched by a fingerprint of their contents.

### Recording screenshots

- The folder is the one macOS is set to use (`defaults read com.apple.screencapture location`), or the Desktop if none is set.
- Only files that appear while the app is running, are PNG or JPEG, and carry the macOS screenshot mark (`com.apple.metadata:kMDItemIsScreenCapture`) are taken.
- The app keeps its own copy. Deleting either the original or the history item leaves the other alone.
- A new screenshot does not change what is on the clipboard.
- With the floating screenshot preview turned on, the file (and so the history item) appears a few seconds late.
- Without folder access, the app keeps working for the clipboard, and the menu bar menu says screenshots are unavailable.

### Popup

**Layout** (approved mockup B: `.superpowers/brainstorm/61421-1795925603/content/layouts.html`):

- Window of 760 × 490, centred as now.
- Top: search box, then filters for All, Text, Images and Pinned.
- Left: the list. Each row shows the text (one line) or a small image preview with "Screenshot" or "Image", how long ago it was copied, a pin mark if pinned, and Cmd+1 to Cmd+9 on the first nine.
- Right: the selected item in full, its type, size or length and age, and Copy, Pin and Delete buttons. Long text scrolls.
- Bottom: the key shortcuts.
- Pinned items come first.

**Using it:**

- Type to search as soon as it opens. Text items match by content, images by their label.
- Arrows move. **A single click selects an item and shows it on the right.**
- Enter, double-click, the Copy button or Cmd+1 to Cmd+9 puts the item on the clipboard, closes the popup and returns to your previous app. This does not create a duplicate item.
- Cmd+P pins or unpins. Cmd+Delete deletes the selected item.
- Cmd+Shift+H again, or Escape, closes the popup and returns to your previous app.
- The popup is a floating panel: it opens over the app you are in, including a full-screen one, without taking over from it. *Changed after installing: an ordinary window activated this app, and macOS jumped to another screen.*
- An empty list says what to do: copy something, or try another search word.

### Look and speed

- **Colour:** violet `#6b4ee6` for the selected row and the Copy button.
- **Style:** translucent Mac background, rounded corners, system font, as in the mockup.
- **Light and dark:** follows your Mac's appearance setting.
- **Speed:** the popup appears without a visible delay and stays smooth with a full history. Small previews are made once, when an image is saved. The large image is loaded only for the selected item.

### Storage and limits

- Everything is in the app's data folder: `history.json` plus an `images` folder. Files are readable only by your user account. They are not encrypted.
- Limits: newest 100 unpinned text items and 50 unpinned images. Pinned items don't count. Images over 20 MB are skipped.
- Deleting an item, "Clear history" and passing a limit also delete the app's image file.
- Existing entries are treated as text items.
- `history.json` is replaced in one step, so a crash can't leave it half written.
- If it is unreadable, it is renamed and kept, a new history starts, and no image files are deleted.
- At startup, entries with a missing image are dropped. Image files that no entry uses are removed (only when the history was read successfully).

## Code layout

| File | Job |
|---|---|
| `main.js` | App start, window, menu bar, shortcut, messages from the popup |
| `src/history.js` | The list, limits, saving and image files |
| `src/clipboard-watcher.js` | Deciding what to record from the clipboard |
| `src/screenshot-watcher.js` | Watching the screenshot folder |
| `src/change-counter.js` | The helper that reports the clipboard change number |
| `preload.js`, `renderer/` | Popup, including image rows (the page's security rule must allow preview images) |
| `test/` | Automated tests, run with `npm test` using Node's built-in tester |

No new libraries.

## To check first

These come from documentation or general macOS knowledge and haven't been tried here. Each gets a quick experiment before the main work. If one fails, I'll stop and tell you.

1. Electron 45 can read and write clipboard images.
2. It can detect the secret and temporary marks.
3. Screenshot files carry the screenshot mark.
4. Checking a large image every half second uses little processor time.
5. Which app name macOS shows when asking for folder access. Until stage 2 packages the app, it may be your terminal.

## Done when

- A Cmd+Shift+4 screenshot appears in the popup and can be pasted into another app.
- "Copy Image" in a browser does the same.
- An item marked secret does not appear.
- Existing text history is still there, and all automated tests pass.
- The popup matches the mockup you approved, in light and dark, and every keyboard shortcut works.

## Known limits

- Each large picture is still read once when first copied, which can pause the app briefly (up to about 0.2 s for a 24-megapixel photo).
- A password copied from an ordinary note or web page carries no secret mark and will be saved.
- Passwords already in your history stay until you delete them or use "Clear history" (unpinned items).
