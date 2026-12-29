# Architecture

## Parts

| Folder | What it does | Depends on the phone? |
|---|---|---|
| `src/rules` | Checks `rules.json` and combines it with the user's own values | No |
| `src/engine` | A\*, travel estimates, vehicle rules, holidays, Plan B, best day | No |
| `src/language` | Reads Taglish, checks AI answers | No |
| `src/trip` | Trip data and what can happen to it | No |
| `src/data` | SQLite tables and saving | Only `openDatabase.ts` |
| `src/services` | AI, voice, location, reminders, road times, place search, sharing | Yes |
| `src/state` | App state shared by screens | Yes |
| `src/app` | One file per screen (Expo Router) | Yes |

The parts that decide things have no phone code, so they are tested alone.

## A\*

- **State:** stops finished and current place. Items held follow from the stops finished.
- **g:** the clock. **h:** time for the work still required, or the last fixed
  appointment, whichever is later. It never overestimates, so the first
  finished plan is the best one.
- **Best** means: all required stops, then the most optional stops, then the
  earliest time home. Optional stops may not leave less than 20 minutes before an
  appointment. Equal plans are settled by the most room before appointments.
- Leaving earlier never arrives later, even with rush hour and coding. The search
  relies on this, and a test checks it minute by minute.

## A running trip

- The next stop stays fixed while the user is on the way, so the plan does not
  jump around.
- Late on the way moves everything. Past the return time or budget, the trip
  goes on and says it is late.
- After arriving, closing time and the appointment no longer block finishing.
- Going home is always possible. The last tap can be undone.
- Real minutes and real travel times are saved when the trip ends, and used next time.

## Online first

| Needs internet | Source | Without it |
|---|---|---|
| Driving times | Valhalla by FOSSGIS | Estimate, labelled |
| Places, hours, phone | OpenStreetMap Nominatim | Usual hours, labelled |
| Map | OpenFreeMap | A notice; the plan still works |
| Actual jeep, bus, train, live traffic | Google Maps, by link | Estimate, labelled |
| AI model | Hugging Face, once | Quick reader |

All are free and need no key. They are shared public servers with fair-use rules
and no guarantee. Before many people use the app, host these or pay for them.

No free source says whether an office is offline right now. The app says to call
or check first, and Plan B covers the rest.

## AI

Qwen3 1.7B, 4-bit, about 1.1 GB, Apache 2.0, run on the phone by llama.cpp. It
lists stops and rewrites explanations. It never decides the plan. Its answers
must match a fixed shape, and explanations with a number that is not in the
facts are rejected.

## Facts

Vehicle rules, coding, holidays, fares, and requirements are in `rules.json`.
See [RULES.md](RULES.md).

## Privacy and safety

- Trips are saved only on the phone. No login, no tracking, no backup to the cloud.
- Road times and place search send stop locations to the servers above. Road
  times can be turned off.
- Shared links hide the starting place unless the user adds it, and never include
  the engine size or plate digit. Links from others are checked before use.

## Known limits

- Travel times, fares, and starter places are estimates until real trips correct them.
- City coding rules such as Makati's are not included.
- Holidays are complete for 2026 and 2027, except Eid and local holidays.
- Release builds are signed with a test key. Make a private key before
  publishing to the Play Store.
- `npm audit` lists issues in build tools and in an SVG stylesheet reader the app
  does not use. The suggested fixes would install old versions.
