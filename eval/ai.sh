#!/bin/sh
P=io.github.jsdevuno.lakad
adb shell settings put global hide_error_dialogs 1
adb root; sleep 3; adb wait-for-device
adb install app.apk; adb shell am start -n $P/.MainActivity >/dev/null; sleep 12; adb shell am force-stop $P
U=$(adb shell stat -c %u /data/data/$P/files); F=/data/data/$P/files
adb push model.gguf /data/local/tmp/m.gguf | tail -1
adb shell "mv /data/local/tmp/m.gguf $F/Qwen3.5-4B-Q4_K_M.gguf && chown $U:$U $F/Qwen3.5-4B-Q4_K_M.gguf && restorecon $F/Qwen3.5-4B-Q4_K_M.gguf"
adb logcat -c
t0=$(date +%s); maestro test eval/ai1.yaml && echo "PHONE first passed" || echo 'PHONE first failed'; echo "PHONE took $(( $(date +%s) - t0 ))s"
adb shell ls -la $F
adb shell am force-stop $P
t0=$(date +%s); maestro test eval/ai2.yaml && echo "PHONE second passed" || echo 'PHONE second failed'; echo "PHONE took $(( $(date +%s) - t0 ))s"
adb logcat -d -v time ReactNativeJS:V AndroidRuntime:E '*:S' | tail -n 40 | cut -c1-600
adb shell uiautomator dump /sdcard/s.xml >/dev/null; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | sort -u
python3 eval/shots.py
