# LAKAD

A free Android app that plans a day of errands or a trip in the Philippines.
You say or type where you need to go. It works for commuters, motorcycles and cars. A\* finds the best order using opening hours,
travel time, budget, how you travel, and what must come first. If something goes
wrong on the way, it replans.

**Status:** design finished (22 screens). No app code yet.

## Rules of the project

- Free to use: no subscription, no login, no paid API.
- A\* makes the plan. AI only listens and explains.
- The app must work without the AI, by tapping.
- Trips, location and vehicle details stay on the phone.
- Never commit keys, passwords or signing files.

## Folders

| Path | What it is |
|---|---|
| `design/screens/` | Source of the 22 screens and the canvas layout |
| `design/gen.py` | Script that generated the screens, except Home |
| `docs/SCREENS.md` | How the screens connect, and rules for the real app |
| `docs/PLAN.md` | Phases and what "done" means for each |
| `docs/ARCHITECTURE.md` | Tech choices, A\* model, vehicle rules, risks |

The screens are design source files made for a Claude design canvas. They are a
reference for building the app, and are not the app itself.
