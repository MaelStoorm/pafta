#!/bin/bash
# Android duyuru kurallarını bilgisayarda dener (org.json Maven'den iner).
set -euo pipefail
cd "$(dirname "$0")/../.."
C=$(mktemp -d)
curl -fsSL -o "$C/json.jar" https://repo1.maven.org/maven2/org/json/json/20240303/json-20240303.jar
javac -encoding UTF-8 -d "$C" -cp "$C/json.jar" app/src/main/java/com/egemen/pafta/DuyuruMetni.java tests/duyuru/java/com/egemen/pafta/DuyuruDene.java
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$C:$C/json.jar" com.egemen.pafta.DuyuruDene tests/duyuru/vakalar.json
