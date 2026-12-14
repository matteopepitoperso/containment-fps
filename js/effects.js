import * as THREE from 'three';

function radialTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,240,210,0.9)');
  grd.addColorStop(0.55, 'rgba(255,170,80,0.35)');
  grd.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function bulletHoleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');

  const grd = g.createRadialGradient(32, 32, 1, 32, 32, 27);
  grd.addColorStop(0, 'rgba(5, 5, 5, 0.98)');
  grd.addColorStop(0.4, 'rgba(18, 16, 14, 0.92)');
  grd.addColorStop(1, 'rgba(26, 24, 20, 0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 27, 0, Math.PI * 2);
  g.fill();

  g.strokeStyle = 'rgba(18, 16, 14, 0.5)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 10 + Math.random() * 17;
    g.beginPath();
    g.moveTo(32, 32);
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function smokeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(210, 205, 195, 0.55)');
  grd.addColorStop(0.5, 'rgba(185, 180, 170, 0.22)');
  grd.addColorStop(1, 'rgba(170, 165, 155, 0)');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 30, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Pooled tracers, impacts, bullet holes, muzzle smoke and shell casings.
export class Effects {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.frustumCulled = false;
    scene.add(this.group);

    this.tracerPool = [];
    for (let i = 0; i < 30; i++) {
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, -1),
      ]);
      const material = new THREE.LineBasicMaterial({
        color: 0xffd489,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geometry, material);
      line.visible = false;
      line.frustumCulled = false;
      this.group.add(line);
      this.tracerPool.push({ line, life: 0, max: 0.08, active: false });
    }

    this.impactTex = radialTexture();
    this.impactPool = [];
    for (let i = 0; i < 24; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.impactTex,
        color: 0xffca8a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.scale.setScalar(0.12);
      this.group.add(sprite);
      this.impactPool.push({ sprite, life: 0, max: 0.16, active: false, size: 0.4 });
    }

    this.holeTex = bulletHoleTexture();
    this.holeGeo = new THREE.PlaneGeometry(1, 1);
    this.holePool = [];
    for (let i = 0; i < 40; i++) {
      const material = new THREE.MeshBasicMaterial({
        map: this.holeTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      const mesh = new THREE.Mesh(this.holeGeo, material);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.holePool.push({ mesh, life: 0, max: 26, active: false });
    }

    this.smokeTex = smokeTexture();
    this.smokePool = [];
    for (let i = 0; i < 20; i++) {
      const material = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0xc8c2b6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      this.group.add(sprite);
      this.smokePool.push({
        sprite,
        life: 0,
        max: 1,
        active: false,
        drift: new THREE.Vector3(),
      });
    }

    const brass = new THREE.MeshStandardMaterial({
      color: 0xc9a15a,
      metalness: 0.85,
      roughness: 0.32,
    });
    const shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8);
    this.shellPool = [];
    for (let i = 0; i < 22; i++) {
      const mesh = new THREE.Mesh(shellGeo, brass);
      mesh.visible = false;
      mesh.castShadow = false;
      this.group.add(mesh);
      this.shellPool.push({
        mesh,
        velocity: new THREE.Vector3(),
        spin: new THREE.Vector3(),
        life: 0,
        max: 1.4,
        active: false,
        floorY: 0,
      });
    }

    this.cursor = 0;
    this.impactCursor = 0;
    this.holeCursor = 0;
    this.smokeCursor = 0;
    this.shellCursor = 0;
  }

  tracer(from, to, color = 0xffd489, life = 0.08) {
    let t = this.tracerPool[this.cursor];
    for (let i = 0; i < this.tracerPool.length; i++) {
      const candidate = this.tracerPool[(this.cursor + i) % this.tracerPool.length];
      if (!candidate.active) { t = candidate; break; }
    }
    this.cursor = (this.cursor + 1) % this.tracerPool.length;

    const pos = t.line.geometry.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    t.line.geometry.computeBoundingSphere();

    t.line.material.color.setHex(color);
    t.line.material.opacity = 0.9;
    t.line.visible = true;
    t.active = true;
    t.life = life;
    t.max = life;
  }

  impact(position, normal, color = 0xffca8a, size = 0.5) {
    let p = this.impactPool[this.impactCursor];
    this.impactCursor = (this.impactCursor + 1) % this.impactPool.length;

    p.sprite.position.copy(position).addScaledVector(normal, 0.04);
    p.sprite.material.color.setHex(color);
    p.sprite.material.opacity = 1;
    p.sprite.scale.setScalar(size * 0.45);
    p.sprite.visible = true;
    p.active = true;
    p.life = 0.16;
    p.max = 0.16;
    p.size = size;
  }

  bulletHole(point, normal) {
    const d = this.holePool[this.holeCursor];
    this.holeCursor = (this.holeCursor + 1) % this.holePool.length;

    d.mesh.position.copy(point).addScaledVector(normal, 0.012);
    d.mesh.lookAt(
      point.x + normal.x,
      point.y + normal.y,
      point.z + normal.z,
    );
    d.mesh.rotateZ(Math.random() * Math.PI * 2);
    d.mesh.scale.setScalar(0.09 + Math.random() * 0.06);
    d.mesh.material.opacity = 0.92;
    d.mesh.visible = true;
    d.active = true;
    d.life = 26;
    d.max = 26;
  }

  muzzleSmoke(position, direction) {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;

    p.sprite.position.copy(position).addScaledVector(direction, 0.08);
    p.sprite.scale.setScalar(0.14 + Math.random() * 0.06);
    p.sprite.material.opacity = 0.26;
    p.sprite.visible = true;
    p.active = true;
    p.life = 0.75 + Math.random() * 0.35;
    p.max = p.life;
    p.drift.set(
      (Math.random() - 0.5) * 0.35,
      0.32 + Math.random() * 0.3,
      (Math.random() - 0.5) * 0.35,
    );
  }

  shell(from, right, up, floorY) {
    const s = this.shellPool[this.shellCursor];
    this.shellCursor = (this.shellCursor + 1) % this.shellPool.length;

    s.mesh.position
      .copy(from)
      .addScaledVector(right, 0.16 + Math.random() * 0.05)
      .addScaledVector(up, -0.13);
    s.velocity
      .copy(right)
      .multiplyScalar(1.1 + Math.random() * 0.7)
      .addScaledVector(up, 0.9 + Math.random() * 0.5);
    s.velocity.y += 0.35;
    s.spin.set(
      Math.random() * 20,
      Math.random() * 20,
      Math.random() * 20,
    );
    s.floorY = floorY;
    s.mesh.visible = true;
    s.active = true;
    s.life = 1.4;
    s.max = 1.4;
  }

  update(dt) {
    for (const t of this.tracerPool) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.line.visible = false;
        t.line.material.opacity = 0;
        continue;
      }
      t.line.material.opacity = 0.85 * (t.life / t.max);
    }

    for (const p of this.impactPool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const k = 1 - p.life / p.max;
      p.sprite.material.opacity = (1 - k) * 0.95;
      p.sprite.scale.setScalar(p.size * (0.4 + k * 1.1));
    }

    for (const d of this.holePool) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.mesh.visible = false;
        continue;
      }
      if (d.life < 2) d.mesh.material.opacity = (d.life / 2) * 0.92;
    }

    for (const p of this.smokePool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const k = 1 - p.life / p.max;
      p.sprite.position.addScaledVector(p.drift, dt);
      p.sprite.scale.setScalar(0.16 + k * 0.55);
      p.sprite.material.opacity = (1 - k) * 0.22;
    }

    for (const s of this.shellPool) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.velocity.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.velocity, dt);
      s.mesh.rotation.x += s.spin.x * dt;
      s.mesh.rotation.y += s.spin.y * dt;
      s.mesh.rotation.z += s.spin.z * dt;

      if (s.mesh.position.y < s.floorY + 0.015) {
        s.mesh.position.y = s.floorY + 0.015;
        s.velocity.y *= -0.32;
        s.velocity.x *= 0.6;
        s.velocity.z *= 0.6;
        s.spin.multiplyScalar(0.5);
      }
    }
  }

  clear() {
    this.tracerPool.forEach((t) => {
      t.active = false;
      t.line.visible = false;
      t.line.material.opacity = 0;
    });
    this.impactPool.forEach((p) => {
      p.active = false;
      p.sprite.visible = false;
    });
    this.holePool.forEach((d) => {
      d.active = false;
      d.mesh.visible = false;
    });
    this.smokePool.forEach((p) => {
      p.active = false;
      p.sprite.visible = false;
    });
    this.shellPool.forEach((s) => {
      s.active = false;
      s.mesh.visible = false;
    });
  }
}
