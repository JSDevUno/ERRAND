# rules.json

All facts the app plans with are in [`rules.json`](../rules.json), not in the code.
A copy is packed into every APK. When online, the app also downloads the copy on
the `main` branch and uses it if its `revision` is higher.

## Change a fact

1. Open `rules.json` on GitHub and press the pencil.
2. Change the value.
3. **Add 1 to `revision`** and set `updated` to today. Without this, phones ignore the change.
4. If you checked the fact, set its `checkedOn` to today.
5. Commit to a branch, wait for a green check, then merge to `main`.

The check on GitHub opens the file the same way the app does. A phone that gets a
broken file keeps its old copy.

## What is inside

| Part | What it holds |
|---|---|
| `planning` | Usual leaving and return times, buffer before appointments, last ride home |
| `travel` | Speeds, waiting, fares, gas, parking, rush hour. All estimates |
| `explore` | What people can like, which map categories count, and what is left out |
| `vehicle` | Expressway limit, engine choices, number coding |
| `holidays` | Fixed dates, yearly dates, dates counted from Easter |
| `examples` | Sample sentences that show the AI how to answer, in the lines it uses: `kind: words = more` |
| `items` | IDs and papers, and which stop gives each one |
| `meals` | Mealtimes |
| `kinds` | Kinds of stops: names, usual minutes, hours, what they need and give. Offices also have `services`: purpose, checklist, booking link, official source, and the day it was checked |
| `branches`, `areas` | Starter places, approximate |

- Times are 24-hour, like `"08:30"`.
- There are no lists of words. The AI on the phone understands sentences by itself.
- In `kinds`, `presets` are OpenStreetMap categories. The app uses them to list real
  places near the user. Offices without one are found by their name.
- In `explore`, `presets` and `ifKnown` are category names from OpenStreetMap's
  [tag list](https://github.com/openstreetmap/id-tagging-schema). `ifKnown` ones are listed
  only when they have a Wikipedia page. A change there makes GitHub build new lists.
- Office details older than `recheckAfterDays` are shown as old.
- `cost` may be left out when it is not known. The app then says so.
- The kind `other` must stay.
- `format` changes only when an older app could not read the file. Older apps then keep
  the copy they have.

## Which value wins

1. What the user typed or taught with **Laging ganito**
2. The user's own finished trips: usual minutes per stop, and travel pace after three trips
3. Hours found online for that place
4. `rules.json`

## Once a year

- Add the holidays from the new proclamation.
- Check the coding rules and the expressway limit.
- Check every office checklist against its official site and update `checkedOn`.

## Still in the code, on purpose

How A\* works, safety limits such as 10 stops per trip, screen text, colours, the
grammar for times, days, and amounts, and the web addresses of the map, search, road, AI,
and rules files. A test fails if a kind, item, place, or holiday returns to the code.
