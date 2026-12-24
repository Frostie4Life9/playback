/* =========================================================
   Playback — sync  (worker version 39, 2026.12.14)
   Cloudflare Worker + KV. Same setup pattern as protocol-sync
   and gamelog-sync.

   SETUP (dashboard)
   1. Workers & Pages > Create > Start with Hello World
      -> name it "playback-sync" -> Deploy
   2. Edit code -> delete everything -> paste this file -> Deploy
   3. Settings > Bindings > Add > KV namespace
        Variable name: STATE
        KV namespace:  playback   (already created)
   4. Settings > Variables and Secrets > Add
        Type: Secret   Name: SECRET   Value: a long random string you invent
   5. Deploy again, then paste the Worker URL and the secret into
      Playback's Sync panel (bottom of the app).

   UPDATING an existing Worker: nothing to do. This Worker is connected to
   GitHub (Workers Builds, set up by wrangler.jsonc at the repo root), so every
   push to main deploys it, and the binding and secrets stay. Only if that
   connection is ever removed: open it > Edit code > select all, paste this
   file over it > Deploy.

   SPOTIFY HOURLY CHECK (version 3): Settings > Trigger events > Add >
   Cron trigger > every hour ("0 * * * *") > save. Without it the Worker
   only checks Spotify when the app asks.

   Opening the URL in a browser should return {"error":"unauthorized"}.

   ROUTES (all need the x-sync-key header)
   GET  /   -> the saved log (or null). With ?gz=1 a compressed log comes
               back compressed (content-type application/gzip); without it,
               it is unpacked to plain JSON for older copies of the app.
   PUT  /   -> save the log, either plain JSON (up to 1 MB) or gzipped
               (content-type application/gzip, ?mtime=<log mtime>, up to
               20 MB compressed, which is roughly 80-100 MB of log). Refused
               with 409 (and the stored copy) if the stored copy is newer, so
               a stale device can't overwrite fresher data. Since version 9 the
               app also sends ?base=<the mtime it last synced>, and the upload is
               refused when the stored log has changed since then, because a
               device that fell behind stamps its upload with the current time
               and would otherwise always look newer. ?force=1 overrides both
               when you choose "Keep this device". The previous copy is kept
               under "state-prev", and the first save of each day (Provo time)
               files the log as it stood under "state-day-YYYY-MM-DD" for 15 days.

   Compressed uploads are stored as-is and never unpacked here, which keeps
   each request well inside the free plan's CPU limit. The log's mtime rides
   along as KV metadata so the newer-copy check needs no parsing.
   Every response carries x-pb-worker: 5 so the app knows what this Worker
   can do (2 = compressed sync, 3 = Spotify plays, 4 = Spotify catalog too,
   5 = the morning-brief list, 6 = Discogs pressing search, 7 = Discogs pressing photos, 8 = your own record photos,
   11 = Google accounts, friends and friends' ratings, 12 = a capped copy of a friend's log under their Google account, 13 = the owner can sign in with Google instead of pasting the sync key, 14 = profile picture and account color, 15 = the owner can list every account: GET /users, see the accounts section above the export, 16 = Apple Music artist photos: GET /apple/art, 20 = those photos saved for everyone and open to signed-in friends: GET /acct/apple/art, 21 = &fresh=1 skips the saved copy, 22 = POST /spotify/play starts an album on your Spotify, 25 = new music from followed artists and push notifications: /acct/nm, 26 = that check reads Spotify).

   MORNING BRIEF (version 5)
   The app keeps a tiny list of the next episode of each show you follow
   (title, season, episode, air date) under its own key, so this Worker never
   has to unpack your log.
   PUT  /brief  (x-sync-key as usual) -> the app saves that list.
   GET  /brief?k=<BRIEF_KEY> -> {today, tomorrow, timezone, updated, tonight:[],
                    tomorrowEps:[], thisWeek:[]}, with "today" worked out in
                    America/Denver. This one route does NOT use the sync key:
                    it takes a second, read-only secret so your morning brief
                    can fetch it. To turn it on: Settings > Variables and
                    Secrets > Add > Type: Secret, Name: BRIEF_KEY, Value: a long
                    random string you invent (not the SECRET). Without BRIEF_KEY
                    the route answers 404. It only ever holds show titles and
                    air dates.

   SPOTIFY (version 3)
   PUT    /spotify  {cid, rt, at, exp} -> the app hands over its Spotify sign-in
                    (PKCE: client ID + refresh token, no client secret). Checks
                    Spotify straight away.
   GET    /spotify?after=<ms> -> {connected, err, polled, cronAt, plays:[...]}
                    plays newer than <ms>, oldest first. Checks Spotify first if
                    the last check is over a minute old.
   DELETE /spotify  -> forgets the sign-in and the stored plays.
   POST   /spotify/play {album, track?, pos?} (version 22; track/pos version 23) -> starts that album from its first song
                    (or from the given song) on
                    whichever device has Spotify open (or the only one Spotify
                    lists). {ok} | {error:'nodevice'} | {error:'scope'} (the
                    sign-in predates the play permission: reconnect Spotify).
   GET    /spotify/now (version 40) -> what Spotify is playing right now, slimmed ({on:false} when nothing is), never stored
   POST   /spotify/now {play} (version 40) -> resume (true) or pause (false) it
   GET    /spotify/lists (version 41) -> {lists:[{id,name}]}, the playlists you own ({error:'scope'}: sign in to Spotify once more)
   POST   /spotify/copy {list, name} (version 41) -> the private copy of one of your playlists that Playback works in, sorted by album and checked by count; the original is only read
   POST   /spotify/tidy {list, since, snap} (version 41) -> songs you added to that copy yourself, moved from the bottom to the top
   POST   /spotify/lift {list, al, a, songs} (version 41) -> an album you're hearing again, moved to the top of that copy
   POST   /spotify/save {like, list, add} (version 41) -> puts just-rated songs in Liked Songs and in one playlist, never twice;
                    {unlike, rem} takes off songs whose score was slid under 6 or 8. GET /spotify also says save:true when the sign-in allows this.
   GET    /spotify/api?p=<path> (version 4) -> a read-only Spotify catalog request
                    (artist search, an artist's albums, an album and its tracks)
                    made with the stored sign-in, so the app can build tracklists
                    from exactly what Spotify carries. Nothing else is allowed through.
                    Since version 10 a single album or single artist answer is kept in KV
                    for 30 days and shared by every device, so asking again costs Spotify
                    nothing. Adding &bust=1 skips the saved copy and refreshes it.
   PUT    /photo?k=<copy>/<slot> (version 8) -> stores your own photo of a record
                    (front, back, inner, labA, labB) in the STATE KV under photo:<k>;
                    answers with a signed link the app keeps in your log
   GET    /photo?k=&s=&v=  -> that photo; no sync key, the signature is the pass
   DELETE /photo?k=  -> removes it
   GET    /discogs/release?id= (version 7) -> one pressing's photos (front, back,
                    inner sleeves, labels) as Discogs owners uploaded them
   GET    /discogs?artist=&title=&barcode=&catno= (version 6) -> a vinyl pressing
                    search on Discogs, answered with Discogs' own JSON ({results:[...]}),
                    so the Collection tab can offer the exact pressing you own.
                    Needs a free personal access token as a Secret named
                    DISCOGS_TOKEN (discogs.com > Settings > Developers > Generate
                    new token; Cloudflare > this Worker > Settings > Variables and
                    Secrets > Add > Secret). Without it the route answers
                    {"error":"no discogs token"} and the Collection tab still works by hand.
   The hourly Cron Trigger checks Spotify's recently played (it only keeps your
   last 50 plays) and adds new ones to a list of the last 3000.
   Spotify rotates the refresh token on every refresh, so only the hourly check
   refreshes it while that check is running (it renews it every hour, so the
   catalog route always has a live token); app requests just use the current
   access token. The sign-in (spotify-auth) and the check results (spotify-meta)
   are separate keys so a check can never write back an old refresh token.
   ========================================================= */

const KEYNAME = 'state';
const PREV = 'state-prev';
const MAX_JSON = 1024 * 1024;
const MAX_GZ = 20 * 1024 * 1024;   // KV allows 25 MiB per value
const SP_AUTH = 'spotify-auth', SP_META = 'spotify-meta', SP_PLAYS = 'spotify-plays', SP_MAX = 3000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-sync-key, authorization',
  'Access-Control-Expose-Headers': 'x-pb-worker, retry-after, x-pb-cache',
  'Access-Control-Max-Age': '86400',
  'x-pb-worker': '26'
};
const JSON_H = Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store' }, CORS);
const GZ_H = Object.assign({ 'content-type': 'application/gzip', 'cache-control': 'no-store' }, CORS);

function reply(body, status) {
  return new Response(JSON.stringify(body), { status: status || 200, headers: JSON_H });
}

function keyMatches(given, want) {
  let ok = given.length === want.length;
  for (let i = 0; i < Math.max(given.length, want.length); i++) {
    if (given.charCodeAt(i) !== want.charCodeAt(i)) ok = false;
  }
  return ok;
}

/* the stored log as { buf, enc: 'gzip'|'json', mtime } or null */
async function readStored(env) {
  const { value, metadata } = await env.STATE.getWithMetadata(KEYNAME, 'arrayBuffer');
  if (!value) return null;
  const enc = metadata && metadata.enc === 'gzip' ? 'gzip' : 'json';
  let mtime = metadata && typeof metadata.mtime === 'number' ? metadata.mtime : null;
  if (mtime === null && enc === 'json') {   // saved by worker version 1: read it once
    try { mtime = JSON.parse(new TextDecoder().decode(value)).mtime || 0; } catch (e) { mtime = 0; }
  }
  return { buf: value, enc, mtime: mtime || 0 };
}

function sendStored(st, wantGz, status) {
  if (st.enc === 'gzip' && !wantGz) {
    const plain = new Blob([st.buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(plain, { status: status || 200, headers: JSON_H });
  }
  return new Response(st.buf, { status: status || 200, headers: st.enc === 'gzip' ? GZ_H : JSON_H });
}

/* ---------- Morning brief ---------- */
const BRIEF = 'brief', BRIEF_TZ = 'America/Denver', MAX_BRIEF = 64 * 1024;
const addDay = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function briefPut(request, env) {
  const body = await request.text();
  if (body.length > MAX_BRIEF) return reply({ error: 'payload too large' }, 413);
  let p; try { p = JSON.parse(body); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
  if (!p || p.v !== 1 || !Array.isArray(p.shows)) return reply({ error: 'not a brief list' }, 400);
  const shows = [];
  for (const x of p.shows.slice(0, 100)) {
    if (!x || typeof x.t !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(String(x.d))) continue;
    shows.push({ t: x.t.slice(0, 200), n: Math.max(0, parseInt(x.n, 10) || 0), e: Math.max(0, parseInt(x.e, 10) || 0), d: x.d, behind: !!x.behind });
  }
  /* new albums and EPs from the artists you follow (version 18): [{a: artist, t: title, d: day}] */
  const rel = [];
  for (const x of (Array.isArray(p.rel) ? p.rel : []).slice(0, 20)) {
    if (!x || typeof x.a !== 'string' || typeof x.t !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(String(x.d))) continue;
    rel.push({ a: x.a.slice(0, 120), t: x.t.slice(0, 200), d: x.d });
  }
  /* the app resends the list every time it opens: only save when it actually changed (a read is free, a write is not) */
  const prev = await getJSON(env, BRIEF);
  if (prev && JSON.stringify(prev.shows) === JSON.stringify(shows) && JSON.stringify(prev.rel || []) === JSON.stringify(rel)) return reply({ ok: true, shows: shows.length, unchanged: true });
  await env.STATE.put(BRIEF, JSON.stringify({ at: Date.now(), shows, rel }));
  return reply({ ok: true, shows: shows.length, releases: rel.length });
}

async function briefGet(env, url) {
  const want = env.BRIEF_KEY ? String(env.BRIEF_KEY).trim() : '';
  if (!want) return reply({ error: 'not found' }, 404);
  if (!keyMatches((url.searchParams.get('k') || '').trim(), want)) return reply({ error: 'unauthorized' }, 401);
  const b = (await getJSON(env, BRIEF)) || { at: null, shows: [] };
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: BRIEF_TZ, year: 'numeric', month: 'numeric', day: 'numeric' })
    .formatToParts(new Date()).reduce((o, x) => (o[x.type] = x.value, o), {});
  const t0 = today.year + '-' + String(today.month).padStart(2, '0') + '-' + String(today.day).padStart(2, '0');
  const t1 = addDay(t0, 1), t7 = addDay(t0, 7);
  const shows = (b.shows || []).filter(x => x.d >= t0);
  return reply({
    today: t0, tomorrow: t1, timezone: BRIEF_TZ, updated: b.at,
    tonight: shows.filter(x => x.d === t0),
    tomorrowEps: shows.filter(x => x.d === t1),
    thisWeek: shows.filter(x => x.d > t1 && x.d <= t7),
    newReleases: b.rel || []
  });
}

/* ---------- Spotify ---------- */
async function getJSON(env, k) { try { return JSON.parse(await env.STATE.get(k)) } catch (e) { return null } }

async function spRefresh(env, auth) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: auth.rt, client_id: auth.cid })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { err: j.error === 'invalid_grant' ? 'reconnect' : 'sign-in ' + r.status };
  await env.STATE.put(SP_AUTH, JSON.stringify({ cid: auth.cid, rt: j.refresh_token || auth.rt, at: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, sc: typeof j.scope === 'string' && j.scope ? j.scope : auth.sc || '' }));
  return { at: j.access_token };
}

/* read-only catalog requests for building tracklists */
const CAT_OK = /^(search|artists\/[A-Za-z0-9]{22}(\/albums)?|albums\/[A-Za-z0-9]{22}(\/tracks)?)\?[A-Za-z0-9_=&%.,:+*'()\-]{0,600}$/;
const CAT_CACHE = /^(albums|artists)\/[A-Za-z0-9]{22}(\?[A-Za-z0-9_=&%.,:+*'()\-]{0,200})?$/;   /* one album or one artist, never lists or searches */
const CAT_TTL = 30 * 86400;
/* Apple Music artist photo (version 16). Apple's keyless lookup has no artist pictures, but every artist page on
   music.apple.com names one in its page metadata (og:image). A browser cannot read that page across sites, so this reads
   it here and hands back only the picture's address minus its size, so the app can ask Apple for the size it wants.
   Owner only (it sits behind the sync key like everything else), one call per artist: the app remembers the answer. */
/* Apple Music artist photos for everyone (version 20): each artist's picture address is saved for 60 days (a miss for 7) in the
   CATALOG table, so the page is only read from Apple once per artist for the whole app, owner and friends alike. A signed-in
   friend may ask for at most AART_CAP fresh ones a day; saved answers are free. */
const AART_TTL = 60 * 86400, AART_MISS_TTL = 7 * 86400, AART_CAP = 120;
async function appleArtCached(env, url, who) {
  const id = (url.searchParams.get('id') || '').replace(/\D/g, '');
  if (!id || id.length > 12 || !env.CATALOG) return appleArt(url);
  const ck = 'aart:' + id;
  const fresh = url.searchParams.get('fresh') === '1';   /* a new release came out: skip the saved copy once (version 21) */
  const hit = fresh ? null : await env.CATALOG.prepare('SELECT v FROM catalog WHERE k = ?1 AND exp > ?2').bind(ck, Date.now()).first('v').catch(() => null);
  if (hit) return hit === 'none' ? reply({ error: 'none' }, 404) : reply({ base: hit });
  if (who !== 'owner') { await acctInit(env); if (!(await rlHit(env, 'aart:' + who, AART_CAP, 86400))) return reply({ error: 'daily limit' }, 429); }
  const r = await appleArt(url);
  if (r.status === 200 || r.status === 404) {
    let v = 'none';
    if (r.status === 200) { try { v = (await r.clone().json()).base || 'none'; } catch (e) {} }
    try { await env.CATALOG.prepare('INSERT OR REPLACE INTO catalog (k, v, exp) VALUES (?1, ?2, ?3)').bind(ck, v, Date.now() + (v === 'none' ? AART_MISS_TTL : AART_TTL) * 1000).run(); } catch (e) { /* skip saving */ }
  }
  return r;
}
async function appleArt(url) {
  const id = (url.searchParams.get('id') || '').replace(/\D/g, '');
  if (!id || id.length > 12) return reply({ error: 'bad id' }, 400);
  const cc = /^[a-z]{2}$/.test(url.searchParams.get('c') || '') ? url.searchParams.get('c') : 'us';
  let r;
  try {
    r = await fetch('https://music.apple.com/' + cc + '/artist/' + id, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; PlaybackApp/1.0; +https://frostie4life9.github.io/playback/)', accept: 'text/html' },
      redirect: 'follow'
    });
  } catch (e) { return reply({ error: 'unreachable' }, 502); }
  if (r.status === 404) return reply({ error: 'none' }, 404);
  if (!r.ok || !r.body) return reply({ error: 'apple ' + r.status }, 502);
  /* the picture is named in the first part of the page: read only that much, not the whole 600 KB */
  const rd = r.body.getReader(), dec = new TextDecoder();
  let html = '';
  try {
    while (html.length < 150000) {
      const { done, value } = await rd.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (/<meta[^>]+og:image/i.test(html) && html.includes('</head>')) break;
    }
  } catch (e) {}
  try { await rd.cancel(); } catch (e) {}
  const m = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i);
  const u = m && m[1].replace(/&amp;/g, '&');
  if (!u || !/^https:\/\/is\d+-ssl\.mzstatic\.com\/image\/thumb\/[A-Za-z0-9_\-.\/]+\/[^\/]+$/.test(u)) return reply({ error: 'none' }, 404);
  return reply({ base: u.replace(/\/[^\/]+$/, '') });
}

async function spCatalog(env, url) {
  let p = url.searchParams.get('p') || '';
  if (!CAT_OK.test(p)) return reply({ error: 'path not allowed' }, 400);
  const bust = /[?&]bust=1(&|$)/.test(p);
  if (bust) p = p.replace(/([?&])bust=1(&|$)/, (m, a, b) => (b ? a : ''));
  const ckey = CAT_CACHE.test(p) ? 'spcat:' + p : '';
  if (ckey && !bust) {
    /* saved copies live in D1 (CATALOG); older ones saved in KV before this change are still read until they expire */
    let hit = null;
    if (env.CATALOG) hit = await env.CATALOG.prepare('SELECT v FROM catalog WHERE k = ?1 AND exp > ?2').bind(ckey, Date.now()).first('v').catch(() => null);
    if (!hit) hit = await env.STATE.get(ckey).catch(() => null);
    if (hit) return new Response(hit, { status: 200, headers: Object.assign({ 'x-pb-cache': 'hit' }, JSON_H) });   /* x-pb-cache lets the app count this as free */
  }
  const auth = await getJSON(env, SP_AUTH);
  if (!auth) return reply({ error: 'not connected' }, 409);
  let at = auth.at;
  if (!at || Date.now() > (auth.exp || 0) - 60000) {
    const meta = (await getJSON(env, SP_META)) || {};
    if (meta.err === 'reconnect') return reply({ error: 'reconnect' }, 409);
    const cronOff = !meta.cronAt || Date.now() - meta.cronAt > 3 * 3600 * 1000;
    if (!cronOff) return new Response(JSON.stringify({ error: 'token' }), { status: 503, headers: Object.assign({ 'retry-after': '30' }, JSON_H) });
    const t = await spRefresh(env, auth);
    if (t.err) { if (t.err === 'reconnect') { meta.err = 'reconnect'; await env.STATE.put(SP_META, JSON.stringify(meta)); } return reply({ error: t.err }, 409); }
    at = t.at;
  }
  const r = await fetch('https://api.spotify.com/v1/' + p, { headers: { authorization: 'Bearer ' + at } });
  if (r.status === 401) return new Response(JSON.stringify({ error: 'token' }), { status: 503, headers: Object.assign({ 'retry-after': '30' }, JSON_H) });
  const h = Object.assign({}, JSON_H);
  const ra = r.headers.get('retry-after'); if (ra) h['retry-after'] = ra;
  const body = await r.text();
  /* a failed save only means the next request asks Spotify again; never save to KV (1,000 writes a day) */
  if (ckey && r.status === 200 && env.CATALOG && body.length < 1500000) {
    try { await env.CATALOG.prepare('INSERT OR REPLACE INTO catalog (k, v, exp) VALUES (?1, ?2, ?3)').bind(ckey, body, Date.now() + CAT_TTL * 1000).run(); } catch (e) { /* skip saving */ }
  }
  return new Response(body, { status: r.status, headers: h });
}

/* Similar artists and songs (version 19). Last.fm's listening-based matches, read-only, with the key kept in the
   LASTFM_KEY secret. Answers are saved in the same D1 catalog table for 30 days (an empty answer for 1 day), so a
   repeat lookup by anyone costs no Last.fm call and no daily-cap count. Only a fresh lookup counts toward the cap. */
const SIM_TTL = 30 * 86400, SIM_EMPTY_TTL = 86400, SIM_DZ_TTL = 3 * 86400, SIM_CAP = 150;
/* Deezer's related artists for a name: its best name match (exact name first), then that artist's related list, in
   Deezer's own order. Deezer gives no match score, so m only steps down with the order (the app shows no percent for these). */
async function deezerRelated(name) {
  const H = { 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)' };
  try {
    const s = await (await fetch('https://api.deezer.com/search/artist?limit=5&q=' + encodeURIComponent(name), { headers: H })).json();
    const list = (s && s.data) || [], low = name.toLowerCase();
    const hit = list.find(x => String(x.name || '').toLowerCase() === low) || list[0];
    if (!hit || !hit.id) return null;
    const r = await (await fetch('https://api.deezer.com/artist/' + encodeURIComponent(hit.id) + '/related?limit=30', { headers: H })).json();
    const rows = ((r && r.data) || []).map(x => String(x.name || '').slice(0, 120)).filter(Boolean);
    return rows.map((n, i) => ({ n, m: Math.round((0.9 - 0.6 * i / Math.max(1, rows.length - 1)) * 1000) / 1000 }));
  } catch (e) { console.log('similar: deezer "' + name + '" failed: ' + e); return null; }
}
async function similarGet(env, url, who) {
  if (!env.LASTFM_KEY) return reply({ error: 'no lastfm key' }, 409);
  if (!env.CATALOG) return reply({ error: 'similar needs the CATALOG database' }, 409);
  const g = k => (url.searchParams.get(k) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
  const type = url.searchParams.get('type') === 'track' ? 'track' : 'artist';
  const artist = g('artist'), track = g('track');
  if (!artist || (type === 'track' && !track)) return reply({ error: 'nothing to look up' }, 400);
  const ckey = 'lfm:' + type + ':' + artist.toLowerCase() + (type === 'track' ? '|' + track.toLowerCase() : '');
  const hit = await env.CATALOG.prepare('SELECT v FROM catalog WHERE k = ?1 AND exp > ?2').bind(ckey, Date.now()).first('v').catch(() => null);
  if (hit) return new Response(hit, { status: 200, headers: Object.assign({ 'x-pb-cache': 'hit' }, JSON_H) });
  await acctInit(env);
  if (!(await rlHit(env, 'sim:' + who, SIM_CAP, 86400))) return reply({ error: 'daily limit' }, 429);
  /* 2026.12.09: Last.fm's artist.getsimilar fails outright for some artists (every lookup for Maggie Lindemann came back as
     an error while her Last.fm page lists similar artists). So: ask once more without autocorrect, and if Last.fm still
     can't answer an artist, use Deezer's related artists (public, no key). Failures are logged so the next one is readable. */
  const lfm = async auto => {
    const q = new URLSearchParams({ method: type + '.getsimilar', artist, api_key: String(env.LASTFM_KEY).trim(), format: 'json', autocorrect: auto, limit: type === 'track' ? '40' : '30' });
    if (type === 'track') q.set('track', track);
    let r;
    try { r = await fetch('https://ws.audioscrobbler.com/2.0/?' + q, { headers: { 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)' } }); } catch (e) { return { fail: 'unreachable' }; }
    const j = await r.json().catch(() => null);
    if (!j) return { fail: 'http ' + r.status + ', unreadable' };
    if (j.error) return j.error === 6 ? { rows: [] } : { fail: 'error ' + j.error + ' ' + String(j.message || '').slice(0, 80), code: j.error };
    if (type === 'artist') return { rows: ((j.similarartists || {}).artist || []).map(x => ({ n: String(x.name || '').slice(0, 120), m: Math.round(Number(x.match) * 1000) / 1000 || 0 })).filter(x => x.n) };
    return { rows: ((j.similartracks || {}).track || []).map(x => ({ t: String(x.name || '').slice(0, 120), a: String((x.artist || {}).name || '').slice(0, 120), m: Math.round(Number(x.match) * 1000) / 1000 || 0 })).filter(x => x.t && x.a) };
  };
  let got = await lfm('1');
  if (got.fail && got.code !== 29) { console.log('similar: lastfm ' + type + ' "' + artist + '" ' + got.fail + '; asking again without autocorrect'); got = await lfm('0'); }
  let rows = got.rows || [], src = 'lastfm';
  if (got.fail) {
    console.log('similar: lastfm ' + type + ' "' + artist + '" failed: ' + got.fail);
    const dz = type === 'artist' ? await deezerRelated(artist) : null;
    if (dz && dz.length) { rows = dz; src = 'deezer'; }
    else if (got.code === 29) return reply({ error: 'lastfm rate limit' }, 429);
    else return reply({ error: 'lastfm ' + got.fail }, 502);
  }
  const body = JSON.stringify(src === 'lastfm' ? { rows } : { rows, src });
  /* a failed save only means the next lookup asks Last.fm again; a Deezer stand-in is kept 3 days so Last.fm gets another try */
  try { await env.CATALOG.prepare('INSERT OR REPLACE INTO catalog (k, v, exp) VALUES (?1, ?2, ?3)').bind(ckey, body, Date.now() + (src === 'deezer' ? SIM_DZ_TTL : rows.length ? SIM_TTL : SIM_EMPTY_TTL) * 1000).run(); } catch (e) { /* skip saving */ }
  return new Response(body, { status: 200, headers: JSON_H });
}

/* Album reception (version 33). For Next record's "best-received album you haven't heard". Version 32 asked Last.fm, but
   Last.fm now answers artist.gettoptracks / gettopalbums (and getsimilar) with error 33 "Pro Required" unless the key's owner
   pays for Pro, so every lookup failed. Deezer's public API needs no key: the artist's albums (with Deezer fans per album), then
   each album's songs with Deezer's popularity rank, and each album gets the median rank of its songs, so one huge single can't
   carry a weak album. Answer: {a:[[album title, median song rank, album fans]], src:'deezer'}. Saved in the D1 catalog for 30
   days (an empty answer for 1 day), same per-person daily cap as similar music, so a saved answer costs nothing. */
async function receptionGet(env, url, who) {
  if (!env.CATALOG) return reply({ error: 'reception needs the CATALOG database' }, 409);
  const artist = (url.searchParams.get('artist') || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
  if (!artist) return reply({ error: 'nothing to look up' }, 400);
  const ckey = 'dz:rcv:' + artist.toLowerCase();
  const hit = await env.CATALOG.prepare('SELECT v FROM catalog WHERE k = ?1 AND exp > ?2').bind(ckey, Date.now()).first('v').catch(() => null);
  if (hit) return new Response(hit, { status: 200, headers: Object.assign({ 'x-pb-cache': 'hit' }, JSON_H) });
  await acctInit(env);
  if (!(await rlHit(env, 'sim:' + who, SIM_CAP, 86400))) return reply({ error: 'daily limit' }, 429);
  const H = { 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)' };
  const dz = async p => { const r = await fetch('https://api.deezer.com/' + p, { headers: H }); const j = await r.json().catch(() => null); if (!j || j.error) throw new Error('deezer ' + p.split('?')[0] + ': ' + (j && j.error ? JSON.stringify(j.error).slice(0, 120) : 'http ' + r.status)); return j; };
  let out;
  try {
    const s = await dz('search/artist?limit=5&q=' + encodeURIComponent(artist)), list = s.data || [], low = artist.toLowerCase();
    const hitA = list.find(x => String(x.name || '').toLowerCase() === low) || null;   /* exact name only: a near miss would rank someone else's albums */
    if (!hitA) out = { a: [], src: 'deezer' };
    else {
      /* one entry per album: anniversary, deluxe and remaster editions share a title once brackets are dropped; the edition with
         the most fans stands for it (newest come first, so without this a prolific artist's early albums fell past the cap) */
      const by = new Map();
      for (const x of (await dz('artist/' + hitA.id + '/albums?limit=100')).data || []) {
        if (x.record_type !== 'album') continue;
        const k = String(x.title || '').toLowerCase().replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        const o = by.get(k); if (k && (!o || (Number(x.fans) || 0) > (Number(o.fans) || 0))) by.set(k, x);
      }
      const al = [...by.values()].slice(0, 40);   /* 2 + 40 calls stays under the Worker's 50 per request */
      const rows = [];
      for (let i = 0; i < al.length; i += 10) {   /* Deezer allows about 50 calls per 5 s; 10 at a time stays well under */
        const got = await Promise.all(al.slice(i, i + 10).map(x => dz('album/' + x.id + '/tracks?limit=100').then(t => (t.data || []).map(y => Number(y.rank) || 0)).catch(() => null)));
        got.forEach((r, k) => { if (!r || !r.length) return; r.sort((p, q) => p - q); const n = r.length, med = n % 2 ? r[n >> 1] : (r[n / 2 - 1] + r[n / 2]) / 2; const x = al[i + k]; rows.push([String(x.title || '').slice(0, 100), Math.round(med), Number(x.fans) || 0]); });
      }
      out = { a: rows, src: 'deezer' };
    }
  } catch (e) { console.log('reception: "' + artist + '" failed: ' + e.message); return reply({ error: 'deezer unreachable' }, 502); }
  const body = JSON.stringify(out);
  try { await env.CATALOG.prepare('INSERT OR REPLACE INTO catalog (k, v, exp) VALUES (?1, ?2, ?3)').bind(ckey, body, Date.now() + (out.a.length ? SIM_TTL : SIM_EMPTY_TTL) * 1000).run(); } catch (e) { /* skip saving */ }
  return new Response(body, { status: 200, headers: JSON_H });
}

/* Critic scores (version 34). For Next record: the "Professional ratings" box on each album's English Wikipedia page
   (Metacritic and the reviews it lists: stars, x/10, letter grades), averaged on a 0-10 scale. Wikipedia's API is free and
   keyless. GET /critics?artist=A&t=Title&t=Title... (up to 30 titles) -> {s:{title:[score, reviews]}, more:true when some
   titles were left for next time}. Each title is saved 120 days (a miss 21 days); at most 16 fresh look-ups per request so the
   Worker stays under its call limit, and the same per-person daily cap as similar music. */
const CRIT_TTL = 120 * 86400, CRIT_MISS_TTL = 21 * 86400, CRIT_FRESH = 16;
const critN = x => String(x || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const GRADE = { 'a+': 10, 'a': 9.3, 'a-': 8.7, 'b+': 8, 'b': 7.3, 'b-': 6.7, 'c+': 6, 'c': 5.3, 'c-': 4.7, 'd+': 4, 'd': 3.3, 'd-': 2.7, 'e': 1.5, 'f': 1 };
function critScore(wikitext) {
  const i = wikitext.search(/\{\{\s*(music|album) ratings/i);
  if (i < 0) return null;
  let d = 0, j = i;   /* the template, braces matched */
  for (; j < wikitext.length; j++) { if (wikitext.startsWith('{{', j)) { d++; j++; } else if (wikitext.startsWith('}}', j)) { d--; j++; if (!d) break; } }
  const box = wikitext.slice(i, j + 1).replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const vals = [];
  const one = v => {
    v = v.trim();
    let m = v.match(/\{\{\s*rating\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)/i); if (m && +m[2] > 0) return Math.min(10, +m[1] / +m[2] * 10);
    m = v.match(/^([\d.]+)\s*\/\s*(10|5|100|4|6)\b/); if (m) return Math.min(10, +m[1] / +m[2] * 10);
    m = v.match(/^\[*\s*([A-Fa-f][+\-−–]?)\s*\]*(?:\s|$|<)/); if (m) { const g = m[1].toLowerCase().replace(/[−–]/, '-'); if (GRADE[g] != null) return GRADE[g]; }
    return null;
  };
  let mc = null;
  for (const line of box.split('\n')) {
    let m = line.match(/^\s*\|\s*MC\s*=\s*([\d.]+)\s*\/\s*100/i); if (m) { mc = +m[1] / 10; continue; }
    m = line.match(/^\s*\|\s*rev\d+\s*score\s*=\s*(.+)$/i); if (m) { const v = one(m[1]); if (v != null && v >= 0) vals.push(v); }
  }
  /* Metacritic already averages many reviews, so it counts twice next to the single reviews listed */
  const all = mc != null ? [...vals, mc, mc] : vals;
  if (!all.length) return null;
  return [Math.round(all.reduce((a, b) => a + b, 0) / all.length * 100) / 100, vals.length + (mc != null ? 1 : 0)];
}
async function critOne(artist, title) {
  const H = { 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)' };
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', generator: 'search', gsrsearch: title + ' ' + artist + ' album', gsrlimit: '4', gsrnamespace: '0', prop: 'revisions', rvprop: 'content', rvslots: 'main' });
  const r = await fetch('https://en.wikipedia.org/w/api.php?' + q, { headers: H });
  if (!r.ok) throw new Error('wikipedia http ' + r.status);
  const j = await r.json();
  const pages = ((j.query || {}).pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
  const ta = critN(title), aa = critN(artist);
  for (const p of pages) {
    const pt = critN(String(p.title || '').replace(/\s*\([^)]*\)\s*$/, ''));
    if (pt !== ta) continue;   /* the page must be this album's own page */
    const w = (((p.revisions || [])[0] || {}).slots || {}).main;
    const text = (w && (w.content || w['*'])) || '';
    const ib = text.match(/\|\s*artist\s*=\s*([^\n]+)/i);
    if (!/\{\{\s*infobox album/i.test(text) || !ib || !critN(ib[1].replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')).includes(aa)) continue;
    return critScore(text) || [0, 0];   /* found the page; [0,0] = no ratings box */
  }
  return null;
}
async function criticsGet(env, url, who) {
  if (!env.CATALOG) return reply({ error: 'critics needs the CATALOG database' }, 409);
  const clean = x => String(x || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 150);
  const artist = clean(url.searchParams.get('artist'));
  const titles = [...new Set(url.searchParams.getAll('t').map(clean).filter(Boolean))].slice(0, 30);
  if (!artist || !titles.length) return reply({ error: 'nothing to look up' }, 400);
  const key = t => 'wp:crit:' + critN(artist) + '|' + critN(t);
  const keys = titles.map(key), have = new Map();
  try {
    const rs = await env.CATALOG.prepare('SELECT k, v FROM catalog WHERE k IN (' + keys.map((_, i) => '?' + (i + 1)).join(',') + ') AND exp > ?' + (keys.length + 1)).bind(...keys, Date.now()).all();
    for (const row of rs.results || []) have.set(row.k, row.v);
  } catch (e) { /* treat as not saved */ }
  const out = {}, todo = [];
  titles.forEach((t, i) => { const v = have.get(keys[i]); if (v != null) { const x = JSON.parse(v); if (x && x[1]) out[t] = x; } else todo.push(t); });
  let more = false;
  if (todo.length) {
    await acctInit(env);
    if (!(await rlHit(env, 'sim:' + who, SIM_CAP, 86400))) return reply(Object.keys(out).length ? { s: out, more: true } : { error: 'daily limit' }, Object.keys(out).length ? 200 : 429);
    const now = todo.slice(0, CRIT_FRESH); more = todo.length > now.length;
    const got = [];
    for (let i = 0; i < now.length; i += 4) {   /* Wikipedia asks for gentle use: 4 at a time */
      got.push(...await Promise.all(now.slice(i, i + 4).map(t => critOne(artist, t).then(v => [t, v]).catch(e => { console.log('critics: "' + artist + ' / ' + t + '" failed: ' + e.message); return [t, undefined]; }))));
    }
    const save = [];
    for (const [t, v] of got) {
      if (v === undefined) { more = true; continue; }   /* failed: ask again next time, save nothing */
      if (v && v[1]) out[t] = v;
      save.push(env.CATALOG.prepare('INSERT OR REPLACE INTO catalog (k, v, exp) VALUES (?1, ?2, ?3)').bind(key(t), JSON.stringify(v || [0, 0]), Date.now() + (v && v[1] ? CRIT_TTL : CRIT_MISS_TTL) * 1000));
    }
    if (save.length) { try { await env.CATALOG.batch(save); } catch (e) { /* skip saving */ } }
  }
  return reply(more ? { s: out, more: true } : { s: out });
}

/* Discogs vinyl pressing search (version 6). Read-only: it only ever calls the database
   search, with the token kept in the DISCOGS_TOKEN secret, and hands the answer back. */
async function discogsSearch(env, url) {
  if (!env.DISCOGS_TOKEN) return reply({ error: 'no discogs token' }, 409);
  const g = k => (url.searchParams.get(k) || '').trim().slice(0, 120);
  const artist = g('artist'), title = g('title'), barcode = g('barcode').replace(/[^0-9A-Za-z]/g, ''), catno = g('catno');
  if (!artist && !title && !barcode && !catno) return reply({ error: 'nothing to search for' }, 400);
  const q = new URLSearchParams({ type: 'release', format: 'Vinyl', per_page: '30' });
  if (barcode) q.set('barcode', barcode);
  if (catno) q.set('catno', catno);
  if (artist) q.set('artist', artist);
  if (title) q.set('release_title', title);
  const go = () => fetch('https://api.discogs.com/database/search?' + q, {
    headers: { authorization: 'Discogs token=' + String(env.DISCOGS_TOKEN).trim(), 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)', accept: 'application/json' }
  });
  let r = await go();
  /* Discogs throttles by source address, and a Worker shares addresses with many others: wait a moment and try once more */
  if (r.status === 429) {
    const wait = Math.min(Math.max(parseFloat(r.headers.get('retry-after')) || 2, 1), 4);
    await new Promise(res => setTimeout(res, wait * 1000));
    r = await go();
  }
  const h = Object.assign({}, JSON_H);
  const ra = r.headers.get('retry-after'); if (ra) h['retry-after'] = ra;
  if (r.status === 401) return reply({ error: 'discogs rejected the token' }, 409);
  if (r.status === 429) {
    const rl = {};
    for (const k of ['x-discogs-ratelimit', 'x-discogs-ratelimit-used', 'x-discogs-ratelimit-remaining']) { const v = r.headers.get(k); if (v) rl[k.replace('x-discogs-', '')] = v; }
    return new Response(JSON.stringify({ error: 'discogs rate limit', ratelimit: rl, retryAfter: ra || '', via: r.headers.get('server') || '', body: (await r.text()).slice(0, 200) }), { status: 429, headers: h });
  }
  return new Response(await r.text(), { status: r.status, headers: h });
}

/* Your own record photos (version 8), kept in the same KV namespace as the log. Image tags
   can't send the sync key, so each stored photo gets a signed link (HMAC of its key with
   SECRET); the link only opens that one photo. */
const PHOTO_RE = /^[A-Za-z0-9_.:-]{1,80}\/(front|back|inner|labA|labB)$/;
const PHOTO_MAX = 4 * 1024 * 1024;
async function photoSig(env, k) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode('photo:' + String(env.SECRET).trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(k)));
  return [...sig.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function photoGet(env, url) {
  const k = url.searchParams.get('k') || '', s = url.searchParams.get('s') || '';
  if (!PHOTO_RE.test(k) || !keyMatches(s, await photoSig(env, k))) return new Response('not found', { status: 404, headers: CORS });
  const { value, metadata } = await env.STATE.getWithMetadata('photo:' + k, 'arrayBuffer');
  if (!value) return new Response('not found', { status: 404, headers: CORS });
  return new Response(value, { headers: Object.assign({ 'content-type': (metadata && metadata.ct) || 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable' }, CORS) });
}
async function photoPut(request, env, url) {
  const k = url.searchParams.get('k') || '';
  if (!PHOTO_RE.test(k)) return reply({ error: 'bad photo key' }, 400);
  const ct = (request.headers.get('content-type') || '').split(';')[0];
  if (!/^image\/(jpeg|webp|png)$/.test(ct)) return reply({ error: 'not an image' }, 415);
  const buf = await request.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > PHOTO_MAX) return reply({ error: 'photo too large' }, 413);
  await env.STATE.put('photo:' + k, buf, { metadata: { ct, at: Date.now() } });
  const v = Date.now().toString(36);
  return reply({ url: url.origin + '/photo?' + new URLSearchParams({ k, s: await photoSig(env, k), v }), bytes: buf.byteLength });
}

/* One Discogs pressing's photos (version 7). Discogs only hands out image links to signed-in
   requests, so this uses the DISCOGS_TOKEN secret and returns just the image list. */
async function discogsRelease(env, url) {
  if (!env.DISCOGS_TOKEN) return reply({ error: 'no discogs token' }, 409);
  const id = (url.searchParams.get('id') || '').replace(/[^0-9]/g, '').slice(0, 12);
  if (!id) return reply({ error: 'no release id' }, 400);
  const r = await fetch('https://api.discogs.com/releases/' + id, {
    headers: { authorization: 'Discogs token=' + String(env.DISCOGS_TOKEN).trim(), 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)', accept: 'application/json' }
  });
  if (r.status === 401) return reply({ error: 'discogs rejected the token' }, 409);
  if (!r.ok) return reply({ error: 'discogs ' + r.status }, r.status === 429 ? 429 : 502);
  const j = await r.json();
  const images = (j.images || []).slice(0, 24).map(i => ({ type: i.type, uri: i.uri, uri150: i.uri150, width: i.width, height: i.height }));
  return reply({ id: +id, images, uri: j.uri || '' });
}

/* one check of Spotify's recently played. mayRefresh: allowed to swap the refresh
   token (only the hourly check, or the app when the hourly check is not running) */
async function spCheck(env, mayRefresh, fromCron) {
  const auth = await getJSON(env, SP_AUTH);
  if (!auth) return null;
  const meta = (await getJSON(env, SP_META)) || {};
  if (fromCron) meta.cronAt = Date.now();
  const done = async () => { await env.STATE.put(SP_META, JSON.stringify(meta)); return meta; };
  if (meta.err === 'reconnect') return done();

  let at = auth.at;
  /* the hourly check always renews, so the token never lapses between checks */
  if (!at || Date.now() > (auth.exp || 0) - 60000 || fromCron) {
    if (!mayRefresh) return done();
    const t = await spRefresh(env, auth);
    if (t.err) { meta.err = t.err; return done(); }
    at = t.at;
  }

  const r = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=50', { headers: { authorization: 'Bearer ' + at } });
  if (r.status === 401) {   /* token went stale early: the next refresh-allowed check renews it */
    if (mayRefresh) await env.STATE.put(SP_AUTH, JSON.stringify(Object.assign({}, auth, { at: '', exp: 0 })));
    return done();
  }
  if (r.status !== 200 && r.status !== 204) { meta.err = 'spotify ' + r.status; return done(); }
  const items = r.status === 204 ? [] : ((await r.json().catch(() => ({}))).items || []);
  const fresh = items.map(x => { const t = x.track || {}; return { p: Date.parse(x.played_at) || 0, t: t.name || '', a: (t.artists || []).map(a => a.name).filter(Boolean), al: (t.album && t.album.name) || '', d: t.duration_ms || 0 }; }).filter(x => x.p && x.t);
  if (fresh.length) {
    const plays = (await getJSON(env, SP_PLAYS)) || [];
    const have = new Set(plays.map(x => x.p));
    let added = 0;
    for (const x of fresh) if (!have.has(x.p)) { plays.push(x); have.add(x.p); added++; }
    if (added) { plays.sort((a, b) => a.p - b.p); await env.STATE.put(SP_PLAYS, JSON.stringify(plays.slice(-SP_MAX))); }
  }
  meta.err = ''; meta.polled = Date.now();
  return done();
}

async function spEarlyRenew(env) {
  const auth = await getJSON(env, SP_AUTH);
  if (!auth || !auth.rt || Date.now() < (auth.exp || 0) - 20 * 60000) return;
  const meta = (await getJSON(env, SP_META)) || {};
  if (meta.err === 'reconnect') return;
  const t = await spRefresh(env, auth);
  if (t.err === 'reconnect') { meta.err = 'reconnect'; await env.STATE.put(SP_META, JSON.stringify(meta)); }
}
/* a fresh access token from the stored sign-in, or a reply to send back instead */
async function spAccess(env) {
  const auth = await getJSON(env, SP_AUTH);
  if (!auth) return { res: reply({ error: 'not connected' }, 409) };
  if (auth.at && Date.now() < (auth.exp || 0) - 60000) return { at: auth.at };
  const t = await spRefresh(env, auth);
  if (t.err) {
    if (t.err === 'reconnect') { const meta = (await getJSON(env, SP_META)) || {}; meta.err = 'reconnect'; await env.STATE.put(SP_META, JSON.stringify(meta)); }
    return { res: reply({ error: t.err }, 409) };
  }
  return { at: t.at };
}
/* WHAT'S PLAYING (version 40): owner only. GET answers a slim {on, playing, ...} picture of what Spotify is playing right
   now, for the turntable screen; nothing is stored. POST {play:true|false} resumes or pauses it (the turntable's needle). */
async function spNow(request, env) {
  const tk = await spAccess(env); if (tk.res) return tk.res;
  const H = { authorization: 'Bearer ' + tk.at };
  if (request.method === 'POST') {
    let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
    const r = await fetch('https://api.spotify.com/v1/me/player/' + (b && b.play ? 'play' : 'pause'), { method: 'PUT', headers: H });
    if (r.status === 401 || r.status === 403) return reply({ error: r.status === 403 ? 'premium' : 'scope' }, 200);
    if (r.status === 404) return reply({ error: 'nodevice' }, 200);
    return reply(r.ok || r.status === 204 ? { ok: true } : { error: 'spotify ' + r.status }, 200);
  }
  const r = await fetch('https://api.spotify.com/v1/me/player', { headers: H });
  const h = Object.assign({}, JSON_H); const ra = r.headers.get('retry-after'); if (ra) h['retry-after'] = ra;
  if (r.status === 204) return reply({ on: false });
  if (r.status === 429) return new Response(JSON.stringify({ error: 'limited' }), { status: 429, headers: h });
  if (r.status === 401 || r.status === 403) return reply({ error: 'scope' }, 200);
  if (!r.ok) return reply({ error: 'spotify ' + r.status }, 200);
  const j = await r.json().catch(() => null), it = j && j.item;
  if (!j || !it || j.currently_playing_type !== 'track') return reply({ on: !!j, playing: !!(j && j.is_playing), kind: j ? j.currently_playing_type || '' : '' });
  return reply({ on: true, playing: !!j.is_playing, at: Date.now(), pos: j.progress_ms || 0, dur: it.duration_ms || 0,
    track: it.name || '', artists: (it.artists || []).map(a => a.name).slice(0, 4), album: it.album ? it.album.name || '' : '',
    albumId: it.album ? it.album.id || '' : '', trackId: it.id || '', no: it.track_number || 0,
    device: j.device ? j.device.name || '' : '', devType: j.device ? j.device.type || '' : '' });
}
/* PLAY AN ALBUM (version 22): owner only, one album id, from its first song, or (version 23) from a chosen song */
async function spPlay(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
  const id = b && typeof b.album === 'string' && /^[A-Za-z0-9]{22}$/.test(b.album) ? b.album : '';
  if (!id) return reply({ error: 'not an album id' }, 400);
  const tk = await spAccess(env); if (tk.res) return tk.res;
  const H = { authorization: 'Bearer ' + tk.at, 'content-type': 'application/json' };
  /* version 23: an optional {track} (a song on that album) or {pos} (its place on the album) starts there instead of the first song */
  const tr = b && typeof b.track === 'string' && /^[A-Za-z0-9]{22}$/.test(b.track) ? b.track : '';
  const pos = b && Number.isInteger(b.pos) && b.pos > 0 && b.pos < 500 ? b.pos : 0;
  const body = JSON.stringify({ context_uri: 'spotify:album:' + id, offset: tr ? { uri: 'spotify:track:' + tr } : { position: pos }, position_ms: 0 });
  const go = dev => fetch('https://api.spotify.com/v1/me/player/play' + (dev ? '?device_id=' + encodeURIComponent(dev) : ''), { method: 'PUT', headers: H, body });
  let r = await go('');
  if (r.status === 401 || r.status === 403) { const t = await r.text().catch(() => ''); return reply({ error: /scope|permission/i.test(t) || r.status === 401 ? 'scope' : 'premium' }, 200); }
  if (r.status === 404) {   /* nothing playing right now: use the one device Spotify has open, if any */
    const d = await fetch('https://api.spotify.com/v1/me/player/devices', { headers: H });
    if (d.status === 401 || d.status === 403) return reply({ error: 'scope' }, 200);
    const list = ((await d.json().catch(() => ({}))).devices || []).filter(x => x && x.id && !x.is_restricted);
    if (!list.length) return reply({ error: 'nodevice' }, 200);
    const pick = list.find(x => x.is_active) || list.find(x => x.type === 'Computer') || list[0];
    r = await go(pick.id);
  }
  if (r.status === 204 || r.status === 200 || r.status === 202) return reply({ ok: true });
  if (r.status === 404) return reply({ error: 'nodevice' }, 200);
  return reply({ error: 'spotify ' + r.status }, 200);
}
/* SAVING RATED SONGS (version 41): owner only. The app sends songs just rated: `like` go to Liked Songs, `add` to the chosen
   playlist. A song already in the playlist (same id, or same title and first artist, so a single and its album version count as
   one) isn't added twice. `unlike` and `rem` are songs whose score was slid under the line: only those come off. The playlist's songs are only held in this Worker's memory, tied to
   the playlist's snapshot, so a run of ratings doesn't read the whole playlist each time; they are never written anywhere. */
const SP_SAVE_SC = ['user-library-modify', 'playlist-read-private', 'playlist-modify-private', 'playlist-modify-public'];
const spMaySave = auth => { const have = new Set(String((auth && auth.sc) || '').split(' ')); return SP_SAVE_SC.every(x => have.has(x)); };
const SP_ID = /^[A-Za-z0-9]{22}$/;
/* Where a new song goes: beside its album's other songs in track order, wherever that album already sits; an album that isn't in
   the playlist yet starts at the very top (newest first). Songs already there are never moved. */
let spListMem = null;   /* {id, snap, rows:[{id, key, alb, ord, at}]} in playlist order; id is '' for a local file, at = when it was added */
async function spErr(r) {
  const t = await r.text().catch(() => '');
  if (r.status === 429) return { error: 'limited', quota: /QUOTA_EXCEEDED/i.test(t), wait: parseInt(r.headers.get('retry-after'), 10) || 0 };
  if (r.status === 401) return { error: 'token' };
  if (r.status === 403 && /scope/i.test(t)) return { error: 'scope' };
  return { error: 'spotify', status: r.status };
}
const spSongKey = (t, a) => (t && a ? String(t).toLowerCase().trim() + '|' + String(a).toLowerCase().trim() : '');
const spAlbKey = (n, a) => (n && a ? String(n).toLowerCase().replace(/\s*[\(\[][^)\]]*(deluxe|remaster|edition|version|anniversary|expanded|bonus)[^)\]]*[\)\]]/g, '').trim() + '|' + String(a).toLowerCase().trim() : '');
const spOrd = (disc, no) => (Number(disc) || 1) * 1000 + (Number(no) || 0);
function spPlace(rows, x) {
  if (!x.alb) return 0;
  let a = rows.findIndex(y => y && y.alb === x.alb); if (a < 0) return 0;
  let b = a; while (b + 1 < rows.length && rows[b + 1] && rows[b + 1].alb === x.alb) b++;   /* the album's first run of songs */
  const run = rows.slice(a, b + 1), down = run.length > 1 && run.every((y, i) => !i || y.ord < run[i - 1].ord);   /* added newest first by hand: last track on top; keep that direction */
  const i = run.findIndex(y => (down ? y.ord < x.ord : y.ord > x.ord));
  return i < 0 ? b + 1 : a + i;
}
async function spSaveAuth(env) {
  const auth = await getJSON(env, SP_AUTH);
  if (!auth) return { res: reply({ error: 'none' }) };
  if (!spMaySave(auth)) return { res: reply({ error: 'scope' }) };
  const tk = await spAccess(env);
  if (tk.res) { const e = (await tk.res.json().catch(() => ({}))).error; return { res: reply({ error: e === 'reconnect' ? 'reconnect' : 'token' }) }; }
  return { H: { authorization: 'Bearer ' + tk.at } };
}
/* GET /spotify/lists: the playlists you own, for the picker */
async function spLists(env) {
  const k = await spSaveAuth(env); if (k.res) return k.res;
  const me = await fetch('https://api.spotify.com/v1/me', { headers: k.H });
  if (!me.ok) return reply(await spErr(me));
  const mine = (await me.json()).id, lists = [];
  for (let off = 0; off < 500; off += 50) {
    const r = await fetch('https://api.spotify.com/v1/me/playlists?limit=50&offset=' + off, { headers: k.H });
    if (!r.ok) return reply(await spErr(r));
    const j = await r.json();
    for (const x of j.items || []) if (x && x.owner && x.owner.id === mine && SP_ID.test(x.id)) lists.push({ id: x.id, name: String(x.name || '').slice(0, 120) });
    if (!j.next) break;
  }
  return reply({ lists });
}
async function spListSongs(H, id, seen) {
  const m = await fetch('https://api.spotify.com/v1/playlists/' + id + '?fields=snapshot_id', { headers: H });
  if (!m.ok) return spErr(m);
  const snap = (await m.json()).snapshot_id || '';
  if (snap && snap === seen) return { same: true };
  if (snap && spListMem && spListMem.id === id && spListMem.snap === snap) return { mem: spListMem };
  const mem = { id, snap, rows: [], pages: 0 };
  for (let off = 0, n = 0; ; off += 100, n++) {
    mem.pages = n + 1;
    if (n >= 30) return { error: 'toolong' };   /* over 3,000 songs: stop rather than risk doubles */
    const r = await fetch('https://api.spotify.com/v1/playlists/' + id + '/items?limit=100&offset=' + off + '&fields=' + encodeURIComponent('next,items(added_at,item(id,name,track_number,disc_number,artists(name),album(name,artists(name))))'), { headers: H });
    if (!r.ok) return spErr(r);
    const j = await r.json();
    for (const x of j.items || []) { const t = x && x.item, at = Date.parse(x && x.added_at) || 0; mem.rows.push(t && t.id ? { id: t.id, key: spSongKey(t.name, t.artists && t.artists[0] && t.artists[0].name), alb: t.album ? spAlbKey(t.album.name, t.album.artists && t.album.artists[0] && t.album.artists[0].name) : '', ord: spOrd(t.disc_number, t.track_number), at } : { id: '', key: '', alb: '', ord: 0, at }); }
    if (!j.next) break;
  }
  return { mem: (spListMem = mem) };
}
/* POST /spotify/copy {list, name, to?, off?, had?}: the private playlist Playback works in, made from yours. Yours is only ever read:
   it keeps its songs, its order and the dates you added them. In the copy each album's songs sit together in track order, and the
   album you added to last is on top. A long playlist takes several calls: next says how many songs are in, with to = the copy. The
   last call counts the copy's songs, and ok is only true when they match. Files from your own computer can't be added by an app, so
   they are counted as skipped. */
async function spCopy(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
  const off0 = Number(b && b.off) || 0;
  if (!b || !SP_ID.test(b.list || '') || (b.to && (!SP_ID.test(b.to) || b.to === b.list)) || off0 < 0 || off0 % 100) return reply({ error: 'bad playlist' }, 400);
  const k = await spSaveAuth(env); if (k.res) return k.res;
  const H = Object.assign({ 'content-type': 'application/json' }, k.H), api = 'https://api.spotify.com/v1/', rows = [];
  let skipped = 0, pages = 0;
  for (let more = true, n = 0; more; n += 100) {
    if (++pages > 30) return reply({ error: 'toolong' });
    const r = await fetch(api + 'playlists/' + b.list + '/items?limit=100&offset=' + n + '&fields=' + encodeURIComponent('next,items(added_at,item(uri,track_number,disc_number,album(name,artists(name))))'), { headers: k.H });
    if (!r.ok) return reply(Object.assign(await spErr(r), { to: b.to || '' }));
    const j = await r.json();
    for (const x of j.items || []) {
      const t = x && x.item, al = t && t.album;
      if (!t || !/^spotify:(track|episode):[A-Za-z0-9]{22}$/.test(t.uri || '')) { skipped++; continue; }
      rows.push({ uri: t.uri, i: rows.length, at: Date.parse(x.added_at) || 0, ord: spOrd(t.disc_number, t.track_number), alb: (al && spAlbKey(al.name, al.artists && al.artists[0] && al.artists[0].name)) || t.uri });
    }
    more = !!j.next;
  }
  const last = new Map();   /* each album: when you last added to it, and where it first shows up (for songs added at the same moment) */
  for (const x of rows) { const g = last.get(x.alb); if (!g) last.set(x.alb, { at: x.at, i: x.i }); else if (x.at > g.at) g.at = x.at; }
  rows.sort((x, y) => { const p = last.get(x.alb), q = last.get(y.alb); return x.alb === y.alb ? x.ord - y.ord || x.i - y.i : q.at - p.at || p.i - q.i; });
  let to = b.to || '', off = off0, copied = 0;
  if (!to) {   /* made only once the original has been read */
    const c = await fetch(api + 'me/playlists', { method: 'POST', headers: H, body: JSON.stringify({ name: String(b.name || 'Playback playlist').slice(0, 100), public: false, description: 'Kept by Playback from your ratings. Your original playlist is not changed.' }) });
    if (!c.ok) return reply(await spErr(c));
    to = (await c.json()).id;
    if (!SP_ID.test(to || '') || to === b.list) return reply({ error: 'spotify', status: 0 });
  }
  for (let calls = pages; off < rows.length && calls < 43; calls++) {
    const uris = rows.slice(off, off + 100).map(x => x.uri);
    const w = await fetch(api + 'playlists/' + to + '/items', { method: 'POST', headers: H, body: JSON.stringify({ uris }) });
    if (!w.ok) return reply(Object.assign(await spErr(w), { to }));
    copied += uris.length; off += uris.length;
  }
  if (off < rows.length) return reply({ to, next: off, copied, skipped: 0 });
  const v = await fetch(api + 'playlists/' + to + '/items?limit=1&offset=' + Math.max(0, rows.length - 1) + '&fields=' + encodeURIComponent('total,items(added_at)'), { headers: k.H });
  if (!v.ok) return reply(Object.assign(await spErr(v), { to }));
  const vj = await v.json(), total = vj.total, at = Math.max(Date.now(), Date.parse(vj.items && vj.items[0] && vj.items[0].added_at) || 0);   /* anything added later is yours or a rating's */
  return reply({ to, at, copied, skipped, total, ok: total === rows.length && (Number(b.had) || 0) + copied === rows.length });
}
/* moves songs inside a playlist (never removes and adds) until it reads like `want`; st counts across calls. null when done, else the answer to give */
async function spMove(H, mem, want, st) {
  const cur = mem.rows.slice();
  for (let i = 0; i < want.length; i++) {
    if (cur[i] === want[i]) continue;
    const j = cur.indexOf(want[i], i); let len = 1; while (j + len < cur.length && cur[j + len] === want[i + len]) len++;
    if (st.calls >= Math.max(1, 40 - mem.pages)) return { moved: st.moved, more: true };
    const r = await fetch('https://api.spotify.com/v1/playlists/' + mem.id + '/items', { method: 'PUT', headers: Object.assign({ 'content-type': 'application/json' }, H), body: JSON.stringify({ range_start: j, insert_before: i, range_length: len }) });
    if (!r.ok) { spListMem = null; return Object.assign(await spErr(r), { moved: st.moved }); }
    st.calls++; st.moved += len; cur.splice(i, 0, ...cur.splice(j, len)); mem.rows = cur.slice(); mem.snap = (await r.json().catch(() => ({}))).snapshot_id || '';
  }
  return null;
}
/* POST /spotify/lift {list, al:[album names], a:[artist names], songs:[titles]}: a second listen. The album's songs in the playlist
   go to the very top in the order they have now; everything else keeps its order. */
async function spLift(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
  const L = x => (Array.isArray(x) ? x : []).filter(y => typeof y === 'string' && y).slice(0, 300), al = L(b && b.al), a = L(b && b.a).slice(0, 12), songs = L(b && b.songs);
  if (!b || !SP_ID.test(b.list || '') || !a.length || !(al.length || songs.length)) return reply({ error: 'bad album' }, 400);
  const k = await spSaveAuth(env); if (k.res) return k.res;
  const got = await spListSongs(k.H, b.list); if (!got.mem) return reply(got);
  const A = new Set(al.flatMap(x => a.map(y => spAlbKey(x, y)))), S = new Set(songs.flatMap(x => a.map(y => spSongKey(x, y)))), mem = got.mem;
  const its = x => (x.alb && A.has(x.alb)) || (x.key && S.has(x.key)), up = mem.rows.filter(its), st = { calls: 0, moved: 0 };
  const stop = await spMove(k.H, mem, up.concat(mem.rows.filter(x => !its(x))), st);
  return reply(stop || { moved: st.moved, n: up.length });
}
/* POST /spotify/tidy {list, since, snap}: Spotify puts a song you add yourself at the bottom. The songs at the bottom added after
   `since` move up: an album that isn't in the playlist yet to the very top (the one added to last first), a song whose album is
   already in there beside it. They are moved, never removed and added back. Everything above them stays where it is. Answers
   {same:true} when the playlist is as this device last saw it, else {moved, snap, at}; more:true asks for another go. */
async function spTidy(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
  const list = b && b.list, since = Number(b && b.since) || 0;
  if (!SP_ID.test(list || '') || !(since > 0)) return reply({ error: 'bad playlist' }, 400);
  const k = await spSaveAuth(env); if (k.res) return k.res;
  const got = await spListSongs(k.H, list, String(b.snap || '')); if (got.same) return reply({ same: true }); if (!got.mem) return reply(got);
  const mem = got.mem, at = mem.rows.reduce((m, x) => Math.max(m, x.at), since);
  let n = mem.rows.length; while (n > 0 && mem.rows[n - 1].at > since) n--;
  const body = mem.rows.slice(0, n), tail = mem.rows.slice(n), G = new Map();
  tail.forEach((x, i) => { const g = x.alb || '#' + i, q = G.get(g) || { at: 0, i, L: [] }; q.at = Math.max(q.at, x.at); q.L.push(x); G.set(g, q); });
  const done = new Set(), st = { calls: 0, moved: 0 };
  /* the group added first goes up first, so the newest ends on top and stopping half way leaves a sensible order */
  for (const g of [...G.values()].sort((x, y) => x.at - y.at || x.i - y.i)) {
    g.L.sort((x, y) => x.ord - y.ord);
    const has = g.L[0].alb && body.some(y => y.alb === g.L[0].alb);
    if (has) for (const x of g.L) body.splice(spPlace(body, x), 0, x); else body.unshift(...g.L);
    g.L.forEach(x => done.add(x));
    const stop = await spMove(k.H, mem, body.concat(tail.filter(x => !done.has(x))), st); if (stop) return reply(stop);
  }
  return reply({ moved: st.moved, snap: mem.snap, at });
}
/* POST /spotify/save {like:[track id], list, add:[{id, t, a, al, aa, no, d}]} (title, artist, album, album artist, track, disc; 40 songs at most) -> {liked, unliked, added:[id], had:[id], removed:[id], gone:[id]}, with likeErr / listErr
   ({error, wait?, status?}) for the half that didn't go through, so one failing never hides the other */
async function spSave(request, env) {
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
  const like = [...new Set(Array.isArray(b && b.like) ? b.like : [])], add = Array.isArray(b && b.add) ? b.add : [], list = b && b.list, unlike = [...new Set(Array.isArray(b && b.unlike) ? b.unlike : [])], rem = Array.isArray(b && b.rem) ? b.rem : [];
  if (like.length > 40 || add.length > 40 || unlike.length > 40 || rem.length > 40 || !like.every(x => SP_ID.test(x)) || !unlike.every(x => SP_ID.test(x)) || !rem.every(x => x && SP_ID.test(x.id)) || !add.every(x => x && SP_ID.test(x.id)) || ((add.length || rem.length) && !SP_ID.test(list || ''))) return reply({ error: 'bad songs' }, 400);
  const k = await spSaveAuth(env); if (k.res) return k.res;
  const out = { liked: false, unliked: false, added: [], had: [], removed: [], gone: [] };
  if (like.length) {
    const r = await fetch('https://api.spotify.com/v1/me/library?uris=' + encodeURIComponent(like.map(x => 'spotify:track:' + x).join(',')), { method: 'PUT', headers: k.H });
    if (r.ok) out.liked = true; else out.likeErr = await spErr(r);
  }
  if (unlike.length && !out.likeErr) {
    const r = await fetch('https://api.spotify.com/v1/me/library?uris=' + encodeURIComponent(unlike.map(x => 'spotify:track:' + x).join(',')), { method: 'DELETE', headers: k.H });
    if (r.ok) out.unliked = true; else out.likeErr = await spErr(r);
  }
  if ((add.length || rem.length) && !(out.likeErr && out.likeErr.error === 'limited')) {
    const got = await spListSongs(k.H, list);
    if (!got.mem) out.listErr = got;
    else {
      const mem = got.mem, put = [], ops = [];
      /* songs slid under the line come out first: the very song, or, if only another release of it is in there, that one */
      const off = new Set();
      for (const x of rem) {
        const key = spSongKey(x.t, x.a), own = mem.rows.filter(y => y && y.id === x.id), hit = own.length ? own : mem.rows.filter(y => y && key && y.key === key);
        if (hit.length) hit.forEach(y => off.add(y.id)); else out.gone.push(x.id);
      }
      if (off.size) {
        const r = await fetch('https://api.spotify.com/v1/playlists/' + list + '/items', { method: 'DELETE', headers: Object.assign({ 'content-type': 'application/json' }, k.H), body: JSON.stringify({ items: [...off].slice(0, 100).map(x => ({ uri: 'spotify:track:' + x })) }) });
        if (!r.ok) { spListMem = null; out.listErr = await spErr(r); return reply(out); }
        mem.snap = (await r.json().catch(() => ({}))).snapshot_id || ''; mem.rows = mem.rows.filter(y => !y || !off.has(y.id));
        out.removed = rem.map(x => x.id).filter(x => !out.gone.includes(x));
      }
      const rows = mem.rows.slice();
      for (const x of add) {
        const key = spSongKey(x.t, x.a), same = y => y && (y.id === x.id || (key && y.key === key));
        if (rows.some(same) || put.some(same)) out.had.push(x.id); else put.push({ id: x.id, key, alb: spAlbKey(x.al, x.aa || x.a), ord: spOrd(x.d, x.no), at: Date.now() });
      }
      /* each album's songs one after another in track order, so a whole new album goes in as one request */
      const at = new Map(); put.forEach((x, i) => { if (!at.has(x.alb)) at.set(x.alb, i); });
      put.sort((x, y) => (at.get(x.alb) - at.get(y.alb)) || (x.alb ? x.ord - y.ord : 0));
      for (const x of put) {
        const pos = spPlace(rows, x), last = ops[ops.length - 1]; rows.splice(pos, 0, x);
        if (last && pos === last.pos + last.ids.length) last.ids.push(x.id); else ops.push({ pos, ids: [x.id] });
      }
      const most = Math.max(1, 40 - mem.pages);   /* a request may make 50 calls in all; songs past that stay waiting in the app */
      for (const o of ops.slice(0, most)) {
        const r = await fetch('https://api.spotify.com/v1/playlists/' + list + '/items', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, k.H), body: JSON.stringify({ uris: o.ids.map(x => 'spotify:track:' + x), position: o.pos }) });
        if (!r.ok) { out.listErr = await spErr(r); break; }
        out.added.push(...o.ids); mem.snap = (await r.json().catch(() => ({}))).snapshot_id || '';
      }
      if (put.length === out.added.length) mem.rows = rows; else spListMem = null;
    }
  } else if (add.length || rem.length) out.listErr = out.likeErr;
  return reply(out);
}
async function spotify(request, env, url) {
  let put = null;   /* the sign-in just handed over: KV may not read it back right away */
  if (request.method === 'DELETE') {
    await Promise.all([SP_AUTH, SP_META, SP_PLAYS].map(k => env.STATE.delete(k)));
    return reply({ connected: false, plays: [] });
  }
  if (request.method === 'PUT') {
    const body = await request.text();
    if (body.length > 8192) return reply({ error: 'payload too large' }, 413);
    let t; try { t = JSON.parse(body); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
    if (!t || typeof t.cid !== 'string' || !/^[0-9a-f]{32}$/i.test(t.cid) || typeof t.rt !== 'string' || !t.rt) return reply({ error: 'not a Spotify sign-in' }, 400);
    await env.STATE.put(SP_AUTH, JSON.stringify({ cid: t.cid, rt: t.rt, at: typeof t.at === 'string' ? t.at : '', exp: Number(t.exp) || 0, sc: typeof t.sc === 'string' ? t.sc.slice(0, 600) : '' }));
    put = { sc: typeof t.sc === 'string' ? t.sc : '' };
    await env.STATE.delete(SP_META);
    await spCheck(env, true, false);
  } else if (request.method !== 'GET') return reply({ error: 'method not allowed' }, 405);

  let meta = await getJSON(env, SP_META);
  const auth = put || await getJSON(env, SP_AUTH);
  if (!auth) return reply({ connected: false, plays: [] });
  if (request.method === 'GET' && (!meta || Date.now() - (meta.polled || 0) > 60000)) {
    const cronOff = !meta || !meta.cronAt || Date.now() - meta.cronAt > 3 * 3600 * 1000;
    meta = (await spCheck(env, cronOff, false)) || meta;
  }
  meta = meta || {};
  const after = Number(url.searchParams.get('after')) || 0;
  const plays = ((await getJSON(env, SP_PLAYS)) || []).filter(x => x.p > after);
  return reply({ connected: true, err: meta.err || '', polled: meta.polled || 0, cronAt: meta.cronAt || 0, save: spMaySave(auth), plays });
}

/* one dated copy a day (version 9): the first save of each day, Provo time, files the
   log as it stood under state-day-YYYY-MM-DD, kept 15 days. Two extra writes a day. */
const SNAP_LAST = 'snap-last', SNAP_TTL = 15 * 86400;
async function daySnap(env, st) {
  try {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
    if ((await env.STATE.get(SNAP_LAST)) === day) return;
    await env.STATE.put('state-day-' + day, st.buf, { metadata: { enc: st.enc, mtime: st.mtime }, expirationTtl: SNAP_TTL });
    await env.STATE.put(SNAP_LAST, day);
  } catch (e) {}
}

/* ---------- friend suggestions ----------
   POST /suggest  {name?, text}  needs NO key: friends using the shared app send a suggestion here.
                  Text is cut to 600 characters, a name to 40, one address may send 10 an hour, and
                  only the newest 200 are kept.
   GET  /suggest  (x-sync-key)   -> {items:[{id,t,name,text}]}, newest first
   DELETE /suggest?id=<id> or ?all=1  (x-sync-key)  removes one or all.            */
const SUG_KEY = 'suggestions', SUG_MAX = 200;
async function sugList(env) {
  let list = [];
  try { list = JSON.parse((await env.STATE.get(SUG_KEY)) || '[]'); } catch (e) {}
  return Array.isArray(list) ? list : [];
}
async function sugPost(request, env) {
  let b;
  try { b = await request.json(); } catch (e) { return reply({ error: 'bad body' }, 400); }
  const text = String((b && b.text) || '').trim().slice(0, 600), name = String((b && b.name) || '').trim().slice(0, 40);
  if (!text) return reply({ error: 'empty' }, 400);
  const rk = 'sug-ip:' + (request.headers.get('cf-connecting-ip') || 'x');
  const n = +(await env.STATE.get(rk)) || 0;
  if (n >= 10) return reply({ error: 'too many' }, 429);
  await env.STATE.put(rk, String(n + 1), { expirationTtl: 3600 });
  const list = await sugList(env);
  list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), name, text });
  await env.STATE.put(SUG_KEY, JSON.stringify(list.slice(0, SUG_MAX)));
  return reply({ ok: true });
}
async function sugOwner(request, env, url) {
  if (request.method === 'GET') return reply({ items: await sugList(env) });
  if (request.method === 'DELETE') {
    if (url.searchParams.get('all') === '1') { await env.STATE.delete(SUG_KEY); return reply({ ok: true }); }
    const id = url.searchParams.get('id') || '';
    if (!id) return reply({ error: 'no id' }, 400);
    await env.STATE.put(SUG_KEY, JSON.stringify((await sugList(env)).filter(x => x.id !== id)));
    return reply({ ok: true });
  }
  return reply({ error: 'method not allowed' }, 405);
}

/* ---------- bug reports (version 20) ----------
   POST   /bug  {kind?, name?, owner?, auto?, build?, note?, report}  kind 'bug' (default) or 'idea' (version 21, Suggest a change)  needs NO key, like /suggest: the app's Report a bug sheet
                and its crash card send a full report (errors, the last taps, device, page and app state). Kept in D1
                (CATALOG), not KV, so reports never eat KV's 1,000 daily writes. A report is cut to 60 KB, one address
                may send 20 an hour, and only the newest 150 of each kind are kept. The address itself is never stored, only a short hash.
   GET    /bug        (x-sync-key or owner login)  -> {items:[{id,t,name,owner,auto,build,note,bytes}]}, newest first
   GET    /bug?id=<id>                             -> {item:{...,report}}
   DELETE /bug?id=<id> or ?all=1                    removes one or all.
   PATCH  /bug?id=<id>  {ans,reply,build}           answers one (version 36): open | shipped | no, plus a line back
   POST   /bug/mine     {who,seen}   (no key)       the sender's own, with answers; answered ones go a week after they're seen */
const BUG_MAX = 150, BUG_BYTES = 60000;
let bugReady = false;
async function bugTable(env) {
  if (bugReady) return;
  await env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS bugs (id TEXT PRIMARY KEY, t INTEGER NOT NULL, ip TEXT, name TEXT, owner INTEGER, auto INTEGER, build TEXT, note TEXT, report TEXT)').run();
  await env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS bugs_t ON bugs (t)').run();
  try { await env.CATALOG.prepare("ALTER TABLE bugs ADD COLUMN kind TEXT DEFAULT 'bug'").run(); } catch (e) {}   /* version 21; throws once it exists */
  /* version 36: answers. who = a hash of the sender's own random key (so they can read their own back), ans = open | shipped | no,
     reply = one line back to them, ansb = the build that shipped it, seen = when the sender's app first showed the answer */
  const cols = new Set(((await env.CATALOG.prepare('PRAGMA table_info(bugs)').all()).results || []).map(c => c.name));
  for (const [c, t] of [['who', 'TEXT'], ['ans', 'TEXT'], ['reply', 'TEXT'], ['ansb', 'TEXT'], ['ans_t', 'INTEGER'], ['seen', 'INTEGER']])
    if (!cols.has(c)) { try { await env.CATALOG.prepare('ALTER TABLE bugs ADD COLUMN ' + c + ' ' + t).run(); } catch (e) {} }
  bugReady = true;
}
async function bugIp(request) {
  const raw = new TextEncoder().encode('pb-bug|' + (request.headers.get('cf-connecting-ip') || 'x'));
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  return Array.from(h.slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
}
async function bugPost(request, env) {
  if (!env.CATALOG) return reply({ error: 'missing the CATALOG D1 binding' }, 500);
  const raw = await request.text();
  if (raw.length > BUG_BYTES * 2) return reply({ error: 'too big' }, 413);
  let b; try { b = JSON.parse(raw); } catch (e) { return reply({ error: 'bad body' }, 400); }
  if (!b || typeof b !== 'object') return reply({ error: 'bad body' }, 400);
  let report = typeof b.report === 'string' ? b.report : JSON.stringify(b.report || {});
  if (report.length > BUG_BYTES) report = report.slice(0, BUG_BYTES);
  const note = String(b.note || '').trim().slice(0, 1000), name = String(b.name || '').trim().slice(0, 40), build = String(b.build || '').slice(0, 24);
  if (!note && report.length < 3) return reply({ error: 'empty' }, 400);
  await bugTable(env);
  const ip = await bugIp(request), now = Date.now();
  const recent = await env.CATALOG.prepare('SELECT COUNT(*) AS n FROM bugs WHERE ip = ?1 AND t > ?2').bind(ip, now - 3600000).first();
  if (recent && recent.n >= 20) return reply({ error: 'too many' }, 429);
  /* version 38: 'check' = the owner's answer to a Test pressing check (Works / Broken / Skip on a build's changes) */
  const kind = b.kind === 'idea' ? 'idea' : b.kind === 'check' ? 'check' : 'bug';
  const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
  const who = await bugWho(b.who);
  await env.CATALOG.prepare('INSERT INTO bugs (id, t, ip, name, owner, auto, build, note, report, kind, who) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)')
    .bind(id, now, ip, name, b.owner ? 1 : 0, b.auto ? 1 : 0, build, note, report, kind, who).run();
  await env.CATALOG.prepare('DELETE FROM bugs WHERE kind = ?2 AND id NOT IN (SELECT id FROM bugs WHERE kind = ?2 ORDER BY t DESC LIMIT ?1)').bind(BUG_MAX, kind).run();
  return reply({ ok: true, id });
}
/* the sender's key never leaves their app except here, and only its hash is kept */
async function bugWho(k) {
  k = String(k || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) return null;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('pb-who|' + k)));
  return Array.from(h.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
}
/* POST /bug/mine {who, seen:[ids]}: the sender's own suggestions and reports with their answers (open to anyone holding the key).
   Ids in seen get their seen time; an answered one (shipped / not planned) is deleted a week after it was first seen. */
async function bugMine(request, env) {
  if (!env.CATALOG) return reply({ error: 'missing the CATALOG D1 binding' }, 500);
  let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'bad body' }, 400); }
  const who = await bugWho(b && b.who);
  if (!who) return reply({ items: [] });
  await bugTable(env);
  const now = Date.now(), seen = Array.isArray(b.seen) ? b.seen.filter(x => typeof x === 'string' && x.length < 40).slice(0, 50) : [];
  const st = seen.map(id => env.CATALOG.prepare('UPDATE bugs SET seen = ?3 WHERE id = ?1 AND who = ?2 AND ans IS NOT NULL AND seen IS NULL').bind(id, who, now));
  st.push(env.CATALOG.prepare("DELETE FROM bugs WHERE who = ?1 AND ans IN ('shipped', 'no') AND seen IS NOT NULL AND seen < ?2").bind(who, now - 7 * 86400000));
  await env.CATALOG.batch(st);
  const r = await env.CATALOG.prepare('SELECT id, t, kind, build, note, ans, reply, ansb, ans_t, seen FROM bugs WHERE who = ?1 AND (auto IS NULL OR auto = 0) ORDER BY t DESC LIMIT 60').bind(who).all();
  return reply({ items: r.results || [] });
}
async function bugOwner(request, env, url) {
  if (!env.CATALOG) return reply({ error: 'missing the CATALOG D1 binding' }, 500);
  await bugTable(env);
  const id = url.searchParams.get('id') || '';
  if (request.method === 'GET') {
    if (id) {
      const item = await env.CATALOG.prepare('SELECT id, t, kind, name, owner, auto, build, note, report FROM bugs WHERE id = ?1').bind(id).first();
      return item ? reply({ item }) : reply({ error: 'not found' }, 404);
    }
    const r = await env.CATALOG.prepare('SELECT id, t, kind, name, owner, auto, build, note, LENGTH(report) AS bytes, who IS NOT NULL AS mine, ans, reply, ansb FROM bugs ORDER BY t DESC LIMIT ?1').bind(BUG_MAX * 2).all();
    return reply({ items: r.results || [] });
  }
  /* version 36: PATCH /bug?id= {ans: open|shipped|no, reply, build} answers one. Nobody can read the answer to a report sent before
     answers existed (no sender key), so answering one of those as shipped or not planned simply removes it, as Done did. */
  if (request.method === 'PATCH') {
    if (!id) return reply({ error: 'no id' }, 400);
    let b; try { b = JSON.parse(await request.text()); } catch (e) { return reply({ error: 'bad body' }, 400); }
    const ans = ['open', 'shipped', 'no'].includes(b && b.ans) ? b.ans : 'open', rep = String((b && b.reply) || '').trim().slice(0, 600), ansb = String((b && b.build) || '').slice(0, 24);
    const row = await env.CATALOG.prepare('SELECT who FROM bugs WHERE id = ?1').bind(id).first();
    if (!row) return reply({ error: 'not found' }, 404);
    if (!row.who && ans !== 'open') { await env.CATALOG.prepare('DELETE FROM bugs WHERE id = ?1').bind(id).run(); return reply({ ok: true, removed: true }); }
    await env.CATALOG.prepare('UPDATE bugs SET ans = ?2, reply = ?3, ansb = ?4, ans_t = ?5, seen = NULL WHERE id = ?1').bind(id, ans, rep, ans === 'shipped' ? ansb : '', Date.now()).run();
    return reply({ ok: true });
  }
  if (request.method === 'DELETE') {
    if (url.searchParams.get('all') === '1') { await env.CATALOG.prepare('DELETE FROM bugs').run(); return reply({ ok: true }); }
    if (!id) return reply({ error: 'no id' }, 400);
    await env.CATALOG.prepare('DELETE FROM bugs WHERE id = ?1').bind(id).run();
    return reply({ ok: true });
  }
  return reply({ error: 'method not allowed' }, 405);
}

/* ---------- accounts (version 11) ----------
   Sign in with Google, friends by code, and friends' ratings. Lives in the same D1 database as the
   catalog cache (CATALOG); the tables are created the first time anyone signs in. Nothing here touches
   the owner's log or the sync key. Needs one variable on the Worker: GOOGLE_CLIENT_ID (set in
   wrangler.jsonc "vars"; it is public, not a secret). Only the Google account's stable id and display
   name are kept; the email address is never stored.
   POST   /acct/google        {credential}  Google ID token -> {token, me}
   GET    /acct/me            -> {me}                       (Authorization: Bearer <token> on every route below)
   PUT    /acct/me            {name?, share?, hue?, pic?}   hue 0-359 or null (automatic); pic a small JPEG data URL (about 192px, under 32 KB) or '' to remove (version 14)
   DELETE /acct/me            removes the account, its ratings and its friendships
   PUT    /acct/ratings       {items:[{kind:'a'|'s', k, t, r, n, a}]}  replaces this person's published ratings
   GET    /acct/friends       -> {friends, incoming, outgoing}
   POST   /acct/friends       {code}        asks that person to be friends
   POST   /acct/friends/accept {uid}
   DELETE /acct/friends?uid=  removes a friend, declines a request or cancels one
   GET    /acct/feed          -> {rows:[{uid,name,hue,kind,k,t,r,n,a,i,d,rv}]}  the 60 newest ratings from friends who are sharing (version 18)
   GET    /acct/critics?artist=X&t=Title&t=Title… -> {s:{title:[score 0-10, reviews]}, more?}  Wikipedia ratings-box critic scores for Next record, saved 120 days (version 34; owner: GET /critics)
   GET    /acct/reception?artist=X -> {a:[[album, median song rank, fans]], src:'deezer'}  an artist's albums ranked by Deezer for Next record, saved 30 days, same daily cap as similar (version 33, was Last.fm in 32; owner: GET /reception)
   GET    /acct/similar?type=artist&artist=X  (or type=track&artist=X&track=Y) -> {rows:[{n,m}] or [{t,a,m}]}  similar artists or songs from Last.fm, saved 30 days, capped per person per day (version 19; the owner's sync key uses GET /similar the same way). Needs the LASTFM_KEY secret.
   GET    /acct/apple/art?id=&c=  -> {base}  an artist's Apple Music photo address, saved 60 days for everyone, capped per person per day (version 20)
   GET    /acct/profile?uid=  -> {profile:{name, friends, items}}  your own page, or a friend's who is sharing
   POST   /acct/friends/ratings {kind, ks:[], ts:[]} -> {rows:[{uid,name,k,t,r}]}  accepted friends only
   GET    /acct/sync          -> {mtime, b64} (a person's own gzipped log, base64) or null   (version 12)
   PUT    /acct/sync?base=&force=  {mtime, b64}  saves it. Same stale-device rules as the owner's PUT /: 409 and the stored copy
                              if it changed since ?base= or is newer than this upload; ?force=1 overrides.
   DELETE /acct/sync          removes the saved copy
   POST   /acct/claim         (send the sync key in x-sync-key AND the account's Bearer token) makes this Google account the
                              owner login (version 13). The owner's account id is kept in KV under 'owner-uid'. After that, every
                              owner route (the log, photos, Spotify, Discogs, the brief, suggestions) accepts that account's
                              Bearer token as well as the sync key. The sync key keeps working as a fallback, always.
   DELETE /acct/claim         (sync key, or the owner's token) gives the owner login up again.
   GET    /acct/me            also says {me:{owner:true}} for the owner account.
   Why this is cheap on the free plan: one row per person in D1 (D1 allows 100,000 writes a day, KV only 1,000), the log
   is stored exactly as the app sent it (base64 text; this Worker never unpacks it, so it costs almost no CPU), photos are
   never part of it (they need the owner's sync key), a log over about 1 MB compressed is refused (413), a person can save at
   most 120 times an hour (429), and only ACCT_LOG_USERS people can hold a saved copy at once (507). */
/* a rated-on day: exactly YYYY-MM-DD, a real date, not in the future; anything else is dropped */
const cleanDay = v => { if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return null; const t = Date.parse(v + 'T00:00:00Z'); return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v && t <= Date.now() + 86400000 ? v : null; };
const GOOGLE_ISS = ['https://accounts.google.com', 'accounts.google.com'];
const ACCT_MAX_BODY = 1536 * 1024, ACCT_MAX_ROWS = 4000;
const ACCT_LOG_MAX = 1400000, ACCT_LOG_USERS = 200, ACCT_LOG_PER_HOUR = 120;   /* base64 text (about 1 MB gzipped), people with a saved copy, saves per person per hour */
let acctReady = false, gKeys = null, gKeysAt = 0;

async function acctInit(env) {
  if (acctReady) return true;
  if (!env.CATALOG) return false;
  await env.CATALOG.batch([
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS acct_users (uid TEXT PRIMARY KEY, sub TEXT UNIQUE NOT NULL, name TEXT NOT NULL, code TEXT UNIQUE NOT NULL, share INTEGER NOT NULL DEFAULT 1, made INTEGER NOT NULL, seen INTEGER NOT NULL, rated INTEGER NOT NULL DEFAULT 0)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS acct_ratings (uid TEXT NOT NULL, kind TEXT NOT NULL, k TEXT NOT NULL, t TEXT NOT NULL, r REAL NOT NULL, ttl TEXT, art TEXT, img TEXT, PRIMARY KEY (uid, kind, t))'),
    env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS acct_ratings_k ON acct_ratings (kind, k)'),
    env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS acct_ratings_t ON acct_ratings (kind, t)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS acct_friends (a TEXT NOT NULL, b TEXT NOT NULL, st TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b))'),
    env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS acct_friends_b ON acct_friends (b)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS acct_rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS acct_logs (uid TEXT PRIMARY KEY, mtime INTEGER NOT NULL, bytes INTEGER NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL)')
  ]);
  /* the table first shipped without the cover column: add it once (the error just means it is already there) */
  try { await env.CATALOG.prepare('ALTER TABLE acct_ratings ADD COLUMN img TEXT').run(); } catch (e) { /* already there */ }
  try { await env.CATALOG.prepare('ALTER TABLE acct_ratings ADD COLUMN trk TEXT').run(); } catch (e) { /* already there */ }   /* an album's songs and their ratings, JSON [[title, rating], ...] (version 17) */
  try { await env.CATALOG.prepare('ALTER TABLE acct_users ADD COLUMN songs INTEGER').run(); } catch (e) { /* already there */ }   /* how many songs they have rated, shown on their page */
  try { await env.CATALOG.prepare('ALTER TABLE acct_users ADD COLUMN savg REAL').run(); } catch (e) { /* already there */ }
  try { await env.CATALOG.prepare('ALTER TABLE acct_ratings ADD COLUMN rv TEXT').run(); } catch (e) { /* already there */ }   /* a written review of an album, up to 1000 characters (version 18) */
  try { await env.CATALOG.prepare('ALTER TABLE acct_ratings ADD COLUMN day TEXT').run(); } catch (e) { /* already there */ }   /* the day it was rated, YYYY-MM-DD (version 16) */
  /* profile picture and account color (version 14): hue 0-359 or NULL for the automatic color, pic a small JPEG data URL or empty */
  for (const col of ['hue INTEGER', 'pic TEXT']) { try { await env.CATALOG.prepare('ALTER TABLE acct_users ADD COLUMN ' + col).run(); } catch (e) { /* already there */ } }
  acctReady = true;
  return true;
}

/* a small counter so sign-ins, code guesses and uploads can't be hammered */
async function rlHit(env, k, max, secs) {
  const now = Date.now();
  const row = await env.CATALOG.prepare('SELECT n, exp FROM acct_rl WHERE k = ?1').bind(k).first();
  if (!row || row.exp < now) {
    await env.CATALOG.prepare('INSERT OR REPLACE INTO acct_rl (k, n, exp) VALUES (?1, 1, ?2)').bind(k, now + secs * 1000).run();
    return true;
  }
  if (row.n >= max) return false;
  await env.CATALOG.prepare('UPDATE acct_rl SET n = n + 1 WHERE k = ?1').bind(k).run();
  return true;
}

const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=')), c => c.charCodeAt(0));
async function googleKeys(force) {
  if (!force && gKeys && Date.now() - gKeysAt < 3600 * 1000) return gKeys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!r.ok) throw new Error('google keys ' + r.status);
  gKeys = (await r.json()).keys || []; gKeysAt = Date.now();
  return gKeys;
}
/* checks the signature, the issuer, that it was issued to THIS app's client id, and that it hasn't expired */
async function googleVerify(env, cred) {
  const parts = String(cred || '').split('.');
  if (parts.length !== 3 || String(cred).length > 4096) return null;
  let head, pay;
  try {
    head = JSON.parse(new TextDecoder().decode(b64u(parts[0])));
    pay = JSON.parse(new TextDecoder().decode(b64u(parts[1])));
  } catch (e) { return null; }
  if (head.alg !== 'RS256') return null;
  let jwk = (await googleKeys(false)).find(k => k.kid === head.kid);
  if (!jwk) jwk = (await googleKeys(true)).find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) return null;
  if (!GOOGLE_ISS.includes(pay.iss) || pay.aud !== String(env.GOOGLE_CLIENT_ID).trim() || !(pay.exp > Date.now() / 1000) || !pay.sub) return null;
  return pay;
}

async function acctSig(env, msg) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode('acct:' + String(env.SECRET).trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function acctToken(env, uid) {
  const body = uid + '.' + (Date.now() + 30 * 86400 * 1000);
  return 'pb1.' + body + '.' + await acctSig(env, body);
}
/* the signed-in person, or null. A deleted account's token stops working at once. */
async function acctWho(env, request) {
  const m = /^Bearer pb1\.([0-9a-f]{16})\.(\d{10,14})\.([0-9a-f]{64})$/.exec(request.headers.get('authorization') || '');
  if (!m || !(Number(m[2]) > Date.now()) || !keyMatches(m[3], await acctSig(env, m[1] + '.' + m[2]))) return null;
  return await env.CATALOG.prepare('SELECT uid, name, code, share, rated, hue FROM acct_users WHERE uid = ?1').bind(m[1]).first();
}
const meOut = (u, owner) => ({ name: u.name, code: u.code, share: !!u.share, rated: u.rated || 0, owner: !!owner, hue: u.hue == null ? null : u.hue, pic: u.pic || '' });
const PIC_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, PIC_MAX = 32000;
/* the account that is the owner (claimed once with the sync key), cached for a minute so owner requests don't read KV every time */
let ownerCache = { v: null, at: 0 };
async function ownerUid(env) {
  if (Date.now() - ownerCache.at < 60000) return ownerCache.v;
  const v = (await env.STATE.get('owner-uid')) || '';
  ownerCache = { v, at: Date.now() };
  return v;
}
/* a valid account token whose account is the owner: signature and expiry only, no database read */
async function ownerViaToken(env, request) {
  const m = /^Bearer pb1\.([0-9a-f]{16})\.(\d{10,14})\.([0-9a-f]{64})$/.exec(request.headers.get('authorization') || '');
  if (!m || !(Number(m[2]) > Date.now()) || !keyMatches(m[3], await acctSig(env, m[1] + '.' + m[2]))) return false;
  const o = await ownerUid(env);
  return !!o && o === m[1];
}
/* Owner only (the sync key or the owner's token, checked before this runs): who has an account. Names, dates and counts only: no ratings,
   no photos, no email (Playback never stores one). */
async function usersList(env) {
  if (!(await acctInit(env))) return reply({ error: 'accounts are not set up on this Worker' }, 409);
  const rows = (await env.CATALOG.prepare(
    'SELECT u.uid, u.name, u.code, u.share, u.made, u.seen, u.rated, ' +
    "(SELECT COUNT(*) FROM acct_friends f WHERE f.st = 'ok' AND (f.a = u.uid OR f.b = u.uid)) AS friends, " +
    'l.bytes AS logbytes, l.at AS logat FROM acct_users u LEFT JOIN acct_logs l ON l.uid = u.uid ORDER BY u.seen DESC LIMIT 500').all()).results || [];
  const owner = await ownerUid(env);
  return reply({ total: rows.length, users: rows.map(u => ({ name: u.name, code: u.code, share: !!u.share, made: u.made, seen: u.seen, rated: u.rated || 0, friends: u.friends || 0, synced: u.logbytes != null, logAt: u.logat || 0, owner: !!owner && owner === u.uid })) });
}
/* a published cover link must be https and on a known cover host, so nobody can plant a tracking address that opens in a friend's browser */
const IMG_HOSTS = /(^|\.)(scdn\.co|mzstatic\.com|coverartarchive\.org|archive\.org|image\.tmdb\.org)$/;
function cleanImg(u) {
  if (typeof u !== 'string' || u.length > 300) return '';
  try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && IMG_HOSTS.test(x.hostname) ? x.href : ''; } catch (e) { return ''; }
}
const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randCode = () => { const b = crypto.getRandomValues(new Uint8Array(8)); return [...b].map(x => CODE_CH[x % CODE_CH.length]).join(''); };
const randUid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
const cleanReview = s => typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1000) : '';   /* plain text (a < or > is just a character, like in "<3"); the app escapes every review when it draws it */
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);
async function readBody(request, max) {
  const t = await request.text();
  if (t.length > (max || 8192)) return { err: reply({ error: 'payload too large' }, 413) };
  try { return { j: JSON.parse(t || '{}') }; } catch (e) { return { err: reply({ error: 'body is not valid JSON' }, 400) }; }
}

let picksReady = false;
const PICK_RE = ['love', 'meh', 'later', 'heard'];
async function picksRoute(request, env, url, me, now) {
  const M = request.method, path = url.pathname.slice(5);
  if (!picksReady) {
    await env.CATALOG.batch([
      env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS acct_picks (id TEXT PRIMARY KEY, fr TEXT NOT NULL, to_uid TEXT NOT NULL, t TEXT NOT NULL, a TEXT NOT NULL, img TEXT, note TEXT, at INTEGER NOT NULL, seen INTEGER, re TEXT, re_at INTEGER)'),
      env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS acct_picks_to ON acct_picks (to_uid, at)'),
      env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS acct_picks_fr ON acct_picks (fr, at)')
    ]);
    picksReady = true;
  }
  const since = now - 90 * 864e5;
  if (path === '/picks' && M === 'GET') {
    if (Math.random() < .05) await env.CATALOG.prepare('DELETE FROM acct_picks WHERE at < ?1').bind(since).run();
    const inc = (await env.CATALOG.prepare('SELECT p.id, p.fr AS uid, p.t, p.a, p.img, p.note, p.at, p.seen, p.re, u.name, u.hue, u.pic FROM acct_picks p JOIN acct_users u ON u.uid = p.fr WHERE p.to_uid = ?1 AND p.at > ?2 ORDER BY p.at DESC LIMIT 40').bind(me.uid, since).all()).results || [];
    const out = (await env.CATALOG.prepare('SELECT p.id, p.to_uid AS uid, p.t, p.a, p.img, p.note, p.at, p.re, p.re_at, u.name, u.hue, u.pic FROM acct_picks p JOIN acct_users u ON u.uid = p.to_uid WHERE p.fr = ?1 AND p.at > ?2 ORDER BY p.at DESC LIMIT 40').bind(me.uid, since).all()).results || [];
    return reply({ inc, out });
  }
  if (path === '/picks' && M === 'POST') {
    const { j, err } = await readBody(request); if (err) return err;
    const to = String(j.to || '').replace(/[^0-9a-f]/g, ''), t = String(j.t || '').trim().slice(0, 200), a = String(j.a || '').trim().slice(0, 200), note = String(j.note || '').trim().slice(0, 280);
    let img = String(j.img || '').trim().slice(0, 400);
    if (!/^https:\/\//.test(img) || /scdn\.co|spotifycdn/i.test(img)) img = '';
    if (to.length !== 16 || !t || !a) return reply({ error: 'Pick a friend and an album.' }, 400);
    const fr = await env.CATALOG.prepare("SELECT st FROM acct_friends WHERE ((a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)) AND st = 'ok'").bind(me.uid, to).first();
    if (!fr) return reply({ error: 'You can only send picks to friends.' }, 403);
    if (!(await rlHit(env, 'pick:' + me.uid, 30, 86400))) return reply({ error: 'That is a lot of picks for one day. Try again tomorrow.' }, 429);
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    await env.CATALOG.prepare('INSERT INTO acct_picks (id, fr, to_uid, t, a, img, note, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)').bind(id, me.uid, to, t, a, img, note, now).run();
    return reply({ ok: true, id });
  }
  if (path === '/picks/react' && M === 'POST') {
    const { j, err } = await readBody(request); if (err) return err;
    const id = String(j.id || '').replace(/[^0-9a-f]/g, ''), re = PICK_RE.includes(j.re) ? j.re : null;
    const r = await env.CATALOG.prepare('UPDATE acct_picks SET re = ?3, re_at = ?4, seen = COALESCE(seen, ?4) WHERE id = ?1 AND to_uid = ?2').bind(id, me.uid, re, now).run();
    return r.meta && r.meta.changes ? reply({ ok: true }) : reply({ error: 'That pick is gone.' }, 404);
  }
  if (path === '/picks/seen' && M === 'POST') {
    await env.CATALOG.prepare('UPDATE acct_picks SET seen = ?2 WHERE to_uid = ?1 AND seen IS NULL').bind(me.uid, now).run();
    return reply({ ok: true });
  }
  return reply({ error: 'not found' }, 404);
}

async function acct(request, env, url) {
  if (!env.CATALOG) return reply({ error: 'accounts need the CATALOG database' }, 409);
  if (!env.GOOGLE_CLIENT_ID) return reply({ error: 'accounts are not set up yet' }, 409);
  await acctInit(env);
  const path = url.pathname.slice(5), now = Date.now(), M = request.method;

  if (path === '/google' && M === 'POST') {
    const ip = request.headers.get('cf-connecting-ip') || 'x';
    if (!(await rlHit(env, 'login:' + ip, 40, 3600))) return reply({ error: 'too many' }, 429);
    const { j, err } = await readBody(request, 8192); if (err) return err;
    let pay; try { pay = await googleVerify(env, j.credential); } catch (e) { return reply({ error: 'could not check Google right now' }, 502); }
    if (!pay) return reply({ error: 'Google sign-in was not accepted' }, 401);
    let u = await env.CATALOG.prepare('SELECT uid, name, code, share, rated, hue, pic FROM acct_users WHERE sub = ?1').bind(String(pay.sub)).first();
    if (!u) {
      const uid = randUid(), name = cleanName(pay.given_name || pay.name) || 'Friend';
      for (let i = 0; i < 6 && !u; i++) {
        const code = randCode();
        try {
          await env.CATALOG.prepare('INSERT INTO acct_users (uid, sub, name, code, share, made, seen, rated) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5, 0)').bind(uid, String(pay.sub), name, code, now).run();
          u = { uid, name, code, share: 1, rated: 0 };
        } catch (e) { if (i === 5) return reply({ error: 'could not make the account' }, 500); }
      }
    } else await env.CATALOG.prepare('UPDATE acct_users SET seen = ?2 WHERE uid = ?1').bind(u.uid, now).run();
    return reply({ token: await acctToken(env, u.uid), me: meOut(u, (await ownerUid(env)) === u.uid) });
  }

  const me = await acctWho(env, request);
  if (!me) return reply({ error: 'sign in again' }, 401);

  if (path === '/me') {
    if (M === 'GET') {
      const pr = await env.CATALOG.prepare('SELECT pic FROM acct_users WHERE uid = ?1').bind(me.uid).first();
      return reply({ me: meOut(Object.assign({}, me, { pic: pr && pr.pic }), (await ownerUid(env)) === me.uid), token: await acctToken(env, me.uid) });
    }
    if (M === 'PUT') {
      const { j, err } = await readBody(request, 48 * 1024); if (err) return err;
      const name = j.name === undefined ? me.name : cleanName(j.name), share = j.share === undefined ? me.share : (j.share ? 1 : 0);
      if (!name) return reply({ error: 'name is empty' }, 400);
      let hue = me.hue == null ? null : me.hue;
      if (j.hue !== undefined) { hue = j.hue === null ? null : Math.round(Number(j.hue)); if (hue !== null && !(hue >= 0 && hue <= 359)) return reply({ error: 'bad color' }, 400); }
      let pic = null;   /* null keeps the stored picture, '' removes it */
      if (j.pic !== undefined) {
        if (!(await rlHit(env, 'pic:' + me.uid, 30, 3600))) return reply({ error: 'You changed your picture a lot just now. Try again in a while.' }, 429);
        if (j.pic === '' || j.pic === null) pic = '';
        else if (typeof j.pic === 'string' && j.pic.length <= PIC_MAX && PIC_OK.test(j.pic)) pic = j.pic;
        else return reply({ error: 'bad picture' }, 400);
      }
      await env.CATALOG.prepare('UPDATE acct_users SET name = ?2, share = ?3, hue = ?4, pic = COALESCE(?5, pic) WHERE uid = ?1').bind(me.uid, name, share, hue, pic).run();
      const pr = await env.CATALOG.prepare('SELECT pic FROM acct_users WHERE uid = ?1').bind(me.uid).first();
      return reply({ me: meOut(Object.assign({}, me, { name, share, hue, pic: pr && pr.pic }), (await ownerUid(env)) === me.uid) });
    }
    if (M === 'DELETE') {
      if ((await ownerUid(env)) === me.uid) { await env.STATE.delete('owner-uid'); ownerCache = { v: '', at: Date.now() }; }
      await env.CATALOG.batch([
        env.CATALOG.prepare('DELETE FROM acct_ratings WHERE uid = ?1').bind(me.uid),
        env.CATALOG.prepare('DELETE FROM acct_logs WHERE uid = ?1').bind(me.uid),
        env.CATALOG.prepare('DELETE FROM acct_friends WHERE a = ?1 OR b = ?1').bind(me.uid),
        env.CATALOG.prepare('DELETE FROM acct_users WHERE uid = ?1').bind(me.uid)
      ]);
      try { await nmInit(env); await env.CATALOG.batch(['nm_follow', 'nm_pref', 'nm_sub', 'nm_q'].map(t => env.CATALOG.prepare('DELETE FROM ' + t + ' WHERE uid = ?1').bind(me.uid))); } catch (e) { /* nothing to remove */ }
      return reply({ ok: true });
    }
    return reply({ error: 'method not allowed' }, 405);
  }

  /* make this account the owner login, or give it up (version 13). Claiming needs the sync key, so nobody else can. */
  if (path === '/claim') {
    const given = (request.headers.get('x-sync-key') || '').trim(), isKey = keyMatches(given, String(env.SECRET).trim());
    if (M === 'POST') {
      if (!(await rlHit(env, 'claim:' + me.uid, 10, 3600))) return reply({ error: 'too many' }, 429);
      if (!isKey) return reply({ error: 'the sync key does not match' }, 401);
      await env.STATE.put('owner-uid', me.uid);
      ownerCache = { v: me.uid, at: Date.now() };
      return reply({ ok: true });
    }
    if (M === 'DELETE') {
      if (!isKey && (await ownerUid(env)) !== me.uid) return reply({ error: 'not allowed' }, 403);
      await env.STATE.delete('owner-uid');
      ownerCache = { v: '', at: Date.now() };
      return reply({ ok: true });
    }
    return reply({ error: 'method not allowed' }, 405);
  }

  /* a person's own log, kept so it follows them to every device they sign in on (version 12) */
  if (path === '/sync') {
    if (M === 'GET') {
      const row = await env.CATALOG.prepare('SELECT mtime, data FROM acct_logs WHERE uid = ?1').bind(me.uid).first();
      return reply(row ? { mtime: row.mtime, b64: row.data } : null);
    }
    if (M === 'DELETE') {
      await env.CATALOG.prepare('DELETE FROM acct_logs WHERE uid = ?1').bind(me.uid).run();
      return reply({ ok: true });
    }
    if (M === 'PUT') {
      if (!(await rlHit(env, 'sync:' + me.uid, ACCT_LOG_PER_HOUR, 3600))) return reply({ error: 'too many saves, wait a bit' }, 429);
      const { j, err } = await readBody(request, ACCT_LOG_MAX + 200); if (err) return err;
      const b64 = j && j.b64, mtime = Number(j && j.mtime);
      if (typeof b64 !== 'string' || !b64.startsWith('H4sI') || !/^[A-Za-z0-9+\/=]{16}/.test(b64) || !Number.isFinite(mtime) || mtime < 0) return reply({ error: 'not a Playback log' }, 400);
      if (b64.length > ACCT_LOG_MAX) return reply({ error: 'log too large' }, 413);
      const st = await env.CATALOG.prepare('SELECT mtime, data FROM acct_logs WHERE uid = ?1').bind(me.uid).first();
      if (st) {
        const force = url.searchParams.get('force') === '1', baseQ = url.searchParams.get('base'), base = Number(baseQ);
        const newer = { mtime: st.mtime, b64: st.data };
        if (!force && baseQ !== null && Number.isFinite(base) && st.mtime > base) return reply(newer, 409);
        if (!force && st.mtime > mtime) return reply(newer, 409);
      } else {
        const n = await env.CATALOG.prepare('SELECT COUNT(*) AS c FROM acct_logs').first('c');
        if ((n || 0) >= ACCT_LOG_USERS) return reply({ error: 'account sync is full right now' }, 507);
      }
      await env.CATALOG.prepare('INSERT OR REPLACE INTO acct_logs (uid, mtime, bytes, data, at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(me.uid, Math.round(mtime), b64.length, b64, now).run();
      return reply({ ok: true, bytes: b64.length, mtime });
    }
    return reply({ error: 'method not allowed' }, 405);
  }

  if (path === '/ratings' && M === 'PUT') {
    if (!(await rlHit(env, 'pub:' + me.uid, 120, 3600))) return reply({ error: 'too many' }, 429);
    const { j, err } = await readBody(request, ACCT_MAX_BODY); if (err) return err;
    if (!j || !Array.isArray(j.items)) return reply({ error: 'not a ratings list' }, 400);
    const seen = new Set(), items = [];
    for (const x of j.items.slice(0, ACCT_MAX_ROWS)) {
      if (!x || (x.kind !== 'a' && x.kind !== 's') || typeof x.t !== 'string' || !x.t) continue;
      const r = Number(x.r); if (!(r > 0 && r <= 10)) continue;
      const t = x.t.slice(0, 200), id = x.kind + '|' + t; if (seen.has(id)) continue; seen.add(id);
      let trk = null;
      if (x.kind === 'a' && Array.isArray(x.tr)) {
        const tr = x.tr.slice(0, 80).map(q => Array.isArray(q) && typeof q[0] === 'string' ? [q[0].slice(0, 120), Math.round(Math.min(10, Math.max(0, Number(q[1]) || 0)) * 2) / 2] : null).filter(Boolean);
        if (tr.some(q => q[1] > 0)) trk = JSON.stringify(tr).slice(0, 12000);
        if (trk && !trk.endsWith(']')) trk = null;   /* never keep a cut-off list */
      }
      items.push({ kind: x.kind, k: typeof x.k === 'string' ? x.k.slice(0, 80) : '', t, r: Math.round(r * 2) / 2, n: String(x.n || '').slice(0, 120), a: String(x.a || '').slice(0, 160), i: cleanImg(x.i), d: cleanDay(x.d), trk, rv: x.kind === 'a' ? cleanReview(x.rv) || null : null });
    }
    const songs = Math.min(1000000, Math.max(0, Math.floor(Number(j.songs) || 0))), sa = Number(j.savg), savg = songs > 0 && sa > 0 && sa <= 10 ? Math.round(sa * 100) / 100 : null;
    await env.CATALOG.batch([
      env.CATALOG.prepare('DELETE FROM acct_ratings WHERE uid = ?1').bind(me.uid),
      env.CATALOG.prepare("INSERT OR REPLACE INTO acct_ratings (uid, kind, k, t, r, ttl, art, img, day, trk, rv) SELECT ?1, json_extract(value,'$.kind'), json_extract(value,'$.k'), json_extract(value,'$.t'), json_extract(value,'$.r'), json_extract(value,'$.n'), json_extract(value,'$.a'), json_extract(value,'$.i'), json_extract(value,'$.d'), json_extract(value,'$.trk'), json_extract(value,'$.rv') FROM json_each(?2)").bind(me.uid, JSON.stringify(items)),
      env.CATALOG.prepare('UPDATE acct_users SET rated = ?2, seen = ?3, songs = ?4, savg = ?5 WHERE uid = ?1').bind(me.uid, items.length, now, songs, savg)
    ]);
    return reply({ ok: true, rows: items.length });
  }

  if (path === '/friends') {
    if (M === 'GET') {
      const rows = (await env.CATALOG.prepare('SELECT f.a, f.b, f.st, u.uid AS uid, u.name AS name, u.rated AS rated, u.share AS share, u.hue AS hue, u.pic AS pic FROM acct_friends f JOIN acct_users u ON u.uid = (CASE WHEN f.a = ?1 THEN f.b ELSE f.a END) WHERE f.a = ?1 OR f.b = ?1 ORDER BY u.name COLLATE NOCASE').bind(me.uid).all()).results || [];
      return reply({
        friends: rows.filter(x => x.st === 'ok').map(x => ({ uid: x.uid, name: x.name, rated: x.rated, share: !!x.share, hue: x.hue == null ? null : x.hue, pic: x.pic || '' })),
        incoming: rows.filter(x => x.st === 'pending' && x.b === me.uid).map(x => ({ uid: x.uid, name: x.name, hue: x.hue == null ? null : x.hue, pic: x.pic || '' })),
        outgoing: rows.filter(x => x.st === 'pending' && x.a === me.uid).map(x => ({ uid: x.uid, name: x.name, hue: x.hue == null ? null : x.hue, pic: x.pic || '' }))
      });
    }
    if (M === 'POST') {
      const { j, err } = await readBody(request); if (err) return err;
      const code = String(j.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 8) return reply({ error: 'A friend code is 8 letters and numbers.' }, 400);
      if (!(await rlHit(env, 'find:' + me.uid, 20, 3600))) return reply({ error: 'You have tried a lot of codes just now. Try again in a while.' }, 429);
      const them = await env.CATALOG.prepare('SELECT uid, name FROM acct_users WHERE code = ?1').bind(code).first();
      if (!them) return reply({ error: 'No one has that code.' }, 404);
      if (them.uid === me.uid) return reply({ error: 'That is your own code.' }, 400);
      const ex = await env.CATALOG.prepare('SELECT a, b, st FROM acct_friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').bind(me.uid, them.uid).first();
      if (ex) {
        if (ex.st === 'ok') return reply({ error: 'You are already friends.' }, 409);
        if (ex.a === them.uid) {   /* they already asked you: that is a yes */
          await env.CATALOG.prepare("UPDATE acct_friends SET st = 'ok', at = ?3 WHERE a = ?1 AND b = ?2").bind(them.uid, me.uid, now).run();
          return reply({ ok: true, name: them.name, accepted: true });
        }
        return reply({ error: 'You already asked ' + them.name + '.' }, 409);
      }
      await env.CATALOG.prepare("INSERT INTO acct_friends (a, b, st, at) VALUES (?1, ?2, 'pending', ?3)").bind(me.uid, them.uid, now).run();
      return reply({ ok: true, name: them.name });
    }
    if (M === 'DELETE') {
      const uid = (url.searchParams.get('uid') || '').replace(/[^0-9a-f]/g, '');
      if (uid.length !== 16) return reply({ error: 'no such friend' }, 400);
      await env.CATALOG.prepare('DELETE FROM acct_friends WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)').bind(me.uid, uid).run();
      return reply({ ok: true });
    }
    return reply({ error: 'method not allowed' }, 405);
  }

  /* a friend's pick for you (version 39): send a friend an album with a note; they see it under Friends and can react
     (loved it / not for me / saving it), which the sender sees. Only between friends; covers from Spotify's CDN are not kept. */
  if (path === '/picks' || path.startsWith('/picks/')) return picksRoute(request, env, url, me, now);

  if (path === '/friends/accept' && M === 'POST') {
    const { j, err } = await readBody(request); if (err) return err;
    const uid = String(j.uid || '').replace(/[^0-9a-f]/g, '');
    const r = await env.CATALOG.prepare("UPDATE acct_friends SET st = 'ok', at = ?3 WHERE a = ?2 AND b = ?1 AND st = 'pending'").bind(me.uid, uid, now).run();
    return r.meta && r.meta.changes ? reply({ ok: true }) : reply({ error: 'That request is gone.' }, 404);
  }

  /* new music from the artists you follow, and its notifications (version 25) */
  if (path === '/nm' || path.startsWith('/nm/')) return nmRoute(request, env, url, me);

  /* similar artists or songs from Last.fm (version 19); any signed-in account, saved answers are free, fresh ones are capped per person */
  if (path === '/similar' && M === 'GET') return similarGet(env, url, me.uid);
  /* an artist's album reception from Deezer, for Next record (version 33) */
  if (path === '/reception' && M === 'GET') return receptionGet(env, url, me.uid);
  /* critic scores from Wikipedia's ratings boxes, for Next record (version 34) */
  if (path === '/critics' && M === 'GET') return criticsGet(env, url, me.uid);

  /* an artist's Apple Music photo (version 20): saved for everyone, capped per person per day */
  if (path === '/apple/art' && M === 'GET') return appleArtCached(env, url, me.uid);

  /* what friends rated lately: newest rating days first, only friends who are sharing, only ratings that have a day (version 18) */
  if (path === '/feed' && M === 'GET') {
    const rows = (await env.CATALOG.prepare(
      "SELECT r.uid AS uid, u.name AS name, u.hue AS hue, r.kind AS kind, r.k AS k, r.t AS t, r.r AS r, r.ttl AS n, r.art AS a, r.img AS i, r.day AS d, r.rv AS rv FROM acct_ratings r JOIN acct_users u ON u.uid = r.uid " +
      "WHERE u.share = 1 AND r.day IS NOT NULL AND r.uid IN (SELECT b FROM acct_friends WHERE a = ?1 AND st = 'ok' UNION SELECT a FROM acct_friends WHERE b = ?1 AND st = 'ok') " +
      "ORDER BY r.day DESC, u.name COLLATE NOCASE, r.ttl COLLATE NOCASE LIMIT 60"
    ).bind(me.uid).all()).results || [];
    for (const x of rows) { if (!x.rv) delete x.rv; if (!x.i) delete x.i; }
    return reply({ rows });
  }

  /* a person's page: their published ratings. Yours always; a friend's only if you are friends and they are sharing. */
  if (path === '/profile' && M === 'GET') {
    const uid = (url.searchParams.get('uid') || '').replace(/[^0-9a-f]/g, '');
    if (uid.length !== 16) return reply({ error: 'no such person' }, 400);
    if (uid !== me.uid) {
      const f = await env.CATALOG.prepare("SELECT 1 AS x FROM acct_friends WHERE st = 'ok' AND ((a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1))").bind(me.uid, uid).first();
      if (!f) return reply({ error: 'You are not friends with this person.' }, 404);
    }
    const u = await env.CATALOG.prepare('SELECT uid, name, share, made, hue, pic, songs, savg FROM acct_users WHERE uid = ?1').bind(uid).first();
    if (!u) return reply({ error: 'That account is gone.' }, 404);
    if (uid !== me.uid && !u.share) return reply({ error: u.name + ' is not sharing their ratings right now.' }, 403);
    const items = (await env.CATALOG.prepare('SELECT kind, k, t, r, ttl AS n, art AS a, img AS i, day AS d, trk, rv FROM acct_ratings WHERE uid = ?1 ORDER BY r DESC, ttl COLLATE NOCASE LIMIT 4000').bind(uid).all()).results || [];
    for (const x of items) { if (x.trk) { try { x.tr = JSON.parse(x.trk); } catch (e) { /* skip a bad list */ } } delete x.trk; if (!x.rv) delete x.rv; }
    const fc = await env.CATALOG.prepare("SELECT COUNT(*) AS c FROM acct_friends WHERE st = 'ok' AND (a = ?1 OR b = ?1)").bind(uid).first('c');
    return reply({ profile: { uid, name: u.name, since: u.made, friends: fc || 0, hue: u.hue == null ? null : u.hue, pic: u.pic || '', songs: u.songs || 0, savg: u.savg || 0, items } });
  }

  if (path === '/friends/ratings' && M === 'POST') {
    const { j, err } = await readBody(request, 64 * 1024); if (err) return err;
    const kind = j.kind === 's' ? 's' : 'a';
    const ks = (Array.isArray(j.ks) ? j.ks : []).filter(x => typeof x === 'string' && x).slice(0, 400).map(x => x.slice(0, 80));
    const ts = (Array.isArray(j.ts) ? j.ts : []).filter(x => typeof x === 'string' && x).slice(0, 400).map(x => x.slice(0, 200));
    if (!ks.length && !ts.length) return reply({ rows: [] });
    const rows = (await env.CATALOG.prepare(
      "SELECT r.uid AS uid, u.name AS name, u.hue AS hue, r.k AS k, r.t AS t, r.r AS r, r.rv AS rv FROM acct_ratings r JOIN acct_users u ON u.uid = r.uid " +
      "WHERE r.kind = ?1 AND u.share = 1 AND r.uid IN (SELECT b FROM acct_friends WHERE a = ?2 AND st = 'ok' UNION SELECT a FROM acct_friends WHERE b = ?2 AND st = 'ok') " +
      "AND (r.k IN (SELECT value FROM json_each(?3)) OR r.t IN (SELECT value FROM json_each(?4))) LIMIT 1500"
    ).bind(kind, me.uid, JSON.stringify(ks), JSON.stringify(ts)).all()).results || [];
    return reply({ rows });
  }

  return reply({ error: 'not found' }, 404);
}

/* ---------- New music from your artists (version 25) ----------
   Every 15 minutes the cron looks at a few of the artists people follow (the ones checked longest ago, each at most
   once every 20 hours) on Apple Music's keyless lookup, and remembers each artist's albums, EPs and singles in D1.
   The first look at an artist only takes note of what is already out. After that, a release that appears and is out
   (within the last 14 days), or an announced one whose day arrives, is "new": it is queued for everyone who follows
   that artist and sent as a Web Push notification to the devices they turned notifications on for, if they chose
   that kind (Albums & EPs, Singles, or both). Announced releases are kept too, so the app can show their date.
   Push is signed with a VAPID key this Worker makes once and keeps in KV (vapid), and each message is encrypted for
   its device (RFC 8291, aes128gcm). It sends Apple and the push service nothing but artist ids and the message.
   Routes (signed-in account, /acct/nm...):
   GET    /acct/nm          -> {key, prefs:{alb,sgl}, unseen, rel:[{m,c,t,k,d,i,u}], up:[...]}  out in the last 45 days / announced
   PUT    /acct/nm/follow   {list:[{m: Apple artist id, n: name}]}  -> the artists to watch (replaces the list)
   PUT    /acct/nm/prefs    {alb, sgl}                              -> what to be notified about
   POST   /acct/nm/sub      {endpoint, keys:{p256dh, auth}}         -> this device's push subscription
   DELETE /acct/nm/sub      {endpoint}                              -> forget it
   POST   /acct/nm/seen     {n}                                     -> how many new releases are still unopened (the icon badge)
   POST   /acct/nm/test                                             -> a test notification to your devices */
const NM_CALLS = 30, NM_BATCH = 12, NM_EVERY = 20 * 3600 * 1000, NM_NEW = 14 * 86400 * 1000, NM_KEEP = 45 * 86400 * 1000, NM_GAP = 1200;
const NM_FOLLOW_MAX = 1500, NM_PUSH_MAX = 30, NM_DZ_GAP = 250, NM_KC = 4;
const APP_URL = 'https://frostie4life9.github.io/playback/';
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const NM_SKIP = /\b(remix(es|ed)?|instrumentals?|karaoke|acapellas?|a cappella)\b|[\(\[]\s*live\b|\s[-–—]\s*live\b|\blive (at|in|from|on)\b|\bremaster(ed)?\b/i;
let nmReady = false;
async function nmInit(env) {
  if (nmReady) return;
  await env.CATALOG.batch([
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_follow (uid TEXT NOT NULL, amid TEXT NOT NULL, PRIMARY KEY (uid, amid))'),
    env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS nm_follow_a ON nm_follow (amid)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_artist (amid TEXT PRIMARY KEY, name TEXT, checked INTEGER NOT NULL DEFAULT 0, base INTEGER NOT NULL DEFAULT 0)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_rel (amid TEXT NOT NULL, cid TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL, day TEXT NOT NULL, img TEXT, url TEXT, seen INTEGER NOT NULL, out INTEGER NOT NULL, PRIMARY KEY (amid, cid))'),
    env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS nm_rel_day ON nm_rel (day)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_pref (uid TEXT PRIMARY KEY, alb INTEGER NOT NULL DEFAULT 1, sgl INTEGER NOT NULL DEFAULT 0, unseen INTEGER NOT NULL DEFAULT 0)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_sub (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, made INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0)'),
    env.CATALOG.prepare('CREATE INDEX IF NOT EXISTS nm_sub_u ON nm_sub (uid)'),
    env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_q (uid TEXT NOT NULL, amid TEXT NOT NULL, cid TEXT NOT NULL, artist TEXT, title TEXT, kind TEXT, day TEXT, soon INTEGER, t INTEGER NOT NULL, PRIMARY KEY (uid, cid))')
  ]);
  try { await env.CATALOG.prepare('ALTER TABLE nm_artist ADD COLUMN sp TEXT').run(); } catch (e) { /* already there */ }
  try { await env.CATALOG.prepare('ALTER TABLE nm_artist ADD COLUMN dz TEXT').run(); } catch (e) { /* already there */ }
  try { await env.CATALOG.prepare('ALTER TABLE nm_rel ADD COLUMN kc INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* already there */ }   /* 1 once the kind was worked out from the tracklist (version 29) */
  /* version 28: guest spots. The artist's MusicBrainz id (from the app), when its guest songs were last read, and whether that first read is done */
  for (const c of ['mb TEXT', 'gchk INTEGER NOT NULL DEFAULT 0', 'gbase INTEGER NOT NULL DEFAULT 0', 'cmp INTEGER NOT NULL DEFAULT 0']) { try { await env.CATALOG.prepare('ALTER TABLE nm_artist ADD COLUMN ' + c).run(); } catch (e) { /* already there */ } }
  try { await env.CATALOG.prepare('ALTER TABLE nm_pref ADD COLUMN gs INTEGER NOT NULL DEFAULT 0').run(); } catch (e) { /* already there */ }   /* push for guest spots: off unless chosen */
  try { await env.CATALOG.prepare('ALTER TABLE nm_q ADD COLUMN sub TEXT').run(); } catch (e) { /* already there */ }
  await env.CATALOG.prepare('CREATE TABLE IF NOT EXISTS nm_gs (amid TEXT NOT NULL, cid TEXT NOT NULL, title TEXT NOT NULL, rel TEXT, w TEXT, day TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (amid, cid))').run();   /* the artist's Deezer id, or '-' when there is none (version 27) */   /* the artist's Spotify id, or '-' when there is none (2026.12.04-m) */
  nmReady = true;
}
const nmToday = () => new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10);   /* the newest day anywhere: a release Spotify lists for that day is out somewhere, so it counts as out */
const b64uEnc = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const utf8 = s => new TextEncoder().encode(s);
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
/* the VAPID key pair, made once and kept in KV */
let vapidCache = null;
async function vapid(env) {
  if (vapidCache) return vapidCache;
  let v = await getJSON(env, 'vapid');
  if (!v || !v.jwk || !v.pub) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    v = { jwk: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: b64uEnc(await crypto.subtle.exportKey('raw', kp.publicKey)) };
    await env.STATE.put('vapid', JSON.stringify(v));
  }
  vapidCache = { pub: v.pub, key: await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) };
  return vapidCache;
}
async function vapidAuth(v, endpoint) {
  const aud = new URL(endpoint).origin;
  const head = b64uEnc(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64uEnc(utf8(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP_URL })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.key, utf8(head + '.' + body));
  return 'vapid t=' + head + '.' + body + '.' + b64uEnc(sig) + ', k=' + v.pub;
}
/* RFC 8291: the message encrypted for one device (one aes128gcm record) */
async function pushEncrypt(p256dh, authSecret, text) {
  const ua = b64u(p256dh), auth = b64u(authSecret);
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, kp.privateKey, 256));
  const prkKey = await hmac(auth, secret);
  const ikm = await hmac(prkKey, cat(utf8('WebPush: info\0'), ua, as, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(utf8('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(utf8('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(utf8(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);   /* record size 4096 */
  return cat(salt, rs, new Uint8Array([as.length]), as, ct);
}
/* one push to one device: true sent, false gone (the subscription is removed), null try later */
async function pushSend(env, v, sub, msg) {
  let r;
  try {
    r = await fetch(sub.endpoint, { method: 'POST', headers: { authorization: await vapidAuth(v, sub.endpoint), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'normal' }, body: await pushEncrypt(sub.p256dh, sub.auth, JSON.stringify(msg)) });
  } catch (e) { return null; }
  if (r.status === 404 || r.status === 410) { await env.CATALOG.prepare('DELETE FROM nm_sub WHERE endpoint = ?1').bind(sub.endpoint).run(); return false; }
  if (!r.ok) {
    const t = (await r.text().catch(() => '')).slice(0, 200);
    console.log('push ' + r.status + ' ' + new URL(sub.endpoint).host + ' ' + t);
    await env.CATALOG.prepare('UPDATE nm_sub SET fails = fails + 1 WHERE endpoint = ?1').bind(sub.endpoint).run();
    if (r.status === 400 || r.status === 403) await env.CATALOG.prepare('DELETE FROM nm_sub WHERE endpoint = ?1 AND fails >= 5').bind(sub.endpoint).run();
    return null;
  }
  if (sub.fails) await env.CATALOG.prepare('UPDATE nm_sub SET fails = 0 WHERE endpoint = ?1').bind(sub.endpoint).run();
  return true;
}
const KIND_NAME = { a: 'album', e: 'EP', s: 'single' };
/* a notification both ways: iOS 18.4+ can show it on its own (Declarative Web Push), and the app's service worker shows the same thing */
function nmMsg(items, badge) {
  let title, body;
  const one = items[0];
  if (items.length === 1) {
    title = one.artist || 'New music';
    body = one.kind === 'g' ? 'Guest spot: ' + one.title + (one.sub ? ' (' + one.sub + ')' : '') : (one.soon ? 'Out today: ' : 'New ' + KIND_NAME[one.kind] + ': ') + one.title;
  } else {
    const arts = [...new Set(items.map(x => x.artist).filter(Boolean))];
    const word = items.every(x => x.kind === 'g') ? ' new guest spots' : ' new releases';
    title = arts.length === 1 ? arts[0] + ': ' + items.length + word : items.length + word + ' from your artists';
    body = items.slice(0, 4).map(x => (arts.length === 1 ? '' : x.artist + ' – ') + x.title).join('\n') + (items.length > 4 ? '\n+' + (items.length - 4) + ' more' : '');
  }
  const navigate = APP_URL + '?nm=' + encodeURIComponent(items.length === 1 ? one.cid : 'all');
  return { web_push: 8030, notification: { title: title.slice(0, 120), body: body.slice(0, 400), navigate, tag: 'nm-' + (items.length === 1 ? one.cid : 'all'), app_badge: String(Math.min(99, badge)) } };
}
async function nmSendQueue(env, budget) {
  if (budget <= 0) return;
  const uids = (await env.CATALOG.prepare('SELECT uid FROM nm_q GROUP BY uid ORDER BY MIN(t) LIMIT 20').all()).results || [];
  if (!uids.length) return;
  const v = await vapid(env);
  for (const { uid } of uids) {
    const items = (await env.CATALOG.prepare('SELECT * FROM nm_q WHERE uid = ?1 ORDER BY t').bind(uid).all()).results || [];
    const pref = (await env.CATALOG.prepare('SELECT alb, sgl, gs, unseen FROM nm_pref WHERE uid = ?1').bind(uid).first()) || { alb: 1, sgl: 0, gs: 0, unseen: 0 };
    const want = items.filter(x => x.kind === 'g' ? pref.gs : x.kind === 's' ? pref.sgl : pref.alb);
    const subs = want.length ? ((await env.CATALOG.prepare('SELECT * FROM nm_sub WHERE uid = ?1 LIMIT 6').bind(uid).all()).results || []) : [];
    if (subs.length > budget) break;   /* the rest go next time */
    if (want.length) {
      const badge = (pref.unseen || 0) + want.length;
      await env.CATALOG.prepare('INSERT INTO nm_pref (uid, unseen) VALUES (?1, ?2) ON CONFLICT(uid) DO UPDATE SET unseen = ?2').bind(uid, badge).run();
      const msg = nmMsg(want, badge);
      for (const s of subs) { budget--; await pushSend(env, v, s, msg); }
    }
    await env.CATALOG.prepare('DELETE FROM nm_q WHERE uid = ?1 AND t <= ?2').bind(uid, items.length ? items[items.length - 1].t : 0).run();
  }
}
function nmParse(res, amid) {
  const out = [];
  for (const c of res) {
    if (!c || c.wrapperType !== 'collection' || !c.collectionId || String(c.artistId) !== String(amid)) continue;
    let name = String(c.collectionName || ''); const when = Date.parse(c.releaseDate || '');
    if (!name || !when || NM_SKIP.test(name)) continue;
    const kind = /\s-\s(single)$/i.test(name) ? 's' : /\s-\sEP$/i.test(name) ? 'e' : 'a';
    name = name.replace(/\s-\s(single|EP)$/i, '').trim();
    out.push({ cid: String(c.collectionId), title: name.slice(0, 200), kind, day: new Date(when).toISOString().slice(0, 10),
      img: String(c.artworkUrl100 || '').replace(/\/\d+x\d+bb\.(jpg|png)$/, '/300x300bb.$1').slice(0, 300), url: /^https:\/\//.test(c.collectionViewUrl || '') ? String(c.collectionViewUrl).slice(0, 300) : '' });
  }
  return out;
}
/* Apple's keyless lookup refuses Cloudflare's servers (403), so the server reads Spotify with the owner's sign-in instead (2026.12.04-m).
   An artist is followed by 'sp:<Spotify id>' when the app knows it, else by Apple id + name, found on Spotify by name once and kept. */
async function nmSpToken(env) {
  const auth = await getJSON(env, SP_AUTH);
  if (!auth) return null;
  if (auth.at && Date.now() < (auth.exp || 0) - 60000) return auth.at;
  const meta = (await getJSON(env, SP_META)) || {};
  if (meta.err === 'reconnect') return null;
  if (meta.cronAt && Date.now() - meta.cronAt < 3 * 3600 * 1000) return null;   /* the hourly check renews it; never two refreshes at once */
  const t = await spRefresh(env, auth);
  return t.err ? null : t.at;
}
const spDay = x => x.release_date_precision === 'day' ? String(x.release_date) : x.release_date_precision === 'month' ? x.release_date + '-01' : String(x.release_date || '').slice(0, 4) + '-01-01';
async function nmSpotify(env, at, a) {
  let calls = 0, sp = /^sp:/.test(a.amid) ? a.amid.slice(3) : a.sp || '';
  const get = async p => { calls++; const r = await fetch('https://api.spotify.com/v1/' + p, { headers: { authorization: 'Bearer ' + at } }); if (r.status === 429 || r.status === 401 || r.status === 403) return { stop: 'http ' + r.status, wait: r.status === 429 ? +(r.headers.get('retry-after') || 0) : 0, why: r.status === 429 ? (await r.text().catch(() => '')).slice(0, 120) : '' }; if (!r.ok) return { bad: r.status }; return { j: await r.json() }; };
  if (sp === '-') return { calls };
  if (!sp) {
    if (!a.name) return { calls };
    const s = await get('search?' + new URLSearchParams({ type: 'artist', q: a.name, limit: '5', market: 'US' }));
    if (s.stop) return { calls, stop: s.stop, wait: s.wait, why: s.why };
    const norm = x => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
    const hit = s.j && ((s.j.artists || {}).items || []).find(x => x && norm(x.name) === norm(a.name));
    sp = hit ? hit.id : '-';
    await env.CATALOG.prepare('UPDATE nm_artist SET sp = ?2 WHERE amid = ?1').bind(a.amid, sp).run();
    if (sp === '-') return { calls };
  }
  const rels = [];
  for (const g of ['album', 'single']) {
    const r = await get('artists/' + sp + '/albums?' + new URLSearchParams({ include_groups: g, market: 'US', limit: '10' }));
    if (r.stop) return { calls, stop: r.stop, wait: r.wait, why: r.why };
    if (!r.j) return { calls };
    for (const x of r.j.items || []) {
      if (!x || !x.id || !x.name || NM_SKIP.test(x.name)) continue;
      const kind = x.album_type === 'album' ? 'a' : (x.total_tracks || 0) >= 4 ? 'e' : 's';
      const img = ((x.images || []).find(i => i.width && i.width <= 320) || (x.images || [])[0] || {}).url || '';
      rels.push({ cid: x.id, title: String(x.name).slice(0, 200), kind, day: spDay(x), img: String(img).slice(0, 300), url: (x.external_urls && x.external_urls.spotify || '').slice(0, 300) });
    }
  }
  return { calls, rels, src: 'sp' };
}
/* Version 27: Spotify's catalog calls hit the developer account's quota (429 on the first call of every run from Dec 5 01:30 UTC,
   so the count sat at 29), and that quota is shared with the app's own Spotify features. Deezer's public catalog needs no sign-in
   and no key, so the server reads it instead: one search per artist (kept in nm_artist.dz), then one call for its releases.
   Spotify stays as the fallback when Deezer can't answer, and a Spotify 429 now waits out its Retry-After (KV nm-sp-wait). */
async function nmDeezer(env, a) {
  let calls = 0, dz = a.dz || '';
  const get = async p => {
    calls++;
    const r = await fetch('https://api.deezer.com/' + p, { headers: { accept: 'application/json' } });
    if (r.status === 429 || r.status >= 500 || r.status === 403) return { stop: 'deezer http ' + r.status };
    if (!r.ok) return { bad: r.status };
    const j = await r.json().catch(() => null);
    if (!j) return { stop: 'deezer not json' };
    if (j.error) return j.error.code === 4 || j.error.code === 700 ? { stop: 'deezer ' + j.error.code + ' ' + j.error.message } : { bad: j.error.code };
    return { j };
  };
  if (dz === '-') return { calls, none: true };
  if (!dz) {
    if (!a.name) return { calls };
    const s = await get('search/artist?' + new URLSearchParams({ q: a.name, limit: '10' }));
    if (s.stop) return { calls, stop: s.stop };
    if (!s.j) return { calls };
    const norm = x => String(x || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
    const hits = (s.j.data || []).filter(x => x && x.id && norm(x.name) === norm(a.name)).sort((p, q) => (q.nb_fan || 0) - (p.nb_fan || 0));
    dz = hits.length ? String(hits[0].id) : '-';
    await env.CATALOG.prepare('UPDATE nm_artist SET dz = ?2 WHERE amid = ?1').bind(a.amid, dz).run();
    if (dz === '-') { console.log('nm: no Deezer match for ' + a.name); return { calls, none: true }; }
    await new Promise(r => setTimeout(r, NM_DZ_GAP));
  }
  const r = await get('artist/' + dz + '/albums?limit=100');
  if (r.stop) return { calls, stop: r.stop };
  if (!r.j) return { calls };
  const rels = [];
  for (const x of r.j.data || []) {
    if (!x || !x.id || !x.title || !/^\d{4}-\d\d-\d\d$/.test(x.release_date || '') || NM_SKIP.test(x.title)) continue;
    const kind = x.record_type === 'album' ? 'a' : x.record_type === 'ep' ? 'e' : x.record_type === 'single' ? 's' : '';
    if (!kind) continue;   /* compilations */
    rels.push({ cid: 'dz:' + x.id, title: String(x.title).slice(0, 200), kind, day: x.release_date, img: /\/cover\/\//.test(x.cover_medium || '') ? '' : String(x.cover_medium || '').slice(0, 300), url: /^https:\/\//.test(x.link || '') ? String(x.link).slice(0, 300) : '' });
  }
  rels.sort((p, q) => p.day < q.day ? 1 : p.day > q.day ? -1 : 0);
  const out = rels.slice(0, 24);
  /* Version 29: Deezer's own single/EP/album label is sometimes wrong (an extended single filed as an album), so a recent or announced
     release gets its kind from its tracklist the way the stores define it: up to 3 songs under 30 minutes is a single, up to 6 under
     30 minutes an EP, anything longer an album. Each release is looked at once (nm_rel.kc), at most NM_KC a run per artist. */
  const recent = new Date(Date.now() - 45 * 86400 * 1000).toISOString().slice(0, 10);
  const done = new Set(((await env.CATALOG.prepare('SELECT cid FROM nm_rel WHERE amid = ?1 AND kc = 1').bind(a.amid).all()).results || []).map(x => x.cid));
  let looked = 0;
  for (const x of out) {
    if (x.day < recent || done.has(x.cid) || looked >= NM_KC) continue;
    looked++;
    await new Promise(r => setTimeout(r, NM_DZ_GAP));
    const d = await get('album/' + x.cid.slice(3));
    if (d.stop) break;
    if (!d.j || !d.j.nb_tracks) continue;
    const n = +d.j.nb_tracks, len = +(d.j.duration || 0);
    x.kind = n <= 3 && len < 1800 ? 's' : n <= 6 && len < 1800 ? 'e' : 'a';
    x.kc = 1;
  }
  return { calls, rels: out, src: 'dz' };
}
/* one cron step: look at a few artists, queue what is new, send what is queued */
/* GUEST SPOTS (version 28). For artists the app has a MusicBrainz id for, a few per run (each about once a day): MusicBrainz's
   recording search for songs credited to them that first came out in the last 30 days, kept only when every release they're on
   belongs to someone else (a feature, a song on a various-artists record) and isn't a live, remix or DJ-mix release. The first
   read of an artist is a baseline (no alerts); after that a new guest song queues a 'g' alert, sent only to people who chose
   Guest spots. One request each, about a second apart, as MusicBrainz asks. */
const NM_GS_BATCH = 3, NM_GS_SEC = /^(Live|Remix|DJ-mix|Karaoke|Interview|Spokenword|Audiobook)$/;
async function nmGuests(env, now) {
  const arts = (await env.CATALOG.prepare("SELECT a.amid, a.name, a.mb, a.gbase FROM nm_artist a WHERE a.mb IS NOT NULL AND a.mb != '' AND a.gchk < ?1 AND EXISTS (SELECT 1 FROM nm_follow f WHERE f.amid = a.amid) ORDER BY a.gchk LIMIT ?2").bind(now - NM_EVERY, NM_GS_BATCH).all()).results || [];
  let calls = 0;
  const cut = new Date(now - 30 * 86400 * 1000).toISOString().slice(0, 10), fresh = new Date(now - NM_NEW).toISOString().slice(0, 10);
  for (const a of arts) {
    if (calls) await new Promise(r => setTimeout(r, 1100));
    const q = 'arid:' + a.mb + ' AND firstreleasedate:[' + cut + ' TO *]';
    let r; calls++;
    try { r = await fetch('https://musicbrainz.org/ws/2/recording?' + new URLSearchParams({ query: q, limit: '50', fmt: 'json' }), { headers: { 'user-agent': 'PlaybackApp/1.0 (+https://frostie4life9.github.io/playback/)', accept: 'application/json' } }); }
    catch (e) { console.log('nm guests: MusicBrainz unreachable'); break; }
    if (r.status === 503 || r.status === 429) { console.log('nm guests: MusicBrainz busy (' + r.status + ')'); break; }
    if (!r.ok) { await env.CATALOG.prepare('UPDATE nm_artist SET gchk = ?2 WHERE amid = ?1').bind(a.amid, now).run(); continue; }
    let j; try { j = await r.json(); } catch (e) { j = {}; }
    const rows = [];
    for (const rec of j.recordings || []) {
      const day = String(rec['first-release-date'] || ''), title = String(rec.title || '').trim();
      if (!rec.id || !title || day < cut || NM_SKIP.test(title) || rec.video) continue;
      const credit = rec['artist-credit'] || []; if (!credit.some(x => x.artist && x.artist.id === a.mb)) continue;
      const rels = (rec.releases || []).filter(x => (!x.status || /^(Official|Promotion)$/i.test(x.status)) && !((x['release-group'] || {})['secondary-types'] || []).some(t => NM_GS_SEC.test(t)));
      if (!rels.length) continue;
      /* a release lists its own credit only when it differs from the song's; none means the release is the song's artists' own */
      const guest = rels.every(x => Array.isArray(x['artist-credit']) && x['artist-credit'].length && !x['artist-credit'].some(c => c.artist && c.artist.id === a.mb));
      if (!guest) continue;
      const first = rels.slice().sort((p, q) => String(p.date || '9').localeCompare(String(q.date || '9')))[0];
      const w = credit.filter(x => !(x.artist && x.artist.id === a.mb)).map(x => x.name || (x.artist && x.artist.name) || '').filter(Boolean).join(', ');
      rows.push({ cid: 'gs:' + rec.id, title: title.slice(0, 200), rel: String(first.title || '').slice(0, 200), w: w.slice(0, 200), day });
    }
    const have = new Set(((await env.CATALOG.prepare('SELECT cid FROM nm_gs WHERE amid = ?1').bind(a.amid).all()).results || []).map(x => x.cid));
    const st = [], events = [], titles = new Set();
    for (const x of rows) {
      if (have.has(x.cid)) continue; have.add(x.cid);
      st.push(env.CATALOG.prepare('INSERT OR IGNORE INTO nm_gs (amid, cid, title, rel, w, day, seen) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(a.amid, x.cid, x.title, x.rel, x.w, x.day, now));
      const k = x.title.toLowerCase(); if (a.gbase && x.day >= fresh && !titles.has(k)) { titles.add(k); events.push(x); }
    }
    st.push(env.CATALOG.prepare('UPDATE nm_artist SET gchk = ?2, gbase = 1 WHERE amid = ?1').bind(a.amid, now));
    if (events.length) {
      const fol = (await env.CATALOG.prepare('SELECT uid FROM nm_follow WHERE amid = ?1').bind(a.amid).all()).results || [];
      for (const f of fol) for (const e of events.slice(0, 5))
        st.push(env.CATALOG.prepare('INSERT OR IGNORE INTO nm_q (uid, amid, cid, artist, title, kind, day, soon, t, sub) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9)').bind(f.uid, a.amid, e.cid, String(a.name || '').slice(0, 120), e.title, 'g', e.day, now, (e.w ? 'with ' + e.w + ', ' : '') + 'on ' + e.rel));
      console.log('guest spots ' + a.amid + ': ' + events.map(e => e.title).join(' | '));
    }
    for (let i = 0; i < st.length; i += 50) await env.CATALOG.batch(st.slice(i, i + 50));
  }
  return calls;
}
async function nmRun(env) {
  if (!env.CATALOG) return;
  await acctInit(env); await nmInit(env);
  const now = Date.now(), today = nmToday(), fresh = new Date(now - NM_NEW - 7 * 3600 * 1000).toISOString().slice(0, 10);
  const arts = (await env.CATALOG.prepare('SELECT a.amid, a.name, a.base, a.sp, a.dz FROM nm_artist a WHERE a.checked < ?1 AND a.cmp = 0 AND EXISTS (SELECT 1 FROM nm_follow f WHERE f.amid = a.amid) ORDER BY a.checked LIMIT ?2').bind(now - NM_EVERY, NM_BATCH).all()).results || [];
  let calls = 0, spCalls = 0, dzOff = false, at;
  let spWait = arts.length ? +((await env.STATE.get('nm-sp-wait')) || 0) : 0;
  const spOK = async () => { if (Date.now() < spWait) return null; if (at === undefined) { at = await nmSpToken(env); if (!at) console.log('nm: no Spotify token this run'); } return at; };
  for (const a of arts) {
    if (calls) await new Promise(r => setTimeout(r, dzOff ? NM_GAP : NM_DZ_GAP));
    if (calls > NM_CALLS) break;
    let rels, artistName = a.name || '', src = 'dz', wasDz = !!a.dz;
    try {
      let got = dzOff ? { calls: 0, stop: 'off' } : await nmDeezer(env, a);
      calls += got.calls;
      if (got.stop && !dzOff) { console.log('nm: ' + got.stop + ', trying Spotify'); dzOff = true; }
      if (got.stop && wasDz && a.dz !== '-') break;   /* its releases are kept under Deezer ids; Spotify ones would all look new */
      if (got.stop || got.none) {
        const tok = await spOK();
        if (!tok && got.none) { await env.CATALOG.prepare('UPDATE nm_artist SET checked = ?2, base = 1 WHERE amid = ?1').bind(a.amid, now).run(); continue; }   /* not on Deezer, Spotify resting: try again tomorrow, never block the queue */
        if (!tok) { console.log('nm: Spotify waiting until ' + new Date(spWait).toISOString()); break; }
        const none = got.none;
        got = await nmSpotify(env, tok, a); calls += got.calls; spCalls += got.calls; src = 'sp';
        if (got.stop) {
          console.log('spotify ' + got.stop + ' after ' + spCalls + (got.wait ? ', retry after ' + got.wait + ' s' : '') + (got.why ? ' ' + got.why : ''));
          if (/429/.test(got.stop)) { spWait = Date.now() + Math.min(got.wait || 3600, 86400) * 1000; await env.STATE.put('nm-sp-wait', String(spWait)); }
          else spWait = Date.now() + 3600 * 1000;   /* this run only */
          if (none) { await env.CATALOG.prepare('UPDATE nm_artist SET checked = ?2, base = 1 WHERE amid = ?1').bind(a.amid, now).run(); continue; }
          break;
        }
      }
      if (!got.rels) { await env.CATALOG.prepare('UPDATE nm_artist SET checked = ?2, base = 1 WHERE amid = ?1').bind(a.amid, now).run(); continue; }
      rels = got.rels; artistName = got.name || artistName; src = got.src || src;
    } catch (e) { console.log('nm ' + a.amid + ' ' + (e && e.message)); break; }
    /* the first Deezer look at an artist Spotify had already read is a new baseline: its releases carry new ids, so none of them alert */
    const fromSp = src === 'dz' && !wasDz && a.base;
    if (fromSp) await env.CATALOG.prepare("DELETE FROM nm_rel WHERE amid = ?1 AND cid NOT LIKE 'dz:%'").bind(a.amid).run();
    if (fromSp) a.base = 0;
    const have = new Map(((await env.CATALOG.prepare('SELECT cid, day, out, kind, img FROM nm_rel WHERE amid = ?1').bind(a.amid).all()).results || []).map(x => [x.cid, x]));
    const st = [], events = [];
    for (const x of rels) {
      const h = have.get(x.cid), isOut = x.day <= today;
      if (h && x.kc) st.push(env.CATALOG.prepare('UPDATE nm_rel SET kind = ?3, kc = 1 WHERE amid = ?1 AND cid = ?2').bind(a.amid, x.cid, x.kind));   /* its kind, worked out from the tracklist */
      if (!h) {
        st.push(env.CATALOG.prepare('INSERT OR IGNORE INTO nm_rel (amid, cid, title, kind, day, img, url, seen, out, kc) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(a.amid, x.cid, x.title, x.kind, x.day, x.img, x.url, now, isOut ? 1 : 0, x.kc ? 1 : 0));
        if (a.base && isOut && x.day >= fresh) events.push(Object.assign({ soon: 0 }, x));
      } else if (!h.out && isOut) {
        st.push(env.CATALOG.prepare('UPDATE nm_rel SET out = 1, day = ?3, title = ?4, img = ?5, url = ?6 WHERE amid = ?1 AND cid = ?2').bind(a.amid, x.cid, x.day, x.title, x.img, x.url));
        if (a.base && x.day >= fresh) events.push(Object.assign({ soon: 1 }, x));
      } else if (h.day !== x.day) st.push(env.CATALOG.prepare('UPDATE nm_rel SET day = ?3 WHERE amid = ?1 AND cid = ?2').bind(a.amid, x.cid, x.day));
      if (h && !isOut && x.img && x.img !== h.img) st.push(env.CATALOG.prepare('UPDATE nm_rel SET img = ?3 WHERE amid = ?1 AND cid = ?2').bind(a.amid, x.cid, x.img));   /* v35: an announced record often has no cover yet when it is first seen; take it once the store has one */
    }
    st.push(env.CATALOG.prepare('UPDATE nm_artist SET checked = ?2, base = 1, name = ?3 WHERE amid = ?1').bind(a.amid, now, String(artistName).slice(0, 120)));
    { const t = new Set(); for (let i = events.length - 1; i >= 0; i--) { const k = events[i].kind + '|' + events[i].title.toLowerCase(); if (t.has(k)) events.splice(i, 1); else t.add(k); } }   /* Apple sometimes lists the same single twice */
    if (events.length) {
      const fol = (await env.CATALOG.prepare('SELECT uid FROM nm_follow WHERE amid = ?1').bind(a.amid).all()).results || [];
      for (const f of fol) for (const e of events.slice(0, 10))
        st.push(env.CATALOG.prepare('INSERT OR IGNORE INTO nm_q (uid, amid, cid, artist, title, kind, day, soon, t) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)').bind(f.uid, a.amid, e.cid, String(artistName).slice(0, 120), e.title, e.kind, e.day, e.soon, now));
      console.log('new music ' + a.amid + ': ' + events.map(e => e.title).join(' | '));
    }
    for (let i = 0; i < st.length; i += 50) await env.CATALOG.batch(st.slice(i, i + 50));
  }
  if (calls <= 40) { try { calls += await nmGuests(env, now); } catch (e) { console.log('nm guests ' + (e && e.message)); } }
  await nmSendQueue(env, Math.min(NM_PUSH_MAX, 46 - calls));
  /* releases nobody follows any more and old ones are dropped once a day */
  if (new Date().getUTCHours() === 10 && new Date().getUTCMinutes() < 15) {
    await env.CATALOG.prepare('DELETE FROM nm_artist WHERE NOT EXISTS (SELECT 1 FROM nm_follow f WHERE f.amid = nm_artist.amid)').run();
    await env.CATALOG.prepare('DELETE FROM nm_rel WHERE NOT EXISTS (SELECT 1 FROM nm_artist a WHERE a.amid = nm_rel.amid)').run();
    await env.CATALOG.prepare('DELETE FROM nm_gs WHERE day < ?1 OR NOT EXISTS (SELECT 1 FROM nm_artist a WHERE a.amid = nm_gs.amid)').bind(new Date(now - 120 * 86400 * 1000).toISOString().slice(0, 10)).run();
    await env.CATALOG.prepare('DELETE FROM nm_q WHERE t < ?1').bind(now - 3 * 86400 * 1000).run();
  }
}
/* the signed-in person's routes under /acct/nm */
async function nmRoute(request, env, url, me) {
  await nmInit(env);
  const path = url.pathname.slice(8), M = request.method, now = Date.now();
  if (path === '' && M === 'GET') {
    const v = await vapid(env);
    const pref = (await env.CATALOG.prepare('SELECT alb, sgl, gs, unseen FROM nm_pref WHERE uid = ?1').bind(me.uid).first()) || { alb: 1, sgl: 0, gs: 0, unseen: 0 };
    const since = new Date(now - NM_KEEP).toISOString().slice(0, 10), today = nmToday();
    const rows = (await env.CATALOG.prepare('SELECT r.amid AS m, r.cid AS c, r.title AS t, r.kind AS k, r.day AS d, r.img AS i, r.url AS u, r.out AS o, r.seen AS s FROM nm_rel r JOIN nm_follow f ON f.amid = r.amid AND f.uid = ?1 JOIN nm_artist a ON a.amid = r.amid AND a.cmp = 0 WHERE r.day >= ?2 ORDER BY r.day DESC LIMIT 300').bind(me.uid, since).all()).results || [];
    const follows = await env.CATALOG.prepare('SELECT COUNT(*) AS n, SUM(CASE WHEN a.base = 1 THEN 1 ELSE 0 END) AS done FROM nm_follow f LEFT JOIN nm_artist a ON a.amid = f.amid WHERE f.uid = ?1').bind(me.uid).first();
    const subs = await env.CATALOG.prepare('SELECT COUNT(*) AS n FROM nm_sub WHERE uid = ?1').bind(me.uid).first('n');
    const gsSince = new Date(now - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const gs = (await env.CATALOG.prepare('SELECT g.amid AS m, g.cid AS c, g.title AS t, g.rel AS o, g.w AS w, g.day AS d FROM nm_gs g JOIN nm_follow f ON f.amid = g.amid AND f.uid = ?1 WHERE g.day >= ?2 ORDER BY g.day DESC LIMIT 100').bind(me.uid, gsSince).all()).results || [];
    return reply({ key: v.pub, today, prefs: { alb: !!pref.alb, sgl: !!pref.sgl, gs: !!pref.gs }, gs, unseen: pref.unseen || 0, devices: subs || 0, follows: follows ? follows.n || 0 : 0, checked: follows ? follows.done || 0 : 0,
      rel: rows.filter(x => x.d <= today), up: rows.filter(x => x.d > today) });
  }
  if (path === '/follow' && M === 'PUT') {
    if (!(await rlHit(env, 'nmf:' + me.uid, 30, 3600))) return reply({ error: 'too many' }, 429);
    const { j, err } = await readBody(request, 256 * 1024); if (err) return err;
    const seen = new Set(), list = [];
    for (const x of (Array.isArray(j.list) ? j.list : [])) {
      const m = String(x && x.m || ''); if (!/^(\d{1,12}|sp:[A-Za-z0-9]{22})$/.test(m) || seen.has(m)) continue;
      const g = String(x && x.g || '').toLowerCase();
      seen.add(m); list.push({ m, n: cleanName(String(x.n || '')).slice(0, 120), c: x.c ? 1 : 0, g: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(g) ? g : '' });
      if (list.length >= NM_FOLLOW_MAX) break;
    }
    const st = [env.CATALOG.prepare('DELETE FROM nm_follow WHERE uid = ?1').bind(me.uid)];
    for (const x of list) {
      st.push(env.CATALOG.prepare('INSERT OR IGNORE INTO nm_follow (uid, amid) VALUES (?1, ?2)').bind(me.uid, x.m));
      st.push(env.CATALOG.prepare('INSERT OR IGNORE INTO nm_artist (amid, name, checked, base) VALUES (?1, ?2, 0, 0)').bind(x.m, x.n));
      /* Version 31: a classical composer (the app reads him by work) is never checked: what the stores list as new under his name
         is labels' playlist albums and reissues. His stored releases go, so nothing of his shows or alerts. */
      st.push(env.CATALOG.prepare('UPDATE nm_artist SET cmp = ?2 WHERE amid = ?1').bind(x.m, x.c));
      if (x.c) st.push(env.CATALOG.prepare('DELETE FROM nm_rel WHERE amid = ?1').bind(x.m), env.CATALOG.prepare('DELETE FROM nm_q WHERE amid = ?1').bind(x.m));
      if (x.g) st.push(env.CATALOG.prepare('UPDATE nm_artist SET mb = ?2, gbase = CASE WHEN mb IS ?2 THEN gbase ELSE 0 END WHERE amid = ?1').bind(x.m, x.g));
    }
    await env.CATALOG.batch(st);
    return reply({ ok: true, follows: list.length });
  }
  if (path === '/prefs' && M === 'PUT') {
    const { j, err } = await readBody(request); if (err) return err;
    await env.CATALOG.prepare('INSERT INTO nm_pref (uid, alb, sgl, gs) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(uid) DO UPDATE SET alb = ?2, sgl = ?3, gs = ?4').bind(me.uid, j.alb ? 1 : 0, j.sgl ? 1 : 0, j.gs ? 1 : 0).run();
    return reply({ ok: true });
  }
  if (path === '/seen' && M === 'POST') {
    const { j, err } = await readBody(request); if (err) return err;
    const n = Math.max(0, Math.min(999, parseInt(j.n, 10) || 0));
    await env.CATALOG.prepare('INSERT INTO nm_pref (uid, unseen) VALUES (?1, ?2) ON CONFLICT(uid) DO UPDATE SET unseen = ?2').bind(me.uid, n).run();
    return reply({ ok: true });
  }
  if (path === '/sub') {
    const { j, err } = await readBody(request); if (err) return err;
    let ep; try { ep = new URL(String(j.endpoint || '')); } catch (e) { return reply({ error: 'bad subscription' }, 400); }
    if (ep.protocol !== 'https:' || !PUSH_HOSTS.test(ep.hostname) || ep.href.length > 1000) return reply({ error: 'unknown push service' }, 400);
    if (M === 'DELETE') { await env.CATALOG.prepare('DELETE FROM nm_sub WHERE endpoint = ?1 AND uid = ?2').bind(ep.href, me.uid).run(); return reply({ ok: true }); }
    if (M !== 'POST') return reply({ error: 'method not allowed' }, 405);
    const k = j.keys || {};
    if (typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(k.p256dh) || !/^[A-Za-z0-9_-]{16,32}$/.test(k.auth)) return reply({ error: 'bad subscription keys' }, 400);
    const n = await env.CATALOG.prepare('SELECT COUNT(*) AS n FROM nm_sub WHERE uid = ?1 AND endpoint != ?2').bind(me.uid, ep.href).first('n');
    if (n >= 6) await env.CATALOG.prepare('DELETE FROM nm_sub WHERE endpoint = (SELECT endpoint FROM nm_sub WHERE uid = ?1 ORDER BY made LIMIT 1)').bind(me.uid).run();
    await env.CATALOG.prepare('INSERT OR REPLACE INTO nm_sub (endpoint, uid, p256dh, auth, made, fails) VALUES (?1, ?2, ?3, ?4, ?5, 0)').bind(ep.href, me.uid, k.p256dh, k.auth, now).run();
    await env.CATALOG.prepare('INSERT OR IGNORE INTO nm_pref (uid) VALUES (?1)').bind(me.uid).run();
    return reply({ ok: true });
  }
  if (path === '/test' && M === 'POST') {
    if (!(await rlHit(env, 'nmt:' + me.uid, 10, 3600))) return reply({ error: 'You sent a lot of tests just now. Try again in a while.' }, 429);
    const subs = (await env.CATALOG.prepare('SELECT * FROM nm_sub WHERE uid = ?1 LIMIT 6').bind(me.uid).all()).results || [];
    if (!subs.length) return reply({ error: 'Notifications are not on for any of your devices yet.' }, 404);
    const v = await vapid(env), msg = { web_push: 8030, notification: { title: 'Playback', body: 'Notifications are on. New music from your artists will show up here.', navigate: APP_URL, tag: 'nm-test' } };
    let sent = 0; for (const s of subs) if (await pushSend(env, v, s, msg)) sent++;
    return reply({ ok: true, sent, devices: subs.length });
  }
  return reply({ error: 'not found' }, 404);
}

export default {
  async scheduled(event, env, ctx) {
    /* the cron runs every 15 minutes (version 25): Spotify on the hour as before, new music every time */
    const at = new Date(event.scheduledTime);
    const nm = () => env.CATALOG ? nmRun(env).catch(e => console.log('nm ' + (e && e.message))) : null;
    /* version 37: the hourly renewal lands about a minute after the hour (the cron fires late), so the Spotify sign-in used to lapse
       for a minute or two every hour and catalog requests got 503 "token" until it caught up (an import looked stuck). At :45 a sign-in
       with under 20 minutes left is renewed first, so it never runs out; it's one sign-in request, not a catalog call. */
    if (at.getUTCMinutes() >= 45 && env.STATE) { ctx.waitUntil(spEarlyRenew(env).catch(() => {}).then(nm)); return; }
    if (at.getUTCMinutes() >= 15) { ctx.waitUntil(nm()); return; }
    /* on the hour the Spotify check renews the sign-in first, so the new-music step never refreshes it at the same time */
    if (env.STATE) ctx.waitUntil(spCheck(env, true, true).catch(() => {}).then(nm)); else ctx.waitUntil(nm());
    /* once a day (the 10:00 UTC check), drop saved catalog copies that have expired */
    if (env.CATALOG && new Date(event.scheduledTime).getUTCHours() === 10) ctx.waitUntil(env.CATALOG.prepare('DELETE FROM catalog WHERE exp < ?1').bind(Date.now()).run().catch(() => {}));
    if (env.CATALOG && new Date(event.scheduledTime).getUTCHours() === 10) ctx.waitUntil(env.CATALOG.prepare('DELETE FROM acct_rl WHERE exp < ?1').bind(Date.now()).run().catch(() => {}));
  },

  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!env.STATE) return reply({ error: 'missing the STATE KV binding' }, 500);
    if (!env.SECRET) return reply({ error: 'missing the SECRET variable' }, 500);

    const url = new URL(request.url);
    if (url.pathname === '/brief' && request.method === 'GET') return briefGet(env, url);   /* its own read-only key */
    if (url.pathname === '/photo' && request.method === 'GET') return photoGet(env, url);   /* signed link, no sync key */
    if (url.pathname === '/suggest' && request.method === 'POST') return sugPost(request, env);   /* open to friends, rate limited */
    if (url.pathname === '/bug' && request.method === 'POST') return bugPost(request, env);   /* open to friends, rate limited, kept in D1 */
    if (url.pathname === '/bug/mine' && request.method === 'POST') return bugMine(request, env);   /* a sender's own, by their key (version 36) */
    if (url.pathname.startsWith('/acct/')) return acct(request, env, url);   /* Google sign-in token or its own session token, never the sync key */
    const given = (request.headers.get('x-sync-key') || '').trim();
    /* the sync key, or (version 13) the signed-in owner account's token */
    if (!keyMatches(given, String(env.SECRET).trim()) && !(await ownerViaToken(env, request))) return reply({ error: 'unauthorized' }, 401);
    if (url.pathname === '/suggest') return sugOwner(request, env, url);
    if (url.pathname === '/bug') return bugOwner(request, env, url);
    if (url.pathname === '/users') return request.method === 'GET' ? usersList(env) : reply({ error: 'method not allowed' }, 405);   /* owner only: every Google account (version 15) */
    if (url.pathname === '/rating-dates') {   /* the owner's private list of rating days (kept in KV, not in the public repo) */
      if (request.method === 'GET') return new Response((await env.STATE.get('rating-dates')) || '[]', { headers: JSON_H });
      return reply({ error: 'method not allowed' }, 405);
    }
    if (url.pathname === '/apple/art') return request.method === 'GET' ? appleArtCached(env, url, 'owner') : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/api') return request.method === 'GET' ? spCatalog(env, url) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/now') return request.method === 'GET' || request.method === 'POST' ? spNow(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/lists') return request.method === 'GET' ? spLists(env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/lift') return request.method === 'POST' ? spLift(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/tidy') return request.method === 'POST' ? spTidy(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/copy') return request.method === 'POST' ? spCopy(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/save') return request.method === 'POST' ? spSave(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify/play') return request.method === 'POST' ? spPlay(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/photo') {
      if (request.method === 'PUT') return photoPut(request, env, url);
      if (request.method === 'DELETE') { const k = url.searchParams.get('k') || ''; if (!PHOTO_RE.test(k)) return reply({ error: 'bad photo key' }, 400); await env.STATE.delete('photo:' + k); return reply({ ok: true }); }
      return reply({ error: 'method not allowed' }, 405);
    }
    if (url.pathname === '/discogs/release') return request.method === 'GET' ? discogsRelease(env, url) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/discogs') return request.method === 'GET' ? discogsSearch(env, url) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/similar') return request.method === 'GET' ? similarGet(env, url, 'owner') : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/reception') return request.method === 'GET' ? receptionGet(env, url, 'owner') : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/critics') return request.method === 'GET' ? criticsGet(env, url, 'owner') : reply({ error: 'method not allowed' }, 405);
    if (url.pathname === '/spotify') return spotify(request, env, url);
    if (url.pathname === '/brief') return request.method === 'PUT' ? briefPut(request, env) : reply({ error: 'method not allowed' }, 405);
    if (url.pathname !== '/') return reply({ error: 'not found' }, 404);
    const wantGz = url.searchParams.get('gz') === '1';

    if (request.method === 'GET') {
      const st = await readStored(env);
      return st ? sendStored(st, wantGz) : new Response('null', { headers: JSON_H });
    }

    if (request.method === 'PUT') {
      const isGz = /gzip/.test(request.headers.get('content-type') || '');
      const body = await request.arrayBuffer();
      let mtime;
      if (isGz) {
        if (body.byteLength > MAX_GZ) return reply({ error: 'payload too large' }, 413);
        const b = new Uint8Array(body, 0, Math.min(2, body.byteLength));
        if (b[0] !== 0x1f || b[1] !== 0x8b) return reply({ error: 'body is not gzip' }, 400);
        mtime = Number(url.searchParams.get('mtime'));
        if (!Number.isFinite(mtime) || mtime < 0) return reply({ error: 'missing mtime' }, 400);
      } else {
        if (body.byteLength > MAX_JSON) return reply({ error: 'payload too large' }, 413);
        let parsed;
        try { parsed = JSON.parse(new TextDecoder().decode(body)); } catch (e) { return reply({ error: 'body is not valid JSON' }, 400); }
        if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.music) || !Array.isArray(parsed.screen)) {
          return reply({ error: 'not a Playback log' }, 400);
        }
        mtime = parsed.mtime || 0;
      }

      const st = await readStored(env);
      if (st) {
        const force = url.searchParams.get('force') === '1';
        const baseQ = url.searchParams.get('base'), base = Number(baseQ);
        if (!force && baseQ !== null && Number.isFinite(base) && st.mtime > base) return sendStored(st, wantGz, 409);
        if (!force && st.mtime > mtime) return sendStored(st, wantGz, 409);
        await daySnap(env, st);
        await env.STATE.put(PREV, st.buf, { metadata: { enc: st.enc, mtime: st.mtime } });
      }
      await env.STATE.put(KEYNAME, body, { metadata: { enc: isGz ? 'gzip' : 'json', mtime } });
      return reply({ ok: true, bytes: body.byteLength, mtime: mtime || null });
    }

    return reply({ error: 'method not allowed' }, 405);
  }
};
