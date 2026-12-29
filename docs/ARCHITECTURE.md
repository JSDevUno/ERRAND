# Architecture

Planned choices. Nothing here is built yet.

## Stack

| Part | Choice |
|---|---|
| App | React Native + Expo, TypeScript, Android first |
| Planner | Our own A\*, plain TypeScript with no phone code, so it can be tested alone |
| Storage | SQLite on the phone (`expo-sqlite`) |
| Map | MapLibre React Native with OpenStreetMap-based tiles |
| Directions | Google Maps opened by link, so no API key |
| Travel times | Valhalla on the phone; straight-line estimate until Phase 4 |
| AI | Gemma 4 E2B on the phone, optional, about 1 GB |

## A\* model

- **State:** stops finished, items held, place, time, money spent.
- **Move:** go to a stop that is open on arrival, affordable, and whose needed items are held.
- **g:** time used so far.
- **h:** a lower bound on the time left. It must never be higher than the real time, or the result may not be the best one.
- **Plan B:** run again with the riskiest stop failed.
- **Best day:** run once for each upcoming day.
- **Does not fit:** say what to drop or change.

## Vehicle rules

- Motorcycles need at least 400 cc, as written on the OR/CR, to use expressways.
- Motorcycles are exempt from MMDA number coding. City rules can differ; Makati sources conflict, so the app says to check first.
- Rules change. Store them as data with a source and a last-checked date.

## Commuting

A\* stays the same. Only the travel between stops changes. Each trip has:

- **Time:** walk to the ride + wait + ride + walk to the stop.
- **Cost:** total fare. No gas, parking, toll or coding.
- **Limit:** the last trip home. A plan that misses it is not valid.

**First version:** time and fare are estimates, always labelled "tantiya", and
Google Maps opens in transit mode for the actual ride.

**Later:** exact rides inside the app, only where we find free route data that
is current and that we are allowed to use. This has not been checked yet.

The routes, fares and times on the design screens are samples, not checked data.

## Input

Typing and voice are equal. Both give the AI the same text. The user confirms
the list of stops before A\* runs. Tapping works without the AI.

## Known risks

1. Opening hours, fees and requirements have no single reliable free source. Start with places checked by hand and show the last-checked date.
2. The AI may be too slow or too large for cheap phones. Test in Phase 2.
3. The 3D map may lag on older phones. Fall back to 2D.
4. Google Maps may route small motorcycles onto expressways. Warn the user, and test it.
5. Jeepney routes, waiting times and last trips are poorly recorded. Label estimates clearly and never show them as exact.
