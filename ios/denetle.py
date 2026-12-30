"""iOS derlemesine giren dosyaları denetler: iPhone'da kapalı/gizli tutulan hiçbir özellik uygulamaya girmemeli.

  python3 ios/denetle.py ios/gen/Pafta/site ios/Shell ios/project.yml
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

# 1.6.0'dan beri iPhone'da da alt banner reklam (Reklam.swift) ve Konumum (Konum.swift) var; bunlar açıkça
# görünen özellikler olduğu için serbest. Android'e özgü ödüllü reklam, Google Play ödemesi ve gizli kod yasak.
YASAK = [
    r"AndroidBridge", r"android:start", r"android:end", r"rewarded", r"[Rr]ewardedAd", r"[Ii]nterstitial",
    r"purchase", r"[Bb]illing", r"workers\.dev", r"__vekil__", r"[Pp]roxy", r"ExtraCSS",
    r"[Ll]ibre[Dd][Ww][Gg]", r"dwg/", r"okuyucu\.js",
    r"URLSession", r"registerForRemoteNotifications", r"aps-environment", r"Reminders",
]
hatalar = []
for kok in sys.argv[1:]:
    yol = Path(kok)
    dosyalar = [yol] if yol.is_file() else [p for p in yol.rglob("*") if p.suffix in (".html", ".js", ".swift", ".yml", ".plist")]
    for f in dosyalar:
        metin = f.read_text(encoding="utf-8", errors="ignore")
        # DWG okuyucu dışarıdan alınan MIT lisanslı bir kitaplıktır: yalnızca GPL'li okuyucunun karışmadığına bakılır
        for y in (YASAK if f.name != "cizim-okur.js" else [r"[Ll]ibre[Dd][Ww][Gg]", r"dwg/okuyucu", r"https?://(?!www\.w3\.org)", r"XMLHttpRequest", r"WebSocket", r"\bfetch\("]):
            # Uygulama içi abonelik (Pafta Plus) yalnızca Plus.swift içinde, StoreKit ile yapılır
            if f.name == "Plus.swift" and y == r"purchase":
                continue
            # Tek ağ isteği: sitedeki duyuru dosyası (Duyuru.swift, sabit adres)
            if f.name == "Duyuru.swift" and y == r"URLSession":
                adresler = re.findall(r"https?://[^\s\"]+", metin)
                if adresler != ["https://maelstoorm.github.io/pafta-duyuru.json"]:
                    hatalar.append(f"{f}: yalnızca duyuru dosyasının adresi olabilir: {adresler}")
                continue
            for m in re.finditer(y, metin):
                satir = metin.count("\n", 0, m.start()) + 1
                hatalar.append(f"{f}:{satir}: yasak ifade: {m.group(0)}")
        # Yerel bildirimler yalnızca Bildirim.swift içinde kurulur (push yok)
        if f.name != "Bildirim.swift":
            for m in re.finditer(r"UNUserNotificationCenter|UserNotifications", metin):
                hatalar.append(f"{f}:{metin.count(chr(10), 0, m.start()) + 1}: bildirim kodu yalnızca Bildirim.swift içinde olabilir")
        if f.suffix == ".html":
            for i, kod in enumerate(re.findall(r"<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>", metin)):
                with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as t:
                    t.write(kod)
                r = subprocess.run(["node", "--check", t.name], capture_output=True, text=True)
                if r.returncode:
                    hatalar.append(f"{f}: betik {i + 1} sözdizimi hatası: {r.stderr.strip()[:300]}")
if hatalar:
    print("\n".join(hatalar))
    sys.exit(1)
print("iOS denetimi: temiz")
