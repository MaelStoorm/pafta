/*
 * Pafta — NCZ görüntüleyici
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
 */
package com.egemen.pafta;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Looper;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import com.google.android.gms.ads.AdRequest;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends Activity {

    private static final String START_URL = "https://appassets.androidplatform.net/assets/index.html";
    private static final int REQ_OPEN = 1;
    private static final int REQ_SAVE = 2;
    private static final int REQ_LOC = 8;

    // Konumum (Pafta Plus): telefonun konumu yalnızca ekranda gösterilir, hiçbir yere gönderilmez
    private LocationManager konumYon;
    private LocationListener konumDinle;

    private WebView web;
    private FrameLayout adContainer;
    private AdView adView;
    private WebViewAssetLoader assetLoader;
    private Plus plus;
    private ConsentInformation consentInformation;
    private final AtomicBoolean adsStarted = new AtomicBoolean(false);

    private static boolean bellekYetmedi = false;
    private boolean ekranda = false;
    private boolean klavyeAcik = false;
    private boolean pageReady = false;
    private final List<Uri> pendingUris = new ArrayList<>();
    private byte[] pendingSaveData;
    private String pendingSaveName;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int bg = Color.parseColor("#050806");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bg);

        web = new WebView(this);
        web.setBackgroundColor(bg);
        root.addView(web, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        adContainer = new FrameLayout(this);
        root.addView(adContainer, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(root);
        // Sistem çubuklarının arkasına çiz, boşluğu kendimiz verelim (tüm sürümlerde aynı davranış)
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            root.setSystemUiVisibility(flags);
        }
        applySystemBarInsets(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::geri);
        }
        setupWebView();
        new Thread(() -> paylasimTemizle(new File(getCacheDir(), "paylas"), 0)).start();
        plus = new Plus(this, new Plus.Dinleyici() {
            @Override public void degisti(boolean p) {
                runOnUiThread(() -> {
                    reklamlariAyarla();
                    if (pageReady) js("window.onPlusChanged&&window.onPlusChanged()");
                });
            }
            @Override public void mesaj(String m) { toastJs(m); }
        });
        if (!bellekYetmedi) collectIntentUris(getIntent()); // belleğe sığmayan dosya kendiliğinden yeniden açılmaz
        web.loadUrl(START_URL);
        requestConsentThenAds();
        Bildirim.kanal(this);
        Bildirim.kontrolKur(this);
        Duyuru.kur(this);
        guncellemeVarMi();
        izinIste();
    }

    /* ---------------- Play güncellemesi: açılışta sorulur, arka planda iner, hazır olunca kurulur ---------------- */
    private static final int REQ_GUNCELLE = 9;
    private AppUpdateManager guncelleme;
    private final InstallStateUpdatedListener inen = d -> { if (d.installStatus() == InstallStatus.DOWNLOADED) guncellemeHazir(); };

    private void guncellemeVarMi() {
        try {
            guncelleme = AppUpdateManagerFactory.create(getApplicationContext());
            guncelleme.registerListener(inen);
            guncelleme.getAppUpdateInfo().addOnSuccessListener(this, b -> {
                if (b.installStatus() == InstallStatus.DOWNLOADED) { guncellemeHazir(); return; }
                android.content.SharedPreferences p = getSharedPreferences("bildirim", MODE_PRIVATE);
                // aynı sürüm için bir kez sorulur
                if (b.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE || p.getInt("soruldu", 0) >= b.availableVersionCode()
                        || !b.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) return;
                p.edit().putInt("soruldu", b.availableVersionCode()).apply();
                try {
                    guncelleme.startUpdateFlowForResult(b, this, AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(), REQ_GUNCELLE);
                } catch (Exception ignored) { }
            });
        } catch (RuntimeException ignored) { }
    }

    private void guncellemeHazir() {
        runOnUiThread(() -> js("window.onGuncelleme&&window.onGuncelleme()"));
    }

    /* ---------------- Bildirim izni (Android 13+), bir kez sorulur ---------------- */
    private void izinIste() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
        android.content.SharedPreferences p = getSharedPreferences("bildirim", MODE_PRIVATE);
        if (p.getBoolean("izinSoruldu", false)) return;
        p.edit().putBoolean("izinSoruldu", true).apply();
        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 7);
    }

    /* ---------------- Kenardan kenara ekran (Android 15+) ---------------- */
    private void applySystemBarInsets(View root) {
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout());
                // Klavye açılınca sayfa onun üstüne sığar; alttaki kartların kutuları klavyenin altında kalmaz
                int k = insets.getInsets(WindowInsets.Type.ime()).bottom;
                klavyeDegisti(k > i.bottom);
                v.setPadding(i.left, i.top, i.right, Math.max(i.bottom, k));
                return new WindowInsets.Builder(insets).setInsets(WindowInsets.Type.ime(), Insets.NONE).build();
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
    }

    /** Klavye açıkken alt banner gizlenir: yer kalsın ve klavyeye dokunurken yanlışlıkla reklama basılmasın. */
    private void klavyeDegisti(boolean acik) {
        if (acik == klavyeAcik) return;
        klavyeAcik = acik;
        if (plus == null || !plus.plusMu()) adContainer.setVisibility(acik ? View.GONE : View.VISIBLE);
    }

    /* ---------------- WebView ---------------- */
    private void setupWebView() {
        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .addPathHandler("/dosya/", this::acilanDosya)
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);

        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));
                } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                if (bellekYetmedi) {
                    bellekYetmedi = false;
                    toastJs("Bu dosya telefonun belleğine sığmadı. Açık uygulamaları kapatıp yeniden dene ya da çizimi küçült.");
                }
                flushPendingUris();
            }

            /** Çok büyük bir çizimde sistem sayfayı kapatırsa uygulama çökmesin, yeniden açılsın. */
            @android.annotation.TargetApi(26)
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != web) return true;
                pageReady = false;
                bellekYetmedi = ekranda; // arka planda kapatıldıysa sebep dosya değildir
                ViewGroup kap = (ViewGroup) web.getParent();
                if (kap != null) kap.removeView(web);
                web.destroy();
                web = null;
                recreate();
                return true;
            }
        });
    }

    private void startSave(String name, byte[] bytes) {
        runOnUiThread(() -> {
            pendingSaveName = name;
            pendingSaveData = bytes;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            // octet-stream: Android'in adın sonuna .txt eklemesini önler
            i.setType("application/octet-stream");
            i.putExtra(Intent.EXTRA_TITLE, name);
            try {
                startActivityForResult(i, REQ_SAVE);
            } catch (Exception e) {
                toastJs("Kaydetme ekranı açılamadı.");
            }
        });
    }

    /** Sayfadaki JavaScript'in çağırdığı köprü: window.AndroidBridge */
    private class Bridge {
        /** İnen güncellemeyi kurar (uygulama yeniden açılır). */
        @JavascriptInterface
        public void guncellemeyiKur() {
            if (guncelleme != null) guncelleme.completeUpdate();
        }

        /** Sayfa dosyayı açmayı bitirdi (ya da vazgeçti): çekilen reklam geri gelebilir. */
        @JavascriptInterface
        public void dosyaBitti() { runOnUiThread(reklamGeri); }

        /** Hakkında penceresindeki "Pafta duyuruları" düğmesi */
        @JavascriptInterface
        public boolean duyuruAcik() { return Duyuru.acik(MainActivity.this); }

        @JavascriptInterface
        public void duyuruAyarla(boolean ac) { Duyuru.ayarla(MainActivity.this, ac); }

        // Google Play'in kendi "değerlendir" penceresi; gösterilip gösterilmeyeceğine Play karar verir
        @JavascriptInterface
        public void requestReview() {
            runOnUiThread(() -> {
                try {
                    ReviewManager rm = ReviewManagerFactory.create(MainActivity.this);
                    rm.requestReviewFlow().addOnCompleteListener(task -> {
                        if (task.isSuccessful() && !isFinishing()) rm.launchReviewFlow(MainActivity.this, task.getResult());
                    });
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void pickNcz() {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(i, REQ_OPEN);
                } catch (Exception e) {
                    toastJs("Dosya seçici açılamadı.");
                }
            });
        }

        @JavascriptInterface
        public void saveFile(String name, String data) {
            startSave(name, data == null ? new byte[0] : data.getBytes(StandardCharsets.UTF_8));
        }

        @JavascriptInterface
        public void saveFileBase64(String name, String b64) {
            byte[] bytes;
            try {
                bytes = Base64.decode(b64, Base64.DEFAULT);
            } catch (Exception e) {
                toastJs("Dosya hazırlanamadı.");
                return;
            }
            startSave(name, bytes);
        }

        // Kaydetmenin sonucu sayfaya window.onKayit(true/false) ile bildirilir
        @JavascriptInterface
        public boolean kayitBildirir() { return true; }

        // Pafta Plus
        @JavascriptInterface
        public boolean isPlus() { return plus != null && plus.plusMu(); }

        @JavascriptInterface
        public String plusPrices() { return plus == null ? "{}" : plus.fiyatlar(); }

        @JavascriptInterface
        public void buyPlus(String plan) { if (plus != null) plus.satinAl(plan); }

        @JavascriptInterface
        public void restorePlus() { if (plus != null) plus.kontrol(true); }

        // Dışa aktarılan dosyayı paylaşım menüsüyle gönder (WhatsApp, e-posta...)
        @JavascriptInterface
        public void shareFile(String name, String b64, String mime) {
            try {
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                File kok = new File(getCacheDir(), "paylas");
                paylasimTemizle(kok, 10 * 60 * 1000L);
                File dir = new File(kok, String.valueOf(System.currentTimeMillis()));
                dir.mkdirs();
                File f = new File(dir, name.replaceAll("[\\/:*?\"<>|]", "_"));
                try (FileOutputStream os = new FileOutputStream(f)) { os.write(bytes); }
                Uri u = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".dosya", f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                i.putExtra(Intent.EXTRA_STREAM, u);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> {
                    try { startActivity(Intent.createChooser(i, "Paylaş")); }
                    catch (Exception e) { toastJs("Paylaşım ekranı açılamadı."); }
                });
            } catch (Exception e) {
                toastJs("Dosya paylaşılamadı.");
            }
        }

        @JavascriptInterface
        public void konumBaslat() { runOnUiThread(() -> { konumIzinIstendi = false; MainActivity.this.konumBaslat(); }); }

        // Uygulamanın ayar sayfası (ör. "Hassas konum"u açmak için)
        @JavascriptInterface
        public void ayarlarAc() {
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null)));
                } catch (Exception e) { toastJs("Ayarlar açılamadı."); }
            });
        }

        @JavascriptInterface
        public void konumDurdur() { runOnUiThread(MainActivity.this::konumDurdur); }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Pafta", text));
            });
        }
    }

    /** Paylaşım klasöründe yaşı sinirMs'den büyük alt klasörleri ve dosyaları siler (0: hepsi). */
    private static void paylasimTemizle(File kok, long sinirMs) {
        File[] l = kok.listFiles();
        if (l == null) return;
        long simdi = System.currentTimeMillis();
        for (File f : l) {
            if (simdi - f.lastModified() < sinirMs) continue;
            File[] ic = f.listFiles();
            if (ic != null) for (File x : ic) x.delete();
            f.delete();
        }
    }

    /* ---------------- Konumum ---------------- */
    // Kullanıcı Konumum'a her bastığında izin en çok bir kez istenir; "yaklaşık" seçilirse onunla çalışılır (tekrar istenmez)
    private boolean konumIzinIstendi = false;
    private boolean konumKaba = false;

    private void konumBaslat() {
        boolean ince = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        boolean kaba = checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!ince && !kaba) {
            if (konumIzinIstendi) { konumJs("{\"hata\":\"izin\"}"); return; }
            konumIzinIstendi = true;
            requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION,
                    android.Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
            return;
        }
        konumKaba = !ince;
        konumDurdur();
        konumYon = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (konumYon == null) { konumJs("{\"hata\":\"yok\"}"); return; }
        boolean gpsAcik = konumYon.isProviderEnabled(LocationManager.GPS_PROVIDER), agAcik = konumYon.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        if (!gpsAcik && !agAcik) {
            konumJs("{\"hata\":\"kapali\"}");
            return;
        }
        // yalnızca yaklaşık izinde GPS sağlayıcısı kullanılamaz; ağ konumu kapalıysa kullanıcıya söylenir
        if (konumKaba && !agAcik) { konumJs("{\"hata\":\"kaba\"}"); return; }
        konumDinle = new LocationListener() {
            @Override public void onLocationChanged(Location l) { konumGonder(l); }
            @Override public void onStatusChanged(String p, int s, Bundle b) { }
            @Override public void onProviderEnabled(String p) { }
            @Override public void onProviderDisabled(String p) { }
        };
        try {
            for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (!konumYon.isProviderEnabled(p)) continue;
                if (konumKaba && LocationManager.GPS_PROVIDER.equals(p)) continue;
                konumYon.requestLocationUpdates(p, 1000, 0, konumDinle, Looper.getMainLooper());
                Location son = konumYon.getLastKnownLocation(p);
                if (son != null && System.currentTimeMillis() - son.getTime() < 30000) konumGonder(son);
            }
        } catch (SecurityException e) {
            konumJs("{\"hata\":\"izin\"}");
        }
    }

    private void konumDurdur() {
        if (konumYon != null && konumDinle != null) {
            try { konumYon.removeUpdates(konumDinle); } catch (Exception ignored) { }
        }
        konumDinle = null;
    }

    private void konumGonder(Location l) {
        konumJs("{\"lat\":" + l.getLatitude() + ",\"lon\":" + l.getLongitude()
                + ",\"acc\":" + (l.hasAccuracy() ? l.getAccuracy() : 99)
                + ",\"gps\":" + LocationManager.GPS_PROVIDER.equals(l.getProvider())
                + ",\"yas\":" + Math.max(0, System.currentTimeMillis() - l.getTime())
                + ",\"kaba\":" + konumKaba + "}");
    }

    private void konumJs(String json) {
        if (web == null || !pageReady) return;
        js("window.onKonum&&window.onKonum(" + json + ")");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQ_LOC) return;
        // hassas ya da yalnızca yaklaşık izin verildiyse başlar; konumBaslat izni bu oturumda yeniden istemez
        boolean ok = false;
        for (int g : grantResults) if (g == PackageManager.PERMISSION_GRANTED) ok = true;
        if (ok) konumBaslat(); else konumJs("{\"hata\":\"izin\"}");
    }

    private boolean konumDurakladi = false;

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_OPEN) {
            if (resultCode != RESULT_OK || data == null) return;
            if (data.getData() != null) {
                pendingUris.add(data.getData());
            }
            flushPendingUris();
        } else if (requestCode == REQ_SAVE) {
            byte[] payload = pendingSaveData;
            String name = pendingSaveName;
            pendingSaveData = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null && payload == null) {
                // Kaydetme ekranı açıkken telefon Pafta'yı kapatmış: veri kalmadı, boş dosya bırakılmaz
                try { android.provider.DocumentsContract.deleteDocument(getContentResolver(), data.getData()); } catch (Exception ignored) { }
                android.widget.Toast.makeText(this, "Dosya kaydedilemedi. Çizimi açıp yeniden kaydet.", android.widget.Toast.LENGTH_LONG).show();
                kayitSonucu(false);
                return;
            }
            if (resultCode != RESULT_OK || data == null || data.getData() == null || payload == null) {
                toastJs("Kaydetme iptal edildi.");
                kayitSonucu(false);
                return;
            }
            Uri hedef = data.getData();
            new Thread(() -> { // büyük dosyalarda arayüz donmasın
                try (OutputStream os = getContentResolver().openOutputStream(hedef, "wt")) {
                    if (os == null) throw new Exception("stream");
                    os.write(payload);
                    toastJs(displayName(hedef, name) + " kaydedildi.");
                    kayitSonucu(true);
                } catch (Exception e) {
                    toastJs("Dosya yazılamadı: " + e.getMessage());
                    kayitSonucu(false);
                }
            }).start();
        }
    }

    /* ---------------- Dışarıdan gelen dosyalar ---------------- */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        collectIntentUris(intent);
        flushPendingUris();
    }

    private void collectIntentUris(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String a = intent.getAction();
        if (Intent.ACTION_VIEW.equals(a) && intent.getData() != null) {
            pendingUris.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(a)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) pendingUris.add(u);
        }
    }

    private void flushPendingUris() {
        if (!pageReady || pendingUris.isEmpty()) return;
        // Görüntüleyici tek dosya gösterir: en son gelen dosyayı aç
        Uri u = pendingUris.get(pendingUris.size() - 1);
        pendingUris.clear();
        if (boyut(u) > BUYUK_DOSYA) reklamiCek();
        long no = ++dosyaNo;
        acilan = u;
        new Thread(() -> js("window.onNativeUrl(" + JSONObject.quote(displayName(u, "dosya.ncz"))
                + ",\"/dosya/" + no + "\")")).start();
    }

    /** Sayfada kod çalıştırır; sayfa bu arada kapandıysa bir şey yapmaz. */
    private void js(String kod) {
        WebView w = web;
        if (w != null) w.post(() -> { if (w == web) w.evaluateJavascript(kod, null); });
    }

    // Seçilen dosya sayfaya akış olarak verilir: uygulamanın belleğine alınmaz, büyük çizimler de açılır
    private volatile Uri acilan;
    private volatile long dosyaNo = 0;

    private WebResourceResponse acilanDosya(String yol) {
        Uri u = acilan;
        Map<String, String> baslik = new HashMap<>();
        baslik.put("Cache-Control", "no-store");
        try {
            if (u != null && yol.equals(String.valueOf(dosyaNo))) {
                InputStream in = getContentResolver().openInputStream(u);
                if (in != null) return new WebResourceResponse("application/octet-stream", null, 200, "OK", baslik, in);
            }
        } catch (Exception ignored) { }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Yok", baslik, new ByteArrayInputStream(new byte[0]));
    }

    /** Dosyanın büyüklüğü (bayt); bilinmiyorsa büyük sayılır. */
    private long boyut(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getLong(0);
        } catch (Exception ignored) { }
        return Long.MAX_VALUE;
    }

    private String displayName(Uri uri, String fallback) {
        try (Cursor c = getContentResolver().query(uri,
                new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) return n;
            }
        } catch (Exception ignored) { }
        String last = uri.getLastPathSegment();
        return last != null ? last : fallback;
    }

    private void kayitSonucu(boolean ok) {
        if (web == null) return;
        js("window.onKayit&&window.onKayit(" + ok + ")");
    }

    private void toastJs(String msg) {
        if (web == null) return;
        js("window.__toast&&window.__toast(" + JSONObject.quote(msg) + ")");
    }

    /* ---------------- Reklam: önce izin (UMP), sonra banner ---------------- */
    private void requestConsentThenAds() {
        consentInformation = UserMessagingPlatform.getConsentInformation(this);
        ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
        consentInformation.requestConsentInfoUpdate(this, params,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(this, formError -> {
                    if (consentInformation.canRequestAds()) startAds();
                }),
                requestError -> {
                    if (consentInformation.canRequestAds()) startAds();
                });
        if (consentInformation.canRequestAds()) startAds();
    }

    /** Plus kullanıcısına reklam gösterilmez. */
    private void reklamlariAyarla() {
        if (plus != null && plus.plusMu()) {
            if (adView != null) { adView.destroy(); adView = null; }
            adContainer.removeAllViews();
            adContainer.setVisibility(View.GONE);
        } else {
            adContainer.setVisibility(klavyeAcik ? View.GONE : View.VISIBLE);
            if (adsStarted.get() && adView == null) loadBanner();
            else if (consentInformation != null && consentInformation.canRequestAds()) startAds();
        }
    }

    /* Büyük dosya açılırken reklam kaldırılır: reklam sayfası çizimle aynı süreçte çalışır, belleğini paylaşır ve o süreç
       bellek yüzünden kapanırsa uygulamanın da kapanmasına yol açar. Dosya açılınca (ya da en geç 3 dakikada) geri gelir. */
    private static final long BUYUK_DOSYA = 3_000_000;
    private boolean reklamCekildi = false;
    private final Runnable reklamGeri = () -> {
        if (!reklamCekildi || isDestroyed()) return;
        reklamCekildi = false;
        if (adsStarted.get() && adView == null) loadBanner();
    };

    private void reklamiCek() {
        reklamCekildi = true;
        if (adView != null) { adContainer.removeAllViews(); adView.destroy(); adView = null; }
        adContainer.removeCallbacks(reklamGeri);
        adContainer.postDelayed(reklamGeri, 180_000);
    }

    private void startAds() {
        if (plus != null && plus.plusMu()) return;
        if (adsStarted.getAndSet(true)) return;
        new Thread(() -> {
            MobileAds.initialize(this, status -> { });
            runOnUiThread(this::loadBanner);
        }).start();
    }

    private void loadBanner() {
        if (reklamCekildi || isDestroyed()) return;
        if (plus != null && plus.plusMu()) return;
        adView = new AdView(this);
        adView.setAdUnitId(getString(R.string.admob_banner_id));
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int widthDp = (int) (dm.widthPixels / dm.density);
        adView.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(this, widthDp));
        adContainer.removeAllViews();
        adContainer.addView(adView);
        adView.loadAd(new AdRequest.Builder().build());
    }

    @Override
    protected void onPause() {
        ekranda = false;
        if (adView != null) adView.pause();
        Bildirim.hatirlatmaKur(this);
        if (konumDinle != null) { konumDurdur(); konumDurakladi = true; }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        ekranda = true;
        Bildirim.hatirlatmaIptal(this);
        if (plus != null) plus.kontrol(false);
        if (adView != null) adView.resume();
        if (konumDurakladi) { konumDurakladi = false; konumBaslat(); }
    }

    @Override
    protected void onDestroy() {
        if (guncelleme != null) guncelleme.unregisterListener(inen);
        if (adView != null) adView.destroy();
        if (plus != null) plus.kapat();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /* ---------------- Geri ---------------- */
    /** Önce sayfadaki açık pencere, araç ya da kart kapanır; kapanacak bir şey yoksa uygulama arka plana geçer (çizim açık kalır). */
    private void geri() {
        if (web == null || !pageReady) { moveTaskToBack(true); return; }
        web.evaluateJavascript("(window.__geri&&window.__geri())?1:0", r -> { if (!"1".equals(r)) moveTaskToBack(true); });
    }

    /** Android 12 ve öncesi; sonrakilerde geri hareketi onCreate'te bağlanan yoldan gelir. */
    @Override
    @SuppressWarnings({"deprecation", "GestureBackNavigation"})
    public void onBackPressed() { geri(); }
}
