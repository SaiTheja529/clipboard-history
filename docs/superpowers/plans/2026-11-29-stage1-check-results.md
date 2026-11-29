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
