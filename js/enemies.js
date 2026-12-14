import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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
    this.reaction = this.type.reaction;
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

    this.animTime = Math.random() * 10;
    this.distance = 999;
    this.flash = 0;

    this._moveX = 0;
    this._moveZ = 0;
    this._speed = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.position);
    this._build();
  }

  _build() {
    const t = this.type;
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: t.body,
      roughness: 0.8,
      metalness: 0.15,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.vestMat = new THREE.MeshStandardMaterial({
      color: t.vest,
      roughness: 0.85,
      metalness: 0.05,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.helmetMat = new THREE.MeshStandardMaterial({
      color: t.helmet,
      roughness: 0.65,
      metalness: 0.3,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: 0x0c0f10,
      emissive: 0xff5b26,
      emissiveIntensity: 1.3,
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

    // head, helmet and goggles
    const neck = capsule(g, 0.075, 0.08, this.clothMat, 0, 1.62, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), this.clothMat);
    head.position.set(0, 1.73, 0);
    head.castShadow = true;
    g.add(head);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.helmetMat,
    );
    helmet.position.set(0, 1.75, 0);
    helmet.castShadow = true;
    g.add(helmet);
    const helmetRailL = part(g, 0.025, 0.035, 0.17, this.gearMat, -0.18, 1.75, 0);
    const helmetRailR = part(g, 0.025, 0.035, 0.17, this.gearMat, 0.18, 1.75, 0);
    const nvgMount = rounded(g, 0.06, 0.05, 0.05, this.gearMat, 0, 1.79, -0.19, 0.012);
    const visor = rounded(g, 0.24, 0.07, 0.05, this.visorMat, 0, 1.7, -0.19, 0.016);
    const visorFrame = part(g, 0.255, 0.022, 0.03, this.gearMat, 0, 1.738, -0.185);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xff6a2a });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), this.eyeMat);
    eyeL.position.set(-0.055, 1.706, -0.205);
    g.add(eyeL);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.055;
    g.add(eyeR);
    this._mats.push(this.eyeMat);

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
      arm.rotation.y = -0.5 * side;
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

    // legs with knee pads and boots
    const makeLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(0.16 * side, 0.9, 0);
      g.add(leg);
      const thigh = capsule(leg, 0.115, 0.24, this.bodyMat, 0, -0.2, 0);
      const knee = rounded(leg, 0.18, 0.15, 0.08, this.gearMat, 0, -0.39, -0.09, 0.025);
      const shin = capsule(leg, 0.095, 0.23, this.bodyMat, 0, -0.55, 0);
      const boot = rounded(leg, 0.18, 0.13, 0.3, this.bootMat, 0, -0.79, -0.05, 0.03);
      return { leg, thigh, knee, shin, boot };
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
    headParts.push(head, helmet, helmetRailL, helmetRailR, nvgMount, visor, visorFrame, eyeL, eyeR);
    for (const m of bodyParts) m.userData = { enemy: this, part: 'body' };
    for (const m of headParts) m.userData = { enemy: this, part: 'head' };
    this._hitParts = [...bodyParts, ...headParts];

    this.legL = legL;
    this.legR = legR;
    this.armL = armL;
    this.armR = armR;
    this.torso = torso;
  }

  registerHitMeshes(list) {
    for (const m of this._hitParts) list.push(m);
  }

  takeHit(damage, headshot) {
    if (this.dead) return false;
    this.hp -= damage;
    this.flash = 1;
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
    for (const m of this._mats) m.emissiveIntensity = this.flash * 1.8;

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
      _eye.set(this.position.x, this.position.y + 1.62, this.position.z);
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
        return;
      }
    }

    if (this.hasLOS) {
      this.targetYaw = Math.atan2(-dx, -dz);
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

    if (this.coverPos) {
      const cx = this.coverPos.x - this.position.x;
      const cz = this.coverPos.z - this.position.z;
      const cd = Math.hypot(cx, cz);
      if (cd > 0.85) {
        this._moveX = cx / cd;
        this._moveZ = cz / cd;
        this._speed = this.speed * 1.15;
        this.targetYaw = Math.atan2(-this._moveX, -this._moveZ);
      } else if (this.hasLOS) {
        this.targetYaw = Math.atan2(-dx, -dz);
      }
    }

    if (this.hasLOS && dist < 45 && this.reaction <= 0 && !player.dead) this._tickFire(dt, player);

    if (this.coverTimer <= 0 || dist < 7) {
      this.state = 'engage';
      this.coverPos = null;
      this.burstLeft = 0;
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

    if (hit && !player.dead) {
      const damage = this.type.damage * (1 + this.wave * 0.03) * (dist > 35 ? 0.7 : 1);
      player.damage(damage);
    }
  }

  _physics(dt) {
    const diff = Math.atan2(
      Math.sin(this.targetYaw - this.yaw),
      Math.cos(this.targetYaw - this.yaw),
    );
    this.yaw += THREE.MathUtils.clamp(diff, -7.5 * dt, 7.5 * dt);

    if (this._speed > 0) {
      const step = this._speed * dt;
      this.world.moveCircle(
        this.position,
        this._moveX * step,
        this._moveZ * step,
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

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;
  }

  _animate(dt) {
    const moving = this._speed > 0.1;
    this.animTime += dt * (moving ? this._speed * 2.6 : 1.2);
    const swing = moving ? Math.sin(this.animTime) * 0.55 : 0;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    this.armL.rotation.x = -swing * 0.16;
    this.armR.rotation.x = swing * 0.16;
    if (this.torso) this.torso.position.y = 1.29 + Math.sin(this.animTime * 1.6) * 0.006;

    if (this.muzzleFlash.visible) {
      this.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.4);
    }
  }

  _updateDeath(dt) {
    this.deathTimer += dt;
    const t = Math.min(1, this.deathTimer / 0.55);
    this.group.rotation.x = t * 1.45;
    this.group.position.y = this.position.y - t * 0.12;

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

    this.enemies = this.enemies.filter((e) => !e.removed);
  }

  clear() {
    for (const e of this.enemies) this.scene.remove(e.group);
    this.enemies = [];
    this.hitMeshes = [];
    this.revealUntil = 0;
  }
}
