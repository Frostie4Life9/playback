# Playback: how Skyler works

Playback is Skyler's music + movie/TV app, live at https://frostie4life9.github.io/playback. Nearly everything lives in one big `index.html`, so read targeted line ranges (grep first) instead of the whole file.

## Shipping
- Commit and push to `main` without asking. That counts as approval for any change he asks for.
- **Every release bumps both version numbers to the same string:**
  - the build: a new entry at the top of `CHANGELOG` in `index.html` (`{v:'YYYY.MM.DD-x', note:'…'}`), which `BUILD` reads;
  - `CACHE` in `sw.js` (`playback-YYYY.MM.DD-x`).
  Letters go a, b, c… within a day.
- Changelog notes are plain English about what he'll notice, not code names.
- "Quick fix" means: make the change, one sanity check, push. No harness run, no write-up. For the sanity check, `cd tools/bench && npm run smoke` (~45 s: the core album flows, open → rate → clear → heard → album score → close → background update) is enough.
- One feature per release where possible, so a phone report points at one change.
- **Every build adds its Test pressing checks (since 2026.12.13-d).** Give the new CHANGELOG entry `chk:[{h,dev,w,go,sel}]`: 1–3 things Skyler should try on his phone to confirm the change. `h` = what should now be true, in his words (short); `w` = where to go and what to do, one or two plain sentences; `dev` = where to try it: `'Phone'` (touch, swipes, phone-sized layout, share sheet), `'PC'` (hover, keyboard, wide layout) or `'Either'` (the default when left out; most checks). Always set it, and pick Phone or PC only when the other device really can't show the change; optional `sel` = CSS selectors for the spot to ring (first visible one wins); optional `go` = a key in `TPGO` in `index.html` that gets there first (`addart`, `sgyr`; add one when a check needs a new path, using `tpAct(act,id)` to press the app's own buttons). A quick fix gets one check; skip `chk` only for changes he can't see (bench, Worker-only internals).
- **Read his Test pressing answers before building.** They land in D1 `bugs` as `kind='check'`, note `Works|Broken|Skip · <build>#<n> · <check>[ — his note]`: `SELECT id,t,build,note FROM bugs WHERE kind='check' ORDER BY t DESC LIMIT 30`. Broken rows carry the full bug report (page, taps, errors) and also show in Owner tools › Bugs & suggestions. Fix a Broken one in its own build, give that build a check for it, then delete the Broken row; Works/Skip rows are left alone (the Worker trims them).

## Usage and testing
- Keep usage lean. For performance or animation work, **measure once before and once after**, not repeatedly.
- Measure with `tools/bench` (see Budgets): headless Chrome at iPhone size (430×932, touch, 3× pixels, 4× CPU), a synthetic library seeded into localStorage, real JPEG covers. `PROF=<step>` shows where a step's time goes, `LAYERS=1` what holds graphics memory and why (`LAYERS=2`: every layer in paint order), `SHOTS=1` settled screenshots. Don't write one-off harnesses; add an option to the bench instead. Time-box a new bench check to about 15 minutes; if it needs more (a service worker, going offline), park it with a note.
- Headless Chrome isn't his iPhone. Say so when a fix can only be confirmed on the phone.
- He tests on an iPhone (Safari and Brave). Crash and reload notes land in the Suggest box: Cloudflare KV namespace `123626e20f3e4780ba3064ff22077e7e`, key `suggestions` (newest first). Look for `[crash]`, `[dropped]` and `[slow]` (Speed watch: taps over 100 ms or frames over 100 ms on his phone, with what was tapped) there after phone releases. Crash-safe (light mode) lasts only until the next build, so each release gets one full try at albums that crashed before. Once a crash is fixed, remove the notes relating to it from that key (leave his friends' real suggestions alone).
- **Suggestions and bug reports are not in that KV key.** The in-app Report a bug / Suggest a change sheet (and the crash card's auto reports, `[auto] …`) go to D1 `playback-catalog` (`187e781f-fac8-4bf1-b8d2-9470172a6ff2`), table `bugs` (`kind` 'idea' or 'bug', `note`, `name`, `report` JSON with the page, `pointedAt` and recent taps). Read both places when asked to check the Suggest box: `SELECT id,t,kind,name,build,note FROM bugs ORDER BY t DESC LIMIT 40`.
- **Answering, not deleting (since 2026.12.10-o, Worker 36):** a row with `who` set came from a sender who can read the answer under Suggest box › Yours. When a build fixes it, don't delete it: `UPDATE bugs SET ans='shipped', ansb='<build>', reply='<one plain line to them>', ans_t=<ms now>, seen=NULL WHERE id=…` (`ans='no'` for not planned, `'open'` with a reply for a plain answer). The Worker deletes answered rows a week after the sender has seen them. Rows with no `who` (sent before answers existed, and `[auto]` crash reports) are still simply deleted once fixed.

## Budgets (enforced — no push if over)
Run the bench before every push that touches the album, rating, sleeves or the artist page:
`cd tools/bench && npm i && npm run bench` (one command after the first install; exits 1 when over budget). Budgets live in `BUDGET` in `tools/bench/bench.mjs`:
- **No full redraw on rating taps** (opening the card, setting a score, Done): `renderFull()` calls = 0, for album, 7-inch and light-mode sheets.
- **Rating tap < 50 ms** to the next painted frame, at 4× CPU.
- **Close after rating < 150 ms** longest main-thread block, including the deferred hero repaint after it lands.
- **Album opening < ~220 MB** estimated layer memory (was 350; ~240 since 2026.11.28-g; ~180 since -m), sampled through the first 5.5 s (full-size layer estimate; phone tiling is lower, but it tracks the reloads).
- **Sync** (`ONLY=sync`, part of the full run, ~20 s): two simulated devices and a stand-in Worker: a rating made during an upload, changes on both sides combined, a real difference asked about, and 400 random pairs of edits that must never lose a score. Run it for any change to `push`, `pull`, `adopt`, `syncMerge` or a new top-level key in the log (`S.…`: decide whether it can be combined item by item or belongs in `WHOLE`).
- **Test pressing** (`ONLY=tp`, part of the full run): the owner label, card, Show me ring and bar, Works/Broken stamps, the post to the Suggest box, and the label hiding under an open album.
- **Flows** (`ONLY=flows`, or `npm run quick`): end-to-end checks (rating sticks, shows, survives close/reopen and reload, Clear, heard, Next record, 7-inch label, hero spins again after close). Any miss fails. When you add a feature, add its check here.
- **Lint**: no animated `filter: blur` / `backdrop-filter` in `@keyframes` or `.animate()` (an animated blur in the 7-inch's "Rated" line crashed WebKit's page every time; likely the iPhone reloads after rating singles).
- **Safari engine**: also run `ENGINE=webkit PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npm run bench` when the album, single or animations change (install once with `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers node node_modules/playwright-core/cli.js install webkit`). **In the cloud environment cdn.playwright.dev is blocked: use `export WEBKIT=$(sh tools/bench/webkit-nix.sh) ENGINE=webkit` instead (seconds, from Nix's official cache)**. WebKit timings are meaningless headless, but a crash or a failed flow there is real. A page crash in WebKit is how the 7-inch crash was found. Day to day, the WebKit run is `ONLY=flows` (add `ENGINE=webkit` to the quick run); run the whole WebKit bench only when a new or changed animation could crash it. Its known headless misses (the desktop spark at 1280/1920 and, at 1920, the album rating card that never finishes opening, now and then "nothing moves behind as an album closes" or the color glide) aren't real unless they also fail in Chrome. For anything kept in Cache Storage across starts, add `PERSIST=1` (a real on-disk profile): headless WebKit's default context loses Cache Storage on a reload.
For anything that scales with the library (artist page, library, saving, colors), also run `BIG=1` (about Skyler's size: 90 artists, ~2,000 releases); the small default library hides those costs.
If a step is over, fix it or say why before pushing. Tap times jitter ±15 ms on this machine (±60 ms some nights): a tap just over 50 ms gets one re-run before it counts. The bench now does this itself: an album, single or light-mode run whose only misses are tap/close timings is run once more and each step keeps its better time (`NORERUN=1` turns it off). Paste the bench table into the Project write-up. A quick fix that doesn't touch these paths can skip the bench.

## How the album code is put together (keep it this way)
- `render()` is the only redraw entry point. With `UI.gfQ` set it goes to `jkPatch()` (patch the open phone album in place) and never reaches `renderFull()`. Anything that changes inside an open phone album sets `UI.gfQ=true` instead of redrawing the page.
- `jkPatch()` picks the sleeve's patcher from `SLEEVE` (album jacket `jk2`, 7-inch `s7`); any other sleeve falls back to `gfPatchAny`, which patches the whole sleeve in place. A new sleeve type is fast by default; only add a `SLEEVE` entry if parts of it must not be touched, and add its build class to `SLEEVE_FAM`. `GENERIC=1 npm run bench` proves the shared path alone stays in budget.
- Anything that finishes in the background (a network reply, a poll, photos, sync) redraws with `renderSoon()`, never `render()`. With a phone album open, `renderSoon()` only patches the sleeve and leaves the page behind to be redrawn on close: a full redraw under an open album seconds after opening crashed iPhone Safari (2026.11.28-j). A flow checks it.
- Opening/closing on phones: `gfOpenQuick` / `gfCloseQuick` / `gfClosePatch` accept any `.phs` sleeve.
- Never read layout (`scrollTop`, `scrollWidth`, `getBoundingClientRect`, `offset*`) after changing the DOM in a tap handler; read before, or defer to the next frame.
- Work that can wait (hero repaint, saves, place notes, cover colours, library sleeve records) runs after the motion lands, in slices (`HSLOW`, `tdStep`, `acolIdle`), never in the tap.
- Under an open phone album (`html.gfsh`) the page behind is covered: anything on it that keeps a layer alive (endless animations, `will-change`, backdrop blurs) is paused or switched off there, the way `heroHold` pauses the hero's spin. An endless compositor animation makes everything painted after it a layer too.

## Design rules
- Match the approved mockups exactly (album mockups canvas: https://claude.ai/artifact/J5MTCXBMo4nz1Mi4vUBMH5).
- Give new features motion automatically. Respect reduced motion.
- **The album must always look like a real vinyl:** records stay sleeved and only peek out of the outer edges, never lying on an inside panel, and the inside panels are printed card. The cover art printed faintly on the card is wanted; it shouldn't look see-through like frosted glass.
- Never animate a blur (filter or backdrop-filter), in CSS keyframes or script. The bench lints for it.
- Don't add `:has()` rules to sleeve or rating-card CSS. In 2026.11.29-r, one `:has(.x[style*=…])` on the rating card stopped the color pools carrying on through a close in WebKit (2 of 2 runs; gone once it was a plain class). Set a class in the markup instead.
- The phone is the main target. Avoid big blurs, backdrop filters and large composited layers on phones: iPhone Safari silently reloads the page when it runs out of graphics memory.

## Notes
- Write-ups of finished work go in the claude.ai Project "Music and Movies" as `claude/<topic>-<date>.md`.

## Spotify Developer Terms (from Jan 7, 2027)
- AI tools (Terms IV.4): Claude may read Spotify's docs, API reference and samples, but must not pull other Spotify Content into a chat: no Spotify API response bodies, no `spcat:` rows from the D1 `catalog` table, no `spotify-plays` KV values, no Spotify-sourced `nm_rel` rows. When debugging Spotify calls, read status codes, counts and timings only.
- Don't add new long-lived stores of Spotify catalog data (Terms IV.3) or Spotify play statistics (Policy III.13) without asking Skyler; prefer Apple Music, Deezer or MusicBrainz for new catalog features.
- Keep the Settings Spotify tile free of Spotify-like logos or Spotify green (Branding Guidelines); `privacy.html` must keep describing what the Worker stores for Spotify (Policy I.1).
