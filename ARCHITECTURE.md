# CONTAINMENT — Browser FPS

A fast, Call of Duty-style first-person shooter in the browser. No build step.
Three.js is loaded from a CDN with an import map.

## Stack

| Layer | Technology |
| --- | --- |
| Rendering | Three.js r160 (`three.module.js`, jsDelivr CDN) |
| Markup | HTML + CSS (HUD, menus, scope overlay) |
| Logic | Vanilla JavaScript ES modules |
| Audio | Web Audio API, all sounds synthesized in code |
| Server | `python3 -m http.server 3000` |

## Files

```
index.html            markup: canvas, HUD, screens, scope, import map
css/style.css         military HUD, radar, crosshair, menus, scope
js/main.js            boot, renderer, game state machine, wave director
js/world.js           arena, lighting, textures, collision, AI points
js/player.js          pointer lock, movement, jumping, collision, health
js/weapons.js         viewmodels, ammo, ADS, recoil, hitscan, reload
js/enemies.js         bot AI (patrol / engage / cover), hitboxes, shooting
js/effects.js         pooled bullet tracers, impact sparks, dust
js/audio.js           synthesized gunshots, hitmarkers, reload, UAV, hits
js/hud.js             health, ammo, radar, killfeed, killstreak banners
```

Each module is one class. `main.js` creates them once and owns the frame loop.

## Data flow

```
main.js  (state, score, waves, killstreaks)
  ├─ world      → scene, solids[], ramps[], cover/patrol/spawn points, LOS
  ├─ player     → position, yaw/pitch, health, input, collision
  ├─ weapons    → camera + world + enemies + effects + audio
  ├─ enemies    → world + audio + effects + onKill callback
  └─ hud        → DOM + radar canvas
```

* `world` is passive: it builds geometry and answers collision / line-of-sight questions.
* `player` reads keyboard and pointer-lock mouse, moves a capsule against the world, and owns health.
* `weapons` raycasts from the camera, applies damage, and drives the viewmodel and camera recoil.
* `enemies` runs a small state machine per bot and reports kills through a callback.
* `hud` polls state once per frame and draws the radar. It never mutates gameplay.

## Gameplay loop

1. Start screen → `DEPLOY` → pointer lock → wave 1.
2. The wave director spawns bots in batches, up to 8 alive at once.
3. Kill all hostiles → wave bonus → 4 second break → next wave with more and tougher bots.
4. Player death → game-over screen with score, wave, kills and best streak.

Killstreak (resets on death):

* 3 kills → UAV for 12 seconds. The radar reveals every hostile and pulses.
* 5 kills → rapid fire for 12 seconds. Fire interval is halved.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Look |
| W A S D | Move |
| Shift | Sprint |
| Space | Jump |
| Left click | Fire |
| Right click | Aim down sights |
| R | Reload |
| 1 / 2 | Assault rifle / sniper rifle |
| Esc | Pause |

## World coordinates

1 unit = 1 metre. The courtyard is 76 × 76 m inside 8 m walls. The floor is y = 0.
The loading-dock platform is 2.6 m high and has a walkable ramp (height sampled per frame).
Solid boxes are AABBs used for horizontal blocking; ramp height is sampled for walking.

## Performance budget

* One directional shadow map (2048²), one hemisphere light, two warehouse point lights.
* All textures are generated on small canvases (256–512 px), no downloads.
* Tracers and impact sparks are preallocated pools.
* Bot line-of-sight checks are staggered (about 4 per second per bot).
* Target: 60 fps on a laptop iGPU at 1080p.
