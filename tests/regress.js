// Regression tests for bugs found in review. Run: NODE_PATH=<dir with playwright> node tests/regress.js
const { chromium } = require('playwright');
const path = require('path'), http = require('http'), fs = require('fs');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const fails = [];
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails.push(msg); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'allow' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(base); await p.waitForTimeout(500);

  // 1. nothing may change after the result is decided; a turn must not end while debris still moves
  const r1 = await p.evaluate(() => {
    let lateChange = 0, earlyLoss = 0, n = 0;
    for (const L of WF.Levels.CAMPAIGN.slice(0, 18)) for (let k = 0; k < 8; k++) {
      const g = new WF.Game(L, {}); let seed = k * 977 + L.index * 31 + L.world * 7;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      let steps = 0, frozen = null;
      while (steps++ < 60 * 100) {
        if (g.bird) { const pull = 70 + rnd() * 55, a = (10 + rnd() * 60) / 57.3; g.startDrag(WF.C.SLING_X, WF.C.SLING_Y); g.moveDrag(WF.C.SLING_X - pull * Math.cos(a), WF.C.SLING_Y + pull * Math.sin(a)); g.release(); }
        g.step(1 / 60);
        if (g.ended && !frozen) { frozen = { s: g.score, e: g.enemies.length, won: g.result.won }; if (!g.result.won && (g.blocks.some(b => !b.sleeping && !b.fixed) && g.shotTimer < 7)) earlyLoss++; }
        if (frozen && steps % 7 === 0) { if (g.score !== frozen.s || g.enemies.length !== frozen.e) lateChange++; }
        if (frozen && steps > 60 * 100) break;
        if (frozen) { for (let i = 0; i < 120; i++) g.step(1 / 60); if (g.score !== frozen.s || g.enemies.length !== frozen.e) lateChange++; break; }
      }
      n++;
    }
    return { n, lateChange, earlyLoss };
  });
  check(r1.lateChange === 0, `score and developers freeze once the result is decided (${r1.n} games)`);
  check(r1.earlyLoss === 0, 'a loss is never declared while blocks are still moving');

  // 2. steep pull: every animal keeps its special after a very steep launch
  const r2 = await p.evaluate(() => {
    const bad = [];
    for (const kind of WF.ANIMAL_ORDER) {
      const g = new WF.Game(WF.Levels.CAMPAIGN[0], {}); g.queue = [kind]; g.loadNext();
      g.startDrag(WF.C.SLING_X, WF.C.SLING_Y); g.moveDrag(WF.C.SLING_X - 60, WF.C.SLING_Y + 108); g.release();
      g.step(1 / 60); g.step(1 / 60);
      const p0 = g.projectiles[0];
      if (!p0 || p0.vy >= 0 || p0.spent || !g.flying()) bad.push(kind + ' (vy ' + (p0 && Math.round(p0.vy)) + ', spent ' + (p0 && p0.spent) + ')');
      else { g.tap(); if (!p0.abilityUsed) bad.push(kind + ' special did not fire'); }
    }
    return bad;
  });
  check(r2.length === 0, 'steep pull keeps flight and special for all six animals ' + r2.join(', '));

  // 3. progress: saved the instant the win is decided, not when the result screen appears
  await p.evaluate(() => { localStorage.clear(); });
  await p.reload(); await p.waitForTimeout(400);
  await p.evaluate(() => {
    WF.App.startLevel(WF.Levels.CAMPAIGN[0]);
    const g = WF.App.game; g.enemies.forEach(e => { e.hp = 0; });
    g.enemies.length = 0; // every developer gone: the game decides the win on its next steps
  });
  await p.waitForFunction(() => WF.App.game.ended, null, { timeout: 8000 });
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('wild_fury_save_v2')));
  check((saved.stars['1-1'] || 0) >= 1, 'win is on disk as soon as it is decided (before the result screen)');

  // 3b. a stale tab changing settings must not erase stars
  const p2 = await ctx.newPage(); await p2.goto(base); await p2.waitForTimeout(300);
  await p.evaluate(() => { WF.Save.data.stars['1-2'] = 3; WF.Save.data.best['1-2'] = 9000; WF.Save.write(); });
  await p2.evaluate(() => { WF.Save.data.settings.music = false; WF.Save.writeSettings(); WF.Save.write(); });
  const after = await p.evaluate(() => JSON.parse(localStorage.getItem('wild_fury_save_v2')));
  check(after.stars['1-2'] === 3, 'a stale tab changing settings or saving does not wipe stars earned elsewhere');
  const settings = await p.evaluate(() => JSON.parse(localStorage.getItem('wild_fury_settings_v1')));
  check(settings.music === false, 'settings are stored separately from progress');
  // erase in one tab must not come back from a stale tab
  await p.evaluate(() => WF.Save.reset());
  await p2.evaluate(() => { WF.Save.data.stars['1-1'] = 3; WF.Save.write(); });
  const wiped = await p.evaluate(() => { WF.Save.load(); return Object.keys(WF.Save.data.stars).length; });
  check(wiped === 0, 'erased progress is not resurrected by a stale tab');
  await p2.close();

  // 3c. endless and daily bookkeeping
  const r3 = await p.evaluate(() => {
    WF.Save.reset();
    const skip = WF.Levels.endlessSite(1, null); WF.Save.record(skip, { won: false, stars: 0, score: 0 });
    const w = WF.Levels.endlessSite(3, null); WF.Save.record(w, { won: true, stars: 2, score: 5000 });
    const out = { cleared: WF.Save.endlessCleared() };
    for (let i = 0; i < 70; i++) { const d = new Date(); d.setUTCDate(d.getUTCDate() - i); WF.Save.data.daily[WF.Levels.dailyKey(d)] = { score: 1, stars: 1 }; }
    WF.Save.write(); out.streak = WF.Save.dailyStreak(); return out;
  });
  check(r3.cleared === 1, 'endless "cleared" counts sites actually won, not skipped ones');
  check(r3.streak === 70, 'daily streak is not capped at 60 (got ' + r3.streak + ')');

  // 4. service worker: only our own caches may be deleted
  await p.evaluate(async () => { // simulate a fresh install: no worker yet, a sibling game's cache and an old Wild Fury cache on the same origin
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    await caches.open('other-game-v1').then(c => c.put('/x', new Response('keep')));
    await caches.open('wild-fury-v0').then(c => c.put('/y', new Response('old')));
  });
  await p.reload(); await p.waitForTimeout(1500);
  await p.reload(); await p.waitForTimeout(1500);
  const names = await p.evaluate(() => caches.keys());
  check(names.includes('other-game-v1'), 'another game\'s cache survives installation (' + names.join(', ') + ')');
  check(!names.includes('wild-fury-v0'), 'old Wild Fury caches are removed');
  check(names.some(n => /^wild-fury-v\d+$/.test(n)), 'current Wild Fury cache exists');
  await ctx.setOffline(true);
  await p.reload(); await p.waitForTimeout(600);
  check(await p.isVisible('#screen-title'), 'game loads offline');
  await ctx.setOffline(false);

  // 5. daily determinism: identical inputs give identical results
  const r5 = await p.evaluate(() => {
    const L = WF.Levels.dailySite(new Date(Date.UTC(2026, 11, 7))); const scores = [];
    for (let k = 0; k < 6; k++) {
      const g = new WF.Game(L, {}); let steps = 0, at = -1, t = 0;
      while (!g.ended && steps++ < 60 * 90) {
        if (g.bird) { g.startDrag(WF.C.SLING_X, WF.C.SLING_Y); g.moveDrag(WF.C.SLING_X - 95, WF.C.SLING_Y + 60); g.release(); at = 0.9; t = 0; }
        g.step(1 / 60); t += 1 / 60; if (at > 0 && t >= at) { g.tap(); at = -1; }
      }
      scores.push(g.score);
    }
    return scores;
  });
  check(new Set(r5).size === 1, 'daily board: identical shots give identical scores (' + r5.join(',') + ')');

  // 6. star targets can always be reached on generated levels
  const r6 = await p.evaluate(() => {
    const bad = []; const all = [];
    for (let n = 1; n <= 120; n++) all.push(WF.Levels.endlessSite(n, null));
    for (let d = 0; d < 400; d++) all.push(WF.Levels.dailySite(new Date(Date.UTC(2026, 0, 1 + d))));
    all.forEach(L => { const c = WF.Levels.scoreCeiling(L.blocks, L.enemies, L.ammo.length); if (L.stars[2] > c * 0.75) bad.push(L.id); });
    return { n: all.length, bad: bad.slice(0, 5) };
  });
  check(r6.bad.length === 0, `three stars is below the score ceiling on ${r6.n} generated levels ` + r6.bad.join(','));

  // 7. rotating a phone mid-turn pauses and offers a way out
  const ph = await br.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const q = await ph.newPage(); await q.goto(base); await q.waitForTimeout(300);
  await q.tap('#btn-play'); await q.tap('#world-grid .card >> nth=0'); await q.tap('#level-grid .card >> nth=0'); await q.waitForTimeout(300);
  await q.evaluate(() => { const g = WF.App.game; g.startDrag(WF.C.SLING_X, WF.C.SLING_Y); g.moveDrag(WF.C.SLING_X - 90, WF.C.SLING_Y + 40); g.release(); });
  await q.waitForTimeout(150);
  const t0 = await q.evaluate(() => WF.App.game.time);
  await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(500);
  const t1 = await q.evaluate(() => WF.App.game.time); await q.waitForTimeout(500);
  const t2 = await q.evaluate(() => WF.App.game.time);
  check(await q.isVisible('#rotate') && t2 === t1 && t1 - t0 < 0.5, 'rotating to portrait pauses the turn');
  await q.setViewportSize({ width: 844, height: 390 }); await q.waitForTimeout(400);
  check(!(await q.isVisible('#rotate')) && await q.isVisible('#overlay-pause'), 'rotating back shows the pause menu to resume');
  await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(300);
  await q.tap('#btn-rotate-exit'); await q.waitForTimeout(300);
  check(await q.evaluate(() => WF.App.mode === 'menu'), 'rotate prompt has a Leave site button');

  check(errs.length === 0, 'no page errors: ' + errs.join(' | '));
  await br.close(); server.close();
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
