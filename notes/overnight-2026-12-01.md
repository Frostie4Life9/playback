# Overnight list — night of Nov 30 → Dec 1, 2026

> Copy of the Project doc `claude/overnight-list-2026-12-01.md` (Project "Music and Movies"). Update the Project doc; also commit this copy with a build.

Skyler (01:00 Denver): "another round of sleep builds… keep going". **01:16: "Just do it all… choose the ones you think are best first, then work your way to the less important… do everything all night."** So: every music idea from the 01:12 list (F), plus the remaining fixes (A) and checks (B), plus his four Movies & TV picks (G). Everything here is approved; push to main per CLAUDE.md.

**Order tonight:** 1 ✓ → 2 → F1–F6 → 3 → 4 → F7–F12 → 8 (WebKit full, after the new animations) → F13–F20 → 5 → 6 → 9 → 10 → G1–G4 → F21… in order → 11 → 7. The last run does 12 and 13 regardless.

**Design rules for every new feature (from CLAUDE.md):** real vinyl look (records sleeved, printed card), motion with a still version for reduced motion, phone first, no animated blur, no `:has()` in sleeve/rating CSS, no big composited layers, a flow check per feature, one feature per build, plain-English changelog. Anything inside an open album patches the sleeve (`UI.gfQ`), never a full redraw. Features that touch the album, sleeves, rating card or artist page get the full Chrome bench (+ WebKit flows) before the push.

Live at the start: **2026.11.30-v** (f74eb8e). Builds tonight: `2026.12.01-a`, `-b`, …

## Morning summary, Dec 1 (written 06:30 Denver)

**Live: 2026.12.01-v.** 22 builds tonight, all with Chrome flows passing (126 checks now) and the full Chrome bench met on every build that touched albums, sleeves or the rating card. Nothing from yesterday has been checked on the phone yet, so yesterday's "Try on the iPhone first" still stands, plus the items below.

| Build | What you'll notice |
|---|---|
| a | Search opens with its index already built (first open's work 43 → ~5 ms at your library size) |
| b | Speed watch stops logging a fake "slow start" when the app was loaded in the background |
| c | This week: **Song of the day**, a 7-inch sliding out of its sleeve (one of your 8+ songs, new each day) |
| d | History: **Month in records**, the month pressed into a record; ‹ › through months; ↗ Share makes a picture |
| e | **Mood tags** on an album's inside card (late night, rainy day… or your own), and **Your crates** on History: each tag is a crate you flip through |
| f | Artist page: a gold **Discography complete** seal when every studio album is rated |
| g | A gold **crown** sticker on each artist's top-rated album on the shelf |
| h | **Colored vinyl** for a 9 and a **picture disc** for a 10, on the shelf and in the open album |
| i | **Settings opens much quicker** (draw 102 → 44 ms at your size): closed panels aren't worked out until opened |
| j | This week: **On this day** (what you rated on this date in earlier years) |
| k | History: **Heavy rotation**, your most-relistened albums |
| l | History rows: **↗ grower / ↘ faded** when a relisten moved the score a full point |
| m | History: **The 10s**, every perfect 10 in gold frames |
| n | History: **The song shelf**, your top songs as 7-inches |
| o | Listen list records you haven't heard are still in **shrink-wrap** |
| p | **Ring wear** on sleeves you've played 3+ times (deeper at 6+) |
| q | **Goals**: albums a week (a ring on This week) and a year goal (a record that lights up on History, with pace) |
| r | This week: **Worth another spin?** brings back a 9+ or a 4-or-less from 6+ months ago |
| s | History: **Your scores, looked at** (kindest/hardest artists, decades, where your best song sits, drift, weekdays…), and History back to ~93 ms after tonight's cards |
| t | Play history loads in a quiet moment after start, so Stats should draw once on its first open |
| u | Settings: **Blind rerating** hides your last score on the rating card until you've picked the new one |
| v | History: **Crate dig**, unrated albums by the artists you rate highest, sealed in a crate you flip through |

**Try on the iPhone first (tonight's):**
1. Open History and scroll it top to bottom: lots of new cards (Month in records, Your crates, The 10s, song shelf, Heavy rotation, Your scores looked at, year goal). Does it open quickly and look right?
2. Open an album → Details → **+ Add a mood tag**, stamp a couple, then History → Your crates.
3. Rate an album 9, close and reopen it: colored vinyl. Rate one 10: picture disc. Look at both on the shelf.
4. This week page: Song of the day, the weekly goal ring, On this day, Worth another spin?
5. Settings: does it open faster? Try Blind rerating on a relistened album.
6. Watch for the color field jumping when an album closes: headless WebKit showed it once tonight (passed on the re-run).

**Already in the app (no build needed):** taste match with friends (F12: on a friend's page), per-song then vs now (F16), On this day on History.

**Parked:** item 4 (switching artist): the cost is the new page's one required first layout; cutting it means laying out fewer sleeves up front, a bigger change. Item 25 closed yesterday.

**Still open on the list:** F20, F21, F23 onward (next record, unheard discography, crate dig, custom shelves…), items 6–11, and your Movies & TV picks G1–G4. The ideas needing a server or outside data are noted at the end of F.

## Daytime, Dec 1 (Skyler's iPhone notes, 08:17)
Skyler: Crate dig sleeves and The 10s don't look like records (shiny, not wrapped; gold icons); the singles stack was squashed into a thin line; History is a really long scroll. "Other than that just keep going."
- [x] build 2026.12.01-w: singles stack square again. Cause: the artist score line (11.29-n) reused the stack's class `.hxsc`; renamed `.hxspk`. Flow check added.
- [x] build 2026.12.01-x: History in five tabs (Log, Year, Shelves, Crates, Insights); only the open one is drawn, remembered per device. Each History bench check opens its tab.
- [x] build 2026.12.01-y: crate records are square LP jackets with the disc's ring pressed through, real shrink-wrap (haze, folds, seam), "New to you" sticker on Crate dig.
- [x] build 2026.12.01-z: The 10s: jacket + picture disc slid out + gold 10 sticker (frame gone). WebKit flows: known misses only.
- Letters after z: -za, -zb, …
- [x] build 2026.12.01-zc (shipped with -zd): Reduce Motion stops the movers RM=1 found (This week records + streak, Friends this week rows, cards outside .pv, slow-spinning records, Movies & TV stats bars). Left: short state transitions (shelf record slide, checkbox tap).

### Desktop (Skyler 11:29: "really funky visual glitches", "not letting me open any singles"; video)
- [x] build 2026.12.01-zd: desktop singles open again. -h passed prs/prsSt to the album sheet but not gfSingleHtml: every desktop single threw "prs is not defined". Bench: desktop single-open check at 1280/1440/1920 (with page errors).
- [x] build 2026.12.01-ze: desktop album insides fade in as the jacket finishes opening (were blank ~0.3–0.5 s; delays 0.35 s earlier, phone unchanged). Bench: `DFILM=1` films a desktop open/close (`DFILM=10`: the close at 1/10 speed).
- [ ] Close drifting toward the bottom: not reproduced. Bench (incl. closing the last album from the page bottom) holds the sleeve still through the flight, then eases back. In the video the page scrolls up mid-close and Fans also spin blanks. Asked Skyler: Chrome or Brave, every album or the last ones?
- [ ] The "rings" record: the last instant of the close (the spread fades out while its record is large). Cosmetic, left.

### Daytime, Dec 2
- [x] build 2026.12.01-zj: Listening calendar day/month taps redraw only the calendar card (Speed watch on -v: `lcday` taps ~130 ms on the phone, each a full History redraw). Flow check: no full redraw on a day tap. Not measured on the phone yet.
- [x] build 2026.12.01-zk: F23 (above).
- Suggest box: new since Nov 30: `lcday` (fixed in -zj), `hjump` worst 135–139 ms (item 6, parked), one `start` 2.9 s on -y. No crashes.
- Next: item 11 (BIG flows), then item 7, then F24.

## How each run works
- `git pull` first; read CLAUDE.md and follow it (CHANGELOG + sw.js CACHE together, one change per build, plain-English notes, bench before pushes that touch album/sleeves/rating/artist page, `BIG=1` for anything that scales with the library, WebKit `ONLY=flows`).
- Take the next open item from the top. Mark `[~] (run HH:MM)` when starting, `[x] build -X, commit, one line` when shipped, `[!] reason` if dropped/parked.
- Measure once before and once after (`PROFTAP=1 PROF=<step>` profiles just the tap).
- Stop starting new items ~50 min into a run; update both copies, add a Run log line.
- The last run (06:30) writes the morning summary at the top.

## A. From the phone's Speed watch notes (newest: -o, Nov 30 08:21)
- [x] build 2026.12.01-a, e986b00: index kept between opens, rebuilt only on change, built ahead in a quiet moment after start/changes (BIG first open 43 → ~5 ms of script; the rest of the phone's 176 ms frame is the keyboard opening, which has to happen in the tap). Flows 104/104. 1. Search open: tap 39 ms but worst frame 176 ms (index built on open). Build the index ahead in an idle moment (and keep it fresh when the log changes), so opening only draws the box.
- [x] build 2026.12.01-b: a page hidden at any point before its first paint is no longer timed as a start. Smoke 18/18. 2. Speed watch: a resume from the background is logged as a `start` with a huge "tap" (1,157,234 ms; 1,170,788 ms). Only log real starts.
- [x] build 2026.12.01-i: closed panels built only when opened (pvPanel takes a function; the rating breakdown went through the whole log on every draw), Settings counts from lxCounts (not re-run on each cover color), Number toLocaleString() shares one formatter. BIG Chrome 4×: Settings draw 102 → 44 ms, tap 254 → 119 ms. Flows 114/114. 3. Settings from the menu: ~217–230 ms tap at BIG (render ~133–140 ms). Profile the tap and trim.
- [!] (run 4) measured, no build: in the tap (BIG, Chrome 4×), getBoundingClientRect ~117–151 ms and hxDrift ~54 ms are the new page's one required first layout, charged to whichever code reads first (the flight's discSnap/flyOut, phPull, the drift). Deferring the drift's scroll read only moved the charge (a scroll event reads it again before paint), so it was reverted. A real cut would mean a smaller first layout of the artist page (fewer sleeves laid out until scrolled into view), a bigger change than a night item. 4. Switching artist from the library ("other artist"): ~338–359 ms tap at BIG (render ~182–198 ms). Profile and trim.
- [x] build 2026.12.01-t: the 2nd draw is "Loading your play history…" then the loaded page (plLoad from IndexedDB). The play history is now loaded in the idle moment after start (with the search index and date formatters). Unconfirmed in the bench (it taps Stats 1.5 s after start, before the ~4 s idle warm); on the phone the first Stats of a session should draw once. Smoke 18/18. 5. Stats from the menu redraws twice (renders 2). Find the second redraw and drop it if it isn't needed.
- [!] (12:20) parked: PROFTAP open: gfPgPlace 85–300 ms self = setting the gatefold page (`sp.scrollLeft`) forces the new sheet's one required first layout; the motion's later reads are small (10–15 ms), so no second layout. Cutting it means not laying out the Details page on open, but the cover pack and records the open/close motions use live there. 6. Album open (`hjump`): phone worst frames 147–214 ms, -o 170 ms. Next cost after -b: the newly built jacket's forced layout in the tap. Profile (`PROFTAP=1 PROF=open`) and cut if it can move out of the tap without changing the motion.
- [ ] 7. History again after -v: what's left at BIG (rhAll, hYear, lsHeal). Only if a clear win.

## B. Safety checks over last night's and this morning's features (11.30-a → -v), bench only unless something's wrong
- [ ] 8. Full WebKit bench (not just flows) once: the ticket stub's tear/drop, PERFECT stamp, crate flip and Shuffle, This week records and streak are new animations; a page crash there is real.
- [x] build 2026.12.01-zc. 9. `RM=1` over the new features: nothing left moving with reduced motion on.
- [!] (12:45) parked: added a LAYERS=1 sweep to the page run (each History tab + This week), but the sampler only reads when the layer tree changes, so most samples are null; seen: History Log 146 MB, Year 181 MB (scrolled), under the 220 MB album budget. Needs a reliable layer read. 10. `LAYERS=1` on the new pieces (ticket stub over the tab bar, search sheet, crate, This week): no big composited layers left behind after they settle (iPhone memory).
- [ ] 11. `BIG=1` flows: new features at Skyler's library size (search typing, This week, calendar, Year in records, Friends this week); any tap over ~100 ms at 4× gets an item.
- [x] (06:25) no new notes since Nov 30 08:21 (no phone use today). 12. Check the Suggest box again at the end of the night; fix any new `[crash]`/`[dropped]`.

## F. Music features (Skyler 01:16: all of them, best first)
Each is one build unless marked. Where an idea needs something the app doesn't have, it's at the end (F-later) with what it needs.
- [x] build 2026.12.01-c: a 7-inch in its sleeve on This week (record slides half out and turns once; still with reduced motion), seeded by the date, songs 8+, deduped by artist+title, in Share the week. Flows 106/106 (bench: OKS=1 lists passing checks). F1. Song of the day (11): This week deals one of your 8+ songs each day (same song all day, different each day), with its album to open.
- [x] build 2026.12.01-d: History card after Year in records; ‹ › through rated months; ↗ Share makes a 1080×1350 PNG (record + top three) or downloads it. Flows 108/108. F2. Month in records (31): History card (month picker) — a pressed record of the month: albums rated, best album, rating spread as grooves; Share makes a picture.
- [x] build 2026.12.01-e: tags on the mark (tg, up to 8, per edition), stamped chips under the liner note, starter + your own; History "Your crates" (a tag picker + a flip-through crate reusing the Listen list crate, best rated front, Shuffle). Full Chrome bench: all budgets met; flows 111/111. WebKit flows: known headless desktop misses; Ticket stub "in view" missed once and passed on the re-run (flake, watch). F3. Mood tags + crates (20): tag an album (on its Details / inside card: a few starter tags + your own); Listen/History gets a Tags shelf, each tag opens a crate you flip through (reuse the Listen list crate).
- [x] build 2026.12.01-f: gold seal under Your progress when every studio album (2+) is rated (count + average), stamps once per artist per session; still with reduced motion. Full Chrome bench: all budgets met, flows 112/112; WebKit flows: known headless desktop misses only. F4. Discography complete stamp (26): every studio album of an artist rated → a gold "Complete" seal on the artist page (and a quiet note on the shelf).
- [x] build 2026.12.01-g: gold crown sticker inside the cover corner of the top-rated album (2+ rated; ties up to 2 both crowned, more = none), in its label for screen readers. Full Chrome bench: all budgets met, flows 113/113; WebKit flows: known desktop misses. F5. Peak album crown (35): each artist's top-rated album gets a small crown on its shelf sleeve.
- [x] build 2026.12.01-h: classes on the shelf record (.hxv) and the open album record (.gf-vr): 9 = colored vinyl in the album color, 10 = picture disc (--pa cover art); shows from the next open (the open album record isn't repatched on a rate). Full Chrome bench: budgets met, flows 114/114; WebKit flows: known headless misses. F6. Colored vinyl (4) + picture disc (5): a 9+ album's record presses in a colored/marbled vinyl in its color; a 10 is a picture disc of its cover. Sleeve/record change → full bench + WebKit flows.
- [x] build 2026.12.01-j: History already had On this day (hOnDay, since 11.29); This week now shows the same card under the streak (this week only). Flows 115/115. F7. On this day (53): This week and History show what you rated on this date in past years.
- [x] build 2026.12.01-k: History card (albums with 2+ listens, most first, ↻ count, up to 10), reusing the On this day row. Flows 116/116. F8. Heavy rotation (43): a shelf of your most-relistened albums (History).
- [x] build 2026.12.01-l: History rows (both styles): ↗ grower / ↘ faded when the latest score is ≥1 above/below the first listen's (album page not done: History is where relistens are shown). Flows 117/117. F9. Grower / faded (17): albums whose score went up on relistens get a "grower" tag, down a "faded" one (History rows + album page).
- [x] build 2026.12.01-m: History "The 10s": every album rated 10, gold frames in a grid, in rating order; stagger in, still with reduced motion. Flows 118/118. F10. Perfect 10 wall (42): every 10 on one wall (History).
- [x] build 2026.12.01-n: History "The song shelf": up to 12 songs rated 8+ (one per artist+title), best first, as 7-inches (Song of the day's record) on a sideways shelf. Flows 119/119. F11. Song shelf (65): your all-time top songs as 7-inch singles on a shelf (History or Stats).
- [x] already in the app (no build): a friend's page shows "% taste match" from everything you both rated, the albums you split on most and agree on (pfTaste / accMatch). F12. Taste match + friend overlap (50, 49): % match with each friend and the albums where you disagree most (Friends).
- [x] build 2026.12.01-o: Listen list crate sleeves and the UP NEXT front sleeve wear a clear film (glare streaks, crinkle edge) via .pvslv.sw::before; the tear-off on rating isn't built (a rated album leaves the list). Flows 120/120. F13. Shrink-wrap (7): Listen list sleeves wear clear shrink-wrap; rating the album tears it off (once).
- [x] build 2026.12.01-p: shelf sleeves (.hxc) get a worn ring at 3+ listens, deeper at 6+ (plain white gradients, no blend mode). Full Chrome bench: budgets met, flows 121/121. WebKit flows twice: only the known desktop misses repeated; one-off misses that passed on the other run: the color field after rating + background update (166 px, run 1), pools carry-over (run 1), the loader checks (run 2). Watch on the phone: the color field shouldn't jump when an album closes. F14. Ring wear (1): sleeves get a faint worn ring with relistens (3+). Sleeve change → bench.
- [x] build 2026.12.01-q: S.goals {wk,yr}; This week "Weekly goal" ring (albums rated or relistened this week / goal, chips 1–7), History "<year> goal" record (12 grooves light up, pace line, chips 25–200). Flows 123/123. F15. Album goal (70) + year goal (73): set a pace (a day / N a week) and a yearly target; a ring on This week and a record that fills on History.
- [x] already in the app (no build): an album's song rows show each song's change from the listen before (lsSongDelta), and its rating card shows last listen → now (11.30-g). F16. Then vs now (19): first vs latest rating of an album, song by song (album Details, relistened albums only).
- [x] build 2026.12.01-u: Settings "Blind rerating" (this device): a relisten's rating card shows "Last listen ?" until this listen is scored; dragging doesn't reveal it. Full Chrome bench: album close 152 ms on the first full run (over by 2; the build doesn't touch closing), 144 ms on the album re-run with all budgets met; flows 126/126. WebKit flows: known headless misses. F17. Blind rate (18): an option to hide the old score while rerating, then reveal the change.
- [x] build 2026.12.01-r (done before F16/F17, which need the album bench): This week "Worth another spin?" — an album rated 9+ or ≤4 last listened 6+ months ago, same pick all week; Not now hides it 30 days (this device). Flows 124/124. F18. Rerate reminder (16): after 6 months, a "worth another spin?" card for an album you rated very high or low (This week).
- [x] build 2026.12.01-s: built as ONE History card "Your scores, looked at" with tiles (kindest/hardest, consistency, decades, best-song position, length, debut vs latest, drift, weekday, biggest changes; fingerprint vs friends left out: it needs friends' full logs). Also: History had grown to ~183 ms at BIG with tonight's cards; the song shelf is now cached per change and the common date formatters are made in the idle moment after start: back to ~93 ms. Flows 125/125. F19. Stats cards, one per build: harshest/kindest artists (33), consistency per artist (34), era map by decade (36), track-position favorites (37), length vs score (38), debut vs latest (39), hours listened (40), rating drift (41), weekday patterns (45), biggest jumps (44), rating fingerprint vs friends (32).
- [x] build 2026.12.01-za: under Your progress (tap slides to the record and opens it; patched on close) + a This week card for the artist rated most recently. Full Chrome bench: all met; flows 132. F20. Next record (46): on an artist you're mid-way through, the next unheard album in release order (artist page + This week).
- [x] build 2026.12.01-zb: unheard (no song heard, unrated) albums/EPs on the shelf wear shrink-wrap with the record tucked in; the wrap peels off on close once heard. Also renamed the crate film class (`.sw` collided with the global swatch rule: stray margin + border since -o). Full bench met except safe rate:card (52.9/64.2 ms; live -za measured 69.7 ms on the same step = noise). F21. Unheard discography (25): an artist's unheard albums shown shrink-wrapped on their page (needs F13).
- [x] build 2026.12.01-v: History crate (reuses the tag crate; sealed sleeves), studio albums + EPs unrated by artists averaging 7.5+ over 2+ albums. Flows 127/127. F22. Crate dig (24): a crate of unrated albums by artists you rate highly.
- [x] build 2026.12.01-zk: History › Shelves: Desert island 10 (10 numbered slots, pick from rated albums, move/swap/take off, swaps logged in S.isl) + Your shelves (S.shelves: make, rename, delete, add, reorder); changes patch just the two cards. Flows 143/143. F23. Custom shelves (21) + Desert island 10 (22): named shelves you fill and order; a 10-slot desert island shelf that remembers swaps.
- [ ] F24. Ranked list mode (23): drag an artist's albums (or a year's) into your own ranking.
- [ ] F25. Side A / Side B (13): split songs into sides (auto at the middle, adjustable); each side's average on the album.
- [ ] F26. Interludes off (69): mark intros/interludes/skits; they don't count toward the album average.
- [ ] F27. Skip list (67): songs rated ≤ 4 show faded on the album.
- [ ] F28. Song notes (68): a one-line note per song, printed on its label/row.
- [ ] F29. Song of the year (66): Year in records for songs.
- [ ] F30. Hype sticker (3): a round sticker on the sleeve with your liner note or best song.
- [ ] F31. Pressing number (2): "No. 0147" in the order you first rated albums, on the sleeve/label.
- [ ] F32. Matrix etching (9): the record's run-out shows the date you first rated it.
- [ ] F33. Inner sleeve lyrics card (8): a printed card with your song notes (needs F28).
- [ ] F34. Obi strip (6): a paper band on favorites (needs a favorite flag; add one).
- [ ] F35. Needle drop (12): a random 8+ song with a needle-drop moment.
- [ ] F36. First listen mode (14): a focused sleeve for rating songs as you go through an album the first time.
- [ ] F37. Listening session (15): start/stop; what you rate in it is one evening in History.
- [ ] F38. Anniversary shelf (52): your rated albums turning 10/20/30 this week.
- [ ] F39. Shelf by color (29) and by year/decade (30): library sort options.
- [ ] F40. Turntable mode (74): a big spinning record of the album you're on; the tonearm lands as it opens.
- [ ] F41. Dust (77): albums not opened in a year gather a little dust; opening wipes it.
- [ ] F42. Seasonal sleeves (76) and Record Store Day (75): small dated touches.
- [ ] F43. Year story (79): an end-of-year story you tap through.
- [ ] F44. Easter egg (80): spinning a 10's record backwards.
- [ ] F45. Discography challenges (71) + backlog meter (72).
- [ ] F46. Wantlist flag (27): Listen list albums you loved → "buy on vinyl" for the Collection.
- [ ] F47. Share a shelf (54) + send a rating card to a friend (55).
- [ ] F48. Friend's sleeve (56): flip your sleeve to see a friend's score and notes for that album.
- [ ] F49. Friend's pick for you (48) and reactions (58): need the friends Worker to carry a new message type; build only if the Worker change is small.
- [ ] F50. Artist timeline (60), live/covers shelves (62), feature map (64).
- [ ] F51. Liner notes page (78): a printable page of your notes for an album.
- [ ] F52. Tools: CSV export (83), merge duplicates (84), undo last changes (85), last.fm import (82); play link-out (81) only where missing.
- F-later (need something the app doesn't have; don't half-build): live listening party (57) and public profile (59) need a realtime/public server; new release radar (51), artist bio (61), side projects (63) and Collection value (28) need outside data sources (check what MusicBrainz/Discogs allow first); gatefold photo (10) needs photo storage. Write a short plan for each instead, at the end of the night if there's time.

## G. Movies & TV (Skyler's picks, after F20)
- [x] build 2026.12.01-zf: Up next is a poster crate (the music crate, 2:3 posters), the row behind See all as a row. G1. Watchlist crate: films to watch as posters you flip through (swipe, Shuffle).
- [x] build 2026.12.01-zg: Box sets opens with a Next episode strip (each show in progress, next unwatched after where you stopped, Watched moves it on). G2. Next episode up: the next unwatched episode of each show you're in, one tap to mark.
- [x] build 2026.12.01-zh: Diary's Stub book (one stub per rated film, latest rated watch, newest first, tinted by the film, page turns). G3. Ticket stub book: every rated film's stub in a little book, newest first.
- [x] build 2026.12.01-zi: This week card (week's best same-day film + album, else the latest pairing) and a Double feature line on the film's stub. G4. Double feature: a film paired with an album you rated the same day (This week + the stub).

## C. Housekeeping
- [x] (06:47) written at the top. 13. Morning summary at the top of this list (last run): every build, what to try on the phone first (yesterday's list still stands), anything parked.

## Run log
- Run 1 01:00–01:55 Denver (Skyler awake until ~01:16, then asleep): shipped 2026.12.01-a (search index kept ready), -b (Speed watch: no fake starts), -c (Song of the day), -d (Month in records). Added every music idea to the list (F1–F52, G1–G4) per Skyler 01:16. Chrome flows 108/108. Bench: `OKS=1` lists passing checks. Next: F3 (mood tags + crates).
- Run 2 01:57–03:20 Denver: shipped 2026.12.01-e (mood tags + Your crates) and -f (discography complete seal). Full Chrome bench both: all budgets met; flows 112/112. WebKit flows: known headless desktop misses; Ticket stub in-view missed once (passed on re-run). Next: F5 (peak album crown).
- Run 3 02:58–04:00 Denver: shipped 2026.12.01-g (peak album crown) and -h (colored vinyl for a 9, picture disc for a 10). Full Chrome bench both: budgets met; flows 114/114. WebKit flows: known headless misses only. Next: item 3 (Settings tap), item 4 (artist switch), then F7.
- Run 4 03:58–04:40 Denver: shipped 2026.12.01-i (Settings: closed panels built only when opened, counts without colors, shared number formatter; BIG Settings draw 102 → 44 ms, tap 254 → 119 ms), -j (On this day on This week), -k (Heavy rotation on History), -l (grower / faded). Item 4 (artist switch) measured and parked: the cost is the new page's one required first layout. Flows 117/117. Next: F10 (Perfect 10 wall).
- Run 5 04:41–05:35 Denver: shipped 2026.12.01-m (The 10s wall), -n (The song shelf), -o (shrink-wrap on Listen list records), -p (ring wear). F12 was already in the app (taste match on a friend's page). Flows 121/121; -p full Chrome bench: budgets met. WebKit flows noisy tonight: one-off misses (color field after a background update, pools carry-over, loader) that passed on the other run. Next: F15 (goals).
- Run 6 05:41–06:15 Denver: shipped 2026.12.01-q (weekly + year goals), -r (Worth another spin?), -s (Your scores, looked at; History back to ~93 ms at BIG after tonight's cards). F16/F17 (album inside card / rating card) left for later: they need the full album bench. Flows 125/125. Next: item 5 (Stats double redraw), F16, F17, F20.
- Run 7 (last) 06:15–06:50 Denver: shipped 2026.12.01-t (play history loaded in the idle moment after start) and -u (Blind rerating). F16 already in the app. Suggest box: nothing new. Wrote the morning summary. Flows 126/126.
- 07:08: also shipped 2026.12.01-v (Crate dig). Flows 127/127. Night done: 22 builds (a → v).

- Daytime Dec 1 (08:17–13:30 Denver): shipped -w → -zi (14 builds): singles stack, History tabs, crate jackets + shrink-wrap, The 10s picture discs, Next record, sealed shelf albums, reduced motion, desktop singles, desktop insides, Up next crate, Next episode, Stub book, Double feature. Items 6 and 10 parked. Open: the desktop close drift (waiting on Skyler), F23 onward, 11, 7.
