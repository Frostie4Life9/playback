# Overnight list — night of Dec 3 → Dec 4, 2026

> Carries on from `overnight-2026-12-03.md`. Live at the start: **2026.12.03-p** (a1ff062). Builds: `2026.12.04-a`, `-b`, …

Skyler (01:28 Denver, Dec 4): "I'm going to sleep, go ahead and build throughout the night. I'll be awake at 9 to see results." The run stopped early on a usage limit (after -a, with -b built but not pushed); Skyler reset usage at 08:42 and the run carried on.

**Suggest box:** nothing new since the Dec 2 batch (D1 `bugs` newest is S2/S3 from Dec 2, all done; KV `suggestions` newest is a Dec 2 Speed watch note on 12.01-y). S7 (JJ's "answering area in the bottom right") still parked for Skyler.

## Builds
- [x] build 2026.12.04-a: F30. Hype sticker: albums/EPs with a song rated 8+ get a round stamped sticker on the jacket's details side under the rated date ("Featuring", the best song, its score; ties → earlier song). Stamped in the card's ink like the pressing number, not gold (the gold score sticker of 11.27-h was called cheesy). Part of `.sl-meta`, so it is patched like the rest; pops on only when it first appears or changes (HYK). The phone jacket hides `.sl-pack` (no cover inside), so it can't sit on the cover. Flow check. Flows 155/155; album bench all met (re-run: rate:done 52.4 → 45.9 ms).
- [x] build 2026.12.04-b: F32. Run-out etching on 7-inch singles only: SVG text on the run-out ring ("PB-xxxxx-A △ FIRST RATED 14 NOV 2026"), patched in by the s7 patcher on the first rating. Albums skipped on purpose: their record only peeks out of the sleeve edge, so the run-out is never seen. Flow check. Flows 156/156; single bench all met.
- [x] build 2026.12.04-c: F33. Inner sleeve card: 2+ song notes → a ruled insert card on the details side listing them in track order; tap a line to open that song's rating. Slides in only when it first appears (ISCK). Flow check. Flows 157/157; album bench all met.
- [x] build 2026.12.04-d: F34. Obi strip: More › "Favorite: wrap it in an obi strip" sets `S.marks[g].fav`; the shelf sleeve gets a paper obi down the cover's left edge (colored FAVORITE head, cream body with the title), slides on once after you mark it (UI.obiNew). gfClosePatch now patches the obi and the tile's label, so it shows right after closing. Flow check. Flows 158/158; album bench all met.
- [x] build 2026.12.04-e: F35. Needle drop: This week › Song of the day has "Drop the needle" (2+ songs rated 8+): a random other 8+ song (never today's or the last one), card labelled Needle drop, a small tonearm swings in and lowers while the 7-inch spins 4 turns. Only the card is swapped (ndDrop), no render. Flow check. Flows 159/159. Tonearm look not screenshotted; check it on the phone.
- [!] held for Skyler: F36 (first listen mode) and F37 (listening session) change how rating an album works; they need his call on the design first.
- [x] build 2026.12.04-f: F38. Anniversaries on This week: rated albums (not deluxe twins) whose original release date (g.dt, full dates only) lands in the week shown at a round age (5, 10, 15…), with the age and the day ("today" for today). Uses the History row look (otd-i). One pass over the rated list × 7 days, so no BIG run. Flow check. Flows 160/160.
- [x] build 2026.12.04-g: F39. Music wall sorts Color (reds → pinks by the tile's cover color, then Greys for low saturation) and Decade (decade of the artist's first release, g.dt or g.year; "No year yet" last). Music tab only (lSorts()). Default sorts unchanged, so no BIG run; try Color on the phone with your real library. Flow check. Flows 161/161.
- **On hold (Skyler, 14:07 Denver): don't continue the F list until asked.** Next would be F40; F36/F37 need his design call.
- [x] build 2026.12.04-h (Skyler's ask, 14:03): album songs that came out as singles are marked in the list, order untouched. Matched by the Single's own title ("A / B", "A: B" split), like the shelf's era filing. Solid mark with a dot = released before the album (first one: LEAD SINGLE), dashed = single later; uses g.dt (or year). sgMap cached per album. Flow check; flows 162/162; album bench all met (open 129 ms, ~192 MB). (see overnight-2026-12-01.md, section F), in order.

## Summary (Dec 4, ~10:00 Denver)
7 builds, 2026.12.04-a → -g, all on main. Flows 157 → 161, every album/single budget met (Chrome only).

Still parked: S7, item 8 (WebKit bench, cdn.playwright.dev blocked), items 4/6/10, desktop close drift.
- [x] build 2026.12.04-i: single marks were missing on real albums (Skyler, Getting Killed): mbClaim drops a single whose only song an album already has, so most lead singles never exist as releases. Now the album keeps them as `g.sgs` [{k,t,d}] (mbClaim → mbMerge → mbTidy), and sgMap reads them first. Existing artists need one Check for new releases to fill it in. Flow check on mbClaim. Flows 163/163.
- [x] build 2026.12.04-j: Skyler didn't want to refresh each artist by hand. sgFillRun: ~15 s after start, one artist at a time, MusicBrainz `release-group?artist=&type=single` (1 request each, mbGet pacing), sgApply matches titles onto studio-album songs (g.sgs), sets a.sgv=1, touch(). Waits while hidden, an album is open, or an import runs; 2 failures → left for Check for new releases. MusicBrainz is blocked in this cloud env, so only the matching is tested (flow), not the live lookup. Flows 164/164.

## Dec 7 (overnight, one item)
Skyler asked for overnight work again (Dec 7, ~01:25 Denver); coordinator asked for ONE small item. Suggest box: D1 `bugs` has one new idea since Dec 3: Ben (Dec 5, 12.05-a) "sort by artist option on album account page". KV `suggestions`: only Speed/Refresh watch notes on 12.06-d (view 1130 ms tap, library [dropped] at 2,265 nodes, hjump 535 ms worst frame); not acted on tonight.
- [x] build 2026.12.07-a (another session, same night): Ben's idea. Old "A–Z" (already by artist) renamed Artist; new Title sort; big record has both.
- [x] build 2026.12.07-b: on top of -a, Artist sort gets a heading per artist (count · avg), so it reads as sorted by artist; Shows & films don't offer Artist (falls back to Title). Flow check added; flows 185/185. No album/rating paths touched, so no full bench.
- Still held: F36/F37 (design call), F40+ (F list on hold since Dec 4 14:07 unless asked).
