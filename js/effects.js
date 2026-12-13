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

// Pooled tracers and impact sparks. No per-shot allocation.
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

    this.cursor = 0;
    this.impactCursor = 0;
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
  }
}
