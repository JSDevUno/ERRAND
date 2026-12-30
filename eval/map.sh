#!/bin/sh
adb shell settings put global hide_error_dialogs 1
adb install app.apk
adb emu geo fix 121.0437 14.6760
for h in photon.komoot.io nominatim.openstreetmap.org cdn.jsdelivr.net; do echo "NET $h"; adb shell ping -c 1 -W 4 $h 2>&1 | head -2 | sed 's/^/NET /'; adb shell ping6 -c 1 -W 4 $h 2>&1 | head -2 | sed 's/^/NET6 /'; done
curl -s -o /dev/null -w 'NET host curl %{http_code} v%{http_version} %{time_total} tls %{ssl_verify_result}\n' 'https://photon.komoot.io/reverse?lat=14.62&lon=121.05&radius=10&limit=50&osm_tag=amenity:cafe'
curl -s --tlsv1.3 --http2 -o /dev/null -w 'NET host curl h2 %{http_code} v%{http_version} %{time_total}\n' 'https://photon.komoot.io/reverse?lat=14.62&lon=121.05&limit=5'
curl -sv 'https://photon.komoot.io/reverse?lat=14.62&lon=121.05&limit=1' 2>&1 | grep -i 'ssl conn\|alpn\|expire\|issuer' | sed 's/^/NET /'
adb shell "echo | nc -w 5 116.202.51.114 443; echo NET tcp 443 exit \$?"
adb shell "echo | nc -w 5 116.202.51.114 80; echo NET tcp 80 exit \$?"
adb shell "printf 'GET /reverse?lat=14.62\&lon=121.05 HTTP/1.0\r\nHost: photon.komoot.io\r\n\r\n' | nc -w 5 116.202.51.114 80 | head -3 | sed 's/^/NET http /'"
getent ahosts photon.komoot.io | head -4 | sed 's/^/NET host /'
maestro test eval/map.yaml && echo 'PHONE passed' || echo 'PHONE failed'
adb exec-out screencap -p > zz-last.png
adb shell uiautomator dump /sdcard/s.xml >/dev/null; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | uniq | head -60
adb logcat -d -v time ReactNativeJS:V Mbgl:E AndroidRuntime:E '*:S' | tail -n 25 | cut -c1-400
python3 eval/shots.py 2>&1
