# Playback bench

Phone-speed budget check. From this folder:

    npm i          # once
    npm run bench  # flows, stress, album, 7-inch single, light-mode album, every page

Headless Chrome at iPhone size (430×932, 3× pixels, touch, 4× CPU), synthetic library (3 artists, 8 albums × 14 songs, 6 singles), real JPEG covers generated into `out/art`. For each record: open (with a layer-memory estimate), open the rating card, set a score, Done, close. Exits 1 when a budget in `BUDGET` (bench.mjs) is over, a flow check fails, the page crashes or throws, or the lint finds an animated blur.

- **flows**: 15 end-to-end checks (rating sticks and shows, survives close/reopen and reload, Clear, heard, Next record, 7-inch label).
- **stress**: a Deluxe album (14+14 songs, own cover) and a features album opened, edition-switched and closed 4 times; any crash fails.
- **pages**: Stats, History, Settings, Account, artist, library, another artist; errors fail, times are info.

Album opens sample layer memory for 5.5 s (the window the phone's crash guard watches), not just the motion.

Options: `ONLY=desk` (a modest laptop, info only: 1366×768, 1440×900 @2x, 1536×864 @1.25x and 1920×1080 at 4× CPU, artist colors forced on with `?lite=0`; start time, what keeps moving at rest and its frame rate and layer memory, a trackpad scroll down the artist page and back, hovering the tiles, each main page's switch time and resting frame rate, a desktop album open/close, and layout checks: sideways scroll, fixed things outside the window, library section labels running onto tiles. `DESKS='1366x768@1,…'` picks sizes, `DESKCPU=n` the slowdown, `DESKLITE=1` leaves Lighter effects on Auto, `DESKANIM=1` lists what's moving on each page, `DESKCSS='…'` tries a CSS change before editing the app, `SHOTS=1` saves `out/desk-<w>-<page>.png`; headless Chrome draws with a software GPU, so its frame rates track GPU work, not a real laptop's numbers), `ONLY=albshot` (info only: an album with two listens, a 10, plays and a liner note opened at 1440×900 and at phone size; screenshots of its details side top to bottom into `out/albshot-*.png` and how tall it is, for layout work on the album card), `ONLY=scoreshot` (info only: the artist page's Album to album chart with 2, 3, 8 and 14 rated albums, at phone size and 1440×900, into `out/scoreshot-<size>-<n>.png`), `BIG=1` (a library the size of Skyler's: 90 artists, ~2,000 releases), `ONLY=flows|stress|album|single|safe|pages`, `RUNS=3` (best of N), `TASKS=1` (long tasks per step), `PROF=<step>` (CPU profile of one step, e.g. `PROF=close`), `LAYERS=1` (biggest layers while opening), `SHOTS=1` (settled screenshots into out/), `WHY=1` (where every full redraw under an open album came from), `GENERIC=1` (drop the album/7-inch patchers to test the shared path), `JSON=1`, `CHROME=/path`, `ENGINE=webkit` (Playwright WebKit; no CPU throttle, timings info only; where its download is blocked, `export WEBKIT=$(sh webkit-nix.sh)` gets the same build from Nix), `PERSIST=1` (pages on a real on-disk profile, so Cache Storage survives the restart, as on the phone; with `TDSTAT=1 WARM=1` it shows how many library records came back), `BOOT=1` with `ONLY=pages` (the start loader: first frame, lift, frame gaps and blocks while it is up, and in Chrome whether its spin runs on the compositor).

Headless Chrome isn't the iPhone: a pass here means no regression on the paths it covers, not that the phone is smooth. The phone's own `[slow]` / `[crash]` / `[dropped]` notes in the Suggest box are the final word.
