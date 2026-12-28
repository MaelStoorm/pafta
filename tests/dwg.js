// DWG açma denemesi: DWG okuyucu iş parçacığı dosya sisteminden (file://) başlamadığı için sayfa küçük bir yerel sunucudan açılır.
// Örnek: GNU LibreDWG'nin deneme dosyası (tests/ornek/sample_2018.dwg, GPL sürüm 3 veya sonrası).
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path'), assert = require('assert/strict');
const KOK = path.resolve(__dirname, '../app/src/main/assets'), TUR = { '.html': 'text/html', '.js': 'text/javascript' };
assert.deepEqual(fs.readdirSync(path.join(KOK, 'dwg')).sort(), ['COPYING.txt', 'LISANS.txt', 'libredwg-web.js', 'libredwg-web.wasm', 'okuyucu.js'], 'dwg klasöründe fazla dosya');
const s = http.createServer((q, r) => {
  const f = path.join(KOK, decodeURI(q.url.split('?')[0]));
  if (!f.startsWith(KOK) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TUR[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0, '127.0.0.1', async () => {
  const t = await chromium.launch(); let kod = 0;
  try {
    const p = await t.newPage(); await p.addInitScript(() => localStorage.setItem('pafta.yeni', '9.9.9')); await p.goto(`http://127.0.0.1:${s.address().port}/index.html`);
    const ac = b => p.evaluate(async b64 => {
      M = null; $('toast').textContent = ''; window.onNativeFile('ornek.dwg', b64);
      for (let i = 0; i < 300 && !(M && $('busy').hidden) && !/okunamadı|açılamadı/.test($('toast').textContent); i++) await new Promise(f => setTimeout(f, 50));
      return M && { n: M.items.map(i => i.kind).sort(), yazi: M.items.filter(i => i.kind === 'Text').map(i => i.text) } || $('toast').textContent;
    }, b.toString('base64'));
    const ornek = fs.readFileSync(path.join(__dirname, 'ornek/sample_2018.dwg'));
    const r = await ac(ornek); assert.ok(r.n && r.n.includes('Circle') && r.n.includes('Text')); assert.equal(r.n.length, 6); assert.deepEqual(r.yazi, ['Jen teksto simpla, cxu ne?']);
    assert.match(await ac(ornek.subarray(0, 2000)), /okunamadı/);
    console.log('  ✓ DWG açılır, bozuk DWG anlaşılır mesaj verir');
  } catch (e) { kod = 1; console.log('  ✗ DWG: ' + e.message); }
  await t.close(); s.close(); process.exit(kod);
});
