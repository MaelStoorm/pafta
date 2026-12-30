// DWG açma denemesi: DWG okuyucu iş parçacığı dosya sisteminden (file://) başlamadığı için sayfa küçük bir yerel sunucudan açılır.
// Örnek: GNU LibreDWG'nin deneme dosyası (tests/ornek/sample_2018.dwg, GPL sürüm 3 veya sonrası).
// iPhone kopyası: PAFTA_SAYFA=../ios/gen/Pafta/site/index.html node dwg.js  (Safari motoruyla: PAFTA_MOTOR=webkit)
const motor = require('playwright')[process.env.PAFTA_MOTOR || 'chromium'];
const fs = require('fs'), http = require('http'), path = require('path'), assert = require('assert/strict');
const IPHONE = !!process.env.PAFTA_SAYFA, KOK = IPHONE ? path.dirname(path.resolve(process.env.PAFTA_SAYFA)) : path.resolve(__dirname, '../app/src/main/assets'), TUR = { '.html': 'text/html', '.js': 'text/javascript' };
if (IPHONE) assert.deepEqual(fs.readdirSync(KOK).sort(), ['cizim-okur-lisans.txt', 'cizim-okur.js', 'index.html', 'ncz.js'], 'iPhone kopyasında fazla dosya');
else assert.deepEqual(fs.readdirSync(path.join(KOK, 'dwg')).sort(), ['COPYING.txt', 'LISANS.txt', 'okuyucu.js', 'pafta-dwg.js', 'pafta-dwg.wasm'], 'dwg klasöründe fazla dosya');
const s = http.createServer((q, r) => {
  const u = decodeURI(q.url.split('?')[0]), f = u === '/dosya/1' ? path.join(__dirname, 'ornek/sample_2018.dwg') : path.join(KOK, u); // /dosya/: uygulamanın akış olarak verdiği dosya
  if ((u !== '/dosya/1' && !f.startsWith(KOK)) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': TUR[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0, '127.0.0.1', async () => {
  const t = await motor.launch(); let kod = 0;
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
    const akis = await p.evaluate(async () => { M = null; await onNativeUrl('ornek.dwg', '/dosya/1'); for (let i = 0; i < 300 && !(M && $('busy').hidden); i++) await new Promise(f => setTimeout(f, 50)); const n = M && M.items.length; await onNativeUrl('yok.dwg', '/dosya/9'); return { n, t: $('toast').textContent, m: $('busy').hidden }; });
    assert.deepEqual(akis, { n: 6, t: 'Dosya okunamadı', m: true });
    // okuyucu, sayfanın kullandığı her türü ve kodu geçirmeli
    const oku = fs.readFileSync(path.join(__dirname, '../tools/dwg/pafta.c'), 'utf8'), ben = await p.evaluate(() => ({ t: [...DXF_TUR].join(','), k: [...DXF_KOD].join(','), ek: DXF_EK }));
    if (!IPHONE) assert.equal(/TUR\[\] = \{ ([^}]+), NULL/.exec(oku)[1].replace(/[" ]/g, ''), ben.t); if (!IPHONE) assert.equal(/KODLAR\[\] = \{ ([^}]+), -1/.exec(oku)[1].replace(/\s/g, ''), ben.k);
    if (!IPHONE) { const T = /EKTUR\[\] = \{ ([^}]+), NULL/.exec(oku)[1].replace(/[" ]/g, '').split(','), K = /EKKOD\[\]\[48\] = \{([^;]+)\};/.exec(oku)[1].match(/\{[^}]+\}/g).map(k => k.replace(/[{}\s]/g, '').replace(/,-1$/, '')); assert.deepEqual(Object.fromEntries(T.map((t, i) => [t, K[i]])), Object.fromEntries(Object.entries(ben.ek).map(([t, k]) => [t, k.join(',')]))); }
    // Türkçe katman ve yazı: ikili çıktıda UTF-8 olarak okunmalı
    assert.deepEqual(await p.evaluate(() => { const y = s => [...new TextEncoder().encode(s)], sayi = (k, v) => [1, k & 255, k >> 8, ...new Uint8Array(new Float64Array([v]).buffer)];
      const r = parseDXF(new Uint8Array([...sayi(999, 0), ...y('  0\r\nSECTION\r\n  2\r\nENTITIES\r\n  0\r\nTEXT\r\n  8\r\nÇİZGİ ŞEV\r\n'), ...sayi(10, 500000.125), ...sayi(20, 4500000.25), ...sayi(40, 2), ...y('  1\r\nGüneş ığ\r\n  0\r\nENDSEC\r\n  0\r\nEOF\r\n')])).entities[0]; return [r.layer_name, r.label_text, r.coordinates[0].x, r.coordinates[0].y, r.text_height]; }), ['ÇİZGİ ŞEV', 'Güneş ığ', 500000.125, 4500000.25, 2]);
    console.log('  ✓ DWG açılır (akışla da), bozuk DWG anlaşılır mesaj verir' + (IPHONE ? ' (iPhone)' : ''));
  } catch (e) { kod = 1; console.log('  ✗ DWG: ' + e.message); }
  await t.close(); s.close(); process.exit(kod);
});
