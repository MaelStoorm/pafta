/* Pafta — DWG okuyucu: LibreDWG ile çözülen çizimi DXF sırasıyla, sıkışık biçimde verir.
   GNU GPL sürüm 3 veya sonrası.
   Çıktı: kod/değer satırları DXF'teki gibi metindir; ondalık sayılar ise metne çevrilmeden
   0x01, kod (2 bayt), değer (8 bayt, IEEE 754) olarak yazılır. Çizim için gerekmeyen satırlar hiç yazılmaz. */
#include <stdio.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <emscripten.h>
#include "dwg.h"
#include "common.h"
#include "bits.h"
#include "decode.h"

int dwg_write_dxf (Bit_Chain *restrict dat, Dwg_Data *restrict dwg);
EM_JS (void, pf_ver, (const uint8_t *p, int n), { Module.parca (HEAPU8.slice (p, p + n)); });

#define PARCA (1 << 20)
static uint8_t *c; static size_t boy, p, bas; static long deger; /* deger < 0: kod satırı yazılıyor */
static int kod; static bool eksi, bekle, tam, birim; static int bolum; /* 0 yok, 1 HEADER, 2 okunan, 3 atlanan */
static uint8_t KOD[7][1072], *izin = KOD[0]; /* izin: okunan nesne türünde yazılacak kodlar */

static const char *TUR[] = { "LAYER", "BLOCK", "LINE", "POINT", "LWPOLYLINE", "POLYLINE", "VERTEX", "CIRCLE", "ARC", "ELLIPSE", "SPLINE", "SOLID", "TRACE", "3DFACE", "TEXT", "ATTRIB", "MTEXT", "LEADER", "INSERT", "DIMENSION", NULL };
static const short KODLAR[] = { 1, 2, 3, 6, 8, 10, 11, 12, 13, 20, 21, 22, 23, 30, 31, 32, 33, 38, 40, 41, 42, 43, 44, 45, 48, 50, 51, 60, 62, 66, 67, 70, 71, 72, 73, 74, 230, 420, -1 };

/* Kendine özgü kodları olan nesneler: tarama, oklu not, eklenti (Civil 3D vb.) nesnesinin saklı resmi, çoklu çizgi, tablo */
static const char *EKTUR[] = { "HATCH", "MULTILEADER", "ACAD_PROXY_ENTITY", "MLINE", "ACAD_TABLE", "LTYPE", NULL };
static const short EKKOD[][48] = {
  { 2, 8, 10, 11, 20, 21, 30, 40, 42, 43, 44, 45, 46, 49, 50, 51, 53, 60, 62, 67, 70, 72, 73, 74, 75, 78, 79, 91, 92, 93, 94, 95, 96, 97, 98, 230, 420, -1 },
  { 8, 10, 11, 12, 13, 20, 21, 22, 23, 30, 32, 40, 41, 60, 62, 67, 90, 91, 140, 171, 300, 301, 302, 303, 304, 305, 420, -1 },
  { 8, 60, 62, 67, 92, 93, 160, 161, 310, 420, -1 },
  { 8, 11, 13, 21, 23, 31, 33, 41, 60, 62, 67, 71, 74, 420, -1 },
  { 2, 8, 10, 11, 20, 21, 30, 60, 62, 67, 420, -1 },
  { 2, 49, -1 } };

static bool es (const char *s) { size_t a = deger, b = p - 1, n = strlen (s); while (a < b && c[a] <= 32) a++; while (b > a && c[b - 1] <= 32) b--; return b - a == n && !memcmp (c + a, s, n); }
static bool kalsin (void)
{
  if (kod == 0)
    {
      if (es ("SECTION")) { bekle = true; return true; }
      if (es ("ENDSEC") || es ("EOF")) { bolum = 0; return true; }
      tam = false; izin = KOD[0]; for (int i = 0; TUR[i]; i++) if (es (TUR[i])) { tam = true; break; }
      for (int i = 0; !tam && EKTUR[i]; i++) if (es (EKTUR[i])) { tam = true; izin = KOD[i + 1]; }
      return bolum == 2;
    }
  if (bekle) { bekle = false; if (kod == 2) bolum = es ("HEADER") ? 1 : es ("TABLES") || es ("BLOCKS") || es ("ENTITIES") ? 2 : 3; return true; }
  if (bolum == 1) { if (kod == 9) birim = es ("$INSUNITS") || es ("$LTSCALE"); return birim; }
  if (bolum != 2) return false;
  return tam ? kod > 0 && kod < 1072 && izin[kod] : kod == 8 || kod == 60 || kod == 67;
}
static void yer (size_t n)
{
  if (p + n <= boy) return;
  if (bas) { pf_ver (c, bas); memmove (c, c + bas, p - bas); p -= bas; if (deger >= 0) deger -= bas; bas = 0; }
  if (p + n > boy) { boy = (p + n) * 2; c = realloc (c, boy); if (!c) abort (); }
}
static bool veri; /* eklenti nesnesinin kendi verisi başladı (93 / 161): çizim için gerekmez, büyük yüzeylerde megabaytlarca sürer */
static bool yut; /* istenmeyen kodun değer satırı atlanıyor */
static bool iste (int k) { if (k <= 0) veri = false; else if (k == 93 || k == 161) veri = true; else if (k == 310 && veri) return false; if (k <= 0 || bekle || bolum == 1 || bolum == 0) return true; if (bolum == 3) return false; return tam ? k < 1072 && izin[k] : k == 8 || k == 60 || k == 67; }
static void yaz (const char *s, size_t n)
{
  yer (n);
  for (size_t i = 0; i < n; i++)
    {
      uint8_t x = s[i]; if (yut) { if (x == 10) yut = false; continue; } c[p++] = x;
      if (deger < 0) { if (x == 10) { if (eksi) kod = -kod; deger = p; } else if (x >= 48 && x <= 57) kod = kod * 10 + x - 48; else if (x == 45) eksi = true; }
      else if (x == 10) { if (kalsin ()) bas = p; else p = bas; kod = 0; eksi = false; deger = -1; }
    }
}
bool pf_iste (int k) { return deger >= 0 || p != bas || iste (k); }
bool pf_sayi (double v, int k)
{
  if (deger >= 0 || p != bas) return false; /* satır ortası: metin olarak yazılsın */
  if (bolum == 1 && birim) return false; /* $LTSCALE: metin olarak yazılsın */
  if (bolum != 2 || bekle || !tam || k <= 0 || k >= 1072 || !izin[k]) return true;
  yer (11); if (isnan (v)) v = 0; c[p] = 1; c[p + 1] = k & 255; c[p + 2] = k >> 8; memcpy (c + p + 3, &v, 8); p += 11; bas = p; return true;
}
int pf_printf (FILE *f, const char *fmt, ...)
{
  if (f == stderr) return 0;
  if (deger < 0 && p == bas && !yut && !memcmp (fmt, "%3i\r\n", 5)) { va_list h; va_start (h, fmt); int k = va_arg (h, int); va_end (h); if (!iste (k)) { if (!fmt[5]) yut = true; return 0; } }
  { /* sık kullanılan biçimler (%s, %3i, %6i...) doğrudan yazılır */
    bool kolay = true; for (const char *q = fmt; *q && kolay; q++) if (*q == '%') { q++; while (*q >= '1' && *q <= '9') q++; kolay = *q == 's' || *q == 'i' || *q == 'd'; if (!*q) break; if (*q == 's' && q[-1] != '%') kolay = false; }
    if (kolay)
      {
        va_list a; va_start (a, fmt); const char *q = fmt;
        while (*q)
          {
            const char *r = q; while (*q && *q != '%') q++; if (q > r) yaz (r, q - r); if (!*q) break;
            q++; int en = 0; while (*q >= '0' && *q <= '9') en = en * 10 + *q++ - '0';
            if (*q == 's') { const char *t = va_arg (a, const char *); if (t) yaz (t, strlen (t)); }
            else { int v = va_arg (a, int); char h[24]; int k = sizeof h; unsigned u = v < 0 ? 0u - (unsigned)v : (unsigned)v; do h[--k] = '0' + u % 10; while (u /= 10); if (v < 0) h[--k] = '-'; while ((int)sizeof h - k < en) h[--k] = ' '; yaz (h + k, sizeof h - k); }
            q++;
          }
        va_end (a); return 1;
      }
  }
  char kisa[1024]; va_list a; va_start (a, fmt); int n = vsnprintf (kisa, sizeof kisa, fmt, a); va_end (a);
  if (n < (int)sizeof kisa) { if (n > 0) yaz (kisa, n); return n; }
  char *u = malloc (n + 1); if (!u) abort (); va_start (a, fmt); vsnprintf (u, n + 1, fmt, a); va_end (a); yaz (u, n); free (u); return n;
}
int pf_puts (const char *s, FILE *f) { if (f != stderr) yaz (s, strlen (s)); return 0; }
int pf_putc (int x, FILE *f) { char h = x; if (f != stderr) yaz (&h, 1); return x; }
size_t pf_write (const void *q, size_t b, size_t n, FILE *f) { if (f != stderr) yaz (q, b * n); return n; }

EMSCRIPTEN_KEEPALIVE uint8_t *pafta_yer (size_t n) { return calloc (1, n + 1); }
EMSCRIPTEN_KEEPALIVE int pafta_cevir (uint8_t *g, size_t n)
{
  Bit_Chain oku = { 0 }, cik = { 0 }; Dwg_Data *d = calloc (1, sizeof (Dwg_Data)); if (!d) return -1;
  for (int i = 0; KODLAR[i] >= 0; i++) KOD[0][KODLAR[i]] = 1;
  for (int t = 0; EKTUR[t]; t++) for (int i = 0; EKKOD[t][i] >= 0; i++) KOD[t + 1][EKKOD[t][i]] = 1;
  oku.chain = g; oku.size = n; int e = dwg_decode (&oku, d); free (g); if (e >= DWG_ERR_CRITICAL) return e;
  boy = PARCA; c = malloc (boy); if (!c) return -1; deger = -1;
  memset (c, 0, 11); c[0] = 1; c[1] = 999 & 255; c[2] = 999 >> 8; p = bas = 11; /* ilk kayıt: çıktının ikili olduğunu bildirir */
  cik.version = d->header.version; cik.from_version = d->header.from_version; cik.fh = stdout;
  e = dwg_write_dxf (&cik, d); if (bas) pf_ver (c, bas); return e;
}
/* yığın taşması denetimi (bozuk dosyalara karşı) */
uintptr_t __stack_chk_guard = 0x5a17c3e9;
void __stack_chk_fail (void) { abort (); }
