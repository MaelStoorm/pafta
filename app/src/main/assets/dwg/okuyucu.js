// DWG okuyucu: uygulamanın geri kalanından ayrı bir iş parçacığında çalışan bağımsız bir çevirici.
// Dosya alır, çizimi DXF sırasıyla verir (ondalık sayılar ikili, geri kalanı metin; bkz. kaynak: tools/dwg/pafta.c).
// Ağ bağlantısı yoktur. LibreDWG (GNU GPL sürüm 3 veya sonrası) kullanır, bkz. LISANS.txt.
import createModule from './pafta-dwg.js';

// Çevirici dosya gelmeden hazırlanır: uygulama "Aç"a basılınca bu iş parçacığını başlatır, dosya seçilene kadar okuyucu hazır olur.
let parcalar = [];
const hazir = createModule({ print() {}, printErr() {}, parca(p) { parcalar.push(p); } }); hazir.catch(() => {});

self.onmessage = async e => {
  let w;
  try { w = await hazir; }
  catch (h) { return self.postMessage({ hata: String(h && h.message || h), eski: true }); } // telefonun WebView sürümü eski
  try {
    let g = new Uint8Array(e.data); const n = g.length, yer = w._pafta_yer(n); if (!yer) throw new Error('out of memory');
    w.HEAPU8.set(g, yer); g = null; parcalar = [];
    const kod = w._pafta_cevir(yer, n);
    if (kod < 0 || kod >= 128) throw new Error('kod ' + kod); // 128 ve üstü: okunamayan dosya
    let b = 0; for (const p of parcalar) b += p.length;
    const dxf = new Uint8Array(b); b = 0; while (parcalar.length) { const p = parcalar.shift(); dxf.set(p, b); b += p.length; }
    self.postMessage({ dxf: dxf.buffer }, [dxf.buffer]);
  } catch (h) { self.postMessage({ hata: String(h && h.message || h) }); }
};
