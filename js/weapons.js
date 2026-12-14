import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const WEAPON_DEFS = {
  ar: {
    id: 'ar',
    name: 'KA-7 ASSAULT RIFLE',
    mode: 'FULL AUTO',
    auto: true,
    damage: 26,
    headMult: 2.1,
    rpm: 700,
    mag: 30,
    reserve: 240,
    reloadTime: 2.1,
    hipSpread: 0.026,
    adsSpread: 0.0035,
    moveSpread: 0.022,
    recoilPitch: 0.009,
    recoilYaw: 0.005,
    adsFov: 52,
    hipPos: new THREE.Vector3(0.24, -0.27, -0.56),
    adsPos: new THREE.Vector3(0, -0.098, -0.52),
  },
  sniper: {
    id: 'sniper',
    name: 'M-90 SNIPER RIFLE',
    mode: 'BOLT ACTION',
    auto: false,
    damage: 115,
    headMult: 2.4,
    rpm: 52,
    mag: 5,
    reserve: 40,
    reloadTime: 2.9,
    hipSpread: 0.06,
    adsSpread: 0.0006,
    moveSpread: 0.05,
    recoilPitch: 0.055,
    recoilYaw: 0.014,
    adsFov: 17,
    hipPos: new THREE.Vector3(0.24, -0.31, -0.66),
    adsPos: new THREE.Vector3(0, -0.092, -0.52),
  },
};

let flashTexture = null;

function getFlashTexture() {
  if (flashTexture) return flashTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,245,1)');
  grd.addColorStop(0.22, 'rgba(255,238,170,0.95)');
  grd.addColorStop(0.55, 'rgba(255,150,45,0.45)');
  grd.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);

  g.strokeStyle = 'rgba(255,225,160,0.7)';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(8, 64);
  g.lineTo(120, 64);
  g.moveTo(64, 8);
  g.lineTo(64, 120);
  g.stroke();

  flashTexture = new THREE.CanvasTexture(c);
  flashTexture.colorSpace = THREE.SRGBColorSpace;
  return flashTexture;
}

function addBox(parent, w, h, d, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

function addCylinder(parent, radius, length, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 14), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = Math.PI / 2;
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

function addRounded(parent, w, h, d, material, x, y, z, radius = 0.01) {
  const r = Math.min(radius, Math.min(w, h, d) * 0.45);
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

function addSphere(parent, radius, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 10), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

function addCapsule(parent, radius, length, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

function attachFlash(group, position, size = 0.42) {
  const muzzle = new THREE.Object3D();
  muzzle.position.copy(position);
  group.add(muzzle);

  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({
      map: getFlashTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      opacity: 0.95,
    }),
  );
  flash.visible = false;
  flash.position.z = -0.01;
  flash.renderOrder = 20;
  muzzle.add(flash);

  group.userData.muzzle = muzzle;
  group.userData.flash = flash;
}

function buildAR() {
  const g = new THREE.Group();
  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x23282a, metalness: 0.82, roughness: 0.32 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x3a4142, metalness: 0.9, roughness: 0.26 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x151819, metalness: 0.12, roughness: 0.6 });
  const tan = new THREE.MeshStandardMaterial({ color: 0x5b523e, metalness: 0.28, roughness: 0.55 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x2c3127, metalness: 0.04, roughness: 0.92 });
  const lens = new THREE.MeshBasicMaterial({ color: 0x6f9db0 });
  const dot = new THREE.MeshBasicMaterial({ color: 0xff2a12 });

  // receiver and top rail
  addRounded(g, 0.086, 0.115, 0.36, gunmetal, 0, 0, 0.02, 0.012);
  addRounded(g, 0.072, 0.05, 0.34, gunmetal, 0, 0.072, 0, 0.01);
  addRounded(g, 0.056, 0.024, 0.42, polymer, 0, 0.104, -0.02, 0.008);
  for (let i = 0; i < 8; i++) {
    addBox(g, 0.06, 0.012, 0.012, polymer, 0, 0.118, -0.19 + i * 0.045);
  }

  // handguard with vents
  addRounded(g, 0.078, 0.088, 0.3, tan, 0, 0.004, -0.32, 0.016);
  for (const vz of [-0.4, -0.32, -0.24]) {
    addBox(g, 0.088, 0.012, 0.05, polymer, 0, 0.03, vz);
    addBox(g, 0.088, 0.012, 0.05, polymer, 0, -0.03, vz);
  }
  addCylinder(g, 0.014, 0.36, steel, 0, 0.022, -0.56);
  addCylinder(g, 0.023, 0.1, steel, 0, 0.022, -0.74);
  for (const mz of [-0.71, -0.74, -0.77]) {
    addBox(g, 0.05, 0.012, 0.014, polymer, 0, 0.022, mz);
  }
  addBox(g, 0.034, 0.055, 0.05, steel, 0, 0.045, -0.47);
  addRounded(g, 0.07, 0.1, 0.09, polymer, 0, -0.08, -0.31, 0.02);

  // optic
  addRounded(g, 0.042, 0.035, 0.11, gunmetal, 0, 0.128, -0.02, 0.008);
  addCylinder(g, 0.033, 0.13, polymer, 0, 0.16, -0.02);
  addCylinder(g, 0.038, 0.016, steel, 0, 0.16, -0.085);
  addCylinder(g, 0.038, 0.016, steel, 0, 0.16, 0.045);
  addCylinder(g, 0.029, 0.006, lens, 0, 0.16, -0.094);
  addCylinder(g, 0.0085, 0.004, dot, 0, 0.16, 0.054);

  // charging handle, ejection port, trigger guard
  addBox(g, 0.05, 0.022, 0.05, steel, 0.02, 0.072, 0.19);
  addBox(g, 0.008, 0.04, 0.09, polymer, 0.045, 0.02, 0.03);
  addBox(g, 0.05, 0.014, 0.1, polymer, 0, -0.07, 0.08);
  addBox(g, 0.016, 0.05, 0.014, polymer, 0, -0.045, 0.03);

  // curved magazine
  addRounded(g, 0.054, 0.09, 0.062, polymer, 0, -0.1, 0.045, 0.012).rotation.x = -0.12;
  addRounded(g, 0.052, 0.09, 0.06, polymer, 0, -0.18, 0.066, 0.012).rotation.x = -0.26;
  addRounded(g, 0.05, 0.085, 0.058, polymer, 0, -0.26, 0.097, 0.012).rotation.x = -0.4;
  addBox(g, 0.05, 0.012, 0.05, tan, 0, -0.3, 0.11);

  // pistol grip and stock
  addRounded(g, 0.05, 0.14, 0.072, polymer, 0, -0.14, 0.17, 0.014).rotation.x = 0.3;
  addBox(g, 0.04, 0.09, 0.012, tan, 0.005, -0.19, 0.195);
  addCylinder(g, 0.026, 0.2, steel, 0, 0.012, 0.28);
  addRounded(g, 0.07, 0.12, 0.06, polymer, 0, 0.004, 0.39, 0.018);
  addBox(g, 0.055, 0.035, 0.14, polymer, 0, 0.052, 0.34);

  // gloved hands
  addRounded(g, 0.075, 0.095, 0.09, glove, 0.002, -0.15, 0.17, 0.026);
  for (let i = 0; i < 3; i++) {
    addCapsule(g, 0.0125, 0.05, glove, -0.027 + i * 0.027, -0.135, 0.118, 0, 0, Math.PI / 2);
  }
  addCapsule(g, 0.014, 0.06, glove, 0.036, -0.105, 0.152, 0.4, 0, 0.5);

  addRounded(g, 0.07, 0.06, 0.1, glove, 0, -0.14, -0.31, 0.022);
  for (let i = 0; i < 4; i++) {
    addCapsule(g, 0.0115, 0.045, glove, -0.04 + i * 0.027, -0.1, -0.33, 0, 0, Math.PI / 2);
  }
  addCapsule(g, 0.013, 0.055, glove, 0.043, -0.13, -0.28, 0.2, 0, -0.7);

  attachFlash(g, new THREE.Vector3(0, 0.022, -0.82), 0.36);
  return g;
}

function buildSniper() {
  const g = new THREE.Group();
  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x222829, metalness: 0.85, roughness: 0.3 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x39403f, metalness: 0.9, roughness: 0.24 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x141818, metalness: 0.1, roughness: 0.62 });
  const tan = new THREE.MeshStandardMaterial({ color: 0x565b3f, metalness: 0.22, roughness: 0.6 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x2c3127, metalness: 0.04, roughness: 0.92 });
  const lens = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
  const lensBack = new THREE.MeshBasicMaterial({ color: 0x3c6a7a });

  // receiver and chassis
  addRounded(g, 0.082, 0.11, 0.52, gunmetal, 0, 0, 0.08, 0.012);
  addRounded(g, 0.09, 0.1, 0.3, tan, 0, -0.002, 0.34, 0.02);
  addCylinder(g, 0.016, 0.6, steel, 0, 0.02, -0.58);
  addCylinder(g, 0.026, 0.13, steel, 0, 0.02, -0.92);
  for (const mz of [-0.87, -0.92, -0.97]) {
    addBox(g, 0.055, 0.014, 0.016, polymer, 0, 0.02, mz);
  }
  addRounded(g, 0.07, 0.07, 0.34, tan, 0, -0.01, -0.3, 0.016);
  addBox(g, 0.056, 0.045, 0.4, polymer, 0, 0.072, 0);

  // scope
  addRounded(g, 0.04, 0.03, 0.1, gunmetal, 0, 0.11, -0.06, 0.008);
  addRounded(g, 0.04, 0.03, 0.1, gunmetal, 0, 0.11, 0.1, 0.008);
  addCylinder(g, 0.036, 0.38, polymer, 0, 0.155, 0.01);
  addCylinder(g, 0.05, 0.06, steel, 0, 0.155, -0.18);
  addCylinder(g, 0.045, 0.05, steel, 0, 0.155, 0.2);
  addCylinder(g, 0.043, 0.012, lens, 0, 0.155, -0.208);
  addCylinder(g, 0.036, 0.008, lensBack, 0, 0.155, 0.224);
  addCylinder(g, 0.044, 0.03, polymer, 0, 0.155, -0.1);
  addCylinder(g, 0.044, 0.03, polymer, 0, 0.155, 0.11);

  // bolt handle and magazine
  addBox(g, 0.1, 0.02, 0.02, steel, 0.06, 0.035, 0.12);
  addSphere(g, 0.026, steel, 0.11, 0.035, 0.12);
  addRounded(g, 0.05, 0.11, 0.08, polymer, 0, -0.09, 0.04, 0.012).rotation.x = -0.15;
  addBox(g, 0.05, 0.012, 0.06, tan, 0, -0.14, 0.03);

  // stock, cheek riser and folded bipod
  addRounded(g, 0.075, 0.12, 0.3, tan, 0, 0.005, 0.48, 0.02);
  addRounded(g, 0.05, 0.05, 0.16, polymer, 0, 0.085, 0.42, 0.02);
  addRounded(g, 0.072, 0.13, 0.04, polymer, 0, 0.005, 0.64, 0.012);
  addBox(g, 0.016, 0.016, 0.28, polymer, 0.05, -0.055, -0.46);
  addBox(g, 0.016, 0.016, 0.28, polymer, -0.05, -0.055, -0.46);

  // grip and gloved hands
  addRounded(g, 0.05, 0.14, 0.072, polymer, 0, -0.14, 0.19, 0.014).rotation.x = 0.3;
  addRounded(g, 0.075, 0.095, 0.09, glove, 0.002, -0.15, 0.19, 0.026);
  for (let i = 0; i < 3; i++) {
    addCapsule(g, 0.0125, 0.05, glove, -0.027 + i * 0.027, -0.135, 0.138, 0, 0, Math.PI / 2);
  }
  addCapsule(g, 0.014, 0.06, glove, 0.036, -0.105, 0.172, 0.4, 0, 0.5);

  addRounded(g, 0.07, 0.06, 0.1, glove, 0, -0.135, -0.32, 0.022);
  for (let i = 0; i < 4; i++) {
    addCapsule(g, 0.0115, 0.045, glove, -0.04 + i * 0.027, -0.095, -0.34, 0, 0, Math.PI / 2);
  }
  addCapsule(g, 0.013, 0.055, glove, 0.043, -0.125, -0.29, 0.2, 0, -0.7);

  attachFlash(g, new THREE.Vector3(0, 0.02, -1.02), 0.55);
  return g;
}

// ------------------------------------------------------------------ weapons

export class Weapons {
  constructor(camera, scene, world, effects, audio, hud, player, gamepad) {
    this.camera = camera;
    this.scene = scene;
    this.world = world;
    this.effects = effects;
    this.audio = audio;
    this.hud = hud;
    this.player = player;
    this.gamepad = gamepad;
    this.enemies = null;

    this.current = 'ar';
    this.ammo = {
      ar: { mag: WEAPON_DEFS.ar.mag, reserve: WEAPON_DEFS.ar.reserve },
      sniper: { mag: WEAPON_DEFS.sniper.mag, reserve: WEAPON_DEFS.sniper.reserve },
    };

    this.active = false;
    this.firing = false;
    this.mouseFiring = false;
    this.mouseAds = false;
    this.padFirePrev = false;
    this.adsTarget = false;
    this.ads = 0;
    this.scoped = false;
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadTotal = 1;
    this.rapidFire = false;
    this.spread = WEAPON_DEFS.ar.hipSpread;
    this.crosshairGap = 7;
    this.clock = 0;
    this.lastShot = -10;
    this.flashTimer = 0;
    this.flashLightTimer = 0;
    this.kickZ = 0;
    this.kickRot = 0;
    this.bobTime = 0;
    this.raise = 1;
    this.sprintAmt = 0;
    this.stats = { shots: 0, hits: 0 };

    this.root = new THREE.Group();
    this.root.visible = false;
    this.camera.add(this.root);

    this.root.scale.setScalar(0.72);
    this.models = { ar: buildAR(), sniper: buildSniper() };
    // the new room environment must reach the viewmodel metal as well
    for (const model of Object.values(this.models)) {
      model.traverse((o) => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if ('envMapIntensity' in m) m.envMapIntensity = 1.2;
      });
    }
    this.root.add(this.models.ar);
    this.root.add(this.models.sniper);
    this.models.sniper.visible = false;

    this.flashLight = new THREE.PointLight(0xffc070, 0, 11, 2);
    this.flashLight.position.set(0.12, -0.05, -0.7);
    this.camera.add(this.flashLight);

    // dedicated fill lights so the viewmodel stays readable in shadow
    this.viewLight = new THREE.PointLight(0xfff1d8, 1.15, 5, 2);
    this.viewLight.position.set(0.32, 0.35, 0.1);
    this.camera.add(this.viewLight);

    this.rimLight = new THREE.PointLight(0xcfe0ff, 0.85, 3.2, 2);
    this.rimLight.position.set(-0.4, 0.18, -0.35);
    this.camera.add(this.rimLight);

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 260;
    this._origin = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._end = new THREE.Vector3();
    this._muzzle = new THREE.Vector3();
    this._normal = new THREE.Vector3();
    this._targets = [];

    this._bind();
    this.reset();
  }

  get def() {
    return WEAPON_DEFS[this.current];
  }

  get mag() {
    return this.ammo[this.current].mag;
  }

  get reserve() {
    return this.ammo[this.current].reserve;
  }

  get accuracy() {
    return this.stats.shots > 0 ? this.stats.hits / this.stats.shots : 0;
  }

  _bind() {
    window.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 0) {
        this.mouseFiring = true;
        if (!this.def.auto) this._fire();
      }
      if (e.button === 2) {
        this.mouseAds = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFiring = false;
      if (e.button === 2) this.mouseAds = false;
    });

    window.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'Digit1') this.switchTo('ar');
      if (e.code === 'Digit2') this.switchTo('sniper');
    });
  }

  setActive(active) {
    this.active = active;
    this.root.visible = active;
    this.firing = false;
    this.mouseFiring = false;
    this.mouseAds = false;
    this.padFirePrev = false;
    this.adsTarget = false;
    this.player.adsAmount = 0;
    this.camera.fov = 74;
    this.camera.updateProjectionMatrix();
    this.hud.setScope(false);
    this.scoped = false;
    if (!active) this.flashLight.intensity = 0;
  }

  setRapidFire(on) {
    this.rapidFire = on;
  }

  reset() {
    this.current = 'ar';
    this.ammo = {
      ar: { mag: WEAPON_DEFS.ar.mag, reserve: WEAPON_DEFS.ar.reserve },
      sniper: { mag: WEAPON_DEFS.sniper.mag, reserve: WEAPON_DEFS.sniper.reserve },
    };
    this.firing = false;
    this.mouseFiring = false;
    this.mouseAds = false;
    this.padFirePrev = false;
    this.adsTarget = false;
    this.ads = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.rapidFire = false;
    this.spread = WEAPON_DEFS.ar.hipSpread;
    this.crosshairGap = 7;
    this.clock = 0;
    this.lastShot = -10;
    this.kickZ = 0;
    this.kickRot = 0;
    this.raise = 1;
    this.sprintAmt = 0;
    this.stats = { shots: 0, hits: 0 };
    this.player.adsAmount = 0;
    this.scoped = false;
    this.hud.setScope(false);
    this.models.ar.visible = true;
    this.models.sniper.visible = false;
    this.root.position.copy(this.def.hipPos);
    this.root.rotation.set(0, 0, 0);
    this.camera.fov = 74;
    this.camera.updateProjectionMatrix();
  }

  switchTo(id) {
    if (!WEAPON_DEFS[id] || id === this.current) return;
    this.current = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.firing = false;
    this.mouseFiring = false;
    this.adsTarget = false;
    this.ads = Math.min(this.ads, 0.15);
    this.raise = 0;
    this.flashTimer = 0;
    this.flashLight.intensity = 0;
    this.models.ar.userData.flash.visible = false;
    this.models.sniper.userData.flash.visible = false;
    this.audio.equip();
    this.hud.setScope(false);
    this.scoped = false;
    this._setModelVisibility();
  }

  startReload() {
    if (this.reloading || !this.active) return;
    const def = this.def;
    const ammo = this.ammo[this.current];
    if (ammo.mag >= def.mag || ammo.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = def.reloadTime;
    this.reloadTotal = def.reloadTime;
    this.adsTarget = false;
    this.audio.reload(def.reloadTime);
  }

  _finishReload() {
    const def = this.def;
    const ammo = this.ammo[this.current];
    const need = def.mag - ammo.mag;
    const take = Math.min(need, ammo.reserve);
    ammo.mag += take;
    ammo.reserve -= take;
    this.reloading = false;
    this.reloadTimer = 0;
  }

  // Ammo from a dropped enemy crate. Returns how many rounds were added.
  addAmmo(amount = 15) {
    const ammo = this.ammo[this.current];
    const before = ammo.reserve;
    ammo.reserve = Math.min(this.def.reserve, ammo.reserve + amount);
    return ammo.reserve - before;
  }

  supply() {
    for (const id of Object.keys(this.ammo)) {
      const def = WEAPON_DEFS[id];
      this.ammo[id].reserve = Math.min(
        def.reserve,
        this.ammo[id].reserve + Math.ceil(def.reserve * 0.4),
      );
    }
  }

  _setModelVisibility() {
    this.models.ar.visible = this.current === 'ar' && !this.scoped;
    this.models.sniper.visible = this.current === 'sniper' && !this.scoped;
  }

  _fire() {
    if (!this.active || this.reloading || this.player.dead) return;

    const def = this.def;
    const interval = (60 / def.rpm) * (this.rapidFire ? 0.5 : 1);
    if (this.clock - this.lastShot < interval) return;

    const ammo = this.ammo[this.current];
    if (ammo.mag <= 0) {
      if (this.clock - this.lastShot > 0.25) {
        this.audio.empty();
        this.lastShot = this.clock;
      }
      this.startReload();
      return;
    }

    this.lastShot = this.clock;
    ammo.mag -= 1;
    this.stats.shots += 1;

    // feedback: sound, flash, recoil, model kick
    this.audio.shot(def.id);
    if (this.gamepad && this.gamepad.connected) {
      this.gamepad.rumble(def.id === 'sniper' ? 0.3 : 0.16, def.id === 'sniper' ? 0.55 : 0.3, def.id === 'sniper' ? 90 : 50);
    }
    this.flashLight.intensity = 12;
    this.flashTimer = 0.055;

    const model = this.models[this.current];
    const flash = model.userData.flash;
    flash.visible = true;
    flash.rotation.z = Math.random() * Math.PI;
    flash.scale.setScalar(0.8 + Math.random() * 0.55);

    this.player.addRecoil(
      def.recoilPitch * (1 - this.ads * 0.25) * (0.85 + Math.random() * 0.3),
      (Math.random() - 0.5) * def.recoilYaw,
    );
    this.kickZ = Math.min(0.1, this.kickZ + (def.id === 'sniper' ? 0.075 : 0.035));
    this.kickRot = Math.min(0.14, this.kickRot + (def.id === 'sniper' ? 0.09 : 0.032));
    this.spread = Math.min(0.11, this.spread + (def.id === 'sniper' ? 0.02 : 0.006));

    // aim ray
    this.camera.getWorldPosition(this._origin);
    this.camera.getWorldDirection(this._dir);
    this._right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.camera.quaternion);

    const spread = this.spread + 0.002;
    this._dir
      .addScaledVector(this._right, (Math.random() + Math.random() - 1) * spread)
      .addScaledVector(this._up, (Math.random() + Math.random() - 1) * spread)
      .normalize();

    this.raycaster.set(this._origin, this._dir);
    this.raycaster.far = 260;

    this._targets.length = 0;
    for (const m of this.world.hitMeshes) this._targets.push(m);
    if (this.enemies) {
      for (const m of this.enemies.hitMeshes) this._targets.push(m);
    }

    const hits = this.raycaster.intersectObjects(this._targets, false);
    this._end.copy(this._origin).addScaledVector(this._dir, 140);

    if (hits.length > 0) {
      const hit = hits[0];
      this._end.copy(hit.point);
      const data = hit.object.userData;

      if (data && data.enemy && !data.enemy.dead) {
        // the visor is tagged directly; helmet hits are checked against the
        // animated head bone because the body is a single skinned mesh
        const head = data.part === 'head' || data.enemy.isHeadshot(hit.point);
        const damage = def.damage * (head ? def.headMult : 1);
        const killed = data.enemy.takeHit(damage, head);
        if (hit.face) {
          this._normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        } else {
          this._normal.set(0, 1, 0);
        }
        this.effects.impact(hit.point, this._normal, 0xff5a42, 0.32);
        this.stats.hits += 1;
        this.hud.showHitmarker(head);
        this.audio.hit(head);
        if (killed) this.audio.kill();
      } else {
        if (hit.face) {
          this._normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        } else {
          this._normal.set(0, 1, 0);
        }
        this.effects.impact(hit.point, this._normal, 0xffc07a, 0.42);
        this.effects.bulletHole(hit.point, this._normal);
      }
    }

    model.updateWorldMatrix(true, true);
    model.userData.muzzle.getWorldPosition(this._muzzle);
    this.effects.muzzleSmoke(this._muzzle, this._dir);
    this.effects.shell(this._origin, this._right, this._up, this.player.position.y);
    this.effects.tracer(
      this._muzzle,
      this._end,
      def.id === 'sniper' ? 0xfff0c0 : 0xffd489,
      def.id === 'sniper' ? 0.1 : 0.065,
    );

    if (ammo.mag === 0) this.startReload();
  }

  update(dt) {
    this.clock += dt;

    if (!this.active) {
      this.firing = false;
      this.mouseFiring = false;
      this.mouseAds = false;
      this.adsTarget = false;
      return;
    }

    const gp = this.gamepad;
    let padFire = false;
    if (gp && gp.connected) {
      padFire = !!gp.fire;
      if (gp.justPressed(2) || gp.justPressed(5)) this.startReload();
      if (gp.justPressed(3)) this.switchTo(this.current === 'ar' ? 'sniper' : 'ar');
      if (gp.justPressed(14)) this.switchTo('ar');
      if (gp.justPressed(15)) this.switchTo('sniper');
      if (padFire && !this.padFirePrev && !this.def.auto) this._fire();
    }
    this.padFirePrev = padFire;
    this.adsTarget = this.mouseAds || (gp && gp.connected && gp.ads);
    this.firing = this.mouseFiring || padFire;

    const def = this.def;
    const player = this.player;

    this.ads = THREE.MathUtils.damp(
      this.ads,
      this.adsTarget && !this.reloading ? 1 : 0,
      12,
      dt,
    );
    player.adsAmount = this.ads;

    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    // the weapon drops and cants over while sprinting, like a real carry
    const sprinting = speed > 6.2 && !this.reloading && this.ads < 0.2;
    this.sprintAmt = THREE.MathUtils.damp(
      this.sprintAmt,
      sprinting ? 1 : 0,
      7,
      dt,
    );

    const baseSpread = THREE.MathUtils.lerp(def.hipSpread, def.adsSpread, this.ads);
    const moveSpread = Math.min(1, speed / 6) * def.moveSpread * (1 - this.ads * 0.75);
    const airSpread = player.onGround ? 0 : 0.018;
    this.spread = THREE.MathUtils.damp(this.spread, baseSpread + moveSpread + airSpread, 10, dt);
    this.crosshairGap = THREE.MathUtils.clamp(4 + this.spread * 820, 4, 34);

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) this._finishReload();
    }

    if (this.firing && def.auto) this._fire();

    const scoped = this.current === 'sniper' && this.ads > 0.62;
    if (scoped !== this.scoped) {
      this.scoped = scoped;
      this.hud.setScope(scoped);
    }
    this._setModelVisibility();

    const eased = this.ads * this.ads * (3 - 2 * this.ads);
    const targetFov = THREE.MathUtils.lerp(74 + this.sprintAmt * 5, def.adsFov, eased);
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.raise = THREE.MathUtils.damp(this.raise, 1, 10, dt);
    this.kickZ = THREE.MathUtils.damp(this.kickZ, 0, 13, dt);
    this.kickRot = THREE.MathUtils.damp(this.kickRot, 0, 12, dt);

    const bobStrength = (1 - this.ads * 0.85) * Math.min(speed / 7, 1);
    this.bobTime += dt * (4 + speed * 1.1);
    const bobX = Math.sin(this.bobTime) * 0.011 * bobStrength;
    const bobY = Math.abs(Math.cos(this.bobTime)) * 0.009 * bobStrength;

    const reloadProgress = this.reloading ? 1 - this.reloadTimer / this.reloadTotal : 0;
    const dip = this.reloading ? Math.sin(Math.min(1, reloadProgress) * Math.PI) * 0.07 : 0;

    this.root.position.copy(def.hipPos).lerp(def.adsPos, eased);
    this.root.position.x += bobX + player.swayX * 0.55;
    this.root.position.y +=
      bobY + player.swayY * 0.55 - (1 - this.raise) * 0.3 - dip - this.sprintAmt * 0.05 +
      player.prone * 0.16 * (1 - eased);
    this.root.position.z += this.kickZ;
    this.root.rotation.set(
      this.kickRot + player.swayY * 1.8 + dip * 2 + this.sprintAmt * 0.36,
      -player.swayX * 2.2 + (1 - eased) * 0.34 + this.sprintAmt * 0.2,
      player.swayX * 1.4 + this.sprintAmt * 0.32,
    );

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flashLight.intensity = 0;
        this.models.ar.userData.flash.visible = false;
        this.models.sniper.userData.flash.visible = false;
      }
    }
  }
}
