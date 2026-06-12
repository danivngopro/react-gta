# React GTA — GTA2-style browser sandbox

Date: 2026-06-12

## Goal

A playable, GTA2-flavored top-down sandbox in the browser: steal cars, drive around a
procedurally generated city, get a wanted level, evade police, die, restart. Free-roam
only — no missions (YAGNI).

## Stack

- Vite + React 18 + TypeScript.
- The simulation and rendering run in a plain-TS game loop on a single `<canvas>`
  (requestAnimationFrame, dt-clamped). React never touches per-frame state.
- React renders chrome only: title screen, HUD (health, money, wanted stars, prompts),
  WASTED screen. The game pushes a small HUD snapshot each frame; React re-renders only
  when it changes.
- All art is procedural canvas drawing — no sprite assets. Audio is synthesized with
  WebAudio (gunshots, explosions, engine hum).

## World

- 64×64 tile grid, 64px tiles (4096px world). Seeded RNG.
- Roads are 2-tile-wide strips on a jittered grid; each lane has a fixed direction
  (right-hand traffic) used by AI drivers. Blocks get a sidewalk perimeter; interiors are
  building rects (randomly subdivided, walkable alleys between them) or parks with trees.
- Map border is solid buildings, so the world is closed.
- The ground layer (asphalt, markings, sidewalks, grass) is pre-rendered once to an
  offscreen canvas. Buildings are drawn per-frame with a camera-parallax roof offset for
  the classic GTA1/2 pseudo-3D look, occluding entities behind them.

## Entities & systems

- **Player**: on foot (WASD move, mouse aim, click shoot, Shift sprint) or driving
  (W/S throttle, A/D steer, Space handbrake-drift, E enter/exit). 100 hp.
- **Cars**: arcade physics — forward force, lateral grip (lowered by handbrake → drift),
  building collision via corner/tile tests with bounce + damage; car-vs-car circle
  impulses. Hp → smoke → explosion (radius damage, wreck stays).
- **Traffic AI**: kinematic cars that follow lane directions, decide at tile centers,
  stop behind obstacles; become stealable physical cars when disturbed.
- **Pedestrians**: wander sidewalks, flee gunfire/cars, can be shot or run over (blood
  decals, money reward, wanted increase).
- **Wanted system**: 0–5 stars; crimes raise it, decays one star per 10s without a crime.
  Stars spawn foot cops (chase + shoot) and police cars (ram/chase) scaled to level.
- **Pickups**: cash and health scattered on sidewalks.
- **Camera**: follows player with velocity lead, zooms out with speed, shakes on
  explosions. Minimap rendered from a prerendered mini city image.

## HUD / aesthetic

Late-90s GTA2 grunge: dark asphalt palette, scanline + vignette overlay, chunky display
font (Bungee) for title/WASTED, retro terminal font (VT323) for money/health, yellow
wanted stars. Title screen runs the live simulation behind it as an attract mode.

## Testing

Vitest unit tests for the pure logic that's easy to get subtly wrong: city generation
invariants (closed border, lanes on every road tile, walkable sidewalks) and wanted-level
rules. Gameplay verified by driving the game in the browser.
