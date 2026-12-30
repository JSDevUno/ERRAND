#!/bin/sh
P=io.github.jsdevuno.lakad
adb shell settings put global hide_error_dialogs 1
adb root; sleep 3; adb wait-for-device
adb install app.apk; adb shell am start -n $P/.MainActivity >/dev/null; sleep 12; adb shell am force-stop $P
U=$(adb shell stat -c %u /data/data/$P/files); echo "uid $U"
adb push model.gguf /data/local/tmp/m.gguf | tail -1
adb shell "mv /data/local/tmp/m.gguf /data/data/$P/files/Qwen3.5-4B-Q4_K_M.gguf && chown $U:$U /data/data/$P/files/Qwen3.5-4B-Q4_K_M.gguf && restorecon /data/data/$P/files/Qwen3.5-4B-Q4_K_M.gguf"
adb logcat -c
maestro test eval/fast.yaml && echo 'PHONE passed' || echo 'PHONE failed'
adb logcat -d -v time ReactNativeJS:V RNLlama:V AndroidRuntime:E '*:S' | grep -v "tokens = " | tail -n 60 | cut -c1-1900
adb shell uiautomator dump /sdcard/s.xml >/dev/null; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | sort -u
adb shell dumpsys meminfo $P | grep -E "TOTAL|Native Heap" | head -4
