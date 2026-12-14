import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _eye = new THREE.Vector3();
const _target = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _head = new THREE.Vector3();
const _handPos = new THREE.Vector3();
const _handQuat = new THREE.Quaternion();
const _handOffset = new THREE.Vector3();

// The official three.js rigged soldier. It is hosted, CORS enabled and has
// Idle, Walk and Run clips built in, so the game needs no local model files.
const SOLDIER_URL = 'https://threejs.org/examples/models/gltf/Soldier.glb';
const SOLDIER_HEIGHT = 1.832;
// The Idle clip crouches a few centimetres below the bind pose, so the base
// scale is lifted a little to keep the standing soldier in the 1.7 m hitbox.
const MODEL_SCALE = (1.78 / SOLDIER_HEIGHT) * 1.05;
const CROSSFADE = 0.2;
const EYE_HEIGHT = 1.68;
const HEAD_RADIUS = 0.2;

const BOT_TYPES = {
  grunt: {
    hp: 100,
    speed: 3.2,
    damage: 7,
    accuracy: 0.52,
    burst: 3,
    burstDelay: 0.12,
    fireDelay: [1.1, 1.9],
    preferred: 14,
    reaction: 0.5,
    tint: 0xffffff,
  },
  rusher: {
    hp: 70,
    speed: 4.6,
    damage: 5,
    accuracy: 0.38,
    burst: 5,
    burstDelay: 0.085,
    fireDelay: [0.75, 1.3],
    preferred: 7,
    reaction: 0.35,
    tint: 0xe8d2b4,
  },
  sniper: {
    hp: 90,
    speed: 2.3,
    damage: 22,
    accuracy: 0.7,
    burst: 1,
    burstDelay: 0.2,
    fireDelay: [2.4, 3.6],
    preferred: 26,
    reaction: 0.8,
    tint: 0xcddbe6,
  },
};

function randRange([a, b]) {
  return a + Math.random() * (b - a);
}

// The sun shadow map now follows the animated bots, but a soft contact patch
// still grounds the feet and reads well in the shade.
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grd.addColorStop(0.35, 'rgba(0, 0, 0, 0.3)');
  grd.addColorStop(0.7, 'rgba(0, 0, 0, 0.09)');
  grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const BLOB_GEO = new THREE.PlaneGeometry(1.0, 1.25);
const BLOB_MAT = new THREE.MeshBasicMaterial({
  map: blobTexture(),
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

// A compact rifle prop for the hosted rig, which ships unarmed. The barrel
// runs along -Z, the group's forward, and the grip sits at the origin.
function rifleGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    parts.push(g);
  };
  const tube = (r, len, x, y, z) => {
    const g = new THREE.CylinderGeometry(r, r, len, 8);
    g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    parts.push(g);
  };

  box(0.055, 0.09, 0.26, 0, 0.08, -0.02);
  box(0.03, 0.018, 0.26, 0, 0.13, -0.04);
  box(0.05, 0.055, 0.22, 0, 0.075, -0.27);
  box(0.03, 0.02, 0.16, 0, 0.108, -0.27);
  tube(0.011, 0.38, 0, 0.086, -0.44);
  tube(0.017, 0.055, 0, 0.086, -0.62);
  box(0.05, 0.075, 0.2, 0, 0.07, 0.19);
  box(0.058, 0.11, 0.022, 0, 0.06, 0.295);
  box(0.04, 0.095, 0.05, 0, -0.02, 0.005, -0.28);
  box(0.042, 0.12, 0.065, 0, 0.0, -0.09, 0.18);
  box(0.014, 0.025, 0.06, 0, 0.035, 0.005);
  box(0.035, 0.032, 0.085, 0, 0.155, 0.0);
  tube(0.014, 0.022, 0, 0.155, -0.047);
  box(0.025, 0.08, 0.025, 0, 0.045, -0.34);

  const geometry = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  geometry.computeBoundingSphere();
  return geometry;
}

const RIFLE_GEO = rifleGeometry();
const RIFLE_MAT = new THREE.MeshStandardMaterial({
  color: 0x202422,
  metalness: 0.72,
  roughness: 0.34,
});

class Enemy {
  constructor(manager, typeKey, wave, position) {
    this.manager = manager;
    this.world = manager.world;
    this.audio = manager.audio;
    this.effects = manager.effects;
    this.typeKey = typeKey;
    this.type = BOT_TYPES[typeKey];
    this.wave = wave;

    this.maxHp = Math.round(this.type.hp + (wave - 1) * 11);
    this.hp = this.maxHp;
    this.position = position.clone();
    this.vy = 0;
    this.yaw = Math.random() * Math.PI * 2;
    this.targetYaw = this.yaw;
    this.speed = this.type.speed * (0.92 + Math.random() * 0.18);

    this.dead = false;
    this.removed = false;
    this.deathTimer = 0;
    this._fading = false;

    this.state = 'patrol';
    this.alerted = false;
    this.wasAlerted = false;
    this.hasLOS = false;
    this.losTimer = Math.random() * 0.25;
    this.reaction = this.type.reaction * (0.75 + Math.random() * 0.6);
    this.revealUntil = 0;
    this.time = 0;

    this.fireCooldown = 0.9 + Math.random() * 0.9;
    this.burstLeft = 0;
    this.burstTimer = 0;

    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = 1 + Math.random() * 2;

    this.waypoint = null;
    this.waypointPause = Math.random() * 1.5;
    this.lastSeen = new THREE.Vector3(position.x, 0, position.z);
    this.coverPos = null;
    this.coverTimer = 0;
    this.wantsCover = false;
    this.peeking = false;
    this.peekTimer = 0;
    this.duck = 0;
    this.duckTarget = 0;

    this.distance = 999;
    this.flash = 0;

    this._moveX = 0;
    this._moveZ = 0;
    this._speed = 0;

    // human motion: weight, staggering and recoil reaction
    this.velX = 0;
    this.velZ = 0;
    this.moveSpeed = 0;
    this.stepPhase = 0;
    this.turnRate = 4.2 + Math.random() * 3.6;
    this.lean = 0;
    this.flinch = 0;
    this.stagger = 0;
    this.knockYaw = 0;
    this.gunKick = 0;
    this.scaleJitter = 0.96 + Math.random() * 0.07;
    this.deathDir = Math.floor(Math.random() * 4);
    this.deathSpin = (Math.random() - 0.5) * 0.8;

    // skeletal model, animation and hit parts
    this.model = null;
    this.mixer = null;
    this.actions = {};
    this.activeAction = null;
    this.animationName = '';
    this.handBone = null;
    this.headBone = null;
    this.gun = null;
    this.muzzle = null;
    this.gunMat = null;
    this._mats = [];
    this._flashMats = [];
    this._hitParts = [];
    this._hitRegistered = false;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this.group.scale.setScalar(this.scaleJitter);
    if (manager.ready) this.attachModel();
  }

  // Clone the single loaded GLTF scene per enemy. SkeletonUtils keeps each
  // skeleton independent, so every bot can run a different clip at a
  // different time without sharing bones.
  attachModel() {
    if (this.model || !this.manager.soldier) return;

    const model = SkeletonUtils.clone(this.manager.soldier);
    model.scale.multiplyScalar(MODEL_SCALE);
    this.model = model;

    const tint = new THREE.Color(this.type.tint);
    tint.offsetHSL(0, 0, (Math.random() - 0.5) * 0.04);

    model.traverse((o) => {
      if (!o.isMesh) return;

      const isVisor = o.name.toLowerCase().includes('visor');
      const source = Array.isArray(o.material) ? o.material : [o.material];
      const materials = source.map((src) => {
        const m = src.clone();
        m.envMapIntensity = 1.2;
        if (isVisor) {
          // the faceplate is polished metal behind glass
          m.metalness = 0.88;
          m.roughness = 0.16;
        } else {
          // armour plates read as worn metal, not painted plastic
          m.metalness = 0.34;
          m.roughness = 0.5;
          m.color.multiply(tint);
        }
        m.emissive.set(0xff2a14);
        m.emissiveIntensity = 0;
        return m;
      });

      o.material = Array.isArray(o.material) ? materials : materials[0];
      o.castShadow = true;
      o.receiveShadow = true;
      o.userData.enemy = this;
      o.userData.part = isVisor ? 'head' : 'body';
      this._hitParts.push(o);
      this._mats.push(...materials);
      this._flashMats.push(...materials);
    });

    this.group.add(model);
    this.handBone = model.getObjectByName('mixamorigRightHand');
    this.headBone = model.getObjectByName('mixamorigHead');

    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of this.manager.animations) {
      if (clip.name === 'TPose') continue;
      this.actions[clip.name] = this.mixer.clipAction(clip);
    }
    const idle = this.actions.Idle || Object.values(this.actions)[0];
    if (idle) {
      idle.reset().play();
      this.activeAction = idle;
      this.animationName = idle.getClip().name;
    }

    // the rifle is a child of the bot group, so it inherits yaw and the death
    // fall, while its own pose is placed at the right palm every frame
    this.gunMat = RIFLE_MAT.clone();
    this.gunMat.envMapIntensity = 1.2;
    const gun = new THREE.Group();
    const gunMesh = new THREE.Mesh(RIFLE_GEO, this.gunMat);
    gunMesh.castShadow = true;
    gunMesh.receiveShadow = true;
    gun.add(gunMesh);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.086, -0.64);
    gun.add(this.muzzle);
    this.group.add(gun);
    this.gun = gun;
    this._mats.push(this.gunMat);

    if (this.activeAction) this.mixer.update(0);
    this._updateRifle();
    this.registerHitMeshes(this.manager.hitMeshes);
  }

  registerHitMeshes(list) {
    if (!this._hitParts.length || this._hitRegistered) return;
    this._hitRegistered = true;
    for (const m of this._hitParts) list.push(m);
  }

  // The body is one skinned mesh, so a helmet hit is checked against the head
  // bone. The visor mesh is tagged directly in attachModel().
  isHeadshot(point) {
    if (!this.headBone || this.dead) return false;
    this.headBone.getWorldPosition(_head);
    const dx = point.x - _head.x;
    const dz = point.z - _head.z;
    // head bone sits at the neck, so only points from the jaw upwards count
    return (
      point.y >= _head.y - 0.05 &&
      point.y <= _head.y + 0.32 &&
      dx * dx + dz * dz <= HEAD_RADIUS * HEAD_RADIUS
    );
  }

  takeHit(damage, headshot) {
    if (this.dead) return false;
    this.hp -= damage;
    this.flash = 1;
    this.flinch = Math.min(1, this.flinch + 0.55 + damage * 0.02);
    this.stagger = Math.min(0.5, this.stagger + 0.1 + damage * 0.004);
    this.knockYaw = (Math.random() - 0.5) * 0.5;
    this.alerted = true;
    this.wasAlerted = true;

    const player = this.manager.player;
    if (player) this.lastSeen.set(player.position.x, 0, player.position.z);

    if (this.state === 'patrol') {
      this.state = 'engage';
      this.reaction = Math.min(this.reaction, 0.25);
    }
    if (this.hp < this.maxHp * 0.35 && this.typeKey !== 'rusher') this.wantsCover = true;

    if (this.hp <= 0) {
      this.dead = true;
      this.deathTimer = 0;
      this.audio.enemyDown?.(this.distance);
      this.manager.forget(this);
      this.manager.onKill?.(this, headshot);
      return true;
    }
    return false;
  }

  update(dt, player, time) {
    if (this.dead) {
      this._updateDeath(dt);
      return;
    }

    this.time = time;
    this.flash = Math.max(0, this.flash - dt * 4.5);
    for (const m of this._flashMats) m.emissiveIntensity = this.flash * 1.2;

    this.flinch = Math.max(0, this.flinch - dt * 3.2);
    this.stagger = Math.max(0, this.stagger - dt);
    this.gunKick = Math.max(0, this.gunKick - dt * 8);

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    this.distance = dist;
    this.reaction = Math.max(0, this.reaction - dt);

    // ---- perception (staggered raycasts)
    this.losTimer -= dt;
    if (this.losTimer <= 0) {
      this.losTimer = 0.2 + Math.random() * 0.18;
      _eye.set(this.position.x, this.position.y + EYE_HEIGHT - this.duck * 0.35, this.position.z);
      _target.copy(player.camera.position);
      this.hasLOS = !player.dead && dist < 60 && this.world.lineOfSight(_eye, _target);

      if (this.hasLOS) {
        if (!this.wasAlerted) {
          this.reaction = Math.max(this.reaction, this.type.reaction);
          this.wasAlerted = true;
        }
        this.alerted = true;
        this.lastSeen.set(player.position.x, 0, player.position.z);
        this.revealUntil = time + 2.4;
      }
    }

    if (player.dead) this.alerted = false;
    if (this.alerted && this.state === 'patrol') this.state = 'engage';

    this._moveX = 0;
    this._moveZ = 0;
    this._speed = 0;

    if (this.state !== 'cover') this.duckTarget = 0;

    if (this.state === 'patrol') this._patrol(dt);
    else if (this.state === 'cover') this._cover(dt, player, dx, dz, dist);
    else this._engage(dt, player, dx, dz, dist);

    this._physics(dt);
    this._animateModel(dt);
  }

  _patrol(dt) {
    if (!this.waypoint) {
      const points = this.world.patrolPoints;
      if (points.length) this.waypoint = points[Math.floor(Math.random() * points.length)];
    }

    if (this.waypointPause > 0) {
      this.waypointPause -= dt;
      return;
    }

    if (!this.waypoint) return;
    const wx = this.waypoint.x - this.position.x;
    const wz = this.waypoint.z - this.position.z;
    const wd = Math.hypot(wx, wz);

    if (wd < 1.4) {
      this.waypoint = null;
      this.waypointPause = 0.7 + Math.random() * 1.4;
      return;
    }

    this._moveX = wx / wd;
    this._moveZ = wz / wd;
    this._speed = this.speed * 0.55;
    this.targetYaw = Math.atan2(-this._moveX, -this._moveZ);
  }

  _engage(dt, player, dx, dz, dist) {
    if (this.wantsCover && this.coverTimer <= 0) {
      const spot = this.world.findCover(this.position, player.position);
      this.wantsCover = false;
      if (spot) {
        this.coverPos = spot;
        this.state = 'cover';
        this.coverTimer = 4.5;
        this.burstLeft = 0;
        this.peeking = false;
        this.peekTimer = 0.7 + Math.random() * 0.5;
        return;
      }
    }

    if (this.hasLOS) {
      const wantYaw = Math.atan2(-dx, -dz);
      this.targetYaw = wantYaw;
      this.strafeTimer -= dt;
      if (this.strafeTimer <= 0) {
        this.strafeTimer = 1.2 + Math.random() * 1.9;
        this.strafeDir *= -1;
      }

      const nx = dx / (dist || 1);
      const nz = dz / (dist || 1);
      let approach = 0;
      if (dist > this.type.preferred + 4) approach = 1;
      else if (dist < this.type.preferred - 4) approach = -1;

      this._moveX = nx * approach + -nz * this.strafeDir * 0.85;
      this._moveZ = nz * approach + nx * this.strafeDir * 0.85;
      const len = Math.hypot(this._moveX, this._moveZ) || 1;
      this._moveX /= len;
      this._moveZ /= len;
      this._speed = this.speed;

      if (this.reaction <= 0 && !player.dead) this._tickFire(dt, player);
    } else {
      const lx = this.lastSeen.x - this.position.x;
      const lz = this.lastSeen.z - this.position.z;
      const ld = Math.hypot(lx, lz);
      if (ld > 2.2) {
        this._moveX = lx / ld;
        this._moveZ = lz / ld;
        this._speed = this.speed;
        this.targetYaw = Math.atan2(-this._moveX, -this._moveZ);
      }
      this.burstLeft = 0;
    }
  }

  _cover(dt, player, dx, dz, dist) {
    this.coverTimer -= dt;

    let inPosition = true;
    if (this.coverPos) {
      const cx = this.coverPos.x - this.position.x;
      const cz = this.coverPos.z - this.position.z;
      const cd = Math.hypot(cx, cz);
      if (cd > 0.85) {
        inPosition = false;
        this._moveX = cx / cd;
        this._moveZ = cz / cd;
        this._speed = this.speed * 1.15 * (1 - this.duck * 0.5);
        this.targetYaw = Math.atan2(-this._moveX, -this._moveZ);
      } else if (this.hasLOS) {
        this.targetYaw = Math.atan2(-dx, -dz);
      }
    }

    // in position the bot ducks behind the wall, then pops up to fire a burst
    if (inPosition) {
      this.peekTimer -= dt;
      if (this.peekTimer <= 0) {
        this.peeking = !this.peeking;
        this.peekTimer = this.peeking
          ? 1.0 + Math.random() * 0.7
          : 0.8 + Math.random() * 0.7;
        if (!this.peeking) this.burstLeft = 0;
      }
      this.duckTarget = this.peeking ? 0.1 : 1;
      // the weapon still cycles in cover, so the bot is ready when it pops up
      if (!this.peeking && this.burstLeft <= 0) this.fireCooldown -= dt;
    } else {
      this.duckTarget = 0.15;
    }

    if (
      this.peeking &&
      this.hasLOS &&
      dist < 45 &&
      this.reaction <= 0 &&
      !player.dead
    ) {
      this._tickFire(dt, player);
    }

    if (this.coverTimer <= 0 || dist < 7) {
      this.state = 'engage';
      this.coverPos = null;
      this.burstLeft = 0;
      this.duckTarget = 0;
      this.fireCooldown = 0.4 + Math.random() * 0.6;
    }
  }

  _tickFire(dt, player) {
    if (this.burstLeft > 0) {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this._shoot(player);
        this.burstLeft -= 1;
        this.burstTimer = this.type.burstDelay;
        if (this.burstLeft <= 0) {
          this.fireCooldown = randRange(this.type.fireDelay) * (0.85 + Math.random() * 0.4);
        }
      }
    } else {
      this.fireCooldown -= dt;
      if (this.fireCooldown <= 0) {
        this.burstLeft = this.type.burst;
        this.burstTimer = 0;
      }
    }
  }

  _shoot(player) {
    const dist = this.distance;
    this.audio.enemyShot(dist);
    this.gunKick = 1;
    this.flinch = Math.max(this.flinch, 0.18);
    this.revealUntil = this.time + 2.6;

    const chance = Math.min(
      0.9,
      this.type.accuracy * (dist < 18 ? 1 : dist < 35 ? 0.78 : 0.55) *
        (player.crouch > 0.5 ? 0.82 : 1),
    );
    const hit = Math.random() < chance;

    if (this.muzzle) this.muzzle.getWorldPosition(_muzzle);
    else if (this.handBone) {
      this.handBone.getWorldPosition(_muzzle);
      _muzzle.y += 0.04;
    } else {
      _muzzle.set(this.position.x, this.position.y + 1.38, this.position.z);
    }

    _aim.set(
      player.camera.position.x,
      player.camera.position.y - 0.12,
      player.camera.position.z,
    );

    if (!hit) {
      _aim.x += (Math.random() - 0.5) * 2.4;
      _aim.y += (Math.random() - 0.35) * 1.8;
      _aim.z += (Math.random() - 0.5) * 2.4;
    }

    this.effects.tracer(_muzzle, _aim, 0xff7a4d, 0.075);

    // if the round passes near the operator's head, add the snap of the miss
    if (!hit && !player.dead) {
      const ax = _aim.x - _muzzle.x;
      const ay = _aim.y - _muzzle.y;
      const az = _aim.z - _muzzle.z;
      const len2 = ax * ax + ay * ay + az * az || 1;
      const px = player.camera.position.x - _muzzle.x;
      const py = player.camera.position.y - _muzzle.y;
      const pz = player.camera.position.z - _muzzle.z;
      const along = THREE.MathUtils.clamp(
        (px * ax + py * ay + pz * az) / len2,
        0,
        1,
      );
      const miss = Math.hypot(px - ax * along, py - ay * along, pz - az * along);
      if (miss < 3) this.audio.whizz(miss, dist);
      if (miss < 1.8) player.suppress?.(miss);
    }

    if (hit && !player.dead) {
      const damage = this.type.damage * (1 + this.wave * 0.03) * (dist > 35 ? 0.7 : 1);
      player.damage(damage, this.position);
    }
  }

  _physics(dt) {
    const diff = Math.atan2(
      Math.sin(this.targetYaw - this.yaw),
      Math.cos(this.targetYaw - this.yaw),
    );
    // uneven, weighted turning instead of snapping to the angle
    const turn = this.turnRate * (this.stagger > 0 ? 0.45 : 1);
    const turnStep = THREE.MathUtils.clamp(diff, -turn * dt, turn * dt);
    this.yaw += turnStep + this.knockYaw * dt;
    this.knockYaw *= Math.max(0, 1 - dt * 5);
    const leanTarget = THREE.MathUtils.clamp(
      (turnStep / Math.max(dt, 0.0001)) * 0.02,
      -0.14,
      0.14,
    );
    this.lean += (leanTarget - this.lean) * Math.min(1, dt * 5);

    // ease in and out of a walk instead of starting and stopping instantly
    const wantedX = this._moveX * this._speed;
    const wantedZ = this._moveZ * this._speed;
    const accel = this._speed > 0 ? 11 : 9;
    this.velX += (wantedX - this.velX) * Math.min(1, dt * accel);
    this.velZ += (wantedZ - this.velZ) * Math.min(1, dt * accel);
    this.moveSpeed = Math.hypot(this.velX, this.velZ);
    if (this.moveSpeed > 0.02) {
      this.world.moveCircle(
        this.position,
        this.velX * dt,
        this.velZ * dt,
        0.42,
        this.position.y + 0.15,
        this.position.y + 1.7,
      );
    }

    const support = this.world.supportHeightAt(this.position.x, this.position.z, this.position.y + 0.35);
    if (this.position.y > support + 0.02) {
      this.vy -= 22 * dt;
      this.position.y += this.vy * dt;
      if (this.position.y < support) {
        this.position.y = support;
        this.vy = 0;
      }
    } else {
      this.position.y = support;
      this.vy = 0;
    }

    this.duck += (this.duckTarget - this.duck) * Math.min(1, dt * 6);

    this.group.position.copy(this.position);
    // the clip has no crouch, so the cover pose sinks and tips forward
    this.group.position.y -= this.duck * 0.24 + this.flinch * 0.015;
    this.group.rotation.set(this.flinch * 0.1 + this.duck * 0.12, this.yaw, this.lean, 'YXZ');

    if (this.blob) {
      this.blob.position.set(
        this.position.x,
        this.position.y + 0.022,
        this.position.z,
      );
      this.blob.rotation.z = -this.yaw;
      const bs = 1 - this.duck * 0.12;
      this.blob.scale.set(bs, bs, 1);
    }
  }

  // Pick Idle, Walk or Run from the actual ground speed every frame. The
  // previous clip fades out while the new one fades in, both over 0.2 s.
  _animateModel(dt) {
    if (!this.mixer) return;

    const speed = this.moveSpeed || 0;
    let name = 'Idle';
    if (speed > 0.15) name = speed > 2.7 ? 'Run' : 'Walk';

    if (name !== this.animationName) this._playAnimation(name);

    const action = this.activeAction;
    if (action) {
      if (this.animationName === 'Run') {
        action.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 4.2, 0.65, 1.35));
      } else if (this.animationName === 'Walk') {
        action.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 1.8, 0.6, 1.45));
      } else {
        action.setEffectiveTimeScale(1);
      }
    }
    this.mixer.update(dt);
    this._updateRifle();

    if (speed > 0.15) {
      this.stepPhase += dt * speed * 2.2;
      if (this.stepPhase > Math.PI) {
        this.stepPhase -= Math.PI;
        if (this.distance < 14) this.audio.botStep?.(this.distance);
      }
    }
  }

  // place the rifle grip at the animated right palm, but keep the barrel
  // pointing where the body faces so the hip-fire tracers leave the muzzle
  _updateRifle() {
    if (!this.gun || !this.handBone) return;
    this.handBone.getWorldPosition(_handPos);
    this.handBone.getWorldQuaternion(_handQuat);
    _handOffset.set(0, 0.055, 0).applyQuaternion(_handQuat);
    _handPos.add(_handOffset);
    this.group.worldToLocal(_handPos);
    this.gun.position.set(
      _handPos.x,
      _handPos.y,
      _handPos.z + this.gunKick * 0.04,
    );
    this.gun.rotation.set(this.gunKick * 0.08, 0, 0);
  }

  _playAnimation(name) {
    const next = this.actions[name];
    if (!next || next === this.activeAction) return;

    const prev = this.activeAction;
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.fadeIn(CROSSFADE).play();
    if (prev) prev.fadeOut(CROSSFADE);

    this.activeAction = next;
    this.animationName = name;
  }

  _updateDeath(dt) {
    this.deathTimer += dt;
    const t = Math.min(1, this.deathTimer / 0.8);
    const fall = 1 - (1 - t) ** 3;

    // the animation is frozen on the last pose; the whole rig tips over the
    // feet and settles on the ground
    this.group.rotation.set(0, this.yaw, 0, 'YXZ');
    if (this.deathDir === 0) this.group.rotation.x = fall * 1.5;
    else if (this.deathDir === 1) this.group.rotation.x = -fall * 1.45;
    else this.group.rotation.z = (this.deathDir === 2 ? 1 : -1) * fall * 1.45;
    this.group.rotation.z += this.deathSpin * fall * 0.25;
    this.group.position.set(
      this.position.x,
      this.position.y + fall * 0.14,
      this.position.z,
    );

    if (this.deathTimer > 3.2) {
      if (!this._fading) {
        this._fading = true;
        for (const m of this._mats) {
          m.transparent = true;
          m.depthWrite = false;
          m.needsUpdate = true;
        }
      }
      const k = Math.max(0, 1 - (this.deathTimer - 3.2) / 0.9);
      for (const m of this._mats) m.opacity = k;
      if (this.blob) this.blob.scale.setScalar(Math.max(0.05, k));
      if (k <= 0) this.removed = true;
    }
  }

  dispose() {
    for (const m of this._mats) m.dispose();
    this._mats.length = 0;
    this._flashMats.length = 0;
    this._hitParts.length = 0;
  }
}

export class EnemyManager {
  constructor(scene, world, audio, effects) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;
    this.effects = effects;
    this.enemies = [];
    this.hitMeshes = [];
    this.onKill = null;
    this.revealUntil = 0;
    this.time = 0;
    this.player = null;

    this.soldier = null;
    this.animations = [];
    this.ready = false;
    this.modelError = null;
    this._loadAttempts = 0;
    this._loadSoldier();
  }

  _loadSoldier() {
    new GLTFLoader().load(
      SOLDIER_URL,
      (gltf) => {
        this.soldier = gltf.scene;
        this.animations = gltf.animations;
        this.ready = true;
        for (const enemy of this.enemies) enemy.attachModel();
      },
      undefined,
      (error) => {
        if (this._loadAttempts < 2) {
          this._loadAttempts += 1;
          setTimeout(() => this._loadSoldier(), 2500);
          return;
        }
        this.modelError = error;
        console.error('Containment: the hosted soldier model failed to load', error);
      },
    );
  }

  get aliveCount() {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n += 1;
    return n;
  }

  spawn(type, wave, position) {
    if (!this.ready) return null;

    const enemy = new Enemy(this, type, wave, position);
    this.enemies.push(enemy);
    this.scene.add(enemy.group);

    const blob = new THREE.Mesh(BLOB_GEO, BLOB_MAT);
    blob.rotation.x = -Math.PI / 2;
    blob.renderOrder = 1;
    blob.position.set(position.x, position.y + 0.022, position.z);
    enemy.blob = blob;
    this.scene.add(blob);

    enemy.registerHitMeshes(this.hitMeshes);
    return enemy;
  }

  forget(enemy) {
    this.hitMeshes = this.hitMeshes.filter((m) => m.userData.enemy !== enemy);
  }

  reveal(until) {
    this.revealUntil = Math.max(this.revealUntil, until);
  }

  isRevealed(enemy) {
    return (
      this.time < this.revealUntil ||
      this.time < enemy.revealUntil ||
      (this.player && enemy.position.distanceTo(this.player.position) < 16)
    );
  }

  update(dt, player, time) {
    this.time = time;
    this.player = player;

    for (const enemy of this.enemies) enemy.update(dt, player, time);

    // gentle bot separation
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j];
        if (b.dead) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < 1.44) {
          const d = Math.sqrt(d2);
          const push = (1.2 - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.position.x -= nx * push;
          a.position.z -= nz * push;
          b.position.x += nx * push;
          b.position.z += nz * push;
          a.group.position.x = a.position.x;
          a.group.position.z = a.position.z;
          b.group.position.x = b.position.x;
          b.group.position.z = b.position.z;
        }
      }
    }

    this.enemies = this.enemies.filter((e) => {
      if (!e.removed) return true;
      this.scene.remove(e.group);
      if (e.blob) this.scene.remove(e.blob);
      e.dispose();
      return false;
    });
  }

  clear() {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      if (e.blob) this.scene.remove(e.blob);
      e.dispose();
    }
    this.enemies = [];
    this.hitMeshes = [];
    this.revealUntil = 0;
  }
}
