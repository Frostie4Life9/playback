// Playback phone budget check. One command, from tools/bench:   npm i  (once)   then   npm run bench
// Runs the app at iPhone size (430x932, 3x pixels, touch, 4x CPU slowdown) in headless Chrome with a synthetic
// library and real JPEG covers, then times the album and the 7-inch single: open, rating taps, close after rating,
// and estimates graphics-layer memory while the album opens. Exits 1 if any budget in BUDGET is over.
//
// Options (env): OFFLINE=0 (skip the offline flow)  NORERUN=1 (no automatic second run of a sleeve kind whose only misses are timings)  SMOKE=1 (npm run smoke: the first album flows only, ~1 min)  DXSHELF=1 (just the deluxe shelf stack check, ~25 s; DXLOG=1 prints its measurements)  SCROLL=1 (flows: frames while scrolling the artist page down/up and an era row sideways)  RM=1 (flows with reduced motion on: lists every animation that still moves something anywhere, and what's running with an album open; the checks for motion itself, pool carry-over, color glide and the desktop spark, fail by design there)  DXLOG=1 (flows: what the open album shows before/after each Deluxe switch, and a frame log of the switch)  BOOT=1 (pages: the loader's first frame, lift, frame gaps and main-thread blocks while it's up, and whether its spin is on the compositor in Chrome; BOOTTRACE=file saves the trace)  STARTS=n (restart n times)  WARM=1 (each restart only once all cover colors and library records are done)  TDSTAT=1 (library records kept after each restart)  CHROME=/path/to/chrome   ONLY=album|single   RUNS=2 (best of N per step)   JSON=1 (machine output)
//                ONLY=desk (laptop sizes, info only; see README: DESKS, DESKCPU, DESKLITE, DESKANIM, DESKCSS)
//                ONLY=tp (Test pressing: owner label, card, Show me, answers; SHOTS=1 for out/tp-*.png)
//                ONLY=scoreshot (the artist page Album to album chart at 2/3/8/14 rated albums, phone and 1440, into out/scoreshot-*.png; info only)
//                ENGINE=webkit (Playwright WebKit, needs PLAYWRIGHT_BROWSERS_PATH; no CPU throttle there, so timings are info only)
import { chromium, webkit } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(HERE, 'out');
const ART = path.join(OUT, 'art');

// The budgets. CLAUDE.md points here; change them in one place.
export const BUDGET = {
  tapMs: 50,        // rating taps (open the card, set a score, Done): tap to the next painted frame
  closeMs: 150,     // closing after a rating: longest main-thread block from the tap until it has landed
  rateRenders: 0,   // full render() calls allowed during rating taps
  layersMB: 220,    // estimated composited-layer memory, worst moment of the album opening (was 350; ~240 after 2026.11.28-g; ~180 after -m)
};

const ENGINE = process.env.ENGINE === 'webkit' ? webkit : chromium;
const IS_WK = process.env.ENGINE === 'webkit';
const RUNS = +(process.env.RUNS || 3);
const ONLY = process.env.ONLY || '';
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));

// ---------- static server: the repo, plus generated covers under /__art/ ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = p.startsWith('/__art/') ? path.join(ART, p.slice(7)) : path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

// ---------- synthetic library: 3 artists, 8 albums x 14 songs and 6 singles each ----------
const sid = (...p) => { const s = p.join('|').toLowerCase(); let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return 'i' + x.toString(36); };
function library(base) {
  const music = [];
  let n = 0;
  const NA = process.env.BIG ? 90 : 3;   // BIG=1: about the size of Skyler's real log (~90 artists, ~2,000 releases)
  for (let a = 0; a < NA; a++) {
    const aid = sid('artist', 'bench' + a), groups = [];
    for (let g = 0; g < 8; g++) {
      const gid = 'a' + a + 'g' + g, items = [];
      for (let t = 0; t < 14; t++) items.push({ id: gid + 't' + t, title: 'Song ' + (t + 1) + ' of album ' + (g + 1) });
      groups.push({ id: gid, title: 'Album ' + (g + 1), year: String(2010 + g), kind: 'Studio album', img: base + '/__art/c' + (n++ % 24) + '.jpg', items });
    }
    for (let s = 0; s < (process.env.BIG ? 14 : 6); s++) {
      const gid = 'a' + a + 's' + s;
      groups.push({ id: gid, title: 'Single ' + (s + 1), year: String(2018 + s), kind: 'Single', img: base + '/__art/c' + (n++ % 24) + '.jpg', items: [{ id: gid + 't0', title: 'Single ' + (s + 1) }] });
    }
    if (a === 0) {   // a Deluxe (like Mercurial World: 14 + 14 deluxe songs, its own cover) and an album with features (like LONG.LIVE.A$AP)
      const dx = groups[7]; for (let t = 14; t < 28; t++) dx.items.push({ id: dx.id + 't' + t, title: 'Deluxe song ' + (t - 13), dx: true }); dx.dxImg = base + '/__art/c' + ((n++) % 24) + '.jpg';
      groups[6].items.slice(0, 9).forEach((i, k) => { i.f = ['Guest Artist ' + (k + 1)]; });
    }
    music.push({ id: aid, name: 'Bench Artist ' + (a + 1), groups });
  }
  const marks = {};
  // some history so rings, grooves and averages have something to draw
  for (const g of music[0].groups.slice(0, 4)) g.items.slice(0, 9).forEach((i, k) => { marks[i.id] = { done: true, r: 5 + (k % 5) }; });
  // album scores with rated days, so History has months, the rating year and On this day (two of them a year and two years ago today)
  { const day = (y, m, d) => { const t = new Date(); t.setFullYear(t.getFullYear() - y); t.setMonth(t.getMonth() - m); t.setDate(t.getDate() - d); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
    [[1, 0, 0, 8.5], [2, 0, 0, 7], [0, 1, 3, 9], [0, 2, 10, 6.5]].forEach(([y, m, d, r], k) => { const g = music[0].groups[k]; marks[g.id] = { r, rd: day(y, m, d) }; }); }
  if (process.env.BIG) music.slice(1).forEach((a, x) => a.groups.slice(0, 5).forEach(g => g.items.forEach((i, k) => { if ((k + x) % 3) marks[i.id] = { done: true, r: 4 + ((k * 7 + x) % 13) / 2 }; })));
  // Movies & TV: 4 shows (2 seasons of 8) and 6 films, some watched and rated
  const screen = [];
  for (let k = 0; k < 4; k++) { const id = sid('show', 'Bench Show ' + (k + 1)); screen.push({ id, type: 'show', title: 'Bench Show ' + (k + 1), year: String(2015 + k), seasons: [{ n: 1, eps: 8, total: 8 }, { n: 2, eps: 8, total: 8 }] });
    for (let e = 1; e <= 8 - k * 2; e++) marks[sid(id, 's', 1, 'e', e)] = { done: true, ...(e % 3 ? {} : { r: 6 + e % 4 }) }; }
  for (let k = 0; k < 6; k++) { const id = sid('film', 'Bench Film ' + (k + 1), String(2000 + k)); screen.push({ id, type: 'film', title: 'Bench Film ' + (k + 1), year: String(2000 + k) }); if (k % 2) marks[id] = { done: true, r: 5 + k }; }
  return { v: 1, music, screen, marks, flags: { rhAlbums: true, exSeverance: true, r10: true } };
}

async function makeCovers(browser) {
  fs.mkdirSync(ART, { recursive: true });
  if (fs.existsSync(path.join(ART, 'c23.jpg'))) return;
  const p = await browser.newPage();
  const urls = await p.evaluate(() => {
    const out = [];
    for (let i = 0; i < 24; i++) {
      const c = document.createElement('canvas'); c.width = c.height = 640; const x = c.getContext('2d');
      const h = (i * 47) % 360, g = x.createLinearGradient(0, 0, 640, 640);
      g.addColorStop(0, `hsl(${h} 70% 45%)`); g.addColorStop(1, `hsl(${(h + 80) % 360} 60% 20%)`);
      x.fillStyle = g; x.fillRect(0, 0, 640, 640);
      for (let k = 0; k < 40; k++) { x.fillStyle = `hsla(${(h + k * 13) % 360} 80% ${30 + (k % 5) * 10}% / .5)`; x.beginPath(); x.arc((k * 97) % 640, (k * 53 + i * 31) % 640, 20 + (k % 7) * 14, 0, 7); x.fill(); }
      for (let y = 0; y < 640; y += 2) { x.fillStyle = `rgba(0,0,0,${(y * i % 7) / 60})`; x.fillRect(0, y, 640, 1); }
      out.push(c.toDataURL('image/jpeg', .86));
    }
    return out;
  });
  urls.forEach((u, i) => fs.writeFileSync(path.join(ART, 'c' + i + '.jpg'), Buffer.from(u.split(',')[1], 'base64')));
  await p.close();
}

// ---------- in-page probes ----------
// Installed before the app runs: counts render(), records long tasks and frame gaps.
const PROBE = () => {
  window.__B = { long: [], frames: [], renders: 0, renderMs: 0, rec: false, rlog: [] };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) __B.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  let last = 0; const f = t => { if (__B.rec && last) __B.frames.push([t, t - last]); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  // counts full redraws of the page (renderFull; render() itself may just patch an open album)
  addEventListener('load', () => { const k = typeof window.renderFull === 'function' ? 'renderFull' : 'render', r = window[k]; if (typeof r !== 'function') return;
    window[k] = function () { const t = performance.now(); __B.renders++; if (document.querySelector('.group.sleeve.gf')) __B.rlog.push([Math.round(t), String(new Error().stack).split('\n').slice(2, 7).map(l => l.trim().replace(/\(?https?:[^)]*\/(index\.html)?/, '').replace(/\)$/, '')).join(' < ')]); try { return r.apply(this, arguments); } finally { __B.renderMs += performance.now() - t; } }; });
};

async function settle(page, ms = 4500) {
  await page.evaluate(async ms => {
    const t0 = performance.now();
    const busy = () => { try { if (typeof GFP !== 'undefined' && GFP) return true; } catch (e) {}
      return document.getAnimations().some(a => a.playState === 'running' && a.effect && isFinite(a.effect.getComputedTiming().endTime)); };
    while (performance.now() - t0 < ms) { await new Promise(r => setTimeout(r, 60)); if (!busy()) { await new Promise(r => setTimeout(r, 120)); if (!busy()) return; } }
  }, ms);
}

// Click sel, then measure: tap = until the next painted frame; block = longest task until settled; renders; worst frame.
async function step(page, sel, { wait = true, tail = 0 } = {}) {
  const r = await page.evaluate(async sel => {
    const el = typeof sel !== 'string' ? null : sel.startsWith('js:') ? { click: () => (0, eval)(sel.slice(3)) } : document.querySelector(sel);   // 'js:<code>' times a step that has no button (a hash, typing)
    if (!el) return { err: 'missing ' + sel };
    __B.long = []; __B.frames = []; __B.renders = 0; __B.renderMs = 0; __B.rec = true;
    const t0 = performance.now(); let err = null;
    const oe = e => { err = String(e.message || e).slice(0, 120); }; addEventListener('error', oe);
    el.click();
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    const tap = performance.now() - t0;
    window.__T0 = t0; window.__TAP = tap; window.__ERR = () => err;
    return { tap };
  }, sel);
  if (onTap) await onTap();
  if (r.err) return r;
  if (wait) await settle(page); else await page.waitForTimeout(450);
  if (tail) await page.waitForTimeout(tail);   // deferred work (the hero repaint after a close) counts too
  return page.evaluate(() => {
    __B.rec = false; const t0 = __T0;
    const long = __B.long.filter(([s]) => s >= t0 - 5);
    return { tasks: long.map(([s, d]) => [Math.round(s - t0), Math.round(d)]), tap: +__TAP.toFixed(1), block: +Math.max(__TAP, ...long.map(x => x[1])).toFixed(1), longN: long.length,
      renders: __B.renders, renderMs: +__B.renderMs.toFixed(1), worstFrame: +Math.max(0, ...__B.frames.map(f => f[1])).toFixed(1), err: __ERR(), why: __B.rlog.filter(x => x[0] >= t0 - 5).map(x => (Math.round(x[0] - t0)) + 'ms ' + x[1]) };
  });
}

async function layersMB(cdp, dpr) {
  const { layers } = await new Promise(res => { const h = e => { cdp.off('LayerTree.layerTreeDidChange', h); res(e); }; cdp.on('LayerTree.layerTreeDidChange', h); setTimeout(() => res({ layers: null }), 400); });
  if (!layers) return null;
  let b = 0; const big = [];
  for (const l of layers) if (process.env.LAYERS === '2' && !l.drawsContent) big.push([0, 'nodraw ' + l.width + 'x' + l.height, l.backendNodeId, l.layerId]); else if (l.drawsContent && !l.invisible) { const m = l.width * l.height * 4 * dpr * dpr; b += m; big.push([+(m / 1048576).toFixed(1), l.width + 'x' + l.height, l.backendNodeId, l.layerId]); }
  if (process.env.LAYERS) { if (process.env.LAYERS !== '2') big.sort((x, y) => y[0] - x[0]); const top = process.env.LAYERS === '2' ? big : big.slice(0, 8);
    for (const t of top) if (t[2]) try { const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: t[2] }); const { result } = await cdp.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function(){return this.nodeType===1?(this.tagName+"."+[...this.classList].join(".")).slice(0,70):"#"+this.nodeName}', returnByValue: true }); t[2] = result.value; } catch (e) {}
    for (const t of top) { try { const r = await cdp.send('LayerTree.compositingReasons', { layerId: t[3] }); t[3] = '[' + (r.compositingReasonIds || r.compositingReasons || []).join(',') + ']'; } catch (e) { t[3] = ''; } }
    console.log('  layers', (b / 1048576).toFixed(0), 'MB:', top.map(t => t.join(' ')).join(' | ')); }
  return +(b / 1048576).toFixed(0);
}

// PROF=<step> prints where the main-thread time went in that step (self time by function, and inclusive time of the app's own functions)
// PROFTAP=1: only the tap itself (stops once the frame after the tap is painted), not the background work that follows
let onTap = null;
// TRACE=<step>: where that step's three longest tasks went (style, layout, paint, parsing, script), each big style/layout pass with who
// forced it and how many elements it covered. TRACE=<step> SEL=1 adds the CSS selectors that cost the most to match;
// INV=600 lists what set off every style pass over 600 elements (which class, attribute or inline style, on what, from which line).
async function traced(name, fn) {
  const cats = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.stack']; if (process.env.SEL) cats.push('disabled-by-default-blink.debug'); if (process.env.INV) cats.push('disabled-by-default-devtools.timeline.invalidationTracking');
  await browser.startTracing(null, { categories: cats });
  const r = await fn(), all = JSON.parse((await browser.stopTracing()).toString()).traceEvents, ev = all.filter(e => e.ph === 'X' || /SelectorStats/.test(e.name));
  const main = ev.filter(e => e.name === 'RunTask' && e.dur > 30000).sort((a, b) => b.dur - a.dur).slice(0, 3);
  for (const t of main) { const inn = ev.filter(e => e !== t && e.pid === t.pid && e.tid === t.tid && e.ts >= t.ts && e.ts < t.ts + t.dur && e.dur), sum = {};
    for (const e of inn) if (/^(UpdateLayoutTree|Layout|PrePaint|Paint|Layerize|ParseHTML|FunctionCall|TimerFire|FireAnimationFrame|MinorGC|MajorGC|Decode Image|EvaluateScript|Commit)$/.test(e.name)) sum[e.name] = (sum[e.name] || 0) + e.dur / 1000;
    console.log('  TRACE ' + name + ' task ' + (t.dur / 1000).toFixed(0) + ' ms: ' + Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v.toFixed(0)).join(' | '));
    for (const e of inn.filter(e => /^(UpdateLayoutTree|Layout)$/.test(e.name) && e.dur > 8000).sort((a, b) => b.dur - a.dur).slice(0, 8)) { const d = e.args.beginData || {}, st = (d.stackTrace || []).slice(0, 4).map(f => f.functionName + ':' + f.lineNumber).join(' < ');
      console.log('    ' + e.name + ' ' + (e.dur / 1000).toFixed(0) + ' ms, ' + (e.args.elementCount != null ? e.args.elementCount + ' elements' : (d.dirtyObjects || '?') + ' of ' + (d.totalObjects || '?') + ' boxes') + (st ? '  by ' + st : '')); } }
  if (process.env.INV) { let prev = 0; for (const u of all.filter(e => e.name === 'UpdateLayoutTree' && e.ph === 'X').sort((a, b) => a.ts - b.ts)) { if (u.args.elementCount > +process.env.INV) { const m = {};
      for (const e of all) if (/StyleRecalcInvalidation|ScheduleStyleInv/.test(e.name) && e.ts > prev && e.ts < u.ts + u.dur) { const d = e.args.data, f = (d.stackTrace || [])[0] || {}; const k = [e.name.slice(0, 11), d.reason || '', d.extraData || '', (d.nodeName || '').slice(0, 60), d.changedClass || d.changedPseudo || d.changedAttribute || '', f.functionName + ':' + f.lineNumber].join(' | '); m[k] = (m[k] || 0) + 1; }
      console.log('    INV ' + (u.dur / 1000).toFixed(0) + ' ms, ' + u.args.elementCount + ' elements'); Object.entries(m).filter(([k]) => !/has\b|\| Animation|Invalidation set/.test(k)).sort((a, b) => /HTML|BODY|ASIDE|SECTION|HEADER|FIGURE/.test(b[0]) - /HTML|BODY|ASIDE|SECTION|HEADER|FIGURE/.test(a[0]) || b[1] - a[1]).slice(0, 14).forEach(([k, n]) => console.log('      ' + n + 'x ' + k)); } prev = u.ts + u.dur; } }
  if (process.env.SEL) { const m = new Map(); for (const e of ev) if (/SelectorStats/.test(e.name)) for (const t of (e.args.selector_stats || {}).selector_timings || []) { const k = t.selector, o = m.get(k) || [0, 0, 0]; o[0] += t['elapsed (us)'] || 0; o[1] += t.match_attempts || 0; o[2] += t.match_count || 0; m.set(k, o); }
    console.log([...m].sort((a, b) => b[1][0] - a[1][0]).slice(0, 25).map(([k, o]) => '    SEL ' + (o[0] / 1000).toFixed(1) + ' ms, tried ' + o[1] + ', matched ' + o[2] + '  ' + k.slice(0, 140)).join('\n')); }
  return r;
}
async function prof(cdp, name, fn) {
  if (cdp && process.env.TRACE === name) return traced(name, fn);
  if (!cdp || process.env.PROF !== name) return fn();
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  let profile = null;
  if (process.env.PROFTAP) onTap = async () => { onTap = null; profile = (await cdp.send('Profiler.stop')).profile; };
  const r = await fn(); onTap = null;
  if (!profile) profile = (await cdp.send('Profiler.stop')).profile;
  const byId = new Map(profile.nodes.map(n => [n.id, n])), self = new Map(), dt = profile.timeDeltas, par = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) par.set(c, n.id);
  const incl = new Map();
  profile.samples.forEach((id, i) => { const ms = (dt[i] || 0) / 1000; let n = byId.get(id); const k = n.callFrame.functionName || '(' + n.callFrame.url.split('/').pop() + ')';
    self.set(k, (self.get(k) || 0) + ms); const seen = new Set();
    for (let x = id; x; x = par.get(x)) { const f = byId.get(x).callFrame; if (!f.url.includes('index.html') || !f.functionName || seen.has(f.functionName)) continue; seen.add(f.functionName); incl.set(f.functionName, (incl.get(f.functionName) || 0) + ms); } });
  const top = m => [...m].filter(([k]) => !/^\((idle|program)\)$/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ' ' + v.toFixed(1)).join(' | ');
  console.log(`  PROF ${name} self: ${top(self)}\n  PROF ${name} incl: ${top(incl)}`);
  return r;
}

// ---------- one scenario ----------
const BUILD = (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/CHANGELOG\s*=\s*\[\s*\{\s*v:'([^']+)'/) || [])[1];
// kinds: album (phone jacket), single (7-inch), safe (an album on the crash-safe list: light sheet, the generic patch path)
async function scenario(browser, base, kind) {
  if (kind === 'pages') return pages(browser, base);
  if (kind === 'flows') return flows(browser, base);
  if (kind === 'stress') return stress(browser, base);
  if (kind === 'desk') return desk(browser, base);
  if (kind === 'albshot') return albShot(browser, base);
  if (kind === 'flshot') return flShot(browser, base);
  if (kind === 'scoreshot') return scoreShot(browser, base);
  if (kind === 'walk') return walk(browser, base);
  if (kind === 'yearshot') return yearShot(browser, base);
  if (kind === 'tp') return tpShot(browser, base);
  if (kind === 'sync') return syncShot(browser, base);
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: !IS_WK, hasTouch: true, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1', reducedMotion: 'no-preference' });
  const lib = library(base);
  await ctx.addInitScript(([st, sel, safe, v]) => {
    if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    if (safe) { localStorage.setItem('pb_gfsafe', JSON.stringify([safe])); localStorage.setItem('pb_gfsafev', JSON.stringify({ [safe]: v })); }
    localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1');
  }, [JSON.stringify(lib), lib.music[0].id, kind === 'safe' ? 'a0g6' : '', BUILD]);
  await ctx.addInitScript(PROBE);
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
  await page.goto(base + '/index.html', { waitUntil: 'load' });
  await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 });
  await page.waitForTimeout(1500);
  // GENERIC=1: drop the album's and 7-inch's own patchers, to check any sleeve is fast on the shared path alone
  if (process.env.GENERIC) await page.evaluate(() => { for (const k in SLEEVE) delete SLEEVE[k]; });
  const sleeve = await page.evaluate(() => typeof SLEEVE === 'object' ? Object.keys(SLEEVE).join(',') || 'generic only' : 'n/a');
  let cdp = null;
  if (!IS_WK) { cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await cdp.send('LayerTree.enable'); }

  const gid = kind === 'album' ? 'a0g5' : kind === 'safe' ? 'a0g6' : 'a0s1', song = gid + 't0';
  const tile = `.hxsl[data-g="${gid}"]`;
  const out = { kind, sleeve, steps: {} };
  const best = (k, v) => { const o = out.steps[k]; if (!o || (v.block ?? 1e9) < (o.block ?? 1e9)) out.steps[k] = v; };
  for (let run = 0; run < RUNS; run++) {
    // ensure the single isn't hidden in a folded stack
    if (!(await page.$(tile))) { await page.evaluate(() => { const s = document.querySelector('.hxstk'); if (s) s.click(); }); await page.waitForTimeout(900); }
    await page.evaluate(t => { const e = document.querySelector(t); if (e) e.scrollIntoView({ block: 'center' }); }, tile);
    await page.waitForTimeout(300);
    // open, sampling layer memory through the opening
    let lmax = 0, late = 0; const tOpen = Date.now();
    const openP = prof(cdp, 'open', () => step(page, tile));
    if (cdp) for (let i = 0; i < 6; i++) { await page.waitForTimeout(220); const m = await layersMB(cdp, 3); if (m) lmax = Math.max(lmax, m); }
    const open = await openP;
    // and on through the 5 s the phone's crash guard watches (deferred work lands after the motion)
    if (cdp) while (Date.now() - tOpen < 5500) { const m = await layersMB(cdp, 3); if (m) late = Math.max(late, m); await page.waitForTimeout(350); }
    open.layersMB = Math.max(lmax, late) || null; open.lateMB = late || null; best('open', open);
    const shot = async n => { if (process.env.SHOTS && run === 0) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, `${kind}-${n}.png`) }); } };
    await shot('1-open');
    if (process.env.SHOT2 && run === 0) { await page.evaluate(process.env.SHOT2); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, kind + '-x.png') }); }
    if (process.env.EVAL && run === 0) console.log('  EVAL', JSON.stringify(await page.evaluate(process.env.EVAL)));   // EVAL='js expression' after the album opens
    if (!(await page.$('.group.sleeve.gf'))) { out.err = 'album did not open'; break; }
    const row = `.group.sleeve.gf .track.sl-t[data-id="${song}"]`;
    best('rate:card', await prof(cdp, 'rate:card', () => step(page, row, { wait: false })));
    await shot('2-card');
    await page.waitForTimeout(300);
    // set a score the way the slider does: input then change
    const setR = await page.evaluate(async v => {
      const el = document.querySelector('.rater .rt-s'); if (!el) return { err: 'no slider' };
      __B.long = []; __B.frames = []; __B.renders = 0; __B.renderMs = 0; __B.rec = true; const t0 = performance.now();
      el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
      const tap = performance.now() - t0; await new Promise(r => setTimeout(r, 400)); __B.rec = false;
      const long = __B.long.filter(([s]) => s >= t0 - 5);
      return { tap: +tap.toFixed(1), block: +Math.max(tap, ...long.map(x => x[1])).toFixed(1), renders: __B.renders, renderMs: +__B.renderMs.toFixed(1), worstFrame: +Math.max(0, ...__B.frames.map(f => f[1])).toFixed(1) };
    }, 6 + run + (kind === 'single' ? 1.5 : 0));
    best('rate:set', setR);
    if (kind === 'single') {   // motion check: a changed score turns the 7-inch's label, with the old number riding out
      const pr = page.evaluate(() => new Promise(res => setTimeout(() => { const l = document.querySelector('.gf.s7 .s7-lab');
        res({ turning: !!l && l.getAnimations().length > 0, rot: l ? getComputedStyle(l).rotate : '', old: !!document.querySelector('.gf.s7 .s7-gh') }); }, 700)));
      const d = await prof(cdp, 'rate:done', () => step(page, '.rater [data-act="rclose"]'));
      d.spin = await pr.catch(() => null); best('rate:done', d);
      if (run > 0 && d.spin && !(d.spin.turning && d.spin.old)) out.err = 'label did not turn with the old score: ' + JSON.stringify(d.spin);
    } else best('rate:done', await prof(cdp, 'rate:done', () => step(page, '.rater [data-act="rclose"]')));
    best('close', await prof(cdp, 'close', () => step(page, '.group.sleeve.gf [data-act="gfclose"]', { tail: 1600 })));
    await page.waitForTimeout(900);   // the hero repaint deferred after a close
    await shot('4-closed');
  }
  out.errors = errors;
  await ctx.close();
  return out;
}

// Every main page once: Stats, History, Settings, Account, back to the artist, the library open and shut, another artist.
// Catches page errors anywhere in the app, and reports how long each switch takes (no budget yet, info only).
async function pages(browser, base) {
  // PERSIST=1: a persistent profile (a fresh temp folder), so storage like Cache Storage lives on disk the way it does on the phone
  const copt = { viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: !IS_WK, hasTouch: true, serviceWorkers: 'block' };
  const ctx = process.env.PERSIST ? await ENGINE.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pbench-')), { ...copt, ...(IS_WK ? {} : { executablePath: CHROME, args: ['--enable-gpu-benchmarking', '--disable-background-timer-throttling'] }) })
    : await browser.newContext(copt);
  const lib = library(base);
  if (process.env.NOTD) await ctx.addInitScript(() => { window.__NOTD = 1; });
  await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
    localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
  await ctx.addInitScript(PROBE);
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
  let cdp = null; if (!IS_WK) { cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  let boot;
  const go = async () => { await page.goto(base + '/index.html', { waitUntil: 'commit' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 30000 });
    boot = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(() => r(Math.round(performance.now())), 0)))); return {}; };
  // BOOT=1: the loader's timeline on the first start: when it was first painted and lifted, the main-thread blocks while it was up,
  // the longest gap between page frames while it was up, and (Chrome) whether its spin ran on the compositor (it keeps turning through blocks only then)
  if (process.env.BOOT) await page.addInitScript(() => { const B = window.__boot = { lt: [], gaps: [], lift: 0 }; let last = 0;
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) B.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}
    const f = t => { if (last) B.gaps.push([Math.round(last), Math.round(t - last)]); last = t; const b = document.getElementById('pbboot');
      if (b && !B.seen) B.seen = Math.round(t); if (B.seen && !b && !B.lift) B.lift = Math.round(t); if (!B.lift || t - B.lift < 300) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  if (process.env.BOOT && cdp) await browser.startTracing(page, { categories: ['devtools.timeline', 'blink.animations', 'cc', 'disabled-by-default-devtools.timeline'] });
  await prof(cdp, 'start', go);
  await page.waitForTimeout(1500);
  if (process.env.BOOT) { const B = await page.evaluate(() => { const B = window.__boot, fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime;
      const up = B.gaps.filter(g => g[0] < B.lift), lt = B.lt.filter(e => e[0] < B.lift); return { firstPaint: Math.round(fcp || 0), firstFrame: B.seen, lift: B.lift,
        worstGap: up.reduce((m, g) => Math.max(m, g[1]), 0), bigGaps: up.filter(g => g[1] > 100).map(g => g[0] + '+' + g[1]).join(' '), longTasks: lt.map(e => e[0] + '+' + e[1]).join(' '), blocked: lt.reduce((s, e) => s + e[1], 0) }; });
    if (cdp) { const buf = await browser.stopTracing(); if (process.env.BOOTTRACE) fs.writeFileSync(process.env.BOOTTRACE, buf); const ev = JSON.parse(buf.toString()).traceEvents || [];
      const an = ev.filter(e => /Animation/.test(e.name) && e.args && e.args.data && ('compositeFailed' in e.args.data || 'unsupportedProperties' in e.args.data));
      B.compositor = an.length ? an.map(e => (String(e.args.data.name || e.args.data.id || '') + ':') + (e.args.data.compositeFailed ? 'failed:' + e.args.data.compositeFailed + (e.args.data.unsupportedProperties ? '(' + e.args.data.unsupportedProperties + ')' : '') : 'yes')).slice(0, 12).join(' ') : 'no record'; if (process.env.BOOT === '2') console.log(JSON.stringify(ev.filter(e => /Animation/.test(e.name)).slice(0, 12).map(e => [e.name, e.ph, e.args]))); }
    console.log('  BOOT', JSON.stringify(B)); }
  const out = { kind: 'pages', sleeve: '-', steps: { start: { tap: boot, block: boot, renders: 0, renderMs: 0, worstFrame: 0 } } };
  const seq = [['stats', '[data-act="mmgo"][data-v="stats"]'], ['history', '[data-act="mmgo"][data-v="history"]'], ['settings', '[data-act="view"][data-v="settings"]'],
    ['account', '[data-act="view"][data-v="account"]'], ['artist', '[data-act="mmgo"][data-v="artists"]'], ['library', '[data-act="lib"]'],
    ['library scroll', "js:(()=>{const b=lxScroller();let i=0;const f=()=>{b.scrollTop=++i<=20?i*20:0;if(i<=20)requestAnimationFrame(f)};requestAnimationFrame(f)})()"],
    ['other artist', `#lx [data-id="${lib.music[1].id}"], #lx [data-sel="${lib.music[1].id}"], #lx .entry:nth-child(2), #lx .tile:not(.add):nth-of-type(2)`], ['library 2', '[data-act="lib"]'], ['back', '[data-act="lib"]'], ['all artists', '[data-act="hback"]'],
    // the newer pages and cards (Dec 1 night): each History tab, a calendar day, This week, search open and typing
    ['history again', '[data-act="mmgo"][data-v="history"]'], ['h: year', '[data-act="hpane"][data-v="year"]'], ['h: cal day', '[data-act="lcday"]'], ['h: cal day off', '[data-act="lcday"][aria-pressed="true"], [data-act="lcday"].on, [data-act="lcday"]'],
    ['h: shelves', '[data-act="hpane"][data-v="shelves"]'], ['h: crates', '[data-act="hpane"][data-v="crates"]'], ['h: insights', '[data-act="hpane"][data-v="insights"]'], ['h: log', '[data-act="hpane"][data-v="log"]'],
    ['this week', "js:location.hash='#week'"], ['week back', "js:history.replaceState(null,'',location.pathname);UI.view=null;render()"],
    ['search open', '[data-act="sqopen"]'], ['search type', "js:(()=>{const q=document.getElementById('sqq');q.value='the';q.dispatchEvent(new Event('input'));clearTimeout(SQ.t);sqDraw()})()"], ['search close', "js:sqClose()"]];
  if (process.env.LAYERS && cdp) { await cdp.send('LayerTree.enable').catch(() => {}); const nudge = () => page.evaluate(() => { scrollBy(0, (window.__ny = -(window.__ny || 1))); }); // LAYERS=1 on pages: settled layer memory on each History tab and This week (the new pieces' layers must not stay behind)
    for (const [k, js] of [['history log', "UI.view='history';UI.hp='log'"], ['history year', "UI.view='history';UI.hp='year'"], ['history shelves', "UI.view='history';UI.hp='shelves'"], ['history crates', "UI.view='history';UI.hp='crates'"], ['history insights', "UI.view='history';UI.hp='insights'"], ['this week', "UI.view='week';UI.wkOff=0"]]) {
      await page.evaluate(js => { eval(js); UI.hAnim = true; render(); scrollTo(0, 0); }, js); await page.waitForTimeout(2200); const p1 = layersMB(cdp, 3); await nudge(); console.log('  LAYERS settled', k, (await p1) + ' MB');
      await page.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight / 2)); await page.waitForTimeout(1400); const p2 = layersMB(cdp, 3); await nudge(); console.log('  LAYERS settled', k, '(scrolled)', (await p2) + ' MB'); }
    await page.evaluate(() => { UI.view = null; render(); scrollTo(0, 0); }); await page.waitForTimeout(800); }
  for (const [name, sel] of seq) {
    const r = await prof(cdp, name, () => step(page, sel));
    if (process.env.EVAL && process.env.EVALAT === name) console.log('  EVAL', JSON.stringify(await page.evaluate(process.env.EVAL)));
    if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'page-' + name.replace(/\W+/g, '-') + '.png') }); }
    out.steps[name] = r.err ? { tap: 0, block: 0, renders: 0, renderMs: 0, worstFrame: 0, err: r.err } : r;
    if (r.err) out.steps[name].skip = true;
  }
  // a second start of the same log (what every app open and every reload after a crash is)
  await page.waitForTimeout(4600);
  // STARTS=n: start again n times (records are kept per look, and looks are dealt at random each start, so it takes a few starts
  // to reach how the phone usually is); WARM=1: before each start, let every cover color be read and every record be kept
  const starts = Math.max(1, +(process.env.STARTS || 1));
  for (let k = 0; k < starts; k++) {
    if (process.env.WARM) { const w = await page.evaluate(() => new Promise(r => { const t0 = performance.now(); let calm = 0;
      const busy = () => AQ.length + AQN + ACQ.length + A3Q.length + A3N + (typeof TDR !== 'undefined' ? TDR.q.size + (TDR.busy ? 1 : 0) : 0) + (TD.job ? 1 : 0);
      const f = () => { if (performance.now() - t0 > 240000) return r('gave up after 240 s');
        if (busy()) { calm = 0; return setTimeout(f, 300); }
        for (const a of S.music) { heroPalette(a, true); heroSongs(a, true); }   /* ask for every color a record uses */
        if (busy()) return setTimeout(f, 300);
        if (++calm >= 3) return r('settled in ' + Math.round(performance.now() - t0) + ' ms');
        TD.ver = null; tdPaint(); setTimeout(f, 1500); }; f(); }));
      if (process.env.TDSTAT) console.log('  WARM', w, await page.evaluate(async () => typeof TDR === 'undefined' ? '' : 'kept on phone ' + (TDR.c ? (await TDR.c.keys()).length : 'no cache') + ' caches ' + (await caches.keys()).join(','))); }
    let again;
    await prof(cdp, 'restart', async () => { await page.goto(base + '/index.html', { waitUntil: 'commit' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 30000 });
      again = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(() => r(Math.round(performance.now())), 0)))); return {}; });
    out.steps.restart = { tap: again, block: again, renders: 0, renderMs: 0, worstFrame: 0 };
    // the library sleeves' records after that restart: kept pictures come straight back, drawn ones are worked out again (2026.11.28-o)
    const recs = await page.evaluate(() => new Promise(r => { const t0 = performance.now(), f = () => (typeof TD !== 'undefined' && TD.ver && !TD.job) ? r(Math.round(performance.now() - t0)) : performance.now() - t0 > 15000 ? r(-1) : setTimeout(f, 20); f(); }));
    out.steps['records back'] = { tap: recs, block: recs, renders: 0, renderMs: 0, worstFrame: 0 };
    if (process.env.TDSTAT) console.log('  TDSTAT start ' + (k + 2), recs + ' ms', JSON.stringify(await page.evaluate(async () => typeof TDR === 'undefined' ? {} : ({ caches: (await caches.keys()).join(','), onPhone: TDR.c ? (await TDR.c.keys()).length : 'no cache', kept: TDR.hit ? TDR.hit.size : -1, waiting: Object.values(TD.sig).filter(v => v[0] === '~').length, toPress: TDR.q.size }))));
    if (k < starts - 1) await page.waitForTimeout(1500);
  }
  // Skyler's own pages (owner mode): Movies & TV and the vinyl Collection. Network is blocked, so nothing is sent anywhere.
  await page.goto(base + '/index.html?owner=1', { waitUntil: 'load' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 30000 }); await page.waitForTimeout(1200);
  for (const [name, sel] of [['movies & tv', '[data-act="tab"][data-v="screen"]'], ['tv: films', '[data-sc="seg"][data-v="films"]'], ['tv: open film', '[data-sc="open"]'], ['tv: close', '[data-sc="close"]'],
    ['tv: box sets', '[data-sc="seg"][data-v="boxes"]'], ['tv: open show', '[data-sc="box"], [data-sc="open"]'], ['tv: episode', '[data-sc="ep"]'], ['tv: close show', '[data-sc="closebox"], [data-sc="close"]'],
    ['tv: diary', '[data-sc="seg"][data-v="diary"]'], ['tv: stats', '[data-sc="seg"][data-v="stats"]'], ['tv: people', '[data-sc="seg"][data-v="people"]'],
    ['collection', '[data-act="view"][data-v="collection"]'], ['music', '[data-act="tab"][data-v="music"], [data-act="mmgo"][data-v="artists"]']]) {
    const r = await prof(cdp, name, () => step(page, sel));
    if (process.env.SHOTS) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'page-' + name.replace(/\W+/g, '-') + '.png') });
      if (name === 'tv: people') { const df = await page.evaluate(async () => { const f = (S.screen || []).find(x => x.type === 'film'), g = S.music[0].groups[1], t = todayISO(); if (!f) return { film: false };
          const wk = f.w ? JSON.parse(JSON.stringify(f.w)) : null, mk = S.marks[g.id] ? { ...S.marks[g.id] } : null; f.w = [...(f.w || []), { id: 'dfb', d: t, r: 8, at: 'home', t: Date.now() }]; S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 9, rd: t }; touch();
          const pv = UI.view, ptab = UI.tab; UI.tab = 'music'; UI.view = 'week'; UI.wkOff = 0; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.wk-df');
          const out = { card: !!c, film: c && c.querySelector('.df-t b').textContent === f.title, album: c && c.querySelector('.df-a').dataset.g === String(g.id), line: typeof dfAlbumOn === 'function' && !!dfAlbumOn(t) };
          if (c) c.scrollIntoView({ block: 'center' }); window.__dfR = () => { f.w = wk; if (mk) S.marks[g.id] = mk; else delete S.marks[g.id]; touch(); UI.view = pv; UI.tab = ptab; render(); }; return out; }); console.log('  DOUBLE FEATURE', JSON.stringify(df));
        if (df.card) { await page.waitForTimeout(1200); await page.locator('.wk-df').screenshot({ path: path.join(OUT, 'double.png') }); } await page.evaluate(() => window.__dfR && window.__dfR()); }
      if (name === 'tv: diary') { const sb = await page.evaluate(() => { const c = document.querySelector('.sb'); if (c) c.scrollIntoView({ block: 'start' }); return c ? { stubs: c.querySelectorAll('.sb-s').length, pages: (c.querySelector('.sb-nav .pvmono') || {}).textContent || '1 page' } : null; }); console.log('  STUB BOOK', JSON.stringify(sb)); if (sb) { await page.waitForTimeout(700); await page.locator('.sb').screenshot({ path: path.join(OUT, 'stubbook.png') }); } }
      if (name === 'tv: box sets') { const nx = await page.evaluate(() => { const c = document.querySelector('.sc-nx'); if (c) c.scrollIntoView({ block: 'start' }); return c ? { cards: c.querySelectorAll('.sc-nxc').length, first: (c.querySelector('.sc-nxt .sc-k') || {}).textContent } : null; }); console.log('  NEXT EPISODE', JSON.stringify(nx));
        if (nx) { await page.waitForTimeout(600); await page.locator('.sc-nx').screenshot({ path: path.join(OUT, 'nextep.png') });
          const mv = await page.evaluate(async () => { const b = document.querySelector('.sc-nxk'), id = b.dataset.id; b.click(); await new Promise(r => setTimeout(r, 500)); const k = document.querySelector('.sc-nxt .sc-k'); return { marked: isDone(id), now: k && k.textContent }; }); console.log('  NEXT EPISODE after tap', JSON.stringify(mv)); } }
      if (name === 'tv: films') { const up = await page.evaluate(() => { const u = document.querySelector('#scs-up'); if (u) u.scrollIntoView({ block: 'start' }); return u ? { crate: !!u.querySelector('.crx.pst'), n: u.querySelectorAll('.crx-c').length } : null; }); console.log('  UP NEXT', JSON.stringify(up)); if (up) { await page.waitForTimeout(900); await page.locator('#scs-up').screenshot({ path: path.join(OUT, 'upnext.png') }); } } }
    out.steps[name] = r.err ? { tap: 0, block: 0, renders: 0, renderMs: 0, worstFrame: 0, err: r.err } : r;
  }
  out.errors = errors; await ctx.close(); return out;
}

// What the app should DO, checked end to end (not timings): a rating sticks, shows, survives close/reopen and a reload,
// Clear clears, heard toggles, Next record moves on, a 7-inch's label shows its score. Any miss is a fail.
async function flows(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: !IS_WK, hasTouch: true, serviceWorkers: 'block', ...(process.env.RM ? { reducedMotion: 'reduce' } : {}) });
  const lib = library(base);
  // RM=1: the flows run with reduced motion on, and every animation seen moving something (transform, translate, rotate, scale, position, size) is listed at the end
  if (process.env.RM) await ctx.addInitScript(() => { let M = {}; try { M = JSON.parse(sessionStorage.getItem('__rm') || '{}'); } catch (e) {} window.__rm = M; let n = 0; const P = /transform|translate|rotate|scale|^top$|^left$|^right$|^bottom$|^width$|^height$|offset/i;
    const nm = e => e ? (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [...e.classList].slice(0, 3).map(c => '.' + c).join('')) : '?';
    setInterval(() => { for (const a of document.getAnimations()) { if (a.playState !== 'running') continue; const ef = a.effect; let props = [];
      try { props = [...new Set(ef.getKeyframes().flatMap(k => Object.keys(k).filter(x => !/^(offset|easing|composite|computedOffset)$/.test(x))))]; } catch (e) {}
      const mv = props.filter(x => P.test(x)); if (!mv.length) continue; const k = (a.animationName || a.transitionProperty || 'script') + ' on ' + nm(ef.target) + ' [' + mv.join(',') + ']'; M[k] = (M[k] || 0) + 1; } if (++n % 10 === 0) try { sessionStorage.setItem('__rm', JSON.stringify(M)); } catch (e) {} }, 40); });
  await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
    localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
  let crashed = ''; page.on('crash', () => { crashed = 'the page crashed (the browser dropped it)'; }); page.on('close', () => { crashed = crashed || 'the page closed'; });
  const fails = [], ok = [];
  const load = async () => { await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 }); await page.waitForTimeout(1200); };
  const log = m => { if (process.env.STEPLOG) console.log('   .', m); };
  const click = async (sel, wait = true) => { log('click ' + sel); const f = await page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; e.click(); return true; }, sel); if (!f) return false; if (wait) await settle(page); else await page.waitForTimeout(400); return true; };
  const need = (name, cond, info) => { if (crashed) throw new Error(crashed + ' before: ' + name); (cond ? ok : fails).push(name + (cond || info === undefined ? '' : ' (' + JSON.stringify(info) + ')')); };
  const tile = g => `.hxsl[data-g="${g}"]`;
  const open = async g => { if (!(await page.$(tile(g)))) { await page.evaluate(() => { const s = document.querySelector('.hxstk'); if (s) s.click(); }); await page.waitForTimeout(900); }
    await page.evaluate(t => { const e = document.querySelector(t); if (e) e.scrollIntoView({ block: 'center' }); }, tile(g)); await page.waitForTimeout(200);
    return (await click(tile(g))) && !!(await page.$('.group.sleeve.gf')); };
  const rate = async (id, v) => { if (!(await click(`.group.sleeve.gf .track.sl-t[data-id="${id}"]`, false))) return false;
    await page.waitForTimeout(250);
    const set = await page.evaluate(v => { const el = document.querySelector('.rater .rt-s'); if (!el) return false; el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); return true; }, v);
    await page.waitForTimeout(150); await click('.rater [data-act="rclose"]'); return set; };
  const mark = id => page.evaluate(id => S.marks[id] || null, id);
  const rowNum = id => page.evaluate(id => { const n = document.querySelector(`.group.sleeve.gf .track.sl-t[data-id="${id}"] .rg-n`); return n ? n.textContent.trim() : ''; }, id);
  const close = async () => { await click('.group.sleeve.gf [data-act="gfclose"]'); await page.waitForTimeout(300); return !(await page.$('.group.sleeve.gf')); };
  // Nothing on the page behind moves as an album closes: page scroll, the shelf rows and the color field are sampled every frame
  // from the close tap until 1.6 s after, against where they were before the album opened. Returns the worst shift in px.
  const where = async g => { if (g) { await page.evaluate(t => { const e = document.querySelector(t); if (e) e.scrollIntoView({ block: 'center' }); dispatchEvent(new Event('scroll')); }, tile(g)); await page.waitForTimeout(400); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); } return where0(); };
  const where0 = () => page.evaluate(() => { const y = Math.round(scrollY), rows = [...document.querySelectorAll('.hx .hxrow')].map(r => Math.round(r.getBoundingClientRect().top + scrollY)),
    m = document.querySelector('.hx .hxbg>.hmesh'), mt = m ? Math.round(m.getBoundingClientRect().top + scrollY) : null, mo = m ? +getComputedStyle(m).opacity : null; return { y, rows, mt, mo }; });
  const watchClose = async (w0, now) => { await page.evaluate(() => { const S = window.__sh = []; const f = () => { const m = document.querySelector('.hx .hxbg>.hmesh');
      S.push({ y: Math.round(scrollY), rows: [...document.querySelectorAll('.hx .hxrow')].map(r => Math.round(r.getBoundingClientRect().top + scrollY)), mt: m ? Math.round(m.getBoundingClientRect().top + scrollY) : null, mo: m ? +getComputedStyle(m).opacity : null, gf: !!document.querySelector('.group.sleeve.gf') });
      if (S.length < 200 && !window.__shStop) requestAnimationFrame(f); }; window.__shStop = 0; requestAnimationFrame(f); });
    const shut = await close(); const got = now ? await now() : null; await page.waitForTimeout(1300); const S = await page.evaluate(() => { window.__shStop = 1; return window.__sh; });
    const after = S.filter(s => !s.gf); let dy = 0, dr = 0, dm = 0, mo = 1;
    for (const s of after) { dy = Math.max(dy, Math.abs(s.y - w0.y)); if (s.rows.length === w0.rows.length) s.rows.forEach((t, i) => { dr = Math.max(dr, Math.abs(t - w0.rows[i])); }); else dr = 999;
      if (s.mt != null && w0.mt != null) dm = Math.max(dm, Math.abs(s.mt - w0.mt)); if (s.mo != null) mo = Math.min(mo, s.mo); }
    return { got, shut, frames: after.length, ys: process.env.SHY ? [w0.y + '/' + w0.mt, ...S.map(s => (s.gf ? 'o' : '') + s.y + '/' + s.mt)].join(' ') : undefined, scroll: dy, rows: dr, field: dm, fieldMinOpacity: Math.round(mo * 100) / 100 }; };
  const still = (name, r, w0) => need(name, r.shut && r.frames > 0 && r.scroll <= 1 && r.rows <= 1 && r.field <= 1 && (w0.mo == null || r.fieldMinOpacity >= w0.mo - 0.1), r);
  // DELUXE SHELF (12.05-i, 12.06-b): a deluxe album on the artist page is two sleeves, each with its own record. The edition at the back
  // is stacked behind and up; its record lives inside ITS sleeve (painted behind it, peeking out of its right edge), never between the two
  // sleeves, and both records show in every state (only a sealed album tucks them away). DXSHELF=1 runs just this check (SHOTS=1: a picture per state).
  // 2026.12.10-v: Fresh pressings. Tapping the release itself (not Artist) lands on its artist and opens that release, even a single tucked in a
  // stack, the quick way (no full redraw); its New chip and Fresh pressings entry come off and stay off after the close, and the page stays put
  // on the close. Phone and computer. NMGO=1 runs just this (NMLOG=1 prints what it saw).
  const nmPiece = async () => {
    const vp = page.viewportSize(), T = 'Single 6 (feat. Guest) [from Big Game: The Album]';
    for (const w of [0, 1440]) {
      if (w) await page.setViewportSize({ width: w, height: 900 }); await load();
      await page.evaluate(T => { const a = S.music[0], g = a.groups.find(g => g.id === 'a0s5'); g.title = T; S.nr = { seen: {}, list: [{ id: 'dz:fp1', aid: a.id, a: a.name, t: T, d: todayISO(), k: 's' }] };
        UI.sel.music = S.music[1].id; UI.hxOpen = null; UI.llOpen = true; render(); window.scrollTo(0, 0); }, T);
      await page.waitForTimeout(900);
      if (process.env.SHOTS) { await page.evaluate(() => { const c = document.querySelector('.crn'); if (c) c.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'fresh-' + (w || 'phone') + '.png') }); }   // SHOTS=1: Fresh pressings in the Listen list
      const had = await page.evaluate(() => !!document.querySelector('.crn [data-act="nrpiece"][data-id="dz:fp1"]'));
      await page.evaluate(() => { window.__fulls = 0; const o = window.renderFull; window.renderFull = (...x) => { window.__fulls++; return o(...x); }; window.__fullsRestore = () => { window.renderFull = o; };
        const b = document.querySelector('.crn-tt[data-act="nrpiece"][data-id="dz:fp1"]'); if (b) b.click(); });
      await page.waitForTimeout(1400); const fullsLand = await page.evaluate(() => { const n = window.__fulls; window.__fulls = 0; return n; });
      await page.waitForTimeout(1800);
      const mid = await page.evaluate(() => ({ sel: UI.sel.music === S.music[0].id, ll: !!UI.llOpen, open: !!document.querySelector('.group.sleeve.gf') && !!UI.alb && UI.alb.g === 'a0s5', list: nrList().length, chip: !!document.querySelector('.hx .nmchip[data-act="nmgo"]'), fulls: window.__fulls }));
      const y0 = await page.evaluate(() => Math.round(scrollY));
      if (await page.$('.group.sleeve.gf')) await close(); await page.waitForTimeout(1500);
      const end = await page.evaluate(() => { window.__fullsRestore(); return { list: nrList().length, chip: !!document.querySelector('.hx .nmchip[data-act="nmgo"]'), y: Math.round(scrollY) }; });
      const info = { w: w || 430, had, fullsLand, mid, y0, end };
      if (process.env.NMLOG) console.log('  NMLOG', JSON.stringify(info));
      need(`Fresh pressings: tapping the release opens it on its artist (single in a stack too), takes its New tag off, and the page doesn't jump on close${w ? ' (computer)' : ''}`,
        had && mid.sel && !mid.ll && mid.open && mid.list === 0 && !mid.chip && mid.fulls === 0 && !end.chip && end.list === 0 && (w ? end.y > 600 : Math.abs(end.y - y0) <= 2), info);   // a computer's close settles back to where the page was before the album came up (as any album does), never to the top
      await page.evaluate(() => { S.nr = { seen: {}, list: [] }; UI.sel.music = S.music[0].id; UI.llOpen = false; UI.hxOpen = null; render(); window.scrollTo(0, 0); });
    }
    // a release the artist's list doesn't have yet: the tap lands on the artist and the New chip says Adding… while the import runs, then the release opens
    { await load(); await page.evaluate(() => { const a = S.music[0]; a.mbid = a.mbid || 'mb-test'; window.__mbi = window.mbImport; window.mbImport = () => new Promise(r => setTimeout(() => { a.groups.push({ id: 'rg-fp2', src: 'mb', title: 'Fresh Two', year: String(new Date().getFullYear()), kind: 'Single', items: [{ id: 'song-fp2', title: 'Fresh Two', k: 'fresh two' }] }); touch(); renderSoon(); r(); }, 1500));
        S.nr = { seen: {}, list: [{ id: 'dz:fp2', aid: a.id, a: a.name, t: 'Fresh Two', d: todayISO(), k: 's' }] }; UI.sel.music = S.music[1].id; UI.llOpen = true; render(); });
      await page.waitForTimeout(700); await page.evaluate(() => document.querySelector('.crn-tt[data-act="nrpiece"][data-id="dz:fp2"]').click()); await page.waitForTimeout(700);
      const busy = await page.evaluate(() => { const c = document.querySelector('.hx .nmchip[data-id="dz:fp2"]'); return { sel: UI.sel.music === S.music[0].id, busy: !!(c && c.classList.contains('busy')), label: c ? c.textContent : '' }; });
      await page.waitForTimeout(3000); await page.waitForFunction(() => nrList().length === 0, null, { timeout: 4000 }).catch(() => {});
      const got = await page.evaluate(() => ({ open: !!document.querySelector('.group.sleeve.gf') && !!UI.alb && UI.alb.g === 'rg-fp2', wait: NM.wait, list: nrList().length }));
      if (process.env.NMLOG) console.log('  NMLOG add', JSON.stringify({ busy, got }));
      need('Fresh pressings: a release not on the shelf yet shows Adding… on its chip at once, then opens', busy.sel && busy.busy && /Adding/.test(busy.label) && got.open && !got.wait && got.list === 0, { busy, got });
      if (await page.$('.group.sleeve.gf')) await close();
      await page.evaluate(() => { window.mbImport = window.__mbi; const a = S.music[0]; a.groups = a.groups.filter(g => g.id !== 'rg-fp2'); S.nr = { seen: {}, list: [] }; UI.llOpen = false; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(600); }
    await page.setViewportSize(vp); await page.waitForTimeout(600); };
  const verBox = async () => {
  // 2026.12.10-m: the Details box "Include live albums, remixes and other versions": unticking takes off unrated live/remix releases and other-version songs, keeps anything rated or checked off (whole release, remembered), and ticking starts an import
  { await load(); const seed = await page.evaluate(() => { const a = S.music[0]; a.mbid = a.mbid || 'mb-test'; a.mbVersions = true; delete a.mbKeep; delete a.composer;
      const g = (id, title, kind, items) => ({ id, src: 'mb', mbid: id, title, year: '2020', kind, items });
      a.groups.push(g('v-live1', 'Night Sessions Live', 'Live', [{ id: 'v-l1a', title: 'One', k: 'one~live@x' }, { id: 'v-l1b', title: 'Two', k: 'two~live@x' }]),
        g('v-live2', 'Live at the Hall', 'Live', [{ id: 'v-l2a', title: 'One', k: 'one~live@y' }]),
        g('v-rmx', 'Night Sessions (Remixes)', 'Other', [{ id: 'v-r1', title: 'One (Remix)', k: 'one~remix' }]));
      const st = g('v-st', 'Daylight', 'Studio album', [{ id: 'v-s1', title: 'Daylight', k: 'daylight' }, { id: 'v-alt1', title: 'Daylight (Acoustic)', k: 'daylight~acoustic' }, { id: 'v-alt2', title: 'Song (Live)', k: 'zz2~live@z' }]); a.groups.push(st);
      S.marks['v-l2a'] = { r: 8 }; S.marks['v-alt2'] = { done: true };
      UI.sel.music = a.id; UI.hinfo = true; render(); return { st: st.id, n: st.items.length }; });
    await page.waitForTimeout(500);
    const box = await page.evaluate(() => { const b = document.querySelector('.hxpanel input[data-mbver]'); return b ? b.checked : null; });
    if (process.env.VERLOG) console.log('  VERLOG', JSON.stringify(await page.evaluate(() => { const l = document.querySelector('.hxpanel .mbver'), cs = getComputedStyle(l), r = l.getBoundingClientRect(), top = document.elementFromPoint(r.left + 60, r.top + r.height / 2); return { color: cs.color, op: cs.opacity, r: [r.left, r.top, r.width, r.height], top: top && (top.className || top.tagName), z: cs.zIndex }; })));
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.hxpanel input[data-mbver]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'verbox-phone.png') }); }
    await page.evaluate(() => { const b = document.querySelector('.hxpanel input[data-mbver]'); b.checked = false; b.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(400);
    const r = await page.evaluate((st) => { const a = S.music[0], has = id => a.groups.some(g => g.id === id), sg = a.groups.find(g => g.id === st);
      return { s1: sg.items.some(i => i.id === 'v-s1'), live1: has('v-live1'), live2: has('v-live2'), rmx: has('v-rmx'), alt1: sg.items.some(i => i.id === 'v-alt1'), alt2: sg.items.some(i => i.id === 'v-alt2'), rate: S.marks['v-l2a'] && S.marks['v-l2a'].r, keep: mbKeeps(a, 'Live at the Hall'), ver: a.mbVersions, undo: undoAvail(a),
        msg: (document.querySelector('.hxpanel .mbok') || {}).textContent || '', box: (document.querySelector('.hxpanel input[data-mbver]') || {}).checked }; }, seed.st);
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.hxpanel input[data-mbver]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, 'verbox-phone-off.png') });
      const vp = page.viewportSize(); await page.setViewportSize({ width: 1280, height: 860 }); await page.evaluate(() => { UI.hinfo = true; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, 'verbox-desk.png') }); await page.setViewportSize(vp); await page.waitForTimeout(400); }
    await page.evaluate(() => { window.__imp = null; const o = mbImport; window.mbImport = (art, w) => { window.__imp = { art, w, v: MBX.versions }; }; const b = document.querySelector('.hxpanel input[data-mbver]'); b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); window.mbImport = o; });
    const imp = await page.evaluate(() => window.__imp);
    need('Include live/remix box: untick drops unrated ones, keeps rated, tick imports with versions', box === true && r.s1 && !r.live1 && r.live2 && !r.rmx && !r.alt1 && r.alt2 && r.rate === 8 && r.keep && r.ver === false && r.undo && /Took off/.test(r.msg) && /Kept 1 release/.test(r.msg) && r.box === false && imp && imp.v && imp.w === 'sheet', { box, r, imp });
    await page.evaluate(() => { const a = S.music[0]; a.groups = a.groups.filter(g => !String(g.id).startsWith('v-')); for (const g of a.groups) g.items = g.items.filter(i => !String(i.id).startsWith('v-')); delete a.mbKeep; UI.hinfo = false; MBX.report = ''; render(); }); await page.waitForTimeout(300); }
  };
  const dxShelf = async () => {   // DXLOG=1 prints each state's measurements
    const st = (name, set) => page.evaluate(async ({ set }) => { const g = S.music[0].groups[7], ids = [g.id, dxId(g)], keep = ids.map(id => [id, S.marks[id] ? { ...S.marks[id] } : null]), items = g.items.map(i => [i.id, S.marks[i.id] ? { ...S.marks[i.id] } : null]), dx0 = !!UI.dxOpen[g.id];
      for (const id of ids) delete S.marks[id]; for (const i of g.items) if (S.marks[i.id]) { delete S.marks[i.id].done; delete S.marks[i.id].r; }
      if (set.std) S.marks[g.id] = { r: 7, rd: '2026-12-01' }; if (set.dlx) S.marks[dxId(g)] = { r: 8, rd: '2026-12-01' }; if (set.heard) S.marks[g.items[0].id] = { ...(S.marks[g.items[0].id] || {}), done: 1 };
      if (set.front) UI.dxOpen[g.id] = true; else delete UI.dxOpen[g.id]; touch(); UI.view = null; render(); await new Promise(r => setTimeout(r, 700));
      window.__dxKeep = { keep, items, dx0, gid: g.id }; const el = document.querySelector('.hxsl.hasdx[data-g="' + g.id + '"]'); if (!el) return { none: true };
      el.scrollIntoView({ block: 'center', inline: 'center' }); await new Promise(r => setTimeout(r, 500));
      const R = s => { const e = el.querySelector(s); if (!e || getComputedStyle(e).visibility === 'hidden' || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) }; };
      const c = R('.hxc'), v = R('.hxv:not(.hxvd)'), d = R('.hxdx'), vd = R('.hxvd');
      /* paint order among the stack's four layers: z-index first, then document order (none of them makes a stacking context of its own) */
      const order = ['.hxvd', '.hxdx', '.hxv:not(.hxvd)', '.hxc'].map(s => el.querySelector(s)).filter(Boolean).map((e, k) => ({ e, z: parseInt(getComputedStyle(e).zIndex, 10) || 0, k: [...el.children].indexOf(e), s: e.className.split(' ')[0] + (e.classList.contains('hxvd') ? 'd' : '') }))
        .sort((x, y) => x.z - y.z || x.k - y.k).map(x => x.s).join('<');
      return { seal: el.classList.contains('seal'), order, front: v && c ? v.r - c.r : null, back: vd && c ? vd.r - c.r : null, out: vd && v ? vd.r - v.r : null, up: vd && v ? v.t - vd.t : null, dOut: vd && d ? vd.r - d.r : null, dUp: vd && d ? d.t - vd.t : null }; }, { set });
    const undo = () => page.evaluate(() => { const k = window.__dxKeep; if (!k) return; const g = S.music[0].groups[7];
      for (const [id, m] of [...k.keep, ...k.items]) { if (m) S.marks[id] = m; else delete S.marks[id]; } if (k.dx0) UI.dxOpen[g.id] = true; else delete UI.dxOpen[g.id]; touch(); render(); });
    const behind = o => /^hxvd<hxdx</.test(o);
    const cases = [['deluxe rated, standard unrated', { dlx: 1 }], ['standard rated', { std: 1 }], ['both rated', { std: 1, dlx: 1 }], ['heard, unrated', { heard: 1 }], ['Deluxe in front', { dlx: 1, front: 1 }], ['sealed', {}]];
    const vp0 = page.viewportSize();
    for (const w of [0, 1440]) for (const [name0, set] of cases) {
      if (w && name0 !== cases[0][0] && name0 !== 'sealed') continue;   // on a computer: one open stack and the sealed one
      if (w) await page.setViewportSize({ width: w, height: 900 }); const name = name0 + (w ? ' at ' + w : '');
      const r = await st(name, set);
      if (process.env.SHOTS && !r.none) { await page.waitForTimeout(800); await page.screenshot({ path: path.join(OUT, 'deluxe-' + name.replace(/\W+/g, '-') + '.png') }); }
      if (w) await page.setViewportSize(vp0);
      await undo();
      if (process.env.DXLOG) console.log('  ' + name, JSON.stringify(r));
      if (r.none) { console.log('  (deluxe sleeve check skipped: no deluxe on the shelf)'); return; }
      if (name0 === 'sealed') need(`Deluxe shelf, ${name}: both records stay tucked inside their own sleeves (the back one too, not gone)`, r.seal && behind(r.order) && r.back != null && r.dOut <= 8 && r.front <= 8, r);
      else need(`Deluxe shelf, ${name}: two records, the back one inside the back sleeve (painted behind it, peeking out of its right edge and up with it), the front one out of the front sleeve`,
        !r.seal && behind(r.order) && r.front > 20 && r.back > r.front && r.out > 0 && r.up > 0 && r.dOut > 20, r);
    } };
  try {
  await load();
  // first listen (2026.12.13-e): an unheard album offers First listen; rating in it (tap, tap again = half lower) lands on the album without a full redraw, Next/album step work, and the offer goes once a song is rated
  // 2026.12.23-m: it plays the record. Play starts the clock, a tap on the record marks a moment (kept on the song, printed on its row, Undo takes it off), the song's end asks for the score, Next carries the clock on, a scored song passed by Spotify is followed; the end sleeves the record with the stamp and lists the moments
  const flCheck = async () => { if (await open('a0g6')) { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        const b = document.querySelector('.group.sleeve.gf .flgo'); if (!b) { window.renderFull = rf; return { btn: false }; } S.music[0].groups[6].items.forEach((i, k) => { i.ms = 15e4 + (k * 37 % 11) * 12e3; }); b.click(); await w(3100);
        const o = document.getElementById('flx'), q = s => o.querySelector(s), t1 = q('.flr-t').textContent, tap = v => q('.flr-sc button[data-v="' + v + '"]').click(), pose = o.dataset.st;
        const spO = window.songPlay; let spN = 0; window.songPlay = () => { spN++; }; q('[data-fl="play"]').click(); const play = spN === 1 && FL.cks[0].src === 'timer' && FL.cks[0].on;
        FL.cks[0].at -= 42000; await w(700); const clock = q('.flr-t0').textContent; q('.flr-rec').click(); const mo1 = [...((S.marks.a0g6t0 || {}).mo || [])], star = o.querySelectorAll('.flr-mk').length; FL.cks[0].at -= 5000; q('[data-fl="mark"]').click(); const two = S.marks.a0g6t0.mo.length; q('[data-fl="undo"]').click(); const undo = S.marks.a0g6t0.mo.length === 1 && o.querySelectorAll('.flr-mk').length === 1;
        q('[data-fl="play"]').click(); const p1 = flPos(); await w(300); const paused = flPos() === p1; q('[data-fl="play"]').click(); await w(200); const res = flPos() > p1;
        FL.cks[0].at -= 36e5; await w(600); const over = /How was/.test(q('.flr-ask').textContent) && q('.flr-ask').classList.contains('q');
        tap(8); await w(200); const r1 = (S.marks.a0g6t0 || {}).r; tap(8); await w(200); const r2 = (S.marks.a0g6t0 || {}).r, half = !!q('.flr-sc button.half'), st = q('.flr-st').textContent, kept = S.marks.a0g6t0.mo.length === 1;
        q('[data-fl="next"]').click(); await w(150); const t2 = q('.flr-t').textContent, carry = FL.cks[1].src === 'timer' && FL.cks[1].on; tap(6); await w(200); const r3 = (S.marks.a0g6t1 || {}).r;
        const tl = [...o.querySelectorAll('.flr-tl li')], tlOk = tl.length === FL.its.length + 1 && tl[0].querySelector('.s').textContent === '7.5' && tl[1].classList.contains('cur'); q('[data-fl="list"]').click(); const sheet = q('.flr-sh').classList.contains('open'); tl[2].querySelector('button').click(); await w(150); const jump = sheet && !q('.flr-sh').classList.contains('open') && FL.k === 2 && o.querySelector('.flr-tl li:nth-child(3)').classList.contains('cur');
        const ni = q('.flr-nt'); ni.value = 'the bridge'; q('[data-fl="back"]').click(); await w(150); const note = (S.marks[FL.its[2].id] || {}).nt === 'the bridge'; delete S.marks[FL.its[2].id];
        // a stand-in Spotify: the needle takes its place, an unscored song waits for its score, a scored one is followed
        flGo(2); const name = k => songShow(FL.its[k]).t, now = (k, pos, playing = true) => ({ on: true, playing, pos, dur: 2e5, track: name(k), artists: [FL.a.name], album: FL.g.title }); flNow(now(2, 5e4)); const spPos = FL.cks[2].src === 'sp' && Math.abs(flFrac() - .25) < .01;
        flNow(now(3, 1000)); const waits = FL.k === 2 && FL.over; flNow({ ...now(2, 1000), track: 'Something else', album: 'Other', artists: ['Nobody'] }); tap(7); await w(50); flNow(now(2, 199000)); flNow(now(3, 1000)); await w(100); const follows = FL.k === 3 && FL.cks[3].src === 'sp'; clearTimeout(FL.wt); delete S.marks[FL.its[2].id]; window.songPlay = spO;
        const row = document.querySelector('.group.sleeve.gf .track.sl-t[data-id="a0g6t0"]'), rowRated = !!(row && row.classList.contains('rated')), gone = /Pick up/.test((document.querySelector('.group.sleeve.gf .flgo') || {}).textContent || '');
        for (let k = 0; k < 40 && !flEnd(); k++) { flGo(FL.k + 1); await w(30); }
        const endTxt = q('.flr-n').textContent, bars = o.querySelectorAll('.flr-bars i').length === FL.its.length; tap(9); await w(200); const ar = (S.marks.a0g6 || {}).r; q('[data-fl="next"]').click(); await w(3000); const stamp = /score9$/.test(q('.flr-stp').textContent) && o.dataset.st === 'done', list = o.querySelectorAll('.flr-dl li').length; q('[data-fl="next"]').click(); await w(1300); for (let k = 0; k < 50 && /fl[rz]/.test(document.documentElement.className); k++) await w(100);   // WebKit draws the zoom out slowly here
        window.renderFull = rf; const after = !document.querySelector('.group.sleeve.gf .flgo'), mrow = (document.querySelector('.group.sleeve.gf .track.sl-t[data-id="a0g6t0"] .flmo') || {}).textContent, clean = !/fl[rz]/.test(document.documentElement.className); return { btn: true, pose, play, clock, mo1, star, two, undo, paused, res, over, kept, carry, spPos, waits, follows, bars, stamp, list, mrow, clean, t1, t2, r1, r2, half, st, r3, tlOk, jump, note, rowRated, gone, endTxt, ar, after, closed: !document.getElementById('flx'), full }; });
      need('first listen: rates song by song on the album (tap again = half lower), tracklist fills in and jumps, offers to pick up partway and ends with the album score, steps on, no full redraw', r.btn && r.pose === 'play' && r.r1 === 8 && r.r2 === 7.5 && r.half && r.st === '7.5' && r.t1 !== r.t2 && r.r3 === 6 && r.tlOk && r.jump && r.note && r.rowRated && r.gone && /That.s the/.test(r.endTxt) && r.bars && r.ar === 9 && r.after && r.closed && r.clean && r.full === 0, r);
      need('first listen, the record: Play starts the needle, it pauses and resumes, a tap marks a moment (Undo takes it off), the end asks for the score, the next song carries on, Spotify is followed, the sleeve is stamped and the moments are listed and printed on the row', r.btn && r.play && /^0:4[2-4]$/.test(r.clock) && r.mo1.length === 1 && r.star === 1 && r.two === 2 && r.undo && r.paused && r.res && r.over && r.kept && r.carry && r.spPos && r.waits && r.follows && r.stamp && r.list === 1 && /^0:4/.test(r.mrow || ''), r);
      await close(); }
    await page.evaluate(() => { for (const i of S.music[0].groups[6].items) { delete S.marks[i.id]; delete i.ms; } delete S.marks.a0g6; touch(); render(); }); };
  // listening session (2026.12.13-f): Start on History › Log, ratings in an album land in the session, the pill shows (and hides under an open album), End keeps it as one History row listing them
  const ssCheck = async () => { await page.evaluate(() => { delete S.sess; UI.view = 'history'; UI.hp = 'log'; UI.hAnim = true; render(); }); await page.waitForTimeout(500);
    const go = await click('.ss [data-act="ssgo"]'); const pill = await page.evaluate(() => { ssSync(); const p = document.querySelector('.sspill'); return p ? p.textContent : ''; });
    await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(500);
    let hid = null; if (await open('a0g5')) { hid = await page.evaluate(() => { const p = document.querySelector('.sspill'); return !p || getComputedStyle(p).display === 'none'; }); await rate('a0g5t0', 7); await rate('a0g5t1', 8.5); await close(); }
    const mid = await page.evaluate(() => (ssOf().on || {}).L || []);
    await page.evaluate(() => { UI.view = 'history'; UI.hp = 'log'; UI.hAnim = true; render(); }); await page.waitForTimeout(400); await click('.ss [data-act="ssend"]');
    const r = await page.evaluate(() => { const s = ssOf(), row = document.querySelector('.ss .ss-row'); return { on: !!s.on, past: s.past.length, n: s.past[0] ? s.past[0].L.length : 0, rows: row ? row.querySelectorAll('.ss-det button').length : 0, avg: row && row.querySelector('.ss-avg') ? row.querySelector('.ss-avg').textContent : '', pill: !!document.querySelector('.sspill') }; });
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.ss').scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'session-history.png') }); }
    need('listening session: start, ratings in an album are kept, pill shows and hides under the album, End keeps one History row listing them', go && /Session/.test(pill) && hid === true && mid.length === 2 && !r.on && r.past === 1 && r.n === 2 && r.rows === 2 && r.avg === '7.8' && !r.pill, { go, pill, hid, mid: mid.length, ...r });
    await page.evaluate(() => { delete S.sess; delete S.marks.a0g5t0; delete S.marks.a0g5t1; UI.view = null; touch(); render(); }); await page.waitForTimeout(300); };
  // turntable mode (2026.12.13-g): the button in an open album opens the full-screen turntable, the record turns (and stops on a tap), close leaves the album as it was, no full redraw
  const ttCheck = async () => { if (await open('a0g2')) { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        const b = document.querySelector('.group.sleeve.gf .ttb'); if (!b) { window.renderFull = rf; return { btn: false }; } b.click(); await w(900);
        const o = document.getElementById('ttm'), rec = o && o.querySelector('.ttm-rec'), run = rec ? getComputedStyle(rec).animationPlayState : '', t = o ? o.querySelector('.ttm-t').textContent : '';
        rec.click(); await w(100); const stop = getComputedStyle(rec).animationPlayState; o.querySelector('[data-tt="45"]').click(); const r45 = o.classList.contains('r45');
        /* 2026.12.17-b: what Spotify plays moves the needle and shows under the title; the lights canvas is sized and drawn */
        ttNowApply({ on: true, playing: true, at: Date.now(), pos: 1000, dur: 200000, track: 'Song X', artists: ['Artist 1'], album: 'Elsewhere', device: 'PC' }); await w(120);
        const spOn = o.classList.contains('play') && /Spotify is playing/.test(o.querySelector('.ttm-now').textContent);
        ttNowApply({ on: true, playing: false, at: Date.now(), pos: 2000, dur: 200000, track: 'Song X', artists: ['Artist 1'], album: 'Elsewhere' }); await w(120);
        const spOff = !o.classList.contains('play') && /paused/.test(o.querySelector('.ttm-now').textContent);
        const cv = o.querySelector('.ttm-viz'), viz = !!cv && cv.width > 0; ttNowApply({ on: false }); const none = /Nothing/.test(o.querySelector('.ttm-now').textContent);
        o.querySelector('[data-tt="close"]').click(); await w(400); window.renderFull = rf; return { btn: true, run, stop, t, r45, spOn, spOff, viz, none, closed: !document.getElementById('ttm'), alb: !!document.querySelector('.group.sleeve.gf'), full }; });
      need('turntable mode: opens over the album, the record turns and stops on a tap, 45 works, Spotify play/pause moves the needle and shows, lights drawn, closes back to the album, no full redraw', r.btn && r.run === 'running' && r.stop === 'paused' && r.t === 'Album 3' && r.r45 && r.spOn && r.spOff && r.viz && r.none && r.closed && r.alb && r.full === 0, r);
      if (process.env.SHOTS) { await page.evaluate(() => { document.querySelector('.group.sleeve.gf').scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'turntable-button.png') }); await page.evaluate(() => document.querySelector('.group.sleeve.gf .ttb').click()); await page.waitForTimeout(1600); await page.screenshot({ path: path.join(OUT, 'turntable-mode.png') }); await page.evaluate(() => ttClose(true)); }
      await close(); } };
  // dust (2026.12.13-h): an album last rated two years ago wears dust on its shelf sleeve, a recent one doesn't; opening wipes it (op mark) and the dust brushes off as it lands
  const dustCheck = async () => { await page.evaluate(() => { delete (S.marks.a0g1 || {}).op; touch(); render(); }); await page.waitForTimeout(400);
    const before = await page.evaluate(() => ({ old: !!document.querySelector('.hxsl[data-g="a0g1"] .hxdust'), recent: !!document.querySelector('.hxsl[data-g="a0g2"] .hxdust') }));
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g1"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'dust-shelf.png') }); }
    let wipe = null; if (await open('a0g1')) { await page.evaluate(() => { window.__dw = 0; new MutationObserver(m => { for (const r of m) if (r.target.classList && r.target.classList.contains('hxdust') && r.target.classList.contains('wipe')) window.__dw = 1; }).observe(document.querySelector('.hx'), { subtree: true, attributes: true, attributeFilter: ['class'] }); }); await close(); await page.waitForTimeout(1300); wipe = await page.evaluate(() => window.__dw); }
    const after = await page.evaluate(() => ({ op: (S.marks.a0g1 || {}).op === todayISO(), dust: !!document.querySelector('.hxsl[data-g="a0g1"] .hxdust') }));
    need('dust: a two-year-old album wears dust and a recent one doesn\'t; opening wipes it (brushed off as it lands) and it stays clean', before.old && !before.recent && wipe === 1 && after.op && !after.dust, { ...before, wipe, ...after });
    await page.evaluate(() => { if (S.marks.a0g1) delete S.marks.a0g1.op; touch(); render(); }); };
  // year story (2026.12.13-i): History › Year offers Play your <year> story; it taps through (next/back), moves on by itself, ends on Share, and closes
  const ysCheck = async () => { await page.evaluate(() => { const Y = new Date().getFullYear(); window.__ys = ['a0g4', 'a0g5', 'a1g0'].map(id => [id, S.marks[id] ? { ...S.marks[id] } : null]);
      S.marks.a0g4 = { r: 9.5, rd: Y + '-01-05' }; S.marks.a0g5 = { r: 6, rd: Y + '-01-20' }; S.marks.a1g0 = { r: 8, rd: Y + '-02-11' }; touch(); UI.view = 'history'; UI.hp = 'year'; UI.hAnim = true; render(); }); await page.waitForTimeout(500);
    const go = await click('.ys-go', false); await page.waitForTimeout(500);
    const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)), o = document.getElementById('ysx'); if (!o) return { open: false };
      const n = o.querySelectorAll('.ys-bars i').length, s1 = o.querySelector('.ys-big').textContent; o.querySelector('.ys-tap.r').click(); await w(100); const k2 = YS.k, t2 = o.querySelector('.ys-h').textContent;
      o.querySelector('.ys-tap.l').click(); await w(100); const back = YS.k; const first = t2;
      for (let i = 0; i < 12 && !o.querySelector('[data-ys="share"]'); i++) { o.querySelector('.ys-tap.r').click(); await w(60); }
      const aoty = YS.S.find(x => /Album of the year/.test(x.h)), share = !!o.querySelector('[data-ys="share"]'); o.querySelector('[data-ys="close"]').click(); await w(400);
      return { open: true, n, s1, k2, back, first, aoty: aoty && /Album 5/.test(aoty.h), share, closed: !document.getElementById('ysx') }; });
    if (process.env.SHOTS) { await page.evaluate(() => { ysOpen(new Date().getFullYear()); ysGo(4); clearTimeout(YS.t); }); await page.waitForTimeout(2200); await page.screenshot({ path: path.join(OUT, 'yearstory-top.png') }); await page.evaluate(() => ysClose(true)); }
    need('year story: plays from History › Year, taps forward and back, album of the year right, ends on Share, closes', go && r.open && r.n >= 6 && r.s1 === '5' && r.k2 === 1 && r.back === 0 && /Album 5/.test(r.first) && r.aoty && r.share && r.closed, r);
    // the two slides of 2026.12.23-i, from made-up years: an artist first rated this year counts as new, one with an undated rating doesn't, and last year needs three records
    const ns = await page.evaluate(() => { const A = S.music[0], B = { id: 'nb', name: 'New B', groups: [] }, C = { id: 'nc', name: 'Undated C', groups: [] }, e = (a, d, r, i) => ({ a, d, r, g: S.music[0].groups[i % 4], title: 'T' + i });
      const L = [e(A, '2024-02-01', 6, 0), e(A, '2024-03-01', 6, 1), e(A, '2024-04-01', 6, 2), e(A, '2025-01-02', 7, 3), e(B, '2025-02-02', 8, 4), e(B, '2025-03-02', 9, 5), e(C, '', 9, 6), e(C, '2025-05-02', 9, 7)], D = ysData(L, 2025), h = ysSlides(D).map(s => s.h).join(' '), D2 = ysData(L.slice(1), 2025);
      return { nu: D.nu.map(o => o.a.name).join(), prev: D.prev && D.prev.n, txt: /New to you in 2025/.test(h) && /1 more record</.test(h) && /2\.3 higher/.test(h), none: D2.prev === null && !/Next to/.test(ysSlides(D2).map(s => s.h).join(' ')) }; });
    need('year story: new artists this year and the year before are counted right', ns.nu === 'New B' && ns.prev === 3 && ns.txt && ns.none, ns);
    await page.evaluate(() => { for (const [id, m] of window.__ys) { if (m) S.marks[id] = m; else delete S.marks[id]; } UI.view = null; touch(); render(); }); await page.waitForTimeout(300); };
  // want on vinyl (2026.12.13-j): an album rated 8+ offers Want on vinyl (owner); tapping adds a wishlist copy, patched in the open album (no full redraw), and the button turns to On your wishlist
  const wantCheck = async () => { await page.evaluate(() => { window.__own = window.PB_OWNER; window.PB_OWNER = 1; window.__col = S.collection; S.collection = []; touch(); render(); }); await page.waitForTimeout(300);
    let r = { open: false }; if (await open('a0g0')) { r = await page.evaluate(async () => { let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        const b = document.querySelector('.group.sleeve.gf .sl-want'); const t0 = b ? b.textContent : ''; if (b) b.click(); await new Promise(q => setTimeout(q, 300));
        const b2 = document.querySelector('.group.sleeve.gf .sl-want'); window.renderFull = rf; const c = (S.collection || [])[0] || {};
        return { open: true, t0, t1: b2 ? b2.textContent : '', wish: c.wish === true, title: c.title, n: (S.collection || []).length, full, low: !!document.querySelector('.group.sleeve.gf .sl-want') }; });
      if (process.env.SHOTS) { await page.evaluate(() => { const t = [...document.querySelectorAll('.group.sleeve.gf button')].find(b => /details/i.test(b.textContent)); if (t) t.click(); }); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, 'want-vinyl.png') }); }
      await close(); }
    const lo = (await open('a0g3')) ? await page.evaluate(() => !document.querySelector('.group.sleeve.gf .sl-want')) : null; if (lo !== null) await close();
    need('want on vinyl: an 8.5 album offers it, a tap puts it on the Collection wishlist without a full redraw, a 6.5 album doesn\'t offer it', r.open && /Want on vinyl/.test(r.t0) && /wishlist/.test(r.t1) && r.wish && r.title === 'Album 1' && r.n === 1 && r.full === 0 && lo === true, { ...r, lo });
    await page.evaluate(() => { S.collection = window.__col; window.PB_OWNER = window.__own; touch(); render(); }); await page.waitForTimeout(300); };
  // your backlog (2026.12.13-k): This week counts unheard studio albums/EPs, the meter, and lists the closest-to-done artists with their next album
  // dated touches (2026.12.14-e): a release whose birthday is today wears an "N today" tag on its shelf sleeve; near Record Store Day, This week lists your 9s and 10s for the shop
  // The year's end card on This week (Dec 20 to Jan 14; UI.yeFake shows it any day): counts, goal line, this year's unrated releases, nothing already rated or not out yet
  const yeCheck = async () => { if (process.env.SHOTS) await page.exposeFunction('__shot', n => page.screenshot({ path: path.join(OUT, n + '.png') })).catch(() => {}); const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); const Y = new Date().getFullYear(), a = S.music[1], G = a.groups, keep = G.slice(0, 4).map(g => [g.year, g.dt]), gl = S.goals;
      G[0].year = String(Y); G[1].year = String(Y); G[2].year = String(Y); G[2].dt = (Y + 1) + '-02-01'; G[3].year = String(Y); S.marks[G[1].id] = { r: 8, rd: Y + '-01-02' }; S.goals = { yr: 100 }; touch();
      UI.yeFake = true; UI.view = 'week'; UI.wkOff = 0; UI.wkAnim = false; render(); await w(300); const c = document.querySelector('.wk-ye'), ids = c ? [...c.querySelectorAll('.otd-i')].map(b => b.dataset.g) : [], line = c ? c.querySelector('.ye-l').textContent : '', want = [G[0].id, G[3].id];
      if (window.__shot) { c.scrollIntoView({ block: 'center' }); await w(500); await window.__shot('year-end'); }
      const b = c && c.querySelector('.otd-i[data-g="' + G[0].id + '"]'); if (b) b.click(); await w(1500); const opened = !!document.querySelector('.group.sleeve.gf[data-acol="' + G[0].id + '"]');
      UI.yeFake = false; G.slice(0, 4).forEach((g, k) => { g.year = keep[k][0]; if (keep[k][1]) g.dt = keep[k][1]; else delete g.dt; }); delete S.marks[G[1].id]; if (gl) S.goals = gl; else delete S.goals; const x = document.querySelector('.group.sleeve.gf [data-act="gfclose"]'); if (x) x.click(); await w(1200); touch(); UI.alb = null; UI.view = null; UI.sel.music = S.music[0].id; render(); await w(300);
      return { card: !!c, ids, ok: want.every(i => ids.includes(i)) && !ids.includes(G[1].id) && !ids.includes(G[2].id), line, goal: /goal of 100/.test(line), opened }; });
    need("the year's end card lists this year's unrated releases and opens one", r.card && r.ok && r.goal && r.opened, r); };
  const rsdCheck = async () => { if (process.env.SHOTS) await page.exposeFunction('__shot', n => page.screenshot({ path: path.join(OUT, n + '.png') })).catch(() => {}); const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); const g = S.music[0].groups[3], dt0 = g.dt, sv = S.marks.a0g4 ? { ...S.marks.a0g4 } : null;
      const t = new Date(); g.dt = (t.getFullYear() - 7) + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); S.marks.a0g4 = { ...(S.marks.a0g4 || {}), r: 9.5 }; touch();
      UI.view = null; UI.sel.music = S.music[0].id; render(); await w(500); const tag = document.querySelector('.hxsl[data-g="' + g.id + '"] .hxbday'), bday = tag ? tag.textContent : '';
      UI.view = 'week'; UI.wkAnim = true; render(); await w(400); const none = !document.querySelector('.wk-rsd'); UI.rsdFake = true; render(); await w(500);
      if (window.__shot) { document.querySelector('.wk-rsd') && document.querySelector('.wk-rsd').scrollIntoView({ block: 'center' }); await w(300); await window.__shot('rsd-card'); } const c = document.querySelector('.wk-rsd'), h = c ? c.querySelector('.pvh3').textContent : '', has = !!(c && [...c.querySelectorAll('.otd-i b')].some(b => b.textContent === S.music[0].groups[4].title));
      UI.rsdFake = false; g.dt = dt0; if (sv) S.marks.a0g4 = sv; else delete S.marks.a0g4; touch(); UI.view = null; render(); await w(200); return { bday, none, h, has }; });
    need('dated touches: a birthday tag on the shelf sleeve, and the Record Store Day card lists your 9s', r.bday === '7 today' && /Record Store Day/.test(r.h) && r.has, r); };
  // friend's sleeve (2026.12.14-f): a friend who rated the songs gets Side by side under the friends strip; it lists both scores per song, the split and their review, without a full redraw
  const frcCheck = async () => { await page.evaluate(() => { const a = S.music[0], g = a.groups[4], { k, t } = accKeys(a, g); window.__acc2 = { token: ACC.token, me: ACC.me, rows: ACX.rows, m: { ...S.marks } };
      for (const [n, i] of g.items.slice(0, 3).entries()) S.marks[i.id] = { ...(S.marks[i.id] || {}), r: [9, 6, 8][n] }; S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8 };
      ACC.token = 'bench'; ACC.me = { uid: 'me', name: 'Me' }; ACX.rows = { ['music:' + a.id]: [{ uid: 'f1', name: 'Mia', r: 7, k, t, rv: 'Side two is the best thing they made.', tr: g.items.slice(0, 3).map((i, n) => [songShow(i).t, [8.5, 2, 8][n]]) }] }; touch(); render(); });
    let r = { open: false }; if (await open('a0g4')) { r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        const b = document.querySelector('.group.sleeve.gf .frcb'); if (!b) { window.renderFull = rf; return { open: true, btn: false }; } b.click(); await w(500); const o = document.getElementById('fsb');
        const rows = o ? o.querySelectorAll('.fsb-l li').length : 0, sc = o ? [...o.querySelectorAll('.fsb-sc b')].map(x => x.textContent) : [], sum = o ? o.querySelector('.fsb-sum').textContent : '', rv = !!(o && o.querySelector('.fsb-rv'));
        if (o) o.querySelector('[data-fc="close"]').click(); await w(400); window.renderFull = rf; return { open: true, btn: true, rows, sc, sum, rv, gone: !document.getElementById('fsb'), full }; });
      if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.group.sleeve.gf .frcb').click()); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'side-by-side.png') }); await page.evaluate(() => frcClose()); await page.waitForTimeout(300); }
      await close(); }
    await page.evaluate(() => { ACC.token = __acc2.token; ACC.me = __acc2.me; ACX.rows = __acc2.rows; S.marks = __acc2.m; touch(); render(); });
    need("friend's sleeve: Side by side shows both scores per song, the split and their review, and closes without a full redraw", r.btn && r.rows === 3 && r.sc[0] === '8' && r.sc[1] === '7' && /2 of 3/.test(r.sum) && /Biggest split/.test(r.sum) && r.rv && r.gone && r.full === 0, r); };
  // recent changes (2026.12.14-g): scores you set are listed in Settings › Your data › Recent changes with Undo, which puts the old score back
  const rcCheck = async () => { await page.evaluate(() => { RC.L = []; delete S.marks.a0g5t0; delete S.marks.a0g5t1; touch(); render(); });
    if (await open('a0g5')) { await rate('a0g5t0', 7); await rate('a0g5t1', 8.5); await close(); }
    const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); UI.view = 'settings'; render(); await w(500); const mb = document.querySelector('[data-act="pvmore"][data-v="rc"]'); if (mb) mb.click(); await w(400);
      const rows = [...document.querySelectorAll('.rc-l li')].map(li => li.textContent.replace(/\s+/g, ' ')), u = document.querySelector('.rc-l [data-act="rcundo"]'); if (u) u.click(); await w(400);
      const after = (S.marks.a0g5t1 || {}).r || 0, keep = (S.marks.a0g5t0 || {}).r || 0, done = !!document.querySelector('.rc-l li.u'); delete S.marks.a0g5t0; delete S.marks.a0g5t1; touch(); UI.view = null; render(); await w(300); return { rows, after, keep, done }; });
    need('recent changes: your score changes are listed newest first and Undo puts the old score back', r.rows.length === 2 && /8\.5/.test(r.rows[0]) && r.after === 0 && r.keep === 7 && r.done, r); };
  // who they work with (2026.12.14-h): the artist page maps the guests on the artist's songs; tapping one lists the shared songs, and a song opens its album
  const fmCheck = async () => { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); UI.view = null; UI.sel.music = S.music[0].id; UI.fmSel = null; render(); await w(500);
      const box = document.querySelector('.fmbox'); if (!box) return { box: false }; const bs = [...box.querySelectorAll('.fm-b')], n = bs.length; bs[0].click(); await w(400);
      const d = document.querySelector('.fmbox .fm-d'), songs = d ? d.querySelectorAll('.fm-l li').length : 0, want = parseInt(bs[0].querySelector('span').textContent);
      return { box: true, n, songs, want, on: !!document.querySelector('.fm-b.on') }; });
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.fmbox').scrollIntoView({ block: 'start' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'who-they-work-with.png') }); }
    let opened = false; if (r.songs) { await page.evaluate(() => document.querySelector('.fmbox .fm-l button').click()); await page.waitForTimeout(1500); opened = await page.evaluate(() => !!document.querySelector('.group.sleeve.gf')); if (opened) await close(); }
    await page.evaluate(() => { UI.fmSel = null; render(); });
    need('who they work with: the guests show as a map, a tap lists the songs you share, and a song opens its album', r.box && r.n >= 2 && r.songs === r.want && r.on && opened, { ...r, opened }); };
  // a friend's pick (2026.12.14-i): a pick shows under Friends › Activity with Open / reactions (sent to the Worker), and Send it to a friend posts the album to the chosen friend
  const pkCheck = async () => { if (process.env.SHOTS) await page.exposeFunction('__shot', n => page.screenshot({ path: path.join(OUT, n + '.png') })).catch(() => {}); const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); const a = S.music[0], g = a.groups[4];
      window.__pk = { token: ACC.token, me: ACC.me, fr: ACX.fr, api: window.accApi, frAt: ACX.frAt }; const calls = []; window.accApi = async (m, p, b) => { calls.push([m, p, b]); return p === '/picks' && m === 'POST' ? { status: 200, j: { ok: true, id: 'abc' } } : { status: 200, j: { ok: true, friends: ACX.fr ? ACX.fr.friends : [], incoming: [], outgoing: [], inc: PK.inc, out: PK.out } }; };
      ACC.token = 'bench'; ACC.me = { uid: 'me', name: 'Me' }; ACX.fr = { friends: [{ uid: '0123456789abcdef', name: 'Mia', rated: 3 }], incoming: [], outgoing: [] }; ACX.frAt = Date.now();
      PK.inc = [{ id: 'p1', uid: '0123456789abcdef', name: 'Mia', t: g.title, a: a.name, note: 'Track 3!', at: Date.now() }]; PK.out = [{ id: 'p2', uid: '0123456789abcdef', name: 'Mia', t: 'Album 1', a: a.name, re: 'love', at: Date.now() }];
      const badge = (() => { render(); const b = document.querySelector('.tfr .tbadge'); return b ? b.textContent : ''; })();
      UI.view = 'week'; UI.wkAnim = true; render(); await w(500); const wk = !!document.querySelector('.wk-pk .otd-i[data-act="hgo"]'); UI.view = null; render(); await w(300);
      UI.frOpen = true; UI.frTab = 'feed'; render(); await w(600); if (window.__shot) await window.__shot('picks-friends'); const c = document.querySelector('.pk-c'), open = !!(c && c.querySelector('[data-act="hgo"]')), sent = (document.querySelector('.pk-o .pk-st') || {}).textContent || '';
      const rb = c && c.querySelector('[data-act="pkre"][data-v="love"]'); if (rb) rb.click(); await w(300); const re = PK.inc[0].re, reCall = calls.some(x => x[1] === '/picks/react' && x[2].re === 'love');
      await w(1300); const seenCall = calls.some(x => x[1] === '/picks/seen');
      UI.frOpen = false; render(); await w(300); pkSendOpen(g.id, false); await w(200); const o = document.getElementById('pks'); o.querySelector('[data-pk="who"]').click(); o.querySelector('#pks-n').value = 'Hear this'; if (window.__shot) await window.__shot('picks-send'); o.querySelector('[data-pk="send"]').click(); await w(300);
      const post = calls.find(x => x[0] === 'POST' && x[1] === '/picks'), msg = o.querySelector('.pks-m').textContent; await w(1500); const closed = !document.getElementById('pks');
      window.accApi = __pk.api; ACC.token = __pk.token; ACC.me = __pk.me; ACX.fr = __pk.fr; ACX.frAt = __pk.frAt; PK.inc = []; PK.out = []; render(); await w(200);
      return { badge, wk, card: !!c, open, sent, re, reCall, seenCall, post: post ? post[2] : null, msg, closed }; });
    need("a friend's pick: shows under Activity with Open and reactions (sent to the Worker), the Friends button counts it, This week shows it, and Send it to a friend posts the album", r.card && r.wk && r.open && r.badge === '1' && /Loved it/.test(r.sent) && r.re === 'love' && r.reCall && r.seenCall && r.post && r.post.to === '0123456789abcdef' && r.post.note === 'Hear this' && /Sent to Mia/.test(r.msg) && r.closed, r); };
  // desktop: the page stays put through an open/close of the shelf's last album (12.01-ze); DLAST=1 runs just this at 1280 and 1920
  const lastAlbClose = async W => { const last = await page.evaluate(() => { const L = [...document.querySelectorAll('.hx .hxrow .hxsl[data-g]:not(.sg)')]; const e = L[L.length - 1]; if (!e) return ''; scrollTo(0, document.scrollingElement.scrollHeight); return e.dataset.g; });
    if (last) { await page.waitForTimeout(500); const y0 = await page.evaluate(g => ({ y: Math.round(scrollY), t: Math.round(document.querySelector('.hxsl[data-g="' + g + '"]').getBoundingClientRect().top) }), last);
      await page.evaluate(g => document.querySelector('.hxsl[data-g="' + g + '"]').click(), last); await page.waitForTimeout(1800); const y1 = await page.evaluate(() => Math.round(scrollY));
      const mid = await page.evaluate(async g => { const b = document.querySelector('.group.sleeve.gf [data-act="gfclose"]'); if (b) b.click(); const T = []; for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 90)); const e = document.querySelector('.hxsl[data-g="' + g + '"]'); T.push(e ? Math.round(e.getBoundingClientRect().top) : null); } return T; }, last); await page.waitForTimeout(1200);
      const y2 = await page.evaluate(g => ({ y: Math.round(scrollY), t: Math.round(document.querySelector('.hxsl[data-g="' + g + '"]').getBoundingClientRect().top), gf: !!document.querySelector('.group.sleeve.gf') }), last);
      if (process.env.DFILM) console.log("  last-album close", W, JSON.stringify({ last, y0, y1, y2, mid }));
      need(`desktop ${W}: closing the last album leaves the page where it was`, !y2.gf && Math.abs(y2.t - y0.t) <= 24 && mid.every(t => t != null && Math.abs(t - mid[0]) <= 4), { last, y0, y1, y2, mid }); } };
  // desktop: an open album that a redraw kept still follows its size changes (2026.12.23-e: the size watcher held on to the page from before the redraw and pinned the album at 0 px wide)
  const keptAlb = async W => { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)), g = () => document.querySelector('.group.sleeve.gf'), at = () => g() ? [Math.round(parseFloat(g().style.top)), Math.round(parseFloat(g().style.width))] : null;
      document.querySelectorAll('.hxsl[data-g]')[1].click(); await w(2200); render(); await w(300); const a = at(); if (!g()) return { a }; g().style.minHeight = (g().offsetHeight + 120) + 'px'; await w(300); const b = at(); g().style.minHeight = ''; await w(200); return { a, b }; });
    need(`desktop ${W}: an open album keeps its place when it changes size after a redraw`, r.a && r.b && r.b[1] > 300 && Math.abs(r.a[0] - r.b[0]) <= 2 && r.a[1] === r.b[1], r); if (await page.$('.group.sleeve.gf')) await close(); };
  // Stats: a day's bar is as tall as its number says (2026.12.23-j: bars above about three quarters of the busiest day were all squeezed to one height)
  const stCheck = async () => { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); UI.view = 'stats'; render(); await w(500);
      const b = [...document.querySelectorAll('button')].find(x => /Preview with fake/.test(x.textContent)); if (!b) return { b: false }; b.click(); await w(1800);
      const D = [...document.querySelectorAll('.stdw>span')].map(e => [parseFloat(e.querySelector('.pvmono').textContent.replace(/,/g, '')), e.querySelector('.pvgrow').offsetHeight]), mx = D.reduce((x, y) => y[0] > x[0] ? y : x, [0, 1]);
      const off = Math.max(...D.map(([n, h]) => Math.abs(h / mx[1] - n / mx[0]))); const back = [...document.querySelectorAll('button')].find(x => /Back to my stats/.test(x.textContent)); if (back) back.click(); await w(300); UI.view = null; render(); await w(200); return { b: true, D, off }; });
    need('stats: the Day of the week bars are as tall as their numbers', r.b && r.D.length === 7 && r.off < .03, r); };
  const blCheck = async () => { await page.evaluate(() => { UI.view = 'week'; UI.wkAnim = true; render(); }); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const c = document.querySelector('.wk-c.bl'); if (!c) return { card: false }; let all = 0, heard = 0; for (const a of S.music) for (const g of a.groups) { const b = blOf(g); if (b === null) continue; all++; if (b) heard++; }
      const rows = [...c.querySelectorAll('.bl-l button')], a0 = S.music[0], nx = a0.groups.filter(g => blOf(g) === 0).sort((x, y) => String(x.year).localeCompare(String(y.year)))[0]; return { card: true, n: c.querySelector('.bl-h b').textContent, want: String(all - heard), rows: rows.length, first: rows[0] ? rows[0].textContent : '', g: rows[0] ? rows[0].dataset.g : '', wantG: nx ? nx.id : '' }; });
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.wk-c.bl').scrollIntoView({ block: 'center' })); await page.waitForTimeout(1300); await page.screenshot({ path: path.join(OUT, 'backlog-week.png') }); }
    need('your backlog: This week counts the unheard albums and EPs and lists the closest artist with its next album', r.card && r.n === r.want && r.rows >= 1 && /Bench Artist 1/.test(r.first) && r.g === r.wantG, r);
    await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(300); };
  // scratch + secret groove (2026.12.13-l): the turntable record follows a drag and spins on; spinning a 10 backwards 1.5 turns shows its secret groove, a 9 has none; a drag isn't a tap
  const scrCheck = async () => { if (process.env.SHOTS) await page.exposeFunction('__shot', () => page.screenshot({ path: path.join(OUT, 'secret-groove.png') })).catch(() => {}); await page.evaluate(() => { window.__r2 = S.marks.a0g2 ? { ...S.marks.a0g2 } : null; S.marks.a0g2 = { ...(S.marks.a0g2 || {}), r: 10 }; touch(); render(); }); await page.waitForTimeout(300);
    let r = { open: false }; if (await open('a0g2')) { r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); document.querySelector('.group.sleeve.gf .ttb').click(); await w(900);
        const o = document.getElementById('ttm'), rec = o.querySelector('.ttm-rec'), b = rec.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, R = b.width * .35;
        const ev = (t, a) => rec.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, clientX: cx + R * Math.cos(a * Math.PI / 180), clientY: cy + R * Math.sin(a * Math.PI / 180) }));
        ev('pointerdown', 0); for (let a = -15; a >= -60; a -= 15) ev('pointermove', a); const mid = rec.style.transform; ev('pointerup', -60); rec.click(); await w(50); const playing = o.classList.contains('play');
        const egg0 = o.classList.contains('egg'); ev('pointerdown', 0); for (let a = -15; a >= -600; a -= 15) ev('pointermove', a); ev('pointerup', -600); await w(700);
        const egg = o.classList.contains('egg'), vis = +getComputedStyle(o.querySelector('.ttm-egg')).opacity, says = /run-out/.test(o.querySelector('.ttm-egg').textContent) && /a 10/.test(o.querySelector('.ttm-eg-h').textContent) && !!o.querySelector('.ttm-hint'); if (window.__shot) await window.__shot(); o.querySelector('.ttm-egg').click(); const away = !o.classList.contains('egg'); ttClose(true); return { open: true, mid, playing, egg0, egg, vis, says, away }; });
      await close(); }
    await page.evaluate(() => { if (window.__r2) S.marks.a0g2 = window.__r2; else delete S.marks.a0g2; touch(); render(); }); await page.waitForTimeout(200);
    const nine = (await open('a0g0')) ? await page.evaluate(async () => { document.querySelector('.group.sleeve.gf .ttb').click(); await new Promise(q => setTimeout(q, 700)); const n = !document.querySelector('#ttm .ttm-egg'); ttClose(true); return n; }) : null; if (nine !== null) await close();
    need('scratch + secret groove: the record follows a drag (not taken as a tap), a 10 spun backwards shows its secret groove (says what it is, tap puts it away), an 8.5 has none', r.open && /rotate\(/.test(r.mid) && r.playing && !r.egg0 && r.egg && r.vis > .5 && r.says && r.away && nine === true, { ...r, nine }); };
  // liner notes page (2026.12.13-m): More › Liner notes page opens a printable insert with the score, song rows and their scores; print hides everything else; Close removes it
  // LXR=1: going back to the library, the sleeves on screen rise in one after another and none is left waiting (2026.12.22-g)
  const lxrCheck = async () => { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)); UI.view = null; UI.tab = 'music'; UI.libOpen = false; render(); await w(400);
      document.querySelector('[data-act="hback"]').click(); const seen = new Set(), delays = new Set(); let waited = 0; const t0 = performance.now();
      while (performance.now() - t0 < 1500) { document.querySelectorAll('#lx .lgrid>.tile').forEach(e => { if (e.classList.contains('lxwait')) waited++; for (const a of e.getAnimations()) if (a.animationName === 'lxTile') { seen.add(e.dataset.id); delays.add(a.effect.getTiming().delay); } }); await new Promise(requestAnimationFrame); }
      await w(1300); const lx = document.querySelector('#lx'); const o = { seen: seen.size, delays: delays.size, waited: waited > 0, left: document.querySelectorAll('.lxwait').length, done: !!lx && !lx.classList.contains('libin') && !lx.classList.contains('lxq'), shown: [...document.querySelectorAll('#lx .lgrid>.tile')].every(e => +getComputedStyle(e).opacity === 1) };
      UI.libOpen = false; render(); await w(500); return o; });
    need('library: the sleeves rise in one after another, none left waiting', r.seen >= 1 && (r.seen < 4 || r.delays >= 3) && r.left === 0 && r.done && r.shown, r); };
  // COL=1: Collection in the page look: add a record by hand, filter and search, open it, edit it, and the record viewer over everything (2026.12.22-e)
  const colCheck = async () => { const r = await page.evaluate(async () => { const w = ms => new Promise(q => setTimeout(q, ms)), $ = s => document.querySelector(s), keep = [window.PB_OWNER, S.collection], o = {};
      window.PB_OWNER = 1; S.collection = [{ id: 'cw', title: 'Wanted', artist: 'Someone', wish: 1, added: 1 }]; UI.view = 'collection'; UI.colOpen = null; render(); await w(300);
      $('#colhand>summary').click(); const f = $('[data-form="colhand"]'); f.artist.value = 'Bench Artist 1'; f.title.value = 'Hand Added'; f.color.value = 'red'; f.requestSubmit(); await w(400);
      o.added = colAll().length === 2; o.sub = $('.pvcol .pvsub').textContent; $('[data-act="colf"][data-v="wish"]').click(); await w(200); o.wish = document.querySelectorAll('.pvcol .rec').length;
      $('[data-act="colf"][data-v="all"]').click(); await w(200); const q = $('#col-q'); q.value = 'hand'; q.dispatchEvent(new Event('input', { bubbles: true })); await w(150); o.found = document.querySelectorAll('.pvcol .rec').length;
      q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); await w(100); const x = colAll().find(c => c.title === 'Hand Added'); if (UI.colOpen !== x.id) { $('.rec-hit[data-id="' + x.id + '"]').click(); await w(300); }
      if (!$('[data-form="coledit"]')) { $('.rd-acts [data-act="coledit"]').click(); await w(300); } const e = $('[data-form="coledit"]'); e.label.value = 'Bench Records'; e.requestSubmit(); await w(300); o.label = colAll().find(c => c.id === x.id).label;
      $('[data-act="vopen"]').click(); await w(700); const t = document.elementFromPoint(innerWidth / 2, 40); o.over = !!(t && t.closest('.vw')); $('[data-act="vclose"]').click(); await w(200);
      [window.PB_OWNER, S.collection] = keep; UI.view = null; UI.colOpen = null; UI.colF = null; UI.colQ = ''; touch(); render(); return o; });
    need('Collection: add by hand, filter, search, edit, and the record viewer covers the page', r.added && /1 on the shelf/.test(r.sub) && r.wish === 1 && r.found === 1 && r.label === 'Bench Records' && r.over, r); };
  const lnpCheck = async () => { let r = { open: false }; if (await open('a0g0')) { r = await page.evaluate(async () => { S.marks.a0g0t0 = { ...(S.marks.a0g0t0 || {}), nt: 'the opener' }; const b = document.querySelector('.group.sleeve.gf [data-act="lnpg"]'); if (!b) return { open: true, btn: false }; b.click(); await new Promise(q => setTimeout(q, 400));
        const o = document.getElementById('lnp'); if (!o) return { open: true, btn: true, page: false }; const rows = o.querySelectorAll('.lnp-tr li').length, sc = (o.querySelector('.lnp-sc') || {}).textContent || '', s1 = o.querySelector('.lnp-tr li .s').textContent, nt = !!o.querySelector('.lnp-tr li em');
        const ok = { open: true, btn: true, page: true, rows, sc, s1, nt, cls: document.documentElement.classList.contains('lnpon') }; return ok; });
      if (process.env.SHOTS && r.page) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'liner-notes-page.png') }); }
      if (r.page) { await page.emulateMedia({ media: 'print' }); r.printOnly = await page.evaluate(() => [...document.body.children].filter(x => x.id !== 'lnp' && !/^(SCRIPT|STYLE)$/.test(x.tagName)).every(x => getComputedStyle(x).display === 'none') && getComputedStyle(document.getElementById('lnp')).display !== 'none'); await page.emulateMedia({ media: 'screen' });
        r.closed = await page.evaluate(() => { document.querySelector('#lnp [data-ln="close"]').click(); return !document.getElementById('lnp') && !document.documentElement.classList.contains('lnpon'); }); }
      await page.evaluate(() => { if (S.marks.a0g0t0) delete S.marks.a0g0t0.nt; touch(); }); await close(); }
    need('liner notes page: More opens the printable insert with the album score, every song and its score and note; print shows only it; Close removes it', r.page && r.rows === 14 && /8\.5/.test(r.sc) && r.s1 === '5' && r.nt && r.cls && r.printOnly && r.closed, r); };
  // share a shelf (2026.12.13-n): Desert island 10's Share makes a 1080-wide picture of the shelf in the share sheet
  const shshCheck = async () => { await page.evaluate(() => { window.__isl = S.isl; const ids = [...shBy(rhAll(true)).keys()].slice(0, 4); S.isl = { ids: [...ids, ...Array(10 - ids.length).fill(null)], log: [] }; touch(); UI.view = 'history'; UI.hp = 'shelves'; UI.hAnim = true; render(); }); await page.waitForTimeout(500);
    const go = await click('.isl [data-act="shshare"]', false);
    const r = await page.evaluate(() => new Promise(res => { const t0 = Date.now(); const f = () => { const im = document.querySelector('#shr img.yr-img'); if (im && im.complete && im.naturalWidth) return res({ w: im.naturalWidth, h: im.naturalHeight }); if (Date.now() - t0 > 8000) return res({ w: 0, err: (document.querySelector('#shr .shr-prev') || {}).textContent }); setTimeout(f, 150); }; f(); }));
    if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'share-shelf.png') }); }
    await page.evaluate(() => { shareClose(); S.isl = window.__isl; UI.view = null; touch(); render(); }); await page.waitForTimeout(300);
    need('share a shelf: Desert island 10 Share makes a 1080-wide picture in the share sheet', go && r.w === 1080 && r.h > 700, { go, ...r }); };
  // first listen from Next record (2026.12.13-o): the artist page's Next record (unheard) offers First listen; it opens the album and starts First listen; This week's card does too
  const flnxCheck = async () => { await page.evaluate(() => { UI.view = null; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(500);
    if (process.env.SHOTS) { await page.evaluate(() => { const e = document.querySelector('.hxnxw'); if (e) e.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, 'flnx-artist.png') }); }
    const nxT = await page.evaluate(() => { const b = document.querySelector('.hxnxw .hxnx b'); return b ? b.textContent : ''; });
    const go = await click('.hxnxw .flnx', false); await page.waitForTimeout(2600);
    const r1 = await page.evaluate(() => { const o = document.getElementById('flx'); return { alb: !!document.querySelector('.group.sleeve.gf'), fl: !!o, t: o ? o.querySelector('.flr-hd b').textContent : '' }; });
    await page.evaluate(() => flClose(true)); if (r1.alb) await close();
    await page.evaluate(() => { UI.view = 'week'; UI.wkAnim = true; render(); }); await page.waitForTimeout(500); const go2 = await click('.wk-c .flnx', false); await page.waitForTimeout(3000);
    const r2 = await page.evaluate(() => { const o = document.getElementById('flx'); return { alb: !!document.querySelector('.group.sleeve.gf'), fl: !!o }; });
    await page.evaluate(() => flClose(true)); if (r2.alb) await close();
    need('first listen from Next record: the artist page and This week cards open the album and start First listen', go && r1.fl && !!nxT && r1.t.startsWith(nxT) && go2 && r2.fl, { go, nxT, r1, go2, r2 }); };
  // SV=1 runs only this. Saving rated songs to Spotify: 6+ is liked, 8+ also goes to the picked playlist, under 6 and slips do nothing, a song goes once, a failed send waits
  const svCheck = async () => { const r = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), f0 = window.fetch, api0 = window.spApi, was = { cfg: S.cfg, sy: { ...SY }, wk: SPX.wk, marks: JSON.stringify(S.marks) }, sent = []; let down = false;
      const its = []; for (const a of S.music) for (const g of a.groups) for (const i of g.items) if (its.length < 6 && !its.some(x => x.i.title === i.title)) its.push({ a, i });
      S.cfg = { ...(S.cfg || {}), spotify: '0123456789abcdef0123456789abcdef', spsave: { on: true, list: 'L'.repeat(22), name: 'Best' } }; Object.assign(SY, { url: 'https://w.test', key: 'k', wv: 40 }); SPX.wk = { connected: true, save: true };
      const tid = n => String(n).padStart(22, 'T'), trk = n => ({ id: tid(n), name: songShow(its[n].i).t, artists: [{ name: its[n].a.name }] });
      window.spApi = async p => p.startsWith('search') ? { tracks: { items: its.map((x, n) => n).filter(n => n !== 4).map(trk) } } : { tracks: { items: [] } };
      const lists = new Set(); let copies = 0, copyOk = false; window.fetch = async (u, o) => { if (String(u).includes('/spotify/copy')) { copies++; return new Response(JSON.stringify({ to: 'C'.repeat(22), copied: 3, skipped: 0, total: copyOk ? 3 : 2, ok: copyOk })); } if (!String(u).includes('/spotify/save')) return new Response('null', { status: 404 }); if (down) return new Response('{}', { status: 502 }); const b = JSON.parse(o.body); sent.push(b); if (b.list) lists.add(b.list); return new Response(JSON.stringify({ liked: b.like.length > 0, unliked: (b.unlike || []).length > 0, added: b.add.map(x => x.id), had: [], removed: (b.rem || []).map(x => x.id), gone: [] })); };
      const rate = (n, v) => rateCommit({ dataset: { rate: its[n].i.id }, value: v }), go = async () => { clearTimeout(SVS.t); await svFlush(); clearTimeout(SVS.t); };
      for (const x of its) delete S.marks[x.i.id];
      S.marks[its[5].i.id] = { r: 9, done: true }; rate(5, 7); rate(5, 9);   /* an old score moved and put straight back: nothing to send */
      rate(0, 5.5); rate(1, 7); rate(2, 8); rate(3, 9); rate(3, 4); rate(4, 9); await go(); const unsafe = sent.flatMap(b => b.add).length === 0 && copies === 1; sent.length = 0; for (const n of [1, 2]) { S.svd[canonK(its[n].i.id)] = 0; svQ()[its[n].i.id] = { t: 1, w: 0, r0: 0 }; } copyOk = true; SVS.cerr = ''; await go();
      const a = sent.slice(), miss = svMiss().length, toast = (document.querySelector('.pbtoast') || {}).textContent || ''; sent.length = 0;
      rate(1, 7.5); rate(2, 9); await go(); const again = sent.length; rate(1, 8); await go(); const up = sent.slice(); sent.length = 0;
      down = true; rate(0, 6); await go(); const kept = Object.keys(svQ()).length; down = false; await go(); const late = sent.slice();
      const k5 = its[5].i.id, btn0 = /svadd/.test(rateMeter(k5, 'x', '', { a: 'a', g: 'g' })); sent.length = 0; svAdd(k5); await go(); const old5 = sent.slice(), btn1 = /svadd/.test(rateMeter(k5, 'x', '', { a: 'a', g: 'g' }));
      sent.length = 0; const k2 = its[2].i.id; rate(2, 7); await go(); rate(2, 5); await go(); rate(2, 8.5); await go(); const clr = () => { svClear(k2); delete S.marks[k2]; }; clr(); await w(5); await go(); const down1 = sent.slice(); sent.length = 0;
      delete S.svd[canonK(k5)]; S.marks[k5] = { r: 6, done: true }; rate(5, 8); await go(); const oldUp = sent.slice(); sent.length = 0; delete S.svd[canonK(k5)]; S.marks[k5] = { r: 9, done: true }; rate(5, 5); await go(); const oldDn = sent.slice(); sent.length = 0;
      const g5 = grpOfItem(k5), m5 = S.marks[g5.id]; S.marks[g5.id] = { r: 7, ls: [{ r: 7, d: '' }, { r: 0, d: '' }] }; rate(5, 9); await go(); const relis = sent.slice(); sent.length = 0;   /* second listen: raised, then the same score given again on an album Spotify never got, then that listen removed */
      delete S.svd[canonK(k5)]; S.marks[k5] = { r: 9, done: true }; S.marks[g5.id] = { r: 7, ls: [{ r: 7, d: '', s: { ...lsSnap(g5), [k5]: { r: 4, done: true } } }, { r: 7, d: '', c: [k5], up: 1 }] }; await go(); const carr = sent.length; rate(5, 9); await go(); const conf = sent.slice(); sent.length = 0; lsRemove(g5); await go(); const gone = sent.slice(); sent.length = 0; if (m5) S.marks[g5.id] = m5; else delete S.marks[g5.id];
      sent.length = 0; await svCopy(); await go(); const re = sent.slice();   /* a new copy: 8s go in again, a song taken off comes off again, a 6 is left alone */
      const lf = [], f2 = window.fetch; window.fetch = async (u, o) => { if (!String(u).includes('/spotify/lift')) return f2(u, o); lf.push(JSON.parse(o.body)); return new Response(JSON.stringify({ moved: 3, n: 3 })); };
      const g1 = grpOfItem(its[1].i.id), m1 = S.marks[g1.id]; S.marks[g1.id] = { r: 8, rd: '2026-01-01' }; rate(1, 9); await go(); const lf0 = lf.length; lsNew(g1); await go(); const lf1 = lf.length; rate(1, 9); await go(); rate(2, 7); await go(); const lift = { lf: lf.slice(), lf0, lf1, t: g1.title, a: its[1].a.name, song: songShow(its[1].i).t }; window.fetch = f2; if (m1) S.marks[g1.id] = m1; else delete S.marks[g1.id];
      const td = [], f1 = window.fetch; window.fetch = async (u, o) => { if (!String(u).includes('/spotify/tidy')) return f1(u, o); td.push(JSON.parse(o.body)); return new Response(JSON.stringify(td.length === 1 ? { moved: 2, more: true } : td.length === 2 ? { moved: 1, snap: 'sn', at: 9e12 } : { same: true })); };
      for (let i = 0; i < 2; i++) { SVS.tidyAt = 0; await svTidy(); clearTimeout(SVS.t); } await svTidy(); const tidy = { td, t: (document.querySelector('.pbtoast') || {}).textContent || '', tid: svCfg().bak.tid }; window.fetch = f1; localStorage.removeItem('pb_svsnap');
      const row = svRow(); SPX.wk.save = false; const ask = svRow(); SPX.wk = { connected: true }; const old = svRow();
      window.fetch = f0; window.spApi = api0; S.cfg = was.cfg; for (const k in SY) delete SY[k]; Object.assign(SY, was.sy); SPX.wk = was.wk; S.marks = JSON.parse(was.marks); delete S.svd; SVS.q = {}; SVS.miss = []; localStorage.removeItem('pb_svq'); localStorage.removeItem('pb_svmiss'); touch(); render();
      return { a, miss, toast, unsafe, safe: copies === 3, lists: [...lists], btn: btn0 && !btn1, old5, down1, oldUp, oldDn, relis, carr, conf, gone, re, tidy, lift, t2: tid(2), t5: tid(5), again, up, kept, left: late, T: [0, 1, 2].map(tid), row: /svtog/.test(row) && /svlists/.test(row), ask: /svgo/.test(ask), old: !/svgo|svtog/.test(old) }; });
    const one = r.a[0] || { like: [], add: [] };
    need('Spotify save: 6+ is liked, 8+ also goes to the playlist, a slip, a low score and a score put straight back send nothing', r.a.length === 1 && String(one.like.slice().sort()) === String([r.T[1], r.T[2]]) && String(one.add.map(x => x.id)) === r.T[2] && r.miss === 1, r);
    need('Spotify save: a song goes once, and 7 raised to 8 only adds the playlist', r.again === 0 && r.up.length === 1 && !r.up[0].like.length && r.up[0].add[0].id === r.T[1], r);
    need('Spotify save: playlist changes wait for a complete copy, go only to the copy, and never to the original', r.unsafe && r.safe && r.lists.length === 1 && r.lists[0] === 'C'.repeat(22), r);
    need('Spotify save: an old score left alone goes only by its own button', r.btn && r.old5.length === 1 && r.old5[0].like[0] === r.t5 && r.old5[0].add[0].id === r.t5, r);
    { const n = b => b && [b.like, b.unlike, b.add.map(x => x.id), b.rem.map(x => x.id)].map(x => (x || []).join()).join('/'), D = r.down1, a = r.t2, o = r.t5;
      need('Spotify save: sliding down or deleting a score takes the song off, moving it back up adds it', D.length === 4 && n(D[0]) === `///${a}` && n(D[1]) === `/${a}//` && n(D[2]) === `${a}//${a}/` && n(D[3]) === `/${a}//${a}`, r.down1);
      need('Spotify save: an old score moved over a line counts too', r.oldUp.length === 1 && n(r.oldUp[0]) === `${o}//${o}/` && r.oldDn.length === 1 && n(r.oldDn[0]) === `/${o}//${o}` , [r.oldUp, r.oldDn]);
      need('Spotify save: on a second listen the newest score decides, a carried-over one sends nothing, and removing the listen goes back', r.relis.length === 1 && n(r.relis[0]) === `${o}//${o}/` && r.carr === 0 && r.conf.length === 1 && n(r.conf[0]) === `${o}//${o}/` && r.gone.length === 1 && n(r.gone[0]) === `/${o}//${o}`, [r.relis, r.carr, r.conf, r.gone]); }
    need('Spotify save: a new copy gets the 8s and the removals again, and nothing else is touched', r.re.length === 1 && r.re[0].add.some(x => x.id === r.T[1]) && r.re[0].rem.map(x => x.id).includes(r.T[2]) && !JSON.stringify(r.re).includes(r.T[0]), r.re);
    { const U = r.lift; need('Spotify save: a second listen moves the album to the top of the copy, once, with its first score and not before', U.lf0 === 0 && U.lf1 === 0 && U.lf.length === 1 && U.lf[0].list === 'C'.repeat(22) && U.lf[0].al.includes(U.t) && U.lf[0].a.includes(U.a) && U.lf[0].songs.includes(U.song), U); }
    { const T = r.tidy; need('Spotify save: music added in Spotify is sorted into the copy only, in as many goes as it takes, then only looked at when something changed', T.td.length === 3 && T.td.every(b => b.list === 'C'.repeat(22)) && T.td[2].snap === 'sn' && T.td[2].since === 9e12 && T.tid === 9e12 && /Sorted 3 songs/.test(T.t), T); }
    need('Spotify save: a failed send waits and goes later', r.kept === 1 && r.left.length === 1 && r.left[0].like[0] === r.T[0], r);
    need('Spotify save: Settings shows the switch and picker, or asks for the sign-in', r.row && r.ask && r.old, r); };
  if (process.env.SV) { await load(); await svCheck(); if (process.env.SHOTS) { const id = await page.evaluate(() => { S.cfg = { ...(S.cfg || {}), spotify: '0'.repeat(32), spsave: { on: true } }; Object.assign(SY, { url: 'https://w.test', key: 'k', wv: 40 }); const i = lsGrp('a0g3').items[1].id; S.marks[i] = { r: 8, done: true }; render(); return i; });
    await open('a0g3'); await click(`.group.sleeve.gf .track.sl-t[data-id="${id}"]`); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, 'sv-card.png') }); } const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.FLNX) { await load(); await flnxCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.SHSH) { await load(); await shshCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.LNP) { await load(); await lnpCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.SCR) { await load(); await scrCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.ST) { await load(); await stCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.YE) { await load(); await yeCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.RSD) { await load(); await rsdCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.FRC) { await load(); await frcCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.RCU) { await load(); await rcCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.FM) { await load(); await fmCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.PK) { await load(); await pkCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.PCSHOT) { await page.setViewportSize({ width: 1440, height: 900 }); await page.evaluate(() => sessionStorage.setItem('__seeded', '1')); await load(); await fmCheck(); await frcCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }   // PCSHOT=1 SHOTS=1: Who they work with and Side by side at 1440 wide (FL=1 isn't here: its no-full-redraw part is phone only)
  if (process.env.DLAST) { for (const [W, H] of [[1280, 800], [1920, 1080]]) { await page.setViewportSize({ width: W, height: H }); await page.evaluate(() => sessionStorage.setItem('__seeded', '1')); await load(); await keptAlb(W); await lastAlbClose(W); } const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.BL) { await load(); await blCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.LXR) { await load(); await lxrCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.COL) { await load(); await colCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.WANT) { await load(); await wantCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.YS) { await load(); await ysCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.DUST) { await load(); await dustCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.TT) { await load(); await ttCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.SESS) { await load(); await ssCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.FL) { await load(); await flCheck(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.NMGO) { await nmPiece(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (process.env.VERBOX) { await verBox(); const e = new Error('smoke'); e.smoke = 1; throw e; }   // VERBOX=1: only the live/remix box check (with SHOTS=1, its phone and desktop pictures)
  if (process.env.DXSHELF) { await dxShelf(); const e = new Error('smoke'); e.smoke = 1; throw e; }
  if (!process.env.SKIPALB) {
  const A = 'a0g2', t0 = A + 't0', t1 = A + 't11';
  const meshAt = () => page.evaluate(() => { const m = document.querySelector('.hx .hxbg>.hmesh'); if (!m) return null; const r = m.getBoundingClientRect(), c = getComputedStyle(m);
    let h = 0; const s = c.backgroundImage + '|' + [...m.children].map(e => e.getAttribute('style') || '').join('|'); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return { top: Math.round(r.top), h }; });
  await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(500);
  const mesh0 = await meshAt();
  { const w0 = await where('a0g1'); if (await open('a0g1')) still('nothing moves behind as an album closes', await watchClose(w0), w0); else need('album opens (a0g1)', false); }
  const wA = await where(A);
  need('album opens', await open(A));
  await rate(t0, 7); need('rating saved', ((await mark(t0)) || {}).r === 7, await mark(t0)); need('rating shows on the song', (await rowNum(t0)) === '7', await rowNum(t0));
  await rate(t0, 8.5); need('re-rating saved', ((await mark(t0)) || {}).r === 8.5, await mark(t0)); need('re-rating shows', (await rowNum(t0)) === '8.5', await rowNum(t0));
  await click(`.group.sleeve.gf .track.sl-t[data-id="${t0}"]`, false); await page.waitForTimeout(250); await click('.rater [data-act="rclear"]'); await page.waitForTimeout(300); await click('.rater [data-act="rclose"]');
  need('Clear removes the rating', !((await mark(t0)) || {}).r, await mark(t0));
  await rate(t0, 7);
  const before = !!((await mark(t1)) || {}).done; const found = await click(`.group.sleeve.gf [data-act="tog"][data-id="${t1}"]`);
  need('heard toggles', !!((await mark(t1)) || {}).done !== before, { found, before, after: await mark(t1), st: await page.evaluate(() => ({ rOpen: UI.rOpen, rClosing: UI.rClosing, gfp: !!GFP })) });
  // album score: the sticker on the jacket opens the album's own card
  if (await click('.group.sleeve.gf .gfph-stk', false)) { await page.waitForTimeout(250);
    await page.evaluate(() => { const el = document.querySelector('.rater .rt-s'); el.value = '8'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); });
    await page.waitForTimeout(150); await click('.rater [data-act="rclose"]');
    const stk = await page.evaluate(() => { const b = document.querySelector('.group.sleeve.gf .gfph-stk b'); return b ? b.textContent.trim() : ''; });
    need('album score saved and on the sticker', ((await mark(A)) || {}).r === 8 && stk === '8', { mark: await mark(A), stk }); }
  else need('album score sticker is there', false);
  // Leave out of avg, on and off again
  await click(`.group.sleeve.gf .track.sl-t[data-id="${t0}"]`, false); await page.waitForTimeout(250);
  await click('.rater [data-act="romit"]', false); const om1 = !!((await mark(t0)) || {}).x;
  await click('.rater [data-act="romit"]', false); const om2 = !!((await mark(t0)) || {}).x;
  await click('.rater [data-act="rclose"]');
  need('Leave out of avg toggles', om1 && !om2, { om1, om2 });
  { const pools = () => page.evaluate(() => [...document.querySelectorAll('.hx .hmesh:not(.hghost) .fl')].map(n => n.getAnimations().filter(a => a.animationName).map(a => Math.round((a.currentTime || 0) - (a.effect.getTiming().delay || 0)))));
    await page.evaluate(() => renderSoon()); await page.waitForTimeout(400);   /* a background update under the album, so the page behind is redrawn on close */
    const p1 = await pools(); await page.evaluate(() => document.querySelectorAll('.hx .hmesh .fl').forEach(n => n._old = 1));
    const wc = await watchClose(wA, pools); need('album closes', wc.shut); const p2 = wc.got; delete wc.got; still('nothing moves behind after rating and a background update', wc, wA); 
    // the page behind redraws on close; its drifting color pools must carry on from where they were (each animation, not only the first)
    // every pool and every animation on it moved on by the same time; a restart would put them out of step
    const ds = p1.length && p2.length === p1.length ? p1.flatMap((a, i) => a.map((t, k) => (p2[i][k] || 0) - t)) : [];
    const spread = ds.length ? Math.max(...ds) - Math.min(...ds) : -1;
    const rebuilt = await page.evaluate(() => { const n = document.querySelector('.hx .hmesh .fl'); return !!n && !n._old; });
    need('color pools carry on through the close', rebuilt && ds.length > 0 && Math.min(...ds) >= 0 && spread < 300, { rebuilt, ds, p1, p2 }); }
  // a new artist color glides in instead of snapping (the pools' colors are re-dealt after a rating)
  { const g = await page.evaluate(() => new Promise(r => { const h = document.querySelector('.hero[data-aid]'), b = h && h.querySelector('.hmesh:not(.hghost) .fb.b0'); if (!b) return r(null);
      const was = getComputedStyle(b).getPropertyValue('--fbc').trim(), old = h.style.getPropertyValue('--hc0'); h.style.setProperty('--hc0', 'rgb(255, 0, 0)');
      setTimeout(() => { const mid = getComputedStyle(b).getPropertyValue('--fbc').trim(); setTimeout(() => { const end = getComputedStyle(b).getPropertyValue('--fbc').trim(); h.style.setProperty('--hc0', old); r({ was, mid, end }); }, 1500); }, 250); }));
    need('artist colors glide to new ones', !!g && g.mid !== g.was && g.mid !== g.end && /255, 0, 0/.test(g.end), g); }
  // Mark all heard on another album
  { const w4 = await where('a0g4'); if (await open('a0g4')) { await click('.group.sleeve.gf [data-act="grpall"]');
    need('Mark all heard checks every song', await page.evaluate(() => S.music[0].groups[4].items.every(i => (S.marks[i.id] || {}).done)));
    { const l = await page.evaluate(() => { const b = document.querySelector('.group.sleeve.gf [data-act="grpall"]'), r = b && b.getBoundingClientRect(), sh = b && b.closest('.group.sleeve.gf').getBoundingClientRect(); return b ? { t: b.textContent.trim(), w: Math.round(r.width), inside: r.right <= Math.min(innerWidth, sh.right) && b.scrollWidth <= b.clientWidth + 1 } : null; });
      need('the all-heard button says what it does, and fits', !!l && l.t === 'Uncheck all' && l.inside, l); }
    still('nothing moves behind after Mark all heard', await watchClose(w4), w4); } }
  // things that finish in the background (song lengths from Apple, photos, sync) only patch an open album, never redraw the page under it
  if (await open('a0g5')) { const r = await page.evaluate(async () => { const g = S.music[0].groups[5], rf = window.renderFull; let full = 0; window.renderFull = function () { full++; return rf.apply(this, arguments); };
      g.items.forEach((i, k) => { i.ms = 180000 + k * 1000; }); renderSoon(); await new Promise(r => setTimeout(r, 400)); window.renderFull = rf; return { full, open: !!document.querySelector('.group.sleeve.gf') }; });
    need('a background update under an open album patches it (no page redraw)', r.full === 0 && r.open, r);
    need('the page catches up after closing', (await close()) && await page.evaluate(() => !document.querySelector('.group.sleeve.gf'))); }
  if (process.env.SMOKE) { const e = new Error('smoke'); e.smoke = 1; throw e; }   // npm run smoke: the core album checks above (open, rate, re-rate, clear, heard, album score, close, background update) and stop
  // accessibility in an open phone album: every button and control has a name, a rated song's row says its score in words,
  // and an album opened from the keyboard takes focus (and gives it back to its tile on close). A tap moves no focus (that cost rating taps ~6 ms).
  const kbOpen = async g => { await page.evaluate(t => { const e = document.querySelector(t); if (e) e.scrollIntoView({ block: 'center' }); }, tile(g)); await page.waitForTimeout(200);
    await page.keyboard.press('Shift'); await page.evaluate(t => document.querySelector(t).focus(), tile(g)); await page.keyboard.press('Enter'); await page.waitForTimeout(2600); await settle(page); return !!(await page.$('.group.sleeve.gf')); };
  if (await kbOpen('a0g2')) { const a = await page.evaluate(() => { const g = document.querySelector('.group.sleeve.gf');
      const nm = e => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(' ').map(i => (document.getElementById(i) || {}).textContent || '').join(' ') || e.textContent || e.getAttribute('title') || (e.querySelector('img[alt]') || {}).alt || '').trim();
      const ctl = [...g.querySelectorAll('button, [role="button"], a[href], input, select, [tabindex]:not([tabindex="-1"])')].filter(e => e.offsetParent !== null || e.getClientRects().length);
      const noName = ctl.filter(e => !nm(e)).map(e => e.tagName.toLowerCase() + [...e.classList].slice(0, 3).map(c => '.' + c).join('') + (e.dataset.act ? '[' + e.dataset.act + ']' : ''));
      const row = g.querySelector('.track.sl-t.rated') || null, rn = row ? (row.getAttribute('aria-label') || row.textContent || '').replace(/\s+/g, ' ').trim() : '';
      const f = document.activeElement; return { n: ctl.length, noName: [...new Set(noName)], rated: rn.slice(0, 140), focusIn: !!(f && g.contains(f)), focus: f ? f.tagName.toLowerCase() + [...f.classList].slice(0, 2).map(c => '.' + c).join('') : null }; });
    need('a11y: every control in the open album has a name', !a.noName.length, a);
    need('a11y: a rated song says its score in words', /rated|score|out of|\/ ?10/i.test(a.rated), a.rated);
    need('a11y: an album opened from the keyboard takes focus', a.focusIn, a.focus);
    await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await settle(page);
    const back = await page.evaluate(t => ({ shut: !document.querySelector('.group.sleeve.gf'), onTile: document.activeElement === document.querySelector(t) }), tile('a0g2'));
    need('a11y: closing from the keyboard puts focus back on the record', back.shut && back.onTile, back);
    if (!back.shut) await close(); }
  // sync failing, slow, bringing a newer log, or needing a choice, all with an album open: the album is only patched, never a page redraw under it
  { const SH = 'https://sync.bench.invalid'; let mode = 'fail';
    await page.route(SH + '/**', async r => { if (mode === 'fail') return r.abort();
      if (mode === 'slow') { await new Promise(z => setTimeout(z, 2500)); return r.fulfill({ status: 503, body: '' }).catch(() => {}); }
      const j = await page.evaluate(() => Object.assign(JSON.parse(JSON.stringify(S)), { mtime: (S.mtime || 0) + 5000 })); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); });
    const res = {};
    for (const m of ['fail', 'slow', 'newer', 'choice']) { mode = m;
      if (!(await open('a0g5'))) { res[m] = 'album did not open'; continue; }
      res[m] = await page.evaluate(async ([m, SH]) => { const rf = window.renderFull; let full = 0; window.renderFull = function () { full++; return rf.apply(this, arguments); };
        SY.url = SH; SY.key = 'bench'; SY.last = m === 'choice' ? (S.mtime || 1) - 1 : (S.mtime || 0); SYS.status = 'idle';
        try { await pull(); } catch (e) {} await new Promise(r => setTimeout(r, 500));
        const st = SYS.status; window.renderFull = rf; SY.url = ''; SY.key = ''; SYS.status = 'off'; SYS.remote = null; return { full, st, open: !!document.querySelector('.group.sleeve.gf') }; }, [m, SH]);
      await close(); await page.waitForTimeout(400); }
    await page.unroute(SH + '/**'); await page.evaluate(() => { saveSync(); render(); }); await page.waitForTimeout(400);
    const want = { fail: 'error', slow: 'error', newer: 'ok', choice: 'conflict' };
    need('sync failing, slow, newer or needing a choice under an open album: no page redraw', Object.entries(res).every(([m, r]) => r && r.full === 0 && r.open && r.st === want[m]), res); }
  // profile from another device (2026.12.10-w): a photo changed on the phone reaches this device on start / coming back, and a save sent here meanwhile wins
  { const r = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), f0 = window.fetch, was = JSON.stringify(ACC), P = 'data:image/jpeg;base64,QUJD';
      let reply = { name: 'Bench', pic: P, hue: 200, share: true, owner: false, rated: 0, code: 'x' };
      window.fetch = (u, o) => /\/acct\/me$/.test(String(u)) && (!o || o.method === 'GET') ? Promise.resolve(new Response(JSON.stringify({ me: reply, token: 't2' }), { status: 200 })) : f0(u, o);
      ACC.token = 't1'; ACC.me = { name: 'Bench', pic: '', hue: null, share: true, owner: false, code: 'x' };
      accMeFresh(true); await w(300); const got = ACC.me.pic === P && ACC.token === 't2';
      accMeFresh(false); const throttled = true; ACX.saveAt = Date.now() + 1; reply = Object.assign({}, reply, { pic: '' }); accMeFresh(true); await w(300); const kept = ACC.me.pic === P;
      window.fetch = f0; ACX.saveAt = 0; Object.assign(ACC, JSON.parse(was)); if (!JSON.parse(was).me) ACC.me = null; saveAcc(); render(); return { got, kept, throttled }; });
    need('profile: a photo changed on another device arrives here, a save made here meanwhile is not overwritten', r.got && r.kept, r); }
  // the skip list (2026.12.03-j): a song rated 4 or lower is faded with a Skip mark, patched in the open album
  if (await open('a0g3')) { const r = await page.evaluate(async () => { const g = S.music[0].groups[3], i = g.items[1], was = S.marks[i.id] ? { ...S.marks[i.id] } : null, rf = window.renderFull; let full = 0;
      window.renderFull = function () { full++; return rf.apply(this, arguments); }; S.marks[i.id] = { ...(S.marks[i.id] || {}), r: 3, done: true }; UI.gfQ = true; touch(); render(); await new Promise(r => setTimeout(r, 400));
      const row = document.querySelector('.group.sleeve.gf .track.sl-t[data-id="' + i.id + '"]'), out = { skip: !!row && row.classList.contains('skip'), mark: !!row && !!row.querySelector('.skt'), full };
      window.renderFull = rf; if (was) S.marks[i.id] = was; else delete S.marks[i.id]; UI.gfQ = true; touch(); render(); return out; });
    need('skip list: a song rated 4 or lower is faded with a Skip mark (patched)', r.skip && r.mark && r.full === 0, r); await close(); }
  // song notes (2026.12.03-k): written in a song's rating card, printed under its title, patched (no page redraw), and cleared again
  if (await open('a0g3')) { const r = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), el = () => document.querySelector('.group.sleeve.gf'), g = S.music[0].groups[3], i = g.items[2];
      const row = () => el().querySelector('.track.sl-t[data-id="' + i.id + '"]'), rf = window.renderFull; let full = 0; window.renderFull = function () { full++; return rf.apply(this, arguments); };
      row().click(); await w(500); const f = el().querySelector('.rt-nt'); if (!f) { window.renderFull = rf; return { card: false }; }
      const inp = f.querySelector('input'); inp.focus(); inp.value = 'the bridge at 2:10'; f.requestSubmit(); await w(400);
      const shown = (row() && row().querySelector('.snt') || {}).textContent || '', kept = (S.marks[i.id] || {}).nt;
      const again = (el().querySelector('.rt-nt input') || {}).value; const f2 = el().querySelector('.rt-nt'); if (f2) { f2.querySelector('input').value = ''; f2.requestSubmit(); await w(400); }
      const gone = !(row() && row().querySelector('.snt')) && !(S.marks[i.id] || {}).nt; const d = el().querySelector('.rater [data-act="rclose"]'); if (d) { d.click(); await w(400); }
      window.renderFull = rf; return { card: true, shown, kept, again, gone, full }; });
    need('song notes: written in the rating card, printed under the title, patched, and cleared', r.card && /the bridge at 2:10/.test(r.shown) && r.kept === 'the bridge at 2:10' && r.gone && r.full === 0, r); await close(); }
  // pressing number (2026.12.03-m): rated albums are numbered in the order first rated, and the open jacket shows its number
  { await page.evaluate(() => { const G = S.music[0].groups; window.__pn = [5, 6].map(k => [G[k].id, S.marks[G[k].id] ? { ...S.marks[G[k].id] } : null]);
      S.marks[G[5].id] = { ...(S.marks[G[5].id] || {}), r: 7, rd: '2001-02-03' }; S.marks[G[6].id] = { ...(S.marks[G[6].id] || {}), r: 8, rd: '2000-01-01' }; touch(); render(); }); await page.waitForTimeout(500);
    if (await open('a0g5')) { const r = await page.evaluate(() => { const G = S.music[0].groups, m = pressMap(), el = document.querySelector('.group.sleeve.gf .sl-no');
        return { shown: el ? el.textContent.replace(/\s+/g, '') : '', a: m.get(String(G[6].id)), b: m.get(String(G[5].id)) }; });
      need('pressing number: numbered in rating order and stamped on the open jacket', r.a === 1 && r.b === 2 && r.shown === 'No.0002', r); await close(); }
    await page.evaluate(() => { for (const [id, m] of window.__pn) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); }); }
  // hype sticker (2026.12.04-a): the best-rated song (8+) is stamped on the open jacket's details and follows a new best without a full redraw
  { await page.evaluate(() => { const g = S.music[0].groups[5]; window.__hy = [2, 4, 6].map(k => [g.items[k].id, S.marks[g.items[k].id] ? { ...S.marks[g.items[k].id] } : null]);
      S.marks[g.items[2].id] = { r: 9 }; S.marks[g.items[4].id] = { r: 7 }; touch(); render(); }); await page.waitForTimeout(400);
    if (await open('a0g5')) { const r = await page.evaluate(async () => { const g = S.music[0].groups[5], el = () => document.querySelector('.group.sleeve.gf .hype');
        const first = el() ? el().getAttribute('aria-label') : ''; let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        S.marks[g.items[6].id] = { r: 10 }; touch(); UI.gfQ = true; render(); await new Promise(q => setTimeout(q, 300));
        const next = el() ? el().getAttribute('aria-label') : '', isNew = !!(el() && el().classList.contains('new')); window.renderFull = rf; return { first, next, isNew, full }; });
      need('hype sticker: best song stamped on the jacket, follows a new best, patched', /Song 3 of album 6, your 9$/.test(r.first) && /Song 7 of album 6, your 10$/.test(r.next) && r.isNew && r.full === 0, r); await close(); }
    await page.evaluate(() => { for (const [id, m] of window.__hy) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); }); }
  // one listens list (2026.12.10-b): an album with two listens shows them once (a list under the title, no stepper, no list at the bottom,
  // no count on Listen again), its record's label is printed with the cover, the sticker replaces the Best song card, tapping the
  // listen you're on opens its date, tapping listen 1 shows that listen
  { await page.evaluate(() => { const g = S.music[0].groups[5]; window.__lsg = [g.id, ...g.items.map(i => i.id)].map(id => [id, S.marks[id] ? JSON.parse(JSON.stringify(S.marks[id])) : null]);
      g.items.forEach((i, k) => { S.marks[i.id] = { done: true, r: k === 2 ? 9 : 5 + (k % 4) }; }); S.marks[g.id] = { r: 8, rd: '2026-12-09', ls: [{ d: '2025-12-01', r: 7, n: '', s: {} }, { d: '2026-12-09', r: 8, n: '' }] }; touch(); render(); }); await page.waitForTimeout(400);
    if (await open('a0g5')) { const r = await page.evaluate(async () => { const q = s => document.querySelector('.group.sleeve.gf ' + s), wait = () => new Promise(z => setTimeout(z, 350));
        let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        const o = { rows: document.querySelectorAll('.group.sleeve.gf .ls-gl .gfi-ls li').length, stepper: !!q('.ls-ar'), bottom: !!q('.gfi .gfi-ls'), badge: !!q('.sl-again b'), pic: !!q('.sl-disc .sl-lab.sl-pic'), best: [...document.querySelectorAll('.group.sleeve.gf .gfi-f span')].some(e => e.textContent === 'Best song'), hype: !!q('.hype') };
        q('.ls-gl li.on button').click(); await wait(); o.date = !!q('form[data-form="grd"]');
        q('.ls-gl li.on button').click(); await wait();
        q('.ls-gl li:first-child button').click(); await wait(); o.old = !!q('.ls-gl li:first-child.on') && /earlier listen/.test(q('.ls-gl').textContent);
        q('.ls-gl .ls-ro .link').click(); await wait(); o.back = !!q('.ls-gl li:last-child.on');
        window.renderFull = rf; o.full = full; return o; });
      need('one listens list: two listens shown once, cover on the label, sticker instead of Best song, date and earlier listen from the list', r.rows === 2 && !r.stepper && !r.bottom && !r.badge && r.pic && r.hype && !r.best && r.date && r.old && r.back, r); await close(); }
    await page.evaluate(() => { for (const [id, m] of window.__lsg) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); }); }
  // run-out etching (2026.12.04-b): a rated 7-inch has its matrix number and first-rated day etched on the run-out; an unrated one has none
  { const sid = await page.evaluate(() => { const g = S.music[0].groups.find(x => x.kind === 'Single' && !rating(x.id) && !lsRaw(x.id).length); if (!g) return ''; window.__et = [g.id, g.items[0].id];
      S.marks[g.id] = { r: 8, rd: '2026-11-14' }; touch(); render(); return g.id; }); await page.waitForTimeout(400);
    if (sid && await open(sid)) { const r = await page.evaluate(() => { const e = document.querySelector('.group.sleeve.gf.s7 .s7-rec>.s7-etch'); return e ? e.textContent : ''; });
      need('run-out etching: a rated 7-inch shows its first-rated day in the run-out', /FIRST RATED/.test(r) && /2026/.test(r), { r }); await close(); }
    await page.evaluate(() => { if (window.__et) { delete S.marks[window.__et[0]]; touch(); render(); } }); }
  // inner sleeve card (2026.12.04-c): two or more song notes are listed in track order on the details side, patched as one is added
  { await page.evaluate(() => { const g = S.music[0].groups[5]; window.__isc = [1, 3, 5].map(k => [g.items[k].id, S.marks[g.items[k].id] ? { ...S.marks[g.items[k].id] } : null]);
      S.marks[g.items[3].id] = { nt: 'the drop' }; S.marks[g.items[1].id] = { nt: 'cold open' }; touch(); render(); }); await page.waitForTimeout(400);
    if (await open('a0g5')) { const r = await page.evaluate(async () => { const g = S.music[0].groups[5], li = () => [...document.querySelectorAll('.group.sleeve.gf .gf-isc li')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
        const first = li(); let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        S.marks[g.items[5].id] = { nt: 'outro' }; touch(); UI.gfQ = true; render(); await new Promise(q => setTimeout(q, 300)); const next = li(); window.renderFull = rf; return { first, next, full }; });
      need('inner sleeve: song notes listed in track order, patched when one is added', r.first.length === 2 && /cold open/.test(r.first[0]) && /the drop/.test(r.first[1]) && r.next.length === 3 && /outro/.test(r.next[2]) && r.full === 0, r); await close(); }
    await page.evaluate(() => { for (const [id, m] of window.__isc) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); }); }
  await flCheck();
  await ssCheck();
  await ttCheck();
  await dustCheck();
  await ysCheck();
  await wantCheck();
  await colCheck();
  await lxrCheck();
  await blCheck();
  await rsdCheck();
  await yeCheck();
  await stCheck();
  await frcCheck();
  await rcCheck();
  await fmCheck();
  await pkCheck();
  await scrCheck();
  await lnpCheck();
  await shshCheck();
  await flnxCheck();
  // obi strip (2026.12.04-d): More › Favorite in an open album (patched, no full redraw) wraps its shelf sleeve in an obi after close
  { if (await open('a0g5')) { const r = await page.evaluate(async () => { let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); };
        const b = document.querySelector('.group.sleeve.gf [data-act="gfav"]'); if (!b) { window.renderFull = rf; return { btn: false }; } b.click(); await new Promise(q => setTimeout(q, 300));
        const b2 = document.querySelector('.group.sleeve.gf [data-act="gfav"]'); window.renderFull = rf; return { btn: true, fav: !!(S.marks.a0g5 || {}).fav, label: b2 ? b2.textContent : '', full }; });
      await close(); await page.waitForTimeout(500);
      const t = await page.evaluate(() => { const o = document.querySelector('.hxsl[data-g="a0g5"] .hxobi'); return o ? o.textContent : ''; });
      need('obi strip: Favorite in More is patched in the album and the shelf sleeve wears an obi after close', r.btn && r.fav && /Take off/.test(r.label) && r.full === 0 && /Favorite/.test(t), { ...r, t }); }
    if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g5"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(OUT, 'obi-shelf.png') }); }
    await page.evaluate(() => { if (S.marks.a0g5) delete S.marks.a0g5.fav; touch(); render(); }); }
  // shelf by color and decade (2026.12.04-g): the Music wall sorts into color groups and ascending decades; the screen tab doesn't offer them
  { const r = await page.evaluate(() => { const P0 = lPrefs(), secs = () => { const d = document.createElement('div'); d.innerHTML = sideList(S.music, null); return [...d.querySelectorAll('.lsec')].map(x => x.dataset.sec); };
      const y0 = S.music.map(a => a.groups.map(g => [g.year, g.dt])); S.music.forEach((a, i) => a.groups.forEach(g => { g.year = String(1975 + i * 12); delete g.dt; }));
      lSave({ ...P0, sort: 'decade' }); const dec = secs(); lSave({ ...P0, sort: 'color' }); const col = secs(); lSave(P0);
      S.music.forEach((a, i) => a.groups.forEach((g, k) => { g.year = y0[i][k][0]; if (y0[i][k][1] !== undefined) g.dt = y0[i][k][1]; }));
      const t0 = UI.tab; UI.tab = 'screen'; const scr = lSorts().map(x => x[0]); UI.tab = t0; return { dec, col, scr }; });
    const okCol = r.col.length >= 1 && r.col.every(k => ['Reds', 'Oranges', 'Yellows', 'Greens', 'Blues', 'Purples', 'Pinks', 'Greys'].includes(k));
    need('library: Decade sorts artists into ascending decades, Color into color groups, music only', r.dec.join(',') === '1970s,1980s,1990s' && okCol && !r.scr.includes('color') && !r.scr.includes('decade'), r); }
  // account page Artist sort (2026.12.07-a/-b, Ben's idea): Albums sorted by Artist get one heading per artist, titles A–Z under it; Title sorts by album title; Shows & films don't offer Artist
  { const r = await page.evaluate(() => { const s0 = { t: UI.pTab, s: UI.pSort, v: UI.pView }, it = (n, a, r, i) => ({ kind: 'a', n, a, r, d: '2026-11-0' + i, t: 'x' + i });
      const P = { self: false, items: [it('Zebra', 'Beck', 7, 1), it('Apple', 'Adele', 6, 2), it('Mango', 'Beck', 9, 3), it('Kiwi', 'Adele', 8, 4), { kind: 's', n: 'A show', r: 8, d: '2026-11-05', t: 's1' }] };
      const run = (tab, sort) => { UI.pTab = tab; UI.pSort = sort; UI.pView = 'l'; const d = document.createElement('div'); d.innerHTML = accListHtml(P, null);
        return { h: [...d.querySelectorAll('.pf-ma b')].map(x => x.textContent), rows: [...d.querySelectorAll('.pf-row .pt b')].map(x => x.textContent.trim()), chips: [...d.querySelectorAll('[data-act="psort"]')].map(x => x.dataset.v) }; };
      const art = run('a', 'az'), az = run('a', 'ti'), scr = run('s', 'az'); UI.pTab = s0.t; UI.pSort = s0.s; UI.pView = s0.v; return { art, az, scr }; });
    need('account: Artist sort groups albums under each artist, Title sorts by title, shows have no Artist sort',
      r.art.h.join() === 'Adele,Beck' && /^Apple/.test(r.art.rows[0]) && /^Kiwi/.test(r.art.rows[1]) && /^Mango/.test(r.art.rows[2]) && /^Apple/.test(r.az.rows[0]) && /^Zebra/.test(r.az.rows[3]) && !r.scr.chips.includes('az') && r.art.chips.includes('az'), r); }
  // singles on the album (2026.12.04-h): a song released as a single before the album is marked Lead single, one released after is marked Single
  { await page.evaluate(() => { const A = S.music[0], g = A.groups[5]; window.__sg = g.dt;
      g.dt = '2015-06-01'; A.groups.push({ id: 'sgT1', title: 'Song 3 of album 6', kind: 'Single', dt: '2015-03-02', items: [{ id: 'sgT1t', title: 'A B-side' }] },
        { id: 'sgT2', title: 'Song 5 of album 6 / Other', kind: 'Single', dt: '2015-09-09', items: [{ id: 'sgT2t', title: 'Other' }] }); touch(); render(); }); await page.waitForTimeout(500);
    if (await open('a0g5')) { const r = await page.evaluate(() => { const m = id => { const e = document.querySelector('.group.sleeve.gf .track.sl-t[data-id="' + id + '"] .sgt'); return e ? e.textContent + (e.classList.contains('bf') ? '+' : '') : ''; };
        return { s3: m('a0g5t2'), s5: m('a0g5t4'), s1: m('a0g5t0') }; });
      need('singles on the album: lead single (before) and a later single are marked in the list, others not', r.s3 === 'Lead single+' && r.s5 === 'Single' && r.s1 === '', r); await close(); }
    await page.evaluate(() => { const A = S.music[0], g = A.groups[5]; A.groups = A.groups.filter(x => !/^sgT/.test(x.id)); if (window.__sg === undefined) delete g.dt; else g.dt = window.__sg; touch(); render(); }); await page.waitForTimeout(400); }
  // singles folded into an album at import (2026.12.04-k): a single whose only song is on the album is remembered on the album and marked
  { const r = await page.evaluate(() => { const T = t => ({ title: t, recording: { title: t } });
      const out = mbClaim([{ rgid: 'xA', title: 'Big LP', kind: 'Studio album', date: '2025-09-26', year: '2025', rep: [T('Trinidad'), T('Taxes'), T('Cobra')], others: [], items: [] },
        { rgid: 'xS1', title: 'Taxes', kind: 'Single', date: '2025-07-01', year: '2025', rep: [T('Taxes')], others: [], items: [] },
        { rgid: 'xS2', title: 'Cobra', kind: 'Single', date: '2025-11-01', year: '2025', rep: [T('Cobra')], others: [], items: [] }], false);
      const al = out.find(x => x.rgid === 'xA'), g = { id: 'xg', kind: 'Studio album', dt: '2025-09-26', title: 'Big LP', items: al.items.map((i, n) => ({ id: 'xi' + n, k: i.k, title: i.title })), sgs: al.sgs };
      const M = sgMap({ id: 'xa', groups: [g] }, g), lab = n => { const o = M && M.get('xi' + n); return o ? (o.bf ? 'before' : 'after') : ''; };
      return { kept: out.map(x => x.kind).join(','), sgs: (al.sgs || []).length, t: lab(0), x: lab(1), c: lab(2) }; });
    need('singles folded into an album at import are remembered and marked (before / after)', r.kept === 'Studio album' && r.sgs === 2 && r.t === '' && r.x === 'before' && r.c === 'after', r); }
  // single marks filled in for artists already in the log (2026.12.04-j): singles looked up later are matched onto album songs by title, once each
  { const r = await page.evaluate(() => { const a = { id: 'xa2', groups: [{ id: 'xg2', kind: 'Studio album', dt: '2025-09-26', title: 'Big LP', items: [{ id: 'y0', k: 'trinidad', title: 'Trinidad' }, { id: 'y1', k: 'taxes', title: 'Taxes' }, { id: 'y2', k: 'cobra', title: 'Cobra' }] }] };
      const n1 = sgApply(a, [{ t: 'Taxes', d: '2025-07-01' }, { t: 'Cobra / Husbands', d: '2025-11-01' }, { t: 'Not On It', d: '2025-01-01' }]), n2 = sgApply(a, [{ t: 'Taxes', d: '2025-07-01' }]);
      const M = sgMap(a, a.groups[0]), lab = id => { const o = M && M.get(id); return o ? (o.lead ? 'lead' : o.bf ? 'before' : 'after') : ''; };
      return { n1, n2, t: lab('y0'), x: lab('y1'), c: lab('y2') }; });
    need('single marks fill in for artists already in the log (matched once, before/after right)', r.n1 === 2 && r.n2 === 0 && r.t === '' && r.x === 'lead' && r.c === 'after', r); }
  // a long title and a 34-song album: the jacket's title, list and record stay inside the sleeve, nothing scrolls sideways
  { await page.evaluate(() => { const g = S.music[0].groups[1]; g.title = 'The Incredibly Long and Winding Title of an Album That Goes On (Expanded Anniversary Remaster)';
      for (let t = g.items.length; t < 34; t++) g.items.push({ id: g.id + 't' + t, title: 'A very long song title number ' + (t + 1) + ' (feat. Somebody, Somebody Else and the Orchestra)' }); render(); });
    if (await open('a0g1')) { await page.waitForTimeout(800); if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, 'long-open.png') });
      const r = await page.evaluate(() => { const el = document.querySelector('.group.sleeve.gf'), E = el.getBoundingClientRect(), h = el.querySelector('.gfph-t h3') || el.querySelector('h3'), H = h ? h.getBoundingClientRect() : null;
        const rows = el.querySelectorAll('.track.sl-t').length, out = [...el.querySelectorAll('.track.sl-t, .gfph-t h3')].filter(n => { const b = n.getBoundingClientRect(); return b.width && (!n.checkVisibility || n.checkVisibility({ visibilityProperty: true, opacityProperty: true })) && (b.right > E.right + 1 || b.left < E.left - 1 || n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).overflowX === 'visible'); }).length;
        const rec = el.querySelector('.gfph-rec .gf-vr, .gf-pk.r .gf-vr'), vl = rec && rec.querySelector('.gf-vl b');
        return { rows, out, side: document.documentElement.scrollWidth > innerWidth + 1, titleH: H ? Math.round(H.height) : 0, label: vl ? vl.textContent.trim() : '', grooves: rec ? rec.querySelectorAll(':scope>i').length : 0 }; });
      if (process.env.STEPLOG) console.log('  LONG', JSON.stringify(r));
      need('a long title and 34 songs fit the jacket (no row or title spills out, no sideways scroll)', r.rows === 34 && !r.out && !r.side && r.titleH > 0 && r.titleH < 110 && !!r.label && r.grooves > 0, r);
      await close(); } }
  // RM=1 (reduced motion): what still moves with an album open, the page behind included (logged, not judged)
  if (process.env.RM && await open('a0g2')) { await page.waitForTimeout(1500); console.log('  RM moving:', JSON.stringify(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').map(a => { const t = a.effect && a.effect.target, T = a.effect && a.effect.getTiming(); return (a.animationName || a.transitionProperty || 'script') + ' on ' + (t ? (t.className && t.className.baseVal == null ? String(t.className).split(' ')[0] : t.tagName) : '?') + (T && T.iterations === Infinity ? ' (endless)' : ''); })))); await close(); }
  // no cover / a cover that fails to load: the shelf tile and the open album still show something (initial or color), and nothing throws
  { await page.evaluate(b => { const G = S.music[0].groups; G[3].img = ''; G[4].img = b + '/__art/missing-cover.jpg'; render(); }, base); await page.waitForTimeout(1200);
    const look = g => page.evaluate(g => { const t = document.querySelector('.hxsl[data-g="' + g + '"] .hxc'); if (!t) return null; const cs = getComputedStyle(t), im = t.querySelector('img');
      return { w: Math.round(t.getBoundingClientRect().width), bg: cs.backgroundColor + ' ' + cs.backgroundImage.slice(0, 40), img: im ? { ok: im.complete && im.naturalWidth > 0, shown: getComputedStyle(im).display !== 'none' && getComputedStyle(im).visibility !== 'hidden' } : null, text: t.textContent.trim().slice(0, 4) }; }, g);
    const N = await look('a0g3'), F = await look('a0g4'); if (process.env.SHOTS) { await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g3"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, 'nocover-shelf.png') }); }
    const blank = x => !x || !x.w || (x.img && x.img.shown && !x.img.ok);   // a broken picture still showing is the failure
    need('no cover / failed cover: the shelf tile shows a stand-in, not a broken picture', !blank(N) && !blank(F), { N, F });
    for (const g of ['a0g3', 'a0g4']) if (await open(g)) { await page.waitForTimeout(900); if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, 'nocover-open-' + g + '.png') });
      const r = await page.evaluate(() => { const el = document.querySelector('.group.sleeve.gf'); return { open: !!el, broken: el ? [...el.querySelectorAll('img')].filter(i => i.complete && !i.naturalWidth && getComputedStyle(i).display !== 'none' && i.getBoundingClientRect().width > 0).length : -1 }; });
      need(`no cover / failed cover: the album opens with no broken picture (${g})`, r.open && r.broken === 0, r); await close(); } }
  // the Deluxe edition shows its extra songs, and back
  if (await open('a0g7')) { const rows = () => page.evaluate(() => document.querySelectorAll('.group.sleeve.gf .gf-rs .track.sl-t').length);
    // what the open jacket shows: its pictures (cover, print, the record's label), its color, and anything the swap left behind
    const look = () => page.evaluate(() => { const el = document.querySelector('.group.sleeve.gf'); if (!el) return null; const g = S.music[0].groups[7], u = new Set();
      el.querySelectorAll('*').forEach(n => { if (n.tagName === 'IMG' && n.getAttribute('src')) u.add(n.getAttribute('src')); const b = getComputedStyle(n).backgroundImage; (b.match(/url\("?([^")]+)"?\)/g) || []).forEach(x => u.add(x.replace(/^url\("?|"?\)$/g, ''))); });
      const has = x => [...u].some(s => s.endsWith(x.replace(/^.*\/__art\//, '/__art/')));
      const rec = el.querySelector('.gfph-rec .gf-vr, .gf-pk.r .gf-vr'), vl = rec && rec.querySelector('.gf-vl b');
      return { dxArt: has(g.dxImg), stdArt: has(g.img), ac: rec ? getComputedStyle(rec).getPropertyValue('--ac').trim() : '', grooves: rec ? rec.querySelectorAll(':scope>i').length : 0,
        label: vl ? vl.textContent.trim() : '', left: document.querySelectorAll('.gfcopy,.gfdx-shade').length, dxOn: !!UI.dxOpen[g.id] }; });
    const L0 = await look(), std = await rows();
    if (process.env.DXLOG) await page.evaluate(() => { const F = window.__dxf = [], t0 = performance.now(); window.__dxStop = 0; const f = () => { F.push({ t: Math.round(performance.now() - t0), gf: !!document.querySelector('.group.sleeve.gf'), sh: document.documentElement.classList.contains('gfsh'), cp: !!document.querySelector('.gfcopy') }); if (!window.__dxStop && F.length < 600) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await click('.group.sleeve.gf [data-act="dxsel"][data-v="1"]', !process.env.DXLOG);
    if (process.env.DXLOG) { await page.waitForTimeout(2600); const F = await page.evaluate(() => { window.__dxStop = 1; return window.__dxf; }); let seg = [], last = null, worst = 0;
      F.forEach((f, i) => { const k = (f.gf ? 'open' : 'shut') + (f.sh ? '+dim' : '') + (f.cp ? '+copy' : ''); if (k !== last) { seg.push(f.t + 'ms ' + k); last = k; } if (i) worst = Math.max(worst, f.t - F[i - 1].t); });
      console.log('  DX frames', F.length, 'worst gap', worst, 'ms |', seg.join(' > ')); }
    await page.waitForTimeout(1800); const L1 = await look(), dlx = await rows();
    await click('.group.sleeve.gf [data-act="dxsel"][data-v="0"]'); await page.waitForTimeout(1800); const L2 = await look(), back = await rows();
    if (process.env.DXLOG) console.log('  DX', JSON.stringify({ L0, L1, L2 }));
    need('Deluxe shows its extra songs and switches back', std === 14 && dlx === 28 && back === 14, { std, dlx, back });
    need('Deluxe switch: the jacket stays open and takes the Deluxe art, then the Standard art back, nothing left over', !!(L0 && L1 && L2) && L1.dxOn && !L2.dxOn && L1.dxArt && L2.stdArt && !L1.left && !L2.left && L1.ac !== L0.ac && L2.ac === L0.ac && /\/28$/.test(L1.label) && /\/14$/.test(L2.label) && L1.grooves > L0.grooves && L2.grooves === L0.grooves, { L0, L1, L2 });
    await close(); }
  // 12.10-l: closing on the Deluxe puts the Standard back in front, only after the cover has landed, ratings untouched; leaving the artist resets the rest
  if (await open('a0g7')) { await click('.group.sleeve.gf [data-act="dxsel"][data-v="1"]'); await page.waitForTimeout(1800);
    const m0 = await page.evaluate(() => JSON.stringify(S.marks));
    if (process.env.SHOTS) { await page.evaluate(() => { UI.gfNext = null; }); }
    const mid = await page.evaluate(async () => { document.querySelector('.group.sleeve.gf [data-act="gfclose"]').click(); await new Promise(r => setTimeout(r, 150)); return { dx: !!UI.dxOpen.a0g7, open: !!document.querySelector('.group.sleeve.gf') }; });
    if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, 'dxclose-1-landed.png') }); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, 'dxclose-2-trading.png') }); }
    await page.waitForTimeout(2000);
    if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, 'dxclose-3-standard.png') });
    const end = await page.evaluate(() => { const g = S.music[0].groups[7], c = document.querySelector('.hx .hxsl[data-g="a0g7"] .hxc img'), src = c ? c.getAttribute('src') || '' : '';
      return { dx: !!UI.dxOpen[g.id], std: !!g.img && src.endsWith(g.img.replace(/^.*\/__art\//, '/__art/')), src, open: !!document.querySelector('.group.sleeve.gf'), marks: JSON.stringify(S.marks) }; });
    need('Deluxe close: still on the Deluxe while the cover flies home, Standard in front once it has landed, ratings untouched', mid.dx && !end.dx && end.std && !end.open && end.marks === m0, { mid, end: { ...end, marks: end.marks === m0 } });
    const lv = await page.evaluate(async () => { const a0 = S.music[0].id, a1 = S.music[1] && S.music[1].id; UI.dxOpen.a0g7 = true; render(); await new Promise(r => setTimeout(r, 300));
      const on = !!UI.dxOpen.a0g7; UI.sel.music = a1; render(); await new Promise(r => setTimeout(r, 300)); UI.sel.music = a0; render(); await new Promise(r => setTimeout(r, 300));
      const back = !!UI.dxOpen.a0g7; UI.dxOpen.a0g7 = true; render(); UI.libOpen = true; render(); await new Promise(r => setTimeout(r, 300)); UI.libOpen = false; render(); await new Promise(r => setTimeout(r, 300));
      return { a1: !!a1, on, back, lib: !!UI.dxOpen.a0g7 }; });
    need('Leaving the artist (another artist, or the library) puts its albums back on Standard', lv.a1 && lv.on && !lv.back && !lv.lib, lv); }
  await page.waitForTimeout(400);
  need('hero record spins again after closing', await page.evaluate(() => !!(HERO.wa || HERO.raf) || noMotion()));
  need('reopens with the rating', (await open(A)) && (await rowNum(t0)) === '7', await rowNum(t0));
  await close(); await page.waitForTimeout(900);   // the save is debounced
  await page.evaluate(() => sessionStorage.setItem('__seeded', '1')); await load();
  need('rating survives a reload', ((await mark(t0)) || {}).r === 7, await mark(t0));
  need('after reload it shows', (await open(A)) && (await rowNum(t0)) === '7', await rowNum(t0));
  const nx = await page.evaluate(() => { const b = document.querySelector('.group.sleeve.gf .gfnx-b.n'); return b ? b.dataset.nx : null; });
  if (nx) { await page.evaluate(() => document.querySelector('.group.sleeve.gf .gfnx-b.n').click()); await page.waitForTimeout(2500); await settle(page);
    need('Next record opens the next album', await page.evaluate(nx => !!(UI.alb && UI.alb.g === nx && document.querySelector('.group.sleeve.gf')), nx), nx); }
  else need('Next record link is there', false);
  await close();
  }
  // the artist's score line (-n): album scores in release order under Your progress; it follows a new album score after an album closes (patched close)
  { const sl = await page.evaluate(() => { const v = document.querySelector('.hero.hx .hxprog .hxspk'); if (!v) return { line: false };
      const a = current(), n = a.groups.filter(g => RATEABLE.includes(g.kind) && g.kind !== 'Single' && rating(g.id)).length; const t = document.createElement('div'); t.innerHTML = hxScoreLine(a); const w = t.querySelector('svg'); return { line: true, dots: v.querySelectorAll('.pt').length, n, same: !!w && w.getAttribute('aria-label') === v.getAttribute('aria-label') }; });
    if (process.env.SHOTS && sl.line) { await page.evaluate(() => document.querySelector('.hero.hx .hxprog').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); await page.locator('.hero.hx .hxprog').screenshot({ path: path.join(OUT, 'scoreline.png') }); }
    need('artist page: the score line has a dot per rated album, up to date after rating in an album', sl.line && sl.dots === Math.min(14, sl.n) && sl.same, sl); }
  // the stacked singles (12.01-w): the stack's covers stay square (a class shared with the score line squashed them to a strip, 11.29-n → 12.01-v)
  { const st = await page.evaluate(() => { const s = document.querySelector('.hx .hxstk .hxsc'); if (!s) return { stack: false }; const r = s.getBoundingClientRect(); return { stack: true, w: Math.round(r.width), h: Math.round(r.height) }; });
    if (st.stack) need('artist page: the stacked singles stay square', st.h >= st.w * .9 && st.w >= 60, st); else console.log('  (no stacked singles on this artist page; square-stack check skipped)'); }
  // coming-soon covers (12.10-n): an announced record the server saw before its cover was out borrows the cover from this phone's Apple check (same title)
  { const cs = await page.evaluate(() => { const a = current(), m = 'sp:BENCHSOON00000000000001', d = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), keep = { spid: a.spid, nm: localStorage.getItem(NM_KEY), up: localStorage.getItem(NMUP_KEY) };
      a.spid = 'BENCHSOON00000000000001'; const L = nmLoc(); L.up = [{ m, c: 'dz:1', t: 'Bench Soon Record', k: 'a', d, i: '' }]; localStorage.setItem(NM_KEY, JSON.stringify(L));
      localStorage.setItem(NMUP_KEY, JSON.stringify([{ aid: a.id, t: 'Bench Soon Record', d, i: 'https://is1-ssl.mzstatic.com/image/thumb/bench/300x300bb.jpg' }]));
      const t = document.createElement('div'); t.innerHTML = hxSoonTiles(a); const img = t.querySelector('.hxsoon img');
      a.spid = keep.spid; keep.nm == null ? localStorage.removeItem(NM_KEY) : localStorage.setItem(NM_KEY, keep.nm); keep.up == null ? localStorage.removeItem(NMUP_KEY) : localStorage.setItem(NMUP_KEY, keep.up);
      return { tiles: t.querySelectorAll('.hxsoon').length, img: img ? img.getAttribute('src') : null }; });
    need('artist page: a coming-soon record with no cover from the server uses the Apple cover', cs.tiles === 1 && /mzstatic/.test(cs.img || ''), cs); }
  // Your suggestions (12.10-o): an answered suggestion brings up the bottom-right note; tapping it opens the Yours tab with the answer, and the Worker is told it was seen
  { const ys = await page.evaluate(async () => { const of = window.fetch, sent = [], keep = S.bugWho; S.bugWho = 'benchbenchbenchbench01';
      window.fetch = async (u, o) => { if (String(u).endsWith('/bug/mine')) { const b = JSON.parse(o.body); sent.push(b.seen); return new Response(JSON.stringify({ items: [
        { id: 'b1', t: Date.now() - 864e5, kind: 'idea', note: 'Make a suggestion/question answering area in the bottom right', ans: 'shipped', reply: 'Built it: this list is that area. Thanks JJ!', ansb: '2026.12.10-o', seen: b.seen.includes('b1') ? Date.now() : null },
        { id: 'b2', t: Date.now() - 3e5, kind: 'idea', note: 'Show the album year on the shelf', ans: null, reply: null, seen: null }] }), { status: 200 }); } return of(u, o); };
      BUGY.at = 0; BUGY.hid = false; await bugMineLoad(false); await new Promise(r => setTimeout(r, 500));
      const pill = document.querySelector('.pbans.in'), pt = pill ? pill.textContent : '';
      window.__ysRestore = () => { window.fetch = of; S.bugWho = keep; };
      if (pill) pill.querySelector('.pbans-go').click(); await new Promise(r => setTimeout(r, 900));
      const sh = document.querySelector('.pbbug.in .pbmy');
      return { pill: pt, sheet: !!sh, items: sh ? sh.querySelectorAll('.pbmy-i').length : 0, shipped: sh ? (sh.querySelector('.s-ok') || {}).textContent : '', reply: !!(sh && sh.querySelector('.pbmy-r')), seen: sent }; });
    if (process.env.SHOTS) { await page.screenshot({ path: path.join(OUT, 'yours-phone.png') });
      await page.evaluate(() => { bugClose(); BUGY.list.forEach(x => { if (x.id === 'b1') x.seen = null; }); BUGY.hid = false; }); await page.waitForTimeout(400); await page.evaluate(() => bugAnsShow()); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'yours-pill-phone.png') });
      const vp = page.viewportSize(); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'yours-pill-desk.png') });
      await page.evaluate(() => bugOpen('mine')); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, 'yours-desk.png') }); await page.setViewportSize(vp); }
    await page.evaluate(() => { bugAnsHide(); bugClose(); window.__ysRestore(); BUGY.list = null; BUGY.fresh.clear(); }); await page.waitForTimeout(400);
    need('Your suggestions: the answered note shows, opens Yours with the answer, and tells the Worker it was seen', /answer/.test(ys.pill) && ys.sheet && ys.items === 2 && /2026\.12\.10-o/.test(ys.shipped || '') && ys.reply && ys.seen.some(x => x.includes('b1')), ys); }
  // History sections (12.01-x): five tabs; only the open one is drawn, Log has the list, the choice is remembered
  { const hp = await page.evaluate(async () => { const w = () => new Promise(r => setTimeout(r, 700)), out = {}; UI.view = 'history'; UI.hp = 'log'; render(); await w();
      out.log = { list: !!document.getElementById('hlist'), tabs: document.querySelectorAll('.hpseg button').length, yr: !!document.querySelector('.yr') };
      document.querySelector('.hpseg [data-v="year"]').click(); await w(); out.year = { list: !!document.getElementById('hlist'), yr: !!document.querySelector('.yr'), on: (document.querySelector('.hpseg [aria-pressed="true"]') || {}).dataset?.v };
      out.saved = localStorage.getItem(KEY + '_hpane'); document.querySelector('.hpseg [data-v="shelves"]').click(); await w(); out.shelves = { yr: !!document.querySelector('.yr'), t10: !!document.querySelector('.t10') };
      UI.hp = 'log'; try { localStorage.setItem(KEY + '_hpane', 'log') } catch (e) {} render(); await w(); return out; });
    if (process.env.SHOTS) for (const pn of ['log', 'year', 'shelves', 'crates', 'insights']) { await page.evaluate(pn => { UI.view = 'history'; UI.hp = pn; render(); scrollTo(0, 0); }, pn); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(OUT, 'hist-' + pn + '.png'), fullPage: true }); }
    need('History: five section tabs; Log has the list, Year the year cards, the open tab is remembered', hp.log.tabs === 5 && hp.log.list && !hp.log.yr && !hp.year.list && hp.year.yr && hp.year.on === 'year' && hp.saved === 'year' && !hp.shelves.yr, hp); }
  // Next record (12.01-za): partway through an artist, the next unheard studio album shows under Your progress, opens on tap, and is on This week
  { const nx = await page.evaluate(async () => { const a = current(), st = a.groups.filter(g => g.kind === 'Studio album'); if (st.length < 3) return { skip: st.length };
      window.__nxK = st.map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]); const ord = st.map((g, i) => ({ g, i, y: parseInt(g.year, 10) || 9999 })).sort((x, y) => x.y - y.y || x.i - y.i).map(x => x.g);
      for (const g of ord) delete S.marks[g.id]; S.marks[ord[0].id] = { r: 8, rd: todayISO() }; touch(); UI.view = null; render(); await new Promise(r => setTimeout(r, 700));
      const b = document.querySelector('.hero.hx .hxnx'); return { want: String(ord[1].id), got: b && b.dataset.g, a: a.id }; });
    if (nx.skip != null) console.log('  (next record check skipped: ' + nx.skip + ' studio albums)');
    else { need('artist page: Next record is the next unheard studio album in release order', nx.got === nx.want, nx);
      if (nx.got) { await click('.hero.hx .hxnx'); await page.waitForTimeout(1800); need('Next record: tapping it opens that album', await page.evaluate(g => !!(UI.alb && String(UI.alb.g) === g), nx.want)); await close(); }
      const wk = await page.evaluate(async () => { UI.view = 'week'; UI.wkOff = 0; render(); await new Promise(r => setTimeout(r, 900)); const c = [...document.querySelectorAll('.wk-c')].find(x => /Next record/.test(x.textContent)), b = c && c.querySelector('[data-act="hgo"]');
        const out = { card: !!c, g: b && b.dataset.g }; for (const [id, k] of window.__nxK) { if (k) S.marks[id] = k; else delete S.marks[id]; } touch(); UI.view = null; render(); return out; });
      need('This week: a Next record card for the artist you\'re partway through', wk.card && wk.g === nx.want, wk); } }
  // Best received first (12.10-d, critics 12.10-k): RYM average beats critic score beats Deezer popularity beats release order
  { const rb = await page.evaluate(async () => { const a = current(), st = a.groups.filter(g => g.kind === 'Studio album'); if (st.length < 4) return { skip: st.length };
      const keepM = st.map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]), ord = st.map((g, i) => ({ g, i, y: parseInt(g.year, 10) || 9999 })).sort((x, y) => x.y - y.y || x.i - y.i).map(x => x.g);
      for (const g of ord) delete S.marks[g.id]; S.marks[ord[0].id] = { r: 8, rd: todayISO() };
      const m = rcvAll(), keep = m[a.id], keepR = S.rymAvg, last = ord[ord.length - 1], line = async () => { touch(); UI.view = null; render(); await new Promise(r => setTimeout(r, 700)); const b = document.querySelector('.hero.hx .hxnx'); return { g: b && b.dataset.g, t: b ? b.textContent : '' }; };
      RCV.tried.add(a.id); m[a.id] = { t: Date.now(), s: { [ord[1].id]: [100, 5000], [last.id]: [900, 10] } };
      const pop = await line();
      m[a.id].c = { [ord[2].id]: [8.4, 9] }; const crit = await line();
      S.rymAvg = { ...(keepR || {}), [nArtist(a.name) + '|' + nTitle(ord[1].title)]: [3.91, 1200] }; const rym = await line();
      if (keep) m[a.id] = keep; else delete m[a.id]; if (keepR) S.rymAvg = keepR; else delete S.rymAvg; RCV.tried.delete(a.id);
      for (const [id, k] of keepM) { if (k) S.marks[id] = k; else delete S.marks[id]; } touch(); render();
      return { pop: pop.g === String(last.id) && /most played/.test(pop.t), crit: crit.g === String(ord[2].id) && /critics 8\.4\/10/.test(crit.t), rym: rym.g === String(ord[1].id) && /RYM 3\.91/.test(rym.t), d: { pop, crit, rym } }; });
    if (rb.skip != null) console.log('  (critics check skipped: ' + rb.skip + ' studio albums)');
    else need('artist page: Next record ranks unheard albums by RYM, then critics, then Deezer plays', rb.pop && rb.crit && rb.rym, rb); }
  // Sealed (12.01-zb): an unheard album on the shelf wears shrink-wrap with its record tucked in; hear a song and close: the wrap comes off
  { const sw = await page.evaluate(async () => { UI.view = null; render(); await new Promise(r => setTimeout(r, 600)); const a = current(), C = a.groups.filter(g => g.kind !== 'Single' && RATEABLE.includes(g.kind) && hxSealed(g, false)), vis = g => { const e = document.querySelector('.hxsl[data-g="' + g.id + '"] .hxc'); return e && e.getBoundingClientRect().height > 60; }, g = C.find(vis) || C[0];
      if (!g) return { none: true }; const el = document.querySelector('.hxsl[data-g="' + g.id + '"]'), v = el && el.querySelector('.hxv'), c = el && el.querySelector('.hxc');
      const tuck = v && c ? Math.round(v.getBoundingClientRect().right - c.getBoundingClientRect().right) : null, rated = document.querySelector('.hxsl:not(.seal) .hxsw');
      return { g: g.id, h: c ? Math.round(c.getBoundingClientRect().height) : 0, cls: !!(el && el.classList.contains('seal')), film: !!(el && el.querySelector('.hxc .hxsw')), tuck, stray: !!rated, first: (stdItems(g)[0] || {}).id }; });
    if (process.env.SHOTS && !sw.none) { await page.evaluate(g => document.querySelector('.hxsl[data-g="' + g + '"]').scrollIntoView({ block: 'start', inline: 'center' }), sw.g); await page.evaluate(() => scrollBy(0, -260)); await page.waitForTimeout(1500); await page.screenshot({ path: path.join(OUT, 'sealed.png') }); }
    if (sw.none) console.log('  (sealed check skipped: no unheard album on this artist)');
    else { need('artist page: an unheard album is sealed, shrink-wrapped with its record tucked in', sw.cls && sw.film && !sw.stray && sw.tuck != null && sw.tuck < 30 && sw.h > 60, sw);
      if (await open(sw.g)) { await page.evaluate(id => { S.marks[id] = { ...(S.marks[id] || {}), done: true }; touch(); UI.gfQ = true; render(); }, sw.first); await page.waitForTimeout(400); await close(); await page.waitForTimeout(1200);
        const off = await page.evaluate(g => { const el = document.querySelector('.hxsl[data-g="' + g + '"]'); return { cls: !!(el && el.classList.contains('seal')), film: !!(el && el.querySelector('.hxsw')) }; }, sw.g);
        await page.evaluate(id => { if (S.marks[id]) { delete S.marks[id].done; if (!Object.keys(S.marks[id]).length) delete S.marks[id]; } touch(); render(); }, sw.first);
        need('Sealed: after hearing a song, the wrap comes off when the album closes', !off.cls && !off.film, off); } } }
  await dxShelf();
  // Year in records (-l): History presses the year into a record (10 grooves, the year on its label) with top albums that open, top songs and the artist of the year
  { const y = await page.evaluate(async () => { UI.view = 'history'; UI.hp = 'year'; UI.hAnim = true; render(); await new Promise(r => setTimeout(r, 1600)); const c = document.querySelector('.yr');
      if (!c) return { card: false }; const top = c.querySelector('.yr-a'), H = c.getBoundingClientRect(); return { card: true, grooves: c.querySelectorAll('.yr-g').length, year: (c.querySelector('.yr-y') || {}).textContent, albums: c.querySelectorAll('.yr-a').length,
        songs: c.querySelectorAll('.yr-s li').length, artist: !!c.querySelector('.yr-t b'), gid: top ? top.dataset.g : '', fits: Math.round(H.right) <= innerWidth + 1, moving: document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.yr') && a.effect.getTiming().iterations === Infinity).length }; });
    if (process.env.SHOTS && y.card) { await page.evaluate(() => document.querySelector('.yr').scrollIntoView({ block: 'center' })); await page.waitForTimeout(1800); await page.locator('.yr').first().screenshot({ path: path.join(OUT, 'yir-phone.png') }); }
    need('History: the year pressed into a record, with top albums, songs and artist', y.card && y.grooves === 10 && /^\d{4}$/.test(y.year || '') && y.albums >= 2 && y.songs >= 1 && y.artist && y.fits && !y.moving, y);
    if (y.gid) { await click(`.yr-a[data-g="${y.gid}"]`); await page.waitForTimeout(1500);
      need('Year in records: a top album opens', await page.evaluate(g => !UI.view && !!(UI.alb && String(UI.alb.g) === g), y.gid)); await close(); } }
  // Heavy rotation (12.01-k): an album with 3 listens leads History's Heavy rotation with ↻ 3
  { const hv = await page.evaluate(async () => { const g = S.music[0].groups[2], k = S.marks[g.id] ? { ...S.marks[g.id] } : null, t = todayISO();
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8, rd: '2026-01-05', ls: [{ d: '2025-06-01', r: 7, s: {} }, { d: '2025-11-01', r: 7.5, s: {} }, { d: '2026-01-05', r: 8, s: {} }] }; touch();
      UI.view = 'history'; UI.hp = 'shelves'; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.hv'), f = c && c.querySelector('.hv-i');
      const out = { card: !!c, first: f && f.dataset.g, count: f && f.querySelector('.otd-y i').textContent };
      if (k) S.marks[g.id] = k; else delete S.marks[g.id]; touch(); render(); return out; });
    need('History: Heavy rotation leads with the most-listened album and its count', hv.card && hv.first === 'a0g2' && /3$/.test(hv.count || ''), hv); }
  // Grower / faded (12.01-l): first listen 6, latest 8 = a grower chip on its History row
  { const gw = await page.evaluate(async () => { const g = S.music[0].groups[2], k = S.marks[g.id] ? { ...S.marks[g.id] } : null;
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8, rd: '2026-01-05', ls: [{ d: '2025-06-01', r: 6, s: {} }, { d: '2026-01-05', r: 8, s: {} }] }; touch(); UI.view = 'history'; UI.hp = 'log'; UI.hk = 'all'; render(); await new Promise(r => setTimeout(r, 900));
      const c = document.querySelector('.hgw.grower'); const out = { chip: !!c, txt: c && c.textContent }; if (k) S.marks[g.id] = k; else delete S.marks[g.id]; touch(); render(); return out; });
    need('History: an album up 2 points since its first listen is marked grower', gw.chip, gw); }
  // The 10s (12.01-m): an album rated 10 hangs on History's wall of 10s
  { const t = await page.evaluate(async () => { const g = S.music[0].groups[3], k = S.marks[g.id] ? { ...S.marks[g.id] } : null; S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 10, rd: '2026-02-02' }; touch();
      UI.view = 'history'; UI.hp = 'shelves'; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.t10'), ids = c ? [...c.querySelectorAll('.t10-i')].map(b => b.dataset.g) : [];
      const W = c && c.getBoundingClientRect(), it = c && c.querySelector('.t10-i'), d = it && it.querySelector('.t10-d'), sl = it && it.querySelector('.pvslv'), D = d && d.getBoundingClientRect(), L = sl && sl.getBoundingClientRect(); const disc = !!(D && L && D.right > L.right + 8 && !!it.querySelector('.t10-k')); if (k) S.marks[g.id] = k; else delete S.marks[g.id]; touch(); render(); return { card: !!c, ids, disc, fits: !!W && Math.round(W.right) <= innerWidth + 1 }; });
    need('History: an album rated 10 hangs on The 10s wall, a jacket with its picture disc out to the right', t.card && t.ids.includes('a0g3') && t.fits && t.disc, t); 
    if (process.env.SHOTS) { await page.evaluate(() => { window.__t10k = S.music[0].groups.slice(0, 3).map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]); for (const [id] of window.__t10k) S.marks[id] = { ...(S.marks[id] || {}), r: 10, rd: '2026-03-0' + (1 + window.__t10k.findIndex(x => x[0] === id)) }; touch(); UI.view = 'history'; UI.hp = 'shelves'; UI.hAnim = true; render(); });
      await page.waitForTimeout(2200); await page.locator('.t10').screenshot({ path: path.join(OUT, 'tens.png') });
      await page.evaluate(() => { for (const [id, k] of window.__t10k) { if (k) S.marks[id] = k; else delete S.marks[id]; } touch(); render(); }); } }
  // Desert island 10 + Your shelves (12.01-zk): fill a slot from its picker, move it, swap it, take it off (each change logged); make a shelf, add two albums, reorder; no full redraw on any of it; saved
  { await page.evaluate(() => { window.__islK = [S.isl, S.shelves]; delete S.isl; delete S.shelves; UI.islS = null; UI.shS = null; UI.view = 'history'; UI.hp = 'shelves'; render(); const rf = window.renderFull; window.__shF = 0; window.__shRF = rf; window.renderFull = function () { window.__shF++; (window.__shW = window.__shW || []).push(String(new Error().stack).split('\n').slice(2, 6).join(' < ')); return rf.apply(this, arguments); }; }); await page.waitForTimeout(900);
    const i0 = await page.evaluate(() => { const c = document.querySelector('.isl'); if (!c) return { card: false }; const p = c.querySelector('.isl-pick[data-k="0"]'); const W = c.getBoundingClientRect(); return { card: true, slots: c.querySelectorAll('.isl-i').length, a: p && p.options[1] && p.options[1].value, b: p && p.options[2] && p.options[2].value, fits: Math.round(W.right) <= innerWidth + 1 }; });
    if (i0.card && i0.a && i0.b) {
      await page.selectOption('.isl-pick[data-k="0"]', i0.a); await page.waitForTimeout(400);
      if (process.env.SHOTS) await page.locator('.isl').screenshot({ path: path.join(OUT, 'island.png') });
      await click('.isl [data-act="islsel"][data-k="0"]'); await page.waitForTimeout(300); await click('.isl [data-act="islmv"][data-d="1"]'); await page.waitForTimeout(300);
      await page.selectOption('.isl-bar .isl-pick', i0.b); await page.waitForTimeout(300);
      const i1 = await page.evaluate(() => ({ ids: (S.isl && S.isl.ids || []).slice(0, 3), log: (S.isl && S.isl.log || []).length, bar: !!document.querySelector('.isl-bar') }));
      await click('.isl [data-act="islrm"]'); await page.waitForTimeout(300);
      const i2 = await page.evaluate(() => ({ ids: (S.isl.ids || []).filter(Boolean).length, log: S.isl.log.length, lines: document.querySelectorAll('.isl-log li').length }));
      await page.fill('#shf-name', 'Road trip'); await page.press('#shf-name', 'Enter'); await page.waitForTimeout(400);
      const sid = await page.evaluate(() => (S.shelves || [])[0] && S.shelves[0].id);
      if (sid) { await page.selectOption(`.shf-pick[data-s="${sid}"]`, i0.a); await page.waitForTimeout(300); await page.selectOption(`.shf-pick[data-s="${sid}"]`, i0.b); await page.waitForTimeout(300);
        await click(`.shf [data-act="shsel"][data-k="1"]`); await page.waitForTimeout(300); await click('.shf [data-act="shmv"][data-d="-1"]'); await page.waitForTimeout(300);
        if (process.env.SHOTS) await page.locator('.shf').screenshot({ path: path.join(OUT, 'shelves.png') }); }
      const sh = await page.evaluate(() => ({ n: (S.shelves || []).length, name: S.shelves && S.shelves[0] && S.shelves[0].n, ids: S.shelves && S.shelves[0] && S.shelves[0].ids, shown: document.querySelectorAll('.shf .shf-1 [data-act="shsel"]').length, full: window.__shF, why: window.__shW }));
      await page.evaluate(() => { window.renderFull = window.__shRF; });
      need('Desert island 10: ten slots, a pick fills one, it moves, swaps (logged) and comes off', i0.slots === 10 && i0.fits && i1.ids[0] == null && i1.ids[1] === i0.b && i1.log === 2 && i1.bar && i2.ids === 0 && i2.log === 3 && i2.lines === 3, { i0, i1, i2 });
      need('Your shelves: make one, add albums, reorder; no full redraw on any shelf change', sh.n === 1 && sh.name === 'Road trip' && sh.shown === 2 && sh.ids && sh.ids[0] === i0.b && sh.ids[1] === i0.a && sh.full === 0, sh);
    } else need('Desert island 10: the card shows on History › Shelves with a picker', false, i0);
    await page.evaluate(() => { window.renderFull = window.__shRF || window.renderFull; const [a, b] = window.__islK || []; if (a) S.isl = a; else delete S.isl; if (b) S.shelves = b; else delete S.shelves; touch(); render(); }); }
  // The song shelf (12.01-n): History shows the top-rated songs as 7-inches, best first
  { const ss = await page.evaluate(async () => { UI.view = 'history'; UI.hp = 'shelves'; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.ss'); if (!c) return { card: false };
      const sc = [...c.querySelectorAll('.wk-7r i')].map(x => parseFloat(x.textContent)); return { card: true, n: sc.length, sorted: sc.every((v, i) => !i || v <= sc[i - 1]), min: Math.min(...sc) }; });
    need('History: The song shelf shows your top songs (8+) best first', ss.card && ss.n >= 3 && ss.sorted && ss.min >= 8, ss); }
  // Year goal (12.01-q): tapping 50 on History sets the year's goal; a record with 12 grooves shows N OF 50
  { await page.evaluate(() => { UI.view = 'history'; UI.hp = 'year'; render(); }); await page.waitForTimeout(800); await click('.gly [data-act="goalset"][data-v="50"]', false); await page.waitForTimeout(700);
    const gy = await page.evaluate(() => { const c = document.querySelector('.gly'); const out = { set: (S.goals || {}).yr, grooves: c ? c.querySelectorAll('.gl-rec g circle').length : 0, of: c && [...c.querySelectorAll('.gl-rec text')].map(t => t.textContent).join(' ') }; delete S.goals; touch(); render(); return out; });
    need('History: a year goal of 50 shows a record filling toward it', gy.set === 50 && gy.grooves === 12 && /OF 50/.test(gy.of || ''), gy); }
  // Your scores, looked at (12.01-s): History shows insight tiles that fit the phone and don't throw
  { const ins = await page.evaluate(async () => { const ks = []; S.music.slice(0, 3).forEach((a, ai) => a.groups.forEach((g, i) => { ks.push([g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]); S.marks[g.id] = { ...(S.marks[g.id] || {}), r: [6, 8, 7.5, 9, 5, 8.5, 7, 6.5][(i + ai) % 8], rd: (2025 + (i % 2)) + '-0' + (i % 9 + 1) + '-1' + (i % 9) }; })); window.__insk = ks; touch(); UI.view = 'history'; UI.hp = 'insights'; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.ins'); if (!c) return { card: false, every: rhAll(true).filter(e => !e.sg && e.r).length };
      const W = c.getBoundingClientRect(); return { card: true, tiles: [...c.querySelectorAll('.ins-t .pvlab')].map(x => x.textContent), fits: Math.round(W.right) <= innerWidth + 1, side: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    need('History: Your scores, looked at shows insight tiles that fit', ins.card && ins.tiles.length >= 2 && ins.fits && ins.side, ins);
    await page.evaluate(() => { for (const [id, m] of window.__insk || []) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); }); }
  // Crate dig (12.01-v): with an artist averaging 8 over 2 albums, their unrated albums stand in History's Crate dig, sealed
  { const dg = await page.evaluate(async () => { const a = S.music[0], k = a.groups.map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]);
      a.groups.forEach((g, i) => { if (i < 2) S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8, rd: '2026-01-0' + (i + 1) }; else { const m = { ...(S.marks[g.id] || {}) }; delete m.r; S.marks[g.id] = m; } }); touch();
      UI.view = 'history'; UI.hp = 'crates'; UI.dgI = 0; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.dig'); const out = c ? { card: true, n: c.querySelectorAll('.crx-c').length, sealed: c.querySelectorAll('.crx-c .pvslv.swr').length, want: a.groups.filter((g, i) => i >= 2 && (g.kind === 'Studio album' || g.kind === 'EP')).length } : { card: false };
      for (const [id, m] of k) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); return out; });
    if (process.env.SHOTS && dg.card) { await page.evaluate(() => document.querySelector('.dig').scrollIntoView({ block: 'center' })); await page.waitForTimeout(900); await page.locator('.dig').screenshot({ path: path.join(OUT, 'dig.png') }); }
    need('History: Crate dig holds the unrated albums of an artist you rate highly, still sealed', dg.card && dg.n === dg.want && dg.sealed === dg.n, dg); }
  // Month in records (12.01-d): History presses a month into a record; ‹ walks to an earlier rated month; Share hands the share sheet a PNG
  { const m = await page.evaluate(async () => { UI.view = 'history'; UI.hp = 'year'; UI.hMo = ''; render(); await new Promise(r => setTimeout(r, 1200)); const c = document.querySelector('.mir'); if (!c) return { card: false };
      const h0 = c.querySelector('h3').textContent, g = c.querySelectorAll('.yr-g').length, al = c.querySelectorAll('.yr-a').length, H = c.getBoundingClientRect(), ms = hMoList(rhAll(true));
      const pb = c.querySelector('[data-act="hmo"][aria-label="Earlier month"]'); let h1 = h0; if (pb && !pb.disabled) { pb.click(); await new Promise(r => setTimeout(r, 700)); h1 = document.querySelector('.mir h3').textContent; }
      let got = null; const os = navigator.share, oc = navigator.canShare; navigator.canShare = () => true; navigator.share = d => { got = d; return Promise.resolve(); };
      document.querySelector('.mir [data-act="hmoshare"]').click(); for (let k = 0; k < 40 && !got; k++) await new Promise(r => setTimeout(r, 100)); navigator.share = os; navigator.canShare = oc;
      const f = got && got.files && got.files[0]; return { card: true, h0, h1, g, al, months: ms.length, fits: Math.round(H.right) <= innerWidth + 1, file: f ? f.type + ' ' + f.size : null }; });
    need('History: Month in records presses a month into a record with its top albums, and ‹ walks to an earlier month', m.card && /in records$/.test(m.h0) && m.g === 10 && m.al >= 1 && m.fits && (m.months < 2 || m.h1 !== m.h0), m);
    need('Month in records: Share makes a PNG picture', !!m.file && /^image\/png \d{4,}/.test(m.file), m); }
  // Spin something (-o): from History, deals a high-rated album you haven't come back to; Another deals a different one; Open it opens it
  { await page.evaluate(() => { UI.view = 'history'; UI.hp = 'log'; UI.spin = null; render(); }); await page.waitForTimeout(700); const there = await click('.pvset-sb [data-act="hspin"]', false); await page.waitForTimeout(900);
    const sp = await page.evaluate(() => { const c = document.querySelector('.spn'); if (!c || !UI.spin) return { card: false }; const e = rhAll(false).find(x => String(x.id) === UI.spin.id);
      return { card: true, id: UI.spin.id, r: e ? e.r : 0, title: (c.querySelector('.spn-t>b') || {}).textContent, pool: spinPool().length, sideScroll: document.scrollingElement.scrollWidth - innerWidth }; });
    if (process.env.SHOTS && sp.card) { await page.locator('.spn').screenshot({ path: path.join(OUT, 'spin-phone.png') }); }
    need('Spin something deals a high-rated album', there && sp.card && sp.r >= 7 && !!sp.title && sp.sideScroll <= 1, sp);
    if (sp.card && sp.pool > 1) { await click('.spn [data-act="hspin"]'); await page.waitForTimeout(700); const id2 = await page.evaluate(() => UI.spin && UI.spin.id); need('Spin something: Another deals a different album', id2 && id2 !== sp.id, { first: sp.id, id2 }); }
    if (sp.card) { const g = await page.evaluate(() => document.querySelector('.spn [data-act="hgo"]').dataset.g); await click('.spn [data-act="hgo"]'); await page.waitForTimeout(1500);
      need('Spin something: Open it opens the album', await page.evaluate(g => !UI.view && !!(UI.alb && String(UI.alb.g) === g), g)); await close(); } }
  // Listening calendar (-p): History shows the month as a calendar with a little record on each day you logged something; tapping a day lists it, an album there opens; the arrows walk months
  { await page.evaluate(() => { UI.view = 'history'; UI.hp = 'year'; UI.lcM = ''; UI.lcD = ''; UI.hAnim = true; render(); }); await page.waitForTimeout(1400);
    const lc = await page.evaluate(() => { const c = document.querySelector('.lc'); if (!c) return { card: false }; const D = lcDays(rhAll(true)), M = c.querySelector('.lc-g').dataset.m, want = Object.keys(D).filter(k => k.startsWith(M)).length, H = c.getBoundingClientRect();
      const r = c.querySelector('.lc-d.on'); return { card: true, M, recs: c.querySelectorAll('.lc-d.on .lc-r').length, want, cells: c.querySelectorAll('.lc-d').length, day: r ? r.dataset.v : '', n: r ? D[r.dataset.v].length : 0, fits: Math.round(H.right) <= innerWidth + 1, sideScroll: document.scrollingElement.scrollWidth - innerWidth,
        moving: document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.lc') && a.effect.getTiming().iterations === Infinity).length }; });
    if (process.env.SHOTS && lc.card) { await page.evaluate(() => document.querySelector('.lc').scrollIntoView({ block: 'center' })); await page.waitForTimeout(900); await page.locator('.lc').screenshot({ path: path.join(OUT, 'cal-phone.png') }); }
    need('History: listening calendar, a record on each logged day of the month', lc.card && lc.recs > 0 && lc.recs === lc.want && lc.cells >= 28 && lc.fits && lc.sideScroll <= 1 && !lc.moving, lc);
    if (lc.day) { await page.evaluate(() => { const rf = window.renderFull; window.__lcF = 0; window.__lcRF = rf; window.renderFull = function () { window.__lcF++; return rf.apply(this, arguments); }; }); await click(`.lc-d[data-v="${lc.day}"]`); await page.waitForTimeout(600);
      const rd = await page.evaluate(() => { window.renderFull = window.__lcRF; return { full: window.__lcF, sel: !!document.querySelector('.lc-d.sel[aria-pressed="true"]') }; });
      need('Listening calendar: a day tap redraws only the calendar (no full redraw), day marked', rd.full === 0 && rd.sel, rd);
      const sel = await page.evaluate(() => { const s = document.querySelector('.lc-sel'); return s ? { items: s.querySelectorAll('li').length, g: (s.querySelector('[data-act="hgo"]') || { dataset: {} }).dataset.g } : null; });
      if (process.env.SHOTS && sel) await page.locator('.lc').screenshot({ path: path.join(OUT, 'cal-day.png') });
      need('Listening calendar: tapping a day lists what you logged', sel && sel.items === lc.n, { sel, n: lc.n });
      if (sel && sel.g) { await click(`.lc-sel [data-act="hgo"][data-g="${sel.g}"]`); await page.waitForTimeout(1500); need('Listening calendar: an album from a day opens', await page.evaluate(g => !UI.view && !!(UI.alb && String(UI.alb.g) === g), sel.g)); await close(); } }
    await page.evaluate(() => { UI.view = 'history'; UI.hp = 'year'; render(); }); await page.waitForTimeout(600);
    const pv = await page.evaluate(() => { const b = document.querySelector('.lc [data-act="lcm"][aria-label="Previous month"]'); return b && !b.disabled ? b.dataset.v : ''; });
    if (pv) { await click('.lc [data-act="lcm"][aria-label="Previous month"]'); await page.waitForTimeout(800); need('Listening calendar: the arrow walks to the previous month', await page.evaluate(v => (document.querySelector('.lc-g') || { dataset: {} }).dataset.m === v, pv), pv); } }
  // Liner notes (-q): inside an open album, + Add a liner note, type a line, Save: it's printed on the inside card with no full redraw, and it's still there after close/reopen
  await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(900);
  if (await open('a0g5')) { const before = await page.evaluate(() => { const rf = window.renderFull; window.__lnFull = 0; window.__lnRf = rf; window.renderFull = function () { window.__lnFull++; return rf.apply(this, arguments); }; return !!document.querySelector('.group.sleeve.gf .gf-ln.add'); });
    await click('.group.sleeve.gf .gf-ln.add'); await page.waitForTimeout(300);
    const txt = 'Side two is the whole point'; const typed = await page.evaluate(t => { const i = document.querySelector('.group.sleeve.gf .gf-ln.ed input'); if (!i) return false; i.value = t; i.form.requestSubmit(); return true; }, txt); await page.waitForTimeout(1300);
    const ln = await page.evaluate(() => { const q = document.querySelector('.group.sleeve.gf .gf-ln blockquote'), full = window.__lnFull; window.renderFull = window.__lnRf; const g = S.music[0].groups[5], H = q && q.getBoundingClientRect(); return { text: q ? q.textContent : '', full, mark: (S.marks[g.id] || {}).ln || '', fits: !!H && H.width > 0 && Math.round(H.right) <= innerWidth + 1 }; });
    if (process.env.SHOTS) { await page.evaluate(() => { const b = document.querySelector('.gfpg [data-pg="0"]'); if (b) b.click(); }); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(OUT, 'liner-phone.png') }); await page.evaluate(() => { const b = document.querySelector('.gfpg [data-pg="1"]'); if (b) b.click(); }); await page.waitForTimeout(600); }
    need('Liner notes: a line written in an open album is printed on the inside card, without a full redraw', before && typed && ln.text === txt && ln.mark === txt && ln.full === 0 && ln.fits, ln);
    await close(); await page.waitForTimeout(300);
    need('Liner notes: still there after close and reopen', (await open('a0g5')) && (await page.evaluate(() => (document.querySelector('.group.sleeve.gf .gf-ln blockquote') || {}).textContent)) === txt);
    await close(); }
  else need('Liner notes: album opens', false);
  // Discography complete (12.01-f): with every studio album of the artist rated, a gold seal shows under Your progress; one unrated, no seal
  { const dc = await page.evaluate(async () => { UI.view = null; const a = S.music.find(x => x.id === UI.sel.music) || S.music[0], st = a.groups.filter(g => g.kind === 'Studio album'), keep = st.map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]);
      st.forEach(g => { S.marks[g.id] = { ...(S.marks[g.id] || {}), r: rating(g.id) || 7 }; }); touch(); render(); await new Promise(r => setTimeout(r, 400));
      const el = document.querySelector('.hxdone'), on = !!el, txt = el ? el.getAttribute('aria-label') : '', H = el && el.getBoundingClientRect();
      const m0 = { ...S.marks[st[0].id] }; delete m0.r; S.marks[st[0].id] = m0; touch(); render(); await new Promise(r => setTimeout(r, 300)); const off = !document.querySelector('.hxdone');
      keep.forEach(([id, m]) => { if (m) S.marks[id] = m; else delete S.marks[id]; }); touch(); render(); return { n: st.length, on, txt, off, fits: !!H && Math.round(H.right) <= innerWidth + 1 }; });
    need('Discography complete: every studio album rated stamps the seal on the artist page (gone when one is unrated)', dc.n < 2 || (dc.on && dc.off && dc.fits && new RegExp('all ' + dc.n + ' studio albums').test(dc.txt)), dc); }
  // Ring wear (12.01-p): 3 listens wears a ring into the shelf sleeve, 6 a deeper one; 1 listen, none
  { const rw = await page.evaluate(async () => { const a = S.music[0], g3 = a.groups[1], g6 = a.groups[2], k = [g3, g6].map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]);
      const L = n => Array.from({ length: n }, (_, i) => ({ d: '2025-0' + (i % 9 + 1) + '-01', r: 7, s: {} })); S.marks[g3.id] = { ...(S.marks[g3.id] || {}), r: 7, ls: L(3) }; S.marks[g6.id] = { ...(S.marks[g6.id] || {}), r: 7, ls: L(6) }; touch();
      UI.view = null; render(); await new Promise(r => setTimeout(r, 400)); const w = id => { const e = document.querySelector(`.hxsl[data-g="${id}"] .hxc .hxw`); return e ? e.className : ''; };
      const out = { three: w(g3.id), six: w(g6.id), none: w(a.groups[0].id) }; for (const [id, m] of k) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); return out; });
    need('Ring wear: 3 listens wears a ring into the shelf sleeve, 6 a deeper one', rw.three === 'hxw' && rw.six === 'hxw w2' && rw.none === '', rw); }
  // Coming soon (12.05-g): an announced release stands on the artist's shelf as a stamped, untappable sleeve, not counted as a release
  { const prev = await page.evaluate(async () => { UI.view = null; const a = S.music.find(x => x.id === UI.sel.music) || S.music[0], prev = localStorage.getItem('pb_nrup');
      const d = new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10); localStorage.setItem('pb_nrup', JSON.stringify([{ aid: a.id, t: 'Bench Upcoming Record', d }]));
      render(); await new Promise(r => setTimeout(r, 300)); return prev; });
    const cs = await page.evaluate(() => { const a = S.music.find(x => x.id === UI.sel.music) || S.music[0], t = document.querySelector('.hx .hxsoon'), sub = (document.querySelector('.hx .hxsub') || {}).textContent || '';
      return { tile: !!t, stamp: !!(t && /^Out /.test((t.querySelector('.hxstamp') || {}).textContent || '')), tappable: !!(t && (t.dataset.g || t.dataset.act)), counted: sub.includes((a.groups.length + 1) + ' release'), era: !!(t && t.closest('.hxera-soon')) || !document.querySelector('.hx .hxrow.eras') }; });
    if (process.env.SHOTS && cs.tile) { await page.evaluate(() => document.querySelector('.hx .hxsoon').scrollIntoView({ block: 'center' })); await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, 'coming-soon.png') }); }
    cs.gone = await page.evaluate(async prev => { if (prev == null) localStorage.removeItem('pb_nrup'); else localStorage.setItem('pb_nrup', prev); render(); await new Promise(r => setTimeout(r, 200)); return !document.querySelector('.hx .hxsoon'); }, prev);
    need('Coming soon: an announced release shows on the shelf, stamped with its day, not tappable or counted', cs.tile && cs.stamp && !cs.tappable && !cs.counted && cs.era && cs.gone, cs); }
  // Peak album (12.01-g): the artist's top-rated album wears the crown sticker on its shelf sleeve, and only that one
  { const pk = await page.evaluate(async () => { UI.view = null; const a = S.music.find(x => x.id === UI.sel.music) || S.music[0], L = a.groups.filter(g => RATEABLE.includes(g.kind) && rating(g.id));
      const mx = Math.max(...L.map(g => rating(g.id))), want = L.filter(g => rating(g.id) === mx).map(g => String(g.id)); render(); await new Promise(r => setTimeout(r, 300));
      const got = [...document.querySelectorAll('.hxsl .hxcrown')].map(c => c.closest('.hxsl').dataset.g), c0 = document.querySelector('.hxcrown'), H = c0 && c0.getBoundingClientRect(), S0 = c0 && c0.closest('.hxsl').querySelector('.hxc').getBoundingClientRect();
      return { rated: L.length, want, got, inside: !!H && H.top >= S0.top - 1 && H.left >= S0.left - 1 }; });
    need('Peak album: the top-rated album (and only it) wears the crown on its shelf sleeve', pk.rated < 2 || (pk.want.length > 2 ? pk.got.length === 0 : pk.got.sort().join() === pk.want.sort().join() && pk.inside), pk); }
  // Special pressings (12.01-h): a 9 is colored vinyl and a 10 a picture disc, on the shelf record and on the open album's record
  { const keep = await page.evaluate(() => { const a = S.music[0], k = [a.groups[7], a.groups[6]].map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]);
      S.marks[a.groups[7].id] = { ...(S.marks[a.groups[7].id] || {}), r: 9 }; S.marks[a.groups[6].id] = { ...(S.marks[a.groups[6].id] || {}), r: 10 }; touch(); UI.view = null; render(); return k; });
    await page.waitForTimeout(500);
    const sh = await page.evaluate(() => { const c = s => { const v = document.querySelector(`.hxsl[data-g="${s}"] .hxv.vgr`); return v ? v.className + '|' + (v.style.getPropertyValue('--pa') ? 'pa' : '') : 'none'; }; return { nine: c('a0g7'), ten: c('a0g6') }; });
    let op9 = null, op10 = null;
    if (await open('a0g7')) { op9 = await page.evaluate(() => { const v = document.querySelector('.group.sleeve.gf .gf-vr'); return v ? v.className + '|' + getComputedStyle(v).backgroundImage.includes('repeating-radial') : null; }); await close(); }
    if (await open('a0g6')) { op10 = await page.evaluate(() => { const v = document.querySelector('.group.sleeve.gf .gf-vr'); return v ? v.className + '|' + /url\(/.test(getComputedStyle(v).backgroundImage) : null; }); await close(); }
    await page.evaluate(k => { for (const [id, m] of k) { if (m) S.marks[id] = m; else delete S.marks[id]; } touch(); render(); }, keep);
    need('Special pressings: a 9 is colored vinyl and a 10 a picture disc, on the shelf and in the open album', /\bcv\b/.test(sh.nine) && /\bpd\b/.test(sh.ten) && /\|pa$/.test(sh.ten) && /\bcv\b.*\|true$/.test(op9 || '') && /\bpd\b.*\|true$/.test(op10 || ''), { sh, op9, op10 }); }
  // Mood tags (12.01-e): in an open album, + Add a mood tag, stamp 'late night' and a tag of your own, Done: printed on the card, no full redraw;
  // History's Your crates then stands that album in the 'late night' crate, and tapping the front sleeve opens it
  await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(900);
  if (await open('a0g6')) { await page.evaluate(() => { const rf = window.renderFull; window.__tgFull = 0; window.__tgRf = rf; window.renderFull = function () { window.__tgFull++; return rf.apply(this, arguments); }; });
    const can = await click('.group.sleeve.gf .gf-tga', false); await page.waitForTimeout(300);
    await click('.group.sleeve.gf .gf-tg.ed [data-t="late night"]', false); await page.waitForTimeout(300);
    await page.evaluate(() => { const i = document.querySelector('.group.sleeve.gf .tg-add input'); if (i) { i.value = 'Sunday  Morning '; i.form.requestSubmit(); } }); await page.waitForTimeout(500);
    await click('.group.sleeve.gf [data-act="tgdone"]', false); await page.waitForTimeout(500);
    const tg = await page.evaluate(() => { const full = window.__tgFull; window.renderFull = window.__tgRf; const g = S.music[0].groups[6], c = [...document.querySelectorAll('.group.sleeve.gf .gf-tg .tgc')].map(x => x.textContent);
      return { can: true, chips: c, mark: (S.marks[g.id] || {}).tg || [], full }; });
    need('Mood tags: stamped in an open album (a starter tag and your own), printed on the card, without a full redraw', can && tg.chips.join('|') === 'late night|sunday morning' && tg.mark.join('|') === 'late night|sunday morning' && tg.full === 0, tg);
    await close(); await page.waitForTimeout(300);
    const cr = await page.evaluate(async () => { UI.view = 'history'; UI.hp = 'crates'; UI.tgC = 'late night'; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.htg'); if (!c) return { card: false };
      const f = c.querySelector('.crx-c.front .crx-b'); return { card: true, tags: [...c.querySelectorAll('.htg-t .tgc')].map(x => x.textContent.replace(/\s*\d+$/, '')), front: f && f.dataset.g, n: c.querySelectorAll('.crx-c').length }; });
    need('Mood tags: History\'s Your crates holds the tagged album in its crate', cr.card && cr.tags.includes('late night') && cr.tags.includes('sunday morning') && cr.front === 'a0g6' && cr.n === 1, cr);
    if (cr.front) { await click('.htg .crx-c.front .crx-b'); await page.waitForTimeout(1500); need('Mood tags: the crate\'s front sleeve opens its album', await page.evaluate(() => !UI.view && !!(UI.alb && String(UI.alb.g) === 'a0g6'))); await close(); }
    await page.evaluate(() => { const g = S.music[0].groups[6], m = { ...(S.marks[g.id] || {}) }; delete m.tg; S.marks[g.id] = m; touch(); UI.view = null; render(); }); await page.waitForTimeout(600); }
  else need('Mood tags: album opens', false);
  // Friends on the insert card (-r): with friends who rated the album, the album's rating card pins each one's face above the slider at their score, with their average under the numbers
  await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(900);
  if (await open('a0g4')) { const fr = await page.evaluate(async () => { const a = S.music[0], g = a.groups[4], { k, t } = accKeys(a, g); window.__acc = { token: ACC.token, me: ACC.me, rows: ACX.rows };
      ACC.token = 'bench'; ACC.me = { uid: 'me', name: 'Me' }; ACX.rows = { ['music:' + a.id]: [{ uid: 'f1', name: 'Mia', r: 8, k, t }, { uid: 'f2', name: 'Sam', r: 6.5, k, t }, { uid: 'f3', name: 'Jo', r: 8, k, t }] };
      const b = document.querySelector('.group.sleeve.gf .sl-rate.gfr'); if (!b) return { btn: false }; b.click(); await new Promise(r => setTimeout(r, 900));
      const rt = document.querySelector('.group.sleeve.gf .rater'), pins = rt ? [...rt.querySelectorAll('.rt-fp')] : [], rail = rt && rt.querySelector('.rt-rail').getBoundingClientRect();
      const at = pins.map(p => { const R = p.getBoundingClientRect(); return Math.round((R.left + R.width / 2 - rail.left) / rail.width * 9 + 1); });
      const out = { btn: true, rater: !!rt, pins: pins.length, at, line: (rt && rt.querySelector('.rt-frl') || {}).textContent || '', stacked: pins.length === 3 && Math.abs(pins[0].getBoundingClientRect().top - pins[1].getBoundingClientRect().top) >= 18 };
      return out; });
    if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, 'friends-card.png') });
    await page.evaluate(async () => { const c = document.querySelector('.group.sleeve.gf .rater [data-act="rclose"]'); if (c) c.click(); await new Promise(r => setTimeout(r, 500)); ACC.token = __acc.token; ACC.me = __acc.me; ACX.rows = __acc.rows; });
    need('Friends on the insert card: a face per friend at their score, stacked on a shared score, with their average', fr.rater && fr.pins === 3 && fr.at[0] === 8 && fr.at[1] === 8 && Math.abs(fr.at[2] - 6.5) <= .5 && /avg 7\.5/.test(fr.line) && /Mia/.test(fr.line) && fr.stacked, fr);
    await close(); }
  // Then → now (11.30-g): rating an album on a relisten shows last listen's score next to this one, and the new score and change follow the slider
  await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(700);
  { const gid = await page.evaluate(() => { const g = S.music[0].groups[4]; window.__lsm = S.marks[g.id] ? JSON.parse(JSON.stringify(S.marks[g.id])) : null;
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 0, ls: [{ d: '2026-03-03', r: 7, s: {} }, { d: '', r: 0, s: {} }] }; delete S.marks[g.id].rd; touch(); render(); return g.id; });
    await page.waitForTimeout(600);
    if (await open('a0g4')) { const tn = await page.evaluate(async () => { const b = document.querySelector('.group.sleeve.gf .sl-rate.gfr'); if (!b) return { btn: false }; b.click(); await new Promise(r => setTimeout(r, 900));
        const rt = document.querySelector('.group.sleeve.gf .rater'), ls = rt && rt.querySelector('.rt-ls'); if (!ls) return { btn: true, line: false, rater: !!rt };
        const o = { btn: true, line: true, text0: ls.textContent }; const s = rt.querySelector('.rt-s'); s.value = '8.5'; s.dispatchEvent(new Event('input', { bubbles: true }));
        o.now = ls.querySelector('.rt-lsn').textContent; o.d = ls.querySelector('.rt-lsd').textContent; o.up = ls.querySelector('.rt-lsd').classList.contains('up'); return o; });
      if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, 'then-now.png') });
      await page.evaluate(async () => { const c = document.querySelector('.group.sleeve.gf .rater [data-act="rclose"]'); if (c) c.click(); await new Promise(r => setTimeout(r, 500)); });
      need('Then → now: a relisten\'s rating card shows last listen\'s score, and the new one and the change follow the slider', tn.line && /Last listen/i.test(tn.text0) && /7/.test(tn.text0) && /–/.test(tn.text0) && tn.now === '8.5' && tn.d === '+1.5' && tn.up, tn);
      await close(); } else need('Then → now: album opens', false);
    await page.evaluate(id => { if (__lsm) S.marks[id] = __lsm; else delete S.marks[id]; touch(); render(); }, gid); await page.waitForTimeout(500); }
  // Blind rerating (12.01-u): with it on, a relisten's rating card hides last listen's score (?) and dragging doesn't give it away
  { await page.evaluate(() => { localStorage.setItem('pb_blind', '1'); const g = S.music[0].groups[4]; window.__lsb = S.marks[g.id] ? JSON.parse(JSON.stringify(S.marks[g.id])) : null;
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 0, ls: [{ d: '2026-03-03', r: 7, s: {} }, { d: '', r: 0, s: {} }] }; delete S.marks[g.id].rd; UI.view = null; touch(); render(); }); await page.waitForTimeout(600);
    if (await open('a0g4')) { const bl = await page.evaluate(async () => { const b = document.querySelector('.group.sleeve.gf .sl-rate.gfr'); if (!b) return { btn: false }; b.click(); await new Promise(r => setTimeout(r, 900));
        const rt = document.querySelector('.group.sleeve.gf .rater'), ls = rt && rt.querySelector('.rt-ls'); if (!ls) return { line: false }; const t0 = ls.textContent, s = rt.querySelector('.rt-s'); s.value = '8.5'; s.dispatchEvent(new Event('input', { bubbles: true }));
        const t1 = ls.textContent; const c = rt.querySelector('[data-act="rclose"]'); if (c) c.click(); await new Promise(r => setTimeout(r, 500)); return { line: true, t0, t1 }; });
      need('Blind rerating: the last listen\'s score stays hidden on the rating card, even while dragging', bl.line && /\?/.test(bl.t0) && !/7/.test(bl.t0) && !/7|\+1\.5/.test(bl.t1), bl);
      await close(); } else need('Blind rerating: album opens', false);
    await page.evaluate(() => { localStorage.removeItem('pb_blind'); const g = S.music[0].groups[4]; if (__lsb) S.marks[g.id] = __lsb; else delete S.marks[g.id]; touch(); render(); }); await page.waitForTimeout(500); }
  // Friends this week (11.30-j): signed in with friends, History lists what they rated in the last seven days (not older), newest first, with their score
  { const fw = await page.evaluate(async () => { window.__acc2 = { token: ACC.token, me: ACC.me, rows: FEED.rows, at: FEED.at };
      const d = n => { const t = new Date(); t.setDate(t.getDate() - n); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
      ACC.token = 'bench'; ACC.me = { uid: 'me', name: 'Me' }; FEED.rows = [{ uid: 'f1', name: 'Mia', n: 'Blue Album', a: 'Weezer', r: 8.5, d: d(1), kind: 'a', k: 'ta:x|blue album' }, { uid: 'f2', name: 'Sam', n: 'Red', a: 'Taylor', r: 7, d: d(3), kind: 'a', k: 'ta:y|red' }, { uid: 'f1', name: 'Mia', n: 'Old One', a: 'Z', r: 9, d: d(20), kind: 'a', k: 'ta:z|old' }]; FEED.at = Date.now();
      UI.view = 'history'; UI.hp = 'log'; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.hfw'); if (!c) return { card: false };
      return { card: true, rows: [...c.querySelectorAll('.hfw-r')].map(r => r.querySelector('.hfw-t b').textContent + ' ' + r.querySelector('em').textContent), sub: c.querySelector('.pvsm').textContent }; });
    if (process.env.SHOTS && fw.card) await page.locator('.hfw').screenshot({ path: path.join(OUT, 'friends-week.png') });
    await page.evaluate(() => { ACC.token = __acc2.token; ACC.me = __acc2.me; FEED.rows = __acc2.rows; FEED.at = __acc2.at; UI.view = null; render(); }); await page.waitForTimeout(600);
    need('Friends this week: History lists friends\' ratings from the last seven days, newest first, with scores', fw.card && fw.rows.join('|') === 'Blue Album 8.5|Red 7' && /2 friends/.test(fw.sub), fw); }
  // History relisten change (11.30-s): a relistened album's row shows "7 → 8.5"
  { const hr = await page.evaluate(async () => { const g = S.music[0].groups[5]; window.__hrm = S.marks[g.id] ? JSON.parse(JSON.stringify(S.marks[g.id])) : null; const t = todayISO();
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8.5, rd: t, ls: [{ d: '2026-02-02', r: 7, s: {} }, { d: t, r: 8.5, s: {} }] }; touch(); UI.view = 'history'; UI.hp = 'log'; UI.hk = 'all'; render(); await new Promise(r => setTimeout(r, 900));
      const rows = [...document.querySelectorAll('.hth')].map(x => x.textContent.replace(/\s+/g, ' ').trim()); return { gid: g.id, rows, up: !!document.querySelector('.hth.up') }; });
    need('History: a relistened album shows how its score moved ("7 → 8.5")', hr.rows.some(t => /7 ?→ ?(8\.5)?/.test(t)) && hr.up, hr);
    await page.evaluate(id => { if (__hrm) S.marks[id] = __hrm; else delete S.marks[id]; touch(); UI.view = null; render(); }, hr.gid); await page.waitForTimeout(500); }
  // Compare two albums (-m): from History, two rated albums side by side with their groove maps and the songs head to head; either side can be changed; a record opens its album
  { await page.evaluate(() => { UI.view = 'history'; UI.hp = 'log'; render(); }); await page.waitForTimeout(700); const there = await click('[data-act="view"][data-v="compare"]', false); await page.waitForTimeout(1400);
    const c = await page.evaluate(() => { const s = document.querySelector('.pvcmp'); if (!s) return { view: false };
      return { view: true, sides: s.querySelectorAll('.cm-s').length, grooves: [...s.querySelectorAll('.cm-rec')].map(r => r.querySelectorAll('.cm-g').length), rows: s.querySelectorAll('.cm-list li').length,
        a: (s.querySelector('#cmpa') || {}).value, b: (s.querySelector('#cmpb') || {}).value, sideScroll: document.scrollingElement.scrollWidth - innerWidth }; });
    if (process.env.SHOTS && c.view) await page.screenshot({ path: path.join(OUT, 'compare-phone.png'), fullPage: true });
    need('Compare: two albums side by side, groove maps and songs head to head', there && c.view && c.sides === 2 && c.grooves.every(n => n > 0) && c.rows > 0 && c.a && c.b && c.a !== c.b && c.sideScroll <= 1, c);
    if (c.view) { const ch = await page.evaluate(async b0 => { const sel = document.getElementById('cmpb'), o = [...sel.options].find(x => x.value !== b0 && x.value !== document.getElementById('cmpa').value); sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
          await new Promise(r => setTimeout(r, 900)); return { want: o.value, now: (document.getElementById('cmpb') || {}).value }; }, c.b);
      need('Compare: picking another album swaps that side', ch.want === ch.now, ch);
      const g = await page.evaluate(() => document.querySelector('.cm-s.a .cm-o').dataset.g); await click('.cm-s.a .cm-o'); await page.waitForTimeout(1500);
      need('Compare: tapping a record opens its album', await page.evaluate(g => !UI.view && !!(UI.alb && String(UI.alb.g) === g), g)); await close(); } }
  // On this day: an album rated on today's date last year shows on History, and opens from there
  { const r = await page.evaluate(async () => { const g = S.music[0].groups[3], d = new Date(); d.setFullYear(d.getFullYear() - 1);
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      S.marks[g.id] = Object.assign({}, S.marks[g.id], { r: 9, rd: k }); UI.view = 'history'; UI.hp = 'log'; render(); await new Promise(r => setTimeout(r, 900));
      const b = document.querySelector('.otd-i[data-g="' + g.id + '"]'); return { shown: !!b, gid: String(g.id) }; });
    need('On this day shows last year\'s rating on History', r.shown, r);
    if (r.shown) { await click(`.otd-i[data-g="${r.gid}"]`); await page.waitForTimeout(1500);
      need('On this day opens the album', await page.evaluate(g => !UI.view && !!(UI.alb && String(UI.alb.g) === g), r.gid)); await close(); } }
  // Ready for a flight: Settings saves every cover for offline and remembers when
  { await page.evaluate(() => { UI.view = 'settings'; UI.setSec = 'data'; render(); }); await page.waitForTimeout(700);
    const there = await click('[data-act="offgo"]', false); let rec = null;
    for (let i = 0; i < 40 && !rec; i++) { await page.waitForTimeout(250); rec = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('pb_offart') || 'null'); } catch (e) { return null; } }); }
    need('Save art for offline saves every cover', there && rec && rec.n > 0 && !rec.bad, { there, rec });
    await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(600); }
  // SCROLL=1: scroll the artist page down and back (wheel, like a trackpad flick) and an era row sideways; frames over 50 ms and the worst, with the long tasks
  // Suggest a change: a text selection that ends outside the box doesn't close it, and the text is gone once a suggestion is saved
  { const r = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), sent = window.bugSend; window.bugSend = async () => {};
      bugOpen('idea'); await w(400); const el = BUG.el, t = document.getElementById('pbbug-t'); t.value = 'a bench idea';
      t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.dispatchEvent(new MouseEvent('click', { bubbles: true })); await w(400);
      const stays = el.isConnected && el.classList.contains('in');
      el.querySelector('[data-bg="send"]').click(); await w(1700); const shut = !el.isConnected;
      bugOpen('idea'); await w(300); const left = (document.getElementById('pbbug-t') || {}).value; bugClose(); await w(400); window.bugSend = sent; return { stays, shut, left }; });
    need('Suggest a change: selecting text past the box keeps it open; saving clears the text', r.stays && r.shut && r.left === '', r); }
  // Spotify set-up: once a Client ID is saved but not connected, it says plainly that Connect is the last step
  { const r = await page.evaluate(() => { const was = S.cfg; S.cfg = { ...(S.cfg || {}), spotify: '0123456789abcdef0123456789abcdef' }; let h = ''; try { h = spSide(); } catch (e) { h = 'ERR ' + e; } S.cfg = was; return { next: /class="sp-next"/.test(h), go: /data-act="spgo"/.test(h) }; });
    need('Spotify: a saved Client ID says Connect is the last step', r.next && r.go, r); }
  await svCheck();
  // profile photo crop: a picked photo opens the crop sheet; zoom and drag set the square that's saved
  { if (process.env.SHOTS) await page.exposeFunction('__pcShot', () => page.screenshot({ path: path.join(OUT, 'photo-crop.png') })).catch(() => {});
    const r = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d');
      x.fillStyle = '#c33'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#33c'; x.fillRect(300, 0, 100, 100);
      const f = new File([await new Promise(r => c.toBlob(r, 'image/png'))], 'me.png', { type: 'image/png' });
      pcOpen(f); await w(700); const el = PC.el; if (!el) return { open: false }; if (window.__pcShot) await window.__pcShot();
      const z = el.querySelector('#pcrop-z'); z.value = 2; z.dispatchEvent(new Event('input')); PC.ox = -9999; PC.oy = 9999; pcDraw();   // pushed past the top-right corner: held at the edge
      const cr = pcCrop(), d = await accPicMake(f, cr); const im = document.createElement('img'); im.src = d; await im.decode();
      const k = document.createElement('canvas'); k.width = k.height = 4; const kx = k.getContext('2d'); kx.drawImage(im, 0, 0, 4, 4); const px = kx.getImageData(3, 0, 1, 1).data;
      pcClose(true); return { open: true, ready: el.classList.contains('ready'), cr: { x: Math.round(cr.x), y: Math.round(cr.y), s: Math.round(cr.s) }, blue: px[2] > 150 && px[0] < 120, gone: !el.isConnected }; });
    need('profile photo: crop sheet zooms and holds the edge, and the saved square is that crop', r.open && r.ready && r.cr.s === 150 && r.cr.x === 250 && r.cr.y === 0 && r.blue && r.gone, r); }
  // dates go through kept formatters (2026.12.03-g): the same words as the browser's own, and a bad date still says Invalid Date
  { const r = await page.evaluate(() => { const d = new Date(2026, 10, 9), O = [{ month: 'short', day: 'numeric', year: 'numeric' }, { weekday: 'long', month: 'long', day: 'numeric' }, { month: 'short' }, { month: 'long', year: 'numeric' }];
      const own = O.map(o => new Intl.DateTimeFormat([], o).format(d)), got = O.map(o => d.toLocaleDateString([], o)); return { own, got, bad: new Date('x').toLocaleDateString([], O[0]), plain: d.toLocaleDateString() }; });
    need('dates read the same through the kept formatters', JSON.stringify(r.own) === JSON.stringify(r.got) && r.bad === 'Invalid Date' && !!r.plain, r); }
  // Your rankings (History › Shelves): score order first; ▼ moves a record and saves the order, a drag by the handle moves one too,
  // only the card is redrawn, and Back to score order clears it
  { const r = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), a = S.music[0], keep = a.groups.map(g => [g.id, S.marks[g.id] ? { ...S.marks[g.id] } : null]), rk0 = S.rank;
      a.groups.slice(0, 4).forEach((g, i) => { S.marks[g.id] = { ...(S.marks[g.id] || {}), r: [9, 7, 8, 6][i], rd: '2026-02-0' + (i + 1) }; }); delete S.rank; touch();
      UI.view = 'history'; UI.hp = 'shelves'; UI.rkK = 'a:' + a.id; render(); await w(900);
      const ids = () => [...document.querySelectorAll('.rk-l .rk-i')].map(x => x.dataset.id), rf = window.renderFull; let full = 0; window.renderFull = function () { full++; return rf.apply(this, arguments); };
      const o0 = ids(), sc = [a.groups[0].id, a.groups[2].id, a.groups[1].id, a.groups[3].id].every((id, i) => o0[i] === id);
      document.querySelector('.rk-l .rk-i [data-act="rkmv"][data-d="1"]').click(); await w(300); const o1 = ids(), saved = (S.rank || {})['a:' + a.id] || [];
      const h = document.querySelectorAll('.rk-l .rk-i .rk-h')[3], R = h.getBoundingClientRect(), x = R.left + R.width / 2, y = R.top + R.height / 2, row = h.closest('.rk-i').getBoundingClientRect().height + 6;
      const pe = (t, el, yy) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, clientX: x, clientY: yy, isPrimary: true }));
      pe('pointerdown', h, y); for (let k = 1; k <= 6; k++) { pe('pointermove', h, y - row * 3.4 * k / 6); await w(16); } pe('pointerup', h, y - row * 3.4); await w(300); const o2 = ids();
      const delta = !!document.querySelector('.rk-l .rk-d'); document.querySelector('[data-act="rkreset"]').click(); await w(300); const o3 = ids();
      window.renderFull = rf; keep.forEach(([id, m]) => { if (m) S.marks[id] = m; else delete S.marks[id]; }); S.rank = rk0; touch(); UI.view = null; render();
      return { sc, moved: o1[1] === o0[0] && o1[0] === o0[1], saved: saved[1] === o0[0], dragged: o2[0] === o1[3], delta, reset: JSON.stringify(o3) === JSON.stringify(o0), full }; });
    need('Your rankings: score order, ▼ and drag reorder and save, only the card redraws, reset', r.sc && r.moved && r.saved && r.dragged && r.delta && r.reset && r.full === 0, r); }
  // Songs of the year (2026.12.03-l): History › Year shows the year's best song as a 7-inch and the next ones listed, best first
  { const r = await page.evaluate(async () => { const g = S.music[0].groups[1], keep = [g.id, ...g.items.map(i => i.id)].map(id => [id, S.marks[id] ? { ...S.marks[id] } : null]), y = new Date().getFullYear();
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8, rd: y + '-01-15' }; g.items.slice(0, 5).forEach((i, k) => { S.marks[i.id] = { ...(S.marks[i.id] || {}), r: [7, 9.5, 6, 8, 5][k], done: true }; }); touch();
      UI.view = 'history'; UI.hp = 'year'; UI.hYr = y; render(); await new Promise(r => setTimeout(r, 900)); const c = document.querySelector('.soty');
      const out = c ? { card: true, top: (c.querySelector('.soty-1t b') || {}).textContent, n: c.querySelectorAll('.soty-l li').length, sc: [...c.querySelectorAll('.soty-l .soty-r>.pvmono:not(.soty-n)')].map(x => parseFloat(x.textContent)) } : { card: false };
      keep.forEach(([id, m]) => { if (m) S.marks[id] = m; else delete S.marks[id]; }); touch(); UI.view = null; render(); return { ...out, want: songShow(g.items[1]).t || g.items[1].title, want2: songShow(g.items[3]).t || g.items[3].title }; });
    need('Songs of the year: the best song on the 7-inch, the rest listed best first', r.card && r.top === r.want && r.n >= 4 && r.sc.every((v, i) => !i || v <= r.sc[i - 1]) && r.sc[0] <= 9.5, r); }
  // a brand-new log (no artists yet, as a friend's first visit): painting the library records has nothing to do and throws nothing
  { const r = await page.evaluate(() => { try { const j = { L: [], i: 0 }; const was = TD.job; TD.job = j; tdStep(j); TD.job = was; return { ok: true }; } catch (e) { return { ok: false, e: String(e) }; } });
    need('an empty library paints no records and throws nothing', r.ok, r); }
  if (process.env.SCROLL) { await page.evaluate(() => { UI.view = null; UI.tab = 'music'; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(1500);
    const rec = async (label, fn) => { await page.evaluate(() => { window.__fr = []; window.__lt = []; let l = performance.now(); const t = n => { window.__fr.push(n - l); l = n; if (window.__frOn) requestAnimationFrame(t); }; window.__frOn = 1; requestAnimationFrame(t);
        try { window.__po = new PerformanceObserver(L => { for (const e of L.getEntries()) window.__lt.push(Math.round(e.duration)); }); window.__po.observe({ type: 'longtask' }); } catch (e) {} });
      await fn(); await page.waitForTimeout(400);
      const r = await page.evaluate(() => { window.__frOn = 0; try { window.__po.disconnect(); } catch (e) {} const f = window.__fr.slice(1); return { frames: f.length, over50: f.filter(x => x > 50).length, worst: Math.round(Math.max(0, ...f)), p95: Math.round(f.slice().sort((a, b) => a - b)[Math.floor(f.length * .95)] || 0), longTasks: window.__lt.join('+') }; });
      console.log('  SCROLL ' + label + ' ' + JSON.stringify(r)); };
    await rec('page down', async () => { for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); } });
    await rec('page up', async () => { for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(16); } });
    await page.evaluate(() => { const e = document.querySelector('.hx .hxer.ovr'); if (e) e.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(500);
    await rec('era row', async () => { await page.evaluate(async () => { const e = document.querySelector('.hx .hxer.ovr'); if (!e) return; for (let i = 0; i < 30; i++) { e.scrollLeft += 40; await new Promise(r => requestAnimationFrame(r)); } }); });
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500); }
  // Backup round trip (item 59): Settings' backup file holds everything; wipe this device, restore that file, reload: every rating, listen, list entry, film watch and copy comes back the same
  { const fp = () => page.evaluate(() => { const m = Object.keys(S.marks).sort().map(k => k + ':' + JSON.stringify(S.marks[k])).join('|');
      return { marks: Object.keys(S.marks).length, h: [...(m + JSON.stringify(S.listen || []) + JSON.stringify((S.screen || []).map(x => [x.id, x.w || null, x.card || null])) + JSON.stringify(S.collection || []) + S.music.map(a => a.id + ':' + a.groups.map(g => g.id).join(',')).join(';'))].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) }; });
    await page.evaluate(() => { S.listen = (S.listen || []).concat([{ id: 'bk1', artist: S.music[0].name, title: 'Backup Test', added: 1 }]); S.collection = (S.collection || []).concat([{ id: 'bkc', artist: 'X', title: 'Y', fmt: 'LP' }]); touch(); });
    const before = await fp();
    const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null); await page.evaluate(() => bkDownload()); const d = await dl;
    let txt = ''; if (d) { const p = await d.path(); txt = p ? fs.readFileSync(p, 'utf8') : ''; }
    const wiped = await page.evaluate(() => { S.music = []; S.marks = {}; S.listen = []; S.screen = []; S.collection = []; touch(); return S.music.length === 0; });
    const back = await page.evaluate(t => { bkPick(t); const ok = !!BKX.pending; bkApply(); UI.bkOpen = false; return ok; }, txt);
    await page.waitForTimeout(1500); await load(); const after = await fp();
    need('Backup round trip: the file restores every rating, listen, list entry, film watch and copy, and it survives a reload', !!txt && wiped && back && after.marks === before.marks && after.h === before.h, { file: txt.length, back, before, after });
    await page.evaluate(() => { S.listen = (S.listen || []).filter(x => x.id !== 'bk1'); S.collection = (S.collection || []).filter(x => x.id !== 'bkc'); UI.view = null; touch(); render(); }); await page.waitForTimeout(600); }
  // The loader (item 30): on a real start it always lifts (gone within a few seconds, even when the artist photo never arrives: the network is blocked here), stops catching taps as soon as it starts fading, and leaves nothing over the page
  { await page.goto(base + '/index.html', { waitUntil: 'commit' }); const t0 = Date.now(); let fadeTaps = null, gone = 0;
    for (let i = 0; i < 120 && !gone; i++) { const st = await page.evaluate(() => { const b = document.getElementById('pbboot'); if (!b) return { b: false }; return { b: true, fading: b.style.opacity === '0', pe: b.style.pointerEvents }; }).catch(() => ({ b: true }));
      if (st.b && st.fading && fadeTaps == null) fadeTaps = st.pe === 'none'; if (!st.b && Date.now() - t0 > 100) gone = Date.now() - t0; else await page.waitForTimeout(50); }
    await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 }); await page.waitForTimeout(600);
    const top = await page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return { cls: document.documentElement.classList.contains('pbboot'), over: !!(e && e.closest('#pbboot')) }; });
    need('The loader lifts on a real start (photo or not), lets taps through as it fades, and leaves nothing over the page', gone > 0 && gone < 6000 && fadeTaps !== false && !top.cls && !top.over, { gone, fadeTaps, ...top }); }
  // Start (11.30-k): the era rows' edge fades are measured just after the first frame, not inside the first draw; every row that scrolls has its fade
  { const ed = await page.evaluate(() => { const es = [...document.querySelectorAll('.hx .hxer')]; return { n: es.length, wide: es.filter(e => e.scrollWidth - e.clientWidth > 4).length, faded: es.filter(e => e.scrollWidth - e.clientWidth > 4 && e.classList.contains('ovr')).length, on: !!hxerEdges.on }; });
    need('Start: every era row that scrolls has its edge fade (measured after the first frame)', ed.on && ed.wide === ed.faded, ed); }
  // the loader is for a real start only: gone after the load, and never back (nor a reload) on in-app moves or the app bar's own Playback link
  const boot0 = await page.evaluate(() => { window.__pbNav = 1; return !!document.getElementById('pbboot'); });
  // library search: type a name, Enter opens that artist
  if (await click('[data-act="lib"]')) {
    // the library's records: every sleeve on screen has its record picture (one shared sheet since -h, not a <style> per artist)
    await page.waitForTimeout(2500);
    const td = await page.evaluate(() => { const H = innerHeight, ds = [...document.querySelectorAll('#lx .tdisc')].filter(d => { const r = d.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < H; });
      return { n: ds.length, bare: ds.filter(d => getComputedStyle(d).backgroundImage === 'none').length, tags: document.querySelectorAll('head style[data-td]').length }; });
    need('library records are drawn on every sleeve on screen', td.n > 0 && !td.bare && !td.tags, td);
    // 12.10-x: the phone library covers the top bar, so Listen list and Search (and Account/Friends when signed in) sit at its top, on screen and tappable, above Back to (artist)
    const ic = await page.evaluate(() => { const H = innerHeight, vis = sel => { const b = document.querySelector('#lx .lxic ' + sel); if (!b) return false; const r = b.getBoundingClientRect(); if (!r.width || r.top < 0 || r.bottom > H) return false; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && b.contains(e)); };
      const bk = document.querySelector('#lx .lxback'), sq = document.querySelector('#lx .lxic [data-act="sqopen"]'); return { ll: vis('[data-act="llopen"]'), sq: vis('[data-act="sqopen"]'), below: !bk || !sq || bk.getBoundingClientRect().top > sq.getBoundingClientRect().bottom }; });
    need('Phone library shows Listen list and Search at the top, above the Back pill', ic.ll && ic.sq && ic.below, ic);
    const typed = await page.evaluate(() => { const q = document.getElementById('lq'); if (!q) return false; q.focus(); q.value = 'Artist 3'; q.dispatchEvent(new Event('input', { bubbles: true })); return true; });
    await page.waitForTimeout(500);
    if (typed) { await page.evaluate(() => document.getElementById('lq').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); await page.waitForTimeout(1800); await settle(page); }
    const sel = await page.evaluate(() => { const a = S.music.find(x => x.id === UI.sel.music); return a ? a.name : ''; });
    need('library search opens the artist', typed && sel === 'Bench Artist 3', { typed, sel });
    // one song, two artists: an album song "feat." another artist you have links to that artist's single of it (and nothing else links)
    const tw = await page.evaluate(() => { const [A, B] = S.music, n0 = TWIN.size;
      const ga = { id: 'twA', title: 'Twin Test LP', kind: 'Studio album', items: [{ id: 'twA1', title: 'Shared Song', f: [B.name] }, { id: 'twA2', title: 'Only Mine' }] },
        gb = { id: 'twB', title: 'Shared Song', kind: 'Single', items: [{ id: 'twB1', title: 'Shared Song' }] }, gc = { id: 'twC', title: 'Only Mine', kind: 'Single', items: [{ id: 'twC1', title: 'Only Mine' }] };
      A.groups.push(ga); B.groups.push(gb, gc); linkTwins(); const r = { b1: TWIN.get('twB1') || null, c1: TWIN.get('twC1') || null, a1: TWIN.get('twA1') || null };
      A.groups = A.groups.filter(g => g !== ga); B.groups = B.groups.filter(g => g !== gb && g !== gc); linkTwins(); r.back = TWIN.size === n0; return r; });
    need('a song shared by two artists links once, and only that song', tw.b1 === 'twA1' && !tw.c1 && !tw.a1 && tw.back, tw);
    await page.evaluate(id => { UI.sel.music = id; UI.libOpen = false; render(); }, lib.music[0].id); await page.waitForTimeout(800);
  } else need('library opens', false);
  { await page.evaluate(() => { for (const a of document.querySelectorAll('.sx-bar a[aria-current="page"], #sx-menu a[aria-current="page"]')) a.click(); }); await page.waitForTimeout(900);
    const r = await page.evaluate(() => ({ same: window.__pbNav === 1, boot: !!document.getElementById('pbboot'), cls: document.documentElement.classList.contains('pbboot') }));
    need('the loader shows only on a real start (not after in-app moves or the app bar\'s Playback link)', !boot0 && r.same && !r.boot && !r.cls, { boot0, ...r }); }
  const SG =process.env.SG || 'a0s0';
  need('7-inch opens', await open(SG));
  await rate(SG + 't0', 6.5); await page.waitForTimeout(1600);
  const lab = () => page.evaluate(() => { const b = document.querySelector('.gf.s7 .s7-lab b:not(.s7-gh)'); return b ? b.textContent.trim() : ''; });
  need('7-inch label shows the score', (await lab()) === '6.5', await lab());
  await close(); need('7-inch reopens with its score', (await open(SG)) && (await lab()) === '6.5', await lab()); await close();
  // One search box (11.30-b): the magnifier opens one field; results grouped; Enter opens the top artist; an album result opens that album; a film opens on Screen; typing never redraws the page
  { const typeQ = async q => { await page.evaluate(q => { const i = document.getElementById('sqq'); i.value = q; i.dispatchEvent(new Event('input', { bubbles: true })); }, q); await page.waitForTimeout(250); };
    await page.evaluate(() => { UI.view = null; UI.tab = 'music'; render(); }); await page.waitForTimeout(600);
    const op = await click('[data-act="sqopen"]', false); await page.waitForTimeout(400);
    const r0 = await page.evaluate(() => { window.__rf = 0; const o = window.renderFull; return { open: !!document.querySelector('.sq #sqq'), focus: document.activeElement && document.activeElement.id === 'sqq' }; });
    const rc = await page.evaluate(() => typeof __renders === 'undefined' ? null : __renders);
    await typeQ('Bench Artist 3');
    const r1 = await page.evaluate(() => ({ groups: [...document.querySelectorAll('.sq .sqg h4')].map(h => h.textContent), first: (document.querySelector('.sq .sqr b') || {}).textContent }));
    if (process.env.SHOTS) { await typeQ('bench'); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, 'search.png') }); await typeQ('Bench Artist 3'); }
    await page.evaluate(() => document.getElementById('sqq').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); await page.waitForTimeout(1500);
    const r2 = await page.evaluate(() => ({ gone: !document.querySelector('.sq'), sel: (S.music.find(x => x.id === UI.sel.music) || {}).name }));
    need('Search: the magnifier opens one field, focused', op && r0.open && r0.focus, r0);
    need('Search: artists found and Enter opens the top one', r1.groups.includes('Artists') && r1.first === 'Bench Artist 3' && r2.gone && r2.sel === 'Bench Artist 3', { r1, r2 });
    const tg = await page.evaluate(() => { const a = S.music[1], g = a.groups.find(x => x.title && x.title.length > 3); return { a: a.id, g: g.id, t: g.title }; });
    await click('[data-act="sqopen"]', false); await page.waitForTimeout(400); await typeQ(tg.t);
    const hit = await page.evaluate(g => { const b = document.querySelector(`.sq .sqr[data-g="${g}"]`); if (!b) return false; b.click(); return true; }, tg.g); await page.waitForTimeout(1800);
    const r3 = await page.evaluate(g => ({ alb: !!(UI.alb && String(UI.alb.g) === g), sheet: !!document.querySelector('.group.sleeve.gf'), gone: !document.querySelector('.sq') }), tg.g);
    need('Search: an album result opens that album', hit && r3.alb && r3.gone, { hit, ...r3, t: tg.t });
    // recent searches (11.30-l): opening a result remembers what was typed; the empty box shows it as a chip that searches again; Clear forgets
    await click('[data-act="sqopen"]', false); await page.waitForTimeout(400);
    const rc1 = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.sq .sqchip')].map(c => c.textContent) }));
    await page.evaluate(() => { const c = document.querySelector('.sq .sqchip'); if (c) c.click(); }); await page.waitForTimeout(200);
    const rc2 = await page.evaluate(() => ({ q: document.getElementById('sqq').value, rows: document.querySelectorAll('.sq .sqr').length }));
    await page.evaluate(() => { const i = document.getElementById('sqq'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(200);
    await page.evaluate(() => { const c = document.querySelector('.sq .sqrecx'); if (c) c.click(); }); await page.waitForTimeout(200);
    const rc3 = await page.evaluate(() => document.querySelectorAll('.sq .sqchip').length);
    await page.evaluate(() => sqClose(true));
    need('Search: recent searches show as chips when empty, a chip searches again, Clear forgets them', rc1.chips[0] === tg.t && rc1.chips.includes('Bench Artist 3') && rc2.q === tg.t && rc2.rows > 0 && rc3 === 0, { rc1, rc2, rc3 });
    if (r3.sheet) await close();
    await page.evaluate(() => { window.__own2 = window.PB_OWNER; window.PB_OWNER = 1; render(); }); await page.waitForTimeout(400);
    await click('[data-act="sqopen"]', false); await page.waitForTimeout(400); await typeQ('bench film 3');
    const fr = await page.evaluate(() => { const b = document.querySelector('.sq .sqr[data-act="sqfilm"]'); if (!b) return { btn: false }; const id = b.dataset.id; b.click(); return { btn: true, id, label: b.querySelector('b').textContent }; }); await page.waitForTimeout(2000);
    const r4 = await page.evaluate(() => ({ tab: UI.tab, open: window.SC && SC.U && SC.U.open }));
    need('Search: a film result opens it on Screen', fr.btn && fr.label === 'Bench Film 3' && r4.tab === 'screen' && r4.open === fr.id, { fr, r4 });
    await page.evaluate(() => { const c = document.querySelector('[data-sc="close"]'); if (c) c.click(); }); await page.waitForTimeout(700);
    await click('[data-act="tab"][data-v="music"]'); await page.evaluate(() => { window.PB_OWNER = window.__own2; UI.sel.music = S.music[0].id; UI.libOpen = false; render(); }); await page.waitForTimeout(900); }
  // Still to hear crate (11.30-c): the Listen list's next records stand in a flip-through stack; › / swipe / a tap on a sleeve behind flips; the front one opens its album
  { const seed = await page.evaluate(() => { window.__ll = S.listen; const L = []; let t = Date.now();
      for (const a of S.music) for (const g of a.groups) { if (L.length >= 5) break; const its = stdItems(g); if (!its.length || rating(g.id) || its.every(i => isDone(i.id))) continue; L.push({ id: 'crx' + L.length, artist: a.name, title: g.title, added: t-- }); }
      S.listen = L; UI.crI = 0; UI.view = null; UI.tab = 'music'; UI.llOpen = true; render(); return L.length; });
    await page.waitForTimeout(1200);
    const c0 = await page.evaluate(() => { const x = document.querySelector('.crx'); if (!x) return { crate: false }; const C = [...x.querySelectorAll('.crx-c')];
      const tops = C.slice(0, 3).map(c => Math.round(c.getBoundingClientRect().top)); return { crate: true, n: C.length, front: C.findIndex(c => c.classList.contains('front')), t: x.querySelector('.crx-t b').textContent, peek: tops[0] > tops[1] && tops[1] > tops[2] }; });
    if (process.env.SHOTS && c0.crate) { await page.evaluate(() => document.querySelector('.crx').scrollIntoView({ block: 'center' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'crate.png') }); }
    // Shrink-wrap (12.01-o): every record in the crate and the one at the front are still sealed
    const swr = await page.evaluate(() => ({ crate: document.querySelectorAll('#listenpanel .crx-c').length, wrapped: document.querySelectorAll('#listenpanel .crx-c .pvslv.swr').length, front: !!document.querySelector('#listenpanel .crf .pvslv.swr'),
      film: (() => { const e = document.querySelector('#listenpanel .crx-c .pvslv.swr'); return e ? getComputedStyle(e, '::before').backgroundImage.includes('gradient') : false; })() }));
    need('Listen list: records not heard yet are in shrink-wrap (crate and front)', swr.crate > 0 && swr.wrapped === swr.crate && swr.front && swr.film, swr);
    await click('.crx [data-act="crxs"][data-d="1"]', false); await page.waitForTimeout(600);
    const c1 = await page.evaluate(() => { const x = document.querySelector('.crx'); return { i: +x.dataset.i, t: x.querySelector('.crx-t b').textContent, gone: x.querySelectorAll('.crx-c.gone').length, still: !!document.querySelector('#listenpanel') }; });
    const sw = await page.evaluate(async () => { const st = document.querySelector('.crx-st'), r = st.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      st.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true })); document.dispatchEvent(new PointerEvent('pointerup', { clientX: x - 90, clientY: y, bubbles: true })); await new Promise(r => setTimeout(r, 500)); return +document.querySelector('.crx').dataset.i; });
    const back = await page.evaluate(async () => { const c = document.querySelector('.crx-c[style*="--o: 1"] .crx-b, .crx-c[style*="--o:1"] .crx-b'); if (!c) return -1; c.click(); await new Promise(r => setTimeout(r, 500)); return { i: +document.querySelector('.crx').dataset.i, panel: !!document.querySelector('#listenpanel') }; });
    // Shuffle (11.30-m): riffles to a different record, which ends up in front with its title shown
    const sh = await page.evaluate(async () => { const x = document.querySelector('.crx'), i0 = +x.dataset.i, b = document.querySelector('[data-act="crxshuf"]'); if (!b) return { btn: false }; b.click(); await new Promise(r => setTimeout(r, 1200));
      const f = x.querySelector('.crx-c.front'); return { btn: true, i0, i1: +x.dataset.i, front: f && +f.dataset.k, t: x.querySelector('.crx-t b').textContent === (f && f.dataset.t), riffle: x.classList.contains('riffle') }; });
    need('Still to hear crate: Shuffle riffles to another record and puts it in front', sh.btn && sh.i1 !== sh.i0 && sh.front === sh.i1 && sh.t && !sh.riffle, sh);
    const g = await page.evaluate(() => { const b = document.querySelector('.crx-c.front .crx-b'); const g = b && b.dataset.g; if (b) b.click(); return g; }); await page.waitForTimeout(1800);
    const op = await page.evaluate(g => ({ panel: !!document.querySelector('#listenpanel'), alb: !!(UI.alb && String(UI.alb.g) === g) || UI.toAlb === g }), g);
    need('Still to hear crate: the rest of the list stands in a stack, the next up front and the others peeking over it', seed >= 4 && c0.crate && c0.n === seed - 1 && c0.front === 0 && c0.peek, { seed, c0 });
    need('Still to hear crate: › flips to the next record (no redraw), a swipe flips, a tap on one behind flips to it', c1.i === 1 && c1.gone === 1 && c1.t !== c0.t && c1.still && sw === 2 && back.i === 3 && back.panel, { c1, sw, back });
    need('Still to hear crate: tapping the front sleeve opens that album', !!g && !op.panel && op.alb, { g, op });
    if (await page.$('.group.sleeve.gf')) await close();
    await page.evaluate(() => { S.listen = __ll; UI.llOpen = false; UI.sel.music = S.music[0].id; render(); }); await page.waitForTimeout(800); }
  // This week (11.30-d): #week opens a page of its own (Mon–Sun, a record per thing logged, best of the week, up next); a day lists what was logged; the head offers the This week manifest; Open Playback leaves it and drops the hash
  { const seeded = await page.evaluate(() => { const ks = wkRange(), t = todayISO(), a = S.music[0], gs = a.groups.filter(g => stdItems(g).length).slice(5, 7); window.__wk = gs.map(g => ({ id: g.id, m: { ...(S.marks[g.id] || {}) } }));
      gs.forEach((g, i) => { S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8 + i, rd: ks.filter(k => k <= t)[0] }; }); touch(); location.hash = '#week'; return gs.length; });
    await page.waitForTimeout(1500);
    const w = await page.evaluate(() => { const v = document.querySelector('.pvweek'); if (!v) return { page: false, view: UI.view };
      return { page: true, days: v.querySelectorAll('.wk-d').length, on: v.querySelectorAll('.wk-d.on').length, recs: v.querySelectorAll('.wk-r').length, best: !!v.querySelector('.wk-c .wk-b'), h: v.querySelector('#wk-h').textContent, sideScroll: document.scrollingElement.scrollWidth - innerWidth }; });
    if (process.env.SHOTS && w.page) { await page.waitForTimeout(600); await page.screenshot({ path: path.join(OUT, 'week.png'), fullPage: true }); }
    // streak (11.30-r): the seeded ratings are on this week's first day; the card counts the run of days up to today, and shows 14 little records
    const stk = await page.evaluate(() => { const c = document.querySelector('.pvweek .wk-str'); if (!c) return { card: false }; const D = lcDays(rhAll(true)), t = todayISO();
      const dk = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
      let want = 0; for (let n = D[t] ? 0 : 1; D[dk(n)]; n++) want++;
      return { card: true, txt: c.querySelector('.wk-strh b').textContent, want, recs: c.querySelectorAll('.wk-sr').length, lit: c.querySelectorAll('.wk-sr:not(.off)').length }; });
    need('This week: the Streak card counts days in a row and shows the last 14 days', stk.card && stk.recs === 14 && stk.lit >= 1 && (stk.want ? stk.txt.startsWith(stk.want + ' day') : /start one/.test(stk.txt)), stk);
    await click('.wk-d.on', false); await page.waitForTimeout(500);
    const l = await page.evaluate(() => document.querySelectorAll('.pvweek .lc-sel li').length);
    // earlier weeks (11.30-n): ‹ goes to last week (its own dates, nothing logged in the bench), › comes back
    await page.evaluate(() => { const b = document.querySelector('.pvweek [data-act="wkstep"][data-d="1"]'); if (b && !b.disabled) b.click(); else UI.__wkno = 1; }); await page.waitForTimeout(700);
    const wp = await page.evaluate(() => ({ k: (document.querySelector('.pvweek .wk-nav .pvk') || {}).textContent, h: (document.querySelector('#wk-h') || {}).textContent, on: document.querySelectorAll('.pvweek .wk-d.on').length }));
    await page.evaluate(() => { const b = document.querySelector('.pvweek [data-act="wkstep"][data-d="-1"]'); if (b) b.click(); }); await page.waitForTimeout(700);
    const wn = await page.evaluate(() => ({ k: (document.querySelector('.pvweek .wk-nav .pvk') || {}).textContent, h: (document.querySelector('#wk-h') || {}).textContent, fwd: document.querySelector('.pvweek [data-act="wkstep"][data-d="-1"]').disabled }));
    need('This week: ‹ goes back a week (its own dates), › returns to this week', wp.k === 'Last week' && wp.h !== w.h && wn.k === 'This week' && wn.h === w.h && wn.fwd, { wp, wn, h: w.h });
    // Share the week (11.30-u): the share sheet gets a summary with the dates, the counts and the best album
    const shr = await page.evaluate(async () => { let got = null; const o = navigator.share; navigator.share = d => { got = d; return Promise.resolve(); }; const b = document.querySelector('.pvweek [data-act="wkshare"]'); if (b) b.click(); await new Promise(r => setTimeout(r, 200)); navigator.share = o; return got && got.text; });
    need('This week: Share the week hands the share sheet a summary (dates, counts, best album)', !!shr && /My week in Playback/.test(shr) && /albums? rated/.test(shr) && /Best album: /.test(shr), shr);
    // Song of the day (12.01-c): a song rated 8+, the same pick on a redraw, its record sleeved half out, and the tap opens its album
    const so = await page.evaluate(async () => { const c = document.querySelector('.pvweek .wk-so'); if (!c) return { card: false };
      const t1 = c.querySelector('.wk-b b').textContent, b = c.querySelector('.wk-b'), a = b.dataset.a, g = b.dataset.g;
      const pick = sotdPick(todayISO()); render(); await new Promise(r => setTimeout(r, 300)); const c2 = document.querySelector('.pvweek .wk-so');
      const t2 = c2 && c2.querySelector('.wk-b b').textContent, r = c2.querySelector('.wk-7r').getBoundingClientRect(), sl = c2.querySelector('.wk-7s').getBoundingClientRect();
      return { card: true, t1, t2, r: pick && pick.r, sameSong: pick && pick.i.title === t1, a, g, out: r.right > sl.right + 10 && r.left < sl.right }; });
    need('This week: Song of the day shows a song rated 8+, the same on a redraw, its record half out of the sleeve', so.card && so.t1 === so.t2 && so.r >= 8 && so.sameSong && so.out, so);
    // Needle drop (12.04-e): Drop the needle swaps only that card for another 8+ song (not today's), with the tonearm down, no redraw
    const nd = await page.evaluate(async () => { const b = document.querySelector('.pvweek .wk-so [data-act="ndrop"]'); if (!b) return { btn: false, n: sotdList().length };
      let full = 0; const rf = window.renderFull; window.renderFull = (...x) => { full++; return rf(...x); }; const t0 = document.querySelector('.pvweek .wk-so .wk-b b').textContent;
      b.click(); await new Promise(r => setTimeout(r, 400)); const c = document.querySelector('.pvweek .wk-so'); window.renderFull = rf;
      const id = UI.ndLast, it = sotdList().find(x => x.i.id === id);
      return { btn: true, lab: c.querySelector('.pvlab').textContent, t0, t1: c.querySelector('.wk-b b').textContent, r: it && it.r, arm: !!c.querySelector('.wk-7.nd .wk-arm'), full }; });
    need('This week: Drop the needle picks another 8+ song with the tonearm down, swapping only the card', nd.btn && nd.lab === 'Needle drop' && nd.t1 !== nd.t0 && nd.r >= 8 && nd.arm && nd.full === 0, nd);
    await page.evaluate(() => render()); await page.waitForTimeout(300);
    // Anniversaries (12.04-f): a rated album released 20 years ago today turns 20 on This week's anniversary shelf
    const an = await page.evaluate(async () => { const g = S.music[0].groups[2], t = todayISO(); window.__an = [g.dt, S.marks[g.id] ? { ...S.marks[g.id] } : null];
      g.dt = (+t.slice(0, 4) - 20) + t.slice(4); S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 8 }; touch(); render(); await new Promise(r => setTimeout(r, 500));
      const c = document.querySelector('.pvweek .wk-an'), it = c && [...c.querySelectorAll('.otd-i')].find(x => x.dataset.g === g.id);
      const out = { card: !!c, it: it ? it.querySelector('.otd-y').textContent : '' }; g.dt = window.__an[0]; if (window.__an[1]) S.marks[g.id] = window.__an[1]; else delete S.marks[g.id]; touch(); render(); return out; });
    need('This week: an album released 20 years ago this week is on the anniversary shelf, turning 20 today', an.card && /^20today$/.test(an.it), an);
    // Weekly goal (12.01-q): tapping 2 sets the goal; the ring shows albums logged this week out of 2
    await click('.pvweek .gl [data-act="goalset"][data-v="2"]', false); await page.waitForTimeout(700);
    const gl = await page.evaluate(() => { const c = document.querySelector('.pvweek .gl'); return { set: (S.goals || {}).wk, ring: c && (c.querySelector('.gl-ring text') || {}).textContent, pressed: !!(c && c.querySelector('[data-v="2"][aria-pressed="true"]')) }; });
    need('This week: setting a weekly goal of 2 shows a ring of albums this week out of 2', gl.set === 2 && /^\d+\/2$/.test(gl.ring || '') && gl.pressed, gl);
    await page.evaluate(() => { delete S.goals; touch(); render(); }); await page.waitForTimeout(400);
    // Worth another spin? (12.01-r): an album rated 9 over a year ago comes back on This week; Not now hides it
    const rr0 = await page.evaluate(async () => { const g = S.music[0].groups[1]; window.__rrk = S.marks[g.id] ? { ...S.marks[g.id] } : null; localStorage.removeItem('pb_rrno');
      for (const e of rhAll(true)) if (!e.sg && (e.r >= 9 || e.r <= 4) && e.id !== g.id) { window.__rrx = window.__rrx || []; window.__rrx.push([e.id, { ...S.marks[e.id] }]); S.marks[e.id] = { ...S.marks[e.id], r: 7 }; }
      S.marks[g.id] = { ...(S.marks[g.id] || {}), r: 9, rd: '2024-05-01' }; touch(); render(); await new Promise(r => setTimeout(r, 600)); const c = document.querySelector('.pvweek .rr');
      return { card: !!c, g: c && c.querySelector('.wk-b').dataset.g }; });
    if (rr0.card) await click('.pvweek .rr [data-act="rrno"]', false); await page.waitForTimeout(600);
    const rr1 = await page.evaluate(() => { const gone = !document.querySelector('.pvweek .rr'), g = S.music[0].groups[1]; if (window.__rrk) S.marks[g.id] = window.__rrk; else delete S.marks[g.id];
      for (const [id, m] of window.__rrx || []) S.marks[id] = m; window.__rrx = null; localStorage.removeItem('pb_rrno'); touch(); render(); return { gone }; });
    need('This week: Worth another spin? brings back an album rated 9 over six months ago; Not now hides it', rr0.card && rr0.g === 'a0g1' && rr1.gone, { rr0, rr1 });
    // On this day on This week (12.01-j): the bench's album rated on today's date last year shows here too
    const wotd = await page.evaluate(() => { const c = document.querySelector('.pvweek .otd'); return c ? c.querySelectorAll('.otd-i').length : 0; });
    need('This week: On this day shows what you rated on this date in earlier years', wotd >= 1, { wotd });
    const sop = await page.evaluate(() => { const p = sotdPick(todayISO()); return p && { a: p.a.id, g: p.g.id }; });
    need('This week: Song of the day opens its own album (the History rows\' hgo tap)', !!sop && sop.a === so.a && sop.g === so.g, { sop, a: so.a, g: so.g });
    const mf = await page.evaluate(async () => { const r = await fetch('week.webmanifest'); const j = await r.json(); return j.start_url; });
    await click('[data-act="wkout"]', false); await page.waitForTimeout(900);
    const out = await page.evaluate(() => ({ view: UI.view, hash: location.hash, page: !!document.querySelector('.pvweek') }));
    need('This week: #week opens its own page, Monday to Sunday, a record per album logged, the best of the week', seeded === 2 && w.page && w.days === 7 && w.on >= 1 && w.recs >= 2 && w.best && w.sideScroll <= 1, w);
    need('This week: a day lists what was logged; its home-screen manifest opens #week; Open Playback leaves and drops the hash', l >= 2 && /#week$/.test(mf || '') && !out.view && out.hash === '' && !out.page, { l, mf, out });
    await page.evaluate(() => { for (const x of __wk) S.marks[x.id] = x.m; touch(); UI.sel.music = S.music[0].id; render(); }); await page.waitForTimeout(700); }
  // Movies & TV switcher (11.30-e): the selected section pill ends up fully in view at phone width, and a redraw keeps the strip where it was
  { await page.evaluate(() => { window.__own3 = window.PB_OWNER; window.PB_OWNER = 1; UI.view = null; render(); }); await page.waitForTimeout(400); await click('[data-act="tab"][data-v="screen"]'); await page.waitForTimeout(1500);
    const segs = await page.evaluate(() => [...document.querySelectorAll('.sc-top .pvseg [data-sc="seg"]')].map(b => b.dataset.v)); const last = segs[segs.length - 1];
    await page.evaluate(v => { const b = document.querySelector(`.sc-top .pvseg [data-sc="seg"][data-v="${v}"]`); if (b) b.click(); }, last); await page.waitForTimeout(1200);
    const sv = await page.evaluate(() => { const sg = document.querySelector('.sc-top .pvseg'), b = sg && sg.querySelector('[aria-pressed="true"]'); if (!b) return { pill: false }; const R = b.getBoundingClientRect(), G = sg.getBoundingClientRect();
      return { pill: true, v: b.dataset.v, inView: R.left >= G.left - 1 && R.right <= G.right + 1, scrolls: sg.scrollWidth > sg.clientWidth + 1, x: Math.round(sg.scrollLeft) }; });
    await page.evaluate(() => { SC.render && render(); }); await page.waitForTimeout(500);
    const kept = await page.evaluate(() => Math.round(document.querySelector('.sc-top .pvseg').scrollLeft));
    need('Movies & TV switcher: the selected section is fully in view, and stays put through a redraw', sv.pill && sv.v === last && sv.inView && (!sv.scrolls || (sv.x > 0 && Math.abs(kept - sv.x) <= 2)), { segs, sv, kept });
    await click('[data-sc="seg"][data-v="films"]'); await page.waitForTimeout(400); await click('[data-act="tab"][data-v="music"]'); await page.evaluate(() => { window.PB_OWNER = window.__own3; UI.sel.music = S.music[0].id; render(); }); await page.waitForTimeout(800); }
  // <year> in tickets (11.30-i): Screen → Stats shows the year's best films as a roll of stubs (best first, score as the seat) and the rating spread; a stub opens its film
  { await page.evaluate(() => { window.__own4 = window.PB_OWNER; window.PB_OWNER = 1; UI.view = null; render(); }); await page.waitForTimeout(400); await click('[data-act="tab"][data-v="screen"]'); await page.waitForTimeout(1500);
    const sd = await page.evaluate(() => { const F = S.screen.filter(x => x.type === 'film'); window.__tkw = F.map(f => ({ f, w: JSON.parse(JSON.stringify(f.w || [])), m: S.marks[f.id] ? { ...S.marks[f.id] } : null }));
      [[0, 6.5], [1, 9], [2, 8]].forEach(([k, r], j) => { const f = F[k]; f.w = [{ id: 'tk' + k, d: '2025-0' + (j + 3) + '-1' + j, r, at: 'home', svc: '', rv: '', t: 1 }]; S.marks[f.id] = { ...(S.marks[f.id] || {}), r, done: true, rd: f.w[0].d }; }); touch(); SC.U.seg = 'stats'; SC.U.sy = '2025'; return F[1].id; });
    await page.evaluate(() => render()); await page.waitForTimeout(1300);
    const tk = await page.evaluate(() => { const c = document.querySelector('.tk-y'); if (!c) return { card: false }; const S2 = [...c.querySelectorAll('.tk-roll .tk-s')];
      return { card: true, h: c.querySelector('.pvh3').textContent, n: S2.length, seats: S2.map(s => s.querySelector('.tk-b b').textContent), first: S2[0] && S2[0].dataset.id, bars: c.querySelectorAll('.tk-sp i').length }; });
    if (process.env.SHOTS && tk.card) { await page.evaluate(() => document.querySelector('.tk-y').scrollIntoView({ block: 'center' })); await page.waitForTimeout(900); await page.locator('.tk-y').screenshot({ path: path.join(OUT, 'tickets-year.png') }); }
    await click('.tk-y .tk-roll .tk-s', false); await page.waitForTimeout(1500);
    const op = await page.evaluate(() => SC.U.open);
    need('<year> in tickets: the year\'s films as a roll of stubs, best first, score as the seat, with the spread; a stub opens its film', tk.card && tk.h === '2025 in tickets' && tk.n === 3 && tk.seats.join() === '9,8,6.5' && tk.first === sd && tk.bars === 10 && op === sd, { tk, op, sd });
    await page.evaluate(() => { for (const x of __tkw) { x.f.w = x.w; if (x.m) S.marks[x.f.id] = x.m; else delete S.marks[x.f.id]; } touch(); SC.U.sy = ''; SC.U.seg = 'films'; const c = document.querySelector('[data-sc="close"]'); if (c) c.click(); }); await page.waitForTimeout(800);
    await click('[data-act="tab"][data-v="music"]'); await page.evaluate(() => { window.PB_OWNER = window.__own4; UI.sel.music = S.music[0].id; render(); }); await page.waitForTimeout(800); }
  // keyboard (11.30-t): "/" opens search, but not while typing in a field; Ctrl+K too
  { await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(400);
    await page.keyboard.press('/'); await page.waitForTimeout(300); const k1 = await page.evaluate(() => ({ open: !!document.querySelector('.sq'), focus: document.activeElement && document.activeElement.id }));
    await page.keyboard.type('/x'); const typed = await page.evaluate(() => document.getElementById('sqq') && document.getElementById('sqq').value);
    await page.evaluate(() => sqClose(true)); await page.keyboard.press('Control+k'); await page.waitForTimeout(300); const k2 = await page.evaluate(() => !!document.querySelector('.sq')); await page.evaluate(() => sqClose(true));
    need('Search from the keyboard: / and Ctrl+K open it; / typed in the box is just a letter', k1.open && k1.focus === 'sqq' && typed === '/x' && k2, { k1, typed, k2 }); }
  // Search finds saved-but-unlogged records (11.30-p): a Listen list entry with no album in the log, and (owner) a Collection copy; the Listen one opens the Listen list
  { const sv = await page.evaluate(async () => { window.__svl = S.listen; window.__svc = S.collection; window.__own5 = window.PB_OWNER; window.PB_OWNER = 1;
      S.listen = (S.listen || []).concat([{ id: 'sv1', artist: 'Nobody Known', title: 'Ghost Record', added: Date.now() }]); S.collection = (S.collection || []).concat([{ id: 'svc', artist: 'Nobody Known', title: 'Ghost Pressing', fmt: 'LP' }]);
      UI.view = null; UI.tab = 'music'; render(); await new Promise(r => setTimeout(r, 400)); sqOpen(); const i = document.getElementById('sqq'); i.value = 'ghost'; i.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 250));
      const g = [...document.querySelectorAll('.sq .sqg')].find(x => /Saved/.test(x.querySelector('h4').textContent)); const rows = g ? [...g.querySelectorAll('.sqr')].map(b => b.dataset.act + ':' + b.querySelector('b').textContent) : [];
      const b = g && g.querySelector('[data-act="sqll"]'); if (b) b.click(); await new Promise(r => setTimeout(r, 900)); return { rows, ll: !!UI.llOpen, panel: !!document.querySelector('#listenpanel') }; });
    need('Search: saved-but-unlogged records (Listen list, Collection) show and open', sv.rows.includes('sqll:Ghost Record') && sv.rows.includes('sqcol:Ghost Pressing') && sv.ll && sv.panel, sv);
    await page.evaluate(() => { S.listen = __svl; S.collection = __svc; window.PB_OWNER = window.__own5; UI.llOpen = false; render(); }); await page.waitForTimeout(600); }
  // Ticket stub (11.30-a): rating a film's watch prints a stub (title, the score as the seat), its end tears off, then it goes; a show's own score prints one too; the Screen redraw leaves it alone
  { await page.evaluate(() => { window.__own = window.PB_OWNER; window.PB_OWNER = 1; UI.view = null; render(); }); await page.waitForTimeout(500); const tab = await click('[data-act="tab"][data-v="screen"]'); await page.waitForTimeout(1600);
    await click('[data-sc="seg"][data-v="films"]'); await page.waitForTimeout(700);
    const fid = await page.evaluate(() => { const f = S.screen.find(x => x.type === 'film' && Array.isArray(x.w) && x.w.length); return f ? f.id : ''; });
    await page.evaluate(id => { const b = document.querySelector(`[data-sc="open"][data-id="${id}"]`); if (b) b.click(); }, fid); await page.waitForTimeout(1500);
    const st = await page.evaluate(async fid => { { const f = S.screen.find(x => x.id === fid); if (f && f.w && f.w.length) f.w[f.w.length - 1].rv = 'The ending stayed with me for days. Then more words after it.'; } const b = document.querySelector('[data-sc="rate"][data-v="9"]'); if (!b) return { bar: false, fid, tab: UI.tab, open: window.SC && SC.U.open, tiles: document.querySelectorAll('[data-sc="open"]').length, rates: document.querySelectorAll('[data-sc="rate"]').length }; b.click();
      await new Promise(r => setTimeout(r, 650)); const t = document.querySelector('.sc-tix'); if (!t) return { bar: true, stub: false };
      const tk = t.querySelector('.txk').getBoundingClientRect(), o = { bar: true, stub: true, seat: (t.querySelector('.txseat b') || {}).textContent, title: (t.querySelector('.txt') || {}).textContent, inView: tk.top >= 0 && tk.bottom <= innerHeight && tk.left >= 0 && tk.right <= innerWidth, still: t.classList.contains('still'), note: (t.querySelector('.txnote') || {}).textContent || '' };
      await new Promise(r => setTimeout(r, 2300)); const bR = t.querySelector('.txb'); o.torn = o.still || getComputedStyle(bR).opacity < .5; o.kept = document.body.contains(t);
      await new Promise(r => setTimeout(r, 2800)); o.gone = !document.querySelector('.sc-tix'); return o; }, fid);
    if (process.env.SHOTS) { await page.evaluate(() => { const b = document.querySelector('[data-sc="rate"][data-v="8"]'); if (b) b.click(); }); await page.waitForTimeout(600); await page.evaluate(() => document.getAnimations().forEach(a => a.pause())); await page.screenshot({ path: path.join(OUT, 'stub-print.png') }); await page.evaluate(() => document.getAnimations().forEach(a => a.play())); await page.waitForTimeout(800); await page.screenshot({ path: path.join(OUT, 'stub-tear.png') }); await page.waitForTimeout(2200); }
    need('Ticket stub: your note for the watch (its review\'s first line) is written on it', st.note === '“The ending stayed with me for days.”', st.note);
    need('Ticket stub: rating a film prints a stub with the score as the seat, tears its end off, then goes', tab && st.stub && st.seat === '9' && /Bench Film/.test(st.title || '') && st.inView && st.torn && st.kept && st.gone, st);
    // a 10 (11.30-q): the stub prints in gold with a PERFECT stamp
    const pf = await page.evaluate(async () => { const b = document.querySelector('[data-sc="rate"][data-v="10"]'); if (!b) return { bar: false }; b.click(); await new Promise(r => setTimeout(r, 900));
      const t = document.querySelector('.sc-tix'); return { bar: true, perfect: !!(t && t.classList.contains('perfect')), stamp: (t && t.querySelector('.txp') || {}).textContent || '', seat: t && (t.querySelector('.txseat b') || {}).textContent }; });
    if (process.env.SHOTS && pf.perfect) { await page.evaluate(() => document.getAnimations().forEach(a => { if (a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.sc-tix')) a.pause(); })); await page.locator('.sc-tix').screenshot({ path: path.join(OUT, 'stub-perfect.png') }); await page.evaluate(() => document.getAnimations().forEach(a => a.play())); }
    need('Ticket stub: a 10 prints in gold with a PERFECT stamp', pf.perfect && /PERFECT/.test(pf.stamp) && pf.seat === '10', pf);
    await page.evaluate(() => document.querySelectorAll('.sc-tix').forEach(e => e.remove()));
    await page.evaluate(() => { const c = document.querySelector('[data-sc="close"]'); if (c) c.click(); }); await page.waitForTimeout(900);
    await click('[data-sc="seg"][data-v="boxes"]'); await page.waitForTimeout(700); await click('[data-sc="box"]'); await page.waitForTimeout(900);
    const sh = await page.evaluate(async () => { const id = SC.U.box, b = id && document.querySelector(`[data-sc="mr"][data-id="${id}"][data-v="8"]`); if (!b) return { bar: false }; b.click();
      await new Promise(r => setTimeout(r, 650)); const t = document.querySelector('.sc-tix'); return { bar: true, stub: !!t, seat: t && (t.querySelector('.txseat b') || {}).textContent }; });
    need('Ticket stub: a show\'s own score prints a stub too', sh.stub && sh.seat === '8', sh);
    await page.evaluate(() => { document.querySelectorAll('.sc-tix').forEach(e => e.remove()); const c = document.querySelector('[data-sc="closebox"]'); if (c) c.click(); }); await page.waitForTimeout(600);
    await click('[data-act="tab"][data-v="music"]'); await page.evaluate(() => { window.PB_OWNER = window.__own; render(); }); await page.waitForTimeout(900); }
  // desktop gatefold (board 1): first rating a song sends a spark to its groove on the left record, and the groove lights
  // desktop widths (1280 / 1440 / 1920): the open gatefold fits the window (nothing clipped, no sideways scroll), its two halves don't overlap,
  // and the first rating's spark reaches its groove at every width. SHOTS=1 saves each open gatefold.
  for (const [W, H] of [[1280, 800], [1440, 900], [1920, 1080]]) {
  await page.setViewportSize({ width: W, height: H }); await page.evaluate(() => sessionStorage.setItem('__seeded', '1')); await load();
  // the page stays put through a desktop open/close of the shelf's last album (12.01-ze: Skyler's page jumped up on close, so the jacket flew off low)
  await keptAlb(W); await lastAlbClose(W);
  // a single opens on desktop too (12.01-zd: Skyler couldn't open any singles on the desktop)
  { const sg = await page.evaluate(() => { const a = current(), g = a && a.groups.find(g => g.kind === 'Single'); return g ? String(g.id) : ''; });
    if (sg) { const errs = []; const onErr = e => errs.push(String(e.message || e).slice(0, 160)); page.on('pageerror', onErr);
      const ok = await open(sg); await page.waitForTimeout(900); const st = await page.evaluate(g => ({ alb: UI.alb && String(UI.alb.g), gf: !!document.querySelector('.group.sleeve.gf'), s7: !!document.querySelector('.group.sleeve.gf.sg7'), stk: document.querySelectorAll('.hxstk').length, fan: document.querySelectorAll('.hxfan').length }), sg);
      page.off('pageerror', onErr); need(`desktop ${W}: a single opens (7-inch)`, ok && st.gf && st.alb === sg, { sg, ok, ...st, errs }); if (st.gf) await close(); await page.waitForTimeout(400); } }
  if (process.env.DFILM && W === 1440) { // DFILM=1: frames of a desktop album opening and closing (DFILM=10: the close's animations at a tenth of their speed) (out/dfilm-open-<ms>.png, dfilm-close-<ms>.png)
    const D = process.env.DKA || 'a0g3', shot = async (k, t) => page.screenshot({ path: path.join(OUT, `dfilm-${k}-${String(t).padStart(4, '0')}.png`), scale: 'css' });
    await page.evaluate(t => { const e = document.querySelector(t); if (e) e.scrollIntoView({ block: 'center' }); }, tile(D)); await page.waitForTimeout(500);
    const t0 = Date.now(); await page.evaluate(t => document.querySelector(t).click(), tile(D)); for (let i = 0; i < 16; i++) { await shot('open', Date.now() - t0); await page.waitForTimeout(60); }
    await page.waitForTimeout(1500); const slow = Number(process.env.DFILM) > 1 ? Number(process.env.DFILM) : 0, ac = slow ? await page.context().newCDPSession(page) : null; if (ac) { await ac.send('Animation.enable'); await ac.send('Animation.setPlaybackRate', { playbackRate: 1 / slow }); }
    const t1 = Date.now(); await page.evaluate(() => { const b = document.querySelector('.group.sleeve.gf [data-act="gfclose"]'); if (b) b.click(); });
    for (let i = 0; i < 16; i++) { await shot('close', Date.now() - t1); await page.waitForTimeout(60); } if (ac) await ac.send('Animation.setPlaybackRate', { playbackRate: 1 }); await page.waitForTimeout(1500); }
  { const D = process.env.DKA || 'a0g3';
    await page.evaluate(() => { window.__mesh = document.querySelector('.hx .hmesh:not(.hghost)'); });   // 12.06-b: the color field is kept, not rebuilt, when an album opens on a computer (a rebuilt one flashed hard-edged triangles on a MacBook)
    const dOpen = await open(D); if (dOpen) need(`desktop ${W}: opening an album keeps the artist's color field (same layers, not drawn again)`, await page.evaluate(() => !!window.__mesh && window.__mesh.isConnected && window.__mesh === document.querySelector('.hx .hmesh:not(.hghost)')));
    const dInfo = dOpen ? null : await page.evaluate(t => ({ tile: !!document.querySelector(t), tiles: document.querySelectorAll('.hxsl[data-g]').length, any: [...document.querySelectorAll('.hxsl[data-g]')].slice(0, 4).map(e => e.dataset.g), alb: UI.alb, gf: document.querySelectorAll('.gf').length }), tile(D));
    const on0 = await page.evaluate(() => document.querySelectorAll('.group.sleeve.gf .gf-pk.l .sl-disc i.on:not(.fade)').length);
    const n0 = await page.evaluate(() => UI.sparkN || 0);
    const dt = dOpen ? await page.evaluate(() => { const t = document.querySelector('.group.sleeve.gf .track.sl-t:not(.rated):not(.done)'); return t ? t.dataset.id : ''; }) : '';
    if (dt) { await page.evaluate(id => document.querySelector(`.group.sleeve.gf .track.sl-t[data-id="${id}"]`).scrollIntoView({ block: 'center' }), dt); await page.waitForTimeout(300); await rate(dt, 8); for (let i = 0; i < 20 && await page.evaluate(() => !!document.querySelector('.gfspark')); i++) await page.waitForTimeout(200); await page.waitForTimeout(400); }
    const sp = await page.evaluate(() => ({ n: UI.sparkN || 0, left: document.querySelectorAll('.gfspark').length, on: document.querySelectorAll('.group.sleeve.gf .gf-pk.l .sl-disc i.on:not(.fade)').length }));
    need(`desktop ${W}: rating a song sends the spark and lights its groove`, dOpen && !!dt && sp.n === n0 + 1 && sp.left === 0 && sp.on > on0, { dOpen, dInfo, dt, n0, on0, ...sp });
    const still = dOpen && !!(await page.$('.group.sleeve.gf')); if (dOpen && !still) need(`desktop ${W}: the album is still open after rating a song`, false);
    if (still) { const fit = await page.evaluate(() => { const g = document.querySelector('.group.sleeve.gf'), r = g.getBoundingClientRect(), W = innerWidth;
        const box = e => { const b = e && e.getBoundingClientRect(); return b && b.width ? { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) } : null; };
        const L = box(g.querySelector('.gf-ls')), R = box(g.querySelector('.gf-rs')), cut = [...g.querySelectorAll('.gf-pk .sl-disc, .gf-ls, .gf-rs, .sl-hero h3, .gf-x')].map(box).filter(b => b && (b.l < -1 || b.r > W + 1)).length;
        const disc = [...g.querySelectorAll('.gf-pk .sl-disc')].map(box); return { sheet: box(g), L, R, disc, cut, sideScroll: document.scrollingElement.scrollWidth - W, overlap: L && R ? Math.max(0, Math.min(L.r, R.r) - Math.max(L.l, R.l)) : null }; });
      need(`desktop ${W}: the open album fits (nothing clipped, no sideways scroll, halves apart)`, fit.cut === 0 && fit.sideScroll <= 1 && (fit.overlap == null || fit.overlap <= 2), fit);
      if (W >= 1280) { const pl = await page.evaluate(async () => { const g = document.querySelector('.group.sleeve.gf'), rs = g.querySelector('.gf-rs'), R = rs.getBoundingClientRect(), p = g.querySelector('.gf-rs>.gfra'), tl = g.querySelector('.gf-rs>.tlist');
          const P = p.getBoundingClientRect(), rows = [...tl.querySelectorAll('.track.sl-t')], rh = rows.length ? Math.round(rows[0].getBoundingClientRect().height) : 0;
          const out = { rowH: rh, actsW: Math.round(g.querySelector(".gf-rs>.gfra").getBoundingClientRect().width), sleeveW: Math.round(g.getBoundingClientRect().width) };
          rs.scrollTop = 0; await new Promise(r => requestAnimationFrame(r)); p.querySelector('[data-act="ropen"]').click(); let m = null; for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 100)); m = document.querySelector('.group.sleeve.gf .gf-rs>.rater'); if (i >= 6 && m && m.getBoundingClientRect().height > 20) break; } const M = m && m.getBoundingClientRect(), R2 = document.querySelector('.group.sleeve.gf .gf-rs').getBoundingClientRect();
          out.m = M && [Math.round(M.top - R2.top), Math.round(M.height), Math.round(R2.height)]; out.kids = [...document.querySelector(".group.sleeve.gf .gf-rs").children].map(e => e.className.split(" ")[0] + ":" + Math.round(e.getBoundingClientRect().height)).join(" "); out.raterInView = !!M && M.height > 20 && M.top >= R2.top - 1 && M.top <= R2.bottom - 80; const x = document.querySelector('.rater [data-act="rclose"]'); if (x) x.click(); await new Promise(r => setTimeout(r, 500)); return out; });
        need(`desktop ${W}: compact song rows on the card, and the album's rating card opens in view (board 2B, -k)`, pl.rowH > 0 && pl.rowH <= 38 && pl.raterInView, pl); }
      need(`desktop ${W}: no yellow score sticker on the open album (gone since -j)`, !(await page.evaluate(() => !!document.querySelector('.group.sleeve.gf .gfd-stk'))));
      if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, `desk-${W}.png`) });
      await close(); } }
  }
  // desktop 1440 (item 29): Standard → Deluxe → Standard in an open gatefold shows the extra songs and back, and closing leaves nothing behind
  { await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(700);
    if (await open('a0g7')) { const rows = () => page.evaluate(() => { const el = document.querySelector('.group.sleeve.gf'); return el ? el.querySelectorAll('.track.sl-t').length : -1; });
      await page.waitForTimeout(900); const std = await rows(); await click('.group.sleeve.gf [data-act="dxsel"][data-v="1"]'); await page.waitForTimeout(1800); const dlx = await rows();
      await click('.group.sleeve.gf [data-act="dxsel"][data-v="0"]'); await page.waitForTimeout(1800); const back = await rows(); const shut = await close(); await page.waitForTimeout(600);
      const left = await page.evaluate(() => ({ gf: document.querySelectorAll('.group.sleeve.gf').length, copies: document.querySelectorAll('.gfcopy,.gfdx-shade').length, sh: document.documentElement.classList.contains('gfsh'), sideScroll: document.scrollingElement.scrollWidth - innerWidth }));
      need('desktop 1440: Deluxe switches to its extra songs and back in an open gatefold, and closing leaves nothing behind', std > 0 && dlx > std && back === std && shut && !left.gf && !left.copies && !left.sh && left.sideScroll <= 1, { std, dlx, back, shut, ...left }); }
    else need('desktop 1440: the Deluxe opens', false); }
  await page.setViewportSize({ width: 430, height: 932 });
  // Offline (item 15): with the service worker running, Save art for offline, then go offline and start again: the app opens from its cache (OFFLINE=0 skips; OFFLOG=1 prints what showed)
  if (process.env.OFFLINE !== '0' && !IS_WK) { const c2 = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'allow' });
    await c2.addInitScript(([st, sel]) => { if (localStorage.getItem('__seed2')) return; localStorage.clear(); localStorage.setItem('__seed2', '1'); localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
    const p2 = await c2.newPage(); let res = { sw: false };
    try { await p2.goto(base + '/index.html', { waitUntil: 'load' }); await p2.waitForSelector('.hxsl[data-g]', { timeout: 20000 });
      const sw = await p2.evaluate(async () => { if (!navigator.serviceWorker) return false; await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 8000))]); return !!(await navigator.serviceWorker.getRegistration()); });
      await p2.reload({ waitUntil: 'load' }); await p2.waitForSelector('.hxsl[data-g]', { timeout: 20000 }); await p2.waitForTimeout(800);
      await p2.evaluate(() => { UI.view = 'settings'; UI.setSec = 'data'; render(); }); await p2.waitForTimeout(600);
      await p2.evaluate(() => { const b = document.querySelector('[data-act="offgo"]'); if (b) b.click(); }); let rec = null;
      for (let i = 0; i < 60 && !rec; i++) { await p2.waitForTimeout(250); rec = await p2.evaluate(() => { try { return JSON.parse(localStorage.getItem('pb_offart') || 'null'); } catch (e) { return null; } }); }
      await p2.evaluate(() => { UI.view = null; render(); }); await c2.setOffline(true);
      await p2.reload({ waitUntil: 'load' }); const up = await p2.waitForSelector('.hxsl[data-g]', { timeout: 15000 }).then(() => true, () => false); await p2.waitForTimeout(2500);
      const im = await p2.evaluate(async () => { const I = [...document.querySelectorAll('img')].filter(i => /__art/.test(i.getAttribute('src') || '') && i.getBoundingClientRect().width > 0); for (const i of I) { if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 1500); }); }
        return { n: I.length, ok: I.filter(i => i.naturalWidth > 0).length, ctrl: !!navigator.serviceWorker.controller}; });
      res = { sw, ctrl: im.ctrl, saved: rec && rec.n, bad: rec && rec.bad, up, covers: im.n, shown: im.ok }; } catch (e) { res.err = String(e.message).split('\n')[0]; }
    await c2.close();
    // The bench's covers are on this same server, which the service worker passes to the network (real covers come from the cover hosts it caches), so offline they can't show here: logged, not checked.
    if (process.env.OFFLOG) console.log('  OFFLINE', JSON.stringify(res));
    need('Offline: with the service worker, after Save art for offline the app starts with no connection (from its cache)', res.sw && res.ctrl && res.up && res.saved > 0, res); }
  // Settings: flip every switch and segmented control to a value other than its current one, reload, and each one reads back.
  // Runs last: it leaves Lite mode on and Motion off.
  { const SET = ['impsrc', 'phtog', 'phdef', 'plsrc', 'litepick', 'pvmotion', 'bkevery'];
    const goSet = async () => { await page.evaluate(() => { UI.view = 'settings'; render(); }); await page.waitForTimeout(700); };
    const read = () => page.evaluate(SET => Object.fromEntries(SET.map(a => { const bs = [...document.querySelectorAll(`[data-act="${a}"][aria-pressed]`)];
      if (!bs.length) return [a, null]; if (bs.length === 1) return [a, bs[0].getAttribute('aria-pressed')]; const on = bs.find(b => b.getAttribute('aria-pressed') === 'true'); return [a, on ? on.dataset.v || '' : '?']; })), SET);
    await goSet(); const want = {};
    for (const a of SET) { const v = await page.evaluate(a => { const bs = [...document.querySelectorAll(`[data-act="${a}"][aria-pressed]`)]; if (!bs.length) return null;
        const b = bs.length === 1 ? bs[0] : bs.find(b => b.getAttribute('aria-pressed') !== 'true' && b.dataset.v !== 'auto' && b.dataset.v !== '') || bs.find(b => b.getAttribute('aria-pressed') !== 'true');
        b.click(); return bs.length === 1 ? null : b.dataset.v || ''; }, a); await page.waitForTimeout(350);
      const now = (await read())[a]; want[a] = v == null ? now : v; }
    const before = await read(); await page.waitForTimeout(1500);   // saves are debounced
    await page.evaluate(() => sessionStorage.setItem('__seeded', '1')); await load(); await goSet(); const after = await read();
    const flipped = SET.filter(a => want[a] != null && before[a] === want[a]), lost = SET.filter(a => after[a] !== before[a]);
    need('Settings: every switch takes the tap', flipped.length === SET.length, { want, before });
    need('Settings: every switch survives a reload', !lost.length, { lost, before, after });
    await page.evaluate(() => { UI.view = null; render(); }); await page.waitForTimeout(400); }
  // 2026.12.05-d: Appears on. MusicBrainz is answered from a fixture: one row per song (an edition and a compilation copy fold in, a DJ mix
  // and the artist's own song on a compilation drop out); tapping a tile opens its card without a page redraw, and the score lands on the tile
  { const nm0 = await page.evaluate(() => ({ name: S.music[0].name, own: S.music[0].groups[0].items[0].title, own2: S.music[0].groups[0].items[1].title }));
    const ac = (id, name, jp = '') => ({ name, joinphrase: jp, artist: { id, name } });
    const rel = (id, title, date, sec, by, tracks) => ({ id, title, date, 'artist-credit': by, 'release-group': { id: 'rg-' + id, 'primary-type': 'Album', 'secondary-types': sec }, media: [{ tracks }] });
    const tr = (rec, title, credit) => ({ title, recording: { id: rec, title }, 'artist-credit': credit });
    await page.route('https://musicbrainz.org/**', r => { const u = new URL(r.request().url()), me = u.searchParams.get('track_artist') || 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', ME = ac(me, nm0.name), VA = [ac('va', 'Various Artists')];
      if (u.pathname.endsWith('/artist')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ artists: [{ id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', name: nm0.name, score: 100 }] }) });
      const R = [rel('r1', 'HELP(2)', '2026-03-06', [], VA, [tr('rec-w', 'Warning', [ME])]), rel('r2', 'HELP(2)', '2026-03-06', [], [ac('wc', 'War Child Records')], [tr('rec-w', 'Warning', [ME])]),
        rel('r3', 'The Other 2/5ths', '2025-06-17', [], [ac('gg', 'Ghais Guevara')], [tr('rec-n', 'Nina Narcissist', [ac('gg', 'Ghais Guevara', ' & '), ME])]),
        rel('r4', 'Now 99', '2025-09-01', ['Compilation'], VA, [tr('rec-n', 'Nina Narcissist', [ac('gg', 'Ghais Guevara', ' & '), ME]), tr('rec-o', nm0.own, [ME])]),
        rel('r6', 'Long Title Sampler', '2025-12-01', [], [ac('gg', 'Ghais Guevara')], [tr('rec-l', 'An Exceptionally Long Guest Song Title That Wraps Onto Two Lines', [ac('gg', 'Ghais Guevara', ' & '), ME])]),
        rel('r7', 'Their Own Single', '2025-11-01', [], [ac('gg', 'Ghais Guevara')], [tr('rec-dup', nm0.own2, [ac('gg', 'Ghais Guevara', ' & '), ME])]),
        rel('r5', 'Club Mix', '2025-10-01', ['Compilation', 'DJ-mix'], VA, [tr('rec-d', 'Night Drive', [ac('dj', 'DJ Someone', ' feat. '), ME])])];
      const one = /\/release\/([^/]+)$/.exec(u.pathname);   // 2026.12.10-t: the list comes without tracks, then one release at a time with them
      if (one) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(R.find(x => x.id === one[1]) || {}) });
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ 'release-count': R.length, releases: R.map(x => ({ ...x, media: undefined })) }) }); });
    await page.evaluate(async () => { const a = S.music[0]; await gsLoadAll(); GS.err = {}; delete GS.m[a.id]; await gsLoad(a.id, true); });
    await page.waitForTimeout(600);
    const shelf = await page.evaluate(() => { const b = document.querySelector('.gsbox:not([hidden])'); return b ? [...b.querySelectorAll('.gst:not(.gsall) .simn')].map(n => n.textContent) : null; });
    need('Appears on: one row per guest song, newest first, filler dropped', JSON.stringify(shelf) === JSON.stringify(['Warning', 'An Exceptionally Long Guest Song Title That Wraps Onto Two Lines', 'Nina Narcissist']), shelf);
    const al = await page.evaluate(() => { const b = document.querySelector('.gsbox:not([hidden])'); const tops = [...b.querySelectorAll('.gst:not(.gsall) .gsc')].map(c => Math.round(c.getBoundingClientRect().top)); return { tops, simOpen: !!document.querySelector('.simbox:not(.gsbox).open') }; });
    need('Appears on: a song already in their discography is not listed twice, covers line up at one top even when a title wraps, Fans also spin is open', al.tops.length === 3 && new Set(al.tops).size === 1 && al.simOpen, al);
    const r0 = await page.evaluate(async () => { const rf = window.renderFull; let full = 0; window.renderFull = function () { full++; return rf.apply(this, arguments); };
      const t = document.querySelector('.gst[data-id="gs:rec-w"]'); t.scrollIntoView({ block: 'center' }); t.click(); await new Promise(r => setTimeout(r, 300));
      const el = document.querySelector('.gsd .rater .rt-s'); if (el) { el.value = '8'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
      await new Promise(r => setTimeout(r, 200)); window.renderFull = rf;
      const b = document.querySelector('.gst[data-id="gs:rec-w"] .gsr'); return { full, card: !!el, badge: b ? b.textContent : '', mark: S.marks['gs:rec-w'] || null }; });
    if (process.env.SHOTS) { await page.waitForTimeout(700); await page.evaluate(() => document.querySelector('.gsbox').scrollIntoView({ block: 'start' })); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'appears-on.png') }); }
    need('Appears on: a tile opens its rating card and the score lands on it (no page redraw)', r0.card && r0.full === 0 && r0.badge === '8' && r0.mark && r0.mark.r === 8, r0);
    const btn = await page.evaluate(() => { const b = document.querySelector('.gsd [data-act="gsheard"]'); return b ? b.textContent : ''; });
    await click('.gsd .rater [data-act="rclose"]'); await page.waitForTimeout(500);
    const shut = await page.evaluate(() => !document.querySelector('.gsd') && (S.marks['gs:rec-w'] || {}).r === 8);
    await click('.gst[data-id="gs:rec-n"]', false); await page.waitForTimeout(250); await click('.gsd [data-act="gsheard"]', false); await page.waitForTimeout(150);
    const hd = await page.evaluate(() => ({ done: !!(S.marks['gs:rec-n'] || {}).done, tick: (document.querySelector('.gst[data-id="gs:rec-n"] .gsr') || {}).textContent || '' }));
    need('Appears on: rating marks it heard, Done closes the card, Mark heard ticks the tile', /Heard/.test(btn) && shut && hd.done && hd.tick === '\u2713', { btn, shut, hd });
    await page.evaluate(() => { delete S.marks['gs:rec-w']; delete S.marks['gs:rec-n']; UI.rOpen = null; UI.gsOpen = null; });
    // 2026.12.05-d: a guest spot the Worker found gives the artist a Guest spot chip; tapping it opens that song's card on the shelf, and the chip comes off
    await page.evaluate(() => { const a = S.music[0]; a.amid = '9123'; const l = nmLoc(); l.gs = [{ m: '9123', c: 'gs:rec-n', t: 'Nina Narcissist', o: 'The Other 2/5ths', w: 'Ghais Guevara', d: todayISO() }]; l.gsSeen = {}; nmSave(l); UI.rOpen = null; UI.gsOpen = null; render(); });
    await page.waitForTimeout(400);
    const chip = await page.evaluate(() => ({ chip: !!document.querySelector('.hx .nmchip.gs[data-id="gs:rec-n"]'), tag: !!document.querySelector('.gst[data-id="gs:rec-n"] .gsnew') }));
    await click('.hx .nmchip.gs[data-id="gs:rec-n"]', false); await page.waitForTimeout(900);
    const went = await page.evaluate(() => ({ card: !!document.querySelector('.gsd') && UI.gsOpen === 'gs:rec-n', chip: !!document.querySelector('.hx .nmchip.gs'), seen: !!(nmLoc().gsSeen || {})['gs:rec-n'] }));
    need('Appears on: a Guest spot chip shows, opens that song on the shelf and comes off', chip.chip && chip.tag && went.card && !went.chip && went.seen, { chip, went });
    // 2026.12.09-b: the chip's song under another recording id (a different take) still opens by title; a song the shelf hasn't got
    // (left out, or not loaded) is added to the shelf from the chip and opened; either way the shelf scrolls into view
    const go2 = async (c, t) => { await page.evaluate(([c, t]) => { const l = nmLoc(); l.gs = [{ m: '9123', c, t, o: 'Someone Else\u2019s Album', w: 'Other Artist', d: todayISO() }]; l.gsSeen = {}; nmSave(l); UI.rOpen = null; UI.gsOpen = null; window.scrollTo(0, 0); render(); }, [c, t]);
      await page.waitForTimeout(400); const shown = await page.evaluate(() => { const b = document.querySelector('.hx .nmchip.gs'); return b ? b.textContent : ''; });
      await click('.hx .nmchip.gs', false); await page.waitForTimeout(1200);
      return page.evaluate(([shown]) => { const b = document.querySelector('.gsbox:not([hidden])'), r = b && b.getBoundingClientRect(), d = document.querySelector('.gsd');
        return { shown, open: UI.gsOpen, card: d ? d.querySelector('.gsdh b').textContent : '', chip: !!document.querySelector('.hx .nmchip.gs'), inView: !!r && r.top < innerHeight && r.bottom > 0 }; }, [shown]); };
    const alt = await go2('gs:rec-other', 'Warning'), add = await go2('gs:rec-new', 'Brand New Feature');
    need('Appears on: a Guest spot chip says what it is and opens its song even under another id, or adds it to the shelf', /Featured on/.test(alt.shown) && /with Other Artist/.test(alt.shown) && alt.open === 'gs:rec-w' && alt.card === 'Warning' && !alt.chip && alt.inView && add.open === 'gs:rec-new' && add.card === 'Brand New Feature' && !add.chip && add.inView, { alt, add });
    await page.evaluate(() => { delete S.music[0].amid; const l = nmLoc(); l.gs = []; nmSave(l); UI.rOpen = null; UI.gsOpen = null; render(); });
    await page.unroute('https://musicbrainz.org/**'); }
  // New music (2026.12.04-k): a release on Fresh pressings gives its artist a New chip; tapping it opens that album, and opening it takes the tag off
  { await load(); const g = await page.evaluate(() => { const a = S.music[0], g = a.groups[3]; S.nr = { seen: {}, list: [{ id: 'am:1', aid: a.id, a: a.name, t: g.title, d: todayISO(), ep: false, k: 'a' }] }; render(); return String(g.id); });
    await page.waitForTimeout(400);
    const chip = !!(await page.$('.hx .nmchip[data-act="nmgo"]'));
    await click('.hx .nmchip[data-act="nmgo"]'); await page.waitForTimeout(600);
    const opened = await page.evaluate(g => !!document.querySelector('.group.sleeve.gf') && UI.alb && UI.alb.g === g, g);
    await page.waitForTimeout(1800);
    const left = await page.evaluate(() => (S.nr && S.nr.list || []).length);
    need('New chip opens the new album and comes off', chip && opened && left === 0, { chip, opened, left });
    if (await page.$('.group.sleeve.gf')) await close(); await page.waitForTimeout(400); }
  // 2026.12.09-d: Fresh pressings' Artist button, with the library open behind the listen list, lands on that artist's page (library and list shut)
  { await load(); await page.evaluate(() => { const a = S.music[1]; S.nr = { seen: {}, list: [{ id: 'am:9', aid: a.id, a: a.name, t: 'Fresh One', d: todayISO(), ep: false, k: 'a' }] }; UI.sel.music = S.music[0].id; UI.libOpen = true; UI.llOpen = true; render(); });
    await page.waitForTimeout(600);
    const had = await page.evaluate(() => !!document.querySelector('[data-act="nrgo"][data-id="am:9"]'));
    await page.evaluate(() => document.querySelector('[data-act="nrgo"][data-id="am:9"]').click()); await page.waitForTimeout(700);
    const st = await page.evaluate(() => ({ sel: UI.sel.music === S.music[1].id, lib: !!UI.libOpen, ll: !!UI.llOpen }));
    need('Fresh pressings: Artist takes you to that artist, closing the list and the library', had && st.sel && !st.lib && !st.ll, { had, st });
    await page.evaluate(() => { S.nr = { seen: {}, list: [] }; UI.sel.music = S.music[0].id; UI.libOpen = false; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(1200); }
  // 2026.12.05-a: a new live album for an artist not set to include live releases asks first; No lets it go, Yes remembers it and the import brings it in with its live songs
  { await load(); const r0 = await page.evaluate(() => { const a = S.music[0]; a.mbVersions = false; delete a.mbKeep; S.nr = { seen: {}, list: [{ id: 'sp:L1', aid: a.id, a: a.name, t: 'Night Sessions Live', d: todayISO(), k: 'a' }, { id: 'sp:L2', aid: a.id, a: a.name, t: 'Night Sessions (Remixes)', d: todayISO(), k: 'e' }] }; UI.nmAsk = null; render(); return a.id; });
    await page.waitForTimeout(400);
    await click('.hx .nmchip[data-act="nmgo"][data-id="sp:L1"]'); await page.waitForTimeout(400);
    const ask = await page.evaluate(() => { const q = document.querySelector('.hx .nmask'); return q ? q.textContent : ''; });
    const noImp = await page.evaluate(() => !MBX.busy);
    await page.evaluate(() => { MBX.busy = true; }); await click('.hx .nmask [data-act="nmyes"]'); await page.waitForTimeout(300);   // busy: the import itself needs the network
    const kept = await page.evaluate(() => { MBX.busy = false; return mbKeeps(S.music[0], 'Night Sessions Live'); });
    await click('.hx .nmchip[data-act="nmgo"][data-id="sp:L2"]'); await page.waitForTimeout(400);
    const ask2 = await page.evaluate(() => { const q = document.querySelector('.hx .nmask'); return q ? q.textContent : ''; });
    await click('.hx .nmask [data-act="nmno"]'); await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ left: (S.nr.list || []).map(x => x.id), asking: !!document.querySelector('.hx .nmask') }));
    const built = await page.evaluate(() => { const tr = n => ({ name: n, is_playable: true, artists: [{ id: 'A' }] }); const al = (id, name, t) => ({ id, name, album_type: 'album', release_date: '2024-01-01', artists: [{ id: 'A' }], tracks: t.map(tr) });
      const cat = [al('s1', 'Night Sessions', ['One', 'Two', 'Three']), al('l1', 'Night Sessions Live', ['One - Live', 'Two - Live', 'Three - Live'])];
      MBX.keep = new Set(); const without = spBuild(cat, 'A', false).map(g => g.title);
      MBX.keep = new Set([nTitle('Night Sessions Live')]); const g = spBuild(cat, 'A', false).find(g => g.title === 'Night Sessions Live'); MBX.keep = new Set();
      return { without, liveSongs: g ? g.items.length : 0 }; });
    need('New live album asks first, Yes remembers it, No lets it go', /is a live album/.test(ask) && /Would you still like it/.test(ask) && noImp && kept && /remix EP/.test(ask2) && after.left.join() === 'sp:L1' && !after.asking, { ask, ask2, noImp, kept, after });
    need('A live album you said yes to comes in with its live songs (and stays out otherwise)', !built.without.includes('Night Sessions Live') && built.liveSongs === 3, built);
    await page.evaluate(() => { S.nr = { seen: {}, list: [] }; UI.sel.music = S.music[0].id; UI.libOpen = false; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(1200); }
  // 2026.12.11-b: a New EP made of other versions of album songs (Pink Floyd's "Dogs (Early Version Rough Mix)") tapped while Spotify is out comes in from Apple Music and opens, instead of the Spotify quota error
  { await load();
    const built = await page.evaluate(() => { const tr = n => ({ name: n, is_playable: true, artists: [{ id: 'A' }] }); const al = (id, name, type, t) => ({ id, name, album_type: type, release_date: '2024-01-01', artists: [{ id: 'A' }], tracks: t.map(tr) });
      const cat = [al('s1', 'Beasts', 'album', ['Dogs', 'Sheep', 'Pigs']), al('e1', 'Dogs (Early Version Rough Mix)', 'single', ['Dogs (Early Version Rough Mix)'])];
      MBX.keep = new Set(); const without = spBuild(cat, 'A', false).map(g => g.title);
      MBX.keep = new Set([nTitle('Dogs (Early Version Rough Mix)')]); const g = spBuild(cat, 'A', false).find(g => g.title === 'Dogs (Early Version Rough Mix)'); MBX.keep = new Set();
      return { without, n: g ? g.items.length : 0, k: g ? g.items.map(i => i.k).join() : '' }; });
    await page.evaluate(() => { const a = S.music[0]; a.mbid = a.mbid || 'mb-test'; a.aka = []; a.mbVersions = false; delete a.mbKeep;
      window.__st = { importSource: window.importSource, spResting: window.spResting, amFetchCatalog: window.amFetchCatalog, mbGet: window.mbGet };
      window.importSource = () => 'sp'; window.spResting = () => true; window.mbGet = async () => { throw MBError('network'); };
      const tr = n => ({ name: n, is_playable: true, artists: [{ id: 'AM' }] });
      window.amFetchCatalog = async () => (await mbSleep(1200), { artist: { id: 'AM', name: a.name, am: true }, albums: [{ id: 'am:1', name: 'Beasts', album_type: 'album', release_date: '1977-01-01', artists: [{ id: 'AM' }], tracks: ['Dogs', 'Sheep'].map(tr) }, { id: 'am:2', name: 'Dogs (Early Version Rough Mix)', album_type: 'single', ep: true, release_date: todayISO(), artists: [{ id: 'AM' }], tracks: ['Dogs (Early Version Rough Mix)'].map(tr) }], cached: 0 });
      a.groups.push({ id: 'rg-beasts', src: 'mb', title: 'Beasts', year: '1977', kind: 'Studio album', items: [{ id: 'song-dogs', title: 'Dogs', k: 'dogs' }, { id: 'song-sheep', title: 'Sheep', k: 'sheep' }] });
      S.nr = { seen: {}, list: [{ id: 'sp:dg1', aid: a.id, a: a.name, t: 'Dogs (Early Version Rough Mix)', d: todayISO(), ep: true }] }; NM.note = null; render(); window.scrollTo(0, 0); });
    await page.waitForTimeout(400); await click('.hx .nmchip[data-act="nmgo"][data-id="sp:dg1"]', false); await page.waitForTimeout(400);
    const busy = await page.evaluate(() => { const c = document.querySelector('.hx .nmchip[data-id="sp:dg1"]'); return !!(c && c.classList.contains('busy')); });
    await page.waitForFunction(() => !MBX.busy, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2500);
    const got = await page.evaluate(() => { const a = S.music[0], g = a.groups.find(g => g.title === 'Dogs (Early Version Rough Mix)');
      return { added: !!g, songs: g ? g.items.length : 0, kept: mbKeeps(a, 'Dogs (Early Version Rough Mix)'), err: MBX.err || '', fb: !!MBX.spFallback, open: !!document.querySelector('.group.sleeve.gf') && !!UI.alb && !!g && UI.alb.g === g.id, list: nrList().length }; });
    if (process.env.NMLOG) console.log('  NMLOG dogs', JSON.stringify({ built, busy, got }));
    need('A new release of other versions (early mix, radio edit) is kept by the build when it is on Fresh pressings (and stays out otherwise)', !built.without.includes('Dogs (Early Version Rough Mix)') && built.n === 1 && /~/.test(built.k), built);
    need('New EP tapped while Spotify is out: comes in from Apple Music (Adding…), opens, no Spotify error', busy && got.added && got.songs === 1 && got.kept && !got.err && !got.fb && got.open, { busy, got });
    if (await page.$('.group.sleeve.gf')) await close();
    await page.evaluate(() => { Object.assign(window, window.__st); const a = S.music[0]; a.groups = a.groups.filter(g => g.id !== 'rg-beasts' && g.title !== 'Dogs (Early Version Rough Mix)'); delete a.mbKeep; S.nr = { seen: {}, list: [] }; NM.note = null; MBX.report = ''; MBX.err = ''; render(); window.scrollTo(0, 0); }); await page.waitForTimeout(1200); }
  await verBox();
  await nmPiece();
  // 2026.12.06-a: a New chip tapped while another import runs never opens the store link (Deezer); it says Adding…, waits, then opens the release once it's in
  { await load(); await page.evaluate(() => { window.__opened = 0; window.open = () => { window.__opened++; return null; }; const a = S.music[0]; S.nr = { seen: {}, list: [{ id: 'am:dz:9', aid: a.id, a: a.name, t: 'Brand New Single', d: todayISO(), k: 's', u: 'https://www.deezer.com/album/9' }] }; MBX.busy = true; render(); });
    await page.waitForTimeout(400);
    await click('.hx .nmchip[data-act="nmgo"]', false); await page.waitForTimeout(500);
    const wait = await page.evaluate(() => ({ busy: !!document.querySelector('.hx .nmchip.busy'), label: (document.querySelector('.hx .nmchip i') || {}).textContent, opened: window.__opened }));
    await page.evaluate(() => { const a = S.music[0]; a.groups.push({ id: 'rg-bns', src: 'mb', title: 'Brand New Single', year: new Date().getFullYear(), kind: 'Single', items: [{ id: 'song-bns', title: 'Brand New Single', k: 'brand new single' }] }); MBX.busy = false; });
    await page.waitForTimeout(1800);
    const got = await page.evaluate(() => ({ opened: window.__opened, album: !!document.querySelector('.group.sleeve.gf') && UI.alb && UI.alb.g === 'rg-bns', wait: NM.wait }));
    need('New chip while an import runs: says Adding…, never opens Deezer, opens the release once it is in', wait.busy && /Adding/.test(wait.label || '') && wait.opened === 0 && got.opened === 0 && got.album && !got.wait, { wait, got });
    if (await page.$('.group.sleeve.gf')) await close();
    await page.evaluate(() => { const a = S.music[0]; a.groups = a.groups.filter(g => g.id !== 'rg-bns'); S.nr = { seen: {}, list: [] }; render(); }); await page.waitForTimeout(300); }
  // 2026.12.10-t: Spotify out of quota -> a New chip adds the release from Apple Music at once (no Spotify call), notes the artist,
  // and once Spotify's break is over the quiet re-read swaps in Spotify's copy, keeping the song's id (so its marks)
  { await load(); await page.evaluate(async () => {
      const a = S.music[0]; a.mbid = 'bench-mbid'; a.aka = []; window.__keep = { importSource: window.importSource, spFetchCatalog: window.spFetchCatalog, amFetchCatalog: window.amFetchCatalog, mbGet: window.mbGet };
      window.__sp = 0; window.__am = 0;
      const al = (id) => ({ id, name: 'Quota Day', album_type: 'album', release_date: todayISO(), artists: [{ id: 'A' }], tracks: ['Quota Song', 'Second Quota Song'].map(n => ({ name: n, is_playable: true, artists: [{ id: 'A' }] })) });
      window.importSource = () => 'sp'; window.mbGet = async () => ({ aliases: [] });
      window.spFetchCatalog = async () => { window.__sp++; return { artist: { id: 'A', name: a.name }, albums: [...a.groups.slice(0, 2).map((g, i) => ({ id: 'old' + i, name: g.title, album_type: 'album', release_date: (g.year || 2000) + '-01-01', artists: [{ id: 'A' }], tracks: g.items.map(t => ({ name: t.title, is_playable: true, artists: [{ id: 'A' }] })) })), al('sp1')], cached: 0 }; };
      window.amFetchCatalog = async () => { window.__am++; return { artist: { id: 'A', name: a.name }, albums: [al('am1')], cached: 0 }; };
      localStorage.setItem('pb_spwait', String(Date.now() + 36e5)); localStorage.removeItem('pb_splater');
      S.nr = { seen: {}, list: [{ id: 'dz:q1', aid: a.id, a: a.name, t: 'Quota Day', d: todayISO(), k: 'a' }] }; render(); });
    await page.waitForTimeout(400);
    await click('.hx .nmchip[data-act="nmgo"]', false); await page.waitForTimeout(2500);
    const s1 = await page.evaluate(() => { const a = S.music[0], g = nrGroup(a, 'Quota Day'); return { sp: window.__sp, am: window.__am, added: !!g, song: g && g.items[0] && g.items[0].id, later: !!spLaterGet()[a.id] }; });
    if (await page.$('.group.sleeve.gf')) await close(); await page.waitForTimeout(300);
    const s2 = await page.evaluate(async () => { const a = S.music[0]; localStorage.removeItem('pb_spwait'); await nmSpLater({}); const g = nrGroup(S.music[0], 'Quota Day'); return { sp: window.__sp, later: !!spLaterGet()[a.id], song: g && g.items[0] && g.items[0].id, n: S.music[0].groups.filter(x => nrKey(x.title) === nrKey('Quota Day')).length }; });
    need('Spotify out: a New chip adds the release from Apple at once without asking Spotify, and Spotify swaps in later keeping the songs', s1.sp === 0 && s1.am >= 1 && s1.added && s1.later && s2.sp === 1 && !s2.later && s2.song === s1.song && s2.n === 1, { s1, s2 });
    await page.evaluate(() => { Object.assign(window, window.__keep); const a = S.music[0]; delete a.mbid; a.groups = a.groups.filter(g => nrKey(g.title) !== nrKey('Quota Day')); S.nr = { seen: {}, list: [] }; localStorage.removeItem('pb_splater'); render(); }); await page.waitForTimeout(300); }
  } catch (e) { if (e && e.smoke && !crashed) return { kind: 'flows', sleeve: '-', steps: {}, errors, fails, ok }; fails.push(crashed ? crashed + ' (last step after: ' + (ok[ok.length - 1] || 'start') + ')' : 'stopped: ' + String(e.message).split('\n')[0].slice(0, 160)); }
  if (process.env.RM) { const M = await page.evaluate(() => window.__rm).catch(() => null); console.log('  RM: animations that still move with reduced motion on (name on element [properties]: samples)');
    for (const [k, v] of Object.entries(M || {}).sort((a, b) => b[1] - a[1])) console.log('   ', k + ':', v); }
  await ctx.close().catch(() => {});
  return { kind: 'flows', sleeve: '-', steps: {}, errors, fails, ok };
}

// ONLY=desk: a modest laptop. For each common laptop size (1366x768 @1x, 1440x900 @2x MacBook Air, 1536x864 @1.25x = 1920x1080 at 125%,
// 1920x1080 @1x): start time, what keeps moving on the artist page at rest (endless animations, frames, layer memory), a trackpad
// scroll down the artist page and back, hovering across the record tiles, each main page, and a desktop album open and close.
// Layout: sideways scroll, anything fixed that pokes out of the window. Info only (no budget yet); DESKCPU=n (default 4), DESKS='1366x768@1,…', SHOTS=1.
async function desk(browser, base) {
  const sizes = (process.env.DESKS || '1366x768@1,1440x900@2,1536x864@1.25,1920x1080@1').split(',').map(s => { const [wh, d] = s.split('@'); const [w, h] = wh.split('x').map(Number); return { w, h, d: +d || 1 }; });
  const out = { kind: 'desk', sleeve: '-', steps: {}, errors: [], sizes: [] };
  for (const { w, h, d } of sizes) {
    const tag = `${w}x${h}@${d}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d, isMobile: false, hasTouch: false, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    const lib = library(base);
    await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
      localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
    await ctx.addInitScript(PROBE);
    if (process.env.DESKCSS) await ctx.addInitScript(css => addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }), process.env.DESKCSS);   // DESKCSS='…': try a CSS change before editing the app
    await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
    const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(tag + ': ' + String(e.message).slice(0, 160)));
    const cdp = IS_WK ? null : await ctx.newCDPSession(page);
    if (cdp) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.DESKCPU || 4) }); }
    const S = { tag };
    await page.goto(base + '/index.html' + (process.env.DESKLITE ? '' : '?lite=0'), { waitUntil: 'commit' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 30000 });
    S.start = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(() => r(Math.round(performance.now())), 0))));
    await page.waitForTimeout(5000); if (cdp) await cdp.send('LayerTree.enable');
    const shot = async n => { if (process.env.SHOTS) await page.screenshot({ path: path.join(OUT, `desk-${w}-${n}.png`) }); };
    await shot('artist');
    // at rest: what is still moving, frames over 3 s, layer memory
    const rest = await page.evaluate(async () => {
      const live = document.getAnimations().filter(a => a.playState === 'running' && a.effect && !isFinite(a.effect.getComputedTiming().endTime));
      const names = live.map(a => { const t = a.effect.target; return (a.animationName || a.id || 'js') + '@' + (t ? (t.tagName + '.' + [...t.classList].slice(0, 2).join('.')) : '?'); });
      __B.frames = []; __B.long = []; __B.rec = true; await new Promise(r => setTimeout(r, 3000)); __B.rec = false;
      const f = __B.frames.map(x => x[1]);
      return { lite: document.documentElement.classList.contains('lite'), hoff: !!document.querySelector('.hero.hoff'), y: scrollY, endless: live.length, which: [...new Set(names)].slice(0, 14), frames: f.length, worst: +Math.max(0, ...f).toFixed(0), long: __B.long.length };
    });
    S.rest = rest; if (cdp) { const p = layersMB(cdp, d); await page.evaluate(() => { const n = document.createElement('i'); n.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;will-change:transform'; document.body.appendChild(n); requestAnimationFrame(() => requestAnimationFrame(() => n.remove())); }); S.restMB = await p; }
    // layout: sideways scroll and fixed things outside the window
    S.layout = await page.evaluate(() => { const W = innerWidth, H = innerHeight, out = [];
      for (const e of document.querySelectorAll('body *')) { const cs = getComputedStyle(e); if (cs.position !== 'fixed' && cs.position !== 'sticky') continue; if (e.closest('.hxbg')) continue;   /* the artist color field is a quarter-screen taller on purpose */ if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
        const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; if (r.right > W + 2 || r.left < -2 || r.bottom > H + 2) out.push((e.id ? '#' + e.id : e.tagName + '.' + [...e.classList].slice(0, 2).join('.')) + ` [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}]`); }
      return { sideScroll: document.scrollingElement.scrollWidth - W, outside: out.slice(0, 8) }; });
    // trackpad scroll down the artist page and back
    const scroll = async () => { await page.mouse.move(w / 2, h / 2);
      await page.evaluate(() => { __B.frames = []; __B.long = []; __B.rec = true; window.__S0 = performance.now(); });
      const H2 = await page.evaluate(() => document.scrollingElement.scrollHeight);
      for (let y = 0; y < Math.min(H2, 9000); y += 120) { await page.mouse.wheel(0, 120); await page.waitForTimeout(16); }
      for (let y = 0; y < Math.min(H2, 9000); y += 240) { await page.mouse.wheel(0, -240); await page.waitForTimeout(16); }
      await page.waitForTimeout(500);
      return page.evaluate(() => { __B.rec = false; const f = __B.frames.map(x => x[1]); f.sort((a, b) => a - b);
        return { frames: f.length, over50: f.filter(x => x > 50).length, p95: +(f[Math.floor(f.length * .95)] || 0).toFixed(0), worst: +(f[f.length - 1] || 0).toFixed(0), long: __B.long.length, longMs: Math.round(__B.long.reduce((s, x) => s + x[1], 0)) }; }); };
    S.scroll = await prof(cdp, 'desk:scroll', scroll);
    await shot('scrolled');
    // hover across the tiles
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
    const tiles = await page.evaluate(() => [...document.querySelectorAll('.hxsl[data-g]')].slice(0, 16).map(e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }).filter(([x, y]) => y > 0 && y < innerHeight));
    await page.evaluate(() => { __B.frames = []; __B.long = []; __B.rec = true; });
    await prof(cdp, 'desk:hover', async () => { for (const [x, y] of tiles) { await page.mouse.move(x, y, { steps: 4 }); await page.waitForTimeout(120); } return {}; });
    S.hover = await page.evaluate(() => { __B.rec = false; const f = __B.frames.map(x => x[1]); return { tiles: 0, worst: +Math.max(0, ...f).toFixed(0), over50: f.filter(x => x > 50).length, long: __B.long.length }; }); S.hover.tiles = tiles.length;
    await page.mouse.move(2, h - 2);
    // pages
    S.pages = {};
    for (const [name, sel] of [['stats', '[data-act="mmgo"][data-v="stats"]'], ['history', '[data-act="mmgo"][data-v="history"]'], ['settings', '[data-act="view"][data-v="settings"]'], ['artist', '[data-act="mmgo"][data-v="artists"]'], ['library', '[data-act="lib"]'], ['library shut', '[data-act="lib"]']]) {
      const r = await prof(cdp, 'desk:' + name, () => step(page, sel)); S.pages[name] = r.err ? 'missing' : { block: r.block, worst: r.worstFrame };
      if (!r.err) S.pages[name].fps = await page.evaluate(async () => { __B.frames = []; __B.rec = true; await new Promise(r => setTimeout(r, 2000)); __B.rec = false; const live = [...new Set(document.getAnimations().filter(a => a.playState === 'running' && !isFinite(a.effect.getComputedTiming().endTime)).map(a => { const t = a.effect.target; return (a.animationName || 'js') + '@' + (t ? t.tagName + '.' + [...t.classList].slice(0, 2).join('.') : '?'); }))]; return [Math.round(__B.frames.length / 2), live.join(',')]; }).then(([f, l]) => process.env.DESKANIM ? f + ' ' + l : f);   // frames a second at rest on that page
      if (!r.err && name === 'library') { const ov = await page.evaluate(() => [...document.querySelectorAll('#lx .llist.wall .lsect')].map(sc => { const t = sc.querySelector('.lsec span'), g = sc.querySelector('.lgrid > *'); if (!t || !g) return null; const r = document.createRange(); r.selectNodeContents(t); const tr = r.getBoundingClientRect(); return tr.right > g.getBoundingClientRect().left + 1 ? t.textContent + ' +' + Math.round(tr.right - g.getBoundingClientRect().left) + 'px' : null; }).filter(Boolean)); if (ov.length) S.layout.labelOverTiles = ov; }
      if (!r.err) { await shot(name.replace(/\W+/g, '-')); const lay = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth); if (lay > 1) (S.layout.pageSide ||= {})[name] = lay; }
      if (cdp && name !== 'library shut') { const p = layersMB(cdp, d); await page.evaluate(() => { const n = document.createElement('i'); n.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;will-change:transform'; document.body.appendChild(n); requestAnimationFrame(() => requestAnimationFrame(() => n.remove())); }); (S.pageMB ||= {})[name] = await p; }
    }
    // a desktop album open and close
    const tile = '.hxsl[data-g="a0g5"]';
    if (await page.$(tile)) { await page.evaluate(t => document.querySelector(t).scrollIntoView({ block: 'center' }), tile); await page.waitForTimeout(500);
      await page.evaluate(() => { window.__dmesh = document.querySelector('.hx .hmesh:not(.hghost)'); });
      let lmax = 0; const openP = prof(cdp, 'desk:open', () => step(page, tile));
      if (cdp) for (let i = 0; i < 8; i++) { await page.waitForTimeout(250); const lp = layersMB(cdp, d); await page.evaluate(() => { const n = document.createElement('i'); n.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;will-change:transform'; document.body.appendChild(n); requestAnimationFrame(() => requestAnimationFrame(() => n.remove())); }); const m = await lp; if (m) lmax = Math.max(lmax, m); }
      const o = await openP; S.open = { block: o.block, worst: o.worstFrame, longN: o.longN, MB: lmax }; S.open.meshKept = await page.evaluate(() => !!window.__dmesh && window.__dmesh === document.querySelector('.hx .hmesh:not(.hghost)'));
      await page.waitForTimeout(800); await shot('album');
      S.openFit = await page.evaluate(() => { const g = document.querySelector('.group.sleeve.gf'); if (!g) return 'not open'; const r = g.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(innerWidth - r.right), b: Math.round(innerHeight - r.bottom), side: document.scrollingElement.scrollWidth - innerWidth }; });
      if (cdp) { const p = layersMB(cdp, d); await page.evaluate(() => { const n = document.createElement('i'); n.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;will-change:transform'; document.body.appendChild(n); requestAnimationFrame(() => requestAnimationFrame(() => n.remove())); }); S.openMB = await p; }
      const c = await prof(cdp, 'desk:close', () => step(page, '.group.sleeve.gf [data-act="gfclose"]', { tail: 1200 })); S.close = { block: c.block, worst: c.worstFrame, longN: c.longN };
    }
    console.log('  DESK ' + JSON.stringify(S));
    out.sizes.push(S); await ctx.close();
  }
  return out;
}

// ALBUM PANEL SHOTS (ONLY=albshot, info only): an album with two listens, a 10, plays and a liner note, opened at a laptop size and
// at phone size; screenshots of its details side down to the bottom into out/albshot-*.png, and how tall that side is (the scroll).
async function albShot(browser, base) {
  const out = { kind: 'albshot', sleeve: '-', steps: {}, errors: [], sizes: [] };
  for (const [tag, o] of [['desk', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }], ['phone', { viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: !IS_WK, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1' }]]) {
    const ctx = await browser.newContext({ ...o, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    const lib = library(base), g = lib.music[0].groups[0], m = lib.marks;
    g.items.forEach((i, k) => { m[i.id] = { done: true, r: k === 3 ? 10 : 5 + (k % 5), pc: 3 + k * 2 }; });
    const s0 = {}; g.items.forEach((i, k) => { s0[i.id] = { r: Math.max(4, 5 + (k % 5) - 1), done: true }; });
    const d1 = m[g.id].rd; m[g.id] = { r: 8.5, rd: '2026-12-09', ln: 'Best on a long drive', ls: [{ d: d1, r: 8, n: '', s: s0 }, { d: '2026-12-09', r: 8.5, n: '', s: {} }] };
    await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
      localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
    await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
    const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(tag + ': ' + String(e.message).slice(0, 160)));
    await page.goto(base + '/index.html', { waitUntil: 'commit' }); await page.waitForSelector('.hxsl[data-g="a0g0"]', { timeout: 30000 }); await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g0"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g0"]').click()); await page.waitForTimeout(1000); await settle(page, 8000); await page.waitForTimeout(800);
    if (tag === 'phone') { await page.evaluate(() => { const b = document.querySelector('.gfpg [data-pg="0"]'); if (b) b.click(); }); await page.waitForTimeout(1400); }
    const sc = await page.evaluate(() => { let e = document.querySelector('.group.sleeve.gf .gf-ls'); while (e && !(e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
      if (!e) e = document.scrollingElement; window.__asc = e; const G = document.querySelector('.group.sleeve.gf'), R = G.getBoundingClientRect(); const cs = getComputedStyle(G); return { tf: cs.transform.slice(0,60), sc2: cs.scale, tr: cs.translate, hh: cs.height, ih: innerHeight, cls: G.className.slice(0, 90), pos: cs.position, top: Math.round(R.top), gh: Math.round(R.height), sc: e.className.slice(0, 40), h: e.scrollHeight, view: e.clientHeight, side: document.querySelector('.group.sleeve.gf .gf-ls')?.scrollHeight }; });
    const S = { tag, ...sc, shots: 0 };
    for (let y = 0, n = 0; n < 6; n++, y += Math.round(sc.view * .8)) { await page.evaluate(y => { window.__asc.scrollTop = y; }, y); await page.waitForTimeout(350);
      if (process.env.SHOTS || ONLY === 'albshot') await page.screenshot({ path: path.join(OUT, `albshot-${tag}-${n}.png`) }); S.shots++; if (y + sc.view >= sc.h) break; }
    console.log('  ALBSHOT ' + JSON.stringify(S)); out.sizes.push(S); await ctx.close();
  }
  return out;
}


// FIRST LISTEN SHOTS (ONLY=flshot, info only): an unheard album opened at phone size and 1440x900, First listen started from its
// sleeve; out/flshot-<size>-<n>.png at the open (0, mid-zoom 0z), after rating the first song 8 then 7.5 (1), and on the album step (2).
async function flShot(browser, base) {
  const out = { kind: 'albshot', sleeve: '-', steps: {}, errors: [], sizes: [] };
  for (const [tag, o] of [['phone', { viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: !IS_WK, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1' }], ['desk', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }]]) {
    const ctx = await browser.newContext({ ...o, serviceWorkers: 'block', reducedMotion: 'no-preference' });
    const lib = library(base), g = lib.music[0].groups[6], m = lib.marks; g.items.forEach((i, k) => { delete m[i.id]; i.ms = 15e4 + (k * 37 % 11) * 12e3; }); delete m[g.id];
    await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
      localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
    await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
    const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(tag + ': ' + String(e.message).slice(0, 160)));
    const shot = n => page.screenshot({ path: path.join(OUT, `flshot-${tag}-${n}.png`) });
    await page.goto(base + '/index.html', { waitUntil: 'commit' }); await page.waitForSelector('.hxsl[data-g="a0g6"]', { timeout: 30000 }); await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g6"]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
    await page.evaluate(() => document.querySelector('.hxsl[data-g="a0g6"]').click()); await page.waitForTimeout(1000); await settle(page, 8000); await page.waitForTimeout(800);
    await page.evaluate(() => { const b = document.querySelector('.group.sleeve.gf .flgo'); if (b) b.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(500); await shot('offer');
    await page.evaluate(() => { window.songPlay = () => {}; document.querySelector('.group.sleeve.gf .flgo').click(); }); await page.waitForTimeout(500); await shot('0zoom'); await page.waitForTimeout(450); await shot('1cover'); await page.waitForTimeout(700); await shot('2out'); await page.waitForTimeout(2200); await shot('3ready');
    await page.evaluate(() => { flQ('[data-fl="play"]').click(); FL.cks[0].at -= 6e4; flMark(); FL.cks[0].at -= 5e4; }); await page.waitForTimeout(1300); await shot('4playing');
    await page.evaluate(() => { FL.cks[0].at -= 36e5; }); await page.waitForTimeout(700); await page.evaluate(() => { const b = flQ('[data-fl="r"][data-v="8"]'); b.click(); b.click(); }); await page.waitForTimeout(250); await shot('5rated');
    await page.evaluate(() => { const R = [8, 9.5, 6, 7, 10, 8.5, 5, 9, 7.5, 8, 6.5]; FL.its.forEach((i, k) => { if (k) S.marks[i.id] = { ...(S.marks[i.id] || {}), r: R[k % 11], done: true, ...(k % 3 === 1 ? { mo: [42.5, 133] } : {}) }; if (k % 3 === 1) for (const s of [42.5, 133]) flStar(i.id, s, false); }); flGo(5); flTimer(); FL.cks[5].at -= 9e4; FL.lt.fill(1); }); await page.waitForTimeout(1500); await shot('6mid'); await page.evaluate(() => flSheet(true)); await page.waitForTimeout(700); await shot('7list'); await page.evaluate(() => flSheet(false));
    await page.evaluate(() => flGo(FL.its.length)); await page.waitForTimeout(3200); await shot('8end'); await page.evaluate(() => { flQ('[data-fl="r"][data-v="8"]').click(); flQ('[data-fl="next"]').click(); }); await page.waitForTimeout(2600); await shot('9stamp'); await page.waitForTimeout(1500); await shot('91done');
    for (const [n, vp] of tag === 'phone' ? [['s', { width: 375, height: 620 }], ['m', { width: 430, height: 740 }]] : [['s', { width: 1100, height: 620 }]]) { await page.evaluate(() => flClose(true)); await page.setViewportSize(vp); await page.evaluate(() => { for (const i of S.music[0].groups[6].items.slice(4)) delete S.marks[i.id].r; delete S.marks.a0g6; flOpen(S.music[0].id, 'a0g6'); }); await page.waitForTimeout(3300); await shot('small-' + n); const cut = await page.evaluate(() => { const p = flQ('.flr-pan'); return p.scrollHeight - p.clientHeight; }); console.log('  FLSHOT ' + tag + ' small screen, panel overflow ' + cut); await page.evaluate(() => { UI.gfQ = true; render(); }); }
    await page.evaluate(() => flClose()); await page.waitForTimeout(150); await shot('close'); await page.waitForTimeout(1000); await page.waitForFunction(() => !/fl[zr]/.test(document.documentElement.className), null, { timeout: 6000 }).catch(() => {});
    const left = await page.evaluate(() => !!document.getElementById('flx') || /fl[zr]/.test(document.documentElement.className) || !!document.documentElement.style.getPropertyValue('--flzs')); if (left) out.errors.push(tag + ': First listen (or its zoom) still up after close');
    console.log('  FLSHOT ' + tag); out.sizes.push({ tag, side: '-', h: 0, view: 0, shots: 14 }); await ctx.close();
  }
  return out;
}

// SCORE LINE SHOTS (ONLY=scoreshot, info only): the artist page's "Album to album" chart with 2, 3, 8 and 14 rated albums,
// at phone size and 1440x900, into out/scoreshot-<size>-<n>.png (the Your progress block).
async function scoreShot(browser, base) {
  const out = { kind: 'albshot', sleeve: '-', steps: {}, errors: [], sizes: [] };
  for (const [tag, o] of [['phone', { viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: !IS_WK, hasTouch: true }], ['desk', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }]])
    for (const n of [2, 3, 8, 14]) {
      const ctx = await browser.newContext({ ...o, serviceWorkers: 'block', reducedMotion: 'no-preference' });
      const lib = library(base), a = lib.music[0], m = lib.marks, rs = [7, 8.5, 6, 9, 7.5, 5.5, 8, 9.5, 6.5, 7, 8, 4.5, 7.5, 8.5];
      while (a.groups.filter(g => g.kind === 'Studio album').length < n) { const k = a.groups.length, gid = 'a0x' + k; a.groups.push({ id: gid, title: 'Extra Album ' + k, year: String(1990 + k), kind: 'Studio album', img: base + '/__art/c' + (k % 24) + '.jpg', items: [{ id: gid + 't0', title: 'Song' }] }); }
      a.groups.filter(g => g.kind === 'Studio album').forEach((g, k) => { if (k < n) m[g.id] = { ...(m[g.id] || {}), r: rs[k], rd: m[g.id]?.rd || '2026-01-0' + (1 + k % 9) }; else if (m[g.id]) delete m[g.id].r; });
      // deluxe editions (12.10-g): album 2 has both scores, album 3 only its deluxe rated, album 8 (the bench Deluxe) both
      for (const k of [1, 2]) { const g = a.groups[k]; g.items.push({ id: g.id + 'tdx', title: 'Deluxe song', dx: true }); g.dxImg = base + '/__art/c' + (20 + k) + '.jpg'; }
      if (n > 1) m['a0g1~dx'] = { r: 9.5 }; if (n > 2) { m['a0g2~dx'] = { r: 7 }; delete m.a0g2.r; } if (n > 7) m['a0g7~dx'] = { r: 7.5 };
      await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
        localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), a.id]);
      await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
      const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(tag + n + ': ' + String(e.message).slice(0, 160)));
      await page.goto(base + '/index.html', { waitUntil: 'commit' }); await page.waitForSelector('.hero.hx .hxprog', { timeout: 30000 }); await page.waitForTimeout(2500);
      await page.evaluate(() => document.querySelector('.hero.hx .hxprog').scrollIntoView({ block: 'center' })); await page.waitForTimeout(2600);
      const el = page.locator('.hero.hx .hxprog'); const bb = await el.boundingBox();
      await page.screenshot({ path: path.join(OUT, `scoreshot-${tag}-${n}.png`), clip: { x: Math.max(0, bb.x - 16), y: Math.max(0, bb.y - 16), width: Math.min(o.viewport.width - Math.max(0, bb.x - 16), bb.width + 32), height: bb.height + 32 } });
      if (n === 14) { const pt = page.locator('.hero.hx .hxspk .pt[data-g="a0g3"] > circle'); if (tag === 'desk') await pt.hover({ timeout: 8000 }); else await pt.tap({ timeout: 8000 }); await page.waitForTimeout(500);   // 12.10-g: the cover pops up on hover / a first tap
        if (process.env.SCLOG) console.log(await page.evaluate(() => [...document.querySelectorAll('#hxscg stop')].map(s => s.getAttribute('stop-color')).join(' ')));
        const pk = await page.evaluate(() => ({ peek: !!document.querySelector('.hxspk .pt:hover .pop,.hxspk .pt.pv .pop'), alb: !!document.querySelector('.group.sleeve.gf') }));
        await page.screenshot({ path: path.join(OUT, `scoreshot-${tag}-${n}-peek.png`), clip: { x: Math.max(0, bb.x - 16), y: Math.max(0, bb.y - 16), width: Math.min(o.viewport.width - Math.max(0, bb.x - 16), bb.width + 32), height: bb.height + 32 } });
        console.log('  SCORESHOT peek ' + tag + ' ' + JSON.stringify(pk)); if (!pk.peek || pk.alb) out.errors.push(tag + ': a dot did not show its cover (or opened the album) ' + JSON.stringify(pk)); }
      console.log('  SCORESHOT ' + tag + ' ' + n + ' ' + JSON.stringify(bb)); await ctx.close();
    }
  return out;
}

// YEAR SHOTS (ONLY=yearshot, info only): an artist with only singles and EPs (2024-2026), Oldest then Newest first, phone and 1440x900,
// into out/yearshot-<size>-<sort>.png; fails if the headings are not one per year in the sort's order.
async function yearShot(browser, base) {
  const out = { kind: 'albshot', sleeve: '-', steps: {}, errors: [], sizes: [] };
  for (const [tag, o] of [['phone', { viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: !IS_WK, hasTouch: true }], ['desk', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }]])
    for (const so of ['old', 'new']) {
      const ctx = await browser.newContext({ ...o, serviceWorkers: 'block', reducedMotion: 'no-preference' });
      const lib = library(base), a = lib.music[0]; let n = 0;
      a.groups = []; for (const [y, c] of [[2024, 2], [2025, 4], [2026, 3]]) for (let i = 0; i < c; i++) { const gid = 'y' + (n++); a.groups.push({ id: gid, title: (i === 1 ? 'EP ' : 'Single ') + gid, year: String(y), kind: i === 1 ? 'EP' : 'Single', img: base + '/__art/c' + (n % 24) + '.jpg', items: [{ id: gid + 't0', title: 'Song ' + gid }] }); }
      await ctx.addInitScript(([st, sel, so]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
        localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); localStorage.setItem('playback_v1_relsort', so); }, [JSON.stringify(lib), a.id, so]);
      await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
      const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(tag + so + ': ' + String(e.message).slice(0, 160)));
      await page.goto(base + '/index.html', { waitUntil: 'commit' }); await page.waitForSelector('.hxera', { timeout: 30000 }); await page.waitForTimeout(2500);
      const heads = await page.evaluate(() => [...document.querySelectorAll('.hxera .hxeh')].map(h => h.textContent.trim()));
      const want = so === 'old' ? ['2024', '2025', '2026'] : ['2026', '2025', '2024'];
      console.log('  YEARSHOT ' + tag + ' ' + so + ' ' + JSON.stringify(heads)); if (JSON.stringify(heads) !== JSON.stringify(want)) out.errors.push(tag + ' ' + so + ': headings ' + JSON.stringify(heads));
      await page.evaluate(() => document.querySelector('.hxrel,.hxera').scrollIntoView({ block: 'start' })); await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(OUT, `yearshot-${tag}-${so}.png`) }); await ctx.close();
    }
  return out;
}

// ONLY=sync (part of the full run): two devices on one log, with a stand-in for the sync Worker that refuses an upload the way the real one does.
// A rating made during a slow upload still arrives (2026.12.21-c); changes on both sides are combined, only a real difference is asked
// about (2026.12.21-d); and a few hundred random edits on both sides never lose a score. SHOTS=1: out/sync-*.png
async function syncShot(browser, base) {
  const out = { kind: 'sync', steps: {}, errors: [], fails: [], ok: [] }, t0 = Date.now() - 1e6, W = 'https://sync.bench.invalid', w = ms => new Promise(r => setTimeout(r, ms));
  const need = (name, c, info) => (c ? out.ok : out.fails).push(name + (c || info === undefined ? '' : ' (' + JSON.stringify(info) + ')'));
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'x-pb-worker', 'x-pb-worker': '40' };
  const scene = async (name, fn) => {
    const lib = library(base); lib.mtime = t0; const st = { m: t0, o: JSON.parse(JSON.stringify(lib)), delay: 0 }, ctxs = [];
    const device = async (nm, own) => { let off = false;
      const ctx = await browser.newContext({ viewport: nm === 'pc' ? { width: 1440, height: 900 } : { width: 430, height: 932 }, serviceWorkers: 'block' }); ctxs.push(ctx);
      await ctx.addInitScript(([l, t, W, sel]) => { if (localStorage.getItem('__s')) return; localStorage.setItem('__s', '1'); localStorage.setItem('playback_v1', l); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1');
        localStorage.setItem('playback_v1_sync', JSON.stringify({ url: W, key: 'k', last: t, at: t, gz: true, wv: 40 })); }, [JSON.stringify(own || lib), own ? 0 : t0, W, lib.music[0].id]);
      await ctx.route('**/*', async r => { const q = r.request(), u = new URL(q.url()); if (u.href.startsWith(base) || /^(data|blob):/.test(u.href)) return r.continue(); if (u.origin !== W || u.pathname !== '/' || off) return r.abort();
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
        const send = c => r.fulfill({ status: c, headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(st.o) }); if (q.method() === 'GET') return send(200);
        let o = q.postDataBuffer(); o = JSON.parse(o[0] === 0x1f ? zlib.gunzipSync(o) : o); const m = +(u.searchParams.get('mtime') || o.mtime), b = u.searchParams.get('base');
        if (m !== o.mtime) out.fails.push(name + ': upload labelled with a time that is not its own'); await w(st.delay);
        if (u.searchParams.get('force') !== '1' && ((b !== null && st.m > +b) || st.m > m)) return send(409).catch(() => {}); st.m = m; st.o = o; return r.fulfill({ status: 200, headers: H, body: '{"ok":true}' }).catch(() => {}); });
      const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(String(e.message).slice(0, 160)));
      await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForFunction(() => READY && SYS.status === 'ok' || SYS.status === 'conflict', null, { timeout: 20000 }); await w(700);
      return { page, off: v => { off = v; }, rate: (id, r) => page.evaluate(([i, r]) => { S.marks[i] = { ...(S.marks[i] || {}), r, done: true }; touch(); }, [id, r]), run: (f, a) => page.evaluate(f, a), pull: async () => { await page.evaluate(() => pull()); await w(900); },
        st: () => page.evaluate(() => ({ status: SYS.status, r: Object.fromEntries(Object.entries(S.marks).filter(([, m]) => m.r).map(([k, m]) => [k, m.r])), rows: document.querySelectorAll('.syc-l li').length, banner: !!document.querySelector('.banner[role=alert]'), note: (document.querySelector('.synote') || {}).textContent || '' })),
        shot: n => process.env.SHOTS ? page.screenshot({ path: path.join(OUT, 'sync-' + n + '.png') }) : null }; };
    const R = () => Object.fromEntries(Object.entries(st.o.marks).filter(([, m]) => m.r).map(([k, m]) => [k, m.r]));
    try { await fn(device, st, R); } catch (e) { out.fails.push(name + ': stopped: ' + String(e.message).split('\n')[0].slice(0, 140)); } for (const c of ctxs) await c.close().catch(() => {}); };
  const X = i => 'a1g3t' + i;   // songs with no score in the made-up library
  await Promise.all([
    scene('slow upload', async (device, st, R) => { const [a, b] = await Promise.all([device('phone'), device('pc')]); st.delay = 2600; await a.rate(X(0), 9); await w(2000); await a.rate(X(1), 8); await w(2700); st.delay = 0; await w(3600);
      const s = R(); need('a rating made during a slow upload is uploaded after it', s[X(0)] === 9 && s[X(1)] === 8, s[X(1)]);
      await b.pull(); await b.rate(X(5), 7); await w(2300); await a.pull(); const e = (await a.st()).r; need('and it is still there after the other device changes something', e[X(1)] === 8 && e[X(5)] === 7, e[X(1)]); }),
    scene('offline', async (device, st, R) => { const [a, b] = await Promise.all([device('phone'), device('pc')]); a.off(true); for (let i = 0; i < 10; i++) await a.rate(X(i), 8);
      const cleared = await a.run(() => { const id = Object.keys(S.marks).find(k => /^a0g0t/.test(k) && S.marks[k].r); delete S.marks[id]; S.music[0].groups = S.music[0].groups.filter(g => g.id !== 'a0s5'); touch(); return id; });
      await b.rate(X(11), 7); await b.run(() => { S.listen = [{ id: 'l1', artist: 'X', title: 'Y', added: 1 }]; touch(); }); await w(2300); a.off(false); await a.pull(); await a.shot('note'); const s1 = await a.st(); await w(1500); await b.pull(); const s2 = await b.st(), s = R();
      need('offline ratings and the other device are combined without asking', !s1.banner && s1.status !== 'conflict' && [...Array(10).keys(), 11].every(i => s1.r[X(i)] && s2.r[X(i)] && s[X(i)]), { a: s1.status, b: s2.status });
      need('it says what was combined', /10 scores from here, 1 score from your other device/.test(s1.note), s1.note);
      const gone = await b.run(id => ({ mark: !(S.marks[id] || {}).r, rel: !S.music[0].groups.some(g => g.id === 'a0s5'), list: (S.listen || []).length }), cleared); need('a cleared score and a removed release stay gone, the Listen list item stays', gone.mark && gone.rel && gone.list === 1, gone); }),
    scene('same song', async (device, st, R) => { const [a, b] = await Promise.all([device('phone'), device('pc')]); a.off(true); await a.rate(X(0), 9); await a.rate(X(1), 5); await a.rate(X(2), 6); await b.rate(X(0), 4); await b.rate(X(1), 7); await b.rate(X(3), 8); await w(2300); a.off(false); await a.pull();
      const q = await a.st(); await a.shot('ask'); need('only the songs scored differently on both are asked about', q.status === 'conflict' && q.rows === 2, q); await w(1800); need('nothing is uploaded before the answer', R()[X(0)] === 4 && !R()[X(2)]);
      await a.rate(X(4), 10);   // a rating while the question is up counts too
      await a.page.click(`.syc-b[data-k="${X(0)}|r"][data-v="l"]`); await w(300); const h = await a.st(); need('one answer leaves the rest waiting', h.status === 'conflict' && h.rows === 2, h.status);
      await a.page.click(`.syc-b[data-k="${X(1)}|r"][data-v="r"]`); await w(1500); const e = R(), n = await a.st(); need('the answers are kept and everything else combined', e[X(0)] === 9 && e[X(1)] === 7 && e[X(2)] === 6 && e[X(3)] === 8 && e[X(4)] === 10 && !n.banner, e);
      await b.pull(); const f = await b.st(); need('the other device takes the result', f.r[X(0)] === 9 && f.r[X(4)] === 10 && !f.banner, f.status); }),
    scene('first sync', async (device, st, R) => { const own = library(base); own.mtime = t0 - 5; own.marks = { [X(0)]: { r: 9, done: true } }; own.music = own.music.slice(0, 2); st.o.marks[X(1)] = { r: 6, done: true };
      const a = await device('phone', own); await a.run(() => { SYS.status = 'idle'; SY.via = 'acct'; SY.last = 0; }); await a.run(() => { S.marks['a1g3t0'] = { r: 9, done: true }; S.mtime = 5; return pull(); }); await w(500); const q = await a.st(); await a.shot('first'); const btn = await a.page.$('[data-act="keepboth"]');
      need('with no shared copy it still asks, with Combine both', q.status === 'conflict' && !!btn, q.status); if (btn) { await btn.click(); await w(1500); const e = R(); need('Combine both adds the two logs together', e[X(0)] === 9 && e[X(1)] === 6 && Object.keys(e).length > 10, Object.keys(e).length); } }),
    scene('random edits', async device => { const a = await device('phone'); const r = await a.run(() => { let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; }, cp = x => JSON.parse(JSON.stringify(x)), B = cp(S), ids = []; for (const x of B.music) for (const g of x.groups) { ids.push(g.id); for (const i of g.items) ids.push(i.id); } const pool = ids.slice(0, 40), bad = []; let asked = 0;
      const edit = (o, who) => { for (let n = 1 + rnd(12); n--;) { const id = pool[rnd(pool.length)], m = { ...(o.marks[id] || {}) }, k = rnd(8);
          if (k < 3) { m.r = 1 + rnd(20) / 2; m.rd = '2026-12-' + (10 + rnd(10)); m.done = true; } else if (k === 3) { delete m.r; delete m.rd; } else if (k === 4) m.ln = who + rnd(3); else if (k === 5) m.tg = [...new Set([...(m.tg || []), who + rnd(3)])]; else if (k === 6) m.ls = [...(m.ls || []), { d: who + rnd(9), r: 5, n: '' }]; else { o.shelves = [...(o.shelves || []), { id: who + n + rnd(999), n: 'x', ids: [id] }]; continue; }
          if (Object.keys(m).length) o.marks[id] = m; else delete o.marks[id]; } };
      for (let i = 0; i < 400; i++) { const l = cp(B), r = cp(B); edit(l, 'l'); edit(r, 'r'); l.mtime = 100 + rnd(2); r.mtime = 100 + rnd(2); const l0 = JSON.stringify(l), r0 = JSON.stringify(r), { o, clash } = syncMerge(B, l, r, {}), sw = syncMerge(B, r, l, {}), C = new Set(clash.map(c => c.id + '|' + c.p)); asked += clash.length ? 1 : 0;
        if (JSON.stringify(l) !== l0 || JSON.stringify(r) !== r0) bad.push([i, 'changed its input']); if (sw.clash.length !== clash.length) bad.push([i, 'not the same both ways']);
        for (const id of pool) { const b = B.marks[id] || {}, x = l.marks[id] || {}, y = r.marks[id] || {}, z = o.marks[id] || {}; if (C.has(id + '|r')) { if (z.r !== x.r && z.r !== y.r) bad.push([i, id, 'made-up score']); continue; }
          const cx = x.r !== b.r, cy = y.r !== b.r; if (cx && x.r && !y.ls === !b.ls && z.r !== x.r && !(cy && y.r === z.r)) bad.push([i, id, 'lost from here', b.r, x.r, y.r, z.r]); if (cy && y.r && z.r !== y.r && !(cx && x.r === z.r)) bad.push([i, id, 'lost from there', b.r, x.r, y.r, z.r]);
          if (cx && !x.r && !cy && JSON.stringify(y.ls) === JSON.stringify(b.ls) && z.r) bad.push([i, id, 'a cleared score came back']); for (const t of [...(x.tg || []), ...(y.tg || [])]) if (!(z.tg || []).includes(t)) bad.push([i, id, 'lost a tag']); if (!C.has(id + '|ln')) for (const q of [x, y]) if (q.ln && q.ln !== b.ln && z.ln !== q.ln) bad.push([i, id, 'lost a liner note']); }
        if ((o.shelves || []).length !== (l.shelves || []).length + (r.shelves || []).length) bad.push([i, 'lost a shelf']); }
      const one = cp(B); edit(one, 'z'); const only = syncMerge(B, B, one, {}); if (only.clash.length || !m3Eq(only.o.marks, one.marks)) bad.push('one-sided change not taken as is'); return { bad: bad.slice(0, 5), n: bad.length, asked }; });
      need('400 random pairs of edits: no score, tag, note or shelf lost, cleared stays cleared, same both ways', r.n === 0 && r.asked > 20, r); }),
  ]);
  return out;
}
// ONLY=tp: Test pressing (check this build), owner mode at phone size. The label shows with the right count, the card lists the checks,
// Show me on the singles-by-year check opens that artist and rings a year heading under the check bar, Works stamps it, saves it in the
// log and posts kind 'check' to the Suggest box, and the label hides under an open album. Pictures in out/tp-*.png with SHOTS=1.
async function tpShot(browser, base) {
  const out = { kind: 'tp', steps: {}, errors: [], fails: [], ok: [] };
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: !IS_WK, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'no-preference' });
  const lib = library(base), s = lib.music[2]; let n = 0;
  s.name = 'Singles Only'; s.groups = []; for (const [y, c] of [[2024, 2], [2025, 2]]) for (let i = 0; i < c; i++) { const gid = 'tpy' + (n++); s.groups.push({ id: gid, title: 'Single ' + gid, year: String(y), kind: 'Single', img: base + '/__art/c' + (n % 24) + '.jpg', items: [{ id: gid + 't0', title: 'Song ' + gid }] }); }
  await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
    localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); localStorage.setItem('playback_owner', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
  const posts = [];
  await ctx.route('**/*', r => { const u = r.request().url();
    if (/workers\.dev\/bug$/.test(u) && r.request().method() === 'POST') { try { posts.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
  const page = await ctx.newPage(); page.on('pageerror', e => out.errors.push(String(e.message).slice(0, 160)));
  const need = (name, c, info) => (c ? out.ok : out.fails).push(name + (c || info === undefined ? '' : ' (' + JSON.stringify(info) + ')'));
  const shot = async nm => { if (process.env.SHOTS) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, 'tp-' + nm + '.png') }); } };
  await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 });
  const want = await page.evaluate(() => tpItems().length);
  const pill = await page.waitForSelector('.pbtp-pill.in', { timeout: 9000 }).then(() => page.evaluate(() => document.querySelector('.pbtp-pill').textContent)).catch(() => '');
  need('label shows with every check waiting', pill.includes(want + ' to check') && want >= 4, { pill, want });
  await shot('label');
  // 2026.12.21-a: never on top of something to tap: a button put under the label sends it to the other corner; with both corners taken it fades and lets taps through
  const dodge = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), P = () => document.querySelector('.pbtp-pill'), at = () => { const r = P().getBoundingClientRect(); return { l: r.left < innerWidth / 2, thru: P().classList.contains('thru') }; };
    const put = (side, y) => { const b = document.createElement('button'); b.className = 'bench-x'; b.style.cssText = 'position:fixed;z-index:5000;width:70px;height:70px;top:' + y + 'px;' + side + ':0'; document.body.appendChild(b); return b; };
    document.querySelectorAll('.bench-x').forEach(b => b.remove()); const y = P().getBoundingClientRect().top - 12, a0 = at(), one = put(a0.l ? 'left' : 'right', y); tpDodge(); await w(450); const a1 = at();
    const two = put(a0.l ? 'right' : 'left', y); tpDodge(); await w(450); const a2 = at(); one.remove(); two.remove(); tpDodge(); await w(450); return { a0, a1, a2 }; });
  need('the label steps off a button, and fades back when both corners are taken', dodge.a1.l !== dodge.a0.l && !dodge.a1.thru && dodge.a2.thru, dodge);
  await page.evaluate(() => document.querySelector('.pbtp-pill').classList.remove('thru'));
  await page.click('.pbtp-pill'); await page.waitForTimeout(700);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.pbtp-i')].map(i => i.dataset.id));
  need('card lists the checks', rows.length === want, rows);
  await shot('card');
  const gid = rows.find(r => r.startsWith('2026.12.13-c'));
  await page.click(`.pbtp-i[data-id="${gid}"] [data-tp="go"]`); await page.waitForTimeout(2600);
  const g = await page.evaluate(() => { const r = document.querySelector('.pbtp-ring'), d = document.querySelector('.pbtp-dock'), h = [...document.querySelectorAll('.hxera.loose .hxeh')].map(x => x.textContent.trim());
    const rb = r && r.getBoundingClientRect(), hb = document.querySelector('.hxera.loose .hxeh') && document.querySelector('.hxera.loose .hxeh').getBoundingClientRect();
    return { artist: (current() || {}).name, ring: !!r, near: !!(rb && hb && Math.abs(rb.top + 6 - hb.top) < 4), dock: d ? d.textContent.slice(0, 80) : '', card: !!document.querySelector('.pbtp'), heads: h }; });
  need('Show me opens the singles-only artist', g.artist === 'Singles Only', g);
  need('Show me rings the year heading and shows the check bar', g.ring && g.near && /Checking/.test(g.dock) && !g.card, g);
  await shot('showme');
  await page.click('.pbtp-dock [data-tp="ok"]'); await page.waitForTimeout(900);
  const a = await page.evaluate(id => ({ saved: (S.chk || {})[id], stamp: (document.querySelector('.pbtp-dock .pbtp-st') || {}).textContent, next: !!document.querySelector('.pbtp-dock [data-tp="next"]'), ring: !!document.querySelector('.pbtp-ring.in') }), gid);
  need('Works stamps it Passed and offers the next one', a.saved === 'ok' && a.stamp === 'Passed' && a.next && !a.ring, a);
  await shot('passed');
  await page.waitForTimeout(800);
  need('the answer goes to the Suggest box as a check', posts.some(p => p.kind === 'check' && p.build === '2026.12.13-c' && /^Works · 2026\.12\.13-c#1/.test(p.note)), posts.map(p => [p.kind, p.note && p.note.slice(0, 40)]));
  await page.click('.pbtp-dock [data-tp="later"]'); await page.waitForTimeout(1200);
  const left = await page.evaluate(() => document.querySelector('.pbtp-pill') ? document.querySelector('.pbtp-pill').textContent : '');
  need('the label counts one fewer', left.includes((want - 1) + ' to check'), left);
  await page.click('.pbtp-pill'); await page.waitForTimeout(600);
  const rid = await page.evaluate(() => document.querySelector('.pbtp-i').dataset.id);
  await page.click('.pbtp-i [data-tp="bad"]'); await page.fill('.pbtp-i.bad textarea', 'bench note'); await page.click('.pbtp-i.bad [data-tp="send"]'); await page.waitForTimeout(300);
  const st = await page.evaluate(() => (document.querySelector('.pbtp-i .pbtp-st') || {}).textContent);
  await shot('flagged'); await page.waitForTimeout(1500);
  need('Broken from the card stamps Flagged and sends the note', st === 'Flagged' && posts.some(p => /^Broken · /.test(p.note || '') && /bench note/.test(p.note)), { st, n: posts.length });
  const gone = await page.evaluate(id => !document.querySelector(`.pbtp-i[data-id="${id}"]`), rid);
  need('an answered check leaves the card', gone);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  await page.evaluate(() => tpAct('sel', S.music[0].id)); await page.waitForTimeout(2500);
  const t = await page.$('.hxsl[data-g]'); if (t) { await t.click(); await page.waitForTimeout(3500); }
  const hid = await page.evaluate(() => ({ gfsh: document.documentElement.classList.contains('gfsh'), alb: !!UI.alb, vis: (() => { const p = document.querySelector('.pbtp-pill'); return !!(p && p.getBoundingClientRect().width && getComputedStyle(p).display !== 'none'); })() }));
  need('the label stays off an open album', hid.alb && !hid.vis, hid);
  await ctx.close();
  return out;
}
async function stress(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: !IS_WK, hasTouch: true, serviceWorkers: 'block' });
  const lib = library(base);
  await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
    localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]);
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e.message).slice(0, 160)));
  let crashed = ''; page.on('crash', () => { crashed = 'page crashed'; });
  const fails = [], done = [];
  try {
    await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 }); await page.waitForTimeout(1200);
    const tap = async sel => { if (crashed) throw new Error(crashed); const f = await page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; }, sel); await settle(page); return f; };
    for (let i = 0; i < 4; i++) for (const g of ['a0g7', 'a0g6']) {
      if (!(await tap(`.hxsl[data-g="${g}"]`))) { fails.push('no tile ' + g); continue; }
      if (g === 'a0g7') { const sw = await tap(`.group.sleeve.gf [data-act="dxsel"][data-v="${i % 2 ? 0 : 1}"]`); if (sw) done.push('edition ' + (i % 2 ? 'standard' : 'deluxe')); await page.waitForTimeout(400); }
      await tap('.group.sleeve.gf [data-act="gfclose"]'); await page.waitForTimeout(300); done.push('open/close ' + g);
    }
  } catch (e) { fails.push((crashed || 'stopped') + ' after ' + (done[done.length - 1] || 'start') + (crashed ? '' : ': ' + String(e.message).split('\n')[0].slice(0, 120))); }
  await ctx.close().catch(() => {});
  return { kind: 'stress', sleeve: '-', steps: {}, errors, fails, ok: done };
}

function check(res) {
  const fails = [];
  for (const r of res) {
    if (r.err) fails.push(`${r.kind}: ${r.err}`);
    if (r.kind === 'stress') { for (const f of r.fails) fails.push('stress: ' + f); if (r.errors.length) fails.push(`stress: page errors: ${r.errors.join(' | ')}`); continue; }
    if (r.kind === 'tp') { for (const f of r.fails) fails.push('tp: ' + f); if (r.errors.length) fails.push(`tp: page errors: ${r.errors.join(' | ')}`); continue; }
    if (r.kind === 'sync') { for (const f of r.fails) fails.push('sync: ' + f); if (r.errors.length) fails.push(`sync: page errors: ${r.errors.join(' | ')}`); continue; }
    if (r.kind === 'flows') { for (const f of r.fails) fails.push('flows: ' + f); if (r.errors.length) fails.push(`flows: page errors: ${r.errors.join(' | ')}`); continue; }
    if (r.kind === 'albshot') { if (r.errors.length) fails.push(`albshot: page errors: ${r.errors.join(' | ')}`); continue; }
    if (r.kind === 'desk') { if (r.errors.length) fails.push(`desk: page errors: ${r.errors.join(' | ')}`); continue; }
    if (r.kind === 'pages') { if (r.errors.length) fails.push(`pages: page errors: ${r.errors.join(' | ')}`); continue; }
    for (const k of ['rate:card', 'rate:set', 'rate:done']) { const s = r.steps[k]; if (!s) continue;
      if (s.err) fails.push(`${r.kind} ${k}: ${s.err}`);
      if (s.renders > BUDGET.rateRenders) fails.push(`${r.kind} ${k}: ${s.renders} full render() (budget ${BUDGET.rateRenders})`);
      if (!IS_WK && s.tap > BUDGET.tapMs) fails.push(`${r.kind} ${k}: tap ${s.tap} ms (budget ${BUDGET.tapMs})`); }
    const c = r.steps.close; if (c && !IS_WK && c.block > BUDGET.closeMs) fails.push(`${r.kind} close: ${c.block} ms block (budget ${BUDGET.closeMs})`);
    const o = r.steps.open; if (o && r.kind !== 'safe' && o.layersMB > BUDGET.layersMB) fails.push(`${r.kind} open: ~${o.layersMB} MB layers (budget ${BUDGET.layersMB})`);
    if (r.errors.length) fails.push(`${r.kind}: page errors: ${r.errors.join(' | ')}`);
  }
  return fails;
}

// Static checks on index.html, before any browser: things that have crashed the iPhone before.
function lint() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), out = [];
  const css = html.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g))
    if (/(^|[;{\s])(-webkit-)?(backdrop-)?filter\s*:\s*[^;}]*blur\(/.test(m[2])) out.push(`@keyframes ${m[1]} animates a blur (crashed WebKit on the 7-inch, Nov 28)`);
  { const t = html.slice(html.indexOf('const TPGO={'), html.indexOf('function tpScr(')); for (const g of new Set([...html.matchAll(/,go:'(\w+)'/g)].map(m => m[1]))) if (!new RegExp('^  ' + g + '\\(', 'm').test(t)) out.push(`a Test pressing check uses go:'${g}', which TPGO doesn't have (Show me would do nothing)`); }
  for (const m of html.matchAll(/\.animate\(\s*\[[^\]]*filter\s*:\s*['"][^'"]*blur/g)) out.push('a script animation animates a blur: ' + m[0].slice(0, 80));
  return out;
}
const LINT = lint();

// ONLY=walk (info only): every main page settled at phone and computer size, into out/walk-<size>-<page>.png, with what looks off on each:
// sideways scroll, buttons under 32 px on the phone, buttons whose middle is covered by something else, text cut off without an ellipsis, words too close in color to what is behind them.
// WALK='library,stats' picks pages, WALKW='430' sizes, WALKFULL=1 whole-page pictures, WALKX='name=js;;name=js' adds pages of your own, WALKDARK=1 dark mode, WALKNOW='2027-01-01T10:00' another day, WALKWAIT=ms waits longer before each picture (WebKit).
async function walk(browser, base) {
  const lib = library(base), errors = [];
  let P = [['artist', "UI.view=null;UI.libOpen=false"], ['library', "UI.view=null;UI.libOpen=true;UI.libAnim=true"], ['library-mid', "UI.view=null;UI.libOpen=true", "lxScroller().scrollTop=230"], ['week', "UI.libOpen=false;UI.view='week';UI.wkOff=0"],
    ...['log', 'year', 'shelves', 'crates', 'insights'].map(h => ['h-' + h, `UI.view='history';UI.hp='${h}'`]), ['stats', "UI.view='stats'"], ['settings', "UI.view='settings'"], ['account', "UI.view='account'"], ['collection', "UI.view='collection'"], ['collection-full', "UI.view='collection';S.collection=[['Album 1','Bench Artist 1','red'],['Album 2','Bench Artist 1','blue marble'],['A very long album title that needs two lines','Bench Artist 2','','1'],['Album 3','Bench Artist 3','clear'],['Album 4','Bench Artist 4','gold splatter']].map((r,i)=>({id:'v'+i,title:r[0],artist:r[1],color:r[2],wish:!!r[3],year:String(2010+i),fmt:'LP',label:'Bench Records',catno:'BR-'+i,country:'US',paid:'25',added:i+1,media:'Near Mint (NM or M-)',cover:S.music[i%S.music.length].groups[0].img}))"], ['collection-open', "UI.view='collection';UI.colOpen='v3'", "document.querySelector('.rec-detail')?.scrollIntoView({block:'center'})"], ['screen', "UI.view=null;UI.tab='screen'"]];
  // things that open over a page: button by button, the way a tap gets there
  const T = sel => `document.querySelector(${JSON.stringify(sel)})?.click()`, home = 'UI.view=null;UI.alb=null;UI.libOpen=false';
  P.push(['search', home, `sqOpen();document.getElementById('sqq').value='bench';document.getElementById('sqq').dispatchEvent(new Event('input'))`], ['listen-list', home, T('[data-act="llopen"]')], ['details', home, T('.hxact [aria-expanded]')],
    ['album', home, T('.hxsl[data-g="a0g3"]')], ['album-unheard', home, T('.hxsl[data-g="a0g5"]')]);
  if (process.env.WALKX) P = P.concat(process.env.WALKX.split(';;').map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  if (process.env.WALK) P = P.filter(p => process.env.WALK.split(',').includes(p[0]));
  await Promise.all((process.env.WALKW || '430,1440').split(',').map(async w => { w = +w; const ph = w < 760;
    const ctx = await browser.newContext({ viewport: { width: w, height: ph ? 932 : 900 }, deviceScaleFactor: ph ? 2 : 1, isMobile: ph && !IS_WK, hasTouch: ph, serviceWorkers: 'block', colorScheme: process.env.WALKDARK ? 'dark' : 'light' });
    await ctx.addInitScript(([st, sel]) => { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.clear();
      localStorage.setItem('playback_v1', st); localStorage.setItem('playback_v1_tab', 'music'); localStorage.setItem('playback_v1_sel_music', sel); localStorage.setItem('playback_v1_tour', '1'); }, [JSON.stringify(lib), lib.music[0].id]); await ctx.addInitScript(() => { window.PB_OWNER = 1; });
    await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(w + ': ' + String(e.message).slice(0, 160)));
    if (process.env.WALKNOW) await page.clock.setFixedTime(new Date(process.env.WALKNOW));
    await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 }); await page.waitForTimeout(1500);
    for (let [name, js, after] of P) {
      const over = js.startsWith('UI.view=null;UI.alb=null;UI.libOpen=false'); if (over) { await page.goto(base + '/index.html', { waitUntil: 'load' }); await page.waitForSelector('.hxsl[data-g]', { timeout: 20000 }); await page.waitForTimeout(700); }   // each overlay starts from a fresh page
      await page.evaluate(js => { window.PB_OWNER = 1; UI.tab = 'music'; (0, eval)(js); render(); scrollTo(0, 0); }, js); await page.waitForTimeout(1600 + (+process.env.WALKWAIT || 0));
      if (after) { await page.evaluate(after); await page.waitForTimeout((/album/.test(name) ? 2600 : 900) + (+process.env.WALKWAIT || 0)); }
      await page.screenshot({ path: path.join(OUT, `walk-${w}-${name}.png`), fullPage: !!process.env.WALKFULL });
      const odd = await page.evaluate(([ph, over]) => { const o = new Set(), id = e => (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className).split(' ').filter(Boolean).slice(0, 2).join('.') + ' "' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 28) + '"';
        if (document.scrollingElement.scrollWidth > innerWidth + 1) o.add('sideways ' + document.scrollingElement.scrollWidth);
        const root = document.querySelector('#lx') || document;
        for (const b of root.querySelectorAll('button,a[href],input,select,[role=button]')) { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); if (!r.width || b.closest('details:not([open])') && b.tagName !== 'SUMMARY' || cs.visibility === 'hidden' || +cs.opacity === 0 || cs.pointerEvents === 'none') continue;
          if (ph && (r.height < 32 || r.width < 32) && !b.closest('label')) { const af = ['::before', '::after'].some(p => { const c = getComputedStyle(b, p); return c.content !== 'none' && c.position === 'absolute' && (parseFloat(c.height) >= 32); }); if (!af) o.add('small ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + id(b)); }
          const x = r.left + r.width / 2, y = r.top + r.height / 2; if (!over && x > 0 && x < innerWidth && y > 90 && y < innerHeight - 90) { const t = document.elementFromPoint(x, y); if (t && !b.contains(t) && !t.contains(b)) o.add('covered ' + id(b) + ' by ' + id(t)); } }
        for (const e of root.querySelectorAll('span,b,p,h1,h2,h3,h4,small,em')) { if (e.children.length || !e.textContent.trim()) continue; const cs = getComputedStyle(e); if (/hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && e.clientWidth > 4 && e.scrollWidth > e.clientWidth + 2) o.add('cut ' + id(e)); }
        // contrast: the text's color against the nearest solid background behind it (the color pages count as dark); under 2.6 to 1 is called faint
        const rgb = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const v = /^color\(/.test(c) ? m.slice(-4).map((x, i) => i < 3 ? x * 255 : +x) : m.map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 && !/^color\(/.test(c) ? v[3] : 1 }; };
        const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
        const colorPage = !!document.querySelector('.pv,.hero.hx,#lx');
        for (const e of root.querySelectorAll('button,a,span,b,p,h1,h2,h3,h4,label,li,summary,td,th')) { if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
          const cs = getComputedStyle(e), c = /^rgb/.test(cs.color) && rgb(cs.color); if (!c || c.a < .3 || cs.visibility === 'hidden') continue; let bg = null, img = false, off = false;
          for (let n = e; n && n !== document.documentElement; n = n.parentElement) { if (n.matches('.pv,.sheet,#lx,.top,#app,.hero,.hx')) break; const s = getComputedStyle(n); if (+s.opacity < .3) off = true; if (s.backgroundImage !== 'none') { img = true; break; } const b = /^rgb/.test(s.backgroundColor) && rgb(s.backgroundColor); if (b && b.a > .5) { bg = b; break; } }
          if (img || off || e.closest('.tabs,.sx-bar')) continue; if (!bg) { if (!colorPage) continue; bg = { r: 40, g: 48, b: 44 }; } const L1 = lum(c), L2 = lum(bg), k = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05); if (k < 2.6) o.add('faint ' + k.toFixed(1) + ' ' + id(e)); }
        return [...o]; }, [ph, over]);
      if (odd.length) console.log('  WALK ' + w + ' ' + name + ': ' + odd.slice(0, 14).join(' | ') + (odd.length > 14 ? ' … +' + (odd.length - 14) : '')); }
    await ctx.close(); }));
  return { kind: 'walk', steps: {}, errors };
}

const srv = await serve();
const base = 'http://127.0.0.1:' + srv.address().port;
const browser = await ENGINE.launch(IS_WK ? (process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {}) : { executablePath: CHROME, args: ['--enable-gpu-benchmarking', '--disable-background-timer-throttling'] });
try {
  await makeCovers(browser);
  const kinds = ONLY ? [ONLY] : ['flows', 'sync', 'tp', 'stress', 'album', 'single', 'safe', 'pages'];
  const res = [];
  for (const k of kinds) res.push(await scenario(browser, base, k));
  // Tap times jitter on this machine (±15–60 ms some nights): a sleeve kind whose only misses are tap/close timings gets one
  // re-run, and each step keeps its better time (CLAUDE.md: a tap just over gets one re-run before it counts). NORERUN=1: off.
  if (!IS_WK && !process.env.NORERUN) { const over = new Set(check(res).filter(f => /: (tap [\d.]+ ms|[\d.]+ ms block)/.test(f)).map(f => f.split(' ')[0]));
    for (const k of ['album', 'single', 'safe']) if (over.has(k)) { const i = res.findIndex(r => r.kind === k); if (i < 0) continue; const r2 = await scenario(browser, base, k);
      for (const [n, st] of Object.entries(r2.steps || {})) { const a = res[i].steps[n]; if (a && st) { a.tap = Math.min(a.tap, st.tap); a.block = Math.min(a.block, st.block); } }
      res[i].errors = res[i].errors.concat(r2.errors || []); console.log(`  (re-ran ${k}: a timing was over; each step keeps its better time)`); } }
  const fails = [...LINT.map(x => 'lint: ' + x), ...check(res)];
  const build = BUILD;
  if (process.env.JSON) console.log(JSON.stringify({ build, budget: BUDGET, res, fails }, null, 1));
  else {
    console.log(`Playback bench · build ${build} · ${IS_WK ? 'WebKit (no CPU throttle)' : 'Chrome 4x CPU'} · 430x932 @3x · best of ${RUNS}`);
    for (const r of res) {
      if (r.kind === 'albshot') { console.log('\nALBSHOT (info only; pictures in out/albshot-*.png)'); for (const z of r.sizes) console.log(`  ${z.tag.padEnd(6)} details side ${z.side}px tall, scrolls ${z.h}px in a ${z.view}px window, ${z.shots} shots`); continue; }
      if (r.kind === 'desk') { console.log('\nDESK (laptop sizes, info only; the DESK lines above have the detail)'); for (const z of r.sizes) console.log(`  ${z.tag.padEnd(16)} start ${z.start} ms · at rest ${z.rest.endless} endless anims, worst frame ${z.rest.worst} ms, ~${z.restMB} MB · scroll p95 ${z.scroll.p95} ms worst ${z.scroll.worst} ms (${z.scroll.over50} over 50) · hover worst ${z.hover.worst} ms · open ${z.open?.block} ms ~${z.open?.MB} MB · close ${z.close?.block} ms · side ${z.layout.sideScroll}`); continue; }
      if (r.kind === 'stress') { console.log(`\nSTRESS  ${r.ok.length} steps (Deluxe and features albums opened, switched and closed 4 times)${r.fails.length ? ', FAILED' : ''}`); for (const f of r.fails) console.log('  x ' + f); continue; }
    if (r.kind === 'sync') { console.log(`\nSYNC  ${r.ok.length} passed${r.fails.length ? ', ' + r.fails.length + ' FAILED' : ''}`); for (const f of r.fails) console.log('  x ' + f); continue; }
    if (r.kind === 'tp') { console.log(`\nTEST PRESSING  ${r.ok.length} passed${r.fails.length ? ', ' + r.fails.length + ' FAILED' : ''}`); for (const f of r.fails) console.log('  x ' + f); continue; }
    if (r.kind === 'flows') { console.log(`\nFLOWS  ${r.ok.length} passed${r.fails.length ? ', ' + r.fails.length + ' FAILED' : ''}`); for (const f of r.fails) console.log('  x ' + f); if (process.env.OKS) for (const f of r.ok) console.log('  ok ' + f.slice(0, 110)); continue; }
      console.log(`\n${r.kind.toUpperCase()}  (sleeve patchers: ${r.sleeve})`);
      for (const [k, s] of Object.entries(r.steps)) console.log(`  ${k.padEnd(10)}${process.env.TASKS && s.tasks ? " tasks " + JSON.stringify(s.tasks) : ""} tap ${String(s.tap).padStart(6)} ms  block ${String(s.block).padStart(6)} ms  renders ${s.renders} (${s.renderMs} ms)  worst frame ${s.worstFrame} ms${s.layersMB ? `  layers ~${s.layersMB} MB` : ''}${s.lateMB ? ` (after 1.3 s ~${s.lateMB})` : ''}${s.spin ? `  label ${s.spin.turning ? 'turning ' + s.spin.rot : 'still'}${s.spin.old ? ', old score riding out' : ''}` : ''}${s.err ? '  ERR ' + s.err : ''}`);
      if (process.env.WHY) for (const [k, s] of Object.entries(r.steps)) for (const w of (s.why || [])) console.log(`    full redraw under the open album in ${k}: ${w}`);
    }
    console.log(fails.length ? `\nOVER BUDGET (do not push):\n  - ${fails.join('\n  - ')}` : '\nAll budgets met.');
  }
  process.exitCode = fails.length ? 1 : 0;
} finally { await browser.close(); srv.close(); }
