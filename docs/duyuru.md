# Herkese duyuru

Pafta 1.9.2 ve sonrası, `https://maelstoorm.github.io/pafta-duyuru.json` dosyasını okur; yeni bir duyuru varsa telefonda bir kez bildirim gösterir (10:00-20:00 arası).

```json
{
  "no": 1,
  "tarih": "2027-01-05",
  "bitis": "2027-01-20",
  "nerede": "hepsi",
  "tr": { "baslik": "En çok 80 harf", "metin": "En çok 300 harf" },
  "en": { "baslik": "Up to 80 letters", "metin": "Up to 300 letters" }
}
```

- `no`: her yeni duyuruda bir artar. Aynı numara bir telefonda ikinci kez gösterilmez. Duyuru yokken dosya `{"no": 0}` olur.
- `tarih`, `bitis`: duyurunun ilk ve son günü. Uygulamayı `tarih`ten sonra kuranlar duyuruyu görmez.
- `nerede`: `hepsi`, `android` ya da `iphone`.
- `en` yazılmazsa telefonu başka dilde olanlar Türkçesini görür.
- Android günde iki kez, iPhone uygulama açılınca ve iOS izin verdikçe arka planda bakar.
- Bildirim izni yoksa ya da Hakkında'daki "Pafta duyuruları" kapalıysa dosya hiç okunmaz.
- Telefona ya da kullanıcıya ait hiçbir bilgi gönderilmez.
