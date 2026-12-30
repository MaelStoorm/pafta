package com.egemen.pafta;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.file.Files;
import java.nio.file.Paths;

/** Duyuru kurallarını tests/duyuru/vakalar.json ile dener (bash tests/duyuru/dene.sh). */
public class DuyuruDene {
    public static void main(String[] a) throws Exception {
        JSONArray v = new JSONArray(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8"));
        int kaldi = 0;
        for (int i = 0; i < v.length(); i++) {
            JSONObject o = v.getJSONObject(i);
            DuyuruMetni d = DuyuruMetni.sec(o.getString("json"), o.getString("telefon"), o.getString("dil"), o.getInt("son"), o.getString("bugun"), o.getString("kurulum"));
            String cikan = d == null ? "yok" : d.baslik + "|" + d.metin;
            String beklenen = o.isNull("beklenen") ? "yok" : o.getJSONArray("beklenen").getString(0) + "|" + o.getJSONArray("beklenen").getString(1);
            boolean ok = cikan.equals(beklenen);
            if (!ok) kaldi++;
            System.out.println((ok ? "  ✓ " : "  ✗ ") + o.getString("ad") + (ok ? "" : ": " + cikan + " (beklenen " + beklenen + ")"));
        }
        String uzun = "x".repeat(500);
        DuyuruMetni d = DuyuruMetni.sec("{\"no\":1,\"tarih\":\"2027-01-05\",\"bitis\":\"2027-01-20\",\"tr\":{\"baslik\":\"" + uzun + "\",\"metin\":\"" + uzun + "\"}}", "android", "tr", 0, "2027-01-06", "2026-01-01");
        if (d == null || d.baslik.length() != 80 || d.metin.length() != 300) { kaldi++; System.out.println("  ✗ uzun metin kısaltılmadı"); }
        System.out.println("Android duyuru: " + v.length() + " vaka, " + kaldi + " kaldı");
        System.exit(kaldi == 0 ? 0 : 1);
    }
}
