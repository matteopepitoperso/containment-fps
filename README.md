# CONTAINMENT

A fast, Call of Duty-style first-person shooter that runs in the browser.
Hold a dockside courtyard against endless waves of hostiles. Built with
Three.js and plain JavaScript. There is no build step.

**[Play CONTAINMENT in your browser](https://containment-fps-8nli4p.freebuff.site/)**

![Gameplay](docs/media/gameplay.png)

## Features

- Wave survival. Each wave brings more and tougher hostiles, up to 8 alive at once.
- Full controller support for PS5 and Xbox pads, with analog move, look, fire and aim.
- One hand-built level: a dockside container terminal at dusk. A corrugated
  warehouse with a loading dock, container lanes, a gantry crane, the quay with
  dark water and a container ship, and a gate yard.
- Realistic look: rounded models, metal and rough materials, generated colour,
  normal and roughness maps, wet ground, reflection probes, glow, edge smoothing,
  hard sunlight and long shadows.
- Two weapons: KA-7 assault rifle and M-90 sniper with an 8x scope.
- Killstreak rewards: UAV radar at 3 kills, rapid fire at 5 kills.
- HUD with radar, kill feed, hit markers, damage flash and end-of-run stats.
- All sound is made in code with the Web Audio API. No audio files to download.

## Controls

### Keyboard and mouse

| Key | Action |
| --- | --- |
| W A S D | Move |
| Mouse | Look |
| Left click | Fire |
| Right click | Aim down sights |
| Shift | Sprint |
| Space | Jump |
| C or Ctrl | Tap to crouch and stay low, hold to lie down |
| R | Reload |
| 1 / 2 | Assault rifle / sniper rifle |
| Esc | Pause |

Click **DEPLOY** once to lock the mouse and turn on sound.

Tap the crouch key once to crouch and stay low. Press it again to stand.
Hold it to lie down. A tap gets you up. The L1 button works the same way.

### PS5 / Xbox controller

| Button | Action |
| --- | --- |
| Left stick | Move. Push to the edge to sprint |
| Right stick | Look |
| R2 | Fire (analog) |
| L2 | Aim down sights (analog) |
| L1 / LB | Tap to crouch and stay low, hold to lie down |
| Cross / A | Jump, start, resume |
| Square / X or R1 / RB | Reload |
| Triangle / Y | Swap weapon |
| D-pad left / right | Assault rifle / sniper rifle |
| Options / Start | Pause and resume |

The pad works without a mouse click. A click on **DEPLOY** is still the easiest
way to turn on sound for the first run.

About half of the hostiles drop an ammo crate. Walk over a crate to add rounds
to the reserve of the weapon in your hands. No key is needed.

## Run it on your computer

The game is static files. Serve the folder and open the page:

```
python3 -m http.server 3000
```

Then open http://localhost:3000

Do not open `index.html` with a `file://` address. The browser blocks modules there.

If the screen stays black after DEPLOY, open `http://localhost:3000/?safe`.
That turns off the optional post processing. The start screen also has a
**Try safe mode** link.

## Tech

- Three.js r160 from jsDelivr, loaded with an import map.
- HDR render, bloom, colour grade, vignette, grain and SMAA.
- All textures are drawn on small canvases at load time. Nothing extra is fetched.
- One draw-friendly scene with a single shadow map.
- No frameworks, no bundler, no dependencies to install.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the file map, data flow and performance budget.

## Status

This is a playable demo, not a finished game. A real-controller playtest and a
frame-rate measurement on real hardware are still open.
