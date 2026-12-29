#!/bin/sh
# Installs the APK, runs the journey, and prints what the phone logged if it fails.
adb install "$1"
adb logcat -c
if maestro test e2e/android/journey.yaml --debug-output maestro-output --flatten-debug-output; then
  exit 0
fi
echo '=== On screen ==='
adb shell uiautomator dump /sdcard/screen.xml >/dev/null
adb shell cat /sdcard/screen.xml | grep -oE '(text|content-desc|package)="[^"]+"' | sort | uniq -c
echo '=== App log ==='
adb logcat -d -v time ReactNativeJS:V ReactNative:W AndroidRuntime:E ActivityManager:W DEBUG:F '*:S' | tail -n 150
exit 1
