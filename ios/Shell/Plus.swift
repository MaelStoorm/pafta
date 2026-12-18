//
//  Pafta — Pafta Plus aboneliği (StoreKit 2)
//  Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
//
//  App Store Connect'teki abonelik grubu "Pafta Plus":
//  com.egemen.pafta.plus.aylik ve com.egemen.pafta.plus.yillik
//  Plus durumu cihazda da saklanır; sayfa açılırken son bilinen durumla başlar.
//

import Foundation
import StoreKit

@MainActor
final class Plus {
    static let shared = Plus()
    static let urunler = ["ay": "com.egemen.pafta.plus.aylik", "yil": "com.egemen.pafta.plus.yillik"]

    private(set) var plus: Bool = UserDefaults.standard.bool(forKey: "pafta.plus")
    private var magaza: [String: Product] = [:]
    private var dinleme: Task<Void, Never>?
    /// Durum ya da fiyatlar değişince sayfaya bildirmek için (ShellViewController bağlar)
    var bildir: ((_ degisti: Bool) -> Void)?
    var mesaj: ((String) -> Void)?

    func basla() {
        dinleme = Task { [weak self] in
            for await sonuc in Transaction.updates {
                if case .verified(let t) = sonuc { await t.finish() }
                await self?.kontrol(bildirim: false)
            }
        }
        Task { await urunleriGetir(); await kontrol(bildirim: false) }
    }

    /// Sayfaya verilecek fiyatlar: {"ay":"₺99,99","yil":"₺799,99"}
    var fiyatlar: [String: String] {
        var o: [String: String] = [:]
        for (k, id) in Plus.urunler {
            if let p = magaza[id] { o[k] = p.displayPrice; o[k + "S"] = NSDecimalNumber(decimal: p.price).stringValue }
        }
        return o
    }

    private func urunleriGetir() async {
        do {
            let list = try await Product.products(for: Array(Plus.urunler.values))
            for p in list { magaza[p.id] = p }
            bildir?(false)
        } catch { }
    }

    func kontrol(bildirim: Bool) async {
        var var_ = false
        for await sonuc in Transaction.currentEntitlements {
            if case .verified(let t) = sonuc, Plus.urunler.values.contains(t.productID), t.revocationDate == nil {
                if let son = t.expirationDate, son < Date() { continue }
                var_ = true
            }
        }
        let eski = plus
        plus = var_
        UserDefaults.standard.set(var_, forKey: "pafta.plus")
        if eski != var_ { bildir?(true) }
        if bildirim { mesaj?(var_ ? "Pafta Plus geri yüklendi." : "Bu Apple hesabında Pafta Plus aboneliği bulunamadı.") }
    }

    func satinAl(_ plan: String) {
        Task {
            if magaza.isEmpty { await urunleriGetir() }
            guard let id = Plus.urunler[plan] ?? Plus.urunler["yil"], let p = magaza[id] else {
                mesaj?("Mağazaya bağlanılamadı. Biraz sonra tekrar dene.")
                return
            }
            do {
                let r = try await p.purchase()
                switch r {
                case .success(let v):
                    if case .verified(let t) = v { await t.finish() }
                    await kontrol(bildirim: false)
                case .pending:
                    mesaj?("Ödemen onay bekliyor. Onaylanınca Plus kendiliğinden açılır.")
                case .userCancelled:
                    break
                @unknown default:
                    break
                }
            } catch {
                mesaj?("Satın alma tamamlanamadı.")
            }
        }
    }

    func geriYukle() {
        Task {
            try? await AppStore.sync()
            await kontrol(bildirim: true)
        }
    }
}
