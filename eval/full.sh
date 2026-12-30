#!/bin/sh
adb shell settings put global hide_error_dialogs 1
adb install app.apk
maestro test e2e/android/ai.yaml && echo 'PHONE full passed' || echo 'PHONE full failed'
adb logcat -d -v time ReactNativeJS:V AndroidRuntime:E '*:S' | tail -n 20 | cut -c1-500
adb exec-out screencap -p > zz-last.png; python3 eval/shots.py
