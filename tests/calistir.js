// Pafta regresyon testleri: index.html'i gerçek tarayıcıda (Chromium) açar, her vakayı temiz bir sayfada çalıştırır.
// Kullanım: node tests/calistir.js [vaka-adı-parçası]
// Tüm veriler sentetiktir; depoya gerçek saha dosyası konmaz.
const path = require('path');
const fs = require('fs');
const motor = require('playwright')[process.env.PAFTA_MOTOR || 'chromium']; // Safari motoruyla: PAFTA_MOTOR=webkit
const VAKALAR = require(process.env.PAFTA_VAKALAR || './vakalar');

const KOK = path.resolve(__dirname, '..');
// PAFTA_SAYFA: başka bir sayfa (ör. iOS için üretilen site) denenecekse; o zaman yalnızca Android'e özel vakalar atlanır
const SAYFA = 'file://' + (process.env.PAFTA_SAYFA ? path.resolve(process.env.PAFTA_SAYFA) : path.join(KOK, 'app/src/main/assets/index.html'));
const IOS = !!process.env.PAFTA_SAYFA;
const CIKTI = path.join(__dirname, '.cikti');

(async () => {
  fs.mkdirSync(CIKTI, { recursive: true });
  const filtre = process.argv[2] || '';
  const tarayici = await motor.launch();
  const sonuc = { gecti: 0, kaldi: 0, bilinen: 0, uyari: 0 };
  for (const v of VAKALAR) {
    if (filtre && !v.ad.includes(filtre)) continue;
    if (IOS && v.android) continue;
    const sayfa = await tarayici.newPage({ viewport: { width: 420, height: 820 } });
    const hatalar = [];
    sayfa.on('pageerror', e => hatalar.push(e.message));
    await sayfa.addInitScript(depo => {
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition() { return 1; }, clearWatch() {} } });
      try { localStorage.clear(); localStorage.setItem('pafta.yeni', '9.9.9'); localStorage.setItem('pafta.deg', '1'); for (const k in depo) localStorage.setItem(k, depo[k]); } catch (e) {}
    }, v.depo || {});
    if (v.kopru) await sayfa.addInitScript(k => { window.AppBridge = Object.fromEntries(k.map(ad => [ad, () => { window['__' + ad] = (window['__' + ad] || 0) + 1; }])); }, v.kopru); // sahte telefon köprüsü
    await sayfa.goto(SAYFA);
    await sayfa.waitForFunction(() => typeof window.__toast === 'function');
    let hata = null;
    try {
      const r = await sayfa.evaluate(v.sayfa, v.arg === undefined ? null : v.arg);
      if (v.dosya) for (const [ad, icerik] of Object.entries(r.__dosya || {})) fs.writeFileSync(path.join(CIKTI, ad), icerik);
      await v.dogrula(r, { CIKTI });
      if (hatalar.length) throw new Error('sayfa hatası: ' + hatalar.join(' | '));
    } catch (e) { hata = e; }
    await sayfa.close();
    if (v.bilinen) {
      if (hata) { sonuc.bilinen++; console.log(`  ~ ${v.ad}  (bilinen hata ${v.bilinen})`); }
      else { sonuc.uyari++; console.log(`  ! ${v.ad}  artık geçiyor; "bilinen" işaretini kaldır`); }
    } else if (hata) { sonuc.kaldi++; console.log(`  ✗ ${v.ad}\n      ${String(hata.message || hata).split('\n').join('\n      ')}`); }
    else { sonuc.gecti++; console.log(`  ✓ ${v.ad}`); }
  }
  await tarayici.close();
  console.log(`\n${sonuc.gecti} geçti, ${sonuc.kaldi} kaldı, ${sonuc.bilinen} bilinen hata, ${sonuc.uyari} işaret güncellenecek`);
  process.exit(sonuc.kaldi || sonuc.uyari ? 1 : 0);
})();
