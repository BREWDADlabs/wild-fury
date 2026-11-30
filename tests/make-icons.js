// Renders the app icons from the in-game beaver drawing. Run once after changing the art.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
(async () => {
  const br = await chromium.launch();
  const p = await br.newPage();
  await p.setContent('<html><body></body></html>');
  for (const f of ['data.js', 'render.js']) await p.addScriptTag({ path: path.join(root, 'js', f) });
  for (const [name, size, pad] of [['icon-192', 192, 0.86], ['icon-512', 512, 0.86], ['icon-180', 180, 0.86], ['icon-maskable-512', 512, 0.62]]) {
    const url = await p.evaluate(({ size, pad }) => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#4cc3f7'); g.addColorStop(0.72, '#c9efff'); g.addColorStop(0.72, '#3fa34d'); g.addColorStop(1, '#2f8a3f');
      x.fillStyle = g; x.fillRect(0, 0, size, size);
      const t = document.createElement('canvas'); t.width = t.height = Math.round(size * pad);
      WF.Render.portrait(t, 'beaver');
      x.drawImage(t, (size - t.width) / 2, (size - t.height) / 2 - size * 0.02);
      return c.toDataURL('image/png');
    }, { size, pad });
    fs.writeFileSync(path.join(root, 'icons', name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
  await br.close();
  console.log('icons written');
})();
