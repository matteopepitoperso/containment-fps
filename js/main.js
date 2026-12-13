import * as THREE from 'three';
import { World } from './world.js';
import { Player } from './player.js';
import { Weapons } from './weapons.js';
import { EnemyManager } from './enemies.js';
import { AudioSystem } from './audio.js';
import { Effects } from './effects.js';
import { HUD } from './hud.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ renderer

const canvas = $('game');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  62,
  window.innerWidth / window.innerHeight,
  0.03,
  320,
);
scene.add(camera);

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
const world = new World(scene);
const player = new Player(camera, world, audio, hud, canvas);
const effects = new Effects(scene);
const weapons = new Weapons(camera, scene, world, effects, audio, hud, player);
const enemies = new EnemyManager(scene, world, audio, effects);

weapons.enemies = enemies;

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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ------------------------------------------------------------------ menu view

let menuAngle = 0;

function updateMenuCamera(dt) {
  menuAngle += dt * 0.05;
  camera.position.set(Math.cos(menuAngle) * 33, 15, Math.sin(menuAngle) * 33);
  camera.lookAt(0, 2.2, 0);
  if (Math.abs(camera.fov - 62) > 0.1) {
    camera.fov = 62;
    camera.updateProjectionMatrix();
  }
}

// ------------------------------------------------------------------- main loop

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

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

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------- boot

updateMenuCamera(0.016);
hud.showScreen('start');
animate();

// Small debug handle for automated checks from the browser console.
window.__game = { game, player, weapons, enemies, world, startGame, resumeGame };

if (new URLSearchParams(window.location.search).has('autostart')) {
  setTimeout(startGame, 200);
}
