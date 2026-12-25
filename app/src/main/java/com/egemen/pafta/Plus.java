/*
 * Pafta — Pafta Plus aboneliği (Google Play Faturalandırma)
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
 *
 * Play Console'daki abonelik: ürün kimliği "pafta_plus", temel planlar "aylik" ve "yillik".
 * Plus durumu cihazda da saklanır; internet yokken uygulama son bilinen durumla açılır.
 */
package com.egemen.pafta;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;

class Plus implements PurchasesUpdatedListener {

    static final String URUN = "pafta_plus";

    interface Dinleyici {
        void degisti(boolean plus);
        void mesaj(String m);
    }

    private final Activity a;
    private final Dinleyici d;
    private final SharedPreferences sp;
    private final BillingClient bc;
    private ProductDetails urun;
    private volatile boolean plus;
    private boolean baglaniyor = false;
    private Runnable bekleyen;
    /** Fiyatlar gelmediyse nedeni: "" (bekleniyor), "baglanti:KOD", "urun:KOD", "urun_yok", "plan_yok" */
    private volatile String hata = "";
    private boolean getiriliyor = false;
    private int deneme = 0;
    private final Handler h = new Handler(Looper.getMainLooper());

    Plus(Activity a, Dinleyici d) {
        this.a = a;
        this.d = d;
        sp = a.getSharedPreferences("plus", Activity.MODE_PRIVATE);
        plus = sp.getBoolean("plus", false);
        bc = BillingClient.newBuilder(a)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        baglan(null);
    }

    boolean plusMu() { return plus; }

    /** Abonelik fiyatları, telefonun para birimiyle: {"ay":"99,99 ₺","yil":"799,99 ₺"}.
     *  Fiyatlar henüz yoksa yeniden istenir ve gelmeme nedeni "hata" alanında döner. */
    String fiyatlar() {
        JSONObject o = new JSONObject();
        if (urun == null) h.post(() -> { if (bc.isReady()) urunuGetir(); else baglan(null); });
        try {
            if (!hata.isEmpty()) o.put("hata", hata);
            if (urun != null && urun.getSubscriptionOfferDetails() != null) {
                for (ProductDetails.SubscriptionOfferDetails of : urun.getSubscriptionOfferDetails()) {
                    if (of.getOfferId() != null) continue; // indirim teklifleri değil, temel plan fiyatı
                    List<ProductDetails.PricingPhase> ph = of.getPricingPhases().getPricingPhaseList();
                    if (ph.isEmpty()) continue;
                    String f = ph.get(ph.size() - 1).getFormattedPrice();
                    double tutar = ph.get(ph.size() - 1).getPriceAmountMicros() / 1e6; // indirim oranını sayfa hesaplar
                    if ("aylik".equals(of.getBasePlanId())) { o.put("ay", f); o.put("ayS", tutar); }
                    if ("yillik".equals(of.getBasePlanId())) { o.put("yil", f); o.put("yilS", tutar); }
                }
            }
        } catch (Exception ignored) { }
        return o.toString();
    }

    private void baglan(Runnable sonra) {
        if (sonra != null) bekleyen = sonra;
        if (bc.isReady()) { calistir(); return; }
        if (baglaniyor) return;
        baglaniyor = true;
        bc.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                baglaniyor = false;
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    urunuGetir();
                    kontrol(false);
                    calistir();
                } else {
                    hata = "baglanti:" + r.getResponseCode();
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                baglaniyor = false;
            }
        });
    }

    private void calistir() {
        Runnable r = bekleyen;
        bekleyen = null;
        if (r != null) r.run();
    }

    private void urunuGetir() {
        if (getiriliyor || urun != null) return;
        getiriliyor = true;
        QueryProductDetailsParams p = QueryProductDetailsParams.newBuilder()
                .setProductList(Collections.singletonList(QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(URUN).setProductType(BillingClient.ProductType.SUBS).build()))
                .build();
        bc.queryProductDetailsAsync(p, (r, sonuc) -> {
            getiriliyor = false;
            List<ProductDetails> list = sonuc == null ? null : sonuc.getProductDetailsList();
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && list != null && !list.isEmpty()) {
                urun = list.get(0);
                hata = urun.getSubscriptionOfferDetails() == null || urun.getSubscriptionOfferDetails().isEmpty() ? "plan_yok" : "";
                return;
            }
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) hata = "urun:" + r.getResponseCode();
            else if (sonuc != null && sonuc.getUnfetchedProductList() != null && !sonuc.getUnfetchedProductList().isEmpty())
                hata = "urun_yok:" + sonuc.getUnfetchedProductList().get(0).getStatusCode();
            else hata = "urun_yok";
            // geçici sorunlarda birkaç kez daha denenir (3, 6, 12 sn sonra)
            if (deneme < 3) { long ms = 3000L << deneme++; h.postDelayed(() -> { if (bc.isReady()) urunuGetir(); else baglan(null); }, ms); }
        });
    }

    /** Mağazadaki aboneliği yeniden okur. bildir=true ise sonucu kullanıcıya söyler (geri yükle). */
    void kontrol(boolean bildir) {
        if (!bc.isReady()) { baglan(() -> kontrol(bildir)); return; }
        bc.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
                (r, list) -> {
                    if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        if (bildir) d.mesaj("Mağazaya bağlanılamadı. İnternetini kontrol et.");
                        return;
                    }
                    boolean var = false;
                    for (Purchase p : list) {
                        if (p.getProducts().contains(URUN) && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                            var = true;
                            onayla(p);
                        }
                    }
                    ayarla(var);
                    if (bildir) d.mesaj(var ? "Pafta Plus geri yüklendi." : "Bu Google hesabında Pafta Plus aboneliği bulunamadı.");
                });
    }

    void satinAl(String plan) {
        if (urun == null) {
            baglan(() -> { if (urun == null) d.mesaj("Mağazaya bağlanılamadı. Biraz sonra tekrar dene."); else satinAl(plan); });
            if (bc.isReady()) urunuGetir();
            return;
        }
        String temel = "ay".equals(plan) ? "aylik" : "yillik";
        String token = null;
        if (urun.getSubscriptionOfferDetails() != null) {
            for (ProductDetails.SubscriptionOfferDetails of : urun.getSubscriptionOfferDetails()) {
                if (!temel.equals(of.getBasePlanId())) continue;
                // varsa tanıtım teklifi (ör. ücretsiz deneme) öncelikli, yoksa temel plan
                if (token == null || of.getOfferId() != null) token = of.getOfferToken();
            }
        }
        if (token == null) { d.mesaj("Bu plan şu an satışta değil."); return; }
        BillingFlowParams f = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                        BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(urun).setOfferToken(token).build()))
                .build();
        String t = token;
        a.runOnUiThread(() -> {
            BillingResult r = bc.launchBillingFlow(a, f);
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK && t != null)
                d.mesaj("Satın alma ekranı açılamadı.");
        });
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> list) {
        int k = r.getResponseCode();
        if (k == BillingClient.BillingResponseCode.OK && list != null) {
            for (Purchase p : list) {
                if (!p.getProducts().contains(URUN)) continue;
                if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    onayla(p);
                    ayarla(true);
                } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    d.mesaj("Ödemen onay bekliyor. Onaylanınca Plus kendiliğinden açılır.");
                }
            }
        } else if (k == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            kontrol(true);
        } else if (k != BillingClient.BillingResponseCode.USER_CANCELED) {
            d.mesaj("Satın alma tamamlanamadı.");
        }
    }

    private void onayla(Purchase p) {
        if (p.isAcknowledged()) return;
        bc.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> { });
    }

    private void ayarla(boolean yeni) {
        boolean eski = plus;
        plus = yeni;
        sp.edit().putBoolean("plus", yeni).apply();
        if (eski != yeni) d.degisti(yeni);
    }

    void kapat() {
        try { bc.endConnection(); } catch (Exception ignored) { }
    }
}
