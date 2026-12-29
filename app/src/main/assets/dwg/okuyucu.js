// DWG okuyucu: uygulamanın geri kalanından ayrı bir iş parçacığında çalışan bağımsız bir çevirici.
// Dosya alır, DXF metni verir; ağ bağlantısı yoktur. LibreDWG (GNU GPL sürüm 3 veya sonrası) kullanır, bkz. LISANS.txt.
import createModule from './libredwg-web.js';

// Büyük çizimlerde DXF metni DWG'nin 5-10 katına çıkar. Çizim için gerekmeyen satırlar (sahiplik bilgisi, nesne
// numaraları, OBJECTS bölümü, tarama desenleri...) yazılırken atılır, belleğe hiç girmez.
const TUR = new Set('LAYER,BLOCK,LINE,POINT,LWPOLYLINE,POLYLINE,VERTEX,CIRCLE,ARC,ELLIPSE,SPLINE,SOLID,TRACE,3DFACE,TEXT,ATTRIB,MTEXT,LEADER,INSERT,DIMENSION'.split(','));
const KOD = new Set([1, 2, 3, 8, 10, 11, 12, 13, 20, 21, 22, 23, 30, 31, 32, 33, 38, 40, 41, 42, 43, 44, 45, 50, 51, 60, 62, 66, 67, 70, 71, 72, 73, 74, 230, 420]);
const BOLUM = new Set(['TABLES', 'BLOCKS', 'ENTITIES']);
function suzgec() {
  const PARCA = 1 << 20, bitti = [];
  let c = new Uint8Array(PARCA), p = 0, bas = 0, deger = -1; // bas: yazılmakta olan kod/değer çiftinin başı, deger: değer satırının başı
  let kod = 0, eksi = false, bolum = '', bekle = false, tam = false, birim = false;
  const metin = () => { let a = deger, b = p - 1, s = ''; while (a < b && c[a] <= 32) a++; while (b > a && c[b - 1] <= 32) b--; for (; a < b; a++) s += String.fromCharCode(c[a]); return s; };
  const kalsin = k => {
    if (k === 0) { const t = metin(); if (t === 'SECTION') { bekle = true; return true; } if (t === 'ENDSEC' || t === 'EOF') { bolum = ''; return true; } tam = TUR.has(t); return BOLUM.has(bolum); }
    if (bekle) { bekle = false; if (k === 2) bolum = metin(); return true; }
    if (bolum === 'HEADER') { if (k === 9) birim = metin() === '$INSUNITS'; return birim; }
    if (!BOLUM.has(bolum)) return false;
    return tam ? KOD.has(k) : k === 8 || k === 60 || k === 67;
  };
  return {
    yaz(B) {
      for (let i = 0; i < B.length; i++) {
        const x = B[i];
        if (p === c.length) { const y = new Uint8Array(Math.max(PARCA, (p - bas) * 2)); y.set(c.subarray(bas, p)); if (bas) bitti.push(c.subarray(0, bas)); if (deger >= 0) deger -= bas; p -= bas; bas = 0; c = y; }
        c[p++] = x;
        if (deger < 0) {
          if (x === 10) { if (eksi) kod = -kod; deger = p; } else if (x >= 48 && x <= 57) kod = kod * 10 + x - 48; else if (x === 45) eksi = true;
        } else if (x === 10) { if (kalsin(kod)) bas = p; else p = bas; kod = 0; eksi = false; deger = -1; }
      }
    },
    son() {
      bitti.push(c.subarray(0, p)); c = null; let n = 0; for (const q of bitti) n += q.length;
      const o = new Uint8Array(n); n = 0; while (bitti.length) { const q = bitti.shift(); o.set(q, n); n += q.length; } return o;
    }
  };
}

// Çevirici dosya gelmeden hazırlanır: uygulama "Aç"a basılınca bu iş parçacığını başlatır, dosya seçilene kadar okuyucu hazır olur.
const hazir = createModule({ print() {}, printErr() {} }); hazir.catch(() => {});

self.onmessage = async e => {
  let w;
  try { w = await hazir; }
  catch (h) { return self.postMessage({ hata: String(h && h.message || h), eski: true }); } // telefonun WebView sürümü eski
  try {
    w.FS.writeFile('g.dwg', new Uint8Array(e.data), { canOwn: true });
    e = null; const g = w.FS.lookupPath('g.dwg').node, kapat = g.stream_ops.close; // DWG okunup kapanınca dosyanın kopyası bırakılır
    g.stream_ops = { ...g.stream_ops, close(a) { g.contents = new Uint8Array(0); g.usedBytes = 0; return kapat && kapat(a); } };
    const s = suzgec(), a = w.FS.open('c.dxf', 'w'), d = a.node; w.FS.close(a);
    d.stream_ops = { ...d.stream_ops, write(_, B, o, n) { s.yaz(new Uint8Array(B.buffer, B.byteOffset + o, n)); return n; } };
    const kod = w.dwg_write_dxf('g.dwg', 'c.dxf');
    if (kod !== 0) throw new Error('kod ' + kod);
    const dxf = s.son().buffer;
    self.postMessage({ dxf }, [dxf]);
  } catch (h) { self.postMessage({ hata: String(h && h.message || h) }); }
};
