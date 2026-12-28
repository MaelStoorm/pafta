const { webkit } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => { const t = await webkit.launch(); console.log(t.version()); const p = await t.newPage(); p.on('pageerror', e => console.log('HATA', e.message)); await p.goto('file://' + path.resolve(process.env.PAFTA_SAYFA));
  const B = /const B = (\{.*?\});/.exec(fs.readFileSync('tests/vakalar.js', 'utf8'))[1].replace(/'/g, '"');
  console.log(await p.evaluate(async B => { const o = [], coz = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    for (const n of ['lzw', 'jpeg', 'def']) { const r = await tiffOku(coz(B[n])); const g = r.im.getContext('2d'), px = (x, y) => [...g.getImageData(x, y, 1, 1).data].join(); o.push(n + ' ' + [px(5, 5), px(10, 8), px(35, 5), px(45, 5), px(70, 38), px(5, 40), px(70, 5)].join(' | ')); }
    // tuval davranışı
    const c = document.createElement('canvas'); c.width = 40; c.height = 10; const g = c.getContext('2d'), a = document.createElement('canvas'); a.width = 10; a.height = 10; const ag = a.getContext('2d');
    for (let i = 0; i < 4; i++) { const D = ag.createImageData(10, 10); D.data.fill(255); for (let k = 0; k < 400; k += 4) D.data[k] = 50 * i + 10; ag.putImageData(D, 0, 0); g.drawImage(a, 0, 0, 10, 10, i * 10, 0, 10, 10); }
    a.width = 0; o.push('tekrar ' + [5, 15, 25, 35].map(x => g.getImageData(x, 5, 1, 1).data[0]).join());
    return o.join('\n'); }, JSON.parse(B))); await t.close(); })();
