/*
 * Yerel bildirimler (Android'deki Bildirim.java'nın karşılığı). Push yok;
 * bildirimler telefonun kendisinde kurulur, hiçbir veri gönderilmez.
 *  - Hatırlatma: uygulama arka plana geçince 24 saat sonrasına bir bildirim kurulur (10:00-20:00 arası),
 *    uygulama yeniden açılınca iptal edilir.
 *  - Yenilik: uygulama güncellendikten sonra bir kez, 1 saat sonra kısa bir duyuru.
 *  - Herkese duyuru: metni Duyuru.swift sitedeki duyuru dosyasından alır, bildirimi burası kurar.
 *  - İzin bir kez, ilk dosya açıldıktan sonra istenir.
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. Tüm hakları saklıdır.
 */
import Foundation
import UserNotifications

enum Bildirim {
    private static let hatirlatId = "pafta.hatirlat"
    private static let yenilikId = "pafta.yenilik"
    private static let duyuruId = "pafta.duyuru"
    private static let kIzin = "pafta.bildirim.izinSoruldu"
    private static let kSurum = "pafta.bildirim.surum"
    private static let kYenilik = "pafta.bildirim.yenilikBekliyor"
    private static var merkez: UNUserNotificationCenter { .current() }
    private static var tr: Bool { (Locale.preferredLanguages.first ?? "tr").lowercased().hasPrefix("tr") }
    private static var surum: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "" }

    /// Uygulama başlarken (sayfa yüklenmeden önce) çağrılır: güncelleme olduysa yenilik duyurusunu sıraya koyar.
    static func basla() {
        let d = UserDefaults.standard
        let onceki = d.string(forKey: kSurum)
        if onceki != surum {
            // Önceki sürümler bu anahtarı yazmadı; sayfanın verisi varsa uygulama daha önce kullanılmıştır.
            let kullanilmis = onceki != nil || FileManager.default.fileExists(atPath: webVerisi.path)
            if kullanilmis { d.set(true, forKey: kYenilik) }
            d.set(surum, forKey: kSurum)
        }
    }

    /// Uygulama öne geldi: bekleyen hatırlatmayı sil, izin varsa yenilik duyurusunu kur.
    static func acildi() {
        merkez.removePendingNotificationRequests(withIdentifiers: [hatirlatId])
        merkez.removeDeliveredNotifications(withIdentifiers: [hatirlatId])
        izinliyse { yenilikKur() }
    }

    /// Uygulama arka plana geçti: 24 saat sonrasına (gündüze denk getirerek) bir hatırlatma kur.
    static func arkaPlan() {
        izinliyse {
            let c = UNMutableNotificationContent()
            c.title = tr ? "Sahada çizime bakman gerekirse Pafta burada 📐" : "Need to check a drawing on site? Pafta is here 📐"
            c.body = tr ? "NCZ, DWG ya da DXF çizimini aç, koordinat oku, ölç, PDF olarak kaydet."
                        : "Open an NCZ, DWG or DXF drawing, read coordinates, measure, save it as PDF."
            c.sound = .default
            let tetik = UNCalendarNotificationTrigger(dateMatching: gunduz(Date().addingTimeInterval(24 * 3600)), repeats: false)
            merkez.add(UNNotificationRequest(identifier: hatirlatId, content: c, trigger: tetik))
        }
    }

    /// İlk dosya açıldıktan sonra bir kez izin ister.
    static func izinIste() {
        let d = UserDefaults.standard
        guard !d.bool(forKey: kIzin) else { return }
        d.set(true, forKey: kIzin)
        merkez.requestAuthorization(options: [.alert, .sound]) { ok, _ in
            if ok { yenilikKur() }
        }
    }

    private static func yenilikKur() {
        let d = UserDefaults.standard
        guard d.bool(forKey: kYenilik) else { return }
        d.set(false, forKey: kYenilik)
        let c = UNMutableNotificationContent()
        c.title = tr ? "Pafta güncellendi: DWG artık açılıyor!" : "Pafta updated: DWG files open now!"
        c.body = tr ? "AutoCAD DWG çizimlerini telefonunda aç, internet gerekmez."
                    : "Open AutoCAD DWG drawings on your phone, no internet needed."
        c.sound = .default
        let tetik = UNCalendarNotificationTrigger(dateMatching: gunduz(Date().addingTimeInterval(3600)), repeats: false)
        merkez.add(UNNotificationRequest(identifier: yenilikId, content: c, trigger: tetik))
    }

    static func izinli() async -> Bool {
        let s = await merkez.notificationSettings()
        return s.authorizationStatus == .authorized || s.authorizationStatus == .provisional
    }

    /// Herkese duyuru: `sonra` saniye sonra (gündüze denk getirerek) bir kez gösterilir.
    static func duyuru(baslik: String, metin: String, sonra: TimeInterval) {
        let c = UNMutableNotificationContent()
        c.title = baslik
        c.body = metin
        c.sound = .default
        let tetik = UNCalendarNotificationTrigger(dateMatching: gunduz(Date().addingTimeInterval(sonra)), repeats: false)
        merkez.add(UNNotificationRequest(identifier: duyuruId, content: c, trigger: tetik))
    }

    private static func izinliyse(_ yap: @escaping () -> Void) {
        merkez.getNotificationSettings { s in
            if s.authorizationStatus == .authorized || s.authorizationStatus == .provisional { yap() }
        }
    }

    /// Saat 10:00-20:00 dışına düşerse sıradaki 10:00'a kaydırır.
    private static func gunduz(_ t: Date) -> DateComponents {
        let cal = Calendar.current
        var hedef = t
        let saat = cal.component(.hour, from: t)
        if saat < 10 {
            hedef = cal.date(bySettingHour: 10, minute: 0, second: 0, of: t) ?? t
        } else if saat >= 20 {
            let yarin = cal.date(byAdding: .day, value: 1, to: t) ?? t
            hedef = cal.date(bySettingHour: 10, minute: 0, second: 0, of: yarin) ?? t
        }
        return cal.dateComponents([.year, .month, .day, .hour, .minute], from: hedef)
    }

    private static var webVerisi: URL {
        FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("WebKit")
    }
}
