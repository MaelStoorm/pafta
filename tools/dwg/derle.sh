#!/usr/bin/env bash
# DWG okuyucusunu (app/src/main/assets/dwg/pafta-dwg.js ve .wasm) kaynaktan derler.
# Gerekenler: git, cmake, emscripten 3.1.6 veya sonrası (Ubuntu: apt install emscripten). Yaklaşık 2 dakika sürer.
# LibreDWG: https://github.com/LibreDWG/libredwg — GNU GPL sürüm 3 veya sonrası.
set -euo pipefail
BURASI=$(cd "$(dirname "$0")" && pwd); IS=${1:-$(mktemp -d)}; cd "$IS"
[ -d libredwg ] || git clone -q https://github.com/LibreDWG/libredwg.git
git -C libredwg checkout -q -f 19a639134bc7cacfcf490bdba9b15ce079b96d68
patch -s -d libredwg -p1 < "$BURASI/libredwg.patch"                              # çizim için gerekmeyen bölümler yazılmaz, sayılar metne çevrilmez
sed -i 's/^#define DWG_LOGLEVEL loglevel/#define DWG_LOGLEVEL 0/' libredwg/src/*.c # günlük kaydı kapalı
mkdir -p ayar && (cd ayar && emcmake cmake ../libredwg -DCMAKE_BUILD_TYPE=None -DENABLE_LTO=OFF -DBUILD_SHARED_LIBS=OFF -DLIBREDWG_LIBONLY=ON -DDISABLE_WERROR=ON -DLIBREDWG_DISABLE_JSON=ON > cmake.log)
mkdir -p o; S=libredwg/src
F="-w -DHAVE_CONFIG_H -DIS_RELEASE -DUSE_PLUGINS -DPIC -std=gnu99 -Iayar -Iayar/src -Ilibredwg/include -I$S"
for f in bits common hash reedsolomon decode decode2 decode_r2007 dwg objects; do emcc -O2 $F -c $S/$f.c -o o/$f.o; done
for f in acds acis classes codepages decode_r11 downconvert dwg_api dxfclasses dynapi free geom logging mman; do emcc -Oz $F -c $S/$f.c -o o/$f.o; done
emcc -Oz $F -c ayar/src/version.c -o o/version.o
emcc -Oz $F -UUSE_PLUGINS -c $S/plugin.c -o o/plugin.o
emcc -O2 $F -include "$BURASI/pafta_cikti.h" -c $S/out_dxf.c -o o/out_dxf.o
emcc -O3 $F -c "$BURASI/pafta.c" -o o/pafta.o
emcc -O2 -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=worker -s ALLOW_MEMORY_GROWTH=1 -s MAXIMUM_MEMORY=4GB -s INITIAL_MEMORY=33554432 \
  -s FILESYSTEM=0 -s TOTAL_STACK=5242880 -s MALLOC=dlmalloc -s SUPPORT_LONGJMP=0 -s DYNAMIC_EXECUTION=0 o/*.o -o pafta-dwg.js
cp pafta-dwg.js pafta-dwg.wasm "$BURASI/../../app/src/main/assets/dwg/"
ls -l pafta-dwg.js pafta-dwg.wasm
