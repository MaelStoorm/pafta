/*
 * Herkese duyuru (Android'deki Duyuru.java'nın karşılığı): Pafta'nın sitesindeki küçük duyuru dosyası okunur;
 * yeni bir duyuru varsa telefonda bir kez yerel bildirim olarak gösterilir.
 *  - Uygulama açılınca (en çok 12 saatte bir) ve iOS izin verdikçe arka planda bakılır.
 *  - Yalnızca aşağıdaki sabit adres okunur; telefona ya da kullanıcıya ait hiçbir bilgi gönderilmez.
 *  - Dosyadan yalnızca bildirimin başlığı ve metni alınır; uygulamanın özellikleri buradan değiştirilemez.
 *  - Bildirim izni yoksa ya da kullanıcı Hakkında'dan kapattıysa dosya hiç okunmaz.
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. Tüm hakları saklıdır.
 */
import BackgroundTasks
import Foundation

enum Duyuru {
    private static let adres = "https://maelstoorm.github.io/pafta-duyuru.json"
    private static let gorev = "com.egemen.pafta.duyuru"
    private static let kKapali = "pafta.duyuru.kapali"
    private static let kNo = "pafta.duyuru.no"
    private static let kBakildi = "pafta.duyuru.bakildi"
    private static let ara: TimeInterval = 12 * 3600

    static var acik: Bool { !UserDefaults.standard.bool(forKey: kKapali) }

    static func ayarla(_ ac: Bool) {
        UserDefaults.standard.set(!ac, forKey: kKapali)
        if ac { acildi() } else { BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: gorev) }
    }

    /// Uygulama başlarken bir kez: arka plan görevini tanıtır (Info.plist'te aynı adla yazılıdır).
    static func kaydet() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: gorev, using: nil) { g in
            planla()
            let is_ = Task {
                await bak(arkada: true)
                g.setTaskCompleted(success: !Task.isCancelled)
            }
            g.expirationHandler = { is_.cancel() }
        }
    }

    /// Uygulama arka plana geçince: sıradaki denetimi iste. Ne zaman çalışacağına iOS karar verir.
    static func planla() {
        guard acik else { return }
        let i = BGAppRefreshTaskRequest(identifier: gorev)
        i.earliestBeginDate = Date().addingTimeInterval(ara)
        try? BGTaskScheduler.shared.submit(i)
    }

    /// Uygulama açılınca: son denetim eskiyse bak.
    static func acildi() {
        let son = UserDefaults.standard.double(forKey: kBakildi)
        guard abs(Date().timeIntervalSince1970 - son) > ara else { return }
        Task { await bak(arkada: false) }
    }

    private static func bak(arkada: Bool) async {
        guard acik, await Bildirim.izinli(), let veri = await indir() else { return }
        let d = UserDefaults.standard
        d.set(Date().timeIntervalSince1970, forKey: kBakildi)
        guard let m = DuyuruMetni.sec(veri, telefon: "iphone", dil: dil, son: d.integer(forKey: kNo),
                                      bugun: gun(Date()), kurulum: gun(kurulum)) else { return }
        d.set(m.no, forKey: kNo)
        // Uygulama açıkken iOS bildirimi göstermez; bu yüzden öndeyken bulunan duyuru bir saat sonraya kurulur
        Bildirim.duyuru(baslik: m.baslik, metin: m.metin, sonra: arkada ? 120 : 3600)
    }

    private static func indir() async -> Data? {
        guard let u = URL(string: adres) else { return nil }
        let a = URLSessionConfiguration.ephemeral
        a.timeoutIntervalForRequest = 10
        a.httpShouldSetCookies = false
        a.httpAdditionalHeaders = ["User-Agent": "Pafta"]
        let o = URLSession(configuration: a)
        defer { o.finishTasksAndInvalidate() }
        guard let (veri, yanit) = try? await o.data(from: u), let y = yanit as? HTTPURLResponse,
              y.statusCode == 200, y.url?.host == u.host, veri.count <= 8192 else { return nil }
        return veri
    }

    private static var dil: String { (Locale.preferredLanguages.first ?? "tr").lowercased().hasPrefix("tr") ? "tr" : "en" }

    /// Uygulamanın telefona ilk kurulduğu gün (Belgeler klasörünün oluşma tarihi)
    private static var kurulum: Date {
        let k = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].path
        return ((try? FileManager.default.attributesOfItem(atPath: k))?[.creationDate] as? Date) ?? Date()
    }

    private static func gun(_ t: Date) -> String {
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: t)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}
