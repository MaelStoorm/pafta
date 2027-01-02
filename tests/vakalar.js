// Pafta regresyon vakaları. Her vaka temiz bir sayfada (boş localStorage) çalışır.
//   sayfa(arg): tarayıcıda çalışır, sonucu döndürür (yalnızca JSON'a çevrilebilen değerler).
//   dogrula(r): Node'da çalışır; beklenen davranış değilse hata fırlatır.
//   bilinen: düzeltilmemiş bir bulgu; test kalırsa "bilinen hata" sayılır, geçerse işaret kaldırılmalı.
// Koordinat adları: Y = sağa (doğu), X = yukarı (kuzey). Sentetik NCZ varlıklarında x = Y, y = X'tir.
const assert = require('assert/strict');
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const yakin = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} beklenen ${b}, bulunan ${a}`);
const sayi = t => Number(String(t).replace(/\s/g, '').replace(',', '.'));

// sayfada kullanılacak küçük yardımcılar (her vakanın başında tanımlanır)
const Y = `
window.T = {
  nokta:(L,n,x,y,z)=>({geometry_kind:'Point',layer_name:L,layer_code:0,color_argb:0xffffffff,name:n,coordinates:[{x,y,z}]}),
  cizgi:(L,pts,kapali)=>({geometry_kind:kapali?'Polygon':'Polyline',layer_name:L,layer_code:0,color_argb:0xffffffff,is_closed:!!kapali,coordinates:pts.map(([x,y,z])=>({x,y,z:z||0}))}),
  yazi:(L,t,x,y,h)=>({geometry_kind:'Text',layer_name:L,layer_code:0,color_argb:0xffffffff,label_text:t,text_height:h||1,coordinates:[{x,y,z:0}]}),
  model(ents){const L=[...new Set(ents.map(e=>e.layer_name))]; M=buildModel({entities:ents,layer_names:L,layer_colors:L.map(()=>0xffffffff)},'test.NCZ'); syncUser(); showApp(); resize(); fit(); return M;},
  katman(ad,gorunur){M.layers.find(l=>l.name===ad).visible=gorunur;},
  ekran(Yd,Xd){return toS(Yd,Xd);},
  kart(){return $('card').hidden?'':$('card').innerText.replace(/\\s+/g,' ');},
  pencere(){return $('sheet').hidden?'':$('shTitle').textContent+' | '+$('shBody').innerText.replace(/\\s+/g,' ');},
  hacim(){const e=$('cVol'); return e?e.innerText.replace(/\\s+/g,' '):'';},
  dxf(sadeceGorunen){return buildDXF(sadeceGorunen).join('\\r\\n')+'\\r\\n';}
};`;
const hazirla = fn => new Function('arg', `${Y}; return (${fn.toString()})(arg);`);

const kazi = t => { const m = /Kazı[^0-9-]*(-?[\d.,]+) m³/.exec(t); return m ? sayi(m[1]) : NaN; };
const dolgu = t => { const m = /Dolgu[^0-9-]*(-?[\d.,]+) m³/.exec(t); return m ? sayi(m[1]) : NaN; };

function ezdxf(dosya) { // DXF'i bağımsız bir okuyucuyla (ezdxf) açar, varlıkların özetini döndürür
  const kod = `
import sys, json, ezdxf
d = ezdxf.readfile(sys.argv[1]); o = []
for e in d.modelspace():
    t = e.dxftype(); r = {"t": t, "l": e.dxf.layer}
    if t == "POLYLINE": r["v"] = [list(v.dxf.location) for v in e.vertices]; r["3d"] = e.is_3d_polyline; r["kapali"] = e.is_closed
    elif t in ("POINT",): r["p"] = list(e.dxf.location)
    elif t == "CIRCLE": r["c"] = list(e.dxf.center); r["r"] = e.dxf.radius
    elif t == "ARC": r["c"] = list(e.dxf.center); r["r"] = e.dxf.radius; r["a"] = [e.dxf.start_angle, e.dxf.end_angle]
    elif t == "TEXT": r["s"] = e.dxf.text
    o.append(r)
print(json.dumps(o))`;
  return JSON.parse(execFileSync('python3', ['-c', kod, dosya], { encoding: 'utf8' }));
}

const V = [];
const vaka = (ad, sayfa, dogrula, ek) => V.push(Object.assign({ ad, sayfa: hazirla(sayfa), dogrula }, ek || {}));

/* ---------------- İlk inceleme (İ1) ---------------- */
vaka('İ1-1 nokta dosyası çalışmayı sormadan silmez; değiştir yedekler, geri yüklenir', () => {
  UP = [{ n: 'K1', y: 500000, x: 4500000, z: 10 }, { n: 'K2', y: 500010, x: 4500000, z: 11 }];
  US = [{ pts: [{ y: 500000, x: 4500000 }, { y: 500010, x: 4500000 }], closed: false }]; saveUser(); M = null;
  const enc = new TextEncoder().encode('A 500001 4500002 3\nbozuk satir\n');
  loadPointFile(enc, 't.txt'); const soruldu = !$('sheet').hidden;
  $('lpVaz').click(); const vazgec = JSON.parse(localStorage.getItem('pafta.noktalar')).length + '/' + JSON.parse(localStorage.getItem('pafta.cizimler')).length;
  loadPointFile(enc, 't.txt'); $('lpDeg').click(); const degistir = UP.map(p => p.n).join(',') + '/' + yedekOku().UP.length;
  openPoints(); $('pYedek').click(); const geri = UP.map(p => p.n).join(',') + '/' + US.length;
  return { soruldu, vazgec, degistir, geri };
}, r => { assert.equal(r.soruldu, true); assert.equal(r.vazgec, '2/1'); assert.equal(r.degistir, 'A/2'); assert.equal(r.geri, 'K1,K2/1'); });

vaka('İ1-2 girintili sınırda kübaj taşmaz (95,50 m³), kare 100 m³', () => {
  const P = [['A', 0, 0], ['B', 10, 0], ['C', 10, 10], ['D', 1, 10], ['E', 4, 1], ['F', 0, 10]].map(([n, y, x]) => ({ n, y, x, z: 1 }));
  bosAlan(); openCalc.ref = 0; openCalc('t', P, P, true); const a = T.hacim();
  const K = [[0, 0], [10, 0], [10, 10], [0, 10]].map(([y, x]) => ({ y, x, z: 1 })); openCalc('k', K, K, true);
  return { a, b: T.hacim() };
}, r => { yakin(kazi(r.a), 95.5, 0.006, 'girintili'); yakin(kazi(r.b), 100, 0.006, 'kare'); });

vaka('Kübaj: eğimli yüzey (kare 50 m³, L şekli 31,25 m³)', () => {
  bosAlan(); openCalc.ref = 0;
  const K = [[0, 0], [10, 0], [10, 10], [0, 10]].map(([y, x]) => ({ y, x, z: x / 10 })); openCalc('k', K, K, true); const a = T.hacim();
  const L = [[0, 0], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10]].map(([y, x]) => ({ y, x, z: x / 10 }));
  const Z = L.concat([{ y: 10, x: 10, z: 1 }]); openCalc('L', L, Z, true);
  return { a, b: T.hacim() };
}, r => { yakin(kazi(r.a), 50, 0.006, 'eğimli kare'); yakin(kazi(r.b), 31.25, 0.006, 'L'); });

vaka('İ1-3 dilim sınırında konum sıçramaz', () => {
  window.__plusTest = true; bosAlan(); konumAc(); onKonum({ lat: 41, lon: 28.499999, acc: 4, gps: true }); const a = [KON.y, KON.x];
  onKonum({ lat: 41, lon: 28.500001, acc: 4, gps: true }); return Math.hypot(a[0] - KON.y, a[1] - KON.x);
}, r => assert.ok(r < 1, 'sıçrama ' + r));

vaka('İ1-4 düşük doğrulukta "Hedefe vardın" denmez', () => {
  window.__plusTest = true; bosAlan(); konumAc(); onKonum({ lat: 41, lon: 28.5, acc: 4, gps: true });
  HEDEF = { n: 'H', y: KON.y + 40, x: KON.x }; onKonum({ lat: 41, lon: 28.5, acc: 50, gps: true }); return T.kart();
}, t => { assert.ok(!/Hedefe vardın/.test(t)); assert.ok(/hassasiyeti yetersiz/.test(t)); });

vaka('İ1-5 boş kot dışa aktarımda boş kalır, 0 ve eksi korunur (CSV gidiş-dönüş)', () => {
  const csv = buildCSV([{ n: 'A', y: 500000, x: 4500000, z: null }, { n: 'B', y: 500001, x: 4500001, z: 0 }, { n: 'C', y: 500002, x: 4500002, z: -1.5 }]).join('\r\n');
  const r = parseLines(csv); return { z: r.out.map(o => o.z), bad: r.bad };
}, r => { assert.deepEqual(r.z, [null, 0, -1.5]); assert.deepEqual(r.bad, []); });

vaka('İ1-6 "no Y X" satırı', () => parseLines('101 500000 4500000\n500000 4500000 12.5').out,
  o => { assert.equal(o[0].n, '101'); assert.equal(o[0].y, 500000); assert.equal(o[0].z, null); assert.equal(o[1].n, ''); assert.equal(o[1].z, 12.5); });

vaka('İ1-7 iptal edilen kayıt çıktı hakkı yemez', () => {
  const a = []; for (let i = 0; i < 3; i++) { ciktiIzin(); window.onKayit(false); } a.push(ciktiKalan());
  ciktiIzin(); window.onKayit(true); window.onKayit(true); a.push(ciktiKalan()); return a;
}, r => assert.deepEqual(r, [3, 2]));

vaka('İ1-8 1000 noktalık dosya tek kayıtla yazılır', () => {
  let n = 0; const o = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { if (/^pafta\.(noktalar|cizimler)$/.test(k)) n++; return o.call(this, k, v); };
  const lines = [...Array(1000)].map((_, i) => `P${i} ${500000 + i} ${4500000 + i} ${i / 10}`).join('\n');
  M = null; loadPointFile(new TextEncoder().encode(lines), 'b.txt'); if (!$('sheet').hidden && $('lpAc')) $('lpAc').click();
  Storage.prototype.setItem = o; return { n, nokta: UP.length };
}, r => { assert.equal(r.nokta, 1000); assert.ok(r.n <= 2, 'yazma ' + r.n); });

vaka('İ1-9 tek nokta seçiliyken alan hesabı açılmaz', () => {
  UP = [{ n: 'A', y: 0, x: 0, z: 1 }, { n: 'A', y: 10, x: 0, z: 1 }, { n: 'B', y: 10, x: 10, z: 1 }, { n: 'C', y: 0, x: 10, z: 1 }]; saveUser(); bosAlan(); syncUser();
  openPoints.sel = [1]; openPoints(); $('pCalc').click(); return !!$('cVol');
}, r => assert.equal(r, false));

/* ---------------- İkinci inceleme (İ2) ---------------- */
vaka('İ2-01 NCZ daireleri modele, kutuya ve DXF\'e girer', () => {
  T.model([T.nokta('N', 'A', 500000, 4500000, 0), { geometry_kind: 'Circle', layer_name: 'DAIRE', layer_code: 0, color_argb: 0xffffffff, radius: 5, coordinates: [{ x: 500100, y: 4500100, z: 0 }] }]);
  return { box: M.box, dxf: T.dxf(false), __dosya: { 'daire.dxf': T.dxf(false) } };
}, (r, o) => {
  yakin(r.box[2], 500105, 0.01, 'kutu sağ'); yakin(r.box[3], 4500105, 0.01, 'kutu üst');
  const e = ezdxf(path.join(o.CIKTI, 'daire.dxf')).filter(x => x.t === 'CIRCLE'); assert.equal(e.length, 1); yakin(e[0].r, 5, 1e-6); yakin(e[0].c[0], 500100, 1e-4);
}, { dosya: true });

vaka('İ2-02 kotlu çizgi DXF\'te köşe kotlarıyla (3B) yazılır', () => {
  T.model([T.cizgi('KOT', [[500000, 4500000, 10], [500010, 4500000, 15], [500020, 4500005, 20]])]);
  return { __dosya: { 'kot.dxf': T.dxf(false) } };
}, (r, o) => {
  const p = ezdxf(path.join(o.CIKTI, 'kot.dxf')).filter(x => x.t === 'POLYLINE');
  assert.equal(p.length, 1); assert.deepEqual(p[0].v.map(v => v[2]), [10, 15, 20]);
}, { dosya: true });

vaka('İ2-03 gizli katmandaki noktanın kotu görünür noktaya geçmez', () => {
  T.model([T.nokta('GORUNUR', 'V', 500000, 4500000, 1), T.nokta('GIZLI', 'H', 500000, 4500000, 10), T.nokta('GORUNUR', 'W', 500020, 4500020, 3)]);
  T.katman('GIZLI', false); setMode('coord'); const [x, y] = T.ekran(500000, 4500000); tap(x, y); return T.kart();
}, t => { assert.ok(/Nokta V/.test(t), t); assert.ok(!/10\.000/.test(t), t); });

vaka('İ2-04 kullanıcının 0,000 kotu kartta görünür; NCZ\'nin kotsuz noktasında Z gösterilmez', () => {
  T.model([T.nokta('N', 'Z0', 500010, 4500010, 0), T.nokta('N', 'Z5', 500020, 4500020, 5)]);
  UP = [{ n: 'S', y: 500000, x: 4500000, z: 0 }]; syncUser(); setMode('coord');
  let [x, y] = T.ekran(500000, 4500000); tap(x, y); const a = T.kart();
  setMode('coord'); setMode('coord'); [x, y] = T.ekran(500010, 4500010); tap(x, y); return { a, b: T.kart() };
}, r => { assert.ok(/Z \(kot\) 0\.000/.test(r.a), r.a); assert.ok(!/Z \(kot\)/.test(r.b), r.b); });

vaka('1b kabul: sıfır kotlu 2×2 kare, referans −1 → 4 m³ (Ölç → Hacim yolu)', () => {
  UP = [[0, 0], [2, 0], [2, 2], [0, 2]].map(([a, b], i) => ({ n: 'S' + i, y: 500000 + a, x: 4500000 + b, z: 0 })); saveUser(); bosAlan(); syncUser(); fit();
  view.s = 40; fit(); setMode('measure'); UP.forEach(p => { const [x, y] = T.ekran(p.y, p.x); tap(x, y); });
  openCalc.ref = -1; $('mVol').click(); return T.hacim();
}, t => yakin(kazi(t), 4, 0.006, 'sıfır kot'));

vaka('E1 NCZ\'nin kotsuz (0) noktaları hacme sessizce katılmaz', () => {
  T.model([T.nokta('N', 'X', 500005, 4500005, 0)]);
  UP = [[0, 0], [10, 0], [10, 10], [0, 10]].map(([a, b], i) => ({ n: 'K' + i, y: 500000 + a, x: 4500000 + b, z: 5 })); saveUser(); syncUser();
  openCalc.ref = 0; openPoints.sel = []; openPoints(); $('pCalc').click(); return T.pencere();
}, t => { yakin(kazi(t), 500, 0.006, 'kotsuz NCZ noktası katılmamalı'); assert.ok(/0[.,]000|kotsuz|Z=0/i.test(t), 'kullanıcıya bildirilmeli: ' + t); });

vaka('İ2-05 kendini kesen sınırda alan/hacim verilmez, uyarı çıkar', () => {
  bosAlan(); const P = [[0, 0], [10, 10], [0, 10], [10, 0]].map(([y, x], i) => ({ n: 'P' + i, y, x, z: 1 })); openCalc.ref = 0; openCalc('x', P, P, true); return T.pencere();
}, t => { assert.ok(/kendini kesiyor/i.test(t), t); assert.ok(!/Kazı \(üstte kalan\) 100/.test(t), t); });

vaka('İ2-06 PDF otomatik ölçeği yuvarlak bir değer ve çizim o ölçekle yapılır', () => {
  const out = []; [[3, 2], [37, 23], [437, 211], [2300, 1700]].forEach(([w, h]) => {
    T.model([T.cizgi('A', [[500000, 4500000], [500000 + w, 4500000 + h]])]); pdfOpt.scale = 0; pdfOpt.area = 'all'; const F = plotFrame(); out.push([F.sc, F.k, F.crop]);
  }); return out;
}, r => r.forEach(([sc, k, crop]) => {
  const m = sc / Math.pow(10, Math.floor(Math.log10(sc))); assert.ok([1, 2, 2.5, 5].some(v => Math.abs(v - m) < 1e-9), 'yuvarlak değil: 1/' + sc);
  yakin(k, 1000 / sc, 1e-12, 'çizim ölçeği'); assert.equal(crop, false);
}));

vaka('İ2-07 GSI\'da aynı numaraya düşen adlar uyarılır', () => {
  UP = [{ n: '1', y: 500000, x: 4500000, z: 1 }, { n: '01', y: 500001, x: 4500001, z: 2 }]; saveUser(); bosAlan(); syncUser();
  openExport(); $('shBody').querySelector('button[data-f="gsi"]').click(); return T.pencere();
}, t => assert.ok(/aynı/i.test(t), t));

vaka('İ2-08 konum güncellemesi çizim kartını ezmez', () => {
  window.__plusTest = true; UP = [{ n: 'A', y: 500000, x: 4500000, z: 1 }]; saveUser(); bosAlan(); syncUser(); fit();
  konumAc(); onKonum({ lat: 41, lon: 28.5, acc: 4, gps: true }); setMode('draw'); onKonum({ lat: 41, lon: 28.5, acc: 4, gps: true }); return T.kart();
}, t => assert.ok(/Elle çiz/.test(t), t));

vaka('İ2-09 elle çizilmiş kapalı şev üst çizgisiyle şev kübajı düğmesi çıkar', () => {
  UP = [{ n: 'a', y: 0, x: 0, z: 5 }, { n: 'b', y: 10, x: 0, z: 5 }, { n: 'c', y: 5, x: 10, z: 5 }]; US = [{ pts: UP.map(p => ({ ...p })), closed: true, sev: 'su' }]; saveUser(); bosAlan(); syncUser();
  openPoints(); return !!$('pSev');
}, r => assert.equal(r, true));

vaka('İ2-10 noktasız kullanıcı çizimi sığdırmaya ve yakalamaya girer', () => {
  US = [{ pts: [{ y: 500000, x: 4500000 }, { y: 500100, x: 4500100 }], closed: false }]; saveUser(); M = emptyModel(); syncUser();
  return { box: M.box, seg: M.ek.sg.length };
}, r => { yakin(r.box[0], 500000, 1e-6); yakin(r.box[3], 4500100, 1e-6); assert.ok(r.seg >= 4); });

vaka('İ2-11 yalnız yazı bulunan proje boş sayılmaz', () => { UT = [{ y: 500000, x: 4500000, t: 'deneme', h: 1, r: 0 }]; M = emptyModel(); syncUser(); return bosMu(); },
  r => assert.equal(r, false));

vaka('İ2-12 "Sadece görünen katmanlar" kuralı DXF\'te kullanıcı yazıları dahil tutarlı', () => {
  T.model([T.cizgi('A', [[500000, 4500000], [500010, 4500000]]), T.cizgi('B', [[500000, 4500005], [500010, 4500005]])]);
  US = [{ pts: [{ y: 500000, x: 4500010 }, { y: 500005, x: 4500010 }], closed: false }]; UT = [{ y: 500002, x: 4500002, t: 'NOT', h: 1, r: 0 }]; saveUser(); syncUser();
  T.katman('B', false); UL.visible = false;
  const say = s => ['_A', 'B', 'CIZIMLERIM', 'YAZILARIM'].map(l => (s.match(new RegExp('\\r\\n8\\r\\n' + (l[0] === '_' ? l.slice(1) : l) + '\\r\\n', 'g')) || []).length);
  return { hepsi: say(T.dxf(false)), gorunen: say(T.dxf(true)) };
}, r => {
  assert.ok(r.hepsi.every(n => n > 0), 'tümü: ' + r.hepsi); assert.ok(r.gorunen[0] > 0 && r.gorunen.slice(1).every(n => n === 0), 'görünen: ' + r.gorunen);
});

vaka('İ2-13 Plus durumu değişince ilgisiz pencere kapanmaz', () => {
  bosAlan(); openPlus(); closeSheet(); openPoints(); window.onPlusChanged(); return !$('sheet').hidden;
}, r => assert.equal(r, true));

vaka('İ2-16 mağaza fiyatı gelmeden sabit fiyat ve yanlış indirim yazılmaz', () => { bosAlan(); openPlus(); return T.pencere(); },
  t => { assert.ok(!/99,99|799,99/.test(t), t); assert.ok(!/2 ay bedava/.test(t), t); });

vaka('İ2-20 aynı ad ve boyuttaki farklı dosyalar son dosyalarda ayrı tutulur', async () => {
  await sonEkle(new Uint8Array([1, 2, 3]), 'a.ncn'); await sonEkle(new Uint8Array([4, 5, 6]), 'a.ncn'); await sonEkle(new Uint8Array([4, 5, 6]), 'a.ncn');
  return (await sonListe()).length;
}, n => assert.equal(n, 2));

/* ---------------- Dışa aktarma gidiş-dönüş ---------------- */
vaka('NCN / CSV / GSI / Excel: ad, koordinat ve kot korunur', () => {
  const P = [{ n: 'A1', y: 412345.678, x: 4512345.123, z: 12.345 }, { n: 'B_2', y: 412346.001, x: 4512346.002, z: null }, { n: 'C3', y: 412347.5, x: 4512347.25, z: -0.5 }];
  const ncn = P.map(p => `${p.n} ${p.y.toFixed(3)} ${p.x.toFixed(3)}${p.z == null ? '' : ' ' + p.z.toFixed(3)}`).join('\r\n');
  const csv = buildCSV(P).join('\r\n'); const gsi = buildGSI(P); const x = buildXLSX(P);
  const sheet = new TextDecoder().decode(x); return { ncn: parseLines(ncn).out, csv: parseLines(csv).out, gsi, xl: /412345\.678/.test(sheet) && /-0\.5/.test(sheet) };
}, r => {
  for (const k of ['ncn', 'csv']) { assert.deepEqual(r[k].map(o => [o.n, o.y, o.x, o.z]), [['A1', 412345.678, 4512345.123, 12.345], ['B_2', 412346.001, 4512346.002, null], ['C3', 412347.5, 4512347.25, -0.5]], k); }
  assert.ok(/81\.\.00\+0000000412345678/.test(r.gsi[0]) && /83\.\.00\+0000000000012345/.test(r.gsi[0]), r.gsi[0]); assert.ok(!/83\.\./.test(r.gsi[1])); assert.ok(r.xl);
});

vaka('DXF bağımsız okuyucuyla açılır (örnek çizim)', () => { $('demoBtn').click(); return { __dosya: { 'ornek.dxf': T.dxf(false) }, n: M.items.length }; }, (r, o) => {
  const e = ezdxf(path.join(o.CIKTI, 'ornek.dxf')); assert.ok(e.filter(x => x.t === 'POLYLINE').length >= 10); assert.ok(e.filter(x => x.t === 'POINT').length >= 30); assert.ok(e.filter(x => x.t === 'TEXT').length >= 30);
}, { dosya: true });

vaka('Üçgen ağı: 10.000 noktada 1 saniyenin altında ve düzlemde hacim doğru', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const P = [...Array(10000)].map(() => { const y = rnd() * 100, x = rnd() * 100; return { y, x, z: 2 + y / 100 }; });
  P.push({ y: 0, x: 0, z: 2 }, { y: 100, x: 0, z: 3 }, { y: 100, x: 100, z: 3 }, { y: 0, x: 100, z: 2 });
  const t0 = performance.now(), tr = delaunay(P), ms = performance.now() - t0; const v = volume(P, tr, 0); return { ms, v: v.cut, a: v.area };
}, r => { yakin(r.a, 10000, 0.01, 'alan'); yakin(r.v, 25000, 0.05, 'hacim'); assert.ok(r.ms < 1000, r.ms.toFixed(0) + ' ms'); });


/* ---------------- Düzeltmelerle gelen davranışlar ---------------- */
vaka('Yay: açılar radyansa dereceye çevrilir, DXF\'e ARC yazılır', () => {
  T.model([T.nokta('N', 'A', 500000, 4500000, 0), { geometry_kind: 'Arc', layer_name: 'YAY', layer_code: 0, color_argb: 0xffffffff, radius: 10, start_angle: 0, end_angle: Math.PI / 2, coordinates: [{ x: 500050, y: 4500050, z: 0 }] }]);
  const it = M.items.find(i => i.kind === 'Arc'); return { uc: [it.xy[0], it.xy[it.xy.length - 1]], yay: M.yay, __dosya: { 'yay.dxf': T.dxf(false) } };
}, (r, o) => {
  yakin(r.uc[0][0], 500060, 1e-6); yakin(r.uc[1][1], 4500060, 1e-6); assert.equal(r.yay, 1);
  const a = ezdxf(path.join(o.CIKTI, 'yay.dxf')).find(x => x.t === 'ARC'); yakin(a.a[0], 0, 1e-6); yakin(a.a[1], 90, 1e-6); yakin(a.r, 10, 1e-9);
}, { dosya: true });

vaka('Kendini kesen sınır: "tüm üçgen ağı" ayrı ve açıkça adlandırılmış seçenek', () => {
  bosAlan(); const P = [[0, 0], [10, 10], [0, 10], [10, 0]].map(([y, x], i) => ({ n: 'P' + i, y, x, z: 1 })); openCalc.ref = 0; openCalc('x', P, P, true);
  const kirmizi = !!KESIS; $('cSinirsiz').click(); return { kirmizi, t: T.pencere() };
}, r => { assert.ok(r.kirmizi); assert.ok(/sınır dikkate alınmadan \(ağın tamamı\)/.test(r.t), r.t); yakin(kazi(r.t), 100, 0.006); });

vaka('E1: kotsuz NCZ noktaları kullanıcı isterse 0,000 kotla katılır', () => {
  T.model([T.nokta('N', 'X', 500005, 4500005, 0)]);
  UP = [[0, 0], [10, 0], [10, 10], [0, 10]].map(([a, b], i) => ({ n: 'K' + i, y: 500000 + a, x: 4500000 + b, z: 5 })); saveUser(); syncUser();
  openCalc.ref = 0; openPoints(); $('pCalc').click(); $('cBel').click(); return T.pencere();
}, t => { yakin(kazi(t), 333.33, 0.006); assert.ok(/senin isteğinle/.test(t)); });

vaka('Aynı yerde iki görünür nokta: kartta seçim sunulur', () => {
  T.model([T.nokta('A', 'P1', 500000, 4500000, 1), T.nokta('B', 'P2', 500000, 4500000, 2), T.nokta('A', 'P3', 500010, 4500010, 3)]);
  setMode('coord'); const [x, y] = T.ekran(500000, 4500000); tap(x, y); const a = T.kart(); $('cAlt').querySelectorAll('button')[1].click(); return { a, b: T.kart() };
}, r => { assert.ok(/Bu yerde 2 nokta/.test(r.a), r.a); assert.ok(/Nokta P2/.test(r.b) && /Z \(kot\) 2\.000/.test(r.b), r.b); });

vaka('GSI uyarısında "Yine de yaz" dosyayı yazar ve tek hak düşer', () => {
  UP = [{ n: '1', y: 500000, x: 4500000, z: 1 }, { n: '01', y: 500001, x: 4500001, z: 2 }]; saveUser(); bosAlan(); syncUser();
  openExport(); $('shBody').querySelector('button[data-f="gsi"]').click(); $('gsiYaz').click(); return { kalan: ciktiKalan(), acik: !$('sheet').hidden };
}, r => { assert.equal(r.kalan, 2); assert.equal(r.acik, false); });

vaka('Plus fiyatı: yıllığın aya düşen tutarı mağaza biçimiyle yazılır', () => [
  ayaBol('₺799,99', 799.99), ayaBol('799,99 TL', 799.99), ayaBol('$54.99', 54.99), ayaBol('Rp 1.299.000', 1299000), ayaBol('₺800', 800), ayaBol('', NaN)],
r => assert.deepEqual(r, ['₺66,67', '66,67 TL', '$4.59', 'Rp 108.250', '₺67', '']));

vaka('Plus fiyatı: indirim gerçek fiyatlardan hesaplanır', () => [
  plusFiyat({ ay: '99,99 ₺', yil: '799,99 ₺' }).ind, plusFiyat({ ay: '₺99,99', yil: '₺999,99', ayS: '99.99', yilS: '999.99' }).ind,
  plusFiyat({ ay: '$4.99', yil: '$54.99' }).ind, plusFiyat({ ay: '1.299,99 TL', yil: '9.999,99 TL' }).ind, plusFiyat({ ay: '99,99 ₺' }).ind, fiyatSayi('1.299,99 ₺')],
r => assert.deepEqual(r, ['4 ay bedava', '2 ay bedava', '%8 indirimli', '4 ay bedava', '', 1299.99]));

vaka('Yalnızca yaklaşık konum izni: uyarı gösterilir, varış bildirilmez', () => {
  window.__plusTest = true; bosAlan(); konumAc(); onKonum({ lat: 41, lon: 28.5, acc: 3, gps: false, kaba: true }); HEDEF = { n: 'H', y: KON.y + 0.5, x: KON.x }; onKonum({ lat: 41, lon: 28.5, acc: 3, gps: false, kaba: true }); return T.kart();
}, t => { assert.ok(/yalnızca yaklaşık konum izni/.test(t), t); assert.ok(!/Hedefe vardın/.test(t), t); });

vaka('Nokta dosyası: sütun sırası önizlemesi, X Y sırası uyarısı ve seçimle doğru okuma', () => {
  M = null; loadPointFile(new TextEncoder().encode('A 4500000.5 500000.25 10\nB 4500001 500001 11\n'), 'ters.txt'); const a = T.pencere();
  $('lpSira').querySelector('button[data-v="nXYZ"]').click(); const b = T.pencere(); $('lpAc').click(); return { a, b, p: UP[0] };
}, r => { assert.ok(/sütunlar ters olabilir/.test(r.a), r.a); assert.ok(!/ters olabilir/.test(r.b)); assert.equal(r.p.y, 500000.25); assert.equal(r.p.x, 4500000.5); assert.equal(r.p.z, 10); });

vaka('Kullanıcı yazısı eklenince sığdırma kutusuna girer', () => {
  UP = [{ n: 'A', y: 500000, x: 4500000, z: 1 }]; saveUser(); bosAlan(); syncUser(); UT.push({ y: 500300, x: 4500200, t: 'NOT', h: 1, r: 0 }); saveUT(); return M.box;
}, b => { yakin(b[2], 500300, 1e-6); yakin(b[3], 4500200, 1e-6); });

vaka('PDF küçük ve büyük çizimde hatasız üretilir (A4 ve A3)', () => {
  const o = []; for (const [w, pap] of [[2, 'A4'], [40, 'A3'], [3000, 'A4']]) {
    T.model([T.cizgi('A', [[500000, 4500000], [500000 + w, 4500000 + w / 2]]), T.nokta('A', 'P', 500000, 4500000, 1)]); pdfOpt.paper = pap; pdfOpt.scale = 0;
    const b = buildPDF(false); o.push(String.fromCharCode(...b.slice(0, 5)) + ' ' + (b.length > 5000)); } return o;
}, r => r.forEach(x => assert.equal(x, '%PDF- true')));

vaka('Telefon yan çevrilince sağdaki düğmelerin hepsi çizim alanında kalır', () => {
  T.model([T.cizgi('A', [[500000, 4500000], [500100, 4500020]]), T.nokta('A', 'P', 500100, 4500010, 1)]);
  const k = $('fabs').parentElement; k.style.cssText += ';flex:none;height:200px;min-height:0'; resize(); fit();
  const c = k.getBoundingClientRect(), B = [...$('fabs').children].map(e => e.getBoundingClientRect());
  return { boy: c.height, n: B.length, disarida: B.filter(b => b.top < c.top || b.bottom > c.bottom || b.left < c.left || b.right > c.right).length, sag: toS(M.box[2], 0)[0], sol: Math.min(...B.map(b => b.left)) - c.left };
}, r => { yakin(r.boy, 200, 1); assert.equal(r.n, 7); assert.equal(r.disarida, 0); assert.ok(r.sag < r.sol, `çizim ${r.sag}, düğmeler ${r.sol}`); });

vaka('DWG açılmak istenince ne yapılacağı yazar', async () => {
  loadBytes(new Uint8Array([65, 67, 49, 48]), 'a.dwg'); await new Promise(r => setTimeout(r, 150)); return $('toast').textContent;
}, t => assert.match(t, /DWG dosyası açılamadı.*DXF ya da NCZ/));

// DXF metni: [kod, değer] çiftlerinden
const DXF = `window.DX = (bol) => { const S = (ad, ...n) => [0, 'SECTION', 2, ad, ...n.flat(), 0, 'ENDSEC'];
  return Object.entries(bol).flatMap(([k, v]) => S(k, v)).concat([0, 'EOF']).join('\\r\\n') + '\\r\\n'; };
  window.DB = t => new TextEncoder().encode(t);
  window.KAT = (ad, renk, bayrak) => [0, 'LAYER', 2, ad, 70, bayrak || 0, 62, renk];
  window.AC = async (icerik, ad) => { M = null; loadBytes(typeof icerik === 'string' ? DB(icerik) : icerik, ad || 'a.dxf'); await new Promise(r => setTimeout(r, 200)); return M; };`;
const dxfVaka = (ad, fn, dogrula) => vaka(ad, new Function('arg', `${DXF}; return (${fn.toString()})(arg);`), dogrula);

dxfVaka('DXF açılır: çizgi, yaylı köşe, daire, yay, katman rengi ve kapalı katman', async () => {
  const m = await AC(DX({ TABLES: [KAT('YOL', 1), KAT('GİZLİ', -3), KAT('DONUK', 2, 1)].flat(), ENTITIES: [0, 'LINE', 8, 'YOL', 10, 500000, 20, 4500000, 30, 5, 11, 500030, 21, 4500040, 31, 6,
    0, 'LWPOLYLINE', 8, 'YOL', 90, 2, 70, 0, 10, 500000, 20, 4500000, 42, 1, 10, 500010, 20, 4500000, 0, 'CIRCLE', 8, 'GİZLİ', 10, 500005, 20, 4500005, 40, 3,
    0, 'ARC', 8, 'DONUK', 10, 500000, 20, 4500000, 40, 10, 50, 350, 51, 5, 0, 'LINE', 67, 1, 8, 'KAGIT', 10, 0, 20, 0, 11, 9, 21, 9] }));
  const y = m.items.find(i => i.kind === 'Polyline'), a = m.items.find(i => i.kind === 'Arc');
  return { n: m.items.length, kat: m.layers.map(l => [l.name, l.color, l.visible]), zs: m.items[0].zs, yayAlt: Math.min(...y.xy.map(p => p[1])), a0: a.egri.a0, a1: a.egri.a1, kart: $('toast').textContent };
}, r => {
  assert.equal(r.n, 4); assert.deepEqual(Object.fromEntries(r.kat.map(k => [k[0], k[2]])), { YOL: true, 'GİZLİ': false, DONUK: false }); assert.equal(r.kat.find(k => k[0] === 'YOL')[1], 'rgb(255,0,0)');
  assert.deepEqual(r.zs, [5, 6]); yakin(r.yayAlt, 4499995, 0.02); yakin(r.a0, 350, 1e-6); yakin(r.a1, 365, 1e-6);
});

dxfVaka('DXF blokları: iç içe, döndürülmüş, ölçekli ve aynalı yerleşir; 0 katmanı bloğunkini alır', async () => {
  const m = await AC(DX({ BLOCKS: [0, 'BLOCK', 2, 'ic', 10, 1, 20, 0, 0, 'LINE', 8, '0', 62, 0, 10, 1, 20, 0, 11, 3, 21, 0, 0, 'ENDBLK', 0, 'BLOCK', 2, 'DIS', 10, 0, 20, 0, 0, 'INSERT', 8, '0', 62, 0, 2, 'IC', 10, 5, 20, 0, 50, 90, 0, 'ENDBLK'],
    ENTITIES: [0, 'INSERT', 8, 'DEMIR', 62, 3, 2, 'dis', 10, 500000, 20, 4500000, 41, 2, 42, 2, 0, 'INSERT', 8, 'AYNA', 2, 'DIS', 10, 500000, 20, 4500000, 41, -1] }));
  return m.items.map(i => [i.L.name, i.color, i.xy.map(p => [+(p[0] - 500000).toFixed(6), +(p[1] - 4500000).toFixed(6)])]);
}, r => assert.deepEqual(r, [['DEMIR', 'rgb(0,255,0)', [[10, 0], [10, 4]]], ['AYNA', '#e8e8e8', [[-5, 0], [-5, 2]]]].map((x, i) => i ? [x[0], r[1][1], x[2]] : x)));

dxfVaka('DXF Netcad nokta adları bağlanır; belirsiz ve elle taşınmış adlar bağlanmaz', async () => {
  const N = (x, y, z) => [0, 'POINT', 8, 'NOKTA', 10, 500000 + x, 20, 4500000 + y, 30, z], A = (t, x, y) => [0, 'TEXT', 8, 'NADI', 10, 500000 + x, 20, 4500000 + y, 40, 1, 1, t], dx = t => -(0.4 * t.length + 0.06);
  const ad = m => m.items.filter(i => i.kind === 'Point').map(i => i.name), P = [['P1', 0, 0], ['P2', 20, 3], ['P10', 40, 9], ['P11', 60, 1], ['P100', 80, 5]];
  const a = ad(await AC(DX({ ENTITIES: P.flatMap(([t, x, y], i) => [...N(x, y, 10 + i), ...A(t, x + dx(t), y + 0.1)]) })));
  const b = ad(await AC(DX({ ENTITIES: P.flatMap(([t, x, y], i) => [...N(x, y, 10 + i), ...A(t, x + dx(t), y + 0.1)]).concat(N(0.1, 0, 5)) })));
  const c = ad(await AC(DX({ ENTITIES: P.flatMap(([t, x, y], i) => [...N(x, y, 10 + i), ...A(t, x + dx(t) + i * 0.7, y + 0.1 + i * 0.3)]) })));
  return { a, b, c };
}, r => { assert.deepEqual(r.a, ['P1', 'P2', 'P10', 'P11', 'P100']); assert.deepEqual(r.b, ['', 'P2', 'P10', 'P11', 'P100', '']); assert.deepEqual(r.c, ['', '', '', '', '']); });

dxfVaka("Pafta'nın yazdığı DXF geri açılınca nokta adları, kotlar ve çizgiler aynı kalır", async () => {
  T.model([T.nokta('KOT', 'K1', 500000, 4500000, 12.5), T.nokta('KOT', 'ŞEV 2', 500040, 4500010, 13.25), T.cizgi('DUVAR', [[500000, 4500000, 1], [500040, 4500010, 2], [500020, 4500030, 3]], true), T.yazi('YAZI', 'ÖRNEK', 500010, 4500010, 2)]);
  const m = await AC(T.dxf(false)); return m.items.filter(i => i.L.name !== 'PAFTA_DAMGA').map(i => [i.kind, i.L.name, i.name || i.text, i.kind === 'Point' ? i.z : null, i.zs || null, i.closed]);
}, r => assert.deepEqual(r.sort(), [['Point', 'KOT', 'K1', 12.5, null, false], ['Point', 'KOT', 'ŞEV 2', 13.25, null, false], ['Polygon', 'DUVAR', '', null, [1, 2, 3], true], ['Text', 'YAZI', 'ÖRNEK', null, null, false]].sort()));

dxfVaka('DXF: Windows-1254 yazı, çok satırlı MTEXT, adsız uzantı, milimetre uyarısı ve ikili dosya mesajı', async () => {
  const latin = t => Uint8Array.from(t, c => ({ 'Ş': 0xDE, 'İ': 0xDD, 'Ğ': 0xD0 }[c] || c.charCodeAt(0)));
  const a = (await AC(latin(DX({ ENTITIES: [0, 'TEXT', 8, 'YAZI', 10, 500000, 20, 4500000, 40, 2, 1, 'İŞLİ %%d', 0, 'MTEXT', 8, 'YAZI', 10, 500000, 20, 4500020, 40, 2, 71, 1, 1, '{\\fArial|b0;Bir}\\PIki'] })), 'paylasilan')).items.map(i => i.text);
  await AC(DX({ HEADER: [9, '$INSUNITS', 70, 4], ENTITIES: [0, 'LINE', 8, '0', 10, 0, 20, 0, 11, 9000, 21, 4000] })); const b = $('toast').textContent;
  await AC('AutoCAD Binary DXF\r\n\x1a\0xxxx'); const c = $('toast').textContent; await AC(DX({ ENTITIES: [] })); return { a, b, c, d: $('toast').textContent, m: M };
}, r => { assert.deepEqual(r.a, ['İŞLİ °', 'Bir', 'Iki']); assert.match(r.b, /milimetre/); assert.match(r.c, /ASCII DXF/); assert.match(r.d, /çizim bulunamadı/); assert.equal(r.m, null); });

vaka('Plus ekranı: kilitli araca basınca o aracın kutusu, doğrudan açılınca kısa açıklama çıkar; Plus etkinken ikisi de yok', () => {
  const kutu = () => ($('shBody').querySelector('.plusw') || {}).textContent || '', not = () => ($('shBody').querySelector('.plusb + .note') || {}).textContent || '', liste = () => [...$('shBody').querySelectorAll('.plusg span')].map(e => e.textContent), r = { arac: {} };
  for (const t of ['azim', 'yazi', 'semt', 'olcu']) { openTools(); $('shBody').querySelector(`[data-t="${t}"]`).click(); r.arac[t] = [kutu(), not()]; }
  konumAc(); r.arac.konum = [kutu(), not()]; openPlus('antet'); r.arac.antet = [kutu(), not()];
  localStorage.setItem('pafta.cikti', JSON.stringify({ ay: new Date().getFullYear() + '-' + (new Date().getMonth() + 1), n: PLUS_FREE })); r.izin = ciktiIzin(); r.arac.cikti = [kutu(), not()];
  needPlus(); r.diger = [kutu(), not()]; openPlus(); r.duz = [kutu(), not()]; r.liste = liste(); r.hak = PLUS_FREE;
  window.__plusTest = true; openPlus(); r.etkin = [kutu(), not(), !!$('shBody').querySelector('.plusb')]; r.etkinListe = liste(); return r;
}, r => {
  const bas = { azim: "Azimutla çizim Plus'ta.", yazi: "Yazı ekleme Plus'ta.", semt: "Semt ve mesafe Plus'ta.", olcu: "Kenar ölçüleri Plus'ta.", konum: "Konumum Plus'ta.", antet: "PDF alt bilgisi Plus'ta.", cikti: `Bu ayki ${r.hak} ücretsiz çıktın bitti` };
  for (const k in bas) { assert.ok(r.arac[k][0].startsWith(bas[k]), k + ': ' + r.arac[k][0]); assert.equal(r.arac[k][1], '', k); }
  assert.equal(r.izin, false); assert.deepEqual(r.diger, ["Bu araç Pafta Plus'ta.", '']); assert.equal(r.duz[0], ''); assert.ok(r.duz[1].startsWith(`Ücretsiz sürümde ayda ${r.hak} çıktı alırsın`));
  assert.deepEqual(r.etkin, ['', '', false]); assert.equal(r.liste.length, 8); assert.ok(r.liste.includes("PDF'te adın ya da firman")); assert.deepEqual(r.etkinListe, r.liste);
});

vaka('KML: koordinat dönüşümü bağımsız hesapla (PROJ) santimetre altında aynı; ED50 dönüşümü tersiyle tutar', () => {
  const a = [['itrf', 30, 419990, 4539030], ['itrf', 45, 372000, 4262000], ['itrf6', 27, 668000, 4543000], ['ed3', 30, 419990, 4539030], ['ed6', 33, 485000, 4420000]].map(([s, d, y, x]) => kmlCoz(s, d)(y, x));
  const e = wgsToEd50(39.5, 32.1); return { a, g: ed50ToWgs(e[0], e[1]), il: [ilYakin(40.98, 29.05)[0], ilYakin(39.92, 32.82)[0], ilYakin(38.45, 27.2)[0]] };
}, r => {
  const b = [[40.982182949, 29.049292599], [38.481817305, 43.533066712], [41.020897424, 28.998159869], [40.980501160, 29.048903819], [39.928315874, 32.824124520]];
  b.forEach((q, i) => { yakin(r.a[i][0], q[0], 5e-8, 'enlem ' + i); yakin(r.a[i][1], q[1], 5e-8, 'boylam ' + i); });
  yakin(r.g[0], 39.5, 1e-7); yakin(r.g[1], 32.1, 1e-7); assert.deepEqual(r.il, ['İstanbul', 'Ankara', 'İzmir']);
});

vaka('KML içeriği: katman klasörleri, nokta adı ve kotu, yazı, kapalı alan; gizli katman ve ülke dışı nesne yazılmaz', () => {
  T.model([T.cizgi('BİNA', [[420000, 4539000], [420020, 4539000], [420020, 4539018]], true), T.cizgi('BİNA', [[420100, 4539000], [420120, 4539000]], false), T.nokta('NİRENGİ', 'P<1>', 419990, 4539030, 54.321), T.yazi('YAZI', 'ADA 101 & 5', 420090, 4539028, 3), T.cizgi('GİZLİ', [[420000, 4539000], [420001, 4539001]], false), T.cizgi('BLOK', [[1, 2], [3, 4]], false)]);
  T.katman('GİZLİ', false); UP = [{ n: 'K1', y: 420005, x: 4539005, z: 12 }]; US = [{ pts: [{ y: 420000, x: 4539000 }, { y: 420010, x: 4539010 }, { y: 420000, x: 4539010 }], closed: true }]; syncUser();
  const r = buildKML(true, 'itrf', 30), d = new DOMParser().parseFromString(r.kml, 'text/xml'), ad = e => (e.querySelector(':scope > name') || {}).textContent || '';
  const p = [...d.querySelectorAll('Placemark')].find(e => ad(e) === 'P<1>'), h = [...d.querySelectorAll('LineString coordinates')][0].textContent.split(' ');
  return { hata: d.querySelectorAll('parsererror').length, klasor: [...d.querySelectorAll('Folder')].map(ad), nokta: p.querySelector('coordinates').textContent, not: p.querySelector('description').textContent, yazi: [...d.querySelectorAll('Placemark')].some(e => ad(e) === 'ADA 101 & 5'), kapali: h.length === 4 && h[0] === h[3],
    stil: [...d.querySelectorAll('styleUrl')].every(e => d.getElementById(e.textContent.slice(1))), atla: r.atla, tum: buildKML(false, 'itrf', 30).kml.includes('GİZLİ'), renk: [kmlRenk('#123456'), kmlRenk('rgb(255,0,16)')] };
}, r => {
  assert.equal(r.hata, 0); assert.deepEqual(r.klasor, ['BİNA', 'NİRENGİ', 'YAZI', 'Girilen noktalar', 'Çizimlerim']); assert.match(r.nokta, /^29\.04929\d+,40\.98218\d+,54\.321$/); assert.match(r.not, /Y 419990\.000, X 4539030\.000, Z 54\.321/);
  assert.ok(r.yazi && r.kapali && r.stil && r.tum); assert.equal(r.atla, 1); assert.deepEqual(r.renk, ['563412', '1000ff']);
});

vaka('KML penceresi: il seçilmeden çıktı yok, seçim hatırlanır, hak bir kez düşer; yerel koordinatta açıklama çıkar; dilim ön eki ve dosya projeksiyonu tanınır', async () => {
  const r = {}, kay = []; saveBytes = (n, b, m) => { kay.push([n, m, new TextDecoder().decode(b).slice(0, 5)]); ciktiDus(); };
  const iller = () => [...$('shBody').querySelectorAll('[data-k=dom] button')].map(b => b.innerText.replace(/\s+/g, ' ')), bekle = ms => new Promise(f => setTimeout(f, ms));
  T.model([T.cizgi('A', [[420000, 4539000], [420020, 4539018]], false)]); openExport(); $('shBody').querySelector('[data-f="kml"]').click(); r.once = [$('kmGo').disabled, iller()];
  [...$('shBody').querySelectorAll('[data-k=dom] button')].find(b => /DOM 30/.test(b.textContent)).click(); r.sonra = [$('kmGo').disabled, $('kmNot').textContent]; $('kmGo').click(); await bekle(120); r.kay = kay.slice(); r.kalan = ciktiKalan();
  openKML(true); r.hatirla = $('shBody').querySelector('[data-k=dom] [aria-pressed=true]').dataset.v; [...$('shBody').querySelectorAll('[data-k=sis] button')].find(b => b.dataset.v === 'itrf6').click(); r.alti = [$('kmGo').disabled, iller().length];
  T.model([T.cizgi('A', [[100, 200], [150, 260]], false)]); openKML(true); r.yerel = T.pencere();
  T.model([T.cizgi('A', [[10420000, 4539000], [10420020, 4539018]], false)]); kmlOpt = { sis: 'itrf', dom: null }; openKML(true); r.onek = $('kmNot').textContent;
  r.dosya = ['ITRF / 3 / Zone 11', 'ED50 / 6 / Zone 36', 'ED50-HGK / 3 / Zone 33', 'Undefined / Undefined / Zone 39'].map(kmlDosyaSis); return r;
}, r => {
  assert.equal(r.once[0], true); assert.ok(r.once[1].includes('İstanbul DOM 30')); assert.equal(r.sonra[0], false); assert.match(r.sonra[1], /İstanbul yakını/);
  assert.deepEqual(r.kay, [['test.kml', 'application/vnd.google-earth.kml+xml', '<?xml']]); assert.equal(r.kalan, 2); assert.equal(r.hatirla, '30'); assert.deepEqual(r.alti, [true, 4]);
  assert.match(r.yerel, /yerel ya da mevzi/); assert.match(r.onek, /İstanbul yakını/);
  assert.deepEqual(r.dosya, [{ sis: 'itrf', dom: 33 }, { sis: 'ed6', dom: 33 }, { sis: 'ed3', dom: 33 }, null]);
});

vaka('KML açma: Pafta KML\'si geri açılınca koordinat, ad, kot, renk ve kapalı alan aynı; KMZ (sıkıştırılmış) ve Google Earth biçemi de okunur', async () => {
  T.model([T.cizgi('BİNA', [[420000, 4539000], [420020, 4539000], [420020, 4539018]], true), T.nokta('NİRENGİ', 'P.1', 419990, 4539030, 54.321), T.yazi('YAZI', 'ADA 101 & 5', 420090, 4539028, 3)]);
  const bekle = ms => new Promise(f => setTimeout(f, ms)), ac = async (b, n) => { M = null; loadBytes(b, n); for (let i = 0; i < 40 && (!M || !$('busy').hidden); i++) await bekle(25); return M && M.items.map(i => [i.kind, i.L.name, i.name || i.text, i.xy.map(q => q.map(v => Math.round(v * 100) / 100)), i.closed, i.color, i.z]); };
  const k = new TextEncoder().encode(buildKML(true, 'itrf', 30).kml), a = await ac(k, 'x.kml'), t = $('toast').textContent, proj = kmlDosyaSis(M.proj);
  // KMZ: tarayıcının sıkıştırmasıyla küçük bir ZIP kurulur
  const z = new Uint8Array(await new Response(new Blob([k]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()), ad = new TextEncoder().encode('doc.kml');
  const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(8, 8, true); h.setUint32(18, z.length, true); h.setUint32(22, k.length, true); h.setUint16(26, ad.length, true);
  const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(10, 8, true); c.setUint32(20, z.length, true); c.setUint32(24, k.length, true); c.setUint16(28, ad.length, true);
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, 1, true); e.setUint16(10, 1, true); e.setUint32(12, 46 + ad.length, true); e.setUint32(16, 30 + ad.length + z.length, true);
  const zip = new Uint8Array(await new Blob([h.buffer, ad, z, c.buffer, ad, e.buffer]).arrayBuffer()), b = await ac(zip, 'x.kmz');
  const g = await ac(new TextEncoder().encode('<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Arazi</name><Style id="s1"><LineStyle><color>ff00ffff</color></LineStyle></Style><StyleMap id="m"><Pair><key>normal</key><styleUrl>#s1</styleUrl></Pair></StyleMap><Placemark><name>Tarla</name><styleUrl>#m</styleUrl><Polygon><outerBoundaryIs><LinearRing><coordinates>\n 32.80,39.90,0 32.81,39.90,0 32.81,39.91,0 32.80,39.90,0 </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>'), 'e.kml');
  await ac(new TextEncoder().encode('<kml><Document></Document></kml>'), 'bos.kml'); return { a, t, proj, ayni: JSON.stringify(a) === JSON.stringify(b), g, bos: $('toast').textContent };
}, r => {
  assert.deepEqual(r.a.map(i => i.slice(0, 3)), [['Polygon', 'BİNA', ''], ['Point', 'NİRENGİ', 'P.1'], ['Text', 'YAZI', 'ADA 101 & 5']]); assert.deepEqual(r.a[0][3], [[420000, 4539000], [420020, 4539000], [420020, 4539018]]); assert.equal(r.a[0][4], true);
  assert.deepEqual(r.a[1][3], [[419990, 4539030]]); assert.equal(r.a[1][6], 54.321); assert.match(r.t, /ITRF96 3°, DOM 30/); assert.deepEqual(r.proj, { sis: 'itrf', dom: 30 }); assert.ok(r.ayni, 'KMZ');
  assert.deepEqual(r.g.map(i => [i[0], i[1], i[2], i[5]]), [['Polygon', 'Arazi', '', 'rgb(255,255,0)'], ['Text', 'Arazi', 'Tarla', 'rgb(255,255,0)']]); assert.equal(r.g[0][3].length, 3); assert.match(r.bos, /çizim bulunamadı/);
});

vaka('Alan dönüm olarak da yazılır: ölçüm, elle çizim ve hesap penceresi; küçük alanda yazılmaz', async () => {
  bosAlan(); const kare = (a, b) => [[0, 0], [a, 0], [a, b], [0, b]].map(([y, x]) => ({ n: '', y: 500000 + y, x: 4500000 + x, z: null }));
  meas = kare(50, 40).map(p => ({ x: p.y, y: p.x })); showMeasure(); const o = $('card').innerText; meas = kare(5, 4).map(p => ({ x: p.y, y: p.x })); showMeasure(); const k = $('card').innerText; meas = [];
  drw = kare(100, 50); showDraw(); const d = $('card').innerText; drw = []; openCalc('t', kare(35, 100), [], true); return { o, k, d, h: T.pencere() };
}, r => { assert.match(r.o, /2000\.00 m²\s+Dönüm \(dekar\)\s+2\.00/); assert.doesNotMatch(r.k, /Dönüm/); assert.match(r.d, /5000\.00 m²\s+Dönüm \(dekar\)\s+5\.00/); assert.match(r.h, /3500\.00 m²\s+Dönüm \(dekar\)\s*3\.50/); });

vaka('GeoJSON açma: parsel dosyası ada/parsel adıyla, delikli ve çoklu alanlar, metre koordinatlı dosya; bozuk dosyada mesaj', async () => {
  const bekle = ms => new Promise(f => setTimeout(f, ms)), ac = async (j, n) => { M = null; $('toast').textContent = ''; loadBytes(new TextEncoder().encode(typeof j === 'string' ? j : JSON.stringify(j)), n); for (let i = 0; i < 40 && !$('toast').textContent; i++) await bekle(25);
    return { n: M && M.items.map(i => [i.kind, i.L.name, i.name || i.text, i.xy.length]), y: M && M.items[0] && M.items[0].xy[0], p: M && kmlDosyaSis(M.proj), t: $('toast').textContent }; };
  const h = (x, y, d) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]], F = (g, p) => ({ type: 'Feature', geometry: g, properties: p });
  return [await ac({ type: 'FeatureCollection', features: [F({ type: 'Polygon', coordinates: [h(29.05, 40.98, .001), h(29.0502, 40.9802, .0002)] }, { ParselNo: '7', Ada: '115', Alan: '1.234,56', Nitelik: 'Tarla' })], crs: { type: 'name', properties: { name: 'EPSG:4326' } } }, 'parsel.geojson'),
    await ac(F({ type: 'MultiPolygon', coordinates: [[h(32.8, 39.9, .001)], [h(32.81, 39.9, .001)]] }, { ada: 0, parsel: 12 }), 'a.json'),
    await ac({ type: 'FeatureCollection', crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::5254' } }, features: [F({ type: 'Point', coordinates: [420000, 4539000, 12.5] }, { name: 'P.1' }), F({ type: 'LineString', coordinates: [[420000, 4539000], [420010, 4539000]] }, {})] }, 'm.geojson'),
    await ac('{"type":"FeatureCollection","features":[]}', 'b.geojson'), await ac('{bozuk', 'c.geojson')];
}, r => {
  assert.deepEqual(r[0].n, [['Polygon', 'PARSEL', '', 4], ['Text', 'PARSEL', '115/7', 1], ['Polygon', 'PARSEL', '', 4]]); assert.deepEqual(r[0].p, { sis: 'itrf', dom: 30 }); assert.match(r[0].t, /DOM 30/);
  assert.deepEqual(r[1].n.map(i => i[2]), ['', '12', '']); assert.deepEqual(r[1].p, { sis: 'itrf', dom: 33 }); assert.deepEqual(r[2].y, [420000, 4539000]); assert.deepEqual(r[2].p, { sis: 'itrf', dom: 30 }); assert.equal(r[2].n[0][2], 'P.1');
  assert.match(r[3].t, /çizim bulunamadı/); assert.match(r[4].t, /bozuk/);
});

vaka('Altlık görüntü: GeoTIFF (LZW, JPEG, Deflate) koordinatına oturur; konum dosyalı görüntü, ECW ve bozuk dosya', async () => {
  const B = {'lzw': 'SUkqAAgAAAARAAABAwABAAAAUAAAAAEBAwABAAAAMAAAAAIBAwADAAAA2gAAAAMBAwABAAAABQAAAAYBAwABAAAAAgAAABUBAwABAAAAAwAAABwBAwABAAAAAQAAAD0BAwABAAAAAgAAAEIBAwABAAAAIAAAAEMBAwABAAAAIAAAAEQBBAAGAAAA7AAAAEUBAwAGAAAA4AAAAFMBAwADAAAABAEAAA6DDAADAAAACgEAAIKEDAAGAAAAIgEAAK+HAwAgAAAAUgEAALGHAgAUAAAAkgEAAAAAAAAIAAgACACYAMMA0gB7AJgAnACmAQAAPgIAAAEDAADTAwAATgQAAOYEAAABAAEAAQAAAAAAAADwPwAAAAAAAPA/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgKIZQQAAAACqUFFBAAAAAAAAAAABAAEAAAAHAAAEAAABAAEAAQQAAAEAAQACBLGHDQAAAAEIsYcGAA0ABggAAAEAjiMADAAAAQCGFAQMAAABACkjVFVSRUYgLyBUTTMwfFRVUkVGfACAPp9DwAQWDQeEQmFQuGQ2HQ+IQWBQSIxWLReMQ+JxmOR2PQ6Nx+RSOOSGSSeUQ2TSmWS2Vy2YSSXzGaR2ZzWcRabzmeSCBz2gRGd0GiRKf0WkQih0me0umTmnU+avoFRSpUWqVar0Gs1usVWvUSu2GgWOyTyzWecWm1TS2W2YW+4Sy5XOUXW7TKwXm43u+XS/X+74HBSSAoA+n0PABBYNB4RCQhCYZDYdD4hEYbAoJEoZC4tGY1G4nA45BoxH5FI4dFJHIZJKZTJpFKJVL45LI/LphNYlMo5NJtO47FZnPKBD5xG51QaDQ41RaNPKRGaVS5tTYtT6hMKlEqpVZVV4jWa1JK5EK9X5FYYfY7JMQVPpzaaA+rXJ7dTLjLbnO7hbKJd6jdZ/fKtfrbgJfeblhK3gr3iJXiqTjMbesfkJHhrtlLLjqdmMzks3nLVnqnoNDh9JGctf9PFoCIACn0PABBYNB4RCYVC4Y9gMxIZEYlE4NAoJFIxGYLDohGo9EotH5FC45I5NB5DJ5PJZVJpTLZFLJhH5fM41MptGZrOYpOJ5E53P4jPqFDKDRYVRKRCaPS4PSqdFYHUYbD6pC6bVKhVKzUa3Ua7Tq/TrDS7HS7LSLPSAUCovV4Q9ntHbhKLddbjc7xdrfe7ldL3bb7eL/e4rd8MAMLicFicVesZiMNi8NjcTlMDkr9kMrmsJnMzg7rmLxlsnoNLntHqLrps3gNTorhpNbqtnrLhAQIA+gUPABBYNB4RCYVC4ZDYdD4hBYFBIjFYtF4xD4nGY5HY9Do3H5FI45IZJJ5RDZNKZZLZXLZhJJfMZpHZnNZxFpvOZ5IIHPaBEZ3QaJEp/RaRCKHSZ7S6ZOadT6lU6pVatV6xWa1W65Xa9X7BYbFY7JZbNZ7RabVaYCIA+gUPABBYNB4RCQhCYZDYdD4hEYbAoJEoZC4tGY1G4nA45BoxH5FI4dFJHIZJKZTJpFKJVL45LI/LphNYlMo5NJtO47FZnPKBD5xG51QaDQ41RaNPKRGaVS5tTYtT6hMKlEqpVZVV4jWa1JK5EK9X5FYYfY7JabVa7Zbbdb7hcblc7pdbtd7xeb1e75fb9f8BgcFg8JeYCgAKBQ8AEFg0HhEJhULhj2ezEhkRiUTg0CgkUjEZgsOiEaj0Si0fkULjkjk0HkMnk8llUmlMtkUsmEfl8zjUym0Zms5ik4nkTnc/iM+oUMoNFhVEpEJo9Lg9Kp0VgdRhsPqkLptUqFUrNRrdRrtOr9OsNLsdLstIs9Xtltt1vuFxuVzul1u13vF5vV7vl9v1/wGBwWDwmFw2HwUBA', 'jpeg': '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', 'def': 'SUkqAAgAAAAQAAABAwABAAAAUAAAAAEBAwABAAAAMAAAAAIBAwADAAAAzgAAAAMBAwABAAAACAAAAAYBAwABAAAAAgAAABEBBAACAAAA3AAAABUBAwABAAAAAwAAABYBAwABAAAAIgAAABcBBAACAAAA1AAAABwBAwABAAAAAQAAAD0BAwABAAAAAgAAAFMBAwADAAAA5AAAAA6DDAADAAAA6gAAAIKEDAAGAAAAAgEAAK+HAwAgAAAAMgEAALGHAgAUAAAAcgEAAAAAAAAIAAgACABNAAAAMwAAAIYBAADTAQAAAQABAAEAAAAAAAAA8D8AAAAAAADwPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAICiGUEAAAAAqlBRQQAAAAAAAAAAAQABAAAABwAABAAAAQABAAEEAAABAAEAAgSxhw0AAAABCLGHBgANAAYIAAABAI4jAAwAAAEAhhQEDAAAAQApI1RVUkVGIC8gVE0zMHxUVVJFRnwAeJztzyEBACAQADE0ikD0D/WKFofZGmzmrh/O+mN8E74N34Zvw7fh2/Bt+DZ8G76N2b4F34Zvw7fh2/Bt+DZ8G74N34Zvw7fxAApMO6F4nO3PIQEAAAjAMDSKQPQPhaLFEXwNNtlxoeLG+EX4Zfhl+GX4Zfhl+GX4ZXz7LteEEmE='};
  const bekle = ms => new Promise(f => setTimeout(f, ms)), ac = async (ad, b) => { $('toast').textContent = ''; closeSheet(); loadBytes(b, ad); for (let i = 0; i < 200 && !(($('toast').textContent || !$('sheet').hidden) && $('busy').hidden); i++) await bekle(25); return $('toast').textContent || T.pencere(); };
  const coz = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), renk = (Y, X) => { const k = ALT.k, u = (Y - k[2]) / k[0], v = (X - k[5]) / k[4]; return [...ALT.im.getContext('2d').getImageData(Math.floor(u), Math.floor(v), 1, 1).data].slice(0, 2).map(q => q > 128); }, r = {};
  for (const n of ['lzw', 'jpeg', 'def']) { bosAlan(); ALT = null; const t = await ac(n + '.tif', coz(B[n])); r[n] = { t, kutu: ALT.box.map(q => +q.toFixed(3)), p: kmlDosyaSis(M.proj), sol: renk(420010, 4539040), sag: renk(420070, 4539010) }; }
  T.model([T.cizgi('S', [[420000, 4539000], [420080, 4539000], [420080, 4539048], [420000, 4539048]], true)]); ALT = null; const c = document.createElement('canvas'); c.width = 80; c.height = 48; c.getContext('2d').fillRect(0, 0, 80, 48);
  const png = new Uint8Array(await (await new Promise(f => c.toBlob(f))).arrayBuffer()); r.ister = await ac('orto.png', png); r.wld = await ac('orto.pgw', new TextEncoder().encode('1,0\r\n0\r\n0\r\n-1,0\r\n420000,5\r\n4539047,5\r\n')); r.kutu = ALT.box.slice();
  openLayers(); r.katman = T.pencere(); $('shBody').querySelector('#lAltOp button[data-v="50"]').click(); r.op = ALT.op; r.pdf = buildPDF(false).length > 1000; $('lAltSil').click(); r.sil = ALT; closeSheet();
  r.uzak = await ac('uzak.tif', (() => { const m = coz(B.def); bosAlan(); T.model([T.cizgi('S', [[600000, 4539000], [600080, 4539000]], false)]); return m; })()); ALT = null;
  r.ecw = await ac('ada.ecw', new Uint8Array(40)); r.bozuk = await ac('b.tif', coz(B.lzw).slice(0, 300)); r.kalan = ALT; closeSheet(); return r;
}, r => {
  for (const n of ['lzw', 'jpeg', 'def']) { assert.match(r[n].t, /eklendi/); assert.deepEqual(r[n].kutu, [420000, 4539000, 420080, 4539048]); assert.deepEqual(r[n].p, { sis: 'itrf', dom: 30 }); assert.deepEqual(r[n].sol, [true, true], n); assert.deepEqual(r[n].sag, [false, false], n); }
  assert.match(r.ister, /orto\.jgw/); assert.match(r.wld, /eklendi/); assert.deepEqual(r.kutu, [420000, 4539000, 420080, 4539048]); assert.match(r.katman, /Altlık: orto\.png/); assert.equal(r.op, 0.5); assert.ok(r.pdf); assert.equal(r.sil, null);
  assert.match(r.uzak, /180 km uzakta/); assert.match(r.ecw, /GeoTIFF/); assert.match(r.bozuk, /açılamadı/); assert.equal(r.kalan, null);
});

vaka('Excel açma: başlıklı, başlıksız, virgüllü ve kendi çıktımız; sütunlar kendiliğinden bulunur', async () => {
  const B = {'sirali': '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', 'metin_sayi': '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', 'yazar': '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', 'bos': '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'}, coz = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), r = {};
  for (const k in B) r[k] = parseLines(xlsxMetin(coz(B[k]))).out.map(p => [p.n, p.y, p.x, p.z]);
  r.kendi = parseLines(xlsxMetin(buildXLSX([{ n: 'A&1', y: 420000.1234, x: 4539000.5, z: null }, { n: 'B', y: 420001, x: 4539001, z: 3 }]))).out.map(p => [p.n, p.y, p.x, p.z]);
  UP = []; US = []; bosAlan(); loadBytes(coz(B.sirali), 'liste.xlsx'); r.pencere = T.pencere(); $('lpAc').click(); r.n = UP.length;
  $('toast').textContent = ''; loadBytes(coz(B.bos), 'bos.xlsx'); r.bos = $('toast').textContent; loadBytes(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 1, 1, 1]), 'eski.xls'); r.eski = $('toast').textContent;
  loadBytes(coz(B.sirali).slice(0, 900), 'yarim.xlsx'); r.yarim = $('toast').textContent; r.kmz = xlsxMi(coz(B.sirali), 'x.kmz'); r.adsiz = xlsxMi(coz(B.sirali), 'dosya'); UP = []; US = []; saveUser(); return r;
}, r => {
  const P = [['P.1', 420000.123, 4539000.456, 54.321], ['P.2', 420010.5, 4539020.25, null], ['NO 3', 420030, 4539040, 0]];
  assert.deepEqual(r.sirali, P); assert.deepEqual(r.metin_sayi, P); assert.deepEqual(r.yazar, [P[0]]); assert.deepEqual(r.kendi, [['A&1', 420000.1234, 4539000.5, null], ['B', 420001, 4539001, 3]]);
  assert.match(r.pencere, /3 okunabilen nokta/); assert.equal(r.n, 3); assert.match(r.bos, /okunabilen nokta yok/); assert.match(r.eski, /xlsx/); assert.match(r.yarim, /Excel dosyası okunamadı/); assert.equal(r.kmz, false); assert.equal(r.adsiz, true);
});

vaka('Yoğun çizimde parmak hareketi: karede en çok bir çizim, yazı ve noktalar hareket sırasında çizilmez, dokunuş kilitlenmez', async () => {
  const L = ['0', 'SECTION', '2', 'ENTITIES'];
  for (let i = 0; i < 60000; i++) { const x = 500000 + i % 300 * 5, y = 4500000 + Math.floor(i / 300) * 5, k = '8\nK' + i % 9;
    if (i % 5 === 0) L.push('0', 'TEXT', k, '10', x, '20', y, '40', 2, '1', 'Ø12/' + i % 40); else if (i % 5 === 1) L.push('0', 'POINT', k, '10', x, '20', y); else L.push('0', 'LINE', k, '10', x, '20', y, '11', x + 4, '21', y + 3); }
  L.push('0', 'ENDSEC', '0', 'EOF', ''); loadBytes(new TextEncoder().encode(L.join('\n')), 'y.dxf'); await new Promise(f => setTimeout(f, 60)); while (!$('busy').hidden) await new Promise(f => setTimeout(f, 30));
  const bekle = ms => new Promise(f => setTimeout(f, ms)), bitsin = async () => { for (let i = 0; i < 600; i++) { await bekle(20); if (!kayan && !kare && !hazirlik && KOP && kopTam(KOP)) return true; } return false; }; const ilk = await bitsin();
  cv.setPointerCapture = () => {}; const r = cv.getBoundingClientRect(), ol = (t, id, x, y, b = id === 1) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, isPrimary: b, clientX: r.left + x, clientY: r.top + y, bubbles: true }));
  zoomAt(12, 200, 300); await bitsin(); let ciz = 0, is = 0; const B = bas, H = hazirla; bas = y => { ciz++; B(y); }; hazirla = k => { is++; H(k); };
  setMode('measure'); ol('pointerdown', 1, 100, 200); ol('pointerup', 1, 100, 200); ol('pointerdown', 1, 150, 260); ol('pointerup', 1, 150, 260); const olcum = meas.length; ciz = is = 0;
  const s0 = view.s; ol('pointerdown', 1, 80, 300); ol('pointerdown', 2, 320, 300); for (let i = 1; i <= 100; i++) { ol('pointermove', 1, 80 + i, 300); ol('pointermove', 2, 320 - i, 300); } const aninda = ciz; await bekle(60); const hareket = [ciz, is]; ol('pointerup', 1, 180, 300); ol('pointerup', 2, 220, 300); const kuculdu = s0 / view.s, son = await bitsin(), sonra = is;
  // telefon bir parmağın kalktığını bildirmezse (izin penceresi, bildirim) sonraki dokunuş takılı kalmamalı
  ol('pointerdown', 7, 50, 50, false); const tx = view.tx, s1 = view.s; ol('pointerdown', 1, 200, 300); ol('pointermove', 1, 230, 300); ol('pointermove', 1, 260, 300); ol('pointerup', 1, 260, 300); const kaydi = Math.round(view.tx - tx), ayni = view.s === s1; bas = B; hazirla = H; await bitsin();
  return { ilk, agir: M.agir, olcum, aninda, hareket, kuculdu, son, sonra, kaydi, ayni, genel: !!GENEL };
}, r => { assert.deepEqual([r.ilk, r.agir, r.olcum, r.aninda, r.son, r.kaydi, r.ayni, r.genel], [true, true, 2, 0, true, 60, true, true]); assert.ok(r.hareket[0] <= 5, 'hareket sırasında ' + r.hareket[0] + ' çizim'); assert.equal(r.hareket[1], 0); assert.ok(r.kuculdu > 5, 'küçülme ' + r.kuculdu); assert.equal(r.sonra, 1); });

vaka('Parmak: kaydırma, iki parmakla küçültme (biri düğmenin ya da ölçüm kartının üstündeyken de), kalktığı bildirilmeyen parmak takılı kalmaz', async () => {
  try { new Touch({ identifier: 1, target: cv }); } catch (e) { return { yok: true }; } // Safari motoru sayfadan dokunma olayı kurdurmuyor
  $('demoBtn').click(); await new Promise(f => setTimeout(f, 800)); const p = { cv: cv, dugme: $('zIn'), kart: $('card'), serit: document.querySelector('header') || document.body };
  let P = []; const yolla = (tip, hedef, degisen) => { const e = new TouchEvent(tip, { touches: P, targetTouches: P.filter(t => t.target === hedef), changedTouches: [degisen], bubbles: true, cancelable: true }); hedef.dispatchEvent(e); return e.defaultPrevented; };
  const kon = (id, h, x, y) => { const t = new Touch({ identifier: id, target: h, clientX: x, clientY: y }); P.push(t); return yolla('touchstart', h, t); };
  const git = L => { P = P.map(t => { const q = L.find(l => l[0] === t.identifier); return q ? new Touch({ identifier: t.identifier, target: t.target, clientX: q[1], clientY: q[2] }) : t; }); return yolla('touchmove', P[0].target, P[0]); };
  const kaldir = (id, tip = 'touchend') => { const t = P.find(q => q.identifier === id); P = P.filter(q => q !== t); yolla(tip, t.target, t); }, r = cv.getBoundingClientRect(), y = r.top + 200, o = {};
  let a = view.tx; kon(1, p.cv, 100, y); git([[1, 140, y]]); git([[1, 180, y]]); kaldir(1); o.kaydi = Math.round(view.tx - a);
  setMode('measure'); kon(2, p.cv, 120, y); kaldir(2); kon(3, p.cv, 200, y + 60); kaldir(3); o.olcum = meas.length; o.kart = !$('card').hidden;
  const kucult = (h1, h2) => { const s = view.s; kon(4, h1, 60, y - 60); kon(5, h2, 360, y + 300); for (let i = 1; i <= 10; i++) git([[4, 60 + i * 13, y - 60 + i * 13], [5, 360 - i * 13, y + 300 - i * 15]]); kaldir(4); kaldir(5); return +(s / view.s).toFixed(1); };
  o.ikisi = kucult(p.cv, p.cv); o.dugmede = kucult(p.cv, p.dugme); o.kartta = kucult(p.kart, p.cv); o.serit = kucult(p.serit, p.kart); o.olcumDurur = meas.length;
  // tek parmak düğmedeyse çizim karışmaz
  const s0 = view.s, t0 = view.tx; o.engel = kon(6, p.dugme, 380, y); git([[6, 300, y]]); kaldir(6); o.dugmeSerbest = view.s === s0 && view.tx === t0;
  // iki parmağın kalktığı hiç bildirilmedi: sonraki tek parmak yine kaydırır, dokunuş yine ölçer
  kon(7, p.cv, 100, y); kon(8, p.cv, 200, y); P = []; a = view.tx; const s1 = view.s; kon(9, p.cv, 100, y); git([[9, 150, y]]); git([[9, 160, y]]); kaldir(9); o.takilmaz = [Math.round(view.tx - a), view.s === s1]; kon(10, p.cv, 150, y + 20); kaldir(10); o.sonOlcum = meas.length; return o;
}, r => { if (r.yok) return; assert.deepEqual(r, { kaydi: 80, olcum: 2, kart: true, ikisi: r.ikisi, dugmede: r.ikisi, kartta: r.ikisi, serit: r.ikisi, olcumDurur: 2, engel: false, dugmeSerbest: true, takilmaz: [60, true], sonOlcum: 3 }); assert.ok(r.ikisi > 2, 'küçülme ' + r.ikisi); });

vaka('Büyük çizim: 120 bin nesne hızlı açılır, kaydırırken saklanan resim kullanılır, durunca yeniden çizilir; nokta eklemek çizimi baştan kurmaz', async () => {
  const L = ['0', 'SECTION', '2', 'ENTITIES'];
  for (let i = 0; i < 120000; i++) { const x = 500000 + i % 400, y = 4500000 + Math.floor(i / 400), k = '8\nK' + i % 7;
    if (i % 3 === 0) L.push('0', 'CIRCLE', k, '10', x, '20', y, '40', .4); else if (i % 3 === 1) L.push('0', 'LINE', k, '10', x, '20', y, '11', x + .8, '21', y + .5);
    else L.push('0', 'LWPOLYLINE', k, '70', 1, '10', x, '20', y, '10', x + .7, '20', y, '10', x + .7, '20', y + .7); }
  L.push('0', 'ENDSEC', '0', 'EOF', ''); const t0 = performance.now(); loadBytes(new TextEncoder().encode(L.join('\n')), 'b.dxf');
  await new Promise(f => setTimeout(f, 60)); while (!$('busy').hidden) await new Promise(f => setTimeout(f, 30)); const sn = (performance.now() - t0) / 1000;
  const resim = () => ctx.getImageData(0, 0, cv.width, cv.height).data, fark = (a, b) => { let n = 0, k = 0; for (let i = 3; i < a.length; i += 4) { if (a[i] > 60 || b[i] > 60) k++; if (Math.abs(a[i] - b[i]) > 90) n++; } return n / Math.max(k, 1); };
  const bitsin = async () => { for (let i = 0; i < 600; i++) { await new Promise(f => setTimeout(f, 20)); if (!kayan && !kare && !hazirlik && KOP && kopTam(KOP)) return; } throw new Error('çizim bitmedi'); };
  const kiyas = async () => { M.agir = true; draw(); await bitsin(); const a = resim(); M.agir = false; draw(); const b = resim(); M.agir = true; draw(); await bitsin(); return fark(a, b); }; await bitsin();
  const T1 = M.t, agir = M.agir, n = M.items.length; let say = 0; const eski = hazirla; hazirla = k => { say++; eski(k); };
  draw(); const bos = say; view.tx += 15; kayCiz(); view.tx += 15; kayCiz(); const kayarken = say; await new Promise(f => setTimeout(f, 400)); await bitsin(); const durunca = say;
  const uzak = await kiyas(); zoomAt(40, 200, 300); await bitsin(); const yakin_ = await kiyas(); fit(); addPoint({ n: 'q', y: 500001, x: 4500001, z: 1 }); hazirla = eski;
  return { sn, agir, n, bos, kayarken, durunca, uzak, yakin_, taban: M.t === T1, yak: (() => { snapOn = { end: true }; const [x, y] = toS(500000.8 + 1, 4500000.5); return snap(x, y).snapped; })() };
}, r => { assert.ok(r.sn < 20, 'açılış ' + r.sn); assert.ok(r.uzak < .02, 'uzaktan görünüm farkı ' + r.uzak); assert.equal(r.yakin_, 0); assert.deepEqual([r.agir, r.n, r.bos, r.kayarken, r.durunca, r.taban, r.yak], [true, 120000, 0, 0, 1, true, true]); });

vaka('Çok uzakta kalmış birkaç nesne varsa çizim işin yerine odaklanır; Tümü ikinci basışta hepsini gösterir', () => {
  const N = []; for (let i = 0; i < 600; i++) N.push({ geometry_kind: 'Line', layer_name: 'A', layer_code: 0, color_argb: null, coordinates: [{ x: 500000 + i % 30, y: 4500000 + i / 30, z: 0 }, { x: 500001 + i % 30, y: 4500001 + i / 30, z: 0 }] });
  const ac = ek => { M = buildModel({ entities: N.concat(ek).map(e => ({ ...e })), layer_names: ['A'], layer_colors: [0xffffffff] }, 'x'); syncUser(); showApp(); resize(); fit(); };
  ac([]); const yok = !M.odak, s0 = view.s; ac([{ geometry_kind: 'Line', layer_name: 'A', layer_code: 0, color_argb: null, coordinates: [{ x: 620000, y: 4400000, z: 0 }, { x: 620010, y: 4400000, z: 0 }] }]);
  const s1 = view.s; $('zFit').click(); const s2 = view.s; $('zFit').click(); return { yok, ayni: Math.abs(s1 / s0 - 1) < .01, hepsi: s2 < s0 / 100, geri: Math.abs(view.s / s1 - 1) < 1e-9 };
}, r => assert.deepEqual(r, { yok: true, ayni: true, hepsi: true, geri: true }));

vaka('Dosya arşivi: NCZ / NCN ile DWG / DXF ayrı kutuda, yıldızlı başta ve kalıcı, uzun liste kısaltılır, arama ve silme', async () => {
  const koy = (n, sa) => sonIs(['son', 'veri'], 'readwrite', t => { const k = n + '|1'; t.objectStore('son').put({ k, name: n, size: 10, ts: Date.now() - sa * 36e5 }); t.objectStore('veri').put({ k, bytes: new Uint8Array([1]) }); });
  for (const [n, sa] of [['a.NCZ', 5], ['b.ncn', 6], ['c.ncz', 7], ['d.ncz', 8], ['e.ncz', 9], ['x.dwg', 1], ['y.dxf', 2], ['l.xlsx', 3], ['k.kml', 4]]) await koy(n, sa);
  await sonCiz(); const oku = q => { const o = []; [...$(q).children].forEach(e => { if (e.matches('.sonh')) o.push([e.firstChild.textContent]); else if (e.matches('.sonk')) o[o.length - 1].push(...[...e.querySelectorAll('.nm')].map(x => x.textContent), e.querySelector('.sontum') ? '+' : ''); }); return o; };
  const ilk = oku('sonList'); await sonYildiz('e.ncz|1'); const yildiz = oku('sonList').find(g => g[0] === 'NCZ / NCN')[1]; $('sonList').querySelector('.sontum').click(); await new Promise(f => setTimeout(f, 150)); const hepsi = oku('sonList').find(g => g[0] === 'NCZ / NCN').length;
  await openRecent(); $('sonAraK').value = 'X.DWG'; $('sonAraK').oninput(); await new Promise(f => setTimeout(f, 150)); const ara = oku('sonIc'); $('sonIc').querySelector('.del').click(); await new Promise(f => setTimeout(f, 200)); const kalan = (await sonListe()).length;
  await sonEkle(new TextEncoder().encode('1 500000 4500000 5'), 'z.ncn'); const z = (await sonListe()).find(o => o.name === 'z.ncn'); await sonYildiz(z.k); await sonEkle(new TextEncoder().encode('1 500000 4500000 5'), 'z.ncn'); const korundu = (await sonListe()).find(o => o.name === 'z.ncn').s;
  return { ilk, yildiz, hepsi, ara, kalan, korundu };
}, r => { assert.deepEqual(r.ilk, [['DWG / DXF', 'x', 'y', ''], ['Excel / CSV / TXT', 'l', ''], ['KML / GeoJSON', 'k', ''], ['NCZ / NCN', 'a', 'b', 'c', '+']]); assert.equal(r.yildiz, 'e'); assert.equal(r.hepsi, 7); assert.deepEqual(r.ara, [['DWG / DXF', 'x', '']]); assert.equal(r.kalan, 8); assert.equal(r.korundu, true); });

// Büyük projelerde eksik kalan nesneler (1.9.1'e kadar hiç çizilmiyordu)
dxfVaka('Tarama: halkalar, delik, yay kenarı, desen; blokla döner; yakalanmaz, KML ve DXF çıktısını bozmaz', async () => {
  const kare = (a, b, c) => [92, 2, 72, 0, 73, 1, 93, 4, 10, a, 20, b, 10, a + c, 20, b, 10, a + c, 20, b + c, 10, a, 20, b + c, 97, 0];
  const m = await AC(DX({ BLOCKS: [0, 'BLOCK', 2, 'T', 10, 0, 20, 0, 0, 'HATCH', 8, '0', 62, 3, 10, 0, 20, 0, 30, 0, 2, 'ANSI31', 70, 0, 91, 1, ...kare(0, 0, 10), 75, 0, 76, 1, 52, 0, 41, 1, 77, 0, 78, 1, 53, 0, 43, 0, 44, 0, 45, 0, 46, 2, 79, 2, 49, 1, 49, -0.5, 98, 0, 0, 'ENDBLK'],
    ENTITIES: [0, 'LINE', 8, 'A', 10, 500000, 20, 4500000, 11, 500100, 21, 4500000,
      0, 'HATCH', 8, 'DOLU', 62, 1, 10, 0, 20, 0, 30, 0, 2, 'SOLID', 70, 1, 71, 0, 91, 3, ...kare(500000, 4500000, 30), ...kare(500010, 4500010, 10), ...kare(500013, 4500013, 4), 75, 0, 76, 1, 98, 1, 10, 500001, 20, 4500001,
      0, 'HATCH', 8, 'YAY', 10, 0, 20, 0, 30, 0, 2, 'SOLID', 70, 1, 91, 1, 92, 1, 93, 2, 72, 1, 10, 500060, 20, 4500000, 11, 500050, 21, 4500000, 72, 2, 10, 500055, 20, 4500000, 40, 5, 50, 180, 51, 360, 73, 1, 97, 0, 75, 1, 76, 1, 98, 0,
      0, 'INSERT', 8, 'BLK', 2, 'T', 10, 500040, 20, 4500040, 50, 90] }));
  const t = m.items.filter(i => i.tara), alan = it => { let a = 0, p = null, ilk = null; it.halka((x, y, b, s) => { x -= 500000; y -= 4500000; if (b) ilk = [x, y]; else a += p[0] * y - x * p[1]; p = [x, y]; if (s) a += x * ilk[1] - ilk[0] * y; }); return a / 2; };
  view.s = 8; view.tx = 100 - (500040 - M.ox) * 8; view.ty = 300 + (4500040 - M.oy) * 8; draw(); const px = ctx.getImageData(Math.round((100 - 40) * dpr), Math.round((300 - 40) * dpr), Math.round(30 * dpr), Math.round(30 * dpr)).data; let yesil = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 1] > px[i] + 10) yesil++;
  const ek = snap(...toS(500010, 4500010)); return { n: m.items.length, tur: t.map(i => [i.L.name, i.tara, i.color, i.h.length, +alan(i).toFixed(2)]), b: t.find(i => i.L.name === 'BLK').xy.map(c => [Math.round(c[0] - 500000), Math.round(c[1] - 4500000)]), un: m.unsupported, yesil, ek: ek.snapped, dxf: (T.dxf(false).match(/HATCH|POLYLINE/g) || []).length, ilkYol: M.paths[0].tara > 0 };
}, r => {
  assert.equal(r.n, 4); assert.deepEqual(r.un, {}); assert.deepEqual(r.tur.map(t => t.slice(0, 4)), [['DOLU', 1, 'rgb(255,0,0)', 3], ['YAY', 1, '#e8e8e8', 1], ['BLK', 2, 'rgb(0,255,0)', 1]].map((x, i) => i === 1 ? ['YAY', 1, r.tur[1][2], 1] : x));
  assert.equal(r.tur[0][4], 900 - 100 + 16); yakin(r.tur[1][4], Math.PI * 25 / 2, .3); assert.equal(r.tur[2][4], 100); // delik ters yönde, içindeki ada yine dolu
  assert.deepEqual(r.b.sort(), [[30, 40], [30, 50], [40, 40], [40, 50]]); assert.ok(r.yesil > 50, 'desen çizilmedi'); assert.equal(r.ek, false); assert.equal(r.dxf, 1); assert.equal(r.ilkYol, true);
});

dxfVaka('Oklu not, çoklu çizgi ve tablo çizilir; ayrı dosyadaki çizim (xref) ve çizilemeyenler kullanıcıya söylenir', async () => {
  const m = await AC(DX({ BLOCKS: [0, 'BLOCK', 2, '*T1', 10, 0, 20, 0, 0, 'TEXT', 8, '0', 10, 1, 20, -1, 40, 1, 1, 'Hücre', 0, 'ENDBLK', 0, 'BLOCK', 2, 'MIMARI', 70, 4, 10, 0, 20, 0, 1, 'C:\\proje\\mimari.dwg', 0, 'ENDBLK'],
    ENTITIES: [0, 'MULTILEADER', 8, 'NOT', 300, 'CONTEXT_DATA{', 40, 1, 10, 500020, 20, 4500020, 41, 2, 140, 1, 290, 1, 304, 'Şev\\Püstü', 12, 500020, 22, 4500022, 32, 0, 13, 1, 23, 0, 171, 1, 302, 'LEADER{', 290, 1, 10, 500015, 20, 4500020, 30, 0, 11, 1, 21, 0, 40, 4, 304, 'LEADER_LINE{', 10, 500000, 20, 4500000, 30, 0, 91, 0, 305, '}', 303, '}', 301, '}', 91, -1023410175, 41, 4,
      0, 'MLINE', 8, 'ML', 2, 'STANDARD', 40, 2, 70, 0, 71, 1, 72, 2, 73, 2, 10, 500000, 20, 4500050, 11, 500000, 21, 4500050, 31, 0, 12, 1, 22, 0, 13, 0, 23, 1, 74, 1, 41, 0, 75, 0, 74, 1, 41, -2, 75, 0, 11, 500010, 21, 4500050, 31, 0, 12, 1, 22, 0, 13, 0, 23, 1, 74, 1, 41, 0, 75, 0, 74, 1, 41, -2, 75, 0,
      0, 'ACAD_TABLE', 8, 'TB', 2, '*T1', 10, 500100, 20, 4500100, 11, 1, 21, 0, 0, 'INSERT', 8, 'X', 2, 'MIMARI', 10, 0, 20, 0, ...Array(60).fill([0, '3DSOLID', 8, 'K']).flat(), 0, 'WIPEOUT', 8, 'K'] }));
  const toast = $('toast').textContent, i = m.items.map(i => [i.kind, i.L.name, i.text, i.xy.map(c => [+(c[0] - 500000).toFixed(3), +(c[1] - 4500000).toFixed(3)])]); openAbout(); return { i, toast, bilgi: $('shBody').textContent, un: m.unsupported, dis: m.dis, renk: m.items[0].color };
}, r => {
  assert.deepEqual(r.i[0], ['Polyline', 'NOT', '', [[0, 0], [15, 20], [19, 20]]]); assert.equal(r.renk, 'rgb(255,0,0)'); assert.equal(r.i[1][0], 'Polygon'); assert.deepEqual(r.i.slice(2, 4).map(a => a[2]), ['Şev', 'üstü']); assert.deepEqual(r.i[2][3], [[20, 20]]);
  assert.deepEqual(r.i.slice(4, 6).map(a => a[3]), [[[0, 50], [10, 50]], [[0, 48], [10, 48]]]); assert.deepEqual(r.i[6], ['Text', 'TB', 'Hücre', [[101, 99]]]); assert.equal(r.i.length, 7);
  assert.deepEqual(r.dis, ['mimari.dwg']); assert.deepEqual(r.un, { '3DSOLID': 60 }); assert.match(r.toast, /1 ayrı dosya \(xref\) eksik/); assert.match(r.bilgi, /Gösterilemeyen:.*60 3B katı/); assert.match(r.bilgi, /xref\):.*mimari\.dwg/);
});

dxfVaka('Başka programın nesnesi (Civil 3D yüzeyi, güzergâhı): saklı resminden, kendi katmanı ve kotuyla çizilir', async () => {
  const B = []; const i32 = v => B.push(...new Uint8Array(new Int32Array([v]).buffer)), f = (...a) => a.forEach(v => B.push(...new Uint8Array(new Float64Array([v]).buffer))), kay = (t, is) => { const b = B.length; i32(0); i32(t); is(); B.splice(b, 4, ...new Uint8Array(new Int32Array([B.length - b]).buffer)); };
  i32(0); i32(9); kay(16, () => i32(1)); kay(14, () => i32(256)); kay(6, () => { i32(3); f(500000, 4500000, 10, 500010, 4500000, 11, 500010, 4500010, 12); }); kay(14, () => i32(1)); kay(7, () => { i32(3); f(500020, 4500000, 0, 500030, 4500000, 0, 500025, 4500010, 0); });
  kay(29, () => f(1, 0, 0, 100, 0, 1, 0, 200, 0, 0, 1, 0, 0, 0, 0, 1)); kay(38, () => { f(500000, 4500000, 0, 0, 0, 1, 1, 0, 0); for (const c of '0+000.00\0\0') B.push(c.charCodeAt(0), 0); i32(8); i32(1); f(3, 1, 0, 1); }); kay(31, () => { }); kay(2, () => f(500050, 4500050, 0, 5, 0, 0, 1));
  B.splice(0, 4, ...new Uint8Array(new Int32Array([B.length]).buffer)); const h = B.map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(''), p = []; for (let i = 0; i < h.length; i += 254) p.push(310, h.slice(i, i + 254));
  const m = await AC(DX({ TABLES: [...KAT('0', 7), ...KAT('C-TOPO-MINR', 2)], ENTITIES: [0, 'ACAD_PROXY_ENTITY', 8, 'C-TOPO', 90, 498, 92, B.length, ...p, 93, 16, 310, 'FFFF', 0, 'ACAD_PROXY_ENTITY', 8, 'C-TOPO', 90, 498, 93, 16, 310, 'FFFF', 0, 'ACAD_PROXY_ENTITY', 8, 'BOZUK', 92, 40, 310, '2800000009000000FFFFFF7F06000000FFFFFF7F00000000'] }));
  return { i: m.items.map(i => [i.kind, i.L.name, i.color, i.text, i.h, i.zs || null, [i.xy[0][0] - 500000, i.xy[0][1] - 4500000]]), un: m.unsupported };
}, r => {
  assert.deepEqual(r.i[0], ['Polyline', 'C-TOPO-MINR', 'rgb(255,255,0)', '', 0, [10, 11, 12], [0, 0]]); assert.deepEqual(r.i[1].slice(0, 3), ['Polygon', 'C-TOPO-MINR', 'rgb(255,0,0)']);
  assert.deepEqual(r.i[2], ['Text', 'C-TOPO-MINR', 'rgb(255,0,0)', '0+000.00', 3, null, [100, 200]]); assert.deepEqual([r.i[3][0], r.i[3][6]], ['Polygon', [55, 50]]); assert.equal(r.i.length, 4); assert.equal(r.un.ACAD_PROXY_ENTITY, 2);
});

dxfVaka('Yalnızca kâğıt alanında (layout) çizimi olan dosya boş açılmaz; model varsa kâğıt alanı karışmaz', async () => {
  const k = [0, 'LINE', 67, 1, 8, 'KAGIT', 10, 0, 20, 0, 11, 9, 21, 9, 0, 'POLYLINE', 67, 1, 8, 'KAGIT', 70, 0, 0, 'VERTEX', 67, 1, 8, 'KAGIT', 10, 1, 20, 1, 0, 'VERTEX', 67, 1, 8, 'KAGIT', 10, 2, 20, 2, 0, 'SEQEND', 67, 1], a = (await AC(DX({ BLOCKS: [], ENTITIES: k }))).items.length;
  return [a, (await AC(DX({ BLOCKS: [], ENTITIES: [...k, 0, 'LINE', 8, 'MODEL', 10, 0, 20, 0, 11, 9, 21, 9] }))).items.map(i => i.L.name)];
}, r => assert.deepEqual(r, [2, ['MODEL']]));

vaka('Büyük proje eksiksiz açılır: bloklardan gelen 1,5 milyon nesne 3 GB bellekli telefonda da sınıra takılmaz', async () => {
  const L = [0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 2, 'B', 10, 0, 20, 0]; for (let i = 0; i < 1000; i++) L.push(0, 'LINE', 8, '0', 10, i % 40, 20, i / 40 | 0, 11, i % 40 + .7, 21, (i / 40 | 0) + .4); L.push(0, 'ENDBLK', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  for (let i = 0; i < 1499; i++) L.push(0, 'INSERT', 8, 'K' + i % 7, 2, 'B', 10, 500000 + i % 40 * 45, 20, 4500000 + (i / 40 | 0) * 30); L.push(0, 'LINE', 8, 'SON', 10, 500000, 20, 4500000, 11, 500001, 21, 4500001, 0, 'ENDSEC', 0, 'EOF', '');
  const t0 = performance.now(); loadBytes(new TextEncoder().encode(L.join('\n')), 'proje.dxf'); await new Promise(f => setTimeout(f, 60)); while (!$('busy').hidden) await new Promise(f => setTimeout(f, 50)); const son = M.items[M.items.length - 1]; return { sinir: DXF_SINIR, n: M.items.length, son: son.L.name, xy: son.xy, t: $('toast').textContent, sn: (performance.now() - t0) / 1000 };
}, r => { assert.ok(r.sinir >= 1500000); assert.equal(r.n, 1499001); assert.equal(r.son, 'SON'); assert.deepEqual(r.xy, [[500000, 4500000], [500001, 4500001]]); assert.ok(!/çok büyük/.test(r.t), r.t); assert.ok(r.sn < 40, r.sn + ' sn'); });

vaka('Yenilikler penceresi: güncellemeden sonra bir kez çıkar, bütün simgeleri vardır, ilk kurulumda çıkmaz', async () => {
  await new Promise(ok => setTimeout(ok, 1900)); const r = { p: T.pencere(), ham: $('shBody').innerHTML, n: $('shBody').querySelectorAll('.plusg svg').length, bos: [...$('shBody').querySelectorAll('.plusg svg')].filter(s => !s.children.length).length };
  $('yeniGo').click(); r.kapali = $('sheet').hidden; r.surum = localStorage.getItem('pafta.yeni'); return r;
}, r => {
  assert.match(r.p, /^Pafta'daki yenilikler \|/); assert.ok(!/undefined/.test(r.ham)); assert.ok(r.n >= 3); assert.equal(r.bos, 0); assert.equal(r.kapali, true);
  // iki telefonun sürümü aynı olmalı; pencere yalnız yenilik olan sürümde değişir
  const oku = (f, q) => q.exec(fs.readFileSync(path.join(__dirname, f), 'utf8'))[1], a = oku('../app/build.gradle', /versionName "([^"]+)"/); assert.equal(oku('../ios/project.yml', /MARKETING_VERSION: "([^"]+)"/), a); assert.ok(a >= r.surum);
}, { depo: { 'pafta.yeni': '1.0.0' } });

vaka("Yenilikler penceresi: 1.9.0'ın duyurusunu görmüş olana yalnızca yeni olan anlatılır", async () => {
  await new Promise(ok => setTimeout(ok, 1900)); return { p: T.pencere(), ham: $('shBody').innerHTML, bos: [...$('shBody').querySelectorAll('.plusg svg')].filter(s => !s.children.length).length };
}, r => { assert.match(r.p, /Projelerde eksik kalan parçalar artık görünüyor/); assert.ok(!/Excel|undefined/.test(r.ham)); assert.equal(r.bos, 0); }, { depo: { 'pafta.yeni': '1.9.0' } });

vaka('Değerlendirme penceresi: ikinci dosyadan sonra bir kez istenir, ölçüm ya da açık pencere varken araya girmez', async () => {
  const st = window.setTimeout, kac = () => window.__requestReview || 0; let is = null; localStorage.removeItem('pafta.deg');
  window.setTimeout = (f, ms) => ms === 25000 ? (is = f, 1) : st(f, ms); T.model([T.nokta('N', 'P1', 420000, 4540000, 10)]); const r = {};
  degerlendir(); r.ilk = !!is; degerlendir(); r.ikinci = !!is; setMode('measure'); is(); r.olcumde = kac(); setMode('measure'); openAbout(); is(); r.pencerede = kac();
  const l = $('abPuan'); r.link = l.href; r.yazi = l.innerText; closeSheet(); is(); r.acik = kac(); is = null; degerlendir(); r.tekrar = !!is; window.setTimeout = st; return r;
}, r => { assert.deepEqual([r.ilk, r.ikinci, r.olcumde, r.pencerede, r.acik, r.tekrar], [false, true, 0, 0, 1, false]); assert.match(r.link, /com\.egemen\.pafta|id6821247449/); assert.match(r.yazi, /puan ver/); }, { kopru: ['requestReview'] });

vaka('Hakkında: Pafta duyuruları düğmesi açar ve kapatır, köprü yoksa görünmez', async () => {
  const r = {}; let acik = true; AB.duyuruAcik = () => acik; AB.duyuruAyarla = a => { acik = a; };
  openAbout(); const d = $('abDuyuru'), oku = () => [acik, d.innerText.split('\n')[0], d.getAttribute('aria-pressed')]; r.bas = oku(); d.click(); r.kapali = oku(); d.click(); r.son = oku(); closeSheet();
  delete AB.duyuruAcik; openAbout(); r.yok = !$('abDuyuru'); closeSheet(); return r;
}, r => { assert.deepEqual(r, { bas: [true, 'Pafta duyuruları: açık', 'true'], kapali: [false, 'Pafta duyuruları: kapalı', 'false'], son: [true, 'Pafta duyuruları: açık', 'true'], yok: true }); }, { kopru: ['duyuruAcik', 'duyuruAyarla'] });

vaka('Geri tuşu: önce pencere, sonra araç, sonra kart kapanır; emek verilmiş iş bir kez sorulur; boşta 0 döner', async () => {
  const r = {}, g = () => window.__geri(), kart = () => !$('card').hidden, yaz = () => $('toast').textContent; T.model([T.nokta('N', 'P1', 420000, 4540000, 10)]); r.bos = g();
  setMode('measure'); meas = [{ x: 1, y: 1 }, { x: 2, y: 2 }]; showMeasure(); openAbout(); r.pencere = [g(), $('sheet').hidden, mode]; r.arac = [g(), mode, kart()]; r.sonra = g();
  setMode('draw'); drw = [1, 2, 3].map(i => ({ n: '', y: i, x: i * i, z: null })); showDraw(); r.emek = [g(), mode, drw.length, yaz()]; r.ikinci = [g(), mode, drw.length];
  setMode('coord'); pick = { x: 420000, y: 4540000, snapped: false }; showCoord(); r.koordinat = [g(), mode, kart()]; pick = { x: 1, y: 1 }; showCoord(); r.kart = [g(), kart(), g()];
  KON.on = true; KON.y = 1; KON.x = 1; KON.acc = 3; KON.t = Date.now(); HEDEF = { n: 'H', y: 5, x: 5 }; showKonum(); r.hedef = [g(), !!HEDEF, yaz()]; r.hedef2 = [g(), !!HEDEF, KON.on, kart()]; return r;
}, r => { assert.equal(r.bos, 0); assert.deepEqual(r.pencere, [1, true, 'measure']); assert.deepEqual(r.arac, [1, '', false]); assert.equal(r.sonra, 0);
  assert.deepEqual(r.emek, [1, 'draw', 3, 'Çizimi bırakmak için bir daha geri bas']); assert.deepEqual(r.ikinci, [1, '', 0]); assert.deepEqual(r.koordinat, [1, '', false]); assert.deepEqual(r.kart, [1, false, 0]);
  assert.deepEqual(r.hedef, [1, true, 'Hedefi bırakmak için bir daha geri bas']); assert.deepEqual(r.hedef2, [1, false, false, false]); }, { android: true });

vaka('Alçak ekran (yatay telefon, klavye açık): kart kesilmez, içinde kaydırılır', async () => {
  T.model([T.nokta('N', 'P1', 420000, 4540000, 10)]); KON.on = true; KON.y = 420000; KON.x = 4540000; KON.acc = 3; KON.lon = 30; KON.t = Date.now(); HEDEF = { n: 'H', y: 420050, x: 4540050 }; showKonum();
  document.body.style.height = '300px'; await new Promise(f => setTimeout(f, 50)); const c = $('card'), k = c.getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect(); return { ust: k.top >= m.top, alt: k.bottom <= m.bottom, kayar: c.scrollHeight > c.clientHeight && getComputedStyle(c).overflowY };
}, r => { assert.deepEqual(r, { ust: true, alt: true, kayar: 'auto' }); });

vaka('Bozuk dosya uygulamayı dondurmaz: dev açı, kendini çağıran blok, dev desen, bozuk TIFF başlığı', async () => {
  const r = {}, sure = f => { const t = performance.now(); const s = f(); return [s, performance.now() - t < 4000]; };
  r.egri = sure(() => egri({ kind: 'Arc' }, { radius: 5, start_angle: 1e300, end_angle: 3 }, { x: 0, y: 0 })); const it = { kind: 'Arc' }; egri(it, { radius: 5, start_angle: 350, end_angle: 10 }, { x: 0, y: 0 }); r.normal = [it.egri.a0, it.egri.a1];
  r.son = [aciSon(10, 10, 360), aciSon(10, 5, 360), aciSon(10, 20, 360), aciSon(730, 5, 360)];
  const D = g => new TextEncoder().encode(g.join('\n') + '\n0\nEOF\n'), ins = [...Array(12)].flatMap((_, i) => [0, 'INSERT', 8, '0', 2, 'K', 10, i, 20, 0]), cizgi = [0, 'LINE', 8, 'A', 10, 420000, 20, 4540000, 11, 420050, 21, 4540000];
  const yay = [0, 'ARC', 8, 'A', 10, 420000, 20, 4540000, 40, 5, 50, 1e200, 51, 10, 0, 'ELLIPSE', 8, 'A', 10, 420000, 20, 4540000, 11, 5, 21, 0, 40, 0.5, 41, 0, 42, 1e200];
  r.blok = sure(() => parseDXF(D([0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 2, 'K', 10, 0, 20, 0, ...ins, 0, 'ENDBLK', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES', 0, 'INSERT', 8, '0', 2, 'K', 10, 420000, 20, 4540000, ...cizgi, 0, 'ENDSEC'])).entities.length);
  r.yay = sure(() => parseDXF(D([0, 'SECTION', 2, 'ENTITIES', ...cizgi, ...yay, 0, 'ENDSEC'])).entities.length >= 1);
  const T = new DataView(new ArrayBuffer(300)); T.setUint16(0, 0x4949); T.setUint16(2, 42, true); T.setUint32(4, 8, true); const K = [[256, 4, 1, 4e9], [257, 4, 1, 4e9], [258, 3, 1, 8], [259, 3, 1, 1], [262, 3, 1, 1], [273, 4, 1, 8], [277, 3, 1, 1], [278, 4, 1, 1], [279, 4, 1, 10]]; T.setUint16(8, K.length, true); K.forEach((k, i) => { const q = 10 + i * 12; T.setUint16(q, k[0], true); T.setUint16(q + 2, k[1], true); T.setUint32(q + 4, k[2], true); T.setUint32(q + 8, k[3], true); });
  const t = performance.now(); r.tiff = [await Promise.race([tiffOku(new Uint8Array(T.buffer)).then(() => 'bitti', () => 'hata'), new Promise(f => setTimeout(() => f('takıldı'), 4000))]), performance.now() - t < 4000]; return r;
}, r => { assert.deepEqual(r.egri, [false, true]); assert.deepEqual(r.normal, [350, 370]); assert.deepEqual(r.son, [370, 365, 20, 1085]); assert.deepEqual(r.blok, [1, true]); assert.deepEqual(r.yay, [true, true]); assert.notEqual(r.tiff[0], 'takıldı'); assert.ok(r.tiff[1]); });

vaka('Dosya açılırken uygulama kapanırsa yeniden açılınca nedeni söylenir; dosya açılınca işaret silinir', async () => {
  const bekle = ms => new Promise(f => setTimeout(f, ms)), r = {}; await bekle(2700); r.yazi = $('toast').hidden ? '' : $('toast').textContent; r.silindi = localStorage.getItem('pafta.aciliyor');
  $('busy').hidden = false; await bekle(30); r.isaret = localStorage.getItem('pafta.aciliyor'); $('busy').hidden = true; await bekle(200); $('busy').hidden = false; await bekle(1600); r.ara = localStorage.getItem('pafta.aciliyor'); $('busy').hidden = true; await bekle(1700); r.son = localStorage.getItem('pafta.aciliyor'); return r;
}, r => { assert.match(r.yazi, /belleği yetmemiş/); assert.equal(r.silindi, null); assert.equal(r.isaret, '1'); assert.equal(r.ara, '1'); assert.equal(r.son, null); }, { android: true, depo: { 'pafta.aciliyor': '1' } });

/* ---------------- Netcad çizgi tipleri, kesik çizgiler, üstüne dosya ekleme ---------------- */
vaka('NCZ çizgi tipi: duvar, çit ve bordür dosyadaki numaradan okunur, kendi işaretiyle çizilir; silinmiş kayıt "gösterilemedi" sayılmaz', () => {
  const blok = (tur, tip, x1, y1, x2, y2) => { const b = new Uint8Array(86), v = new DataView(b.buffer); b[0] = 21; v.setUint32(1, 81, true); b[5] = b[6] = tur; v.setFloat64(8, x1, true); v.setFloat64(16, y1, true); b[33] = tip; b[37] = 2; v.setFloat64(38, x2, true); v.setFloat64(46, y2, true); return b; };
  const B = [blok(2, 10, 4500000, 500000, 4500000, 500040), blok(2, 4, 4500010, 500000, 4500010, 500040), blok(2, 0, 4500020, 500000, 4500020, 500040), blok(14, 0, 0, 0, 0, 0)], n = B.reduce((a, b) => a + b.length, 0), d = new Uint8Array(n); let p = 0; B.forEach(b => { d.set(b, p); p += b.length; });
  let ham = null; try { ham = parseNCZ(d); } catch (e) { ham = { hata: e.message }; }
  const E = (tip, y) => Object.assign(T.cizgi('D' + tip, [[500000, y], [500040, y]], false), { line_type: tip }); T.model([E(9, 4500000), E(4, 4500010), E(2, 4500020), E(0, 4500030), { geometry_kind: 'Symbol', layer_name: 'AĞAÇLAR', layer_code: 0, color_argb: 0xff00ff00, label_text: 'S1', text_height: .5, coordinates: [{ x: 500050, y: 4500010, z: 0 }] }]);
  const say = y => { // çizginin iki yanındaki boyalı pikseller
    const [x, yy] = toS(500020, y), k = devicePixelRatio || 1, g = cv.getContext('2d').getImageData(Math.round((x - 40) * k), Math.round((yy - 6) * k), Math.round(80 * k), Math.round(12 * k)); const sat = []; for (let j = 0; j < g.height; j++) { let n = 0; for (let i = 0; i < g.width; i++)if (g.data[(j * g.width + i) * 4] > 120) n++; sat.push(n); } return sat; };
  return new Promise(f => requestAnimationFrame(() => setTimeout(() => f({ ham: ham.hata || [ham.entities.map(e => [e.geometry_kind, e.line_type]), ham.unsupported_geometry_types], ht: M.items.map(i => i.ht || ''), sem: M.items[4].sem, grup: M.t.paths.filter(g => g.ht).length, duvar: say(4500000), cit: say(4500010), bordur: say(4500020), duz: say(4500030) }), 300)));
}, r => {
  assert.deepEqual(r.ham, [[['Line', 10], ['Line', 4], ['Line', 0]], {}]); assert.deepEqual(r.ht, ['duvar', 'cit', 'bordur', '', '']); assert.equal(r.sem, 'agac'); assert.equal(r.grup, 3);
  const dolu = s => s.filter(n => n > 60).length, ara = s => s.filter(n => n > 0 && n <= 60).length; assert.equal(dolu(r.duz) <= 2 && ara(r.duz) === 0, true, 'düz ' + r.duz); assert.ok(dolu(r.duvar) >= 2 && ara(r.duvar) >= 2, 'duvar ' + r.duvar); assert.ok(dolu(r.cit) >= 1 && ara(r.cit) >= 2, 'çit ' + r.cit); assert.ok(dolu(r.bordur) >= 2, 'bordür ' + r.bordur);
});

dxfVaka('DXF kesik çizgiler: katmandan, nesneden ve bloktan gelen tip; LTSCALE ve nesne ölçeği; düz çizgi düz kalır', async () => {
  const LT = (ad, ...p) => [0, 'LTYPE', 2, ad, 70, 0, 3, '', 72, 65, 73, p.length, 40, p.reduce((a, b) => a + Math.abs(b), 0), ...p.flatMap(v => [49, v, 74, 0])], CZ = (kat, y, ek) => [0, 'LINE', 8, kat, ...(ek || []), 10, 500000, 20, y, 11, 500030, 21, y];
  const m = await AC(DX({ HEADER: [9, '$LTSCALE', 40, 2], TABLES: [LT('CONTINUOUS'), LT('KESIK', 1, -.5), LT('NOKTALI', 2, -.5, 0, -.5), LT('BOSLA', -.5, 1), [0, 'LAYER', 2, 'AKS', 70, 0, 62, 1, 6, 'KESIK'], [0, 'LAYER', 2, 'DUZ', 70, 0, 62, 7, 6, 'Continuous']].flat(),
    BLOCKS: [0, 'BLOCK', 8, 0, 2, 'B', 70, 0, 10, 0, 20, 0, ...[0, 'LINE', 8, 0, 6, 'BYBLOCK', 10, 0, 20, 0, 11, 5, 21, 0], ...[0, 'LINE', 8, 0, 10, 0, 20, 1, 11, 5, 21, 1], 0, 'ENDBLK'],
    ENTITIES: [CZ('AKS', 4500000), CZ('DUZ', 4500001), CZ('DUZ', 4500002, [6, 'noktali']), CZ('AKS', 4500003, [48, 3]), CZ('AKS', 4500004, [6, 'CONTINUOUS']), CZ('DUZ', 4500005, [6, 'BOSLA']), CZ('DUZ', 4500006, [6, 'YOK']), [0, 'INSERT', 8, 'AKS', 2, 'B', 6, 'NOKTALI', 10, 500040, 20, 4500000]].flat() }));
  return { k: m.items.map(i => i.kd ? i.kd.d.join(' ') : ''), grup: m.t.paths.length, ortak: m.items[2].kd === m.items[7].kd };
}, r => { assert.deepEqual(r.k, ['2 1', '', '4 1 0 1', '6 3', '', '0 1 2 0', '', '4 1 0 1', '2 1']); assert.equal(r.ortak, true); });

vaka('Üstüne ekle: KML açık çizimin koordinat sistemine oturur (ITRF96, ED50, 6°, dilim ön eki), sorulur, kaldırılır, noktalar kalır', async () => {
  const bekle = ms => new Promise(f => setTimeout(f, ms)), hazir = async n => { for (let i = 0; i < 60 && (!$('busy').hidden || M.items.length !== n); i++) await bekle(25); return M.items.length; };
  const kose = [[420000, 4539000], [420020, 4539000], [420020, 4539018]], kml = (sis, dom) => { T.model([T.cizgi('BİNA', kose, true)]); return new TextEncoder().encode(buildKML(true, sis, dom).kml); }, r = {};
  UP = [{ n: 'K1', y: 420005, x: 4539005, z: 1 }];
  for (const [ad, sis, dom, proj, on] of [['itrf', 'itrf', 30, '', 0], ['alti', 'itrf6', 27, '', 0], ['ed', 'ed3', 30, 'ED50 / 3 / Zone 30', 0], ['onek', 'itrf', 30, '', 10e6]]) {
    if (on) UP = []; const k = kml(sis, dom); T.model([T.cizgi('BİNA', kose.map(q => [q[0] + on, q[1]]), true)]); M.proj = proj; const once = M.items.length; loadBytes(k, 'arsa.kml'); await bekle(60);
    const sor = T.pencere(); $('ustEk').click(); await bekle(60); await hazir(once + 1); const e = M.items.find(i => i.L.ek); r[ad] = { sor: /üstüne ekle/.test(sor), fark: e ? Math.max(...e.xy.map((q, i) => Math.hypot(q[0] - kose[i][0] - on, q[1] - kose[i][1]))) : null, kat: M.layers.map(L => L.name), up: M.items.filter(i => i.user).length, toast: $('toast').textContent, ad: $('fname').textContent, son: !!M.items[M.items.length - 1].user };
  }
  // yanlış sistem seçilince kayar, geri alınınca oturur; kaldırılınca çizim eski hâline döner
  openLayers(); r.liste = T.pencere(); $('shBody').querySelector('.ekd').click(); r.pen = T.pencere(); $('ekSis').querySelector('[data-v=ed3]').click(); const yer = () => M.items.find(i => i.L.ek).xy[0].slice(); const a = yer(); r.acik = T.pencere(); $('ekSis').querySelector('[data-v=itrf]').click(); const b = yer(); r.kay = Math.hypot(a[0] - b[0], a[1] - b[1]); r.tek = M.items.length;
  $('ekSil').click(); r.kaldi = [M.items.length, M.layers.map(L => L.name), $('fname').textContent, M.ekler.length]; closeSheet();
  // ayrı aç
  const k = kml('itrf', 30); T.model([T.cizgi('YOL', kose, false)]); loadBytes(k, 'arsa.kml'); await bekle(60); $('ustAyri').click(); await bekle(150); r.ayri = [M.file, M.layers.map(L => L.name)]; return r;
}, r => {
  for (const k of ['itrf', 'alti', 'ed', 'onek']) { assert.equal(r[k].sor, true, k); assert.ok(r[k].fark !== null && r[k].fark < .02, k + ' fark ' + r[k].fark); assert.ok(r[k].kat.includes('BİNA') && r[k].kat.includes('BİNA · arsa'), k + r[k].kat); }
  assert.equal(r.itrf.up, 1); assert.equal(r.itrf.son, true); assert.match(r.itrf.toast, /ITRF96 3°, DOM 30/); assert.match(r.alti.toast, /6° UTM, DOM 27/); assert.match(r.ed.toast, /ED50 3°, DOM 30/); assert.match(r.itrf.ad, /\+ 1 dosya/);
  assert.match(r.liste, /Üstüne dosya ekle.*arsa\.kml/); assert.match(r.pen, /Eklenen dosya.*Dosyaya git Çizimden kaldır/); assert.ok(r.kay > 100 && r.kay < 400, 'kayma ' + r.kay); assert.equal(r.tek, 2); assert.deepEqual(r.kaldi, [1, ['BİNA'], 'test.NCZ', 0]); assert.deepEqual(r.ayri, ['arsa.kml', ['BİNA']]);
});

dxfVaka('Üstüne ekle: Katmanlar\'dan DXF eklenir; uzaktaki dosyada uyarı çıkar; vazgeçilen seçim sonraki açılışı etkilemez', async () => {
  const bekle = ms => new Promise(f => setTimeout(f, ms)), D = (x, y) => DX({ TABLES: [KAT('YOL', 3), KAT('KAPALI', -2)].flat(), ENTITIES: [0, 'LINE', 8, 'YOL', 10, x, 20, y, 11, x + 20, 21, y + 5, 0, 'LINE', 8, 'KAPALI', 10, x, 20, y, 11, x + 9, 21, y] }), ver = (s, ad) => { loadBytes(typeof s === 'string' ? new TextEncoder().encode(s) : s, ad); }, r = {};
  T.model([T.cizgi('YOL', [[500000, 4500000], [500040, 4500010]], false)]); let sec = 0; $('fileIn').click = () => { sec++; };
  openLayers(); $('lUst').click(); r.sec = sec; ver(D(500010, 4500000), 'ek.dxf'); await bekle(200); r.ilk = [M.items.length, M.layers.map(L => L.name + ':' + L.visible), M.file, $('toast').textContent];
  openFile(true); ver(D(700000, 4500000), 'uzak.dxf'); await bekle(200); r.uzak = [M.ekler.length, $('toast').textContent];
  openFile(true); openFile(); ver(D(500000, 4500000), 'yeni.dxf'); await bekle(200); r.yeni = [M.file, M.items.length, (M.ekler || []).length]; return r;
}, r => {
  assert.equal(r.sec, 1); assert.deepEqual(r.ilk.slice(0, 3), [3, ['YOL:true', 'KAPALI:false', 'YOL · ek:true'], 'test.NCZ']); assert.match(r.ilk[3], /2 nesne üstüne eklendi/); assert.equal(r.uzak[0], 2); assert.match(r.uzak[1], /200 km uzakta/); assert.deepEqual(r.yeni, ['yeni.dxf', 2, 0]);
});


// Henüz düzeltilmemiş bulgular (düzeltme geldikçe buradan silinir)
const BILINEN = [];
// 1.6.0'dan beri konum iOS sürümünde de var; konum vakaları iki sayfada da çalışır
V.forEach(v => { const b = BILINEN.find(k => v.ad.startsWith(k)); if (b) v.bilinen = b; });

module.exports = V;
