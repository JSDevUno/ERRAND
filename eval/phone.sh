#!/bin/sh
adb shell settings put global hide_error_dialogs 1
adb shell cat /proc/meminfo | head -2
adb install "$1"; adb logcat -c
if maestro test e2e/android/ai.yaml --debug-output maestro-output --flatten-debug-output; then echo 'PHONE passed'; else
  echo 'PHONE failed'; adb shell uiautomator dump /sdcard/screen.xml >/dev/null; adb shell cat /sdcard/screen.xml | grep -oE '(text|content-desc)="[^"]+"' | sort | uniq -c
fi
adb logcat -d -v time ReactNativeJS:V RNLlama:V rnllama:V AndroidRuntime:E lowmemorykiller:V '*:S' | grep -v "tokens = " | tail -n 60 | cut -c1-260
adb shell ls -la /data/data/io.github.jsdevuno.lakad/files 2>/dev/null
