#!/bin/sh
adb shell settings put global hide_error_dialogs 1
adb install app.apk
adb emu geo fix 121.0437 14.6760
for h in photon.komoot.io nominatim.openstreetmap.org cdn.jsdelivr.net; do echo "NET $h"; adb shell ping -c 1 -W 4 $h 2>&1 | head -2 | sed 's/^/NET /'; adb shell ping6 -c 1 -W 4 $h 2>&1 | head -2 | sed 's/^/NET6 /'; done
getent ahosts photon.komoot.io | head -4 | sed 's/^/NET host /'
maestro test eval/map.yaml && echo 'PHONE passed' || echo 'PHONE failed'
adb exec-out screencap -p > zz-last.png
adb shell uiautomator dump /sdcard/s.xml >/dev/null; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | uniq | head -60
adb logcat -d -v time ReactNativeJS:V Mbgl:E AndroidRuntime:E '*:S' | tail -n 25 | cut -c1-400
python3 eval/shots.py 2>&1
