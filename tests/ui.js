// Browser smoke test: menus, a real mouse shot, pause, result screen, save, phone layout.
// Run: NODE_PATH=<dir with playwright> node tests/ui.js [screenshot-dir]
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.join(__dirname, '..', 'index.html');
const shots = process.argv[2];
(async () => {
  const br = await chromium.launch();
  const fails = [];
  const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) fails.push(msg); };
  const snap = async (p, name) => { if (shots) await p.screenshot({ path: path.join(shots, name + '.png') }); };

  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url); await p.waitForTimeout(400);
  check(await p.isVisible('#screen-title'), 'title screen shows');
  check(await p.isDisabled('#btn-daily'), 'daily locked on a fresh save');
  await snap(p, '01-title');
  await p.click('#btn-help'); check(await p.locator('#roster .r').count() === 6, 'help lists six animals'); await snap(p, '02-help');
  await p.click('#overlay-help [data-close]');
  await p.click('#btn-play'); await p.waitForTimeout(100);
  check(await p.locator('#world-grid .card').count() === 6, 'six worlds listed');
  check(await p.locator('#world-grid .card.locked').count() === 5, 'five worlds locked at start');
  await snap(p, '03-worlds');
  await p.click('#world-grid .card >> nth=0'); await p.waitForTimeout(100);
  check(await p.locator('#level-grid .card').count() === 6, 'six levels in world 1');
  check(await p.locator('#level-grid .card.locked').count() === 5, 'only level 1 open');
  await snap(p, '04-levels');
  await p.click('#level-grid .card >> nth=0'); await p.waitForTimeout(500);
  check(await p.evaluate(() => WF.App.mode === 'play' && WF.App.game.level.id === '1-1'), 'level 1-1 started');
  await snap(p, '05-level-1-1');

  // pause and resume
  await p.keyboard.press('KeyP'); check(await p.isVisible('#overlay-pause'), 'pause overlay opens');
  const s0 = await p.evaluate(() => WF.App.game.time); await p.waitForTimeout(300);
  check(await p.evaluate(t => WF.App.game.time === t, s0), 'simulation frozen while paused');
  await p.click('#btn-resume');

  // real mouse drag on the slingshot
  const drag = async (dx, dy) => {
    const a = await p.evaluate(() => WF.App.toScreen(WF.C.SLING_X, WF.C.SLING_Y));
    await p.mouse.move(a.x, a.y); await p.mouse.down();
    const s = await p.evaluate(() => WF.App.view.scale);
    await p.mouse.move(a.x + dx * s * 0.5, a.y + dy * s * 0.5, { steps: 4 });
    await p.mouse.move(a.x + dx * s, a.y + dy * s, { steps: 4 });
    await p.waitForTimeout(80);
  };
  await drag(-95, 38); await snap(p, '06-aiming');
  await p.mouse.up(); await p.waitForTimeout(350);
  check(await p.evaluate(() => WF.App.game.projectiles.length === 1 && WF.App.game.shotsFired === 1), 'mouse drag launches the animal');
  await p.keyboard.press('Space'); await p.waitForTimeout(250);
  check(await p.evaluate(() => WF.App.game.projectiles.some(q => q.abilityUsed)), 'space triggers the ability');
  await snap(p, '07-flying');
  // keep firing until the level ends
  for (let i = 0; i < 12; i++) {
    const st = await p.evaluate(() => ({ ended: WF.App.game.ended, bird: !!WF.App.game.bird }));
    if (st.ended) break;
    if (st.bird) { await drag(-90 - (i % 3) * 8, 30 + (i % 4) * 9); await p.mouse.up(); }
    await p.waitForTimeout(1500);
  }
  await p.waitForFunction(() => WF.App.game.ended, null, { timeout: 30000 });
  await p.waitForTimeout(2200);
  check(await p.isVisible('#overlay-result'), 'result overlay appears');
  const res = await p.evaluate(() => WF.App.game.result);
  console.log('     result:', JSON.stringify(res));
  await snap(p, '08-result');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('wild_fury_save_v2')));
  check(res.won ? saved.stars['1-1'] === res.stars : !saved.stars['1-1'], 'result saved correctly');
  await p.click('#btn-result-menu'); await p.waitForTimeout(150);
  check(await p.isVisible('#screen-levels'), 'returns to level select');

  // progression: seed a save, check unlocks, intro card, daily and endless
  await p.evaluate(() => {
    const d = WF.Save.data; ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6'].forEach(id => { d.stars[id] = 3; d.best[id] = 9000; });
    d.seenIntro.falcon = true; WF.Save.write();
  });
  await p.reload(); await p.waitForTimeout(400);
  check(await p.isDisabled('#btn-daily') && !(await p.isDisabled('#btn-endless')), 'endless unlocks after world 1; daily waits for site 3-1');
  await p.click('#btn-play'); await p.waitForTimeout(100);
  check(await p.locator('#world-grid .card.locked').count() === 4, 'world 2 unlocks at 8 stars');
  await p.click('#world-grid .card >> nth=1'); await p.click('#level-grid .card >> nth=0'); await p.waitForTimeout(300);
  check(await p.isVisible('#overlay-intro'), 'new animal card shows for porcupine');
  await snap(p, '09-intro');
  await p.click('#btn-intro-ok');
  check(await p.evaluate(() => WF.Save.data.seenIntro.porcupine === true), 'intro remembered');
  await p.keyboard.press('Escape'); await p.click('#btn-pause-exit'); await p.click('[data-go="worlds"]'); await p.click('[data-go="title"]');
  await p.evaluate(() => { WF.Save.data.stars['3-1'] = 1; WF.Save.write(); });
  await p.reload(); await p.waitForTimeout(400);
  check(!(await p.isDisabled('#btn-daily')), 'daily unlocks once site 3-1 is cleared');
  await p.click('#btn-daily'); await p.waitForTimeout(300);
  check(await p.evaluate(() => !!WF.App.game.level.daily), 'daily site starts'); await snap(p, '10-daily');
  await p.keyboard.press('Escape'); await p.click('#btn-pause-exit');
  await p.click('#btn-endless'); await p.waitForTimeout(300);
  check(await p.evaluate(() => WF.App.game.level.endless === 1 && WF.App.game.level.ammo.every(a => ['beaver', 'falcon', 'porcupine'].includes(a))), 'endless site 1 uses only unlocked animals');
  await p.keyboard.press('Escape'); await p.click('#btn-pause-exit');
  await p.click('#btn-settings'); await p.click('#overlay-settings [data-setting="music"]');
  check(await p.evaluate(() => WF.Save.data.settings.music === false), 'music toggle saved'); await snap(p, '11-settings');
  check(errs.length === 0, 'no page errors on desktop: ' + errs.join(' | '));
  await ctx.close();

  // phone, landscape, touch
  const ph = await br.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const q = await ph.newPage(); const perrs = []; q.on('pageerror', e => perrs.push(e.message));
  await q.goto(url); await q.waitForTimeout(400); await snap(q, '12-phone-title');
  const fit = await q.evaluate(() => { const r = document.querySelector('.title-card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; });
  check(fit, 'title card fits a phone screen without scrolling');
  await q.tap('#btn-play'); await q.tap('#world-grid .card >> nth=0'); await snap(q, '13-phone-levels'); await q.tap('#level-grid .card >> nth=0'); await q.waitForTimeout(500);
  const info = await q.evaluate(() => ({ cw: document.getElementById('game-canvas').width, dpr: WF.App.view.dpr, scale: WF.App.view.scale, viewW: WF.App.view.viewW }));
  check(info.cw === Math.round(844 * 2.5), 'canvas scaled for a high-density screen (capped at 2.5x)');
  check(info.viewW >= 1300, 'whole site visible on a landscape phone (' + Math.round(info.viewW) + ' world units)');
  await snap(q, '14-phone-play');
  await q.setViewportSize({ width: 390, height: 844 }); await q.waitForTimeout(200);
  check(await q.isVisible('#rotate'), 'portrait phone shows the rotate prompt');
  check(perrs.length === 0, 'no page errors on phone: ' + perrs.join(' | '));
  await ph.close();
  await br.close();
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
