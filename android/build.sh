#!/bin/sh
set -e
cd "$(dirname "$0")"
J=$(find /usr/lib/android-sdk -name android.jar | head -1)
rm -rf build; mkdir -p build/classes
python3 build.py
javac -nowarn --release 8 -classpath "$J" -d build/classes src/uz/coderzed/ustoz/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
rm -rf assets/avatars
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$J" -F build/u.apk
(cd build && aapt add u.apk classes.dex >/dev/null)
zipalign -f 4 build/u.apk build/a.apk
[ -f release.keystore ] || keytool -genkeypair -keystore release.keystore -storepass ustoz123 -keypass ustoz123 -alias u -keyalg RSA -keysize 2048 -validity 10000 -dname CN=coderzed
apksigner sign --ks release.keystore --ks-pass pass:ustoz123 --out guringlash.apk build/a.apk
apksigner verify --verbose guringlash.apk | head -5
aapt dump badging guringlash.apk | head -8
