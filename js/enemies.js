import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _eye = new THREE.Vector3();
const _target = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _aim = new THREE.Vector3();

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
    body: 0x4c584f,
    vest: 0x647466,
    helmet: 0x3a433d,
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
    body: 0x5c4a46,
    vest: 0x76524e,
    helmet: 0x453633,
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
    body: 0x4b5a60,
    vest: 0x5c7077,
    helmet: 0x39474c,
  },
};

function randRange([a, b]) {
  return a + Math.random() * (b - a);
}

// The sun shadow map is static now, so each bot gets a cheap contact shadow.
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
  grd.addColorStop(0.45, 'rgba(0, 0, 0, 0.32)');
  grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const BLOB_GEO = new THREE.PlaneGeometry(1.1, 1.3);
const BLOB_MAT = new THREE.MeshBasicMaterial({
  map: blobTexture(),
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

function part(parent, w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function rounded(parent, w, h, d, mat, x, y, z, r = 0.02) {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) * 0.45)),
    mat,
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function capsule(parent, radius, length, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addBotCylinder(parent, radius, length, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// Bake the static meshes of one parent into one mesh per material. Siblings
// never move relative to each other, so the pose is safe to freeze.
function mergeStaticMeshes(parent) {
  const buckets = new Map();
  const sources = [];

  for (const child of [...parent.children]) {
    if (!child.isMesh || child.isSkinnedMesh) continue;
    const key = child.material.uuid;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: child.material, meshes: [] };
      buckets.set(key, bucket);
    }
    bucket.meshes.push(child);
    sources.push(child);
  }

  const kept = [];
  for (const bucket of buckets.values()) {
    const meshes = bucket.meshes;
    if (meshes.length === 1) {
      kept.push(meshes[0]);
      continue;
    }

    const geos = [];
    for (const mesh of meshes) {
      mesh.updateMatrix();
      let geo = mesh.geometry.clone();
      // boxes are indexed, rounded boxes are not, so flatten everything first
      if (geo.index) {
        const flat = geo.toNonIndexed();
        geo.dispose();
        geo = flat;
      }
      for (const name of Object.keys(geo.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
      }
      geo.clearGroups();
      geo.applyMatrix4(mesh.matrix);
      geos.push(geo);
    }

    const geometry = mergeGeometries(geos, false);
    for (const geo of geos) geo.dispose();
    if (!geometry) {
      kept.push(...meshes);
      continue;
    }

    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, bucket.material);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    parent.add(mesh);
    kept.push(mesh);
  }

  for (const mesh of sources) {
    if (kept.includes(mesh)) continue;
    parent.remove(mesh);
  }
  return kept;
}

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
    this.muzzleTimer = 0;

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

    this.animTime = Math.random() * 10;
    this.distance = 999;
    this.flash = 0;

    this._moveX = 0;
    this._moveZ = 0;
    this._speed = 0;

    // human motion: weight, staggering, aim lag and idle fidgets
    this.velX = 0;
    this.velZ = 0;
    this.moveSpeed = 0;
    this.gait = Math.random() * Math.PI * 2;
    this.gaitAmp = 0;
    this.stepPhase = 0;
    this.turnRate = 4.2 + Math.random() * 3.6;
    this.lean = 0;
    this.flinch = 0;
    this.stagger = 0;
    this.knockYaw = 0;
    this.aimOffset = 0;
    this.gunKick = 0;
    this.lookYaw = 0;
    this.lookTarget = 0;
    this.lookTimer = 1 + Math.random() * 3;
    this.scaleJitter = 0.94 + Math.random() * 0.1;
    this.deathDir = Math.floor(Math.random() * 4);
    this.deathSpin = (Math.random() - 0.5) * 0.8;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this.group.scale.setScalar(this.scaleJitter);
    this._build();
    this.group.traverse((o) => {
      if (o.isMesh) o.castShadow = false;
    });
  }

  _build() {
    const t = this.type;
    // every bot wears a slightly different tone of the same kit
    const tint = (hex, dl = 0.09, ds = 0.14) =>
      new THREE.Color(hex).offsetHSL(
        (Math.random() - 0.5) * 0.06,
        (Math.random() - 0.5) * ds,
        (Math.random() - 0.5) * dl,
      );
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: tint(t.body),
      roughness: 0.8,
      metalness: 0.15,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.vestMat = new THREE.MeshStandardMaterial({
      color: tint(t.vest),
      roughness: 0.85,
      metalness: 0.05,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.helmetMat = new THREE.MeshStandardMaterial({
      color: tint(t.helmet, 0.07, 0.1),
      roughness: 0.65,
      metalness: 0.3,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: 0x0c0f10,
      emissive: 0xff5b26,
      emissiveIntensity: 0.32,
      roughness: 0.35,
      metalness: 0.4,
    });
    this.gunMat = new THREE.MeshStandardMaterial({ color: 0x171b1b, roughness: 0.45, metalness: 0.65 });
    this.gearMat = new THREE.MeshStandardMaterial({
      color: 0x2b322b,
      roughness: 0.86,
      metalness: 0.1,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.clothMat = new THREE.MeshStandardMaterial({
      color: 0x24221e,
      roughness: 0.95,
      metalness: 0.02,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.gloveMat = new THREE.MeshStandardMaterial({
      color: 0x1d201b,
      roughness: 0.9,
      metalness: 0.03,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: 0x151612,
      roughness: 0.92,
      metalness: 0.04,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });

    this._mats = [
      this.bodyMat,
      this.vestMat,
      this.helmetMat,
      this.visorMat,
      this.gunMat,
      this.gearMat,
      this.clothMat,
      this.gloveMat,
      this.bootMat,
    ];
    // the visor keeps a faint glow; only the cloth and armour flash on a hit
    this._flashMats = this._mats.filter((m) => m !== this.visorMat);
    this.visorMat.emissiveIntensity = 0.32;

    const g = this.group;
    this._hitParts = [];
    const bodyParts = [];
    const headParts = [];

    // rounded torso with plate carrier
    const torso = capsule(g, 0.27, 0.3, this.bodyMat, 0, 1.29, 0);
    torso.scale.z = 0.68;
    const vest = rounded(g, 0.54, 0.44, 0.36, this.vestMat, 0, 1.32, 0.005, 0.06);
    const plate = rounded(g, 0.34, 0.3, 0.05, this.gearMat, 0, 1.33, -0.19, 0.02);
    const pouches = [];
    for (const px of [-0.16, 0, 0.16]) {
      pouches.push(rounded(g, 0.12, 0.13, 0.09, this.gearMat, px, 1.15, -0.2, 0.02));
    }
    const pelvis = rounded(g, 0.4, 0.22, 0.3, this.bodyMat, 0, 0.89, 0, 0.05);
    const belt = part(g, 0.46, 0.09, 0.33, this.gearMat, 0, 0.99, 0);
    const hipPouches = [
      part(g, 0.1, 0.14, 0.12, this.gearMat, -0.2, 0.94, -0.14),
      part(g, 0.1, 0.14, 0.12, this.gearMat, 0.2, 0.94, -0.14),
    ];

    const backpack = rounded(g, 0.36, 0.42, 0.21, this.gearMat, 0, 1.31, 0.25, 0.05);
    const radio = rounded(g, 0.1, 0.17, 0.08, this.clothMat, 0.14, 1.42, 0.34, 0.02);
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.34, 5),
      this.gunMat,
    );
    antenna.position.set(0.14, 1.64, 0.34);
    g.add(antenna);

    // head, helmet and goggles on a neck that can turn
    const neck = capsule(g, 0.075, 0.08, this.clothMat, 0, 1.62, 0);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.62, 0);
    g.add(headGroup);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), this.clothMat);
    head.position.set(0, 0.11, 0);
    head.castShadow = true;
    headGroup.add(head);
    const wrap = rounded(headGroup, 0.245, 0.15, 0.235, this.clothMat, 0, 0.03, -0.015, 0.05);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.helmetMat,
    );
    helmet.position.set(0, 0.13, 0);
    helmet.castShadow = true;
    headGroup.add(helmet);
    const helmetRailL = part(headGroup, 0.025, 0.035, 0.17, this.gearMat, -0.18, 0.13, 0);
    const helmetRailR = part(headGroup, 0.025, 0.035, 0.17, this.gearMat, 0.18, 0.13, 0);
    const nvgMount = rounded(headGroup, 0.06, 0.05, 0.05, this.gearMat, 0, 0.17, -0.19, 0.012);
    const goggles = rounded(headGroup, 0.25, 0.085, 0.055, this.gearMat, 0, 0.085, -0.175, 0.02);
    const visor = rounded(headGroup, 0.19, 0.05, 0.04, this.visorMat, 0, 0.08, -0.2, 0.014);
    const visorFrame = part(headGroup, 0.255, 0.022, 0.03, this.gearMat, 0, 0.118, -0.18);

    // shoulders and posed arms
    const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), this.vestMat);
    shoulderL.position.set(-0.31, 1.46, 0);
    shoulderL.castShadow = true;
    g.add(shoulderL);
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 0.31;
    g.add(shoulderR);
    const padL = rounded(g, 0.16, 0.1, 0.21, this.gearMat, -0.34, 1.49, 0, 0.03);
    const padR = rounded(g, 0.16, 0.1, 0.21, this.gearMat, 0.34, 1.49, 0, 0.03);

    const makeArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(0.3 * side, 1.45, 0);
      // elbows out, hands drawn in onto the rifle instead of hanging wide
      arm.rotation.y = (0.7 + Math.random() * 0.09) * side;
      g.add(arm);
      const upper = capsule(arm, 0.075, 0.2, this.bodyMat, 0, -0.14, -0.03);
      upper.rotation.x = 0.28;
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), this.gearMat);
      elbow.position.set(0, -0.27, -0.07);
      elbow.castShadow = true;
      arm.add(elbow);
      const fore = capsule(arm, 0.062, 0.2, this.bodyMat, 0, -0.31, -0.19);
      fore.rotation.x = 1.32;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), this.gloveMat);
      hand.position.set(0, -0.34, -0.33);
      hand.castShadow = true;
      arm.add(hand);
      return { arm, upper, fore, hand };
    };
    const rightArm = makeArm(1);
    const leftArm = makeArm(-1);
    const armL = leftArm.arm;
    const armR = rightArm.arm;
    this.armBaseL = armL.rotation.y;
    this.armBaseR = armR.rotation.y;

    // legs with knee pads and boots
    const makeLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(0.16 * side, 0.9, 0);
      g.add(leg);
      const thigh = capsule(leg, 0.115, 0.24, this.bodyMat, 0, -0.2, 0);
      const knee = rounded(leg, 0.18, 0.15, 0.08, this.gearMat, 0, -0.39, -0.09, 0.025);
      const kneeJoint = new THREE.Group();
      kneeJoint.position.set(0, -0.39, 0);
      leg.add(kneeJoint);
      const shin = capsule(kneeJoint, 0.095, 0.23, this.bodyMat, 0, -0.16, 0);
      const boot = rounded(kneeJoint, 0.18, 0.13, 0.3, this.bootMat, 0, -0.4, -0.05, 0.03);
      return { leg, kneeJoint, thigh, knee, shin, boot };
    };
    const rightLeg = makeLeg(1);
    const leftLeg = makeLeg(-1);
    const legL = leftLeg.leg;
    const legR = rightLeg.leg;

    // rifle
    this.gun = new THREE.Group();
    this.gun.position.set(0.03, 1.16, -0.26);
    g.add(this.gun);
    part(this.gun, 0.055, 0.08, 0.38, this.gunMat, 0, 0, -0.08);
    part(this.gun, 0.045, 0.05, 0.2, this.gunMat, 0, 0, -0.34);
    addBotCylinder(this.gun, 0.012, 0.28, this.gunMat, 0, 0.012, -0.5);
    part(this.gun, 0.035, 0.12, 0.07, this.gunMat, 0, -0.09, 0.03);
    part(this.gun, 0.03, 0.04, 0.1, this.gunMat, 0, 0.06, -0.02);
    part(this.gun, 0.03, 0.05, 0.12, this.gunMat, 0, 0.01, 0.25);

    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.012, -0.65);
    this.gun.add(this.muzzle);

    this.muzzleFlash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.24),
      new THREE.MeshBasicMaterial({
        color: 0xffb060,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.muzzleFlash.visible = false;
    this.muzzle.add(this.muzzleFlash);

    bodyParts.push(
      torso, vest, plate, ...pouches, pelvis, belt, ...hipPouches,
      backpack, radio, neck,
      shoulderL, shoulderR, padL, padR,
      rightArm.upper, rightArm.fore, rightArm.hand,
      leftArm.upper, leftArm.fore, leftArm.hand,
      rightLeg.thigh, rightLeg.knee, rightLeg.shin, rightLeg.boot,
      leftLeg.thigh, leftLeg.knee, leftLeg.shin, leftLeg.boot,
    );
    headParts.push(head, wrap, helmet, helmetRailL, helmetRailR, nvgMount, goggles, visor, visorFrame);
    for (const m of bodyParts) m.userData = { enemy: this, part: 'body' };
    for (const m of headParts) m.userData = { enemy: this, part: 'head' };
    this._hitParts = [...bodyParts, ...headParts];

    this.legL = legL;
    this.legR = legR;
    this.kneeL = leftLeg.kneeJoint;
    this.kneeR = rightLeg.kneeJoint;
    this.armL = armL;
    this.armR = armR;
    this.torso = torso;
    this.headGroup = headGroup;

    this._optimize();
  }

  // One draw per material instead of one per body part.
  _optimize() {
    mergeStaticMeshes(this.gun);

    for (const m of mergeStaticMeshes(this.headGroup)) {
      m.userData = { enemy: this, part: 'head' };
    }

    const limbs = [this.armL, this.armR, this.legL, this.legR, this.kneeL, this.kneeR];
    for (const group of limbs) {
      for (const m of mergeStaticMeshes(group)) {
        m.userData = { enemy: this, part: 'body' };
      }
    }

    for (const m of mergeStaticMeshes(this.group)) {
      m.userData = { enemy: this, part: 'body' };
    }

    // the breathing torso mesh is part of the merged body now
    this.torso = null;

    this._hitParts = [];
    this.group.traverse((o) => {
      if (o.isMesh && o.userData.enemy === this) this._hitParts.push(o);
    });
  }

  registerHitMeshes(list) {
    for (const m of this._hitParts) list.push(m);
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
    for (const m of this._flashMats) m.emissiveIntensity = this.flash * 1.8;

    this.flinch = Math.max(0, this.flinch - dt * 3.2);
    this.stagger = Math.max(0, this.stagger - dt);
    this.gunKick = Math.max(0, this.gunKick - dt * 6);
    this.aimOffset *= Math.max(0, 1 - dt * (this.hasLOS ? 0 : 2.5));

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleFlash.visible = false;
    }

    const dx = player.position.x - this.position.x;
    const dz = player.position.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    this.distance = dist;
    this.reaction = Math.max(0, this.reaction - dt);

    // ---- perception (staggered raycasts)
    this.losTimer -= dt;
    if (this.losTimer <= 0) {
      this.losTimer = 0.2 + Math.random() * 0.18;
      _eye.set(this.position.x, this.position.y + 1.62 - this.duck * 0.3, this.position.z);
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
    this._animate(dt);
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
      this.aimOffset = THREE.MathUtils.clamp(
        Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw)),
        -0.85,
        0.85,
      );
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
      // the gun still cycles in cover, so the bot is ready when it pops up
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
    this.muzzleTimer = 0.055;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    this.revealUntil = this.time + 2.6;

    const chance = Math.min(
      0.9,
      this.type.accuracy * (dist < 18 ? 1 : dist < 35 ? 0.78 : 0.55),
    );
    const hit = Math.random() < chance;

    this.gun.updateWorldMatrix(true, false);
    this.muzzle.getWorldPosition(_muzzle);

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
    const duck = this.duck;

    this.group.position.copy(this.position);
    this.group.position.y -= this.flinch * 0.03 + duck * 0.3;
    // the body tips forward as it goes down behind the wall
    this.group.rotation.set(this.flinch * 0.1 + duck * 0.14, this.yaw, this.lean, 'YXZ');

    if (this.blob) {
      this.blob.position.set(
        this.position.x,
        this.position.y + 0.022,
        this.position.z,
      );
      this.blob.rotation.z = -this.yaw;
    }
  }

  _animate(dt) {
    const speed = this.moveSpeed || 0;
    const moving = speed > 0.12;
    const sprinting = speed > 3.5;
    this.animTime += dt;
    this.gaitAmp += ((moving ? 1 : 0) - this.gaitAmp) * Math.min(1, dt * 5);
    this.gait += dt * (moving ? speed * (sprinting ? 2.9 : 3.3) : 1.15);

    const amp = this.gaitAmp * (sprinting ? 0.9 : 0.62) * (1 - this.duck * 0.7);
    // a crouch folds the thighs forward and the knees back over the walk cycle
    this.legL.rotation.x = Math.sin(this.gait) * amp + this.duck * 0.95;
    this.legR.rotation.x = Math.sin(this.gait + Math.PI) * amp + this.duck * 0.95;
    // the knee folds behind on the back swing, the foot lifts going forward
    this.kneeL.rotation.x = -Math.max(0, -Math.sin(this.gait)) * amp * 1.3 - 0.02 - this.duck * 1.5;
    this.kneeR.rotation.x = -Math.max(0, -Math.sin(this.gait + Math.PI)) * amp * 1.3 - 0.02 - this.duck * 1.5;

    // the free arm swings, the gun arm only bounces
    this.armL.rotation.x = -0.12 + Math.sin(this.gait + Math.PI) * amp * 0.5;
    this.armR.rotation.x = this.gunKick * 0.2 - 0.04;

    if (moving) {
      this.stepPhase += dt * speed * 2.2;
      if (this.stepPhase > Math.PI) {
        this.stepPhase -= Math.PI;
        if (this.distance < 14) this.audio.botStep?.(this.distance);
      }
    }

    // breathing and small weight shifts while standing still
    const idle = 1 - this.gaitAmp;
    if (this.torso) this.torso.position.y = 1.29 + Math.sin(this.animTime * 1.6) * 0.007 * idle;
    const sway = Math.sin(this.animTime * 0.9) * 0.012 * idle;
    this.armL.rotation.z = 0.02 + sway;
    this.armR.rotation.z = -0.02 - sway;

    // the head looks at the player in a fight and wanders when idle
    this.lookTimer -= dt;
    if (this.lookTimer <= 0) {
      this.lookTimer = 1.1 + Math.random() * 3.2;
      this.lookTarget = this.hasLOS && this.alerted
        ? THREE.MathUtils.clamp(this.aimOffset * 0.85, -0.8, 0.8) + (Math.random() - 0.5) * 0.12
        : (Math.random() - 0.5) * 1.1;
    }
    this.lookYaw += (this.lookTarget - this.lookYaw) * Math.min(1, dt * 3.2);
    this.headGroup.rotation.y = THREE.MathUtils.clamp(this.lookYaw, -1, 1);
    this.headGroup.rotation.x = this.flinch * 0.25 + Math.sin(this.animTime * 1.4) * 0.012;
    this.headGroup.rotation.z = this.flinch * 0.1;

    // the rifle lags behind the body and kicks with each shot;
    // the arms follow most of the way so the hands stay on the weapon
    const aimY = THREE.MathUtils.clamp(this.aimOffset, -0.7, 0.7);
    this.gun.rotation.y += (aimY - this.gun.rotation.y) * Math.min(1, dt * 8);
    this.gun.rotation.x = -this.gunKick * 0.28;
    this.gun.position.z = -0.26 + this.gunKick * 0.05;
    this.armR.rotation.y = this.armBaseR + this.gun.rotation.y * 0.65;
    this.armL.rotation.y = this.armBaseL + this.gun.rotation.y * 0.65;

    if (this.muzzleFlash.visible) {
      this.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.4);
    }
  }

  _updateDeath(dt) {
    this.deathTimer += dt;
    const t = Math.min(1, this.deathTimer / 0.7);
    const fall = (1 - (1 - t) ** 2) * (1 + Math.sin(t * Math.PI) * 0.08);

    // the knees give way first, then the body drops one of four ways
    this.kneeL.rotation.x = -fall * 1.15;
    this.kneeR.rotation.x = -fall * 0.85;
    this.legL.rotation.x = fall * 0.3;
    this.legR.rotation.x = -fall * 0.2;
    this.group.rotation.set(0, this.yaw, 0, 'YXZ');
    if (this.deathDir === 0) this.group.rotation.x = fall * 1.5;
    else if (this.deathDir === 1) this.group.rotation.x = -fall * 1.45;
    else this.group.rotation.z = (this.deathDir === 2 ? 1 : -1) * fall * 1.45;
    this.group.rotation.z += this.deathSpin * fall * 0.25;
    this.group.position.y = this.position.y - t * 0.1;

    // limp neck and arms as the body goes down
    this.headGroup.rotation.set(fall * 0.35, this.lookYaw * (1 - t), fall * 0.25);
    this.armL.rotation.x = -fall * 0.9;
    this.armR.rotation.x = -fall * 0.5;
    this.gun.rotation.x = -fall * 0.7;

    if (this.deathTimer > 3.2) {
      if (!this._fading) {
        this._fading = true;
        for (const m of this._mats) {
          m.transparent = true;
          m.depthWrite = false;
        }
      }
      const k = Math.max(0, 1 - (this.deathTimer - 3.2) / 0.9);
      for (const m of this._mats) m.opacity = k;
      if (this.blob) this.blob.scale.setScalar(Math.max(0.05, k));
      if (k <= 0) this.removed = true;
    }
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
  }

  get aliveCount() {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n += 1;
    return n;
  }

  spawn(type, wave, position) {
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
          a.group.position.copy(a.position);
          b.group.position.copy(b.position);
        }
      }
    }

    this.enemies = this.enemies.filter((e) => {
      if (e.removed && e.blob) this.scene.remove(e.blob);
      return !e.removed;
    });
  }

  clear() {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      if (e.blob) this.scene.remove(e.blob);
    }
    this.enemies = [];
    this.hitMeshes = [];
    this.revealUntil = 0;
  }
}
