import * as THREE from 'three';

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
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = Math.PI / 2;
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
  const metal = new THREE.MeshStandardMaterial({ color: 0x464e50, metalness: 0.3, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x262c2e, metalness: 0.25, roughness: 0.6 });
  const tan = new THREE.MeshStandardMaterial({ color: 0x7d7358, metalness: 0.05, roughness: 0.85 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x3f3a2d, roughness: 0.95 });
  const dot = new THREE.MeshBasicMaterial({ color: 0xffd27a });

  addBox(g, 0.085, 0.11, 0.4, metal, 0, 0, -0.02);
  addBox(g, 0.062, 0.032, 0.46, dark, 0, 0.073, -0.03);
  addBox(g, 0.078, 0.08, 0.26, tan, 0, 0.006, -0.3);
  addBox(g, 0.08, 0.085, 0.22, dark, 0, -0.005, 0.28);
  addBox(g, 0.055, 0.2, 0.1, dark, 0, -0.15, 0.06, -0.12);
  addBox(g, 0.046, 0.14, 0.06, tan, 0, -0.12, 0.17, 0.22);
  addCylinder(g, 0.017, 0.34, dark, 0, 0.022, -0.44);
  addBox(g, 0.055, 0.055, 0.12, metal, 0, 0.022, -0.61);
  addBox(g, 0.022, 0.05, 0.04, dark, 0, 0.105, -0.44);
  addBox(g, 0.058, 0.05, 0.04, dark, 0, 0.105, 0.1);
  addBox(g, 0.014, 0.014, 0.014, dot, 0, 0.122, 0.1);
  addBox(g, 0.02, 0.02, 0.09, metal, 0.055, 0.04, 0.02);
  addBox(g, 0.085, 0.1, 0.13, glove, 0, -0.09, -0.24);
  addBox(g, 0.08, 0.11, 0.1, glove, 0, -0.08, 0.19);

  attachFlash(g, new THREE.Vector3(0, 0.022, -0.69), 0.42);
  return g;
}

function buildSniper() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x4e5949, metalness: 0.3, roughness: 0.52 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a302f, metalness: 0.25, roughness: 0.62 });
  const tan = new THREE.MeshStandardMaterial({ color: 0x767253, metalness: 0.05, roughness: 0.9 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x3f3a2d, roughness: 0.95 });
  const lens = new THREE.MeshBasicMaterial({ color: 0x7fb6d6 });

  addBox(g, 0.075, 0.1, 0.6, metal, 0, 0, 0.02);
  addBox(g, 0.085, 0.1, 0.32, tan, 0, 0, 0.36);
  addBox(g, 0.05, 0.055, 0.16, dark, 0, 0.1, 0.28);
  addCylinder(g, 0.017, 0.62, dark, 0, 0.02, -0.58);
  addBox(g, 0.05, 0.05, 0.12, metal, 0, 0.02, -0.92);
  addCylinder(g, 0.034, 0.34, dark, 0, 0.115, -0.02);
  addCylinder(g, 0.044, 0.05, metal, 0, 0.115, -0.19);
  addCylinder(g, 0.044, 0.05, metal, 0, 0.115, 0.15);
  addCylinder(g, 0.028, 0.012, lens, 0, 0.115, -0.217);
  addBox(g, 0.03, 0.06, 0.05, dark, 0, 0.06, -0.12);
  addBox(g, 0.03, 0.06, 0.05, dark, 0, 0.06, 0.08);
  addBox(g, 0.05, 0.14, 0.1, dark, 0, -0.11, 0.1, -0.1);
  addBox(g, 0.05, 0.14, 0.06, tan, 0, -0.12, 0.22, 0.18);
  addBox(g, 0.015, 0.015, 0.28, dark, 0.06, -0.06, -0.52, 0.15, 0, -0.25);
  addBox(g, 0.015, 0.015, 0.28, dark, -0.06, -0.06, -0.52, 0.15, 0, 0.25);
  addBox(g, 0.08, 0.1, 0.13, glove, 0, -0.09, -0.34);
  addBox(g, 0.08, 0.11, 0.1, glove, 0, -0.08, 0.22);

  attachFlash(g, new THREE.Vector3(0, 0.02, -1.0), 0.6);
  return g;
}

// ------------------------------------------------------------------ weapons

export class Weapons {
  constructor(camera, scene, world, effects, audio, hud, player) {
    this.camera = camera;
    this.scene = scene;
    this.world = world;
    this.effects = effects;
    this.audio = audio;
    this.hud = hud;
    this.player = player;
    this.enemies = null;

    this.current = 'ar';
    this.ammo = {
      ar: { mag: WEAPON_DEFS.ar.mag, reserve: WEAPON_DEFS.ar.reserve },
      sniper: { mag: WEAPON_DEFS.sniper.mag, reserve: WEAPON_DEFS.sniper.reserve },
    };

    this.active = false;
    this.firing = false;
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
    this.stats = { shots: 0, hits: 0 };

    this.root = new THREE.Group();
    this.root.visible = false;
    this.camera.add(this.root);

    this.root.scale.setScalar(0.8);
    this.models = { ar: buildAR(), sniper: buildSniper() };
    this.root.add(this.models.ar);
    this.root.add(this.models.sniper);
    this.models.sniper.visible = false;

    this.flashLight = new THREE.PointLight(0xffc070, 0, 11, 2);
    this.flashLight.position.set(0.12, -0.05, -0.7);
    this.camera.add(this.flashLight);

    // dedicated fill lights so the viewmodel stays readable in shadow
    this.viewLight = new THREE.PointLight(0xfff1d8, 2.2, 5, 2);
    this.viewLight.position.set(0.32, 0.35, 0.1);
    this.camera.add(this.viewLight);

    this.rimLight = new THREE.PointLight(0xcfe0ff, 2, 3.2, 2);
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
        this.firing = true;
        if (!this.def.auto) this._fire();
      }
      if (e.button === 2) {
        this.adsTarget = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.firing = false;
      if (e.button === 2) this.adsTarget = false;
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
    this.flashLight.intensity = 16;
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
        const head = data.part === 'head';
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
      }
    }

    model.updateWorldMatrix(true, true);
    model.userData.muzzle.getWorldPosition(this._muzzle);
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
      this.adsTarget = false;
      return;
    }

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
    const targetFov = THREE.MathUtils.lerp(74, def.adsFov, eased);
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
    this.root.position.y += bobY + player.swayY * 0.55 - (1 - this.raise) * 0.3 - dip;
    this.root.position.z += this.kickZ;
    this.root.rotation.set(
      this.kickRot + player.swayY * 1.8 + dip * 2,
      -player.swayX * 2.2 + (1 - eased) * 0.34,
      player.swayX * 1.4,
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
