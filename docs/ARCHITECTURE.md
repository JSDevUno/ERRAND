# Architecture

## Parts

| Folder | What it does | Depends on the phone? |
|---|---|---|
| `src/rules` | Checks `rules.json` and combines it with the user's own values | No |
| `src/engine` | A\*, travel estimates, vehicle rules, holidays, Plan B, best day | No |
| `src/language` | Tells the AI what to do, checks its answers, reads times and amounts | No |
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
| Places of one kind near a point, such as cafés | OpenStreetMap by Photon, then Nominatim | A notice, and a list of towns |
| Hours and phone of the chosen place | OpenStreetMap by Nominatim | Usual hours, labelled |
| Places to visit | Weekly lists, see below | The list saved on the phone, with its date |
| Map | OpenFreeMap | A notice; the plan still works |
| Actual jeep, bus, train, live traffic | Google Maps, by link | Estimate, labelled |
| AI model | Hugging Face, once | Stops are added by tapping |

All are free and need no key. They are shared public servers with fair-use rules
and no guarantee. Before many people use the app, host these or pay for them.

No free source says whether an office is offline right now. The app says to call
or check first, and Plan B covers the rest.

## Explore

No place is typed in the code. `tools/explore/build.ts` runs on GitHub every week and
on every change to it or to `rules.json`:

1. Gets places, towns, and borders from OpenStreetMap, using the categories in
   `rules.json` and OpenStreetMap's own list of what each category means.
2. Orders them by yearly Wikipedia page views (QRank), then by how well the map
   describes them, then by distance. A sight without a link is matched to its page by
   name and position, using Wikidata. A page shared by a whole brand does not count.
3. Leaves out private places, plaques, and anything close to an active volcano.
4. Writes `index.json` with all area names, and one small file per area, to the
   branch `explore-data`. If too little is found, the old files stay.

The phone gets the index and only the area its user asked for, from jsDelivr, or
from GitHub if that fails, and saves both. Any number of phones can do this, because
they read plain files instead of asking a map server.

## AI

One model for the whole app: Qwen3.5 4B, 4-bit, 2.7 GB, Apache 2.0, run on the phone
by llama.cpp. Sentences never leave the phone. It says which errands a sentence has,
which area the user wants to explore, what they like there, what they already have,
and how they travel.

- There are no word lists. The model knows Filipino and English, and gets the choices
  the app can act on from `rules.json`. It answers in one short line for each thing
  said, such as `coffee: Kape`, because every letter costs time on a phone.
- It is not forced to use the known choices. Forcing pushed it into a wrong one that
  starts with the same letters. An unknown kind becomes a plain stop with its own name.
- Anything it says that is not in the sentence is dropped.
- Its instructions are read once, right after the download, in parts, and saved
  (`aiInstructions.ts`, about 90 MB). Reading them takes minutes on a phone. Loading
  them takes a moment. New rules or a new AI engine make it read them again.
- Clock times, days, amounts, and "kung kaya" are read by grammar in `reader.ts`,
  because a wrong time breaks a plan.
- A\* makes the plan, never the AI.

On 147 test sentences it reads 124 completely right. The word lists it replaced read
88. A first sentence after opening the app took 10 to 16 seconds on a slow emulator that
needed over 5 minutes before the instructions were saved. Other models tried, all worse: Gemma 4 E2B, SEA-LION 4.5 E2B, Granite 4.2 3B,
Qwen3.5 2B, Qwen3 1.7B, LFM3 1.7B.

The app offers the download on the first day. It continues where it stopped after a
lost connection or a closed app. Phones with less than about 6 GB of
memory cannot run it. There, and before the download, stops are added by tapping.

Tests use `testing/standInAi.ts` instead of the model. The app never contains it.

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
- Explore knows only what OpenStreetMap lists. It has no ratings, few opening hours,
  and small towns can have few places. The app then offers Google Maps.
- City coding rules such as Makati's are not included.
- Holidays are complete for 2026 and 2027, except Eid and local holidays.
- Release builds are signed with a test key. Make a private key before
  publishing to the Play Store.
- `npm audit` lists issues in build tools and in an SVG stylesheet reader the app
  does not use. The suggested fixes would install old versions.
