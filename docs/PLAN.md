# Plan

| Phase | What it covers | State |
|---|---|---|
| 0. Design | 22 screens | Done |
| 1. A\* engine | Order, hours, budget, vehicle rules, commuting, Plan B, best day, fixes | Done. Compared with every possible order on 3,000 random trips |
| 2. Phone test | 3D map and AI on a real phone | **Open.** Needs a real phone |
| 3. Working app | Screens, saved data, planning by tapping | Done. Tested in a browser and briefly on an Android emulator |
| 4. Map and live trip | 3D/2D map, location, road times, Google Maps, replanning | Written. Map and GPS need a real phone |
| 5. AI | Taglish by voice or typing, explanations | Quick reader done. The AI model is written but has not run on a phone yet |
| 6. Real users | 5 testers, fixes, release | **Open.** Needs people |

## Phone checklist for phase 2

- [ ] The map loads, turns, and tilts smoothly. If not, use 2D.
- [ ] The AI downloads, and reads a sentence in a reasonable time.
- [ ] The mic writes down Taglish correctly.
- [ ] "Nandito ako ngayon" finds the right place.
- [ ] A reminder arrives on time.
- [ ] Google Maps opens with the right ride, and avoids expressways below 400 cc.
- [ ] One real trip is finished from start to end.
