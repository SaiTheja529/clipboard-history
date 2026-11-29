# Stage 1 check results

## Experiments (2026-11-29, Electron 45.5.0, macOS 26.6.2)

| # | Question | Result |
|---|---|---|
| 1 | Can Electron read and write clipboard images? | **Pass.** Same size read back. A TIFF-only image from a native app is also offered as PNG. |
| 2 | Can it detect the secret and temporary marks? | **Pass** for both, with marks written by a native macOS script. `has()` is false after ordinary text. |
| 3 | Do screenshot files carry the screenshot mark? | **Pass.** All 52 images on the Desktop carry it, including all 51 named like screenshots. |
| 4 | Is checking a large image cheap? | **Pass** for screenshots: 7.7 ms average for a 2880 × 1800, 0.6 MB image. Desktop screenshots are 0.3 to 2.6 MB. Worst case (18.5 MB of random noise) took 66 ms. |
| 5 | Which app does macOS name when asking for folder access? | **Not observed.** The Desktop was readable from the app, and no prompt was seen. |

## Things learned

- An image read back after writing has different bytes from the ones written. Two reads of the same clipboard give the same bytes. So copying from history must remember what was read back.
- An image-only clipboard gives an empty string from `readText()`.

## Not checked

- A real password manager's copy. It was not opened.
- A screenshot taken during the experiments: the terminal lacks screen recording access, so existing screenshots were used instead.

## Whole-app check (2026-11-29)

- **Automated tests:** 62 pass, 0 fail, in 25 runs in a row. An earlier run failed once: the folder watcher missed a file written just after it started. Fixed with a second look after one second, and covered by a test.
- **Backup:** `history.json` was copied to `history.before-stage1.json` in the app's data folder before the new version used it.
- **Real Electron, separate data folder, stand-in Desktop:** 35 of 35 checks passed. Covered: recording text, images and screenshots; skipping a marked secret; ignoring unmarked pictures; leaving the folder untouched; every key, button and filter; single and double click; returning to the previous app; no duplicate after copying from history; the 50-image limit; no page errors.
- **Speed:** with a full history, the list reached the popup in 3 ms. Drawing time was not measured.
- **Look:** light and dark screenshots compared with mockup B. The translucent blur does not show in captured screenshots.

## Still to check by hand

- The physical Cmd+Shift+H press, and pasting with Cmd+V into another app.
- A real Cmd+Shift+4 screenshot, including the folder access prompt.
- "Copy Image" in a browser.
- A real password manager copy.
- The translucent background, and the popup over a full-screen app.

## After the final review (2026-11-29)

A large TIFF picture left on the clipboard was too costly, so the app now reads the contents only when the clipboard change number moves.

| On the clipboard, unchanged | Before: app, one core | Before: longest pause | After: app + helper, one core | After: longest pause |
|---|---|---|---|---|
| Text | 1.5% | 2 ms | 1.1% + 0.5% | 2 ms |
| 5 MP picture | 36% | 43 ms | 0.6% + 0.2% | 2 ms |
| 12 MP photo | 56% | 109 ms | 0.7% + 0.2% | 3 ms |
| 24 MP photo | 72% | 216 ms | 0.4% + 0.2% | 2 ms |

- The helper used 13 to 31 MB of memory. Run very fast for 25,000 rounds, its memory stayed near 19 MB.
- On the real clipboard: a marked secret was not recorded, quick copies were all recorded, and recording carried on after the helper was killed.
- The helper ended within 0.3 s after an abrupt quit and after a crash (3 times each).
- 76 automated tests passed in 10 runs in a row. The 35 whole-app checks passed twice.
- The strengthened duplicate-picture test fails when the protection is removed.
- The test pictures were made up. A real photo from Photos or Preview was not tried.

## Popup jumping to another screen (2026-11-29)

- **Seen** in the installed app, over full-screen Chrome and VS Code: the app became the front app, the popup showed for up to about a second, and macOS moved to another screen or the Desktop.
- **Fix:** the popup is now a panel, and the app no longer hides itself on closing.
- **Checked:** 78 automated tests pass. The real app code over a temporary full-screen window opened, took typing and closed, and never became the front app. That temporary window did not show the fault with the old popup either, so the installed app must be checked by hand.
