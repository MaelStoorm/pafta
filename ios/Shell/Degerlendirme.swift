import StoreKit
import UIKit

/// Apple'ın kendi "Bu uygulamayı değerlendirin" penceresini ister (yıldız ve yorum App Store'a gider).
/// Pencerenin gösterilip gösterilmeyeceğine iOS karar verir; bir kullanıcıya yılda en çok 3 kez çıkar.
/// Sayfa bunu yalnızca uygulama birkaç kez işe yaradıktan sonra ve 120 günde en çok bir kez ister.
@MainActor
enum Degerlendirme {
    static func iste(in view: UIView?) {
        guard let scene = view?.window?.windowScene else { return }
        if #available(iOS 16.0, *) {
            AppStore.requestReview(in: scene)
        } else {
            SKStoreReviewController.requestReview(in: scene)
        }
    }
}
