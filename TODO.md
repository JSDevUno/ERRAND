# TODO and handover

Last updated: 30 December 2026. Start here on a new laptop.

## Set up on a new laptop

1. Install [Git](https://git-scm.com) and [Node.js 22](https://nodejs.org).
2. Get the code:

   ```bash
   git clone https://github.com/JSDevUno/ERRAND.git
   cd ERRAND
   npm ci
   ```

3. See it in a browser (without the AI):

   ```bash
   npm run build:web
   node e2e/serve.mjs
   ```

   Then open http://127.0.0.1:4173

4. Check that everything still works:

   ```bash
   npm run check
   npx playwright install chromium
   npm run e2e
   ```

5. For Android: install [Android Studio](https://developer.android.com/studio) and
   Java 17, connect a phone with USB debugging on, then run `npm run android`.
   Or skip this and use the APK built by GitHub (see below).

No API key, password, or `.env` file is needed.

## Get the APK without Android Studio

GitHub, **Actions** tab, open the latest run, download `lakad-apk`. It exists only
if the step "Build the APK" is green.

## Done

- [x] Design of 22 screens
- [x] A\* planner: hours, budget, items, vehicle rules, coding, holidays, commuting,
      Plan B, best day, and ways to make a trip fit
- [x] A\* compared with every possible order on 3,000 random trips in every check, and on
      120,000 harder ones once, with road times, holidays, and long distances
- [x] One AI on the phone understands sentences. No word lists. 124 of 147 sentences right,
      against 88 for the word lists it replaced
- [x] Real places by category, near the trip or in any town
- [x] Saved trips, items, settings, and learned times (SQLite)
- [x] All app screens, in Filipino and English
- [x] Finish, repeat, stop halfway, and continue after closing the app
- [x] Online first, with labelled estimates when offline
- [x] Sharing by link and QR
- [x] Fits small phones, tablets, split screen, and large phone text
- [x] Android walkthrough on an emulator: plan, map, share, replan, finish
- [x] Named E-Lakad. Taglish or English, switched in Settings
- [x] No facts in the code: `rules.json`, updated online ([guide](docs/RULES.md))
- [x] Edit what a stop needs and gives, add your own kinds of stops, correct fares
- [x] Learns real durations and travel pace from finished trips
- [x] Late trips, trips past midnight, undo, two trips at once, failed saving
- [x] Offices: asks the purpose and the appointment, shows the checklist and official link
- [x] Explore: any area in the Philippines, with places to visit from OpenStreetMap
- [x] 360 unit tests, 44 browser tests, every screen at 6 sizes in 2 languages, and random users that tap anything
- [x] Android APK built by GitHub, with a short test on an emulator

## Written, but not tested for real

- [ ] Filipino speech through the mic, and the voice during a trip
- [ ] Speed and battery on a real phone

## To do next, in order

1. [x] **Android build.** Passed on 29 December 2026. The APK was made, installed on
       an Android 14 emulator, and a short journey passed: plan a trip, open the map
       and "Bakit?" screens, close the app, and find the trip still saved.
2. [ ] Install the APK on a phone and go through the checklist in
       [docs/PLAN.md](docs/PLAN.md).
3. [x] Choose the AI model and test it on Taglish: Qwen3.5 4B.
4. [ ] Check its speed on real phones, above all on ones with 6 GB of memory.
5. [ ] Check speeds, gas, parking, hours, and requirements in `rules.json` against
       real trips. Fares (LTFRB, 28 September 2026), tolls, PSA, and DFA places are checked.
6. [ ] Ask 5 people to finish a real errand with it, and fix what confuses them.
7. [ ] Before the Play Store: make a private signing key, never commit it, and
       write a privacy policy.
8. [ ] Before many users: the map, place search, and road servers are free shared ones.
       Host them or pay for them. Explore already works for any number of users.
9. [ ] Weather, and better commute fares (transfers, trains, discounts).

## Where things are

- [README](README.md): what the app is
- [Architecture](docs/ARCHITECTURE.md): how it works and its limits
- [Plan](docs/PLAN.md): phases and phone checklist
- [Screens](docs/SCREENS.md): how the screens connect
