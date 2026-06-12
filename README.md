# REACT GTA

A GTA2-style top-down sandbox that runs in the browser. Steal cars, drift through a
procedurally generated city, rack up a wanted level, and try to outrun the cops.

Everything is drawn with canvas primitives — no sprite assets — and all audio is
synthesized with WebAudio.

## Run it

```bash
npm install
npm run dev
```

Then open the printed URL (default `http://localhost:5173`).

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move on foot, drive |
| Mouse | Aim + shoot (works as a drive-by too) |
| E | Jack / exit a car |
| Space | Handbrake (drift) |
| Shift | Sprint |
| R | Restart after you get wasted |

## What's in the city

- Procedurally generated streets with right-hand traffic lanes, sidewalks, alleys,
  parks, and pseudo-3D buildings with the classic GTA1/2 parallax-roof effect.
- AI traffic that follows lanes, turns at intersections, and brakes for pedestrians —
  until you disturb a car, at which point it becomes fair game.
- Pedestrians that wander and flee; cops on foot and police cruisers that escalate with
  your 0–5 star wanted level (which decays if you lay low).
- Arcade car physics with grip/drift handling, car damage, smoke, and explosions that
  chain.
- Cash and health pickups, money for mayhem, a minimap, and a WASTED screen.

## Stack

Vite + React + TypeScript. The simulation runs in a plain-TS game loop on a single
canvas ([src/game](src/game)); React renders only the HUD chrome
([src/hud](src/hud)). Unit tests (`npm test`) cover city generation invariants and the
wanted-level rules.
