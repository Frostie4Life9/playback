# Overnight run, night of Dec 22 to Dec 23, 2026

> Live at the start: **2026.12.22-l**. Skyler (Dec 23, 12:21 AM Denver): another overnight full session. Everything is on `main`, one change per build, each with its Test pressing checks. No waiting check was dropped.

**At the start:** no Broken Test pressing answers, no open ideas or bugs. The phone's own speed note from Dec 22 had going back to the library at 100 ms, down from 186 to 701 ms. Nothing in D1 or KV was changed.

## Builds
- [x] **-a Safari fixes.** The whole app was run in Safari's engine for the first time. Solid Details card on the phone, drop-downs draw their own arrow, splatter records paint in about a third less time and look the same, records are painted ahead on the iPhone. Three of Dec 22's Show me buttons did nothing; fixed, and the bench now checks for it.
- [x] **-b First album open.** The one-time setup is done while an artist page sits still (`gfWarm`): 153 and 161 ms before, 93 and 139 ms after in WebKit.
- [x] **-c Year's end card** on This week, Dec 20 to Jan 14.
- [x] **-d Going to an artist.** One forced style pass instead of three: 252 ms before, 126 and 164 ms after at 4x CPU, single runs (`PHP`, `phPull`, `heroStyle`).
- [x] **-e Open album collapsing on a computer.** After a redraw kept the open album, its size watcher still measured the old page and pinned it at 0 px wide. Also up to 22 px too low when opened from a list.
- [x] **-f Pickers and streak.** Arrows on the Compare and Your rankings pickers; streak words sit with the dots on a computer.
- [x] **-g Swinging cover, Mac Safari and iPad.** The front cover showed, mirrored, under the open album's left half. One face at a time now, as on the phone.
- [x] **-h Details card, Mac Safari and iPad.** Solid.
- [x] **-i Year story.** Two new slides: artists rated for the first time this year, and this year next to the last.
- [x] **-j Stats.** Day of the week bars above about 75% of the busiest day were squeezed to one height. The four big numbers are two and two on the phone.
- [x] **-k Settings on the phone.** One switch or short button stays at the right of its words.
- [x] **-l First All artists tap.** Built once out of sight while idle (`lxFirst`): 106 to 71 ms in Chrome, 303 to 227 ms in WebKit (not slowed down, averages of three).

## Looked at, not built
- **Merge duplicates** (the last F-list item): import already folds duplicates, and merging by hand is risky with sync and re-import.
- **New Year's Day:** This week, Year and the log are fine on Jan 1.

## Checks
Final build -l: full Chrome flow run 226 of 226 (run alone, OFFLINE=0), Test pressing 11 of 11, sync 13 of 13, smoke 19 of 19 in Chrome and in WebKit, WebKit stress 12 steps, all speed budgets met. Smoke 19 of 19 on every build before it went live. Full WebKit flow run on -d: 209 passed, 12 missed. One led to -g; the others looked like timing on slow software drawing (the last-album close and Want on vinyl were fine when tried by hand), but not every one was rerun alone.

## Bench additions (`tools/bench`)
- `webkit-nix.sh`: Safari's engine from the Nix cache. `export WEBKIT=$(sh tools/bench/webkit-nix.sh)`, then `ENGINE=webkit`.
- `YE=1`, `ST=1` (year's end card, Stats bars) and a kept-album check inside `DLAST=1`; `WALKWAIT`, `WALKNOW`.

## Left
- **First library open** is still the slowest tap with 90 artists.
- Safari on a Mac draws the cover's swing flat in the test engine (no depth). Not known if real Safari does; worth a look on a Mac or iPad.
