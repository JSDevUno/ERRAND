#!/bin/sh
adb shell settings put global hide_error_dialogs 1
adb install app.apk; adb shell settings put secure location_mode 3; adb shell cmd location set-location-enabled true
(while true; do adb emu geo fix 121.0437 14.6760 >/dev/null; sleep 2; done) &
G=$!
maestro test eval/tour.yaml && echo 'PHONE passed' || echo 'PHONE failed'
kill $G
adb exec-out screencap -p > zz-last.png
adb shell uiautomator dump /sdcard/s.xml >/dev/null; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | uniq | head -60
adb logcat -d -v time ReactNativeJS:V Mbgl:E AndroidRuntime:E '*:S' | tail -n 25 | cut -c1-400
python3 eval/shots.py 2>&1
