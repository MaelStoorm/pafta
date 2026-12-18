# Pafta testleri

`index.html` gerçek bir tarayıcıda (Chromium) açılır; her vaka temiz bir sayfada, sentetik verilerle çalışır.
Depoya gerçek saha dosyası (NCZ/NCN) konmaz.

```
cd tests && npm install && npx playwright install chromium
pip install ezdxf        # DXF çıktısını bağımsız bir okuyucuyla denetlemek için
node calistir.js         # hepsi
node calistir.js İ2-05   # adında geçenler
```

- Vakalar `vakalar.js` içinde. Her bulgu bir vaka; `BILINEN` listesindekiler henüz düzeltilmemiş bulgulardır.
- Bilinen bir vaka geçmeye başlarsa test kırmızı olur: düzeltme gelince listeden silinmeli.
- Ara çıktılar (`.cikti/`) depoya girmez.
