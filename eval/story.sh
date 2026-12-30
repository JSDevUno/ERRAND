#!/bin/sh
P=io.github.jsdevuno.lakad
adb shell settings put global hide_error_dialogs 1
adb root; sleep 3; adb wait-for-device
adb shell setprop persist.sys.timezone Etc/GMT+4; adb shell date
adb install app.apk; adb shell am start -n $P/.MainActivity >/dev/null; sleep 12; adb shell am force-stop $P
U=$(adb shell stat -c %u /data/data/$P/files); F=/data/data/$P/files
adb push model.gguf /data/local/tmp/m.gguf | tail -1
adb shell "mv /data/local/tmp/m.gguf $F/Qwen3.5-4B-Q4_K_M.gguf && chown $U:$U $F/Qwen3.5-4B-Q4_K_M.gguf && restorecon $F/Qwen3.5-4B-Q4_K_M.gguf"
for f in airead/ai-read-*; do [ -f "$f" ] && adb push "$f" /data/local/tmp/r && adb shell "mv /data/local/tmp/r $F/$(basename $f) && chown $U:$U $F/$(basename $f) && restorecon $F/$(basename $f)" && echo "PHONE used saved $f"; done
maestro test eval/story.yaml && echo 'PHONE story passed' || echo 'PHONE story failed'
mkdir -p airead; for f in $(adb shell ls $F | tr -d '\r' | grep '^ai-read-' | grep -v part); do adb pull $F/$f airead/ | tail -1; done
adb shell uiautomator dump /sdcard/s.xml >/dev/null; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | uniq | head -40
adb logcat -d -v time ReactNativeJS:V AndroidRuntime:E '*:S' | tail -n 12 | cut -c1-500
adb exec-out screencap -p > zz-last.png; SIZE=760 python3 eval/shots.py
