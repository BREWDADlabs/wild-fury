// Look-ahead bot: for each animal, tries N candidate shots on a cloned game and keeps the best.
// Proves levels are winnable and prints the bot's best score per level.
// Run: NODE_PATH=<dir with playwright> node tests/solve.js [candidates] [ids...]
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');
(async () => {
  const br = await chromium.launch();
  const p = await br.newPage();
  await p.setContent('<html><body></body></html>');
  for (const f of ['data.js', 'levels.js', 'game.js']) await p.addScriptTag({ path: path.join(root, 'js', f) });
  const K = +process.argv[2] || 36;
  let ids = process.argv.slice(3);
  if (!ids.length) ids = (await p.evaluate(() => WF.Levels.CAMPAIGN.map(l => l.id))).concat(['E1', 'E3', 'E5', 'E8', 'E10', 'E15', 'E20', 'E25', 'E30', 'E35', 'E40', 'E50', 'E60', 'E80', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6']);
  const rows = [];
  for (const id of ids) {
    const r = await p.evaluate(({ id, K }) => {
      const L = id[0] === 'D' ? WF.Levels.dailySite(new Date(Date.UTC(2026, 11, 1 + (+id.slice(1))))) : WF.Levels.getLevel(id);
      let seed = 99991 + id.charCodeAt(0) * 31 + id.length;
      const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      const play = (g, shot) => {
        // the same path a player takes: grab the slingshot, drag (clamped by the game), release
        g.startDrag(WF.C.SLING_X, WF.C.SLING_Y);
        g.moveDrag(WF.C.SLING_X - shot.pull * Math.cos(shot.ang), WF.C.SLING_Y + shot.pull * Math.sin(shot.ang));
        g.release();
        let t = 0, n = 0;
        while (!g.ended && !g.bird && n < 60 * 14) { g.step(1 / 60); t += 1 / 60; n++; if (shot.at >= 0 && t >= shot.at) { g.tap(); shot = Object.assign({}, shot, { at: -1 }); } }
      };
      const value = g => (g.result && g.result.won ? 1e6 + g.score : g.score - g.enemies.reduce((s, e) => s + e.hp * 12, 0) - g.enemies.length * 1500);
      let best = null;
      for (let attempt = 0; attempt < 2 && !(best && best.won && best.stars === 3); attempt++) {
        let g = new WF.Game(L, {});
        while (!g.ended && g.bird) {
          let bv = -Infinity, bs = null;
          for (let k = 0; k < K; k++) {
            const shot = { pull: 55 + rnd() * 70, ang: (3 + rnd() * 74) * Math.PI / 180, at: rnd() < 0.2 ? -1 : 0.25 + rnd() * 1.3 };
            const c = g.clone(); play(c, shot);
            const v = value(c);
            if (v > bv) { bv = v; bs = shot; }
          }
          play(g, bs);
        }
        let n = 0; while (!g.ended && n++ < 1200) g.step(1 / 60);
        const res = g.result || { won: false, stars: 0, score: g.score };
        if (!best || (res.won && !best.won) || (res.won === best.won && res.score > best.score)) best = Object.assign({ left: res.remaining }, res);
      }
      return { id, ammo: L.ammo.length, en: L.enemies.length, won: best.won, stars: best.stars, score: best.score, left: best.left, need: L.stars.join('/') };
    }, { id, K });
    rows.push(r);
    process.stdout.write(r.won ? '.' : 'X');
  }
  console.log();
  console.table(rows);
  console.log('NOT WON:', rows.filter(r => !r.won).map(r => r.id).join(' ') || 'none');
  console.log('CAL=' + JSON.stringify(Object.fromEntries(rows.filter(r => r.won && /^\d/.test(r.id)).map(r => [r.id, r.score]))));
  await br.close();
  if (rows.some(r => !r.won)) process.exit(1);
})();
