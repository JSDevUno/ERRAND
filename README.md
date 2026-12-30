# E-LAKAD

A free Android app that plans a day of errands or a trip in the Philippines.
You say or type where you need to go. It works for commuters, motorcycles, and
cars, in Taglish or English. A\* finds the best order using opening hours, travel
time, budget, how you travel, and what must come first. If something goes wrong
on the way, it replans. It can also list places to visit anywhere in the Philippines.

**Status:** working app, tested in a browser and briefly on an
Android emulator. It still needs testing on real phones.

## Rules of the project

- Facts live in [`rules.json`](docs/RULES.md), not in the code.
- Free to use: no subscription, no login, no paid API.
- A\* makes the plan. One AI on the phone understands what the user says.
- The app must work without the AI, by tapping.
- Trips, location and vehicle details stay on the phone.
- Never commit keys, passwords or signing files.

## Run it

Needs Node 22.

```bash
npm ci
npm run web          # in a browser, without the AI
npm run android      # on a phone or emulator, needs Android Studio
```

The app uses native code, so it does not run in Expo Go.

## Get the APK

Open the **Actions** tab on GitHub, choose the latest green run, and download
`lakad-apk`.

## Check it

```bash
npm run check        # types, code style, and unit tests
npm run build:web && npm run e2e
node tools/explore/build.ts out   # makes the lists of places, about 10 minutes
```

## Read more

- [TODO and laptop setup](TODO.md)
- [How to change facts and rules](docs/RULES.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Plan and phone checklist](docs/PLAN.md)
- [Screens](docs/SCREENS.md)
- [Design source](design/screens)
