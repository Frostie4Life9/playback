# Overnight list — night of Nov 30 → Dec 1, 2026

> Copy of the Project doc `claude/overnight-list-2026-12-01.md` (Project "Music and Movies"). Update the Project doc; also commit this copy with a build.

Skyler (01:00 Denver): "another round of sleep builds… keep going". He hadn't checked any of the 22 builds from 11.30-a → -v on the phone, so tonight is **fixes, speed and safety checks only, no new features** (he can add some). Everything here is approved; push to main per CLAUDE.md.

Live at the start: **2026.11.30-v** (f74eb8e). Builds tonight: `2026.12.01-a`, `-b`, …

## How each run works
- `git pull` first; read CLAUDE.md and follow it (CHANGELOG + sw.js CACHE together, one change per build, plain-English notes, bench before pushes that touch album/sleeves/rating/artist page, `BIG=1` for anything that scales with the library, WebKit `ONLY=flows`).
- Take the next open item from the top. Mark `[~] (run HH:MM)` when starting, `[x] build -X, commit, one line` when shipped, `[!] reason` if dropped/parked.
- Measure once before and once after (`PROFTAP=1 PROF=<step>` profiles just the tap).
- Stop starting new items ~50 min into a run; update both copies, add a Run log line.
- The last run (06:30) writes the morning summary at the top.

## A. From the phone's Speed watch notes (newest: -o, Nov 30 08:21)
- [ ] 1. Search open: tap 39 ms but worst frame 176 ms (index built on open). Build the index ahead in an idle moment (and keep it fresh when the log changes), so opening only draws the box.
- [ ] 2. Speed watch: a resume from the background is logged as a `start` with a huge "tap" (1,157,234 ms; 1,170,788 ms). Only log real starts.
- [ ] 3. Settings from the menu: ~217–230 ms tap at BIG (render ~133–140 ms). Profile the tap and trim.
- [ ] 4. Switching artist from the library ("other artist"): ~338–359 ms tap at BIG (render ~182–198 ms). Profile and trim.
- [ ] 5. Stats from the menu redraws twice (renders 2). Find the second redraw and drop it if it isn't needed.
- [ ] 6. Album open (`hjump`): phone worst frames 147–214 ms, -o 170 ms. Next cost after -b: the newly built jacket's forced layout in the tap. Profile (`PROFTAP=1 PROF=open`) and cut if it can move out of the tap without changing the motion.
- [ ] 7. History again after -v: what's left at BIG (rhAll, hYear, lsHeal). Only if a clear win.

## B. Safety checks over last night's and this morning's features (11.30-a → -v), bench only unless something's wrong
- [ ] 8. Full WebKit bench (not just flows) once: the ticket stub's tear/drop, PERFECT stamp, crate flip and Shuffle, This week records and streak are new animations; a page crash there is real.
- [ ] 9. `RM=1` over the new features: nothing left moving with reduced motion on.
- [ ] 10. `LAYERS=1` on the new pieces (ticket stub over the tab bar, search sheet, crate, This week): no big composited layers left behind after they settle (iPhone memory).
- [ ] 11. `BIG=1` flows: new features at Skyler's library size (search typing, This week, calendar, Year in records, Friends this week); any tap over ~100 ms at 4× gets an item.
- [ ] 12. Check the Suggest box again at the end of the night; fix any new `[crash]`/`[dropped]`.

## C. Housekeeping
- [ ] 13. Morning summary at the top of this list (last run): every build, what to try on the phone first (yesterday's list still stands), anything parked.

## Run log
