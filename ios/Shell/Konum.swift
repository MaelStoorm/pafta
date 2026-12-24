//
//  Pafta — Konumum (Plus)
//  Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
//
//  Telefonun konumu yalnızca ekranda, çizimin üzerinde gösterilir; hiçbir yere gönderilmez, saklanmaz.
//  Sayfaya window.onKonum({lat, lon, acc, gps, yas, kaba}) ya da window.onKonum({hata}) olarak verilir.
//

import CoreLocation
import Foundation

@MainActor
final class Konum: NSObject, CLLocationManagerDelegate {
    static let shared = Konum()

    private let yon = CLLocationManager()
    private var acik = false
    private var izinIstendi = false
    /// Sayfaya JSON gönderir (ShellViewController bağlar)
    var gonder: ((String) -> Void)?

    override init() {
        super.init()
        yon.delegate = self
        yon.desiredAccuracy = kCLLocationAccuracyBest
        yon.distanceFilter = kCLDistanceFilterNone
        yon.activityType = .otherNavigation
    }

    func baslat() {
        acik = true
        izinIstendi = false
        dene()
    }

    func durdur() {
        acik = false
        yon.stopUpdatingLocation()
    }

    /// Uygulama arka plana geçince durur, öne gelince sayfa açık bıraktıysa sürer
    func arkaPlan() { if acik { yon.stopUpdatingLocation() } }
    func onPlan() { if acik { dene() } }

    private func dene() {
        guard CLLocationManager.locationServicesEnabled() else { return hata("kapali") }
        switch yon.authorizationStatus {
        case .notDetermined:
            if izinIstendi { return hata("izin") }
            izinIstendi = true
            yon.requestWhenInUseAuthorization()   // cevap locationManagerDidChangeAuthorization'a gelir
        case .denied, .restricted:
            hata("izin")
        default:
            yon.startUpdatingLocation()
        }
    }

    private func hata(_ kod: String) {
        acik = false
        yon.stopUpdatingLocation()
        gonder?("{\"hata\":\"\(kod)\"}")
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            guard self.acik else { return }
            switch manager.authorizationStatus {
            case .notDetermined: break
            case .denied, .restricted: self.hata("izin")
            default: manager.startUpdatingLocation()
            }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let l = locations.last, l.horizontalAccuracy >= 0 else { return }
        let kaba = manager.accuracyAuthorization == .reducedAccuracy
        let yas = max(0, Int(Date().timeIntervalSince(l.timestamp) * 1000))
        // iOS ölçümün kaynağını söylemez; 30 m'den iyi ölçümler uydu ölçümü sayılır
        let gps = !kaba && l.horizontalAccuracy <= 30
        let json = "{\"lat\":\(l.coordinate.latitude),\"lon\":\(l.coordinate.longitude),\"acc\":\(l.horizontalAccuracy)"
            + ",\"gps\":\(gps),\"yas\":\(yas),\"kaba\":\(kaba)}"
        Task { @MainActor in if self.acik { self.gonder?(json) } }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let kod = (error as? CLError)?.code
        Task { @MainActor in
            guard self.acik else { return }
            if kod == .denied { self.hata("izin") }
            // .locationUnknown geçicidir; yeni ölçüm beklenir
        }
    }
}
