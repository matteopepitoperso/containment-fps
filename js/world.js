import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildLevel } from './level.js';

const BOUNDS = 38;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

// ---------------------------------------------------------------------------
// The world owns the level geometry queries the rest of the game needs:
// collision boxes, ramp heights, line of sight and AI points.
// The scene itself is built by level.js.
// ---------------------------------------------------------------------------

export class World {
  constructor(scene) {
    this.scene = scene;
    this.solids = [];
    this.hitMeshes = [];
    this.ramps = [];
    this.coverPoints = [];
    this.patrolPoints = [];
    this.spawnPoints = [];
    this.bounds = BOUNDS;

    this._ray = new THREE.Raycaster();
    this._spawns = [];
    this._extraCover = [];

    buildLevel(this);
    this._buildPoints();
  }

  // --------------------------------------------------------------- geometry

  _addMesh(mesh, { solid = true, los = true, cast = true, receive = true } = {}) {
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    this.scene.add(mesh);
    if (los) this.hitMeshes.push(mesh);
    if (solid) {
      mesh.updateMatrixWorld(true);
      this.solids.push(new THREE.Box3().setFromObject(mesh));
    }
    return mesh;
  }

  _box(w, h, d, x, y, z, mat, opts = {}) {
    const radius = Math.min(0.04, Math.min(w, h, d) * 0.2);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat);
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    return this._addMesh(mesh, opts);
  }

  _addRamp(cx, cz, width, length, height, rising, mat) {
    const slope = Math.hypot(length, height);
    const angle = Math.atan2(height, length);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, slope), mat);
    mesh.position.set(cx, height / 2 - 0.05, cz);
    mesh.rotation.x = angle;
    this._addMesh(mesh, { solid: false });

    this.ramps.push({
      minX: cx - width / 2,
      maxX: cx + width / 2,
      minZ: cz - length / 2,
      maxZ: cz + length / 2,
      height,
      axis: 'z',
      rising,
    });
  }

  // ----------------------------------------------------------------- points

  _buildPoints() {
    const cover = [];

    const tryAdd = (x, z) => {
      if (Math.abs(x) > 36.4 || Math.abs(z) > 36.4) return;
      if (!this.pointFree(x, z, 0.7)) return;
      if (this.groundHeightAt(x, z) > 0.35) return;
      for (const p of cover) {
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < 6.5) return;
      }
      cover.push(new THREE.Vector3(x, 0, z));
    };

    for (const s of this.solids) {
      if (s.min.y > 0.5) continue;
      if (s.max.y < 0.85) continue;
      const cx = (s.min.x + s.max.x) / 2;
      const cz = (s.min.z + s.max.z) / 2;
      const hx = (s.max.x - s.min.x) / 2;
      const hz = (s.max.z - s.min.z) / 2;
      if (hx > 16 || hz > 16) continue;
      tryAdd(cx, s.max.z + 1.2);
      tryAdd(cx, s.min.z - 1.2);
      tryAdd(s.max.x + 1.2, cz);
      tryAdd(s.min.x - 1.2, cz);
      tryAdd(cx, s.max.z + 0.75);
      tryAdd(cx, s.min.z - 0.75);
      tryAdd(s.max.x + 0.75, cz);
      tryAdd(s.min.x - 0.75, cz);
    }

    for (const p of this._extraCover) {
      if (!p) continue;
      const x = p.length >= 3 ? p[0] : p[0];
      const z = p.length >= 3 ? p[2] : p[1];
      tryAdd(x, z);
    }

    this.coverPoints = cover;

    const patrol = [];
    for (let x = -32; x <= 32; x += 6.5) {
      for (let z = -34; z <= 32; z += 6.5) {
        const px = x + (Math.random() - 0.5) * 2.5;
        const pz = z + (Math.random() - 0.5) * 2.5;
        if (!this.pointFree(px, pz, 0.9)) continue;
        if (this.groundHeightAt(px, pz) > 0.2) continue;
        patrol.push(new THREE.Vector3(px, 0, pz));
      }
    }
    this.patrolPoints = patrol;

    this.spawnPoints = this._spawns
      .map(([x, z]) => new THREE.Vector3(x, 0, z))
      .filter((p) => this.pointFree(p.x, p.z, 0.9) && this.groundHeightAt(p.x, p.z) < 0.3);

    if (!this.spawnPoints.length) {
      this.spawnPoints.push(new THREE.Vector3(0, 0, 32));
    }
  }

  // -------------------------------------------------------------- collision

  groundHeightAt(x, z) {
    let h = 0;
    for (const r of this.ramps) {
      if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
      let t;
      if (r.axis === 'z') {
        t = r.rising === 'negZ'
          ? (r.maxZ - z) / (r.maxZ - r.minZ)
          : (z - r.minZ) / (r.maxZ - r.minZ);
      } else {
        t = r.rising === 'negX'
          ? (r.maxX - x) / (r.maxX - r.minX)
          : (x - r.minX) / (r.maxX - r.minX);
      }
      h = Math.max(h, Math.min(1, Math.max(0, t)) * r.height);
    }
    return h;
  }

  supportHeightAt(x, z, feetY) {
    let h = this.groundHeightAt(x, z);
    for (const s of this.solids) {
      if (s.max.y > feetY + 0.55) continue;
      if (s.max.y < h) continue;
      if (x > s.min.x - 0.3 && x < s.max.x + 0.3 && z > s.min.z - 0.3 && z < s.max.z + 0.3) {
        h = s.max.y;
      }
    }
    return h;
  }

  moveCircle(pos, dx, dz, radius, feetY, headY) {
    if (dx !== 0) {
      pos.x += dx;
      for (const s of this.solids) {
        if (s.max.y <= feetY + 0.55) continue;
        if (s.min.y >= headY) continue;
        if (pos.z + radius <= s.min.z || pos.z - radius >= s.max.z) continue;
        if (pos.x + radius <= s.min.x || pos.x - radius >= s.max.x) continue;
        pos.x = dx > 0 ? Math.min(pos.x, s.min.x - radius) : Math.max(pos.x, s.max.x + radius);
      }
    }
    if (dz !== 0) {
      pos.z += dz;
      for (const s of this.solids) {
        if (s.max.y <= feetY + 0.55) continue;
        if (s.min.y >= headY) continue;
        if (pos.x + radius <= s.min.x || pos.x - radius >= s.max.x) continue;
        if (pos.z + radius <= s.min.z || pos.z - radius >= s.max.z) continue;
        pos.z = dz > 0 ? Math.min(pos.z, s.min.z - radius) : Math.max(pos.z, s.max.z + radius);
      }
    }
    const lim = this.bounds - 0.6;
    pos.x = THREE.MathUtils.clamp(pos.x, -lim, lim);
    pos.z = THREE.MathUtils.clamp(pos.z, -lim, lim);
  }

  pointFree(x, z, radius = 0.4) {
    for (const s of this.solids) {
      if (s.min.y > 1.6) continue;
      if (s.max.y < 0.2) continue;
      if (x + radius > s.min.x && x - radius < s.max.x && z + radius > s.min.z && z - radius < s.max.z) {
        return false;
      }
    }
    return true;
  }

  lineOfSight(from, to) {
    const dir = _v1.subVectors(to, from);
    const dist = dir.length();
    if (dist < 0.001) return true;
    dir.divideScalar(dist);
    this._ray.set(from, dir);
    this._ray.near = 0.1;
    this._ray.far = Math.max(0.2, dist - 0.2);
    return this._ray.intersectObjects(this.hitMeshes, false).length === 0;
  }

  findCover(from, threat) {
    let best = null;
    let bestScore = Infinity;
    _v2.set(from.x, 1.2, from.z);
    _v3.set(threat.x, 1.45, threat.z);

    for (const p of this.coverPoints) {
      const d2 = (p.x - from.x) ** 2 + (p.z - from.z) ** 2;
      if (d2 < 9 || d2 > 680) continue;
      if (!this.pointFree(p.x, p.z, 0.5)) continue;
      _v2.x = p.x;
      _v2.z = p.z;
      const hidden = !this.lineOfSight(_v2, _v3);
      const score = Math.sqrt(d2) + (hidden ? 0 : 30) + Math.random() * 4;
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    return best;
  }
}
