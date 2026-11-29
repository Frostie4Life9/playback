# Overnight list — night of Nov 28→29, 2026

## Morning summary (written 06:00 Denver by the last run)

**Live now: 2026.11.29-g.** Eleven builds shipped overnight, all with Chrome budgets met:

| Build | What you'll notice |
|---|---|
| 28-v | Opening an album: the record flies up tucked behind the cover and slides out of the jacket's edge as it swings open |
| 28-w | Closing an album: the tab bar fades and rises back in instead of popping |
| 28-x | Opening an album: one less whole-page layout in the tap (cover should start moving sooner) |
| 28-y | Closing an album: the color field behind the artist no longer jumps as the album lands |
| 29-a | The spinning-record loader only shows on a real start; tapping Playback in the app bar no longer reloads the app |
| 29-b | Opening an album: one more stall removed while the cover flies (from your `[slow]` notes) |
| 29-c | Very long album titles fit the phone sleeve (smaller, three lines at most) |
| 29-d | With Reduce Motion on, the app really holds still (color pools, library record and blobs, sliding entrances) |
| 29-e | Movies & TV diary: films with no poster show their title neatly on the little poster |
| 29-f | History, Stats and Settings open a little quicker with a big library |
| 29-g | With a keyboard, opening an album moves focus into it and closing puts you back on the record; screen readers announce the open album's title (taps unchanged) |

**Try on the iPhone first:**
1. Open and close a few albums, starting with the first open after launching (-v, -x, -b, -w, -y). The cover should start moving right away, the record should ride with it, and nothing behind should jump on close. Your next `[slow]` notes should show smaller `hjump` frames.
2. Switch Standard ↔ Deluxe inside an open album (checked in the bench, worth a look by eye).
3. Turn on Reduce Motion (Settings → Accessibility → Motion) and open an artist: the background colors should hold still (-d).
4. Tap Playback in the app bar: no reload, no loader (-a).
5. Open History with your full library (-f).
6. Rate a few songs after -g and watch the Suggest box for any `[crash]` note: one headless WebKit run crashed once late in the flows (after "Save art for offline"), the re-run and the build before were clean, so it looks like headless flake, but it's the one thing to watch.

Also checked with no build needed (06:12 run): every Settings switch survives a reload (18), and a sync that fails, is slow, brings a newer log or needs a choice never redraws the page under an open album (19).

**Parked / needs you:**
- 37b: on a computer at 1280 and 1440 wide, the yellow "Your album" sticker covers the stat cards (Best song). Where it moves is a design call against board 1.
- Movies & TV: the section switcher (Films … Stats) runs to the screen edge, so the selected "Stats" pill sits half off it at phone width (it scrolls). Eyeball on the phone.
- 7-inch: the "Add to…" button under the record reads faint over the shelf behind it in WebKit. Eyeball on the phone.
- 15 (offline after "Save art for offline") isn't checked yet: the bench needs to run the service worker and go offline first.
- Still open: 15 and 21–52, including all the new features (F) and housekeeping (deleting `wip/tdisc-flat`, CLAUDE.md lessons).

> Backup copy of the Project doc `claude/overnight-list-2026-11-29.md` (Project "Music and Movies"). A run that can open the Project updates the Project doc. A run that can't updates THIS file instead and commits it with its build. Check both before choosing items.

Skyler gave explicit permission for **everything** on this list at 01:20 Denver time. That includes shipping new features, deleting the `wip/tdisc-flat` branch, and removing fixed crash notes. No item needs another OK.

Live at the start: **2026.11.28-u** (commit 4083544).

## How each run works
- Read `CLAUDE.md` first, and follow it: version bumps, the bench before pushes that touch album/sleeves/artist page, and one feature per build.
- Take the next unchecked items from the top. Mark an item `[~] (run HH:MM)` when you start it, then `[x] build -X, commit, one line` when it ships. If you drop an item, mark it `[!]` with the reason.
- Before starting, `git pull`. If an item is already `[~]` and was started less than 50 minutes ago, another run has it, so skip to the next.
- Lean testing: WebKit runs use `ONLY=flows` unless an animation could crash it, and a new bench check gets at most ~15 minutes.
- Stop starting new items about 50 minutes into a run. Finish or park the current one, update the list, and add a line to the Run log.
- New features: follow the design rules in CLAUDE.md (real vinyl look, motion with reduced-motion, phone first, no animated blur). Ship them one per build, and describe them plainly in the changelog.
- Letters after `u` continue `v, w, x, y, z`. After `z`, use the next day's date (`2026.11.29-a`, …).

## A. Fixes from Skyler's recording
- [x] build -v, 89688cd, the record rides behind the flying cover and tucks in; slides out of the jacket edge mid-swing. 1. The record travels with the album on tap: it stays tucked behind the flying cover, then slides out of the jacket's edge as it opens (it now vanishes from the tile and appears later at the edge).
- [x] build -w, cbc4742, tab bar fades and rises back in over 0.42 s when the album closes (still with reduced motion). 2. The tab bar fades back on close instead of popping in the frame the album lands.
- [x] build -x, 9fafeec, removed a second whole-page layout in the open (gfPgSync read the scroll back after a snap toggle; profile: gfPgX ~90–110 ms self → gone). The remaining forced layout is setting the songs-page scroll in gfPgPlace; html.gfsh restyle not the main cost in the profile. Bench timings too noisy tonight to show it, so confirm on the phone. 3. Tap stall on album open (~1/8 s of the page held still before the cover moves): find it and fix it (suspect: `html.gfsh` restyling the whole document).
- [x] build -y, the color field no longer jumps when an album closes: the pools' spin/wobble times were handed to the wrong animation after a redraw (the fade-back transition came first in the list), and the field's scroll drift could be lost by a redraw under the album (WebKit: ~165 px jump). New flow checks sample every frame of three closes (plain, after rating + background redraw, after Mark all heard): page scroll, shelf rows and the field stay put. Scroll and shelf rows were already still. 4. Close: nothing else on the page shifts or pops as the album lands (scroll, the color field, shelf rows).
- [x] build 2026.11.29-a, 4e7cf01: tapping Playback in the app bar no longer reloads the app behind the loader (it just tucks the bar away); a page back from the back/forward cache drops a leftover loader. Nothing else in the app reloads the page (only the update bar and switching to the owner login, both real loads). New flow check. A memory reload on the phone is a real load and still shows it. 5. The loader shows only on a real page load, never on in-app navigation.
- [x] checked, no build needed (bench option `BOOT=1`): the spin already runs on the compositor in Chrome (the trace shows no compositing failure for it), so the start's main-thread blocks (the longest ~480 ms at 4×, the first draw of the app right after the loader appears; ~1.6 s in headless WebKit) do not freeze it. The loader is up from the first frame (~0.2–0.4 s). Moving the first draw later would only delay the app. Confirm on the phone that it turns through the start. 6. The loader's record keeps spinning smoothly while the page builds (check for long tasks freezing it; if needed, spin it on the compositor and move heavy start work later).

## B. Bugs and checks
- [x] build 2026.11.29-b, b045ee3: the Suggest box has no `[crash]` or `[dropped]` notes, only 9 `[slow]` notes (-i to -t). All but one point at opening an album (`hjump`, worst frames 115–504 ms, the first open of a session the worst). Fixed the next cost in that open: setting the songs page fired a scroll event that two handlers answered by reading the layout back mid-flight (~50–110 ms at 4×; gone from the profile). The rest is the forced layout of the newly built jacket in the tap (~50–90 ms, ~200 on a cold first open). No notes removed (none were crashes). Confirm on the phone: the next `[slow]` notes should show smaller `hjump` frames. 7. Suggest box (KV namespace in CLAUDE.md): fix any `[crash]`/`[slow]`/`[dropped]` notes from -o through -u, and remove notes for fixed crashes.
- [x] checked, bench only (no build): new flow checks at 1280, 1440 and 1920 wide (the open album fits: no record or panel cut off, no sideways scroll, the halves apart; the spark reaches its groove at every width), all pass in Chrome. Screenshots (`SHOTS=1`, out/desk-*.png) show one real problem: the yellow "Your album" sticker sits over the stat cards at 1280 and 1440 (it hides "Best song" and its song name; at 1920 it only grazes "Weakest song"). Parked as item 37b: where it goes is a design call against board 1, which puts it on the inside left. 8. Desktop album at 1280 / 1440 / 1920 wide: clipping, overlap, the spark path.
- [x] checked, no build: the 7-inch flows pass in Chrome and WebKit (no crash), and the WebKit open / rating card / closed screenshots (`SHOTS=1 ONLY=single`) show no glitch. One thing to eyeball on the phone: in the settled open shot the second button under the record ("Add to…") reads faint over the shelf behind it. 9. 7-inch singles, full flow at phone size + WebKit: visual glitches.
- [x] checked, bench only (05dc1b9, no build): Standard → Deluxe → Standard in an open phone album swaps the cover art, the record's color, its label (0/14 → 0/28 → 0/14) and its grooves, and leaves nothing behind (no leftover copy or shade); same in WebKit. The switch runs as designed: the cover flies home (~1.25 s at 4×), the sleeves trade places (~0.6 s), the Deluxe opens; worst frame 52 ms at 4×. New flow check + `DXLOG=1`. 10. Deluxe switch inside an open album: record, label and art switch cleanly.
- [x] checked, no build: light-mode open, rating card and close screenshots (`SHOTS=1 ONLY=safe`) look right; light-mode timings within budget on the full bench. 11. Light (crash-safe) mode: every album moment still looks right.
- [x] checked, bench only (d0ff95c, no build): new `RM=1` runs every flow with reduced motion on. Nothing is left running with an album open (no endless or one-off animation on the album or the page behind), and every flow that isn't about motion passes (rating, Deluxe, 7-inch, close/reopen, reload). The only misses are the motion checks themselves, as expected (the color glide jumps straight to the new color; the desktop spark is skipped but its groove still lights). **Then build 2026.11.29-d, da99018 (run 05:13):** with no album open, the phone still moved with reduced motion on: the color pools kept circling and wobbling (the phone rule restarted them after the reduced-motion rule), the library's big record and color blobs drifted, and the songs page heading, the "Tap a record" hint, the tab bar and History's dots slid or popped in. All now hold still (fades stay). `RM=1` now also samples every moving animation through all the flows, not only under an open album; what's left are short tap-feedback transitions (pressed buttons, the shelf record tucking, a score's wash), all older than -j. 12. Reduced motion: every animation added since -j has a still version.
- [x] build 2026.11.29-c, 9dc5521: a very long title took 7 lines on the open phone sleeve and pushed the songs almost out of view (one row showed). Long titles (over 34 letters) are now set smaller, and every title stops at three lines with an ellipsis (the full title is on the Details page and as a tooltip). A 34-song album's list, label and grooves were already fine. New flow check (long title + 34 songs). 13. Long titles, and albums with 30+ songs: jacket, list, groove map.
- [x] checked, bench only (no build): an album with no cover and one whose cover fails to load both show the colored stand-in with the title's initial on the shelf (no broken picture), and both open to a plain printed card in the album's color with the songs and record as usual; no errors. With no artist photo the page shows the color field alone (the bench library has no photos, so every run covers it). New flow checks; `SHOTS=1` saves out/nocover-*.png. 14. No artist photo / no cover / failed cover: what shows instead.
- [ ] (05:13 run left it: it needs the bench to run the service worker and go offline, bigger than the time left) 15. Offline after "Save art for offline": covers, photos, saved records.
- [x] build 2026.11.29-e: screenshots of every Movies & TV step at phone size (`SHOTS=1 ONLY=pages` now saves the TV steps too). One real bug: in the Diary, a film with no poster had its title set at full poster size inside the little poster strip, so it broke into letters down it ("h / Fil / m / 2"); now small and clamped to four lines. Left as is: the section switcher (Films … Stats) runs to the screen edge, so the selected "Stats" pill sits half under it at 430 wide (it scrolls; worth a look on the phone). Everything else lays out cleanly. 16. Movies & TV tab at phone size: layout bugs.
- [x] build 2026.11.29-f: measured with `BIG=1`: Stats 111 ms, History 312 ms, Settings 206 ms at 4×. The profile showed the background color-field helper reading the page's scroll right after every redraw, even with no artist page, which forced a whole layout of the new page in the tap (~107 ms in History). It now stops when there's no artist page: History's redraw 208 → 56–102 ms at BIG size (tap ~265 ms); small library History 190 → 148 ms, Settings 179 → 106 ms. What's left in History at BIG is laying out and painting the page itself (and cover-color reading that runs in the background). 17. Stats and History at BIG size: slow taps and frames.
- [x] checked, bench only (5a50825, no build): new flow check flips all seven Settings controls (import source, artist photo, album covers, play button, Lite mode, Motion, backup reminder) to another value, reloads, and every one reads back the same. Nothing was lost. 18. Settings: every switch survives a reload.
- [x] checked, bench only (5a50825, no build): new flow check runs a sync with an album open four ways (can't reach the server, a slow 2.5 s failure, a newer log arriving, a log that needs a choice): the album is only patched each time, no page redraw, and the sync ends in the right state. 19. Sync failing or slow: never a full redraw under an open album.
- [x] build 2026.11.29-g: every control in an open album already has a name and a rated song says its score in words. Missing: focus. Now an album opened from the keyboard moves focus onto its close button once it lands, and closing from the keyboard puts focus back on the record's tile; the open album is a labelled dialog (screen readers announce its title). A tap moves no focus: trying that first made rating taps ~6 ms slower (focus leaving the album on every tap), so it's keyboard only. New flow checks (names, score text, keyboard focus in and back). 20. Accessibility: button labels, focus order in an open album, screen-reader text for scores.

## C. Speed and memory
- [x] checked (run 07:08, no build of its own): re-measured at BIG, best of 3, Chrome 4×: first library open 810–960 ms (render ~420 ms), kept library ("library 2") 300–510 ms. The profile's biggest single cost is the first style + layout of the new 91-sleeve wall, forced inside the draw by `lxSplit` (~280 ms); it would happen before the first frame anyway, so moving it gains nothing. The next cost was the ~90 per-artist record `<style>` tags (item 22), shipped as -h. 21. Big-library open (~950 ms at 4×): re-measure with the kept records, then cut the next biggest cost.
- [x] build 2026.11.29-h: the library's records are now one rule each in one shared sheet, changed in place, instead of one `<style>` tag per artist. BIG, Chrome 4× (two runs before → after): records back 1140/1381 → 808 ms, start 2804/2849 → 2285 ms, all artists block 218 → 154 ms, restart 929/1156 → 1004 ms (noise); library open within noise (810/958 → 859). New flow check: every on-screen library sleeve has its record and no per-artist tags remain (Chrome and WebKit pass). 22. Merge the ~90 per-artist record `<style>` tags into one sheet, if measuring shows a gain.
- [x] checked, bench only (no build): new `PERSIST=1` (pages on a real on-disk profile). Headless WebKit's default context loses Cache Storage on a reload: 51 records kept before the restart, 0 after. With `PERSIST=1 WARM=1` (BIG): 56 kept on disk, but only 15 of them are used after the restart (43 pressed again), records back ~8.8 s (11.6 s without). So in Safari's engine most kept records still miss after a restart: the old cause from the tdisc attempt (their fingerprint is taken before the cover colors settle). Also: with no idle callback (iPhone), pressing all the records took ~66–74 s of being on the page. Fixing the fingerprint is the next real gain for the phone; not started. 23. Bench WebKit with a persistent context, so Cache Storage survives reloads; measure the real "records back" gain in Safari's engine.
- [ ] 24. First artist page open after a start: profile it and trim.
- [ ] 25. Album-open memory (~180 MB est.): the next layer to drop.
- [ ] 26. Artist shelf scrolling: frames over 50 ms.
- [ ] 27. Startup: what blocks the first screen.
- [ ] 28. Service worker: check the cache clearing (`playback-tdisc-*` is kept on purpose).

## D. Bench
- [ ] 29. Desktop size in more flows (open, rate, close, Deluxe).
- [ ] 30. Check: the loader always lifts and never blocks taps.
- [ ] 31. Check: the background doesn't jump on close (pools hidden → bloom in).
- [ ] 32. A less noisy timing mode (taps jitter ±15–60 ms).
- [ ] 33. `npm run smoke`: about 2 minutes, for small fixes.
- [x] documented in CLAUDE.md (run 07:08) rather than changing the bench's default. 34. WebKit defaults to flows only (document it in CLAUDE.md).

## E. Desktop board 2B (canvas: https://claude.ai/artifact/J5MTCXBMo4nz1Mi4vUBMH5)
- [ ] 35. The album pill moves to the bottom of the card on desktop.
- [ ] 36. Tap a groove (or a row) to lift it; the label shows that song and score.
- [ ] 37. A one-column song list on the card, so long albums fit.
- [ ] 37b. Desktop: the yellow "Your album" sticker covers the stat cards (Best song) at 1280 and 1440 wide. Board 1 puts it on the inside left; keep it there but clear of the cards (smaller, lower, or the cards stop short of it). Needs a look at the mockup.

## F. New features (approved; one per build)
- [ ] 38. Year in records: top albums/songs/artist and your rating spread, as a pressed record.
- [ ] 39. Compare two albums side by side, song by song, with both groove maps.
- [ ] 40. Artist score line: how your ratings moved album to album, drawn along the shelf.
- [ ] 41. "Spin something": picks an album you rated high but haven't played lately.
- [ ] 42. Listening calendar: days you logged something, as a grid of little records.
- [ ] 43. Album notes: your own short line printed on the inside card, like liner notes.
- [ ] 44. Share card: an image of an album's rating moment to send to friends.
- [ ] 45. Friends' scores on the insert card, next to yours.
- [ ] 46. Movie/TV "ticket stub" rating moment.
- [ ] 47. One search box across artists, albums, songs and films.
- [ ] 48. "Still to hear" as a crate you flip through.
- [ ] 49. A "this week" page meant for adding to the iPhone home screen.

## G. Housekeeping
- [x] (run 07:08, docs only): CLAUDE.md now says WebKit runs are `ONLY=flows` day to day (full WebKit only when an animation could crash it), lists its known headless misses, adds `PERSIST=1`, and time-boxes new bench checks to ~15 min. Not written: the 2026.11.22-a crease lesson (no record of why it was needed was found in the notes). 50. CLAUDE.md lessons: WebKit = flows only; time-box new bench checks; why the old 2026.11.22-a crease sizes needed overriding.
- [!] blocked (run 07:08): deleting the remote branch was refused by this session's safety check, even with the overnight permission. Skyler: delete it on GitHub (Branches → wip/tdisc-flat → trash) when convenient. 51. Delete the remote branch `wip/tdisc-flat` (its work shipped in -o).
- [ ] 52. Morning summary at the top of the list: every build, what to try on the phone first, and anything blocked.

## Run log
- Run 01:27–02:17 Denver: shipped -v (record rides with the flying cover), -w (tab bar fades back on close), -x (one fewer whole-page layout when an album opens). Nothing parked. Chrome bench passed, apart from rating taps going 50–64 ms late in the run; the untouched -w measured the same (64 ms), so that's machine noise. WebKit flows: the same 3 pre-existing headless misses as on -u (pool carry-over, color glide, desktop spark), no crash. Next run starts at item 4.
- Run 02:23–03:20 Denver: shipped -y (the color field stays put when an album closes; 3 new "nothing moves behind" flow checks). Chrome flows 32/32 and WebKit flows 31/32 (only the old headless desktop-spark miss; the pool carry-over and color-glide misses are gone). Rating taps 45–64 ms on re-runs, the slow one moving between card and Done each run: machine noise, this build doesn't touch rating. Next run starts at item 5.
- Run 03:20–04:05 Denver: shipped 2026.11.29-a (the loader only on a real start: the app bar's own Playback link no longer reloads the app) and -b (one fewer whole-page layout mid-flight when an album opens on the phone, from the Suggest box's `[slow]` notes). Checked items 6 (loader spin is on the compositor), 8 (desktop widths: new flow checks pass; the yellow sticker covers the stat cards at 1280/1440, parked as 37b for a design call) and 9 (7-inch in WebKit: no glitch). Bench: Chrome all budgets met (one single-close 230 ms block on the first run, 89 ms on the re-run: noise, untouched path); WebKit flows: only the old headless desktop-spark miss. New bench options: `BOOT=1`, desktop 1280/1440/1920 checks. Next run starts at item 10.
- Run 04:16–05:25 Denver: shipped 2026.11.29-c (long album titles fit the phone sleeve: smaller, three lines at most). Checked items 10 (Deluxe switch: art, record color, label and grooves all switch and back; new flow check, `DXLOG=1`), 11 (light mode looks right) and 12 (reduced motion: nothing moves under an open album; new `RM=1`). Bench: Chrome all budgets met (album Done 54 ms and light-mode Done 82 ms on the first full run, 41/36 ms on the re-run: noise, the build only changes the title's CSS); Chrome flows 40/40; WebKit flows: only the old headless desktop-spark misses (now shown at 3 widths), no crash. Nothing parked. Next run starts at item 14.
- Run 05:13–06:00 Denver: shipped 2026.11.29-d (reduced motion holds still on the phone: the color pools kept moving outside an open album because the phone rule restarted them; also the library record and blobs, and slide-in entrances now fade only), -e (Movies & TV diary: no-poster titles fit) and -f (History/Stats/Settings: no scroll read and forced layout when there's no artist page; History at BIG 312 → ~265 ms, its redraw 208 → 56–102 ms). Checked items 14 (no cover / failed cover: stand-ins, new flow checks) and 16 (Movies & TV screenshots). Ran into the 04:16 run (it also shipped a -c and an `RM=1`): rebased mine onto it as -d and merged the two `RM=1`s. Bench: Chrome all budgets met, flows 43/43; WebKit flows (on -c): the old desktop-spark miss, plus "nothing moves behind as an album closes" (got null) and "colors glide" once each, also seen on -b under load before any change this run, so headless noise or a bench timing issue rather than this run's builds (worth one re-run). Left 15 (needs offline/service-worker support in the bench). Wrote the morning summary.
- Run 06:12–07:08 Denver (last run of the night): shipped 2026.11.29-g (keyboard focus goes into an opened album and back to its record on close; the album is a labelled dialog). Checked 18 (Settings survive a reload) and 19 (sync under an open album never redraws the page) with new flow checks, no build. Bench: Chrome flows 50/50, all budgets met on the album re-run (rating card 41 ms; the first full run had it at 71 ms: noise, the tap path is unchanged once focus is keyboard-only; a first version that focused on every open measured 51–59 ms vs 46–50 before, so it was dropped). WebKit flows: first run (fresh WebKit 26.6 install) crashed after "Save art for offline" plus the old close-jump/pool misses; re-run clean apart from the old headless desktop-spark misses, and -f on the same WebKit didn't crash, so logged as flake to watch on the phone. Updated the morning summary. Next run starts at item 21 (15 still needs offline support in the bench).
