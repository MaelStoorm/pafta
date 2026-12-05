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
import android.os.Build;

import java.util.Calendar;

/**
 * Telefonun içinden kurulan bildirimler (sunucu yok):
 *  - Hatırlatma: uygulama 24 saat açılmazsa bir kez (gece rahatsız etmez, 10:00-20:00 arası).
 *  - Yenilik duyurusu: uygulama güncellenince bir kez ("Yeni: PDF çıktısı").
 */
public class Bildirim extends BroadcastReceiver {

    static final String KANAL = "pafta";
    static final String HATIRLAT = "com.egemen.pafta.HATIRLAT";
    static final long BEKLE_MS = 24L * 60 * 60 * 1000;
    /** Duyurusu yapılacak sürüm. Yeni özellikte bunu ve metni değiştir. */
    static final String DUYURU_SURUM = "1.3.0";

    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (HATIRLAT.equals(a)) {
            goster(c, 1, "Sahada çizime bakman gerekirse Pafta burada 📐",
                    "NCZ çizimini aç, koordinat oku, ölç, PDF olarak kaydet.");
        } else if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            SharedPreferences p = c.getSharedPreferences("bildirim", Context.MODE_PRIVATE);
            if (!DUYURU_SURUM.equals(p.getString("duyuru", ""))) {
                p.edit().putString("duyuru", DUYURU_SURUM).apply();
                goster(c, 2, "Yeni: Çizimini PDF olarak kaydet!",
                        "Dışa aktar > PDF: A4 ya da A3, sayfaya sığdır ya da 1/500-1/5000 ölçek.");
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

    static void goster(Context c, int id, String baslik, String metin) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 24 && !nm.areNotificationsEnabled()) return;
        kanal(c);
        Intent ac = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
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
