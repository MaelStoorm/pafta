/*
 * Pafta — NCZ görüntüleyici
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
 */
package com.egemen.pafta;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * Herkese duyuru: günde iki kez Pafta'nın sitesindeki küçük duyuru dosyası okunur; yeni bir duyuru varsa
 * telefonda bir kez bildirim olarak gösterilir (10:00-20:00 arası).
 * Yalnızca bu sabit adres okunur; telefona ya da kullanıcıya ait hiçbir bilgi gönderilmez.
 * Bildirim izni yoksa ya da kullanıcı Hakkında'dan kapattıysa internete hiç bağlanılmaz.
 */
public class Duyuru extends JobService {
    static final String ADRES = "https://maelstoorm.github.io/pafta-duyuru.json";
    static final String GUNDUZ = "com.egemen.pafta.DUYURU";
    private static final int IS = 2_000_001_905; // reklam kitaplığının kullandığı WorkManager 0'dan başlayarak numara verir; çakışmasın
    private static final int EN_COK_BAYT = 8192;
    private static final long ARA_MS = 12L * 60 * 60 * 1000;

    @Override
    public boolean onStartJob(JobParameters p) {
        new Thread(() -> { bak(getApplicationContext()); jobFinished(p, false); }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) { return false; }

    private static SharedPreferences kayit(Context c) { return c.getSharedPreferences("bildirim", Context.MODE_PRIVATE); }

    static boolean acik(Context c) { return !kayit(c).getBoolean("duyuruKapali", false); }

    static void ayarla(Context c, boolean ac) {
        kayit(c).edit().putBoolean("duyuruKapali", !ac).apply();
        kur(c);
    }

    /** Uygulama açılınca: düzenli denetimi kurar; son denetim eskiyse hemen bakar. */
    static void kur(Context c) {
        final Context u = c.getApplicationContext();
        try {
            JobScheduler js = (JobScheduler) u.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            if (js == null) return;
            if (!acik(u)) { js.cancel(IS); return; }
            if (js.getPendingJob(IS) == null)
                js.schedule(new JobInfo.Builder(IS, new ComponentName(u, Duyuru.class))
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(ARA_MS).setPersisted(true).build());
        } catch (RuntimeException ignored) { }
        if (Math.abs(System.currentTimeMillis() - kayit(u).getLong("duyuruBakildi", 0)) > ARA_MS) new Thread(() -> bak(u)).start();
    }

    /** Dosyayı okur, yeni duyuru varsa gösterir. Arka plan iş parçacığında çalışır; gece ise sabaha bırakır. */
    static synchronized void bak(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (!acik(c) || nm == null || !nm.areNotificationsEnabled()) return;
            String json = indir();
            if (json == null) return;
            SharedPreferences p = kayit(c);
            p.edit().putLong("duyuruBakildi", System.currentTimeMillis()).apply();
            SimpleDateFormat g = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            String kurulum = g.format(new Date(c.getPackageManager().getPackageInfo(c.getPackageName(), 0).firstInstallTime));
            DuyuruMetni d = DuyuruMetni.sec(json, "android", Locale.getDefault().getLanguage(), p.getInt("duyuruNo", 0), g.format(new Date()), kurulum);
            if (d == null) return;
            Calendar t = Calendar.getInstance();
            int saat = t.get(Calendar.HOUR_OF_DAY);
            if (saat >= 10 && saat < 20) {
                p.edit().putInt("duyuruNo", d.no).apply();
                Bildirim.goster(c, 4, d.baslik, d.metin);
                return;
            }
            if (saat >= 20) t.add(Calendar.DAY_OF_MONTH, 1);
            t.set(Calendar.HOUR_OF_DAY, 10); t.set(Calendar.MINUTE, 5);
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.set(AlarmManager.RTC, t.getTimeInMillis(), PendingIntent.getBroadcast(c, 4,
                    new Intent(c, Bildirim.class).setAction(GUNDUZ), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        } catch (Exception ignored) { /* internet yok ya da dosya okunamadı: sonraki denetimde yeniden bakılır */ }
    }

    private static String indir() throws java.io.IOException {
        HttpURLConnection b = (HttpURLConnection) new URL(ADRES).openConnection();
        try {
            b.setConnectTimeout(8000); b.setReadTimeout(8000);
            b.setInstanceFollowRedirects(false);
            b.setRequestProperty("User-Agent", "Pafta"); // telefon modeli gönderilmesin
            if (b.getResponseCode() != 200) return null;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] t = new byte[2048];
            try (InputStream i = b.getInputStream()) {
                for (int n; (n = i.read(t)) > 0; ) { o.write(t, 0, n); if (o.size() > EN_COK_BAYT) return null; }
            }
            return new String(o.toByteArray(), StandardCharsets.UTF_8);
        } finally { b.disconnect(); }
    }
}
