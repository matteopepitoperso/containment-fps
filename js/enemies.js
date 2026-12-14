import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _eye = new THREE.Vector3();
const _target = new THREE.Vector3();
const _muzzle = new THREE.Vector3();
const _aim = new THREE.Vector3();

// Real anthropometry for a 1.78 m soldier, in metres. Every part of the model
// is built from these numbers, so the bots keep human proportions.
const BODY = {
  height: 1.78,
  crown: 1.775,
  chin: 1.545,
  eye: 1.683,
  neck: 1.50,
  shoulderY: 1.44,
  shoulderX: 0.175,
  chestY: 1.30,
  waistY: 1.10,
  hipY: 0.94,
  kneeY: 0.50,
  ankleY: 0.09,
  upperArm: 0.29,
  forearm: 0.26,
  thigh: 0.44,
  shin: 0.41,
  foot: 0.27,
};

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
    camo: ['#454a3f', '#42473c', '#484d42', '#3e4338'],
    skin: 0xc09a80,
    headgear: 'helmet',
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
    camo: ['#4f463c', '#4c4339', '#52493f', '#494036'],
    skin: 0xb08a70,
    headgear: 'cap',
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
    camo: ['#42484c', '#3f4549', '#454b4f', '#3c4246'],
    skin: 0xc8a488,
    headgear: 'boonie',
  },
};

function randRange([a, b]) {
  return a + Math.random() * (b - a);
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// The sun shadow map is static now, so each bot gets a cheap contact shadow.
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

// ------------------------------------------------------------------ textures

const texCache = new Map();

function canvasTexture(key, w, h, paint, { srgb = true, repeat = 1 } = {}) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

// Camo cloth: base tone, three blotch layers, a woven grid and fine noise.
function camoTexture(key, colors) {
  return canvasTexture(`camo-${key}`, 256, 256, (g, w, h) => {
    const r = rng(key.length * 977 + colors[0].length * 31);
    g.fillStyle = colors[0];
    g.fillRect(0, 0, w, h);
    for (let layer = 1; layer < colors.length; layer++) {
      g.filter = 'blur(1.5px)';
      g.fillStyle = colors[layer];
      const count = 14 - layer * 2;
      for (let i = 0; i < count; i++) {
        const cx = r() * w;
        const cy = r() * h;
        const rx = 22 + r() * 40;
        const ry = 16 + r() * 30;
        const rot = r() * Math.PI;
        // draw the blob nine times so the pattern tiles without a seam
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            g.beginPath();
            g.ellipse(cx + ox, cy + oy, rx, ry, rot, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }
    g.filter = 'none';
  }, { repeat: 0.9 });
}

// Weave height, turned into a tangent space normal map.
function normalFromHeight(canvas, strength) {
  const w = canvas.width;
  const h = canvas.height;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const at = (x, y) => src[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const ny = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (nx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

// Skin detail is a light neutral map, so the material colour sets the tone.
function skinDetail() {
  return canvasTexture('skin-detail', 128, 128, (g, w, h) => {
    g.fillStyle = '#efe6dc';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 20 + Math.random() * 34;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const warm = Math.random() < 0.6;
      grd.addColorStop(0, warm ? 'rgba(196,132,110,0.07)' : 'rgba(150,120,104,0.06)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

// One eye map for both eyes: sclera, iris and pupil at the front of the sphere.
function eyeTexture() {
  return canvasTexture('eye', 64, 32, (g, w, h) => {
    g.fillStyle = '#e2dbd2';
    g.fillRect(0, 0, w, h);
    const cx = w * 0.75;
    const cy = h * 0.5;
    g.fillStyle = '#5a4030';
    g.beginPath();
    g.arc(cx, cy, 7.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#241a12';
    g.beginPath();
    g.arc(cx, cy, 3.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.beginPath();
    g.arc(cx - 2.4, cy - 2.4, 1.7, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(150,60,50,0.35)';
    g.lineWidth = 0.6;
    for (let i = 0; i < 5; i++) {
      const y = 4 + i * 5;
      g.beginPath();
      g.moveTo(2, y);
      g.lineTo(16, y + 1);
      g.stroke();
    }
  });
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

// ------------------------------------------------------------------ geometry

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

function sphere(parent, r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))),
    mat,
  );
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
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

// A tapered limb between two points, so arms and legs follow real bone lines.
function segment(parent, ax, ay, az, bx, by, bz, r1, r2, mat, radial = 10) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, radial, 1), mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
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
    this.scaleJitter = 0.96 + Math.random() * 0.07;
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
    const camoMap = camoTexture(this.typeKey, t.camo);
    const skinMap = skinDetail();

    // every bot wears a slightly different tone of the same kit
    const shade = (hex, l = 0.04) =>
      new THREE.Color(hex).offsetHSL(0, 0, (Math.random() - 0.5) * l);
    const cloth = (hex, rough = 0.93, l = 0.05, print = true) =>
      new THREE.MeshStandardMaterial({
        color: shade(hex, l),
        map: print ? camoMap : null,
        roughness: rough,
        metalness: 0.02,
        emissive: 0xff2a14,
        emissiveIntensity: 0,
      });

    // camo uniform, solid plate carrier and pouches: less noise, more soldier
    this.bodyMat = cloth(0x9c9c94, 0.94);
    this.vestMat = cloth(0x34392d, 0.9, 0.04, false);
    this.gearMat = cloth(0x272b22, 0.88, 0.04, false);
    this.clothMat = cloth(0x24281f, 0.95, 0.03, false);
    this.helmetMat = new THREE.MeshStandardMaterial({
      color: shade(0x34392d, 0.05),
      roughness: 0.58,
      metalness: 0.14,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.gloveMat = new THREE.MeshStandardMaterial({
      color: shade(0x2a2a24, 0.05),
      roughness: 0.72,
      metalness: 0.03,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: shade(0x1c1c18, 0.04),
      roughness: 0.6,
      metalness: 0.05,
      emissive: 0xff2a14,
      emissiveIntensity: 0,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: shade(t.skin, 0.07),
      map: skinMap,
      roughness: 0.6,
      metalness: 0,
    });
    this.hairMat = new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.82 });
    this.eyeMat = new THREE.MeshStandardMaterial({
      map: eyeTexture(),
      roughness: 0.18,
      metalness: 0,
    });
    this.gunMat = new THREE.MeshStandardMaterial({
      color: 0x1b1d1c,
      roughness: 0.44,
      metalness: 0.62,
    });
    // dark goggle glass, not a glowing robot eye
    this.visorMat = new THREE.MeshStandardMaterial({
      color: 0x0d1412,
      roughness: 0.12,
      metalness: 0.5,
      emissive: 0x1a2a1c,
      emissiveIntensity: 0.12,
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
      this.skinMat,
      this.hairMat,
      this.eyeMat,
    ];
    // skin, hair and glass stay out of the red hit flash
    this._flashMats = this._mats.filter(
      (m) => m !== this.visorMat && m !== this.skinMat && m !== this.hairMat && m !== this.eyeMat,
    );

    const g = this.group;

    // --- torso: real chest, waist and hip widths, plate carrier over it
    rounded(g, 0.30, 0.19, 0.22, this.bodyMat, 0, 0.955, 0, 0.055);
    part(g, 0.315, 0.055, 0.235, this.gearMat, 0, 1.035, 0);
    part(g, 0.05, 0.045, 0.02, this.gunMat, 0, 1.035, -0.122);
    rounded(g, 0.10, 0.13, 0.11, this.gearMat, -0.165, 0.985, -0.03, 0.025);
    rounded(g, 0.10, 0.13, 0.11, this.gearMat, 0.165, 0.985, -0.03, 0.025);
    rounded(g, 0.27, 0.16, 0.20, this.bodyMat, 0, 1.10, 0, 0.06);
    rounded(g, 0.33, 0.30, 0.23, this.bodyMat, 0, 1.30, 0, 0.075);

    // vest: front and back plates, cummerbund, straps and pouches
    rounded(g, 0.26, 0.30, 0.055, this.vestMat, 0, 1.30, -0.135, 0.03);
    rounded(g, 0.27, 0.30, 0.055, this.vestMat, 0, 1.29, 0.135, 0.03);
    rounded(g, 0.315, 0.15, 0.25, this.vestMat, 0, 1.13, 0, 0.04);
    for (const sx of [-0.10, 0.10]) {
      rounded(g, 0.06, 0.20, 0.05, this.vestMat, sx, 1.42, -0.09, 0.02);
      rounded(g, 0.06, 0.20, 0.05, this.vestMat, sx, 1.42, 0.09, 0.02);
    }
    for (const px of [-0.085, 0, 0.085]) {
      rounded(g, 0.075, 0.11, 0.055, this.gearMat, px, 1.19, -0.175, 0.02);
      rounded(g, 0.075, 0.03, 0.06, this.gearMat, px, 1.245, -0.175, 0.012);
    }
    rounded(g, 0.11, 0.07, 0.05, this.gearMat, 0, 1.37, -0.17, 0.02);
    rounded(g, 0.07, 0.02, 0.008, this.clothMat, 0.055, 1.345, -0.166, 0.004);
    rounded(g, 0.032, 0.04, 0.008, this.gearMat, -0.10, 1.43, -0.166, 0.004);
    rounded(g, 0.055, 0.11, 0.045, this.clothMat, -0.10, 1.36, 0.17, 0.015);
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.26, 5),
      this.gunMat,
    );
    antenna.position.set(-0.10, 1.55, 0.17);
    g.add(antenna);
    for (const sx of [-0.17, 0.17]) {
      rounded(g, 0.07, 0.05, 0.14, this.vestMat, sx, 1.455, 0, 0.02);
    }

    // neck and collar
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.056, 0.10, 10),
      this.skinMat,
    );
    neck.position.set(0, BODY.neck, 0.005);
    g.add(neck);
    rounded(g, 0.16, 0.07, 0.15, this.clothMat, 0, 1.485, 0, 0.03);
    if (t.headgear === 'cap') {
      // shemagh around the neck, the face stays open
      rounded(g, 0.17, 0.09, 0.16, this.clothMat, 0, 1.47, 0.005, 0.035);
      rounded(g, 0.09, 0.13, 0.03, this.clothMat, 0.06, 1.40, -0.12, 0.012);
    }

    // --- head: skull, jaw, cheekbones, nose, eyes, mouth, ears and hair
    const headGroup = new THREE.Group();
    headGroup.position.set(0, BODY.chin, 0);
    g.add(headGroup);
    this.headGroup = headGroup;

    sphere(headGroup, 0.10, this.skinMat, 0, 0.125, 0.005, 0.82, 1.03, 1.0, 16);
    rounded(headGroup, 0.108, 0.09, 0.13, this.skinMat, 0, 0.045, -0.012, 0.048);
    sphere(headGroup, 0.03, this.skinMat, 0, 0.028, -0.072, 1.1, 0.9, 0.9, 10);
    for (const sx of [-0.05, 0.05]) {
      sphere(headGroup, 0.03, this.skinMat, sx, 0.105, -0.055, 1, 0.8, 0.9, 10);
    }
    rounded(headGroup, 0.125, 0.022, 0.03, this.skinMat, 0, 0.158, -0.078, 0.01);
    rounded(headGroup, 0.024, 0.055, 0.032, this.skinMat, 0, 0.128, -0.088, 0.01);
    sphere(headGroup, 0.018, this.skinMat, 0, 0.098, -0.108, 1.1, 0.9, 1.1, 10);
    for (const sx of [-0.014, 0.014]) {
      sphere(headGroup, 0.011, this.skinMat, sx, 0.094, -0.096, 1, 0.9, 1, 8);
    }
    for (const sx of [-0.032, 0.032]) {
      sphere(headGroup, 0.013, this.eyeMat, sx, 0.138, -0.077, 1, 0.9, 0.75, 10);
      rounded(headGroup, 0.036, 0.012, 0.018, this.skinMat, sx, 0.151, -0.081, 0.006);
      rounded(headGroup, 0.034, 0.008, 0.014, this.skinMat, sx, 0.126, -0.081, 0.004);
      const brow = rounded(headGroup, 0.04, 0.009, 0.012, this.hairMat, sx, 0.162, -0.084, 0.004);
      brow.rotation.z = sx > 0 ? -0.1 : 0.1;
    }
    rounded(headGroup, 0.044, 0.012, 0.012, this.skinMat, 0, 0.068, -0.086, 0.005);
    rounded(headGroup, 0.04, 0.01, 0.01, this.skinMat, 0, 0.054, -0.084, 0.004);
    part(headGroup, 0.042, 0.005, 0.008, this.hairMat, 0, 0.061, -0.089);
    for (const sx of [-0.081, 0.081]) {
      sphere(headGroup, 0.027, this.skinMat, sx, 0.115, 0, 0.45, 1, 0.8, 10);
    }
    // short hair under the helmet, plus sideburns
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.102, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      this.hairMat,
    );
    hair.position.set(0, 0.128, 0.008);
    hair.scale.set(0.84, 1.02, 1.0);
    headGroup.add(hair);
    for (const sx of [-0.077, 0.077]) {
      rounded(headGroup, 0.012, 0.05, 0.02, this.hairMat, sx, 0.10, -0.03, 0.005);
    }

    // --- headgear
    if (t.headgear === 'cap') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        this.clothMat,
      );
      cap.position.set(0, 0.148, 0.005);
      headGroup.add(cap);
      const brim = rounded(headGroup, 0.16, 0.015, 0.09, this.clothMat, 0, 0.145, -0.10, 0.006);
      brim.rotation.x = -0.08;
      part(headGroup, 0.05, 0.02, 0.012, this.gearMat, 0, 0.15, 0.10);
    } else if (t.headgear === 'boonie') {
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.175, 0.012, 18),
        this.clothMat,
      );
      brim.position.set(0, 0.158, 0.005);
      headGroup.add(brim);
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.10, 0.08, 14),
        this.clothMat,
      );
      crown.position.set(0, 0.198, 0.005);
      headGroup.add(crown);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.008, 6, 18), this.gearMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.17, 0.005);
      headGroup.add(band);
    } else {
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.115, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
        this.helmetMat,
      );
      shell.position.set(0, 0.125, 0.005);
      shell.scale.set(1, 1.02, 1.04);
      headGroup.add(shell);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.111, 0.008, 6, 18), this.helmetMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.154, 0.005);
      headGroup.add(rim);
      rounded(headGroup, 0.16, 0.02, 0.03, this.helmetMat, 0, 0.154, -0.108, 0.008);
      for (const sx of [-0.11, 0.11]) {
        part(headGroup, 0.014, 0.02, 0.11, this.gearMat, sx, 0.176, 0.0);
      }
      rounded(headGroup, 0.05, 0.035, 0.03, this.gearMat, 0, 0.203, -0.10, 0.01);
      const nvg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8),
        this.gunMat,
      );
      nvg.rotation.x = Math.PI / 2;
      nvg.position.set(0, 0.203, -0.125);
      headGroup.add(nvg);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.006, 6, 18), this.clothMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 0.178, 0.005);
      headGroup.add(band);
      // goggles pushed up on the helmet, so the face stays open
      rounded(headGroup, 0.15, 0.045, 0.035, this.gearMat, 0, 0.20, -0.085, 0.014);
      rounded(headGroup, 0.13, 0.03, 0.012, this.visorMat, 0, 0.20, -0.104, 0.008);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.007, 6, 18), this.clothMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 0.188, 0.005);
      headGroup.add(strap);
      // chin strap down the cheeks
      for (const sx of [-1, 1]) {
        segment(
          headGroup,
          0.082 * sx, 0.09, -0.02,
          0.036 * sx, 0.005, -0.055,
          0.006, 0.006, this.gearMat, 5,
        );
      }
    }

    // --- arms: upper arm out of the shoulder, forearm onto the rifle
    const makeHand = (parent, x, y, z, rx, ry, rz, side) => {
      const hand = new THREE.Group();
      hand.position.set(x, y, z);
      hand.rotation.set(rx, ry, rz);
      parent.add(hand);
      rounded(hand, 0.07, 0.085, 0.034, this.gloveMat, 0, -0.038, 0, 0.014);
      for (let i = 0; i < 4; i++) {
        const fx = -0.024 + i * 0.016;
        segment(hand, fx, -0.078, 0.002, fx, -0.104, -0.024, 0.0085, 0.0075, this.gloveMat, 6);
        segment(hand, fx, -0.104, -0.024, fx, -0.112, -0.052, 0.0075, 0.006, this.gloveMat, 6);
      }
      segment(
        hand,
        0.032 * side, -0.045, -0.004,
        0.05 * side, -0.072, -0.03,
        0.010, 0.008, this.gloveMat, 6,
      );
      rounded(hand, 0.062, 0.03, 0.02, this.gearMat, 0, -0.062, -0.02, 0.008);
      return hand;
    };

    const makeArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(BODY.shoulderX * side, BODY.shoulderY, 0);
      g.add(arm);
      sphere(arm, 0.055, this.bodyMat, 0, -0.01, 0, 1, 1, 1, 10);

      const elbow = side === 1 ? [0.035, -0.26, -0.02] : [0.085, -0.18, -0.24];
      const wrist = side === 1 ? [-0.075, -0.16, -0.15] : [0.255, -0.08, -0.47];

      segment(arm, 0, 0, 0, elbow[0], elbow[1], elbow[2], 0.060, 0.050, this.bodyMat);
      sphere(arm, 0.047, this.bodyMat, elbow[0], elbow[1], elbow[2], 1, 1, 1, 10);
      segment(
        arm,
        elbow[0], elbow[1], elbow[2],
        wrist[0], wrist[1], wrist[2],
        0.050, 0.040, this.bodyMat,
      );
      rounded(arm, 0.075, 0.075, 0.06, this.gearMat, elbow[0], elbow[1], elbow[2] - 0.04, 0.02);
      rounded(
        arm,
        0.05, 0.07, 0.035, this.gearMat,
        (elbow[0] + wrist[0]) / 2,
        (elbow[1] + wrist[1]) / 2,
        (elbow[2] + wrist[2]) / 2 - 0.03,
        0.012,
      );
      if (side === 1) {
        makeHand(arm, wrist[0], wrist[1], wrist[2], -0.35, 0, -0.1, 1);
      } else {
        makeHand(arm, wrist[0], wrist[1], wrist[2], -1.3, 0, 0.2, -1);
      }
      return { arm };
    };
    const rightArm = makeArm(1);
    const leftArm = makeArm(-1);
    this.armBaseL = leftArm.arm.rotation.y;
    this.armBaseR = rightArm.arm.rotation.y;

    // --- legs: tapered, knee bent, boots flat on the ground
    const makeLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(0.095 * side, BODY.hipY, 0);
      g.add(leg);
      segment(leg, 0, 0, 0, 0.008 * side, -BODY.thigh, 0.01, 0.095, 0.075, this.bodyMat);
      rounded(leg, 0.09, 0.12, 0.05, this.gearMat, 0.055 * side, -0.22, -0.07, 0.018);
      rounded(leg, 0.10, 0.10, 0.06, this.gearMat, 0.008 * side, -0.02, -0.065, 0.02);

      const kneeJoint = new THREE.Group();
      kneeJoint.position.set(0.008 * side, -BODY.thigh, 0.01);
      leg.add(kneeJoint);
      segment(kneeJoint, 0, 0, 0, 0, -BODY.shin, 0.005, 0.075, 0.050, this.bodyMat);
      rounded(kneeJoint, 0.11, 0.10, 0.055, this.gearMat, 0, -0.02, -0.065, 0.025);
      // boot: ankle cuff, foot, toe cap, sole and laces
      rounded(kneeJoint, 0.10, 0.10, 0.11, this.bootMat, 0, -0.40, 0.0, 0.03);
      rounded(kneeJoint, 0.115, 0.075, 0.25, this.bootMat, 0, -0.455, -0.06, 0.03);
      rounded(kneeJoint, 0.10, 0.06, 0.07, this.bootMat, 0, -0.47, -0.165, 0.025);
      part(kneeJoint, 0.11, 0.022, 0.25, this.bootMat, 0, -0.492, -0.06);
      for (let i = 0; i < 3; i++) {
        part(kneeJoint, 0.07, 0.008, 0.012, this.gearMat, 0, -0.42, -0.10 - i * 0.03);
      }
      return { leg, kneeJoint };
    };
    const rightLeg = makeLeg(1);
    const leftLeg = makeLeg(-1);

    // --- rifle, shouldered and pointing forward
    this.gun = new THREE.Group();
    this.gun.position.set(0.11, 1.37, -0.26);
    g.add(this.gun);
    part(this.gun, 0.058, 0.095, 0.26, this.gunMat, 0, 0, 0);
    part(this.gun, 0.05, 0.10, 0.20, this.gunMat, 0, -0.012, 0.20);
    part(this.gun, 0.06, 0.13, 0.03, this.gunMat, 0, -0.012, 0.30);
    part(this.gun, 0.052, 0.07, 0.20, this.gunMat, 0, 0.004, -0.23);
    addBotCylinder(this.gun, 0.010, 0.20, this.gunMat, 0, 0.012, -0.43);
    addBotCylinder(this.gun, 0.016, 0.055, this.gunMat, 0, 0.012, -0.53);
    part(this.gun, 0.032, 0.12, 0.065, this.gunMat, 0, -0.09, 0.0);
    part(this.gun, 0.03, 0.10, 0.045, this.gunMat, 0, -0.09, 0.11);
    part(this.gun, 0.04, 0.04, 0.10, this.gunMat, 0, 0.07, -0.02);
    addBotCylinder(this.gun, 0.019, 0.11, this.gunMat, 0, 0.095, -0.02);
    part(this.gun, 0.03, 0.012, 0.30, this.gunMat, 0, 0.052, -0.10);
    part(this.gun, 0.02, 0.05, 0.02, this.gunMat, 0, 0.06, -0.34);
    part(this.gun, 0.012, 0.30, 0.01, this.clothMat, 0, -0.06, -0.05);

    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.012, -0.56);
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

    // hit meshes are tagged per group inside _optimize()
    this.legL = leftLeg.leg;
    this.legR = rightLeg.leg;
    this.kneeL = leftLeg.kneeJoint;
    this.kneeR = rightLeg.kneeJoint;
    this.armL = leftArm.arm;
    this.armR = rightArm.arm;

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
    for (const m of this._flashMats) m.emissiveIntensity = this.flash * 1.2;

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
      _eye.set(this.position.x, this.position.y + BODY.eye - this.duck * 0.35, this.position.z);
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
      this.type.accuracy * (dist < 18 ? 1 : dist < 35 ? 0.78 : 0.55) *
        (player.crouch > 0.5 ? 0.82 : 1),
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
      const bs = 1 - duck * 0.12;
      this.blob.scale.set(bs, bs, 1);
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
    this.legL.rotation.x = Math.sin(this.gait) * amp + 0.05 + this.duck * 0.95;
    this.legR.rotation.x = Math.sin(this.gait + Math.PI) * amp + 0.05 + this.duck * 0.95;
    // the knee folds behind on the back swing, the foot lifts going forward
    this.kneeL.rotation.x = -Math.max(0, -Math.sin(this.gait)) * amp * 1.3 - 0.12 - this.duck * 1.5;
    this.kneeR.rotation.x = -Math.max(0, -Math.sin(this.gait + Math.PI)) * amp * 1.3 - 0.12 - this.duck * 1.5;

    // the free arm swings, the gun arm only bounces
    this.armL.rotation.x = -0.05 + Math.sin(this.gait + Math.PI) * amp * 0.5;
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
