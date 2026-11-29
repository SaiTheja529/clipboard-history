# Clipboard History

A menu bar app for Mac that remembers what you copy, so you can get it back later. It keeps text, images and screenshots.

## What you need

A Mac with **macOS 13 or newer** (Apple chip or Intel). Windows isn't supported.

## Install

1. Open `Clipboard History-1.0.0-universal.dmg`.
2. Drag **Clipboard History** onto **Applications**.
3. Open it from Applications. The first time, macOS blocks it because Apple hasn't checked this app. Close the message **without** moving the app to the Trash.
4. Open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. Confirm, and enter your Mac password if asked. The button stays for about an hour after step 3. If it's gone, repeat step 3.

Only do this if you trust the person who gave you the file.

A 📋 icon appears in the menu bar. The app has no Dock icon and opens no window until you ask for it. To quit, click 📋 and choose **Quit**.

- **Start automatically:** add Clipboard History in **System Settings → General → Login Items**.
- **Update:** quit the app, then drag the new version onto Applications and replace the old one. macOS may ask for the steps above, and for folder access, again.
- **Remove:** quit the app and drag it to the Trash. To erase your history too, see [Privacy](#privacy).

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
- The app doesn't paste for you, and doesn't update itself.

## Troubleshooting

| Problem | What to try |
|---|---|
| Nothing seems to happen when you open the app | Look for 📋 in the menu bar. Only one copy can run, so a second one closes at once. |
| Cmd+Shift+H does nothing | Use 📋 → **Show history**, and quit other apps that might use the same keys. |
| Screenshots don't appear | Open **System Settings → Privacy & Security → Files and Folders**, allow folder access for **Clipboard History**, then restart the app. If you run it from the code, allow your terminal app instead. |
| The 📋 menu says "Screenshots unavailable" | Allow folder access as above. |
| Something you copied is missing | It may be marked secret, be over 20 MB, or be a file. |

## For developers

You need [Node.js](https://nodejs.org) 22.12 or newer. In the project folder:

```bash
npm install      # first time only
npm start        # run from the code; keep Terminal open, Ctrl+C quits
npm test         # automated tests
npm run dist     # build the installer into the dist folder
```

The installed app and the code version share the same history, so only one can run at a time.

The installer has a free local signature, not Apple's approval. Removing the **Open Anyway** step needs an Apple Developer account, signing and notarisation.
