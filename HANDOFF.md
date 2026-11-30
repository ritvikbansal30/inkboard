# Inkboard — handoff for another Claude session

Read this first. It covers what Inkboard is, the accounts and services it uses, how the code is laid out, how to test, deploy and build the Android app, and what is in progress.

**No passwords or secret keys are in this file.** The account owner signs in to each service themselves. The Firebase web config in `cloud-config.js` is public by design (Firebase web keys are not secrets; access is controlled by `firestore.rules`).

---

## 1. What it is

Inkboard is Ritvik Bansal's personal whiteboard and PDF annotator for teaching physics (JEE / olympiad). It is modelled on the Unacademy whiteboard and Drawboard PDF. He uses:

- **Mac** with an **XP-Pen Deco Mini 7** tablet (Chrome / Dia browser, or installed as an app)
- **OnePlus Pad 2** with the **OnePlus Stylo 2** (Chrome, installed as an app; an Android wrapper app is being prepared)
- **iPhone** as a viewer only (no writing)

It's a single-page web app: vanilla JavaScript ES modules, **no build step**. Deployed with GitHub Pages; works offline through a service worker.

## 2. Accounts and services (owner: Ritvik)

| Service | Identifier | Notes |
|---|---|---|
| GitHub | user **`ritvikbansal30`**, repo **`ritvikbansal30/inkboard`** (branch `main`) | Source of truth. Pushing to `main` deploys the site. |
| GitHub Pages | **https://ritvikbansal30.github.io/inkboard/** | Serves the repo root. `.nojekyll` present. |
| Firebase | project **`inkboard-ba960`** (Auth + Firestore, no Storage bucket) | Console: https://console.firebase.google.com/project/inkboard-ba960 . Sign-in methods enabled: Google, Email link. Authorized domains include `ritvikbansal30.github.io`. |
| Firestore rules | file `firestore.rules` in the repo | After any change, the owner must paste it into Firebase console → Firestore → Rules → **Publish** (select all, replace). |
| GitHub Actions | workflow `.github/workflows/android.yml` | Builds the Android APK. Optional repo secrets (owner adds them in GitHub → Settings → Secrets and variables → Actions): `KEYSTORE_B64` (base64 of a release keystore, alias `inkboard`), `KEYSTORE_PASS`, `OCS_AUTH_CODE` (Oppo pen approval code, once granted). Without the keystore secrets each build uses a temporary key. |
| Oppo developer platform | https://developers.oppomobile.com (not registered yet) | Needed for the Stylo 2 pen permission (see section 9). |

Claude sessions push with the git credentials the session provides. Commit messages end with the attribution lines the session asks for.

## 3. Repository layout

| Path | What |
|---|---|
| `index.html` | App shell: top bar, sidebar, canvases (`bgC`, `objC`, `hlC`, `inkC`, `liveC`), dock, popover, modal. |
| `app.js` (~4000 lines) | Everything: drawing engine, tools, dock, pages, PDF (pdf.js), export (pdf-lib), storage, notes folder, home screen, sharing with students, sync between devices, haptics, OCR, phone viewer. |
| `styles.css` | All styles. Theme at the end ("pastel light"): lavender glass, accent `#8576e6`, gradient `--grad`. Font **Outfit** (vendored). |
| `cloud.js` | Cloud backend. `initCloud()` returns either the Firebase backend or a **mock** backend (localStorage + storage events) for tests (`?mockcloud=1&as=email`). |
| `cloud-config.js` | Firebase web config (public). |
| `firestore.rules` | Security rules (role-based sharing + owner sync). |
| `physics.js` | Shapes & physics diagram library (hydrogen series, photoelectric graphs, etc.). |
| `calc.js` | Scientific calculator. |
| `sw.js` | Service worker. **Bump `CACHE` (`inkboard-vNN`) on every release** so devices get the update banner. |
| `vendor/` | pdf.js, pdf-lib, perfect-freehand, tesseract (OCR, `vendor/ocr`), fonts (`vendor/fonts`). |
| `android/` | Android wrapper app (WebView). See section 8. |
| `CLOUD-SETUP.md` | Firebase setup guide written for the owner. |
| `Make Inkboard App.command` etc. | Old Mac helpers (the app now runs from GitHub Pages). |

## 4. Core concepts in app.js

- **Storage:** IndexedDB `inkboard` (stores `notebooks`, `meta`, `blobs` for PDFs and images by key). Preferences in localStorage with prefix `inkboard.` (`LS` helper).
- **Per-device settings:** pens, sizes, dock layout, tablet settings, vibration and theme options live in localStorage and **never sync**. Only notebooks sync. Keep it that way: the owner wants different pen settings on the Pad and the Mac.
- **Page model:** page units are PDF points. `page.items` = ink, shapes, text, images, symbols, tables. `page.v` is a local edit counter. `page.mt` is the last-modified time used for sync.
- **Layers:** `objC` holds images, physics symbols and tables. Shapes and ink stack **in drawing order** on `inkC` (a filled shape hides earlier writing; later writing sits on top). Highlights go on `hlC` (multiply), except highlights drawn over an earlier filled shape (`lateHighlights()`), which join the ink stack.
- **Cover box** (`J`): a shape with `cover: true` in the page colour; tap it with the hand or cover tool to reveal or hide.
- **Shape fill:** `S.shape.fm` = `page` | `pen` | `custom`, `fo` opacity, `ns` no outline. Items store `fill`, `fc`, `fo`, `ns`.
- **Text:** a text item has `text` (plain) plus optional `font` (key of `FONTS`), `b`, `i`, `u`, `al` (`c`/`r`), `bw` (box width: the text wraps) and `spans` (runs `{t, b, i, u, c, f, v}` for mixed styles; `v` is `sup`/`sub`). `textLayout(it)` lays out lines for drawing, measuring and PDF export. The editor is a contenteditable div (`startText`, `edRead`, `edApply`, `spansToItem`); the formatting bar is `#fmtBar`. Lora, JetBrains Mono and Caveat are bundled in `vendor/fonts`. PDF export maps fonts to Helvetica / Times / Courier.
- **3D shapes:** kinds `cube`, `cylinder`, `cone`, `sphere`, `pyramid`, `prism` (`solidOps`): shaded faces when filled, dashed hidden edges, `o3` = open top for boxes and cylinders.
- **PDF editing:** with the text-select tool, Replace covers the old text in the page's own colour and starts the inline editor with matching size, typeface and colour (`matchText`, `pdfColors`; text items may carry `lh`, the line-height factor). Tapping a picture in the PDF, or dragging a box over an empty area, lifts it off the page as a normal image item plus a cover patch (`loadImgBoxes`, `liftRegion`).
- **OCR extras:** `imageToText()` (selection bar on an image) and `inkToText()` (selection bar on handwriting; uses the browser's Handwriting Recognition API where present, else Tesseract on a clean rendering).
- **iPhone:** Home has a "Tap opens in: PDF viewer / Inkboard" switch (`PHONE_OPEN`, per device). PDFs are prebuilt when a notebook opens and the newest six are kept in IndexedDB (`pdfview:<id>`, index in localStorage `pdfview`), so they open at once (`makePdf`, `pdfCached`, `showPdf`). The pager floats at the bottom in the viewer.
- The one-finger tap that switched pen and eraser was removed at the owner's request (a finger tap still reveals cover boxes).
- **Notes folder** (Mac, File System Access API): autosaves in the background (`folderSoon`, `saveAllQuiet`). Reconnects on first click after a restart.

## 5. Cloud: sharing and sync

- **Firestore layout:** `nbs/{id}` (meta: owner, name, students, roles, order, sources, share settings, `dev`, `at`, `touched`, `deleted`), `nbs/{id}/pages/{pid}` (+ `chunks` for large pages), `mine`, `shared`, `threads`. Binary files are under `blobs/{key}/parts`, in 800 KB chunks.
- **Students:** the teacher shares a notebook by email with a role (viewer, commenter, editor) and chooses visible pages. Students see live updates, keep private notes, write for the class (editors) and use comment threads.
- **Own-device sync** (same Google account on Mac, Pad, iPhone):
  - `pushNotebook()` uploads changed pages (compared by signature) and touches meta.
  - `watchOwn()` and `applyOwn()` apply live changes to the open notebook.
  - `syncAll()` runs on sign-in and on opening Home (at most once a minute) and through ⚙ Settings → *Sync all notebooks now*. It runs both ways and includes notes-folder notebooks.
  - **Deletion** writes a tombstone (`deleted: true`) so other devices delete too.
  - Each device has an id: `DEV`.
- If the owner opens his own share link, it opens as the owner, not as a student.
- `watchMineList()` listens to the owner's notebook list (`CLOUD.watchMine`); a change from another device starts `syncAll()` within seconds. `resync()` also runs on returning to the app and on coming back online.
- **Writing kept on conflict:** `page.la` lists item ids added on this device since the page's last upload (`trackAdded` in `commit`). When a newer copy of the page arrives, `mergeRemote` keeps those items and re-uploads the page. `la` is never uploaded.
- Home shows the sync state on the account button (`syncLabel()`).

## 6. Testing (how earlier sessions verified work)

- Serve locally: `python3 -m http.server 8777` from the repo root. The server dies between tool calls in this sandbox, so restart it in the same command.
- Use Playwright (Python) headless Chromium. Useful hooks with `?mockcloud=1&as=email`: `window.__S` (state) and `window.__CS` (cloud state).
- **Two-device sync test:** two browser contexts on different origins (`127.0.0.1:8777` and `localhost:8777`) with a relay that copies `inkmock.*` localStorage keys between them and dispatches `storage` events.
- **Phone layout:** Playwright device `iPhone 13`.
- **Touch:** create the context with `has_touch=True` and use `page.touchscreen.tap`.
- `gstatic.com` (Firebase SDK) is blocked in the sandbox. That's expected; use the mock backend.

## 7. Releasing a change

1. Edit, then run `node --check --input-type=module < app.js` (same for `cloud.js`).
2. Test with Playwright.
3. Bump `CACHE` in `sw.js`.
4. Commit and push to `main`. Pages updates in about a minute, and devices show an update banner (or update on refresh).
5. If `firestore.rules` changed, tell the owner to republish the rules.

## 8. Android app (`android/`)

- A plain Java WebView app (package `app.inkboard`, minSdk 29) that loads the GitHub Pages URL.
- **Native bridge** `window.InkboardNative`:
  - `vibrate(ms)` — the tablet's motor.
  - `hasVibrator()`.
  - `saveFile(name, mime, base64)` — saves exports to Downloads.
  - `penVibrate(type)` — a stub until Oppo approval.
- It registers a receiver for `com.oplus.ipemanager.action.PENCIL_DOUBLE_CLICK`, which calls `window.__penDoubleTap()` (switch pen/eraser in the web app). It's only delivered once Oppo approves the app.
- The manifest has `<meta-data android:name="ocs_auth_code">`, filled from the `OCS_AUTH_CODE` secret.
- **Build:** GitHub Actions (`android.yml`) runs on pushes touching `android/**`, or manually. It publishes `Inkboard.apk` to the pre-release **`android-latest`**: https://github.com/ritvikbansal30/inkboard/releases/tag/android-latest . The sandbox cannot download the Android SDK, so always build through Actions.
- **Known limit:** Google sign-in may be blocked inside a WebView. The user agent drops the `wv` marker to help; the email-link sign-in is the fallback.

## 9. OnePlus Stylo 2: double tap and pen vibration (research summary)

- The pen is managed by the system app `com.oplus.ipemanager` (service `.btadsorb.CoreService`).
- Apps reach it through `Intent("com.oplus.ipemanager.ACTION.PENCIL_SDK")`, protected by `com.oplus.permission.safe.IOT` (system / approved apps only).
- Double tap is broadcast as `com.oplus.ipemanager.action.PENCIL_DOUBLE_CLICK`, protected by a receiver permission.
- **Third-party route:** Oppo **Open Capability Service** (OCS), capability `IPE_PENCIL_CLIENT`. It needs an auth code bound to the package name and signing certificate. HiPaint uses `com.oplus.ocs.ipemanager.sdk.PencilManagerUnitClient`.
- Root-only community projects: `ardyln/oneplus-pad2-stylo2` (also Hansupen; KernelSU, AOSP ROMs, writing haptics and double tap → `BUTTON_STYLUS_PRIMARY`), `YeetingWaterbottle/stylo2-haptics` (Magisk, haptics only). Research: `Achos0190/Stylo-db`.
- **The owner does not want to root or wipe.** Current plan: register at Oppo, request `IPE_PENCIL_CLIENT` for `app.inkboard` (signed with a stable key, so add the keystore secrets first), then wire the Oppo SDK into `MainActivity` when a code arrives.
- **No-root fallbacks in the web app:** scribble-to-erase (ink only), learnable double-tap signal (⚙ Settings), and tablet-body vibration.

## 10. Owner preferences (keep these)

- Pastel lavender light theme; he dislikes harsh blue, saturated purple and near-black.
- The macOS-style dock (magnification, lock, drag to reorder pens) stays.
- Settings per device. Notebooks sync everywhere.
- iPhone is view-only: there's an **Open as PDF** button to view notes in iOS's own PDF viewer.
- Short, plain answers. Ship working, tested changes rather than plans.

## 11. Open items / ideas

- Oppo pen approval (section 9). The owner needs to register; keystore secrets should be added first so the certificate stays stable.
- Android app: test sign-in inside the WebView on the Pad; consider a Trusted Web Activity if Google sign-in is blocked.
- Suggested earlier (not built): fillable PDF forms, signatures, follow-the-teacher mode for students, homework collection.
