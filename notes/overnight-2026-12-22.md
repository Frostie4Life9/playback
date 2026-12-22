# Overnight run, night of Dec 21 to Dec 22, 2026

> Live at the start: **2026.12.21-d**. Skyler (Dec 22, ~1:20 AM Denver): build overnight, dial set to full (no build cap). Everything is on `main`, one change per build, each with its Test pressing checks. No waiting check was dropped.

**At the start:** no Broken Test pressing answers, no open Suggest box ideas or bugs. KV `suggestions` held only old Speed/Refresh notes (nothing deleted).

## Builds
- [x] **-a Smoother All artists.** Two scroll variables sat on the whole library, so every scroll step restyled every sleeve. They now sit on the two pieces that use them: 52 ms to 3 ms a step (90 artists, 4x slower CPU).
- [x] **-b Top icons in light mode.** Search, Friends and Back to artist were dark on dark pages; now white.
- [x] **-c Tone arm and tap sizes.** The arm no longer covers Your progress on the phone; small pills catch taps to 44 px.
- [x] **-d This week and Year tidied.** Drop the needle is a real button, bigger goal numbers, Songs of the year full width on the phone.
- [x] **-e Collection redesigned** into the Stats/History look. Every function kept (find a pressing, add by hand, edit, viewer, export).
- [x] **-f PC artist page.** Arm gap, readable sync text, softer Delete artist.
- [x] **-g All artists opens with less work.** Four whole-library style passes down to one.
- [x] **-h Screen tab.** Stub book opens as two leaves on a computer (stubs were stretched over each other), year in tickets at ticket size, five sections fit the phone, How you score labels on one line.
- [x] **-i Dark mode and small phones.** Tone arm and sync dot were black on dark in dark mode; History's three buttons share a row; Your rating year opens on this month with its month names under the right dots (phones used to squeeze JAN to DEC under the first few months); the album's "‹ Details" no longer breaks at 375 px.
- [x] **-j Charts and covered text.** The best bar in Insights (Your rating day, By decade, Where the best song sits) used `class="top"`, the same class as the app header, so it was drawn shorter than the rest. Renamed `hi`. This week's peeking record no longer covers names; Stats headings on one line.
- [x] **-k PC width.** This week's cards and Songs of the year use the whole page.
- [x] **-l Half-width windows and tablets.** Tabs and top icons stay on one row; Your progress is no longer cut short on the artist page.

## Checks
Smoke 19/19 on -b to -k; -a and -l had the full run. Full flow run (Chrome, OFFLINE=0): 220 of 220 on -g and again on -l, the final build. A run on -j missed once (Month in records: Share timed out while screenshots were being taken alongside); it passed on -l with nothing else running. Album budgets met on -c and -f. WebKit was not run: this environment blocks `cdn.playwright.dev`.

## Bench additions (`tools/bench`)
- `ONLY=walk`: screenshots of every main page and pop-up at phone and PC size into `out/walk-<w>-<page>.png`, and a list of what looks off (sideways scroll, small taps, covered buttons, cut or faint text). `WALK=`, `WALKW=375,430`, `WALKFULL=1`, `WALKDARK=1`, `WALKX='name=js;;name=js'` for your own pages, `BIG=1` for a full-size library. Dense data found most of -j and -k; the small library hides it.
- `TRACE=<step>`, `SEL=1`, `INV=<n>`: longest tasks split into style/layout/paint, and what caused the big style passes.
- Never reuse the class name `top` inside a page: `.top` is the header.

## Left
- **First album open** is still about 235 ms (second open 176 ms) at 4x CPU with a full library, mostly laying out the sleeve in `gfPgPlace`. The likely fix (skipping layout of offscreen parts) touches the code that used to crash iPhone Safari, so it should wait until WebKit can be tested.
- **Opening an artist** restyles the page about four times (114, 53, 45, 51 ms at 4x CPU). `--pull` is used by five pieces of the header, so there is no cheap move like -a's.
- `friendsView()` is old and unreachable; safe to delete some day.
