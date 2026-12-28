// Pafta regresyon vakaları. Her vaka temiz bir sayfada (boş localStorage) çalışır.
//   sayfa(arg): tarayıcıda çalışır, sonucu döndürür (yalnızca JSON'a çevrilebilen değerler).
//   dogrula(r): Node'da çalışır; beklenen davranış değilse hata fırlatır.
//   bilinen: düzeltilmemiş bir bulgu; test kalırsa "bilinen hata" sayılır, geçerse işaret kaldırılmalı.
// Koordinat adları: Y = sağa (doğu), X = yukarı (kuzey). Sentetik NCZ varlıklarında x = Y, y = X'tir.
const assert = require('assert/strict');
const { execFileSync } = require('child_process');
const path = require('path');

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
  return { box: M.box, seg: M.segs.length };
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

// Henüz düzeltilmemiş bulgular (düzeltme geldikçe buradan silinir)
const BILINEN = [];
// 1.6.0'dan beri konum iOS sürümünde de var; konum vakaları iki sayfada da çalışır
V.forEach(v => { const b = BILINEN.find(k => v.ad.startsWith(k)); if (b) v.bilinen = b; });

module.exports = V;
