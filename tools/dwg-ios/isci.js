// DWG okuyucu (iPhone): ayrı bir iş parçacığında çalışır, ağ bağlantısı yoktur. nasjidwg (MIT) kullanır; derlemesi: derle.mjs
import { readDwg, writeDxf } from 'nasjidwg';

const kodlayici = new TextEncoder();
const ATLA = new Set(['WIPEOUT', 'IMAGE', 'REGION', '3DSOLID', 'BODY', 'SURFACE', 'MESH', 'OLE2FRAME', 'VIEWPORT']); // çizilmeyen türlerin yalnızca adı geçer (sayılsın diye)
const ondalik = k => (k >= 10 && k <= 59) || (k >= 110 && k <= 149) || (k >= 210 && k <= 239);

// DXF çiftlerini doğrudan bayta yazar: ondalık sayı 0x01 + kod + 8 bayt, geri kalanı metin (uygulamadaki okuyucuyla aynı biçim)
class Cikti {
  constructor() { this.p = []; this.yeni(1 << 22); this.length = 0; this.nesne = false; this.sus = false; this.dur = false; this.ikili(999, 0); }
  yeni(n) { if (this.b) this.p.push(this.b.subarray(0, this.n)); this.b = new Uint8Array(n); this.v = new DataView(this.b.buffer); this.n = 0; }
  yer(n) { if (this.n + n > this.b.length) this.yeni(Math.max(1 << 22, n)); }
  ikili(k, x) { this.yer(11); const b = this.b; b[this.n] = 1; b[this.n + 1] = k & 255; b[this.n + 2] = k >> 8; this.v.setFloat64(this.n + 3, x, true); this.n += 11; }
  push(kod, d) {
    this.length += 2; if (this.dur) return; const k = +kod;
    if (k === 0) { this.sus = false; }
    else if (this.sus) { if (k !== 8 && k !== 67) return; }
    else if (k >= 1000 || (k >= 320 && k < 370) || k === 5 || k === 100 || k === 102 || k === 105) return; // tutamaçlar, ek bilgiler: uygulama kullanmıyor
    if (ondalik(k)) { const x = +d; if (x === x) return this.ikili(k, x); }
    const s = String(d).replace(/[\r\n]+/g, ' ');
    if (k === 0) { this.sus = ATLA.has(s); } else if (k === 2 && s === 'OBJECTS') this.dur = true; // çizim bitti, gerisi çizim dışı kayıtlar
    const m = k + '\n' + s + '\n'; this.yer(m.length * 3); this.n += kodlayici.encodeInto(m, this.b.subarray(this.n)).written;
  }
  bitir() { this.dur = false; this.sus = false; this.push(0, 'ENDSEC'); this.push(0, 'EOF'); this.yeni(1); let n = 0; for (const p of this.p) n += p.length; const t = new Uint8Array(n); n = 0; while (this.p.length) { const p = this.p.shift(); t.set(p, n); n += p.length; } return t; }
}
self.cevir = b => { let d = readDwg(b); const c = new Cikti(); writeDxf(d, { cikti: c }); d = null; return c.bitir(); };
self.onmessage = e => {
  try { const t = self.cevir(new Uint8Array(e.data)); self.postMessage({ dxf: t.buffer }, [t.buffer]); }
  catch (h) { self.postMessage({ hata: String(h && h.message || h) }); }
};
