# Overnight run — night of Dec 13 → Dec 14, 2026

> Live at the start: **2026.12.14-b**. Skyler (Dec 14, ~1:28 AM Denver): keep building overnight on top of the builds he hasn't reviewed yet; he'll go through the Test pressing checks when he has time. Every build below has 1–3 checks in the Test pressing label (bottom left), newest first, each tagged Phone, PC or Either.

**Suggest box at the start:** KV `suggestions` held only old Speed/Refresh notes. D1 `bugs` had two Broken Test pressing answers, both really design asks, so they went first (rows deleted once fixed):
- 2026.12.13-p#1 (Play on Spotify in First listen): "not broken, but I want some design changes to make it more song and album centric rather than just a record" → **-c**.
- 2026.12.13-l#2 (secret groove): "I don't understand the point of this feature" → **-d**.

## Builds
- [x] **2026.12.14-c — First listen is about the songs and the album.** The cover is in front the whole time with the record peeking out of its sleeve (the tone arm and progress dots are gone), and the full tracklist sits under the song: the one you're on is lit, scores fill in as you go, song lengths show when known, any row jumps to that song. FL flow extended (tracklist fills in, row jump).
- [x] **2026.12.14-d — The secret groove says what it's for.** Real records hide a message in the run-out groove; a 10's now shows when you gave it the 10, how many listens, and your liner note (or favourite song on it). Turntable mode says when a record has one; tapping the message puts it away (it also sits above the tone arm now). SCR flow extended.
- [x] **2026.12.14-e — Dated touches (F42).** A release whose birthday is today wears a gold "N today" tag on its shelf sleeve. In the 10 days before Record Store Day (April; the third Saturday is used, marked "expected", until the date is in `RSD_KNOWN`; plus Black Friday RSD), This week shows "your list for the shop": Want on vinyl wishlist first, then 9s and 10s not owned. Test pressing "Show me" fakes RSD in 3 days (`rsdgo`). New flow RSD.
- [x] **2026.12.14-f — Side by side with a friend (F48).** In an album's Friends strip, a friend who rated its songs has Side by side: both album scores, every song with both scores on one 1–10 line, how often you agree, the song you both love, the biggest split, and their review. New flow FRC. (Class prefix `fsb`, since `.frc` was already the Friends list card.)
- [x] **2026.12.14-g — Recent changes with Undo (F52).** Settings › Your data › Recent changes: every score set/changed/cleared this week (device only, last 40), Undo restores the old mark exactly (listen history too); re-rating the same thing within 2 min is one change. Album bench: open 220.8 / rate:card 47.1 / set 23.7 / done 36.2 (block 58) / close 141.5 ms, layers ~167 MB, all budgets met. New flow RCU.
- [x] **2026.12.14-h — Who they work with (F50 feature map).** Artist page, under Appears on: the artist in the middle, a bubble per guest featured on their songs (size = songs together, gold = how well you rated them). Tap a guest for the shared songs (each opens its album) and a button to the guest's page if they're in your library. `BIG=1 ONLY=pages`: all budgets met. New flow FM.
- [x] **2026.12.14-i — Send a friend an album (F49) + Worker 39.** Album More menu › Send it to a friend (friend, optional line). It shows at the top of their Friends › Activity as Picked for you (counted on the Friends button until seen), with Open it / Add to Listen list and reactions Loved it, Not for me, Saving it; the sender sees the reaction under You sent. Worker: `/acct/picks` (GET, POST friends only, 30/day), `/picks/react`, `/picks/seen`; D1 table `acct_picks` (90 days; Spotify CDN covers are not stored). Deployed and checked live (version 39). New flow PK (Worker mocked).
- [x] **2026.12.14-j — Pick up a First listen.** A First listen you stop partway (remembered on the device, 60 days) keeps its button as "Pick up your first listen" with how far you got, and opens on the next unrated song; scoring the album ends it.
- [x] **2026.12.14-k — Notes in First listen.** A one-line note box per song (the song's own note) and the album's liner note on the last step; saved on move, close or leaving the box.
- [x] **2026.12.14-l — Friends' picks on This week.** Picks you haven't answered yet also show on This week under Picked for you (newest 3); This week now loads friends/picks too.

**Full flow run:** 218/218 on -l (Chrome, OFFLINE=0). One earlier run on -k had a single miss (desktop 1920: last album still open after Close); it passed alone (new `DLAST=1` option) and in the full re-run, so I read it as timing. Note: with Who they work with below the shelf, scrolling to the bottom now leaves the last album above the window at 1280/1440, so that check is gentler than it was.

## Left on the F list
F50's other two parts: artist timeline (the era timeline on the artist page already covers it) and live/covers shelves (live is the Details box from 12.10-m; covers can't be detected reliably from titles). F52's last.fm import is skipped: Last.fm now needs Pro for the calls we'd use. Merge duplicates: not started.

## Morning: what to check first
Open the Test pressing label. Biggest to try: First listen redesign + pick up + notes (-c/-j/-k), Send a friend an album (-i/-l, needs a friend), Who they work with (-h), Recent changes (-g).
