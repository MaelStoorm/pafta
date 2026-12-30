/*
 * Sitedeki duyuru dosyasını okur ve bu telefonda gösterilecek bir duyuru olup olmadığına karar verir.
 * Dosya biçimi: docs/duyuru.md. Android'deki karşılığı: DuyuruMetni.java (aynı vakalarla denenir).
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. Tüm hakları saklıdır.
 */
import Foundation

struct DuyuruMetni {
    static let enCokBaslik = 80, enCokMetin = 300
    let no: Int
    let baslik: String
    let metin: String

    /// - son: bu telefonda gösterilen son duyurunun numarası
    /// - bugun, kurulum: yyyy-AA-gg; uygulama kurulmadan önceki duyurular gösterilmez
    /// - Returns: gösterilecek duyuru; yoksa ya da dosya bozuksa nil
    static func sec(_ json: Data, telefon: String, dil: String, son: Int, bugun: String, kurulum: String) -> DuyuruMetni? {
        guard let o = (try? JSONSerialization.jsonObject(with: json)) as? [String: Any],
              let no = o["no"] as? Int, no > son,
              let tarih = gun(o["tarih"]), let bitis = gun(o["bitis"]),
              bugun >= tarih, bugun <= bitis, kurulum <= tarih else { return nil }
        let nerede = o["nerede"] as? String ?? "hepsi"
        guard nerede == "hepsi" || nerede == telefon else { return nil }
        return (dil == "tr" ? nil : metni(o["en"], no)) ?? metni(o["tr"], no)
    }

    private static func metni(_ v: Any?, _ no: Int) -> DuyuruMetni? {
        guard let o = v as? [String: Any] else { return nil }
        let b = temiz(o["baslik"], enCokBaslik), m = temiz(o["metin"], enCokMetin)
        return b.isEmpty || m.isEmpty ? nil : DuyuruMetni(no: no, baslik: b, metin: m)
    }

    private static func gun(_ v: Any?) -> String? {
        guard let s = v as? String, s.range(of: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$", options: .regularExpression) != nil else { return nil }
        return s
    }

    private static func temiz(_ v: Any?, _ enCok: Int) -> String {
        let s = (v as? String ?? "").split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        return String(s.prefix(enCok)).trimmingCharacters(in: .whitespaces)
    }
}
