// Headless simulation tests: geometry, stability, winnability.
// Run: NODE_PATH=<dir with playwright> node tests/sim.js [episodes]
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');
(async () => {
  const br = await chromium.launch();
  const p = await br.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.setContent('<html><body></body></html>');
  for (const f of ['data.js', 'levels.js', 'game.js']) await p.addScriptTag({ path: path.join(root, 'js', f) });
  const EP = +process.argv.find(a => /^\d+$/.test(a)) || 30;

  const geo = await p.evaluate(() => {
    const out = [];
    const all = WF.Levels.CAMPAIGN.concat(Array.from({ length: 150 }, (_, i) => WF.Levels.endlessSite(i * 2 + 1)).concat([['beaver'], ['beaver', 'falcon'], ['beaver', 'falcon', 'porcupine', 'turtle']].flatMap(pool => Array.from({ length: 40 }, (_, i) => WF.Levels.endlessSite(i * 3 + 2, pool)))))
      .concat(Array.from({ length: 120 }, (_, d) => WF.Levels.dailySite(new Date(Date.UTC(2026, 11, 1 + d)))));
    all.forEach(L => {
      const bl = L.blocks;
      for (let i = 0; i < bl.length; i++) for (let j = i + 1; j < bl.length; j++) {
        const a = bl[i], b = bl[j];
        const ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
        if (ox > 1 && oy > 1) out.push(`${L.id} overlap #${i}${a.mat} #${j}${b.mat} ox${ox.toFixed(0)} oy${oy.toFixed(0)}`);
      }
      L.enemies.forEach((e, k) => {
        const r = WF.ENEMIES[e.kind].radius;
        bl.forEach((b, i) => {
          const cx = Math.max(b.x - b.w / 2, Math.min(b.x + b.w / 2, e.x)), cy = Math.max(b.y - b.h / 2, Math.min(b.y + b.h / 2, e.y));
          if (Math.hypot(e.x - cx, e.y - cy) < r - 2) out.push(`${L.id} enemy${k} ${e.kind} inside block #${i} ${b.mat}`);
        });
        L.enemies.forEach((f, m) => { if (m > k && Math.hypot(e.x - f.x, e.y - f.y) < r + WF.ENEMIES[f.kind].radius - 3) out.push(`${L.id} enemies ${k}/${m} overlap`); });
      });
      // stability: everything awake, 7 s, nothing may break or die
      const g = new WF.Game(L, {});
      g.wakeAll();
      const nb = g.blocks.length, ne = g.enemies.length;
      const start = g.blocks.map(b => ({ x: b.x, y: b.y }));
      for (let i = 0; i < 420; i++) g.step(1 / 60);
      let drift = 0;
      g.blocks.forEach(b => { drift = Math.max(drift, Math.hypot(b.x - start[b.id].x, b.y - start[b.id].y)); });
      const enemiesFell = g.enemies.some(e => Math.abs(e.y - L.enemies[e.id].y) > 12);
      if (g.blocks.length !== nb || g.enemies.length !== ne || drift > 25 || enemiesFell || g.score > 0)
        out.push(`${L.id} UNSTABLE blocks ${g.blocks.length}/${nb} enemies ${g.enemies.length}/${ne} drift ${drift.toFixed(0)} score ${g.score} fell ${enemiesFell}`);
    });
    return { count: all.length, out };
  });
  console.log(`geometry+stability on ${geo.count} levels:`, geo.out.length ? '\n' + geo.out.join('\n') : 'all clean');
  if (geo.out.length) process.exitCode = 1;
  if (!process.argv.includes('--bot')) { console.log('page errors:', errs); if (errs.length) process.exitCode = 1; await br.close(); return; }

  const ids = await p.evaluate(() => WF.Levels.CAMPAIGN.map(l => l.id));
  const extra = ['E1', 'E5', 'E10', 'E20', 'E35', 'E60', 'D'];
  const rows = [];
  for (const id of ids.concat(extra)) {
    rows.push(await p.evaluate(({ id, EP }) => {
      const L = id === 'D' ? WF.Levels.dailySite(new Date(Date.UTC(2026, 11, 3))) : WF.Levels.getLevel(id);
      let seed = 12345 + id.length * 77 + id.charCodeAt(id.length - 1) * 131;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      let wins = 0, stars = [0, 0, 0, 0], best = 0;
      for (let ep = 0; ep < EP; ep++) {
        const g = new WF.Game(L, {});
        let t = 0, at = -1, steps = 0;
        while (!g.ended && steps < 60 * 120) {
          if (g.bird) {
            const pull = 60 + rnd() * 65, ang = (4 + rnd() * 72) * Math.PI / 180;
            g.startDrag(WF.C.SLING_X, WF.C.SLING_Y); g.moveDrag(WF.C.SLING_X - pull * Math.cos(ang), WF.C.SLING_Y + pull * Math.sin(ang)); g.release();
            at = rnd() < 0.25 ? -1 : t + 0.3 + rnd() * 1.0;
          }
          g.step(1 / 60); t += 1 / 60; steps++;
          if (at >= 0 && t >= at) { g.tap(); at = -1; }
        }
        if (g.result && g.result.won) { wins++; stars[g.result.stars]++; best = Math.max(best, g.result.score); } else stars[0]++;
      }
      return { id, ammo: L.ammo.length, en: L.enemies.length, win: Math.round(wins / EP * 100) + '%', s1: stars[1], s2: stars[2], s3: stars[3], best, need3: L.stars[2] };
    }, { id, EP }));
  }
  console.table(rows);
  console.log('page errors:', errs);
  await br.close();
})();
