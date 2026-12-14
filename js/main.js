import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { Weapons } from './weapons.js';
import { EnemyManager } from './enemies.js';
import { AudioSystem } from './audio.js';
import { Effects } from './effects.js';
import { HUD } from './hud.js';
import { GamepadInput } from './gamepad.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ renderer

const canvas = $('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
});
// Render scale is adjusted at runtime to hold the frame rate on weaker laptops.
const BASE_DPR = Math.min(window.devicePixelRatio || 1, 1.5);
let renderScale = 1;
renderer.setPixelRatio(BASE_DPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// The sun and the whole level are static, so the shadow map is drawn once.
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Count every draw call in a frame, not only the last post pass.
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  62,
  window.innerWidth / window.innerHeight,
  0.03,
  320,
);
scene.add(camera);


// ---------------------------------------------------------- image processing

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      vec2 d = vUv - vec2(0.5);
      float vig = smoothstep(0.34, 0.86, length(d));
      color.rgb *= mix(1.0, 0.7, vig);
      color.rgb = (color.rgb - 0.5) * 1.08 + 0.5;
      float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
      color.rgb = mix(vec3(luma), color.rgb, 1.1);
      float warm = smoothstep(0.42, 1.0, luma);
      color.rgb *= mix(vec3(1.0), vec3(1.08, 1.0, 0.9), warm * 0.85);
      color.rgb += (hash(vUv * 1400.0 + time) - 0.5) * 0.018;
      gl_FragColor = color;
    }
  `,
};

const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.3,
  0.55,
  0.88,
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const gradePass = new ShaderPass(GradeShader);
composer.addPass(gradePass);

const smaaPass = new SMAAPass(
  window.innerWidth * renderer.getPixelRatio(),
  window.innerHeight * renderer.getPixelRatio(),
);
composer.addPass(smaaPass);

const perf = { fps: 60, scale: 1 };

function applyRenderScale() {
  const dpr = BASE_DPR * renderScale;
  renderer.setPixelRatio(dpr);
  composer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  smaaPass.enabled = renderScale > 0.86;
  bloomPass.enabled = renderScale > 0.72;
  perf.scale = renderScale;
}

applyRenderScale();

// ----------------------------------------------------------------- game state

const game = {
  state: 'menu',
  time: 0,
  score: 0,
  wave: 0,
  kills: 0,
  headshots: 0,
  streak: 0,
  bestStreak: 0,
  uavUntil: 0,
  rapidUntil: 0,
  waveActive: false,
  waveQueue: 0,
  waveBreak: 0,
  spawnTimer: 0,
  maxAlive: 8,
};

// --------------------------------------------------------------------- systems

const audio = new AudioSystem();
const hud = new HUD();
const gamepad = new GamepadInput();
const world = new World(scene);
renderer.shadowMap.needsUpdate = true;

// A small studio-like environment gives metal, glass and concrete real reflections.
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x27313a);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(40, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x3b4d5e, side: THREE.BackSide }),
  );
  envScene.add(sky);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshBasicMaterial({ color: 0x3a3128 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.2;
  envScene.add(ground);

  const sun = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(8.4, 5.4, 3.3) }),
  );
  sun.position.set(22, 9, 16);
  sun.lookAt(0, 0, 0);
  envScene.add(sun);

  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.95, 1.25) }),
  );
  fill.position.set(-12, 8, 10);
  fill.lookAt(0, 0, 0);
  envScene.add(fill);

  const target = pmrem.fromScene(envScene, 0.14);
  scene.environment = target.texture;
  pmrem.dispose();
}
const player = new Player(camera, world, audio, hud, canvas, gamepad);
const effects = new Effects(scene);
const weapons = new Weapons(camera, scene, world, effects, audio, hud, player, gamepad);
const enemies = new EnemyManager(scene, world, audio, effects);

weapons.enemies = enemies;
player.enemies = enemies;

// ------------------------------------------------------------------ callbacks

enemies.onKill = (enemy, headshot) => {
  const points = headshot ? 150 : 100;
  game.score += points;
  game.kills += 1;
  if (headshot) game.headshots += 1;
  game.streak += 1;
  game.bestStreak = Math.max(game.bestStreak, game.streak);

  hud.addKillfeed(weapons.def.name, headshot, points);

  if (game.streak === 3) {
    game.uavUntil = game.time + 12;
    enemies.reveal(game.uavUntil);
    hud.showStreak('UAV RECON', 'ENEMY POSITIONS REVEALED · 12s');
    audio.uav();
  } else if (game.streak === 5) {
    game.rapidUntil = game.time + 12;
    weapons.setRapidFire(true);
    hud.showStreak('RAPID FIRE', 'DOUBLE RATE OF FIRE · 12s');
    audio.boost();
  }
};

player.onDeath = () => {
  if (game.state !== 'playing') return;
  game.state = 'over';
  weapons.setActive(false);
  hud.setGameOverStats({
    score: game.score,
    wave: Math.max(1, game.wave),
    kills: game.kills,
    headshots: game.headshots,
    bestStreak: game.bestStreak,
    accuracy: weapons.accuracy,
  });
  hud.showScreen('over');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
};

// -------------------------------------------------------------------- waves

function startWave(n) {
  game.wave = n;
  game.waveActive = true;
  game.waveQueue = Math.min(3 + n * 2, 12);
  game.spawnTimer = 0.5;
  game.waveBreak = 0;
  game.maxAlive = Math.min(4 + n, 8);

  weapons.supply();
  hud.showBanner(`WAVE ${n}`, n === 1 ? 'HOSTILES INBOUND' : 'THREAT LEVEL RISING', 2200);
  audio.wave();
}

function spawnBot() {
  if (game.waveQueue <= 0) return;
  if (enemies.aliveCount >= game.maxAlive) {
    game.spawnTimer = 0.5;
    return;
  }

  const points = world.spawnPoints;
  if (!points.length) return;

  let spawn = points[0];
  let best = -1;
  for (let i = 0; i < 5; i++) {
    const p = points[Math.floor(Math.random() * points.length)];
    const d = (p.x - player.position.x) ** 2 + (p.z - player.position.z) ** 2;
    if (d > best) {
      best = d;
      spawn = p;
    }
  }

  const roll = Math.random();
  let type = 'grunt';
  if (game.wave >= 2 && roll < 0.3) type = 'rusher';
  else if (game.wave >= 3 && roll > 0.8) type = 'sniper';

  enemies.spawn(type, game.wave, spawn);
  game.waveQueue -= 1;
  game.spawnTimer = 0.55 + Math.random() * 0.7;
}

function completeWave() {
  game.waveActive = false;
  game.waveBreak = 4;
  const bonus = 200 + game.wave * 100;
  game.score += bonus;

  hud.showBanner('WAVE CLEARED', `+${bonus} SCORE · RESUPPLY INBOUND`, 2600);
  weapons.supply();
  player.health = Math.min(player.maxHealth, player.health + 30);
}

function updateWave(dt) {
  if (!game.waveActive) {
    if (game.waveBreak > 0) {
      game.waveBreak -= dt;
      if (game.waveBreak <= 0) startWave(game.wave + 1);
    }
    return;
  }

  if (game.waveQueue > 0) {
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) spawnBot();
  } else if (enemies.aliveCount === 0) {
    completeWave();
  }
}

// --------------------------------------------------------------- flow control

function lockPointer() {
  if (document.pointerLockElement === canvas) return;
  try {
    const request = canvas.requestPointerLock();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  } catch (err) {
    // pointer lock is not available; keyboard and menus still work
  }
}

function startGame() {
  audio.init();
  audio.resume();
  audio.startAmbience?.();

  game.state = 'playing';
  game.time = 0;
  game.score = 0;
  game.wave = 0;
  game.kills = 0;
  game.headshots = 0;
  game.streak = 0;
  game.bestStreak = 0;
  game.uavUntil = 0;
  game.rapidUntil = 0;
  game.waveActive = false;
  game.waveQueue = 0;
  game.waveBreak = 0;
  game.spawnTimer = 0;

  enemies.clear();
  effects.clear();
  player.reset();
  weapons.reset();
  weapons.setActive(true);

  hud.setScope(false);
  hud.showScreen(null);

  startWave(1);
  lockPointer();
}

function pauseGame() {
  if (game.state !== 'playing') return;
  game.state = 'paused';
  weapons.setActive(false);
  player.clearInput();
  hud.setPauseStats(game.score, game.wave);
  hud.showScreen('pause');
  if (document.pointerLockElement === canvas) document.exitPointerLock();
}

function resumeGame() {
  if (game.state !== 'paused') return;
  audio.resume();
  game.state = 'playing';
  hud.showScreen(null);
  weapons.setActive(true);
  lockPointer();
}

// ------------------------------------------------------------------ listeners

$('btn-start').addEventListener('click', startGame);
$('btn-restart').addEventListener('click', startGame);
$('btn-restart-pause').addEventListener('click', startGame);
$('btn-resume').addEventListener('click', resumeGame);

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas && game.state === 'playing') {
    pauseGame();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && game.state === 'playing' && document.pointerLockElement !== canvas) {
    pauseGame();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  applyRenderScale();
});

// Drop the render resolution in steps when the frame rate falls, and lift it
// again when there is head room. Keeps high DPI laptops playable.
let perfTime = 0;
let perfFrames = 0;
let perfHold = 0;
let perfWarmup = 3;

function adaptRenderScale(rawDt) {
  // ignore the first seconds: shader compiles and level uploads are not steady state
  if (perfWarmup > 0) {
    perfWarmup -= rawDt;
    perfTime = 0;
    perfFrames = 0;
    return;
  }

  perfTime += rawDt;
  perfFrames += 1;
  if (perfTime < 1.2) return;

  const fps = perfFrames / perfTime;
  perfTime = 0;
  perfFrames = 0;
  perf.fps = fps;

  if (perfHold > 0) {
    perfHold -= 1;
    return;
  }

  if (fps < 50 && renderScale > 0.62) {
    renderScale = Math.max(0.62, renderScale - 0.12);
    applyRenderScale();
    perfHold = 1;
  } else if (fps > 58 && renderScale < 1) {
    renderScale = Math.min(1, renderScale + 0.08);
    applyRenderScale();
    perfHold = 2;
  }
}

// ------------------------------------------------------------------ menu view

let menuAngle = 0;

function updateMenuCamera(dt) {
  menuAngle += dt * 0.05;
  camera.position.set(Math.cos(menuAngle) * 31, 13.5, Math.sin(menuAngle) * 31);
  camera.lookAt(0, 3.2, -7);
  if (Math.abs(camera.fov - 62) > 0.1) {
    camera.fov = 62;
    camera.updateProjectionMatrix();
  }
}

// ------------------------------------------------------------------- main loop

// ---------------------------------------------------------- perf readout
// Add ?perf to the URL, or press F3, to see the frame rate and render scale.
const perfEl = $('perf-readout');
let showPerf = new URLSearchParams(window.location.search).has('perf');
let perfAcc = 0;
let perfCount = 0;

function setPerfVisible(on) {
  showPerf = on;
  if (perfEl) perfEl.classList.toggle('hidden', !on);
}

setPerfVisible(showPerf);

window.addEventListener('keydown', (e) => {
  if (e.code === 'F3') {
    e.preventDefault();
    setPerfVisible(!showPerf);
  }
});

function updatePerfReadout(rawDt) {
  if (!showPerf || !perfEl) return;
  perfAcc += rawDt;
  perfCount += 1;
  if (perfAcc < 0.4) return;
  const fps = perfCount / perfAcc;
  perfAcc = 0;
  perfCount = 0;
  perfEl.textContent = `${fps.toFixed(0)} FPS · ${Math.round(renderScale * 100)}% · ${renderer.info.render.calls} CALLS`;
}

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  adaptRenderScale(rawDt);

  gamepad.poll();

  if (game.state === 'playing' && gamepad.justPressed(9)) pauseGame();
  if (game.state === 'paused' && (gamepad.justPressed(9) || gamepad.justPressed(0))) resumeGame();
  if (game.state === 'menu' && (gamepad.justPressed(0) || gamepad.justPressed(9))) startGame();

  if (game.state === 'playing') {
    game.time += dt;

    player.update(dt);
    weapons.update(dt);
    enemies.update(dt, player, game.time);
    effects.update(dt);

    weapons.setRapidFire(game.time < game.rapidUntil);
    updateWave(dt);

    hud.update(dt, { player, weapons, enemies, game });
  } else if (game.state === 'menu') {
    updateMenuCamera(dt);
  }

  gradePass.uniforms.time.value = performance.now() * 0.001;
  renderer.info.reset();
  composer.render(dt);
  updatePerfReadout(rawDt);
}

// ---------------------------------------------------------------------- boot

updateMenuCamera(0.016);
hud.showScreen('start');
animate();

// Small debug handle for automated checks from the browser console.
window.__game = { game, player, weapons, enemies, world, renderer, perf, startGame, resumeGame };

if (new URLSearchParams(window.location.search).has('autostart')) {
  setTimeout(startGame, 200);
}
