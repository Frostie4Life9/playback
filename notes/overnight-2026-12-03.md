# Overnight list — night of Dec 2 → Dec 3, 2026

> Copy of the Project doc `claude/overnight-list-2026-12-03.md` (Project "Music and Movies"). Carries on from `overnight-2026-12-01.md` (its open items are copied here).

Skyler (02:07 Denver, Dec 3): "Are you able to set up some building while I sleep?" … "Just keep working as long as you're willing, go all night… I do think there's some suggestions so check those. You have push permission too."

Live at the start: **2026.12.01-zk** (da7d7fd). Builds tonight: `2026.12.03-a`, `-b`, …

**Order:** Suggest box first (S1–S7), then item 11 → 7 → 8, then F24 onward in order.

## S. Suggest box (Report a bug / Suggest a change, D1 `bugs`, Dec 2 evening)
- [x] build 2026.12.03-a: S1. [auto] friend "Decent" (new log, 0 artists, Edge desktop, back from Spotify): `tdOne` read `.id` of undefined. `tdStep` was a do…while, so an empty library ran it once on nothing. Now a while. Flow check: empty library paints nothing, throws nothing. Flows 144/144.
- [x] build 2026.12.03-b (with S3): S2. Skyler: Suggest a change sheet: clear the text after the suggestion is saved.
- [x] build 2026.12.03-b: only a press that starts on the backdrop closes the sheet; saving also empties the textarea (bugClose read it back into the draft). Flow check. Flows 145/145. S3. Skyler: highlighting text in the Suggest a change sheet closes it (a drag that ends outside the box counts as a tap on the backdrop).
- [x] build 2026.12.03-c: steps 4–5 added (paste + Save, then Connect), a green "One more step" note above Connect once a Client ID is saved, tile "Client ID saved · tap Connect to finish". Flow check. Flows 146/146. S4. Skyler (Settings › Connections › Spotify): make it clear you have to tap Connect after putting in the developer account.
- [x] build 2026.12.03-d: the grpall button carries its words ("All heard" / "Uncheck all", aria "Mark every song heard" / "Uncheck every song"), a pill on desktop and on the phone jacket. Full Chrome bench: all budgets met; flows 147/147. S5. Skyler (open album, desktop, "Clear all checkmarks" icon button `grpall`): confusing, make it clearer what it does.
- [x] build 2026.12.03-e: picking a profile photo opens a crop sheet (drag inside the circle, zoom by slider/pinch/wheel, arrow keys move it); Save crops that square before the usual shrink. Moves are transforms only. Flow check (zoom, edge clamp, the saved pixels are the crop). Flows 148/148. S6. JJ (Account › your look, the profile photo): crop a photo.
- [!] parked for Skyler: S7. JJ: "a suggestion/question answering area in the bottom right". Needs Skyler's call (answers to friends' suggestions in the app? a Q&A?).

## Carried over from Dec 1
- [x] build 2026.12.03-f. Pages run now times the newer pages too (each History tab, a calendar day on/off, This week via #week, search open/type/close; `js:` steps in the bench). BIG Chrome 4×: Year 81–91, calendar day 25–31, Crates 52, Insights 28, Log 46, This week 61, search open 21 / typing 19 ms; only Shelves was over (128 ms: the song shelf went through every song again on each new cover color). Song list now kept apart from its drawing and made in the idle moment: Shelves ~97–104 ms (noisy night). Flows 148/148. Friends this week not timed (needs an account). 11. `BIG=1` timings on the new features (search typing, This week, calendar, Year, Friends this week); any tap over ~100 ms at 4× gets an item.
- [x] build 2026.12.03-g: PROFTAP on the first History: ~27–30 ms was the page's first date formatter (ICU setup, inside hOnDay/fmtRd), the rest small. Now Date.prototype.toLocaleDateString(locales, options) goes through one kept Intl.DateTimeFormat per options (~40 µs → ~1 µs a call, same text; flow check compares) and the first formatter is made in an idle callback ~0.6 s after start. History first draw 42–74 → 27–39 ms (render), taps noisy tonight. Flows 149/149. 7. History again at BIG (rhAll, hYear, lsHeal). Only if a clear win.
- [!] parked: this cloud environment's network policy blocks the WebKit download (cdn.playwright.dev / playwright.download.prss.microsoft.com, 403). Needs the host allowed (Project settings › cloud environment) or a run where WebKit is already installed. WebKit flows could not run tonight either; Chrome only. 8. Full WebKit bench once (new animations since Nov 30).
- [x] build 2026.12.03-h: F24. Ranked list mode: History › Shelves "Your rankings" (artist or year picker, 2+ rated; score order to start; drag by the handle or ▲ ▼; ↑/↓ chip = places from its score's spot; Back to score order; S.rank {key: ids}; later-rated albums slot in at their score; patches only the card). Flow check (score order, ▼, drag, saved, no full redraw, reset). Flows 150/150.
- [x] build 2026.12.03-i: F25. Side A / Side B: albums of 6+ songs (standard edition) get a SIDE A label before song 1 and SIDE B at the middle, each with its side's song average; ↑ ↓ on the Side B label move the break (S.sides {album: first B song index}); patched in the open album (UI.gfQ). Full Chrome bench: all budgets met (album open 124 ms / ~185 MB, close 131 ms); flows 151/151. Not on singles or the deluxe view.
- [x] already in the app (no build): F26. Interludes off: the rating card's "Leave out of avg" (romit, since 11.20-p) does exactly this.
- [x] build 2026.12.03-j: F27. Skip list: album/single song rows rated ≤ 4 get `.skip` (title at half strength) and a small SKIP mark; patched like any row. Full Chrome bench: all budgets met (rate:card 45.6, close 143 block); flows 152/152.
- [x] build 2026.12.03-k: F28. Song notes: a song's rating card has a one-line note (80 letters, m.nt), saved on Enter or on leaving the box, printed in italics under the title; patched. Full Chrome bench: album close 175 ms block on the first full run and 155 on an album re-run (over 150), then 124 / 93 / 106 on three more; the live -j measured 113 in between. Noise tonight, but watch the close on the phone. Flows 153/153.
- [x] build 2026.12.03-l: F29. Songs of the year: History › Year card after Year in records (same year): #1 song as a 7-inch (the Song of the day record) + 2–10 listed; songs from records rated that year, one per artist+title, ties to the better album. Flow check. Flows 155/155.
- [ ] F30–F52 (see overnight-2026-12-01.md, section F), in order.
- Parked there and still parked: item 4 (artist switch first layout), item 6 (album open first layout), item 10 (layer sampler), desktop close drift (waiting on Skyler).

## Run log
