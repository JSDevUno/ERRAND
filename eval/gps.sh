#!/bin/sh
adb root; sleep 3; adb wait-for-device
adb shell settings put global hide_error_dialogs 1
adb install app.apk
adb emu geo fix 121.0437 14.6760
adb shell settings put secure location_mode 3
sleep 30
( for i in $(seq 90); do adb emu geo fix 121.0437 14.6760 >/dev/null; sleep 1; done ) &
maestro test eval/gps.yaml && echo 'PHONE gps passed' || echo 'PHONE gps failed'
adb shell dumpsys location | grep -E 'last location|enabled|gps provider' | head -12 | sed 's/^/PHONE /'
adb shell dumpsys package io.github.jsdevuno.lakad | grep -i 'LOCATION' | sed 's/^/PHONE /'
adb logcat -d | grep -i 'ReactNativeJS\|ExpoLocation\|FusedLocation' | tail -15 | sed 's/^/PHONE /'
adb exec-out screencap -p > zz-last.png; python3 eval/shots.py
