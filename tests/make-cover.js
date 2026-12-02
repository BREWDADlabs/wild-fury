// Renders cover images from the game's own drawing code. Run: NODE_PATH=<dir with playwright> node tests/make-cover.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const SIZES = [['cover-og-1200x630', 1200, 630, 2], ['cover-wide-1920x1080', 1920, 1080, 1], ['cover-square-1024', 1024, 1024, 1]];
(async () => {
  const br = await chromium.launch();
  const p = await br.newPage();
  await p.setContent('<html><body style="margin:0"></body></html>');
  for (const f of ['data.js', 'levels.js', 'game.js', 'render.js']) await p.addScriptTag({ path: path.join(root, 'js', f) });
  for (const [name, W, H, dpr] of SIZES) {
    const url = await p.evaluate(({ W, H, dpr }) => {
      const C = WF.C, square = W === H;
      const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr;
      WF.Render.init(cv);
      const lvl = WF.Levels.CAMPAIGN[34]; // 6-5, tall steel and glass towers
      const g = new WF.Game(lvl, {});
      g.wakeAll();
      // wreckage: a few blocks cracked, one tower leaning
      g.blocks.forEach((b, i) => { if (!b.fixed && b.maxHp !== Infinity && i % 3 === 0) b.hp = b.maxHp * 0.4; });
      g.blocks.filter(b => b.mat === 'glass').slice(0, 3).forEach((b, i) => { b.angle = (i - 1) * 0.5; b.y -= 6; });
      g.enemies.slice(0, 2).forEach(e => { e.hurtT = 1; });
      // the animals in flight
      const mk = (kind, x, y, vx, vy) => { const d = WF.WILDLIFE[kind]; return { kind, x, y, vx, vy, radius: d.radius * 1.15, mass: d.mass, age: 1, rot: 0, isQuill: false, abilityUsed: true, spent: false }; };
      g.bird = null; g.queue = [];
      g.projectiles = [mk('grizzly', 640, 330, 520, -120), mk('falcon', 800, 250, 330, 520), mk('beaver', 470, 410, 520, -260)];
      g.rings.push({ x: 1090, y: 330, r: 95, max: 130, color: '#f59e0b', life: 0.4 });
      for (let i = 0; i < 70; i++) g.burst(1090 + (Math.random() - 0.5) * 80, 330 + (Math.random() - 0.5) * 70, ['#f59e0b', '#fde047', '#94a3b8', '#ef4444'][i % 4], 1);
      g.particles.forEach((q, i) => { q.life = 0.3 + (i % 5) * 0.12; q.vx *= 0.35; q.vy *= 0.35; });
      g.lastTrail = []; g.trail = [];
      [[640, 330, -1], [800, 250, -1], [470, 410, -1]].forEach(([x, y]) => { for (let k = 1; k <= 7; k++) g.lastTrail.push({ x: x - k * 28, y: y + k * 7 }); });
      g.floatTexts = [{ x: 1090, y: 270, text: 'KABOOM!', color: '#f87171', life: 1 }, { x: 960, y: 420, text: 'PERMIT DENIED!', color: '#4ade80', life: 1 }];

      const viewW = square ? 1150 : 1520, scale = W / viewW;
      const view = { scale, camX: square ? 190 : 120, offsetY: H - C.WORLD_H * scale, viewW, dpr, shakeX: 0, shakeY: 0 };
      if (square) view.offsetY = H * 0.98 - C.WORLD_H * scale;
      WF.Render.draw(g, view, 3);
      const x = cv.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      // vignette for legibility
      const vg = x.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(0,10,20,0.45)'); vg.addColorStop(0.45, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.25)');
      x.fillStyle = vg; x.fillRect(0, 0, W, H);
      // title
      const short = !square && H < 700, tSize = Math.round(W * (square ? 0.14 : short ? 0.088 : 0.1)), cx = W * 0.5, ty = square ? H * 0.14 : H * (short ? 0.135 : 0.17);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      x.font = `900 ${tSize}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
      x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = tSize * 0.18; x.shadowOffsetY = tSize * 0.06;
      x.lineWidth = tSize * 0.16; x.strokeStyle = '#0f1f14'; x.strokeText('WILD FURY', cx, ty);
      x.shadowColor = 'transparent';
      const gr = x.createLinearGradient(cx - tSize * 2.2, 0, cx + tSize * 2.2, 0); gr.addColorStop(0, '#4ade80'); gr.addColorStop(0.55, '#fde047'); gr.addColorStop(1, '#fb923c');
      x.fillStyle = gr; x.fillText('WILD FURY', cx, ty);
      const sSize = Math.round(tSize * 0.27);
      x.font = `800 ${sSize}px ui-rounded, system-ui, sans-serif`;
      if (x.letterSpacing !== undefined) x.letterSpacing = `${Math.round(sSize * 0.28)}px`;
      x.lineWidth = sSize * 0.3; x.strokeStyle = '#0f1f14'; x.strokeText('CONCRETE RECKONING', cx, ty + tSize * 0.62);
      x.fillStyle = '#f8fafc'; x.fillText('CONCRETE RECKONING', cx, ty + tSize * 0.62);
      return cv.toDataURL('image/png');
    }, { W, H, dpr });
    fs.writeFileSync(path.join(root, 'cover', name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', name);
  }
  await br.close();
})();
