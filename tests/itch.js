// Itch.io check: unzip the upload into a sub-folder, serve it, and play it inside a sandboxed iframe like itch does.
const { chromium } = require('playwright');
const path = require('path'), http = require('http'), fs = require('fs'), os = require('os'), cp = require('child_process');
const zip = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'wild-fury-itch.zip'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-itch-'));
fs.mkdirSync(`${dir}/game/html5`, { recursive: true }); cp.execSync(`unzip -q "${zip}" -d "${dir}/game/html5"`);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/embed') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<iframe id="g" src="/game/html5/index.html" sandbox="allow-scripts allow-popups allow-forms allow-pointer-lock" allow="autoplay; fullscreen" style="width:960px;height:540px;border:0"></iframe>'); }
  const f = path.join(dir, p.endsWith('/') ? p + 'index.html' : p);
  if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const fails = []; const check = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) fails.push(m); };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const br = await chromium.launch(); const p = await br.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('requestfailed', r => errs.push('request failed ' + r.url()));
  const bad = []; p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) bad.push(r.status() + ' ' + r.url()); });
  await p.goto(base + '/embed'); await p.waitForTimeout(800);
  const f = p.frameLocator('#g');
  check(await f.locator('#screen-title').isVisible(), 'title screen shows inside a sandboxed iframe (opaque origin)');
  await f.locator('#btn-play').click(); await p.waitForTimeout(300); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await f.locator('#world-grid .card').first().click(); await f.locator('#level-grid .card').first().click(); await p.waitForTimeout(500);
  const frame = p.frames().find(x => x.url().includes('/game/html5/'));
  check(await frame.evaluate(() => WF.App.mode === 'play'), 'a level starts');
  const box = await p.locator('#g').boundingBox();
  const a = await frame.evaluate(() => WF.App.toScreen(WF.C.SLING_X, WF.C.SLING_Y));
  await p.mouse.move(box.x + a.x, box.y + a.y); await p.mouse.down(); await p.mouse.move(box.x + a.x - 70, box.y + a.y + 28, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400);
  check(await frame.evaluate(() => WF.App.game.shotsFired === 1), 'a shot can be fired');
  check(!bad.length, 'every file loads (no 404s) ' + bad.join(', '));
  check(errs.length === 0, 'no uncaught errors in the sandbox: ' + errs.join(' | '));
  await br.close(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED'); process.exit(fails.length ? 1 : 0);
})();
