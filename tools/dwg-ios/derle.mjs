// iPhone'daki DWG okuyucusunu derler: nasjidwg (MIT) + isci.js → ios/okur/cizim-okur.js
//   cd tools/dwg-ios && npm install && node derle.mjs
import { build } from 'esbuild';
import fs from 'fs';

const degis = (s, a, b) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error('nasjidwg kaynağı değişmiş (' + n + '): ' + a.slice(0, 60)); return s.replace(a, () => b); };
// DXF yazıcısı satır listesi ve dev bir metin yerine doğrudan bayt akışına yazar; ondalık sayılar metne çevrilmez, yazılar UTF-8 kalır
const yama = { name: 'pafta', setup(b) { b.onLoad({ filter: /dxf[\\/]writer\.js$/ }, a => {
  let s = fs.readFileSync(a.path, 'utf8');
  s = degis(s, "    const out = [];\n    /* THE ETERNAL", "    const out = options.cikti;\n    /* THE ETERNAL");
  s = degis(s, "        let v = String(val);\n        if (/[^\\x00-\\x7E]/.test(v))\n            v = escapeUnicode(v);\n        out.push(String(code), v);", "        out.push(code, val);");
  s = degis(s, "const fmt = (v) => {", "const fmt = (v) => { return isFinite(v) ? v : 0;");
  s = degis(s, "    out[handseedAt] = handleCounter.toString(16).toUpperCase();\n    return out.join('\\n') + '\\n';", "    return out;");
  s = degis(s, "mtextBody(ent.text), 2000", "mtextBody(ent.raw ?? ent.text), 2000");
  s = degis(s, "let rest = escapeUnicode(body);", "let rest = body;");
  s = degis(s, "        if (p.data || strings) {\n            const payload = new BitWriter();", "        if (false) {\n            const payload = new BitWriter();"); // eklenti nesnesinin kendi verisi çizim için gerekmez
  return { contents: s, loader: 'js' };
}); } };
const cikti = '../../ios/okur/cizim-okur.js';
await build({ entryPoints: ['isci.js'], bundle: true, format: 'iife', minify: true, charset: 'utf8', target: 'safari15', legalComments: 'none', outfile: cikti, plugins: [yama],
  banner: { js: '/* DWG okuyucu. nasjidwg 0.19.0, Copyright (c) 2026 Ahmed Elhagar, MIT (bkz. cizim-okur-lisans.txt). Pafta uyarlaması: tools/dwg-ios */' } });
const k = 'node_modules/nasjidwg/';
fs.writeFileSync('../../ios/okur/cizim-okur-lisans.txt', "Pafta'nın DWG okuyucusu nasjidwg 0.19.0 kitaplığını kullanır.\nKaynak: https://github.com/NASJI-Packages/nasjidwg\n\n" + fs.readFileSync(k + 'LICENSE', 'utf8') + '\n\n' + fs.readFileSync(k + 'NOTICE', 'utf8'));
console.log(fs.statSync(cikti).size + ' bayt');
