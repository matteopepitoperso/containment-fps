# CONTAINMENT — Browser FPS

A fast, Call of Duty-style first-person shooter in the browser. No build step.
Three.js is loaded from a CDN with an import map.

## Stack

| Layer | Technology |
| --- | --- |
| Rendering | Three.js r160 (`three.module.js`, jsDelivr CDN) |
| Post FX | EffectComposer, UnrealBloom, custom colour grade, SMAA (`three/addons/`) |
| Materials | PBR metal/roughness, generated bump maps, PMREM environment map |
| Markup | HTML + CSS (HUD, menus, scope overlay) |
| Logic | Vanilla JavaScript ES modules |
| Input | Keyboard, pointer-lock mouse, Gamepad API (PS5 / Xbox layout) |
| Audio | Web Audio API, all sounds synthesized in code |
| Server | `python3 -m http.server 3000` |

## Files

```
index.html            markup: canvas, HUD, screens, scope, import map
css/style.css         military HUD, radar, crosshair, menus, scope
js/main.js            boot, renderer + post FX, game state machine, wave director
js/world.js           collision, ramps, line of sight, AI points
js/level.js           the Sector 07 terminal: layout, sky, lights, props, points
js/materials.js       generated PBR materials: colour, normal and roughness maps
js/props.js           container, crane, trailer, forklift, barriers and yard props
js/player.js          pointer lock, stick/mouse look, movement, collision, health
js/weapons.js         detailed viewmodels, ammo, ADS, recoil, hitscan, reload
js/enemies.js         human-sized soldier models, bot AI, hitboxes, shooting
js/gamepad.js         standard-mapping gamepad reader with edge detection
js/effects.js         tracers, impacts, bullet holes, muzzle smoke, shell casings
js/audio.js           synthesized gunshots, hitmarkers, reload, UAV, hits
js/hud.js             health, ammo, radar, killfeed, killstreak banners
```

Each module is one class. `main.js` creates them once and owns the frame loop.

## Data flow

```
main.js  (state, score, waves, killstreaks, post FX)
  ├─ gamepad    → sticks, triggers, buttons (read once per frame)
  ├─ world      → level build, solids[], ramps[], cover/patrol/spawn points, LOS
  ├─ player     → position, yaw/pitch, health, input, collision
  ├─ weapons    → camera + world + enemies + effects + audio
  ├─ enemies    → world + audio + effects + onKill callback
  └─ hud        → DOM + radar canvas
```

* `gamepad` samples the first connected pad. Left stick moves, right stick looks,
  triggers are analog. It exposes pressed/just-pressed buttons for one frame.
* `world` is passive: it builds geometry and answers collision / line-of-sight questions.
* `player` reads keyboard, pointer-lock mouse and the pad, moves a capsule, and owns health.
* `weapons` raycasts from the camera, applies damage, and drives the viewmodel and camera recoil.
* `enemies` runs a small state machine per bot and reports kills through a callback.
* `hud` polls state once per frame and draws the radar. It never mutates gameplay.

## Rendering

1. Scene renders into an HDR buffer.
2. UnrealBloom adds glow to muzzle flashes, lamps and the low sun.
3. OutputPass applies ACES tone mapping and sRGB.
4. A custom shader adds contrast, warm highlights, vignette and fine grain.
5. SMAA smooths edges at up to 1.5× device pixel ratio.

A small PMREM environment scene gives metal, glass and wet ground real reflections.
Most props use rounded boxes, capsules and extruded profiles instead of plain cubes.
Concrete, containers and crates share generated colour + bump maps.

## Gameplay loop

1. Start screen → `DEPLOY` → pointer lock → wave 1.
2. The wave director spawns bots in batches, up to 8 alive at once.
3. Kill all hostiles → wave bonus → 4 second break with a countdown → next wave with more and tougher bots.
   About half of the kills drop an ammo crate. Walking over it adds rounds to the current weapon.
4. Player death → game-over screen with score, wave, kills and best streak.

Killstreak (resets on death):

* 3 kills → UAV for 12 seconds. The radar reveals every hostile and pulses.
* 5 kills → rapid fire for 12 seconds. Fire interval is halved.

## Controls

| Keyboard / mouse | Action |
| --- | --- |
| Mouse | Look |
| W A S D | Move |
| Shift | Sprint |
| Space | Jump |
| C or Ctrl | Tap to crouch and stay low, hold to lie down |
| Left click | Fire |
| Right click | Aim down sights |
| R | Reload |
| 1 / 2 | Assault rifle / sniper rifle |
| Esc | Pause |

| PS5 / Xbox controller | Action |
| --- | --- |
| Left stick | Move (analog speed, auto sprint near the edge) |
| Right stick | Look |
| R2 (analog) | Fire |
| L2 (analog) | Aim down sights |
| L1 / LB | Tap to crouch and stay low, hold to lie down |
| Cross / A | Jump |
| Square / X, R1 / RB | Reload |
| Triangle / Y | Swap rifle and sniper |
| D-pad left / right | Rifle / sniper |
| Options / Start | Pause and resume |
| Cross / A | Start from the menu, resume when paused |

Pointer lock is not required for controller play. A click on DEPLOY is still the
simplest way to start sound on the first run.

## The level: Sector 07

A dockside container terminal at overcast dusk, 76 x 76 m of playable yard.

* North: a 46 m warehouse shell with corrugated cladding, three roller doors, a
  cantilever canopy, a 1.1 m loading dock with a walkable ramp, an interior
  stores area, mezzanine, trusses and warm work lamps.
* East: the quay, with a parapet, steel railing, bollards, dark reflective water,
  a berthed container ship and two ship-to-shore cranes across the water.
* South: a wall with a chain-link vehicle gate, a guard hut and a parked trailer.
* West: container stacks, a 22 m rail-mounted gantry crane with four leg
  colliders, and a chain-link fence run.
* Middle: painted lanes, jersey barriers, sandbag walls, pallets, drums, tyre
  stacks, cones and a cable drum.

Lighting is a low warm sun from the harbour side with one 2048 shadow map, a cool
hemisphere fill and six sodium lamps with glow cards and soft light shafts. A
dithered dusk sky dome and fog close the distance. Everything is generated at
load: no external models, textures or downloads.

Each placed prop is merged into one mesh per material, so a 37-part container
costs a few draw calls instead of 37.

## World coordinates

1 unit = 1 metre. The courtyard is 76 × 76 m inside 8 m walls. The floor is y = 0.
The loading-dock platform is 2.6 m high and has a walkable ramp (height sampled per frame).
Solid boxes are AABBs used for horizontal blocking; ramp height is sampled for walking.

## Bots

Each bot is built on a 1.78 m human frame: eye line 1.68 m, shoulder width
0.46 m, upper arm 0.29 m, forearm 0.26 m, thigh 0.44 m, shin 0.41 m and a
0.27 m foot. The head is 0.235 m tall, so the figure is 7.5 heads. The
uniform uses a generated camo map, while the plate carrier, pouches and
helmet are solid tones. Faces have eyes, brows and a mouth, and each type
wears a helmet, cap or boonie.

## Performance budget

* One directional shadow map (2048²), one hemisphere light, six sodium lamps.
* Bloom and SMAA run at a maximum of 1.5× device pixel ratio.
* All textures are generated on small canvases (128–512 px), no downloads.
* Placed props are merged per material, which keeps the yard near 120 draw calls.
* Tracers, impacts, bullet holes, smoke and shells are preallocated pools.
* Bot line-of-sight checks are staggered (about 4 per second per bot).
* Target: 60 fps on a laptop iGPU at 1080p with post FX enabled.
