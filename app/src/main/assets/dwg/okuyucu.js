// DWG okuyucu: uygulamanın geri kalanından ayrı bir iş parçacığında çalışan bağımsız bir çevirici.
// Dosya alır, DXF metni verir; ağ bağlantısı yoktur. LibreDWG (GNU GPL sürüm 3 veya sonrası) kullanır, bkz. LISANS.txt.
import createModule from './libredwg-web.js';
self.onmessage = async e => {
  try {
    const w = await createModule({ print() {}, printErr() {} });
    w.FS.writeFile('g.dwg', new Uint8Array(e.data));
    const kod = w.dwg_write_dxf('g.dwg', 'c.dxf');
    w.FS.unlink('g.dwg');
    if (kod !== 0) throw new Error('kod ' + kod);
    const d = w.FS.readFile('c.dxf');
    self.postMessage({ dxf: d.buffer }, [d.buffer]);
  } catch (h) { self.postMessage({ hata: String(h && h.message || h) }); }
};
