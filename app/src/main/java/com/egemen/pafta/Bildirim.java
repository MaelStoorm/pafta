/*
 * Pafta — NCZ görüntüleyici
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
 */
package com.egemen.pafta;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.model.UpdateAvailability;

import java.util.Calendar;

/**
 * Telefonun içinden kurulan bildirimler (push yok):
 *  - Hatırlatma: uygulama 24 saat açılmazsa bir kez (gece rahatsız etmez, 10:00-20:00 arası).
 *  - Yenilik duyurusu: uygulama güncellenince bir kez ("DWG artık açılıyor").
 *  - Yeni sürüm: Play'de güncelleme varsa her sürüm için bir kez ("Pafta'nın yeni sürümü hazır").
 *  - Herkese duyuru: sitedeki duyuru dosyasından (Duyuru.java).
 */
public class Bildirim extends BroadcastReceiver {

    static final String KANAL = "pafta";
    static final String HATIRLAT = "com.egemen.pafta.HATIRLAT";
    static final long BEKLE_MS = 24L * 60 * 60 * 1000;
    /** Duyurusu yapılacak sürüm. Yeni özellikte bunu ve metni değiştir. */
    static final String DUYURU_SURUM = "1.9.0";
    static final String KONTROL = "com.egemen.pafta.KONTROL";
    static final long KONTROL_MS = 2L * 24 * 60 * 60 * 1000;

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (HATIRLAT.equals(a)) {
            goster(c, 1, "Sahada çizime bakman gerekirse Pafta burada 📐",
                    "NCZ ya da DWG çizimini aç, koordinat oku, ölç, PDF olarak kaydet.");
        } else if (KONTROL.equals(a)) {
            yeniSurumVarMi(c);
        } else if (Duyuru.GUNDUZ.equals(a)) {
            final PendingResult bitir = goAsync();
            new Thread(() -> { try { Duyuru.bak(c.getApplicationContext()); } finally { bitir.finish(); } }).start();
        } else if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            Duyuru.kur(c); // güncelleyip uygulamayı açmayana da duyuru ulaşsın
            SharedPreferences p = c.getSharedPreferences("bildirim", Context.MODE_PRIVATE);
            if (!DUYURU_SURUM.equals(p.getString("duyuru", ""))) {
                p.edit().putString("duyuru", DUYURU_SURUM).apply();
                goster(c, 2, "Pafta güncellendi: DWG artık açılıyor!",
                        "DWG çizimlerini telefonunda aç. Büyük dosyalar da çok daha hızlı açılıyor.");
            }
        }
    }

    static void kanal(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(KANAL) == null) {
                NotificationChannel ch = new NotificationChannel(KANAL, "Hatırlatmalar ve yenilikler",
                        NotificationManager.IMPORTANCE_DEFAULT);
                nm.createNotificationChannel(ch);
            }
        }
    }

    /** Play'de yeni sürüm varsa, o sürüm için bir kez bildirir; dokununca Play'deki sayfa açılır. */
    private void yeniSurumVarMi(Context c) {
        final PendingResult bitir = goAsync();
        try {
            AppUpdateManagerFactory.create(c.getApplicationContext()).getAppUpdateInfo().addOnCompleteListener(t -> {
                try {
                    if (t.isSuccessful() && t.getResult().updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE) {
                        int kod = t.getResult().availableVersionCode();
                        SharedPreferences p = c.getSharedPreferences("bildirim", Context.MODE_PRIVATE);
                        if (p.getInt("yeniSurum", 0) < kod) {
                            p.edit().putInt("yeniSurum", kod).apply();
                            Intent play = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + c.getPackageName()))
                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            goster(c, 3, "Pafta'nın yeni sürümü hazır", "Yeni özellikler için dokun, güncelle.", play);
                        }
                    }
                } finally { bitir.finish(); }
            });
        } catch (RuntimeException e) { bitir.finish(); }
    }

    /** İki günde bir yeni sürüm denetimi (uygulama açıldıkça yeniden kurulur). */
    static void kontrolKur(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar t = Calendar.getInstance();
        t.add(Calendar.DAY_OF_MONTH, 2);
        t.set(Calendar.HOUR_OF_DAY, 11);
        PendingIntent pi = PendingIntent.getBroadcast(c, 3, new Intent(c, Bildirim.class).setAction(KONTROL),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.setInexactRepeating(AlarmManager.RTC, t.getTimeInMillis(), KONTROL_MS, pi);
    }

    static void goster(Context c, int id, String baslik, String metin) {
        goster(c, id, baslik, metin, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    static void goster(Context c, int id, String baslik, String metin, Intent ac) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 24 && !nm.areNotificationsEnabled()) return;
        kanal(c);
        PendingIntent pi = PendingIntent.getActivity(c, id, ac, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, KANAL) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_bildirim).setContentTitle(baslik).setContentText(metin)
                .setStyle(new Notification.BigTextStyle().bigText(metin))
                .setContentIntent(pi).setAutoCancel(true);
        try { nm.notify(id, b.build()); } catch (SecurityException ignored) { }
    }

    private static PendingIntent hatirlatmaIntent(Context c) {
        Intent i = new Intent(c, Bildirim.class).setAction(HATIRLAT);
        return PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Uygulama arka plana geçince: 24 saat sonra (gündüz saatine kaydırılarak) bir hatırlatma kur. */
    static void hatirlatmaKur(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar t = Calendar.getInstance();
        t.setTimeInMillis(System.currentTimeMillis() + BEKLE_MS);
        int h = t.get(Calendar.HOUR_OF_DAY);
        if (h < 10) { t.set(Calendar.HOUR_OF_DAY, 10); t.set(Calendar.MINUTE, 0); }
        else if (h >= 20) { t.add(Calendar.DAY_OF_MONTH, 1); t.set(Calendar.HOUR_OF_DAY, 10); t.set(Calendar.MINUTE, 0); }
        am.set(AlarmManager.RTC, t.getTimeInMillis(), hatirlatmaIntent(c));
    }

    /** Uygulama açılınca bekleyen hatırlatmayı kaldır. */
    static void hatirlatmaIptal(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(hatirlatmaIntent(c));
    }
}
