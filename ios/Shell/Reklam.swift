//
//  Pafta — alt banner reklamı (AdMob) ve reklam izni (UMP)
//  Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
//
//  Ekranın altında tek bir banner gösterilir; tam ekran reklam yoktur.
//  Pafta Plus'ta reklam hiç yüklenmez. Reklamlar, izin gereken ülkelerde
//  Google'ın izin penceresi (UMP) cevaplandıktan sonra istenir.
//

import GoogleMobileAds
import UIKit
import UserMessagingPlatform

@MainActor
final class Reklam: NSObject, BannerViewDelegate {
    static let shared = Reklam()
    static let bannerKimligi = "ca-app-pub-3290411400875200/5683601625"

    private weak var kutu: UIView?
    private var yerAc: ((CGFloat) -> Void)?
    private weak var ana: UIViewController?
    private var banner: BannerView?
    private var sdkBasladi = false
    private var izinSoruldu = false

    /// Banner'ın duracağı kutu; yerAc reklam alanının yüksekliğini ayarlar (ShellViewController verir)
    func bagla(kutu: UIView, ana: UIViewController, yerAc: @escaping (CGFloat) -> Void) {
        self.kutu = kutu
        self.ana = ana
        self.yerAc = yerAc
        guncelle()
    }

    /// Plus durumu değişince ya da ekran boyutu değişince çağrılır
    func guncelle() {
        if Plus.shared.plus { return kaldir() }
        if !izinSoruldu { return izinIste() }
        guard ConsentInformation.shared.canRequestAds else { return kaldir() }
        if !sdkBasladi {
            sdkBasladi = true
            MobileAds.shared.start(completionHandler: nil)
        }
        yukle()
    }

    private func izinIste() {
        izinSoruldu = true
        ConsentInformation.shared.requestConsentInfoUpdate(with: RequestParameters()) { [weak self] _ in
            Task { @MainActor in
                guard let self else { return }
                if let ana = self.ana {
                    ConsentForm.loadAndPresentIfRequired(from: ana) { [weak self] _ in
                        Task { @MainActor in self?.guncelle() }
                    }
                } else {
                    self.guncelle()
                }
            }
        }
        // Önceki oturumda izin alındıysa beklemeden başlanır
        if ConsentInformation.shared.canRequestAds { guncelle() }
    }

    private func yukle() {
        guard let kutu, let ana else { return }
        let genislik = ana.view.safeAreaLayoutGuide.layoutFrame.width
        guard genislik > 0 else { return }
        let boyut = currentOrientationAnchoredAdaptiveBanner(width: genislik)
        if let b = banner {
            if b.adSize.size.width != boyut.size.width { b.adSize = boyut; b.load(Request()) }
            return
        }
        let b = BannerView(adSize: boyut)
        b.adUnitID = Reklam.bannerKimligi
        b.rootViewController = ana
        b.delegate = self
        b.translatesAutoresizingMaskIntoConstraints = false
        kutu.addSubview(b)
        NSLayoutConstraint.activate([
            b.centerXAnchor.constraint(equalTo: kutu.centerXAnchor),
            b.topAnchor.constraint(equalTo: kutu.topAnchor),
        ])
        banner = b
        b.load(Request())
    }

    private func kaldir() {
        banner?.removeFromSuperview()
        banner = nil
        yerAc?(0)
    }

    // Reklam gelince yer açılır; gelmezse alan kapalı kalır
    nonisolated func bannerViewDidReceiveAd(_ bannerView: BannerView) {
        Task { @MainActor in
            guard !Plus.shared.plus else { return self.kaldir() }
            self.yerAc?(bannerView.adSize.size.height)
        }
    }

    nonisolated func bannerView(_ bannerView: BannerView, didFailToReceiveAdWithError error: Error) {
        Task { @MainActor in self.yerAc?(0) }
    }
}
