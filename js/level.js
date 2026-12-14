import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createMaterials } from './materials.js';
import * as P from './props.js';

// ---------------------------------------------------------------------------
// CONTAINMENT - Sector 07 dockside container terminal, overcast dusk.
// Everything is built from generated textures and geometry: no downloads.
// ---------------------------------------------------------------------------

const BOUNDS = 38;

const _box3 = new THREE.Box3();

// Merge a prop group into one mesh per material to keep the draw call count low.
function mergeGroup(group) {
  const buckets = new Map();
  const meshes = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  if (!meshes.length) return group;

  for (const mesh of meshes) {
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const src = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();
    const key = mesh.material?.uuid || 'default';
    const bucket = buckets.get(key) || { material: mesh.material, geos: [] };
    bucket.geos.push(src);
    buckets.set(key, bucket);
  }

  const merged = new THREE.Group();
  try {
    for (const { material, geos } of buckets.values()) {
      const geometry = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!geometry) throw new Error('merge failed');
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      merged.add(mesh);
    }
  } catch (err) {
    return group;
  }
  return merged;
}

export function buildLevel(world) {
  const scene = world.scene;
  const m = createMaterials();
  const paint = Array.isArray(m.container) && m.container.length ? m.container : [m.steelPainted];

  // Clone a material with a higher texture repeat, for very large surfaces.
  const tiled = (base, rx, ry) => {
    const mat = base.clone();
    for (const key of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) {
      if (base[key]) {
        mat[key] = base[key].clone();
        mat[key].repeat.set(rx, ry);
        mat[key].needsUpdate = true;
      }
    }
    return mat;
  };
  const cladMat = paint[1].clone();
  cladMat.metalness = 0.2;
  cladMat.roughness = 0.84;
  cladMat.color.setHex(0x9caeb6);

  const wallMat = tiled(m.concrete, 18, 2);
  const whWallMat = tiled(m.concrete, 10, 2);
  const cityMat = m.facade.clone();
  cityMat.color.setHex(0x7f878b);
  const cityGlass = m.glassWindows.clone();
  cityGlass.color.setHex(0x8a9094);
  cityGlass.emissiveIntensity = 0.42;

  // ------------------------------------------------------------- helpers

  const add = (mesh, opts) => world._addMesh(mesh, opts);

  const plate = (w, h, d, x, y, z, material, o = {}) => {
    const geo = o.round
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(o.round, Math.min(w, h, d) * 0.3))
      : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    if (o.rx) mesh.rotation.x = o.rx;
    if (o.ry) mesh.rotation.y = o.ry;
    if (o.rz) mesh.rotation.z = o.rz;
    return world._addMesh(mesh, o);
  };

  const wallDecal = (w, h, x, y, z, ry, material) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    scene.add(mesh);
    return mesh;
  };

  const decal = (w, d, x, z, material, ry = 0) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = ry;
    mesh.position.set(x, 0.02, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };

  // Local box collider for a placed prop, in world space.
  const solidBox = (w, h, d, x, y, z, ry = 0) => {
    const c = Math.abs(Math.cos(ry));
    const s = Math.abs(Math.sin(ry));
    const hx = (w * c + d * s) / 2;
    const hz = (w * s + d * c) / 2;
    world.solids.push(
      new THREE.Box3(
        new THREE.Vector3(x - hx, y - h / 2, z - hz),
        new THREE.Vector3(x + hx, y + h / 2, z + hz),
      ),
    );
  };

  // Place a prop group. colliders: true (one box round it), false, or a list of
  // [width, height, depth, offsetX, offsetZ, offsetY] in local space.
  const place = (group, { x = 0, z = 0, y = 0, ry = 0, colliders = true, los = true } = {}) => {
    if (!group) return null;
    const g = mergeGroup(group);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    scene.add(g);
    const meshes = [];
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        meshes.push(o);
      }
    });
    if (los) for (const mesh of meshes) world.hitMeshes.push(mesh);

    if (colliders === true) {
      _box3.setFromObject(g);
      world.solids.push(_box3.clone());
    } else if (Array.isArray(colliders)) {
      for (const [w, h, d, ox = 0, oz = 0, oy = 0] of colliders) {
        const cx = x + ox * Math.cos(ry) + oz * Math.sin(ry);
        const cz = z - ox * Math.sin(ry) + oz * Math.cos(ry);
        solidBox(w, h, d, cx, y + oy + h / 2, cz, ry);
      }
    }
    return g;
  };

  const decor = (mesh) => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
    return mesh;
  };

  // ------------------------------------------------------------ atmosphere

  scene.background = new THREE.Color(0x54636c);
  scene.fog = new THREE.FogExp2(0x7c8a90, 0.0058);

  {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 512;
    const g = canvas.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#121d29');
    grad.addColorStop(0.26, '#2a3b4a');
    grad.addColorStop(0.46, '#4a5d6a');
    grad.addColorStop(0.63, '#72808a');
    grad.addColorStop(0.77, '#9b9187');
    grad.addColorStop(0.88, '#c79e7d');
    grad.addColorStop(1.0, '#e2b68d');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 512);

    // dither the gradient, otherwise 8-bit banding shows as rings on the dome
    const img = g.getImageData(0, 0, 32, 512);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 3.4;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
    }
    g.putImageData(img, 0, 0);

    // soft, broken cloud deck just above the horizon
    for (let i = 0; i < 46; i++) {
      const y = 110 + Math.random() * 200;
      const width = 5 + Math.random() * 24;
      const x = Math.random() * 32;
      const a = 0.012 + Math.random() * 0.028;
      g.fillStyle = `rgba(232,228,222,${a.toFixed(3)})`;
      g.fillRect(x, y, width, 1 + Math.random() * 3);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(230, 32, 20),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    scene.add(sky);
  }

  {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const g = canvas.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,244,225,1)');
    grad.addColorStop(0.14, 'rgba(255,215,160,0.9)');
    grad.addColorStop(0.42, 'rgba(255,158,92,0.3)');
    grad.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    glow.position.set(96, 14, 40);
    glow.scale.set(64, 64, 1);
    scene.add(glow);
  }

  // ---------------------------------------------------------------- lights

  const hemi = new THREE.HemisphereLight(0xa6c0d4, 0x45403a, 0.45);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd9bd, 4.0);
  sun.position.set(62, 20, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -42;
  sun.shadow.camera.right = 42;
  sun.shadow.camera.top = 42;
  sun.shadow.camera.bottom = -42;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 160;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0x86a8c8, 0.16);
  fill.position.set(-46, 26, -34);
  scene.add(fill);

  // soft glow cards and light shafts so the lamps read at a distance
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 64;
  {
    const g = glowCanvas.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,240,214,1)');
    grd.addColorStop(0.25, 'rgba(255,196,130,0.55)');
    grd.addColorStop(1, 'rgba(255,160,80,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;

  const lampGlow = (x, y, z, size = 2.4) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    sprite.position.set(x, y, z);
    sprite.scale.set(size, size, 1);
    scene.add(sprite);
  };

  const lampShaft = (x, y, z, height, radius) => {
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, radius, height, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffcf9c,
        transparent: true,
        opacity: 0.02,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      }),
    );
    cone.position.set(x, y - height / 2, z);
    scene.add(cone);
  };

  const lamp = (x, y, z, color = 0xffb066, intensity = 46, distance = 34) => {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  };

  // ---------------------------------------------------------------- ground

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), m.asphalt);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  world.hitMeshes.push(ground);

  // concrete apron in front of the warehouse and along the quay
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(50, 15), m.concreteFloor);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, 0.008, -15.2);
  apron.receiveShadow = true;
  scene.add(apron);
  world.hitMeshes.push(apron);

  const quay = new THREE.Mesh(new THREE.PlaneGeometry(13, 80), m.concrete);
  quay.rotation.x = -Math.PI / 2;
  quay.position.set(31.5, 0.009, 0);
  quay.receiveShadow = true;
  scene.add(quay);
  world.hitMeshes.push(quay);

  // yard paint
  decal(0.34, 46, -6.5, -4, m.roadPaint, 0);
  decal(0.34, 46, 6.5, -4, m.roadPaint, 0);
  decal(26, 0.34, 0, -10.5, m.roadPaint, 0);
  decal(3.2, 6, 0, 12, m.stencil, 0);

  // drain grates set into the concrete
  for (const [gx, gz] of [[24, -12], [24, 6], [-16, 2]]) {
    plate(1.2, 0.08, 0.7, gx, 0.03, gz, m.steelDark, { solid: false, los: false, cast: false });
    for (let i = 0; i < 4; i++) {
      plate(1.0, 0.1, 0.06, gx, 0.05, gz - 0.24 + i * 0.16, m.steelDark, {
        solid: false,
        los: false,
        cast: false,
      });
    }
  }

  // ---------------------------------------------------- warehouse (north)

  const WH = { x0: -23, x1: 23, zBack: -38, zFront: -22.5, h: 9.4 };

  plate(46.5, 0.5, 15.6, 0, 9.4, -30.2, m.steelDark, { los: false });
  plate(46, 9.4, 1.0, 0, 4.7, -37.6, whWallMat);
  plate(1.0, 9.4, 15.4, -23.0, 4.7, -30.2, whWallMat);
  plate(1.0, 9.4, 15.4, 23.0, 4.7, -30.2, whWallMat);

  const whFloor = new THREE.Mesh(new THREE.PlaneGeometry(45, 14.4), m.concreteFloor);
  whFloor.rotation.x = -Math.PI / 2;
  whFloor.position.set(0, 0.014, -30.2);
  whFloor.receiveShadow = true;
  scene.add(whFloor);

  // front wall: three door openings with concrete piers and steel lintels
  const doorX = [-14, 0, 14];
  const doorW = 5.4;
  const doorH = 5.8;
  const piers = [
    [-20.15, 6.3],
    [-7.35, 7.0],
    [7.35, 7.0],
    [20.15, 6.3],
  ];
  for (const [px, pw] of piers) {
    plate(pw, 2.4, 1.0, px, 1.2, WH.zFront, m.concrete);
    plate(pw, 7.0, 1.0, px, 5.9, WH.zFront, cladMat);
    plate(pw + 0.3, 0.5, 1.3, px, 2.55, WH.zFront, m.concrete, { solid: false });
  }
  for (const dx of doorX) {
    plate(doorW + 0.6, 3.6, 1.0, dx, 7.6, WH.zFront, cladMat, {
      solid: false,
    });
    plate(doorW + 0.9, 0.35, 1.4, dx, doorH + 0.2, WH.zFront, m.steelDark, { solid: false });
    // roller shutter housing and a partly raised shutter
    plate(doorW + 0.7, 0.75, 0.9, dx, doorH - 0.1, WH.zFront - 0.25, m.steelDark, {
      solid: false,
      los: false,
    });
    if (dx !== 0) {
      plate(doorW, 2.6, 0.12, dx, doorH - 1.75, WH.zFront - 0.3, m.steelPainted, {
        solid: false,
      });
      for (let i = 0; i < 7; i++) {
        plate(doorW - 0.1, 0.04, 0.16, dx, doorH - 2.9 + i * 0.32, WH.zFront - 0.36, m.steelDark, {
          solid: false,
          los: false,
          cast: false,
        });
      }
    }
  }

  // canopy over the loading bays
  plate(46, 0.4, 4.2, 0, 6.5, -20.6, m.steelDark, { los: true });
  plate(45.6, 0.22, 0.3, 0, 6.28, -18.6, m.hazard, { los: false, cast: false });
  for (const px of [-20, -8, 8, 20]) {
    plate(0.28, 6.3, 0.28, px, 3.15, -19.1, m.steelDark, { los: false });
    plate(0.7, 0.12, 0.7, px, 0.06, -19.1, m.steelDark, { solid: false, los: false });
  }

  // loading dock platform and ramp
  plate(30, 1.1, 5, 0, 0.55, -20, m.concrete);
  plate(30.4, 0.16, 5.4, 0, 1.16, -20, m.hazard, { los: false, cast: false });
  world._addRamp(9, -15.25, 6, 4.5, 1.1, 'negZ', m.hazard);
  // steps on the other side of the platform
  for (let i = 0; i < 4; i++) {
    plate(2.6, 0.27, 0.5, -10.5, 0.14 + i * 0.27, -17.65 - i * 0.02, m.concrete, {
      solid: false,
      los: false,
    });
  }

  // warehouse interior: mezzanine, racks, lamps, pipes
  plate(44, 0.35, 3.2, 0, 4.6, -36, m.steelDark, { los: false });
  plate(44, 0.08, 0.12, 0, 5.6, -34.45, m.steelPainted, { solid: false, los: false });
  for (let i = 0; i < 11; i++) {
    plate(0.08, 1.0, 0.08, -21 + i * 4.2, 5.1, -34.45, m.steelPainted, {
      solid: false,
      los: false,
      cast: false,
    });
  }
  for (const [px, pz, len] of [[-18, -36.6, 9], [6, -36.6, 11], [17.6, -30, 12]]) {
    const pipe = P.makePipeRun(m, { length: len });
    place(pipe, {
      x: px,
      y: 5.9,
      z: pz,
      ry: px > 15 ? Math.PI / 2 : 0,
      colliders: false,
      los: false,
    });
  }

  // stores and clutter inside the shed, under the mezzanine
  for (const [cx, cz, cs] of [
    [-18.2, -34.4, 1.4],
    [-16.5, -34.0, 1.1],
    [-17.3, -35.7, 1.2],
    [5.8, -35.0, 1.5],
    [7.5, -34.4, 1.2],
    [17.2, -26.8, 1.3],
    [15.7, -26.0, 1.1],
  ]) {
    place(P.makeCrate(m, { size: cs }), { x: cx, z: cz, ry: cx * 0.13, colliders: true });
  }
  place(P.makePallet(m, { loaded: true }), { x: -6, z: -33.4, colliders: true });
  place(P.makePallet(m, { loaded: false }), { x: 12.5, z: -31, colliders: false });
  place(P.makeBarrel(m), { x: 20.6, z: -30.6, colliders: true });
  place(P.makeBarrel(m), { x: 20.6, z: -29.6, colliders: true });

  for (const lx of [-13, 0, 13]) {
    plate(1.7, 0.18, 0.6, lx, 6.7, -27, m.steelDark, { solid: false, los: false });
    plate(1.5, 0.06, 0.42, lx, 6.58, -27, new THREE.MeshStandardMaterial({
      color: 0x181a18,
      emissive: 0xffc48a,
      emissiveIntensity: 3.4,
    }), { solid: false, los: false, cast: false });
    lamp(lx, 6.1, -27, 0xffb571, 40, 26);
    lampGlow(lx, 6.55, -27, 2.6);
    lampShaft(lx, 6.55, -27, 5.6, 3.4);
  }
  // ceiling trusses
  for (let i = 0; i < 6; i++) {
    plate(44, 0.18, 0.18, 0, 9.0, -36.8 + i * 2.6, m.steelDark, {
      solid: false,
      los: false,
      cast: false,
    });
  }
  for (const tx of [-15, 0, 15]) {
    plate(0.14, 0.14, 14, tx, 9.16, -30, m.steelDark, { solid: false, los: false, cast: false });
  }

  // wall fittings: AC units, downpipes, cable tray, signs
  place(P.makeACUnit(m), { x: 21.2, y: 4.2, z: -26, ry: -Math.PI / 2, colliders: false, los: false });
  place(P.makeACUnit(m), { x: 21.2, y: 4.2, z: -31, ry: -Math.PI / 2, colliders: false, los: false });
  for (const dx of [-22.2, 22.2]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 9, 8), m.steelPainted);
    pipe.position.set(dx, 4.5, -22.9);
    add(pipe, { solid: false, los: false });
  }
  plate(43, 0.26, 0.5, 0, 8.4, -22.2, m.steelPainted, { solid: false, los: false, cast: false });

  {
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 256;
    const g = signCanvas.getContext('2d');
    g.fillStyle = '#232a26';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(206,164,48,0.85)';
    g.fillRect(0, 196, 512, 18);
    for (let x = -40; x < 552; x += 44) {
      g.beginPath();
      g.moveTo(x, 214);
      g.lineTo(x + 20, 214);
      g.lineTo(x + 40, 256);
      g.lineTo(x + 20, 256);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#ded6bd';
    g.font = 'bold 96px sans-serif';
    g.textAlign = 'center';
    g.fillText('SECTOR 07', 256, 116);
    g.font = 'bold 28px monospace';
    g.fillStyle = 'rgba(222,214,189,0.7)';
    g.fillText('AUTHORISED PERSONNEL ONLY', 256, 160);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(10,12,10,${(Math.random() * 0.22).toFixed(3)})`;
      g.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
    }
    const tex = new THREE.CanvasTexture(signCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.4, 4.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }),
    );
    sign.position.set(0, 4.4, -22.44);
    scene.add(sign);
    world.hitMeshes.push(sign);
  }

  // ------------------------------------------------------------- quay (east)

  plate(0.9, 2.6, 78, 38.9, -1.2, 0, m.concrete, { los: false });
  plate(0.7, 0.9, 78, 38.2, 0.45, 0, m.concrete);
  plate(1.4, 0.3, 78, 38.2, 0.95, 0, m.curb, { solid: false, los: false });

  {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(150, 320), m.water);
    water.rotation.x = -Math.PI / 2;
    water.position.set(108, -1.55, 0);
    water.receiveShadow = false;
    scene.add(water);
  }

  // quay railing, merged into a single group
  {
    const railing = new THREE.Group();
    const railMat = m.steelPainted;
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.05, 8);
    for (let z = -37; z <= 37; z += 3) {
      const post = new THREE.Mesh(postGeo, railMat);
      post.position.set(37.9, 1.0, z);
      railing.add(post);
    }
    for (const ry of [1.5, 1.05]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 75), railMat);
      bar.position.set(37.9, ry, 0);
      railing.add(bar);
    }
    place(railing, { x: 0, y: 0, z: 0, colliders: false, los: false });
  }
  for (let z = -34; z <= 34; z += 8.5) {
    place(P.makeBollard(m), { x: 36.6, z, colliders: false, los: false });
  }

  // ------------------------------------------------------ south wall + gate

  plate(31, 8.4, 1.2, -22.5, 4.2, 38.2, wallMat);
  plate(31, 8.4, 1.2, 22.5, 4.2, 38.2, wallMat);
  plate(31.6, 0.4, 1.7, -22.5, 8.45, 38.2, m.steelDark, { los: false, cast: false });
  plate(31.6, 0.4, 1.7, 22.5, 8.45, 38.2, m.steelDark, { los: false, cast: false });
  plate(1.3, 8.4, 1.2, -37.5, 4.2, 38.2, wallMat);
  plate(1.3, 8.4, 1.2, 37.5, 4.2, 38.2, wallMat);
  // gate posts and chain link gate
  for (const gx of [-7.2, 7.2]) {
    plate(0.8, 3.2, 0.8, gx, 1.6, 38.2, m.steelDark);
    plate(1.2, 0.3, 1.2, gx, 0.15, 38.2, m.concrete, { solid: false, los: false });
  }
  for (let i = 0; i < 4; i++) {
    place(P.makeFencePanel(m, { length: 3.4, height: 2.6 }), {
      x: -5.2 + i * 3.5,
      z: 38.0,
      y: 0.25,
      colliders: false,
      los: false,
    });
  }
  solidBox(14, 2.9, 0.4, 0, 1.45, 38.0);

  // guard hut
  plate(3.4, 0.25, 3.4, 12, 0.12, 33.6, m.concrete, { los: false });
  plate(3.2, 2.4, 3.2, 12, 1.35, 33.6, m.concrete);
  plate(3.6, 0.3, 3.6, 12, 2.62, 33.6, m.steelDark, { solid: false, los: false });
  {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), m.glassWindows);
    win.position.set(12, 1.9, 31.98);
    scene.add(win);
    const win2 = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), m.glassWindows);
    win2.position.set(12, 1.9, 35.22);
    win2.rotation.y = Math.PI;
    scene.add(win2);
  }

  // --------------------------------------------------------------- west wall

  plate(1.2, 8.4, 78, -38.2, 4.2, 0, wallMat);
  plate(1.7, 0.4, 78.6, -38.2, 8.45, 0, m.steelDark, { los: false, cast: false });
  for (let z = -30; z <= 34; z += 8) {
    plate(0.5, 8.4, 0.4, -37.7, 4.2, z, m.concrete, { cast: false });
  }

  // north wall behind the warehouse stays out of sight, add the roof line detail
  plate(78, 0.5, 1.2, 0, 9.6, -38.4, m.steelDark, { los: false, cast: false });

  // ------------------------------------------------------------ gantry crane

  place(P.makeGantryCrane(m), {
    x: -20,
    z: 8,
    ry: 0,
    colliders: [
      [1.5, 3, 1.5, -10, -6.5],
      [1.5, 3, 1.5, -10, 6.5],
      [1.5, 3, 1.5, 10, -6.5],
      [1.5, 3, 1.5, 10, 6.5],
    ],
  });

  // crane rails set into the yard
  for (const rz of [1.5, 14.5]) {
    plate(34, 0.12, 0.35, -20, 0.06, rz, m.steelDark, { solid: false, los: false, cast: false });
  }

  // ------------------------------------------------------------ containers

  const stack = (x, z, variant, ry, levels = 1, opts = {}) => {
    for (let i = 0; i < levels; i++) {
      place(P.makeContainer(m, { variant }), {
        x,
        z,
        y: i * 2.6,
        ry,
        colliders: i === 0 ? true : false,
        los: true,
      });
    }
    if (opts.reefer) {
      place(P.makeReeferUnit(m), {
        x: x + (opts.reeferX || 0),
        z: z + (opts.reeferZ || 0),
        y: 0,
        ry,
        colliders: false,
        los: false,
      });
    }
  };

  // west lane: stacks along the quay wall side of the yard
  stack(-33, -24, 0, Math.PI / 2, 2);
  stack(-33, -16, 2, Math.PI / 2, 1);
  stack(-33, 26, 1, Math.PI / 2, 2, { reefer: true, reeferX: 0.4, reeferZ: -3.4 });
  stack(-26, 32, 3, 0, 1);

  // centre-west cluster behind the crane
  stack(-12, 24, 4, 0, 2);
  stack(-4, 28, 1, Math.PI / 2, 1);

  // east lane near the quay
  stack(28, -30, 3, 0, 2);
  stack(28, -21, 0, Math.PI / 2, 1);
  stack(29, 22, 2, 0, 2);
  stack(20, 30, 4, Math.PI / 2, 1);

  // north-east pocket
  stack(18, -31, 1, 0, 1);

  // mid-yard cover on the east lane
  stack(14, -1, 2, Math.PI / 2, 1);

  // ------------------------------------------------------------- vehicles

  place(P.makeTruckTrailer(m), {
    x: 15,
    z: 34,
    ry: 0,
    colliders: [
      [12.2, 3.0, 2.9, 0, 0],
      [3.4, 1.2, 2.6, -4.2, 0],
    ],
  });
  place(P.makeForklift(m), { x: 8.5, z: -9.5, ry: Math.PI * 0.5, colliders: true });

  // -------------------------------------------------------- yard furniture

  // loading dock clutter
  place(P.makePallet(m, { loaded: true }), { x: -7.5, z: -13.2, ry: 0.2, colliders: true });
  place(P.makePallet(m, { loaded: false }), { x: -6.2, z: -11.8, ry: -0.5, colliders: false });
  place(P.makeCrate(m, { size: 1.5 }), { x: -9.4, z: -12.9, ry: 0.3, colliders: true });
  place(P.makeCrate(m, { size: 1.1 }), { x: -9.9, z: -11.4, ry: -0.2, colliders: true });
  place(P.makeSpool(m), { x: 5.5, z: -12.5, ry: 0.4, colliders: true });
  place(P.makeBarrel(m), { x: 12.4, z: -12.2, colliders: true });
  place(P.makeBarrel(m), { x: 13.3, z: -11.6, colliders: true });
  place(P.makeBarrel(m), { x: 12.8, z: -13.1, colliders: true });

  // centre cover
  place(P.makeJerseyBarrier(m), { x: -3.6, z: -0.5, ry: 0.1, colliders: true });
  place(P.makeJerseyBarrier(m), { x: -6.2, z: 1.6, ry: 1.4, colliders: true });
  place(P.makeJerseyBarrier(m), { x: 13, z: 4, ry: -0.2, colliders: true });
  place(P.makeJerseyBarrier(m), { x: 15.6, z: 6.6, ry: 1.2, colliders: true });
  place(P.makeSandbagWall(m, { cols: 5, rows: 3 }), { x: 4.5, z: 14, ry: 0.1, colliders: true });
  place(P.makeSandbagWall(m, { cols: 4, rows: 3 }), { x: -14, z: -3, ry: 1.4, colliders: true });
  place(P.makeSandbagWall(m, { cols: 4, rows: 2 }), { x: 22, z: 12, ry: 0, colliders: true });

  place(P.makeTireStack(m, { count: 3 }), { x: -24, z: -6, colliders: true });
  place(P.makeTireStack(m, { count: 2 }), { x: -25.2, z: -5.2, colliders: false });
  place(P.makeTireStack(m, { count: 3 }), { x: 31, z: -8, colliders: true });
  place(P.makePalletStack(m), { x: 6.5, z: 20, ry: 0.3, colliders: true });
  place(P.makePalletStack(m), { x: -21, z: 18, ry: -0.4, colliders: true });
  place(P.makeCrate(m, { size: 1.3 }), { x: -30, z: 12, ry: 0.2, colliders: true });
  place(P.makeCrate(m, { size: 1.4 }), { x: -29, z: 13.4, ry: -0.3, colliders: true });
  place(P.makeCrate(m, { size: 1.2 }), { x: 26, z: -12, ry: 0.5, colliders: true });
  place(P.makeSpool(m), { x: -18, z: 30, ry: 0.9, colliders: true });
  place(P.makeBarrel(m), { x: 30.5, z: 16, colliders: true });
  place(P.makeBarrel(m), { x: 29.6, z: 16.8, colliders: true });
  place(P.makeBarrel(m), { x: -19, z: 12, colliders: true });

  // traffic cones along the lane
  for (const [cx, cz] of [[-8, 16], [-7, 18], [-5.8, 20], [10, -4], [11.2, -2.5]]) {
    place(P.makeCone(m), { x: cx, z: cz, colliders: false, los: false });
  }

  // wet ground
  for (const [px, pz, pr] of [
    [6, 6, 2.4],
    [-14, 12, 1.7],
    [24, -6, 2.1],
    [-2, -16, 1.5],
    [10, 24, 1.9],
    [-27, -8, 1.6],
    [30, 4, 1.8],
  ]) {
    place(P.makePuddle(m, { radius: pr }), { x: px, z: pz, colliders: false, los: false });
  }

  // light masts with sodium lamps
  const masts = [
    [-30, -12, Math.PI * 0.15],
    [26, 10, -Math.PI * 0.2],
    [-6, 30, Math.PI],
    [20, -26, Math.PI * 0.9],
  ];
  for (const [mx, mz, mry] of masts) {
    place(P.makeLightMast(m, { height: 7.4 }), {
      x: mx,
      z: mz,
      ry: mry,
      colliders: [[0.45, 5, 0.45]],
      los: false,
    });
    lamp(mx, 7.1, mz, 0xffb066, 52, 32);
    lampGlow(mx, 7.35, mz, 3.6);
    lampShaft(mx, 7.35, mz, 7.2, 5.2);
  }

  // fence run along the west yard edge
  for (let i = 0; i < 5; i++) {
    place(P.makeFencePanel(m, { length: 3, height: 2.4 }), {
      x: -37.2,
      z: -26 + i * 3.2,
      ry: Math.PI / 2,
      colliders: false,
      los: false,
    });
  }

  // sprayed stencils on the long walls, a cheap way to add story
  wallDecal(6, 4, -37.55, 3.4, -6, Math.PI / 2, m.stencil);
  wallDecal(5, 3.2, -37.55, 2.4, 14, Math.PI / 2, m.stencil);
  wallDecal(6, 4, 6, 3.2, 37.55, Math.PI, m.stencil);
  wallDecal(5, 3.2, -14, 2.6, 37.55, Math.PI, m.stencil);

  // low concrete kerbs defining the loading apron
  plate(30, 0.28, 0.4, 0, 0.14, -17.4, m.curb, { solid: false, los: false });
  plate(0.4, 0.28, 24, -8.5, 0.14, 22, m.curb, { solid: false, los: false });

  // ------------------------------------------------- far harbour and city

  // container ship at the berth
  {
    const ship = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 44), m.steelDark);
    hull.position.set(0, 1.4, 0);
    ship.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.5, 43), m.steelPainted);
    deck.position.set(0, 4, 0);
    ship.add(deck);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(8.2, 2.5, 6),
          paint[(r + c) % paint.length],
        );
        box.position.set(-1, 5.4 + c * 2.5, -17 + r * 6.6);
        ship.add(box);
      }
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 6), m.facade);
    bridge.position.set(0, 8, 18);
    ship.add(bridge);
    ship.position.set(62, -1.4, -6);
    decor(ship);
  }

  // ship-to-shore cranes across the water
  for (const cz of [-42, 44]) {
    const crane = new THREE.Group();
    for (const ox of [-5, 5]) {
      for (const oz of [-3, 3]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(1.1, 26, 1.1), m.steelDark);
        leg.position.set(ox, 13, oz);
        crane.add(leg);
      }
    }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(38, 2.2, 3), m.steelDark);
    boom.position.set(-8, 26, 0);
    crane.add(boom);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 12, 4), m.steelDark);
    tower.position.set(6, 32, 0);
    crane.add(tower);
    crane.position.set(50, -1.4, cz);
    decor(crane);
  }

  // distant city blocks, hazed by fog
  {
    const city = new THREE.Group();
    for (let i = 0; i < 30; i++) {
      const angle = (i / 30) * Math.PI * 2;
      if (Math.cos(angle) > 0.35) continue; // keep the harbour open
      const radius = 108 + Math.random() * 55;
      const w = 12 + Math.random() * 22;
      const d = 12 + Math.random() * 22;
      const h = 14 + Math.random() * 34;
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        Math.random() < 0.55 ? cityMat : cityGlass,
      );
      block.position.set(Math.cos(angle) * radius, h / 2 - 2, Math.sin(angle) * radius);
      block.rotation.y = Math.random() * 0.6;
      city.add(block);
    }
    // near warehouse roofs behind the north wall
    for (let i = 0; i < 6; i++) {
      const w = 16 + Math.random() * 14;
      const h = 7 + Math.random() * 8;
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, 14), cityMat);
      block.position.set(-30 + i * 14, h / 2, -58 - Math.random() * 14);
      city.add(block);
    }
    decor(city);
  }

  // floating dust and drizzle sparkle
  {
    const count = 420;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 80;
      pos[i * 3 + 1] = 0.3 + Math.random() * 9;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    // soft round sprite, otherwise the points read as hard squares
    const dustCanvas = document.createElement('canvas');
    dustCanvas.width = dustCanvas.height = 32;
    const dg = dustCanvas.getContext('2d');
    const dustGrad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    dustGrad.addColorStop(0, 'rgba(255,255,255,1)');
    dustGrad.addColorStop(0.4, 'rgba(255,255,255,0.42)');
    dustGrad.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = dustGrad;
    dg.fillRect(0, 0, 32, 32);
    const dustTex = new THREE.CanvasTexture(dustCanvas);
    dustTex.colorSpace = THREE.SRGBColorSpace;

    const dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: dustTex,
        color: 0xdbe4e4,
        size: 0.085,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    scene.add(dust);
  }

  // ------------------------------------------------------- gameplay points

  world._spawns = [
    [-33, -30],
    [32, -30],
    [-33, 30],
    [34, 32],
    [0, 34],
    [-33, 0],
    [34, 2],
    [-10, -33],
    [10, -33],
    [-24, -20],
    [26, 26],
    [18, -20],
    [0, -32],
  ];
  world._extraCover = [
    [0, 0, 16],
    [0, 0, 30],
    [-6, 0, 12],
    [10, 0, 18],
    [-16, 0, 26],
    [20, 0, 8],
    [0, 0, -12],
    [-12, 0, -6],
  ];
  world.hitMeshes.push(ground);
}

// ---------------------------------------------------------------------------
