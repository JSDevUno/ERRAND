#!/bin/sh
APP=io.github.jsdevuno.lakad
say() { echo "PHONE $*"; }
flow() { # name, then steps on stdin
  adb shell uiautomator dump /sdcard/d.xml </dev/null >/dev/null 2>&1
  if adb shell cat /sdcard/d.xml </dev/null | grep -q "isn&apos;t responding\|isn't responding"; then
    say "closing a system popup"
    P=$(adb shell cat /sdcard/d.xml </dev/null | grep -oE 'text="Wait"[^>]*bounds="[^"]+"' | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')
    set -- "$1" $P; adb shell input tap $((($2+$4)/2)) $((($3+$5)/2)) </dev/null; sleep 5
  fi
  { echo "appId: $APP"; echo '---'; cat; } > "/tmp/$1.yaml"
  if maestro test "/tmp/$1.yaml" > "/tmp/$1.log" 2>&1; then say "$1 PASSED"; else say "$1 FAILED"; grep -E 'FAILED|not found|false|rror' "/tmp/$1.log" | head -5; texts; fi
  shot "$1"
}
texts() { adb shell uiautomator dump /sdcard/s.xml >/dev/null 2>&1; adb shell cat /sdcard/s.xml | grep -oE 'text="[^"]+"' | cut -c1-120 | head -40; }
shot() { adb exec-out screencap -p > "/tmp/$1.png" && convert "/tmp/$1.png" -resize 400x -quality 55 "/tmp/$1.jpg" && echo "IMG:$1:$(base64 -w0 "/tmp/$1.jpg")"; }
adb root; sleep 3; adb wait-for-device
adb shell settings put global hide_error_dialogs 1
adb install "$1"
adb shell setprop persist.sys.timezone Asia/Manila
adb emu geo fix 121.0437 14.6760
adb shell settings put secure location_mode 3
say "time $(adb shell date)"
say "speech services: $(adb shell cmd package query-services -a android.speech.RecognitionService | grep -c 'ServiceInfo')"
adb shell cmd package query-services --brief -a android.speech.RecognitionService

sleep 60
echo '--- GPS'
flow gps-refused <<'Y'
- launchApp: { clearState: true, permissions: { all: unset } }
- extendedWaitUntil: { visible: 'Sabihin', timeout: 60000 }
- tapOn: 'Sabihin'
- tapOn: 'Saan ka pupunta?'
- inputText: 'Bukas, botika tapos grocery'
- hideKeyboard
- tapOn: 'Tama, tuloy'
- tapOn: 'Pumili kung saan ka aalis'
- tapOn: 'Nandito ako ngayon'
- extendedWaitUntil: { visible: ".*(on.t allow|DON.T ALLOW).*", timeout: 15000 }
- tapOn: ".*(on.t allow|DON.T ALLOW).*"
- extendedWaitUntil: { visible: 'Hindi pinayagan ang lokasyon.*', timeout: 15000 }
Y
( for i in $(seq 40); do adb emu geo fix 121.0437 14.6760 >/dev/null; sleep 1; done ) &
flow gps-allowed <<'Y'
- tapOn: 'Nandito ako ngayon'
- extendedWaitUntil: { visible: '.*(While using|WHILE USING).*', timeout: 15000 }
- tapOn: '.*(While using|WHILE USING).*'
- extendedWaitUntil: { visible: '.*Kasalukuyang lugar.*', timeout: 45000 }
Y
wait
say "location now: $(adb shell dumpsys location | grep -m1 -oE 'last location=[^ ]+ [^ ]+' )"
adb shell dumpsys location | grep -E 'last location|enabled' | head -8
adb shell cmd location set-location-enabled false
flow gps-off <<'Y'
- tapOn: '.*Kasalukuyang lugar.*'
- tapOn: 'Nandito ako ngayon'
- tapOn: { text: 'No thanks', optional: true }
- extendedWaitUntil: { visible: 'Hindi makuha ang lokasyon.*', timeout: 30000 }
Y
adb shell cmd location set-location-enabled true
adb shell input keyevent BACK

echo '--- LIVE SEARCH AND ROADS'
flow search <<'Y'
- launchApp: { permissions: { all: unset } }
- extendedWaitUntil: { visible: 'Buksan ang Botika', timeout: 60000 }
- tapOn: 'Buksan ang Botika'
- tapOn: { text: 'Pumili kung saan ka aalis', optional: true, index: 0 }
- tapOn: { text: 'Cubao, Quezon City', optional: true }
- tapOn: 'Sakay: .*'
- tapOn: 'Motor'
- tapOn: { text: '(Sige|Tapos|Ito ang gamitin|Gamitin|I-save).*', optional: true }
- takeScreenshot: ride
Y
texts
flow search2 <<'Y'
- launchApp: { permissions: { all: unset } }
- extendedWaitUntil: { visible: 'Buksan ang Botika', timeout: 60000 }
- tapOn: 'Buksan ang Botika'
- tapOn: { text: 'Baguhin', optional: true }
- scrollUntilVisible: { element: 'Grocery' }
- tapOn: 'Grocery'
- tapOn: '.*(Kahit saan malapit).*'
- tapOn: 'Hanapin ang lugar'
- inputText: 'Robinsons Galleria'
- hideKeyboard
- tapOn: 'Hanapin'
- extendedWaitUntil: { visible: '.*Ugong Norte.*', timeout: 20000 }
- takeScreenshot: found
- tapOn: { text: '.*Ugong Norte.*', index: 0 }
- tapOn: 'Ilagay sa lakad'
- tapOn: 'Ayusin ang ruta'
- extendedWaitUntil: { visible: 'Ito ang ruta mo', timeout: 20000 }
- tapOn: 'Mapa'
- waitForAnimationToEnd: { timeout: 25000 }
Y
sleep 12; shot map
flow motor <<'Y'
- back
- tapOn: 'Baguhin'
- tapOn: '.*Sakay: .*'
- tapOn: 'Motor'
- waitForAnimationToEnd: { timeout: 3000 }
- back
- tapOn: 'Ayusin ang ruta'
- extendedWaitUntil: { visible: '.*(totoong oras|kalsada|OpenStreetMap|Online).*', timeout: 20000 }
Y
texts
echo '--- REMINDER'
flow reminder <<'Y'
- launchApp: { permissions: { all: unset } }
- extendedWaitUntil: { visible: 'Buksan ang Botika', timeout: 60000 }
- tapOn: 'Buksan ang Botika'
- tapOn: { text: 'Pumili kung saan ka aalis', optional: true, index: 0 }
- tapOn: { text: 'Cubao, Quezon City', optional: true }
- tapOn: { text: 'Ayusin ang ruta', optional: true }
- assertVisible: 'Ito ang ruta mo'
- scrollUntilVisible: { element: 'Paalalahanan ako' }
- tapOn: 'Paalalahanan ako'
- tapOn: { text: '(Allow|ALLOW)', optional: true }
- extendedWaitUntil: { visible: 'May paalala na', timeout: 15000 }
Y
adb shell dumpsys alarm | grep -B2 -A6 "$APP" | grep -E 'RTC|when=|origWhen|window=' | head -8
adb shell dumpsys alarm | grep -A4 "tag=.*$APP" | head
WHEN=$(adb shell dumpsys alarm | grep "$APP" | grep -oE 'origWhen [0-9]+' | head -1 | grep -oE '[0-9]+')
say "alarm at $(TZ=Asia/Manila date -d @$((WHEN/1000)))"
if [ -n "$WHEN" ]; then
  E=$(( WHEN/1000 - 20 ))
  adb shell am force-stop com.nothing; adb shell input keyevent HOME
  adb shell settings put global auto_time 0
  adb shell date "$(date -u -d @$E +%m%d%H%M%Y.%S)"; say "clock set to $(adb shell date)"
  for i in $(seq 1 12); do sleep 10; N=$(adb shell dumpsys notification --noredact | grep -A60 "pkg=$APP" | grep -oE 'android.(title|text)=.*'); [ -n "$N" ] && break; done
  say "after $((i*10))s: ${N:-NO NOTIFICATION}"
  adb shell cmd statusbar expand-notifications; sleep 2; shot notification; adb shell cmd statusbar collapse
fi

echo '--- MIC'
flow mic <<'Y'
- launchApp: { permissions: { all: unset } }
- extendedWaitUntil: { visible: 'Sabihin', timeout: 60000 }
- tapOn: 'Sabihin'
- tapOn: 'Magsalita'
- extendedWaitUntil: { visible: '.*(While using|WHILE USING).*', timeout: 10000 }
- tapOn: '.*(While using|WHILE USING).*'
Y
( sleep 3; paplay /tmp/say.wav; sleep 1; paplay /tmp/say.wav ) >/dev/null 2>&1 &
for i in 1 2 3 4 5; do sleep 2; texts | sed -n '2,8p' | tr '\n' ' '; echo; done
shot mic-after
adb logcat -d | grep -iE 'SpeechRecog|GoogleTTSRecog|SODA|RecognitionService' | tail -15 | cut -c1-220
[ -n "$SKIP_AI" ] || {
echo '--- AI'
adb shell settings put global auto_time 1
flow ai-download <<'Y'
- launchApp: { permissions: { all: unset } }
- extendedWaitUntil: { visible: 'Ayos ng app', timeout: 60000 }
- tapOn: 'Ayos ng app'
- scrollUntilVisible: { element: 'I-download.*' }
- tapOn: 'I-download.*'
- extendedWaitUntil: { visible: '.*Dina-download.*', timeout: 30000 }
- extendedWaitUntil: { visible: 'Handa na', timeout: 600000 }
Y
flow ai-read <<'Y'
- back
- tapOn: 'Sabihin'
- tapOn: 'Saan ka pupunta?'
- inputText: 'DFA ng 2 PM, tapos parcel, tapos dadalhin ko ang aso sa vet'
- hideKeyboard
- tapOn: 'Ipabasa sa AI'
- extendedWaitUntil: { visible: 'Binabasa ng AI', timeout: 5000 }
- extendedWaitUntil: { notVisible: 'Binabasa ng AI', timeout: 400000 }
Y
grep -E 'Binabasa' /tmp/ai-read.log; texts
adb shell dumpsys meminfo $APP | grep -E 'TOTAL PSS|TOTAL RSS'
}
echo '--- LOG'
adb logcat -d -v time ReactNativeJS:V AndroidRuntime:E DEBUG:F '*:S' | tail -40 | cut -c1-240
exit 0
