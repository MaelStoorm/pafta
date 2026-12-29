# Pafta

NCZ, DWG, DXF, KML ve GeoJSON çizimlerini telefonda açmak, koordinat okumak, mesafe ve alan ölçmek ve çizimi DXF, KML ve PDF, noktaları NCN, GSI, Excel ya da CSV olarak dışa aktarmak için ücretsiz bir uygulama.

NCZ okuma kısmı (`ncz.js`), Erdinç Örsan ÜNAL'ın GPL lisanslı [Jeomatik NCZ Reader](https://github.com/erdincunal/Jeomatik-NCZ-Reader) projesindeki `ncz_pure.py` dosyasından JavaScript'e aktarılarak türetilmiştir (Copyright © 2026 Erdinç Örsan ÜNAL, GPL-2.0-or-later).

Android sürümünde DWG dosyalarını açan bölüm (`app/src/main/assets/dwg/`), [GNU LibreDWG](https://github.com/LibreDWG/libredwg)'nin Pafta için uyarlanmış derlemesidir (GNU GPL sürüm 3 veya sonrası; değişiklikler ve derleme betiği `tools/dwg/` klasöründe). Deneme çizimi `tests/ornek/sample_2018.dwg` de LibreDWG'nin örnek dosyasıdır. Ayrı bir iş parçacığında çalışan bağımsız bir çeviricidir: DWG alır, DXF verir. iOS sürümünde bulunmaz.

iOS sürümünde DWG dosyalarını [nasjidwg](https://github.com/NASJI-Packages/nasjidwg) (Copyright © 2026 Ahmed Elhagar, MIT) okur: `ios/okur/cizim-okur.js`, derleme betiği `tools/dwg-ios/` klasöründe.

iOS sürümünün Apple App Store üzerinden dağıtılması için telif sahibinden GPL'e ek bir dağıtım izni alınmıştır (10 Ekim 2026). İznin metni: [docs/ios-ek-izin.md](docs/ios-ek-izin.md). Bu izin GPL lisansını ya da başkalarının bu lisanstaki haklarını değiştirmez. Pafta, Jeomatik tarafından yayımlanmış ya da resmi olarak desteklenen bir uygulama değildir.

Netcad, Netcad Yazılım A.Ş.'nin tescilli markasıdır. Pafta, Netcad Yazılım A.Ş. ile bağlantılı değildir.

Lisans: GNU GPL, sürüm 2 veya sonrası.

## Klasörler

- `app/src/main/assets/` — uygulamanın arayüzü (`index.html`) ve NCZ okuyucu (`ncz.js`)
- `app/` — Android kabuğu (WebView, dosya açma/kaydetme, alt banner reklam)
- `ios/` — iPhone kabuğu
- `docs/` — gizlilik politikası
- `store/` — Google Play görselleri
