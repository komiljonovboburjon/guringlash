#!/bin/sh
# Yangi versiyani serverga (GitHub) chiqarish: APK, OTA sahifa va ota.json
# Foydalanish: ./release.sh "Yangi nima"
set -e
cd "$(dirname "$0")"
R=/home/claude/guringlash/releases
V=$(grep -o 'android:versionCode="[0-9]*"' AndroidManifest.xml | grep -o '[0-9]*')
mkdir -p "$R"
cp guringlash.apk "$R/guringlash.apk"
unzip -p guringlash.apk assets/index.html > "$R/app.html"
python3 -I "$R/../scripts/build-site.py"   # sayt (docs/) ham shu versiyadan
MIN=${MIN_APK:-67}
python3 - "$V" "$MIN" "$1" <<'PY'
import json,sys
v,mn,notes=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3] if len(sys.argv)>3 else ''
json.dump({"web":v,"apk":v,"minApk":mn,"apkUrl":"https://raw.githubusercontent.com/komiljonovboburjon/guringlash/main/releases/guringlash.apk?v=%d"%v,"notes":notes},open('/home/claude/guringlash/releases/ota.json','w'),ensure_ascii=False)
PY
echo "release v$V -> $R"
