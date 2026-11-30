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


  // 8. material identity: damage of the FIRST hit at full pull. Only turtle and grizzly one-shot concrete, only grizzly one-shots steel.
  const r8 = await p.evaluate(() => {
    const out = {};
    for (const kind of WF.ANIMAL_ORDER) for (const mat of ['wood', 'glass', 'concrete', 'steel']) {
      const g = new WF.Game({ id: 't', blocks: [{ x: 900, y: 560, w: 24, h: 80, mat }], enemies: [{ x: 1600, y: 560, kind: 'surveyor' }], ammo: [kind], stars: [1, 2, 3] }, {});
      g.wakeAll(); const b = g.blocks[0]; g.launch(1, 0);
      const pr = g.projectiles[0]; pr.x = 700; pr.y = 560; pr.vx = 1125; pr.vy = 0; pr.spent = false;
      let hit = 0;
      for (let i = 0; i < 60 && !hit; i++) { pr.vy = Math.min(pr.vy, 0); const before = b.hp; g.step(1 / 60); if (b.hp < before) hit = before - b.hp; }
      (out[kind] = out[kind] || {})[mat] = hit;
    }
    return out;
  });
  const HP = { wood: 70, glass: 36, concrete: 145, steel: 230 };
  const brk = (k, m) => r8[k][m] >= HP[m];
  const all = m => Object.keys(r8).every(k => brk(k, m));
  check(all('glass') && all('wood'), 'every animal breaks wood and glass in one full-pull hit');
  check(!brk('beaver', 'concrete') && !brk('falcon', 'concrete') && !brk('porcupine', 'concrete') && !brk('skunk', 'concrete') && brk('turtle', 'concrete') && brk('grizzly', 'concrete'), 'only the turtle and grizzly one-shot concrete');
  check(!brk('turtle', 'steel') && brk('grizzly', 'steel') && !brk('beaver', 'steel') && !brk('falcon', 'steel') && !brk('porcupine', 'steel') && !brk('skunk', 'steel'), 'only the grizzly one-shots steel');

  // 9. look-ahead copies must not disturb the real game's randomness; the CEO cannot be one-shot
  const r9 = await p.evaluate(() => {
    const L = WF.Levels.CAMPAIGN[10]; const g = new WF.Game(L, {}); const a = g.clone(); a.rand(); a.rand();
    const g2 = new WF.Game(L, {}); const same = g.rand() === g2.rand();
    const maxHit = WF.WILDLIFE.grizzly.mass * 1125 * WF.C.ENEMY_DMG;
    return { same, maxHit, ceo: WF.ENEMIES.ceo.hp };
  });
  check(r9.same, 'cloning a game does not advance the original\'s random numbers');
  check(r9.maxHit < r9.ceo, 'no single animal one-shots the CEO (' + Math.round(r9.maxHit) + ' < ' + r9.ceo + ')');

  // 10. a hard hit on a sleeping block carries through (collapses do not stall)
  const r10 = await p.evaluate(() => {
    const g = new WF.Game({ id: 's', blocks: [{ x: 900, y: 540, w: 24, h: 120, mat: 'wood' }, { x: 840, y: 540, w: 24, h: 120, mat: 'wood' }], enemies: [{ x: 1500, y: 560, kind: 'surveyor' }], ammo: ['beaver'], stars: [1, 2, 3] }, {});
    const hit = g.blocks[1], sleeper = g.blocks[0]; hit.sleeping = false; hit.vx = 400; // sleeper stays asleep until contact
    for (let i = 0; i < 40; i++) g.step(1 / 60);
    return { sleeperMoved: Math.abs(sleeper.x - 900) + Math.abs(sleeper.angle) * 100 };
  });
  check(r10.sleeperMoved > 2, 'a sleeping block hit by a moving one moves (' + r10.sleeperMoved.toFixed(1) + ')');

  // 11. falcon keeps its direction, skunk is spent, quills pierce per block
  const r11 = await p.evaluate(() => {
    const mk = kind => { const g = new WF.Game(WF.Levels.CAMPAIGN[0], {}); g.queue = [kind]; g.loadNext(); g.launch(50, -50); return g; };
    const f = mk('falcon'); f.projectiles[0].vx = -300; f.tap();
    const s = mk('skunk'); s.projectiles[0].vx = 600; s.projectiles[0].vy = -100; s.tap();
    const q = new WF.Game({ id: 'q', blocks: [{ x: 700, y: 520, w: 20, h: 100, mat: 'wood' }, { x: 760, y: 520, w: 20, h: 100, mat: 'wood' }, { x: 820, y: 520, w: 20, h: 100, mat: 'wood' }], enemies: [{ x: 1500, y: 560, kind: 'surveyor' }], ammo: ['porcupine'], stars: [1, 2, 3] }, {});
    q.projectiles.push({ kind: 'porcupine', x: 650, y: 520, vx: 700, vy: 0, radius: 8, mass: 1.05, age: 0, rot: 0, isQuill: true, abilityUsed: true, spent: false, pierceLeft: 2 });
    let passed = 0; for (let i = 0; i < 40; i++) { q.step(1 / 60); }
    const hpGone = 3 - q.blocks.length + q.blocks.filter(b => b.hp <= 25).length;
    const f2 = mk('falcon'); f2.projectiles[0].vx = 60; f2.tap();
    return { fvx: f.projectiles[0].vx, svx: s.projectiles[0].vx, hpGone, left: q.blocks.length, fsteep: Math.abs(f2.projectiles[0].vx) };
  });
  check(r11.fvx < 0, 'falcon dive keeps its sideways direction (vx ' + Math.round(r11.fvx) + ')');
  check(r11.svx < 300, 'skunk is spent by its blast (vx ' + Math.round(r11.svx) + ')');
  check(r11.hpGone === 2 && r11.left === 1, `a quill cuts through exactly two planks and stops at the third (${r11.left} of 3 left)`);
  check(r11.fsteep >= 80 && r11.fsteep < 140, 'a falcon lobbed almost straight up dives almost straight down (sideways speed ' + Math.round(r11.fsteep) + ')');

  // 12. generated sites: materials match the lineup, bosses appear, daily fixed, ids replay
  const r12 = await p.evaluate(() => {
    const out = { badMat: 0, noBoss: 0, bosses: 0, dailyBad: 0, idOk: true, trim: null };
    const pools = [['beaver'], ['beaver', 'falcon'], ['beaver', 'falcon', 'porcupine'], ['beaver', 'falcon', 'porcupine', 'turtle']];
    for (let n = 1; n <= 80; n++) for (const pool of pools) {
      const L = WF.Levels.endlessSite(n, pool);
      const hasC = pool.includes('turtle') || pool.includes('grizzly'), hasS = pool.includes('grizzly');
      if (L.blocks.some(b => (b.mat === 'concrete' && !hasC) || (b.mat === 'steel' && !hasS))) out.badMat++;
    }
    for (let n = 5; n <= 200; n += 5) { const L = WF.Levels.endlessSite(n, null); out.bosses++; if (!L.enemies.some(e => e.kind === 'ceo')) out.noBoss++; }
    for (let d = 0; d < 120; d++) { const L = WF.Levels.dailySite(new Date(Date.UTC(2027, 0, 1 + d))); if (L.blocks.some(b => b.mat === 'steel') || L.ammo.some(a => !WF.Levels.DAILY_POOL.includes(a))) out.dailyBad++; }
    const id = 'D20261207', L1 = WF.Levels.getLevel(id), L2 = WF.Levels.dailySite(new Date(Date.UTC(2026, 11, 7)));
    out.idOk = L1.id === id && JSON.stringify(L1.blocks) === JSON.stringify(L2.blocks);
    out.trim = WF.Levels.trimAmmo(['porcupine', 'falcon', 'turtle', 'skunk', 'grizzly', 'skunk', 'grizzly'], 2).join(',');
    return out;
  });
  check(r12.badMat === 0, 'generated sites only use materials the lineup can answer');
  check(r12.noBoss === 0, `every scheduled boss site has a CEO (${r12.bosses} checked)`);
  check(r12.dailyBad === 0, 'daily sites use only the fixed four animals and no steel');
  check(r12.idOk, 'a daily id replays that day\'s site, not today\'s');
  check(r12.trim === 'porcupine,falcon,turtle,skunk,grizzly' || r12.trim === 'porcupine,falcon,turtle,skunk,grizzly,', 'ammo trimming removes repeats first and keeps every distinct animal (' + r12.trim + ')');

  // 13. unlocking an animal needs its site cleared, not just the card
  const r13 = await p.evaluate(() => {
    WF.Save.reset(); WF.Save.data.seenIntro.grizzly = true; WF.Save.data.seenIntro.turtle = true; WF.Save.write();
    const before = WF.Save.unlockedAnimals().join(',');
    const lvl = WF.Levels.CAMPAIGN.find(l => l.intro === 'turtle'); WF.Save.record(lvl, { won: true, stars: 1, score: 1000 });
    return { before, after: WF.Save.unlockedAnimals().join(','), daily: WF.Save.dailyUnlocked() };
  });
  check(r13.before === 'beaver' && r13.after.includes('turtle') && !r13.after.includes('grizzly'), 'animals unlock when their site is cleared (' + r13.after + ')');
  check(r13.daily, 'daily unlocks once site 3-1 is cleared');

  // 14. pausing mid-drag drops the drag; a resting finger does not block the ability
  const r14 = await p.evaluate(() => {
    WF.App.startLevel(WF.Levels.CAMPAIGN[0]); const g = WF.App.game;
    g.startDrag(WF.C.SLING_X, WF.C.SLING_Y); g.moveDrag(WF.C.SLING_X - 80, WF.C.SLING_Y + 30);
    return { dragging: g.dragging };
  });
  await p.keyboard.press('KeyP'); await p.waitForTimeout(100);
  const r14b = await p.evaluate(() => ({ dragging: WF.App.game.dragging, shots: WF.App.game.shotsFired }));
  await p.keyboard.press('KeyP'); await p.waitForTimeout(100);
  check(r14.dragging && !r14b.dragging && r14b.shots === 0, 'pausing mid-drag cancels the drag without firing');


  // 15. a hit high on a pillar tips its top away from the shooter
  const r15 = await p.evaluate(() => {
    const g = new WF.Game({ id: 'tip', blocks: [{ x: 900, y: 540, w: 24, h: 120, mat: 'steel' }], enemies: [{ x: 1500, y: 560, kind: 'surveyor' }], ammo: ['beaver'], stars: [1, 2, 3] }, {});
    g.launch(1, 0); const pr = g.projectiles[0]; pr.x = 840; pr.y = 492; pr.vx = 500; pr.vy = 0;
    let w = 0; for (let i = 0; i < 12; i++) { pr.vy = 0; g.step(1 / 60); if (Math.abs(g.blocks[0].omega) > Math.abs(w)) w = g.blocks[0].omega; }
    return w;
  });
  check(r15 > 0, 'upper-left hit rotates the pillar clockwise, away from the shooter (omega ' + r15.toFixed(2) + ')');

  // 16. developers do not overlap each other
  const r16 = await p.evaluate(() => {
    const g = new WF.Game({ id: 'sep', blocks: [], enemies: [{ x: 900, y: 578, kind: 'foreman' }, { x: 910, y: 578, kind: 'foreman' }], ammo: ['beaver'], stars: [1, 2, 3] }, {});
    g.wakeAll(); for (let i = 0; i < 60; i++) g.step(1 / 60);
    return Math.hypot(g.enemies[0].x - g.enemies[1].x, g.enemies[0].y - g.enemies[1].y);
  });
  check(r16 >= 43, 'overlapping developers are pushed apart (' + r16.toFixed(0) + ' apart)');

  // 17. endless keeps changing: bridges and shield walls appear, and late sites get fewer animals per developer
  const r17 = await p.evaluate(() => {
    let bridges = 0, walls = 0; const ratio = n => { let a = 0, e = 0; for (let k = n; k < n + 30; k++) { const L = WF.Levels.endlessSite(k, null); a += L.ammo.length; e += L.enemies.length; } return a / e; };
    for (let n = 1; n <= 120; n++) {
      const L = WF.Levels.endlessSite(n, null);
      if (L.blocks.some(b => b.h === 18 && b.w > 150)) bridges++;
      if (L.blocks.some(b => b.w === 26 && b.h >= 110)) walls++;
    }
    return { bridges, walls, early: ratio(32), late: ratio(110) };
  });
  check(r17.bridges >= 5 && r17.walls >= 5, `endless has bridges (${r17.bridges}) and shield walls (${r17.walls}) in 120 sites`);
  check(r17.late < r17.early, `late endless sites give fewer animals per developer (${r17.early.toFixed(2)} then ${r17.late.toFixed(2)})`);

  // 18. keyboard: arrows aim, Enter fires, Space uses the move; dialogs take focus and trap Tab
  await p.evaluate(() => { WF.App.startLevel(WF.Levels.CAMPAIGN[0]); });
  await p.waitForTimeout(200);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(60);
  const aimed = await p.evaluate(() => WF.App.game.dragging && WF.App.game.bird.x < WF.C.SLING_X);
  await p.keyboard.press('Enter'); await p.waitForTimeout(250);
  const fired = await p.evaluate(() => WF.App.game.shotsFired === 1);
  await p.keyboard.press('Space'); await p.waitForTimeout(100);
  const used = await p.evaluate(() => WF.App.game.projectiles.some(q => q.abilityUsed));
  check(aimed && fired && used, `keyboard can aim (${aimed}), fire (${fired}) and use the move (${used})`);
  await p.keyboard.press('KeyP'); await p.waitForTimeout(100);
  const f1 = await p.evaluate(() => document.activeElement && document.activeElement.id);
  for (let i = 0; i < 9; i++) await p.keyboard.press('Tab');
  const inside = await p.evaluate(() => !!document.activeElement.closest('#overlay-pause'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  check(f1 === 'btn-resume' && inside && !(await p.isVisible('#overlay-pause')), 'pause dialog takes focus, keeps Tab inside, and Escape closes it');

  // 19. Escape does nothing while the rotate prompt covers the game; armed restart button stays readable
  await q.setViewportSize({ width: 844, height: 390 }); await q.waitForTimeout(200);
  await q.evaluate(() => { WF.App.startLevel(WF.Levels.CAMPAIGN[0]); });
  await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(300);
  await q.keyboard.press('Escape'); await q.waitForTimeout(100);
  check(await q.isVisible('#overlay-pause') && await q.isVisible('#rotate'), 'Escape does not unpause under the rotate prompt');
  await q.setViewportSize({ width: 844, height: 390 }); await q.waitForTimeout(300);
  await q.keyboard.press('Escape'); await q.waitForTimeout(100);
  await q.tap('#btn-restart'); await q.waitForTimeout(100);
  const fits = await q.evaluate(() => { const b = document.getElementById('btn-restart'); return b.scrollWidth <= b.clientWidth + 1 && b.classList.contains('armed'); });
  check(fits, 'armed restart button shows its text without clipping');

  check(errs.length === 0, 'no page errors: ' + errs.join(' | '));
  await br.close(); server.close();
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
