#!/bin/sh
# Installs the APK, runs the journey, and prints what the phone logged if it fails.
# A slow test phone shows "isn't responding" popups for its own apps, over ours.
adb shell settings put global hide_error_dialogs 1
# Always morning, so shops are open no matter when this runs.
adb root && sleep 2 && adb wait-for-device
adb shell settings put global auto_time 0
adb shell date "$(date -u +%m%d)0830$(date -u +%Y).00"
adb install "$1"
adb logcat -c
if maestro test e2e/android/journey.yaml --debug-output maestro-output --flatten-debug-output; then
  exit 0
fi
echo '=== On screen ==='
adb shell uiautomator dump /sdcard/screen.xml >/dev/null
adb shell cat /sdcard/screen.xml | grep -oE '(text|content-desc|package)="[^"]+"' | sort | uniq -c
echo '=== App log ==='
adb logcat -d -v time ReactNativeJS:V ReactNative:W AndroidRuntime:E DEBUG:F '*:S' | tail -n 150
exit 1
