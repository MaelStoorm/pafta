/*
 * Pafta — NCZ görüntüleyici
 * Telif Hakkı (c) 2026 Egemen Çalıkoğlu. GPL-2.0-or-later.
 */
package com.egemen.pafta;

import org.json.JSONObject;

/**
 * Sitedeki duyuru dosyasını okur ve bu telefonda gösterilecek bir duyuru olup olmadığına karar verir.
 * Dosya biçimi: docs/duyuru.md. iPhone'daki karşılığı: ios/Shell/DuyuruMetni.swift (aynı vakalarla denenir).
 */
final class DuyuruMetni {
    static final int EN_COK_BASLIK = 80, EN_COK_METIN = 300;
    final int no;
    final String baslik, metin;

    private DuyuruMetni(int no, String baslik, String metin) { this.no = no; this.baslik = baslik; this.metin = metin; }

    /**
     * @param son     bu telefonda gösterilen son duyurunun numarası
     * @param bugun   yyyy-AA-gg
     * @param kurulum uygulamanın ilk kurulduğu gün (yyyy-AA-gg); kurulumdan önceki duyurular gösterilmez
     * @return gösterilecek duyuru; yoksa ya da dosya bozuksa null
     */
    static DuyuruMetni sec(String json, String telefon, String dil, int son, String bugun, String kurulum) {
        try {
            JSONObject o = new JSONObject(json);
            int no = o.getInt("no");
            String tarih = gun(o, "tarih"), bitis = gun(o, "bitis"), nerede = o.optString("nerede", "hepsi");
            if (no <= son || tarih == null || bitis == null) return null;
            if (bugun.compareTo(tarih) < 0 || bugun.compareTo(bitis) > 0 || kurulum.compareTo(tarih) > 0) return null;
            if (!nerede.equals("hepsi") && !nerede.equals(telefon)) return null;
            DuyuruMetni d = "tr".equals(dil) ? null : metni(o.optJSONObject("en"), no);
            return d != null ? d : metni(o.optJSONObject("tr"), no);
        } catch (Exception e) { return null; }
    }

    private static DuyuruMetni metni(JSONObject o, int no) {
        if (o == null) return null;
        String b = temiz(o.optString("baslik", ""), EN_COK_BASLIK), m = temiz(o.optString("metin", ""), EN_COK_METIN);
        return b.isEmpty() || m.isEmpty() ? null : new DuyuruMetni(no, b, m);
    }

    private static String gun(JSONObject o, String ad) {
        String s = o.optString(ad, "");
        return s.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}") ? s : null;
    }

    private static String temiz(String s, int enCok) {
        s = s.replaceAll("\\s+", " ").trim();
        return s.codePointCount(0, s.length()) <= enCok ? s : s.substring(0, s.offsetByCodePoints(0, enCok)).trim();
    }
}
