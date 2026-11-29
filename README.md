# Clipboard History

A menu bar app for Mac that remembers what you copy, so you can get it back later. It keeps text, images and screenshots.

## What you need

- A Mac. Windows isn't supported yet.
- [Node.js](https://nodejs.org) version 22.12 or newer.

## Install and start

In Terminal, go to the project folder, then run:

```bash
npm install     # first time only
npm start
```

A 📋 icon appears in the menu bar. The app has no Dock icon and opens no window until you ask for it.

Keep the Terminal window open while you use the app. To quit, click 📋 and choose **Quit**, or press **Ctrl+C** in Terminal.

## How to use it

1. Copy things as you normally do.
2. Press **Cmd+Shift+H**, or click 📋 and choose **Show history**.
3. Pick an item: double-click it, or select it and press **Enter**.
4. The popup closes. Press **Cmd+V** to paste.

In the popup:

- The list is on the left. The selected item is shown in full on the right.
- Type to search. Text is searched by its content. Pictures can only be found by the words "Screenshot" or "Image".
- Use **All**, **Text**, **Images** or **Pinned** to narrow the list.
- Pin items you want to keep. Pinned items stay at the top.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| **Cmd+Shift+H** | Open or close the popup |
| **↑** and **↓** | Move through the list |
| **Enter** | Copy the selected item |
| **Cmd+1** to **Cmd+9** | Copy one of the first nine items |
| **Cmd+P** | Pin or unpin |
| **Cmd+Delete** | Delete the selected item |
| **Esc** | Close the popup |

While the app is running, Cmd+Shift+H opens it even if another app uses the same keys.

## Screenshots

New screenshots are added while the app is running, from the folder your Mac saves them in (usually the Desktop).

- **Cmd+Shift+3** and **Cmd+Shift+4** screenshots show up as "Screenshot". They may take a few seconds if the small preview appears in the corner of your screen.
- Screenshots copied straight to the clipboard (add **Ctrl** to those keys) show up as "Image".
- If macOS asks for access to the folder, choose **Allow**.
- The app only reads that folder. Deleting an item in the app doesn't delete your file.
- If you change where screenshots are saved, restart the app.

## Privacy

- History stays on your Mac, in `~/Library/Application Support/clipboard-history/`.
- It is **not encrypted**. Anyone or anything with access to your user account can read it.
- Copies that an app marks as secret or temporary, as many password managers do, are not saved.
- **Passwords copied from notes, web pages or messages are saved.** Delete them from the list.
- To clear the history, click 📋 and choose **Clear history**. Pinned items stay.
- To erase everything, quit the app and delete the folder above. This also removes any backup copies in it.

## Limits

- Keeps the newest 100 text items and 50 pictures. Pinned items don't count.
- Pictures over 20 MB are skipped.
- Copied files are not kept.
- The app doesn't paste for you or start when you log in.

## Troubleshooting

| Problem | What to try |
|---|---|
| Nothing seems to happen after `npm start` | Look for 📋 in the menu bar. Only one copy can run, so a second one closes at once. Quit the first before starting again. |
| Cmd+Shift+H does nothing | Use 📋 → **Show history**. Check Terminal for a message about the shortcut, and quit other apps that might use it. |
| Screenshots don't appear | Open **System Settings → Privacy & Security → Files and Folders**, allow folder access for your terminal app, then restart the app. |
| The 📋 menu says "Screenshots unavailable" | Allow folder access as above. |
| Something you copied is missing | It may be marked secret, be over 20 MB, or be a file. |
