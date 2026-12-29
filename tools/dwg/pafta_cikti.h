/* Pafta: LibreDWG'nin DXF yazıcısının çıktısı dosyaya değil, belleğe gider. GNU GPL sürüm 3 veya sonrası. */
#ifndef PAFTA_CIKTI_H
#define PAFTA_CIKTI_H
#include <stdio.h>
#include <stdarg.h>
#include <stdbool.h>
int pf_printf (FILE *f, const char *fmt, ...);
int pf_puts (const char *s, FILE *f);
int pf_putc (int c, FILE *f);
size_t pf_write (const void *p, size_t b, size_t n, FILE *f);
bool pf_sayi (double v, int kod);
bool pf_iste (int kod);
#undef fprintf
#undef fputs
#undef fputc
#undef fwrite
#define fprintf pf_printf
#define fputs pf_puts
#define fputc pf_putc
#define fwrite pf_write
#endif
