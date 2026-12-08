#!/usr/bin/env bash
# Сборка Kalligraf.apk на Linux без Gradle (то же, что build.ps1). Запуск: bash android/build.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
sdk="${ANDROID_HOME:-$HOME/Android/Sdk}"
bt="$(ls -d "$sdk"/build-tools/* | sort -V | tail -1)"
jar="$(ls -d "$sdk"/platforms/android-* | sort -V | tail -1)/android.jar"
echo "SDK: $bt, $jar"

(cd "$here/.." && npm run build:mobile)

w="$(mktemp -d)"; trap 'rm -rf "$w"' EXIT
mkdir -p "$w/assets/www" "$w/classes" "$w/gen" "$w/dex"
cp -r "$here/../dist-mobile/." "$w/assets/www/"

"$bt/aapt2" compile --dir "$here/res" -o "$w/res.zip"
"$bt/aapt2" link -I "$jar" --manifest "$here/AndroidManifest.xml" -R "$w/res.zip" \
  --java "$w/gen" --min-sdk-version 24 --target-sdk-version 34 --version-code 8 --version-name 0.2.1 -o "$w/app.unsigned.apk"

javac -encoding UTF-8 --release 11 -classpath "$jar" -d "$w/classes" $(find "$here/src" "$w/gen" -name '*.java')
"$bt/d8" --min-api 24 --lib "$jar" --output "$w/dex" $(find "$w/classes" -name '*.class')

(cd "$w/dex" && zip -q "$w/app.unsigned.apk" classes.dex)
(cd "$w" && zip -qr app.unsigned.apk assets)
unzip -l "$w/app.unsigned.apk" | grep -q ' assets/www/index.html$' || { echo 'нет assets/www/index.html в APK' >&2; exit 1; }

"$bt/zipalign" -f -p 4 "$w/app.unsigned.apk" "$w/app.aligned.apk"
ks="$here/kalligraf.keystore"  # постоянный ключ: с другим ключом телефон не даст обновить приложение
# в CI новый ключ не создаём: релиз с чужим ключом не встанет поверх установленного
[ -f "$ks" ] || [ -z "${CI:-}" ] || { echo 'нет android/kalligraf.keystore (секрет KEYSTORE_BASE64)' >&2; exit 1; }
[ -f "$ks" ] || keytool -genkeypair -keystore "$ks" -storepass kalligraf -keypass kalligraf -alias kalligraf \
  -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Kalligraf, O=Kalligraf, C=KG'
"$bt/apksigner" sign --ks "$ks" --ks-pass pass:kalligraf --key-pass pass:kalligraf \
  --v1-signing-enabled true --out "$here/Kalligraf.apk" "$w/app.aligned.apk"
"$bt/apksigner" verify "$here/Kalligraf.apk"
echo "Готово: $here/Kalligraf.apk ($(du -h "$here/Kalligraf.apk" | cut -f1))"
