import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------------------------------------------------------------------------
// CONTAINMENT — dockside prop library
//
// Every builder takes (materials, opts) where `materials` is the object from
// js/materials.js. Builders return a THREE.Group whose origin is the base
// centre of the prop (y = 0 sits on the ground).
// ---------------------------------------------------------------------------

function mat(materials, ...keys) {
  for (const key of keys) {
    const value = materials && materials[key];
    if (value) return value;
  }
  return new THREE.MeshStandardMaterial({ color: 0x767b74, roughness: 0.9, metalness: 0.08 });
}

function shade(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(w, h, d, material, x = 0, y = 0, z = 0, bevel = 0) {
  const geo =
    bevel > 0
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, Math.min(w, h, d) * 0.3))
      : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  return shade(mesh);
}

function cyl(radiusTop, radiusBottom, height, segments, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
    material,
  );
  mesh.position.set(x, y, z);
  return shade(mesh);
}

function ring(radius, tube, material, x = 0, y = 0, z = 0, radial = 6, tubular = 14) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, radial, tubular), material);
  mesh.position.set(x, y, z);
  mesh.rotation.x = Math.PI / 2;
  return shade(mesh);
}

function boltRow(parent, material, count, spacing, y, z, radius = 0.024) {
  const geo = new THREE.CylinderGeometry(radius, radius, 0.03, 6);
  for (let i = 0; i < count; i++) {
    const bolt = new THREE.Mesh(geo, material);
    bolt.position.set((i - (count - 1) / 2) * spacing, y, z);
    bolt.rotation.x = Math.PI / 2;
    bolt.castShadow = true;
    bolt.receiveShadow = true;
    parent.add(bolt);
  }
}

function wheel(material, radius, width, treadMaterial, treads = 6) {
  const group = new THREE.Group();
  const tyre = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16),
    material,
  );
  tyre.rotation.z = Math.PI / 2;
  group.add(shade(tyre));

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, width + 0.02, 12),
    treadMaterial || material,
  );
  hub.rotation.z = Math.PI / 2;
  group.add(shade(hub));

  for (let i = 0; i < treads; i++) {
    const angle = (i / treads) * Math.PI * 2;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.55, 0.06, radius * 0.22),
      material,
    );
    block.position.set(0, Math.cos(angle) * radius, Math.sin(angle) * radius);
    block.rotation.x = angle;
    block.castShadow = true;
    group.add(block);
  }
  return group;
}

function pipeBetween(material, from, to, radius = 0.03) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const dir = new THREE.Vector3().subVectors(end, start);
  const length = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 6), material);
  mesh.position.copy(start).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return shade(mesh);
}

function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ------------------------------------------------------------------ container

export function makeContainer(materials, opts = {}) {
  const { variant = 0, length = 6.06, height = 2.59, width = 2.44 } = opts;
  const palette = Array.isArray(materials && materials.container) ? materials.container : null;
  const bodyMat = palette
    ? palette[Math.abs(variant) % palette.length]
    : mat(materials, 'steelPainted', 'steelDark');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const rust = mat(materials, 'rust', 'steelDark');
  const random = seeded(1201 + variant * 37);

  const group = new THREE.Group();
  group.userData.size = { x: length, y: height, z: width };

  const body = box(length - 0.12, height - 0.16, width - 0.08, bodyMat, 0, height / 2, 0, 0.03);
  group.add(body);

  // top and bottom longitudinal rails
  for (const y of [0.06, height - 0.06]) {
    for (const z of [-width / 2 + 0.05, width / 2 - 0.05]) {
      group.add(box(length - 0.02, 0.12, 0.1, steel, 0, y, z, 0.015));
    }
  }

  // corner castings
  const casting = 0.19;
  for (const x of [-length / 2 + casting / 2, length / 2 - casting / 2]) {
    for (const y of [casting / 2, height - casting / 2]) {
      for (const z of [-width / 2 + casting / 2, width / 2 - casting / 2]) {
        group.add(box(casting, casting, casting, steel, x, y, z, 0.02));
      }
    }
  }

  // door end at +X: two leaves with locking bars, handles and hinges
  const doorX = length / 2 + 0.005;
  const leafW = width / 2 - 0.02;
  for (const side of [-1, 1]) {
    const leafZ = (side * (width / 4)) - side * 0.01;
    group.add(box(0.06, height - 0.26, leafW, bodyMat, doorX, height / 2, leafZ, 0.01));
    // seams between the leaves
    group.add(box(0.02, height - 0.3, 0.03, steel, doorX + 0.045, height / 2, 0));
  }

  for (let i = 0; i < 4; i++) {
    const z = -width / 2 + 0.35 + i * ((width - 0.7) / 3);
    const bar = cyl(0.028, 0.028, height - 0.3, 8, steel, doorX + 0.06, height / 2, z);
    group.add(bar);
    if (i === 0 || i === 3) {
      for (const y of [0.42, height - 0.42]) {
        group.add(box(0.1, 0.1, 0.1, steel, doorX + 0.06, y, z, 0.01));
      }
    }
    if (i === 1 || i === 2) {
      const handle = box(0.06, 0.34, 0.07, steel, doorX + 0.12, height * 0.52, z, 0.01);
      group.add(handle);
    }
  }

  // hinges on the door leaves
  for (const y of [0.36, height - 0.36]) {
    for (const z of [-width / 2 + 0.06, width / 2 - 0.06]) {
      group.add(box(0.09, 0.16, 0.11, steel, doorX + 0.02, y, z, 0.01));
    }
  }

  // manufacturer plate and rust patches
  group.add(box(0.02, 0.16, 0.46, rust, doorX + 0.055, height * 0.28, -width * 0.22));
  group.add(box(0.02, 0.1, 0.3, steel, doorX + 0.06, height * 0.66, width * 0.2));
  const patchGeo = new THREE.CircleGeometry(0.16, 7);
  for (let i = 0; i < 2; i++) {
    const patch = new THREE.Mesh(patchGeo, rust);
    patch.position.set(
      (random() - 0.5) * (length - 1),
      0.35 + random() * (height - 0.9),
      width / 2 + 0.012,
    );
    patch.scale.setScalar(0.5 + random() * 1.2);
    patch.castShadow = true;
    patch.receiveShadow = true;
    group.add(patch);
  }

  // fork pockets under the floor
  for (const z of [-width / 2 + 0.55, width / 2 - 0.55]) {
    group.add(box(0.9, 0.11, 0.24, steel, 0, 0.06, z, 0.01));
  }

  return group;
}

export function makeReeferUnit(materials) {
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const painted = mat(materials, 'steelPainted', 'steelDark');
  const group = new THREE.Group();

  const bodyWidth = 1.1;
  const bodyHeight = 2.2;
  const bodyDepth = 2.0;
  group.add(box(bodyWidth, bodyHeight, bodyDepth, painted, 0, bodyHeight / 2, 0, 0.05));

  // condenser grille on the +X face
  for (let i = 0; i < 9; i++) {
    group.add(box(0.05, 0.09, bodyDepth - 0.24, steel, bodyWidth / 2 + 0.01, 0.35 + i * 0.19, 0, 0.01));
  }

  // fan cowl and hub
  const cowl = cyl(0.42, 0.42, 0.12, 16, steel, bodyWidth / 2 + 0.04, bodyHeight - 0.45, 0);
  cowl.rotation.z = Math.PI / 2;
  group.add(cowl);
  const fan = cyl(0.34, 0.34, 0.06, 12, mat(materials, 'rubber', 'steelDark'), bodyWidth / 2 + 0.09, bodyHeight - 0.45, 0);
  fan.rotation.z = Math.PI / 2;
  group.add(fan);

  // refrigerant pipes and a small control panel
  group.add(pipeBetween(steel, [bodyWidth / 2 + 0.02, 0.2, -bodyDepth / 2 + 0.2], [bodyWidth / 2 + 0.02, 1.2, -bodyDepth / 2 + 0.2], 0.035));
  group.add(pipeBetween(steel, [bodyWidth / 2 + 0.02, 0.2, -bodyDepth / 2 + 0.42], [bodyWidth / 2 + 0.02, 1.55, -bodyDepth / 2 + 0.42], 0.025));
  group.add(box(0.07, 0.4, 0.3, steel, bodyWidth / 2 + 0.02, 1.6, bodyDepth / 2 - 0.3, 0.02));

  // mounting brackets
  for (const z of [-bodyDepth / 2 + 0.12, bodyDepth / 2 - 0.12]) {
    group.add(box(bodyWidth + 0.12, 0.12, 0.14, steel, 0, 0.08, z, 0.01));
  }

  return group;
}

// ---------------------------------------------------------------------- cargo

export function makePallet(materials, opts = {}) {
  const { loaded = true } = opts;
  const wood = mat(materials, 'wood', 'rust');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const tarp = mat(materials, 'tarp', 'wood');
  const group = new THREE.Group();

  for (const z of [-0.42, 0, 0.42]) {
    group.add(box(1.2, 0.1, 0.12, wood, 0, 0.05, z, 0.01));
  }
  for (let i = 0; i < 5; i++) {
    group.add(box(1.2, 0.05, 0.17, wood, 0, 0.13, -0.4 + i * 0.2, 0.008));
  }

  if (loaded) {
    group.add(box(0.95, 0.62, 0.8, wood, -0.02, 0.47, 0, 0.03));
    for (const x of [-0.5, 0.46]) {
      group.add(box(0.05, 0.66, 0.84, wood, x, 0.47, 0, 0.008));
    }
    group.add(box(0.9, 0.09, 0.74, steel, -0.02, 0.8, 0, 0.01));
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 7), tarp);
    sack.scale.set(1.35, 0.55, 0.85);
    sack.position.set(0.02, 0.92, 0.02);
    sack.rotation.y = 0.4;
    group.add(shade(sack));
    const sack2 = sack.clone();
    sack2.scale.set(1.1, 0.45, 0.8);
    sack2.position.set(0.06, 1.06, -0.04);
    sack2.rotation.y = -0.2;
    group.add(shade(sack2));
  }

  return group;
}

export function makeBarrel(materials, opts = {}) {
  const { color = null } = opts;
  const base =
    color ||
    mat(materials, 'rust', 'steelPainted');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const group = new THREE.Group();

  group.add(cyl(0.3, 0.3, 1.05, 16, base, 0, 0.525, 0));
  for (const y of [0.3, 0.76]) {
    const hoop = cyl(0.315, 0.315, 0.07, 16, steel, 0, y, 0);
    group.add(hoop);
  }
  group.add(ring(0.28, 0.035, steel, 0, 1.06, 0, 6, 16));
  group.add(cyl(0.1, 0.1, 0.03, 8, steel, 0.16, 1.07, 0));
  group.add(cyl(0.035, 0.035, 0.05, 6, steel, 0.16, 1.09, 0));

  return group;
}

export function makeCrate(materials, opts = {}) {
  const { size = 1.2 } = opts;
  const wood = mat(materials, 'wood', 'rust');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const group = new THREE.Group();
  const half = size / 2;

  group.add(box(size, size, size, wood, 0, half, 0, 0.02));
  for (const x of [-half + 0.03, half - 0.03]) {
    for (const z of [-half + 0.03, half - 0.03]) {
      group.add(box(0.08, size, 0.08, wood, x, half, z, 0.01));
    }
  }
  for (const y of [0.08, size - 0.08]) {
    group.add(box(size + 0.02, 0.07, 0.06, wood, 0, y, half, 0.008));
    group.add(box(size + 0.02, 0.07, 0.06, wood, 0, y, -half, 0.008));
  }
  group.add(box(size * 0.42, size * 0.2, 0.012, steel, 0, size * 0.55, half + 0.006));

  return group;
}

export function makePalletStack(materials) {
  const group = new THREE.Group();
  group.add(makePallet(materials, { loaded: true }));
  const top = makePallet(materials, { loaded: false });
  top.position.y = 0.19;
  group.add(top);
  return group;
}

// ------------------------------------------------------------------- barriers

export function makeJerseyBarrier(materials) {
  const concrete = mat(materials, 'concrete', 'curb');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const group = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0);
  shape.lineTo(0.34, 0);
  shape.lineTo(0.2, 0.3);
  shape.lineTo(0.1, 0.84);
  shape.lineTo(-0.1, 0.84);
  shape.lineTo(-0.2, 0.3);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 2.3,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 1,
    curveSegments: 2,
  });
  geo.translate(0, 0.03, -1.15);
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, concrete);
  group.add(shade(body));

  for (const z of [-0.95, 0.95]) {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 5, 10), steel);
    eye.position.set(0.11, 0.72, z);
    eye.rotation.y = Math.PI / 2;
    group.add(shade(eye));
  }

  for (const z of [-0.55, 0.55]) {
    group.add(box(0.03, 0.16, 0.34, mat(materials, 'hazard', 'steelPainted'), 0.12, 0.6, z, 0.006));
  }

  return group;
}

export function makeSandbagWall(materials, opts = {}) {
  const { cols = 5, rows = 3 } = opts;
  const sandbag = new THREE.MeshStandardMaterial({ color: 0x8b7a58, roughness: 0.97, metalness: 0.01 });
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.24, 9, 7);
  const spacing = 0.58;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const bag = new THREE.Mesh(geo, sandbag);
      bag.scale.set(1.35, 0.5, 0.82);
      bag.position.set(
        (col - (cols - 1) / 2) * spacing + (row % 2 ? spacing * 0.5 : 0),
        0.13 + row * 0.22,
        (row % 2 ? 0.03 : -0.02),
      );
      bag.rotation.y = (col * 0.7 + row * 1.3) % 0.3 - 0.15;
      bag.rotation.z = ((col + row) % 3) * 0.02 - 0.02;
      group.add(shade(bag));
    }
  }

  return group;
}

export function makeTireStack(materials, opts = {}) {
  const { count = 3 } = opts;
  const rubber = mat(materials, 'rubber', 'steelDark');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const group = new THREE.Group();

  for (let i = 0; i < count; i++) {
    const tire = new THREE.Group();
    const body = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.17, 8, 18), rubber);
    body.rotation.x = Math.PI / 2;
    tire.add(shade(body));

    for (let t = 0; t < 8; t++) {
      const angle = (t / 8) * Math.PI * 2;
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.22), rubber);
      block.position.set(Math.cos(angle) * 0.56, 0, Math.sin(angle) * 0.56);
      block.rotation.y = -angle;
      block.castShadow = true;
      tire.add(block);
    }

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 10), steel);
    tire.add(shade(rim));
    tire.position.y = 0.19 + i * 0.33;
    tire.rotation.y = i * 0.7;
    group.add(tire);
  }

  return group;
}

// ---------------------------------------------------------------- yard detail

export function makeBollard(materials) {
  const iron = mat(materials, 'rust', 'steelDark');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const group = new THREE.Group();

  group.add(cyl(0.28, 0.32, 0.1, 12, steel, 0, 0.05, 0));
  group.add(cyl(0.16, 0.21, 0.62, 12, iron, 0, 0.4, 0));
  group.add(cyl(0.2, 0.17, 0.16, 12, iron, 0, 0.78, 0));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), iron);
  cap.position.y = 0.86;
  group.add(shade(cap));

  return group;
}

export function makeCone(materials) {
  const orange = mat(materials, 'rust', 'steelPainted');
  const white = mat(materials, 'steelPainted', 'curb');
  const group = new THREE.Group();

  group.add(box(0.44, 0.05, 0.44, orange, 0, 0.025, 0, 0.01));
  group.add(cyl(0.045, 0.17, 0.62, 10, orange, 0, 0.36, 0));
  const band = cyl(0.095, 0.12, 0.12, 10, white, 0, 0.44, 0);
  group.add(band);

  return group;
}

export function makeSpool(materials) {
  const wood = mat(materials, 'wood', 'rust');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const cable = mat(materials, 'rubber', 'steelDark');
  const group = new THREE.Group();

  for (const x of [-0.55, 0.55]) {
    const flange = cyl(0.72, 0.72, 0.08, 16, wood, x, 0.72, 0);
    flange.rotation.z = Math.PI / 2;
    group.add(flange);
  }
  const core = cyl(0.42, 0.42, 1.02, 14, steel, 0, 0.72, 0);
  core.rotation.z = Math.PI / 2;
  group.add(core);

  for (let i = 0; i < 4; i++) {
    const wrap = ring(0.44 + i * 0.02, 0.05, cable, 0, 0.72, 0, 5, 16);
    wrap.rotation.set(0, Math.PI / 2, 0);
    group.add(wrap);
  }
  for (const x of [-0.7, 0.7]) {
    group.add(box(0.1, 0.12, 0.9, wood, x, 0.06, 0, 0.01));
  }

  return group;
}

export function makeForklift(materials) {
  const body = mat(materials, 'hazard', 'steelPainted');
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const rubber = mat(materials, 'rubber', 'steelDark');
  const group = new THREE.Group();

  group.add(box(1.24, 0.62, 1.65, body, 0, 0.55, -0.15, 0.05));
  group.add(box(1.2, 1.0, 0.5, steel, 0, 0.95, -0.95, 0.04));
  group.add(box(0.9, 0.42, 0.72, steel, 0, 0.72, 0.42, 0.04));

  // mast
  for (const z of [-0.36, 0.36]) {
    group.add(box(0.14, 1.95, 0.14, steel, 0.68, 1.02, z, 0.02));
  }
  for (const y of [0.5, 1.2, 1.9]) {
    group.add(box(0.1, 0.1, 0.78, steel, 0.68, y, 0, 0.01));
  }
  for (const z of [-0.26, 0.26]) {
    group.add(box(1.05, 0.08, 0.14, steel, 1.14, 0.22, z, 0.01));
    group.add(box(0.09, 0.55, 0.14, steel, 0.66, 0.5, z, 0.01));
  }

  // wheels
  for (const x of [0.36, -0.44]) {
    for (const z of [-0.72, 0.72]) {
      const w = wheel(rubber, 0.3, 0.24, steel, 3);
      w.rotation.y = Math.PI / 2;
      w.position.set(x, 0.3, z);
      group.add(w);
    }
  }

  // seat, wheel and roll bar
  group.add(box(0.46, 0.12, 0.42, rubber, -0.2, 0.92, 0.24, 0.04));
  group.add(box(0.46, 0.44, 0.1, rubber, -0.2, 1.12, 0.04, 0.03));
  const steering = ring(0.14, 0.026, steel, 0.16, 1.16, 0.36, 5, 12);
  group.add(steering);
  for (const z of [-0.42, 0.42]) {
    group.add(box(0.08, 1.0, 0.08, steel, -0.36, 1.55, z, 0.01));
  }
  group.add(box(0.08, 0.08, 0.92, steel, -0.36, 2.02, 0, 0.01));
  group.add(box(0.08, 0.08, 0.92, steel, 0.22, 2.02, 0, 0.01));
  for (const z of [-0.42, 0.42]) {
    group.add(box(0.58, 0.07, 0.07, steel, -0.07, 2.02, z, 0.01));
  }

  return group;
}

export function makeTruckTrailer(materials) {
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const rubber = mat(materials, 'rubber', 'steelDark');
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0x2a1a12,
    emissive: 0xff5a2a,
    emissiveIntensity: 1.6,
    roughness: 0.5,
  });
  const group = new THREE.Group();
  const length = 12.2;

  // container body
  const body = makeContainer(materials, { variant: 2, length: 11.9, height: 2.59, width: 2.44 });
  body.position.y = 0.62;
  group.add(body);

  // chassis rails and cross members
  for (const z of [-0.6, 0.6]) {
    group.add(box(length, 0.24, 0.16, steel, 0, 0.5, z, 0.015));
  }
  for (let i = 0; i < 3; i++) {
    group.add(box(0.12, 0.16, 1.3, steel, -3.4 + i * 3.2, 0.5, 0, 0.01));
  }

  // bogie with four dual wheels
  group.add(box(2.0, 0.34, 1.3, steel, -3.6, 0.36, 0, 0.03));
  for (const x of [-4.3, -2.9]) {
    for (const z of [-0.62, 0.62]) {
      const w = wheel(rubber, 0.52, 0.32, steel, 0);
      w.rotation.y = Math.PI / 2;
      w.position.set(x, 0.52, z * 1.5);
      group.add(w);
    }
  }
  for (const z of [-1, 1]) {
    group.add(box(2.2, 0.08, 0.4, steel, -3.6, 0.92, z * 0.86, 0.02));
  }

  // landing legs, mud flaps and marker lights
  for (const z of [-0.62, 0.62]) {
    group.add(box(0.16, 0.9, 0.16, steel, 4.3, 0.45, z, 0.01));
    group.add(box(0.1, 0.5, 0.3, rubber, 5.9, 0.42, z * 1.6, 0.01));
  }
  for (const x of [-5.9, -3.6, 5.6]) {
    group.add(box(0.1, 0.09, 0.06, lightMat, x, 0.62, 1.24));
  }

  return group;
}

export function makeLightMast(materials, opts = {}) {
  const { height = 7 } = opts;
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const lens = new THREE.MeshStandardMaterial({
    color: 0x1a1a17,
    emissive: 0xffd9a0,
    emissiveIntensity: 2.2,
    roughness: 0.4,
  });
  const group = new THREE.Group();

  group.add(box(0.62, 0.1, 0.62, steel, 0, 0.05, 0, 0.01));
  boltRow(group, steel, 4, 0.42, 0.11, 0.31);
  group.add(cyl(0.09, 0.13, height, 8, steel, 0, height / 2, 0));

  // maintenance ladder
  for (const z of [-0.16, 0.16]) {
    group.add(box(0.05, height * 0.55, 0.05, steel, 0.21, height * 0.36, z, 0.008));
  }
  for (let i = 0; i < 6; i++) {
    group.add(box(0.05, 0.035, 0.36, steel, 0.21, height * 0.14 + i * height * 0.08, 0, 0.005));
  }

  // cross arm and lamp heads
  const armY = height - 0.35;
  group.add(box(0.12, 0.12, 2.2, steel, 0, armY, 0, 0.01));
  for (const z of [-0.85, 0.85]) {
    const housing = box(0.7, 0.2, 0.5, steel, 0, armY - 0.16, z, 0.03);
    housing.rotation.x = -0.18;
    group.add(housing);
    const glass = box(0.56, 0.05, 0.4, lens, 0, armY - 0.27, z);
    glass.rotation.x = -0.18;
    group.add(glass);
  }

  return group;
}

export function makeACUnit(materials) {
  const steel = mat(materials, 'steelPainted', 'steelDark');
  const dark = mat(materials, 'steelDark', 'steelPainted');
  const group = new THREE.Group();

  const lift = 0.42;
  group.add(box(1.1, 0.8, 0.6, steel, 0, lift, 0, 0.03));
  for (let i = 0; i < 7; i++) {
    group.add(box(0.05, 0.06, 0.5, dark, -0.44 + i * 0.09, lift - 0.28, 0.02, 0.008));
  }
  const cowl = cyl(0.22, 0.22, 0.06, 12, dark, 0.28, lift + 0.1, 0.32);
  cowl.rotation.x = Math.PI / 2;
  group.add(cowl);
  group.add(pipeBetween(dark, [0.4, lift - 0.4, -0.3], [0.4, 0.03, -0.34], 0.025));
  for (const x of [-0.46, 0.46]) {
    group.add(box(0.08, 0.1, 0.7, dark, x, lift - 0.34, 0, 0.01));
  }

  return group;
}

export function makeFencePanel(materials, opts = {}) {
  const { length = 3, height = 2.4 } = opts;
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const mesh = mat(materials, 'chainLink', 'steelDark');
  const group = new THREE.Group();

  for (const x of [-length / 2, length / 2]) {
    group.add(cyl(0.05, 0.06, height, 8, steel, x, height / 2, 0));
    group.add(box(0.16, 0.12, 0.16, steel, x, 0.06, 0, 0.01));
  }
  group.add(cyl(0.04, 0.04, length, 8, steel, 0, height - 0.04, 0).rotateZ(Math.PI / 2));

  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(length - 0.1, height - 0.14), mesh);
  sheet.position.set(0, (height - 0.14) / 2 + 0.02, 0);
  sheet.material.side = THREE.DoubleSide;
  sheet.castShadow = false;
  sheet.receiveShadow = true;
  group.add(sheet);

  group.add(cyl(0.012, 0.012, length - 0.1, 5, steel, 0, 0.12, 0.02).rotateZ(Math.PI / 2));

  for (const x of [-length / 2, length / 2]) {
    group.add(box(0.06, 0.5, 0.06, steel, x, height + 0.16, 0.16, 0.01));
    for (const y of [height + 0.26, height + 0.36, height + 0.45]) {
      group.add(cyl(0.008, 0.008, length - 0.12, 4, steel, 0, y, 0.2).rotateZ(Math.PI / 2));
    }
  }

  return group;
}

export function makePipeRun(materials, opts = {}) {
  const { length = 10, radius = 0.12 } = opts;
  const steel = mat(materials, 'steelDark', 'steelPainted');
  const pipeMat = mat(materials, 'rust', 'steelDark');
  const group = new THREE.Group();

  const lift = 0.62;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), pipeMat);
  pipe.rotation.z = Math.PI / 2;
  pipe.position.y = lift;
  group.add(shade(pipe));

  const flangeGeo = new THREE.CylinderGeometry(radius * 1.4, radius * 1.4, 0.08, 10);
  for (let x = -length / 2 + 2.5; x < length / 2; x += 2.5) {
    const flange = new THREE.Mesh(flangeGeo, steel);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(x, lift, 0);
    group.add(shade(flange));
  }
  for (let x = -length / 2 + 1.2; x < length / 2; x += 3.5) {
    group.add(box(0.1, lift - radius * 1.4, 0.1, steel, x, (lift - radius * 1.4) / 2, -radius * 1.5, 0.01));
    group.add(box(0.1, 0.12, 0.42, steel, x, 0.06, -radius * 1.5, 0.01));
  }

  return group;
}

export function makePuddle(materials, opts = {}) {
  const { radius = 1.5 } = opts;
  const puddleMat = mat(materials, 'puddle', 'water');
  const group = new THREE.Group();
  const geo = new THREE.CircleGeometry(radius, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const wobble = 1 + Math.sin(x * 2.3 + y * 1.7) * 0.09 + Math.cos(y * 3.1) * 0.06;
    pos.setXY(i, x * wobble, y * wobble * 0.72);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, puddleMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}

// --------------------------------------------------------------------- crane

export function makeGantryCrane(materials) {
  const steel = mat(materials, 'steelPainted', 'steelDark');
  const dark = mat(materials, 'steelDark', 'steelPainted');
  const rust = mat(materials, 'rust', 'steelDark');
  const hazard = mat(materials, 'hazard', 'steelPainted');
  const group = new THREE.Group();

  const span = 20;
  const legSpread = 12;
  const legHeight = 13;
  const legX = span / 2 - 1.4;

  // braced legs
  for (const x of [-legX, legX]) {
    for (const z of [-legSpread / 2, legSpread / 2]) {
      group.add(box(0.55, legHeight, 0.55, steel, x, legHeight / 2, z, 0.04));
      group.add(box(1.1, 0.28, 1.1, dark, x, 0.14, z, 0.03));
      group.add(box(1.4, 0.2, 1.4, hazard, x, 0.34, z, 0.02));
    }
    for (const z of [-legSpread / 2, legSpread / 2]) {
      const brace = box(0.22, 3.4, 0.22, dark, x, 4.4, z * 0.55, 0.02);
      brace.rotation.x = z > 0 ? -0.62 : 0.62;
      group.add(brace);
    }
  }

  // sill beams
  for (const z of [-legSpread / 2, legSpread / 2]) {
    group.add(box(span + 1, 0.5, 0.7, steel, 0, legHeight, z, 0.04));
  }
  for (const x of [-legX, legX]) {
    group.add(box(0.6, 0.5, legSpread, steel, x, legHeight, 0, 0.03));
  }

  // box girders
  for (const z of [-legSpread / 2, legSpread / 2]) {
    group.add(box(span + 0.6, 1.5, 0.9, steel, 0, legHeight + 1.0, z, 0.05));
    group.add(box(span + 0.4, 0.1, 0.7, dark, 0, legHeight + 1.78, z, 0.02));
  }
  for (let i = 0; i < 7; i++) {
    const x = -span / 2 + 1.6 + i * ((span - 3.2) / 6);
    group.add(box(0.14, 0.16, legSpread, dark, x, legHeight + 1.6, 0, 0.01));
  }

  // trolley and cab
  const trolleyX = -2.2;
  group.add(box(2.6, 0.9, legSpread + 0.6, dark, trolleyX, legHeight + 0.15, 0, 0.05));
  group.add(box(1.3, 0.6, 1.3, rust, trolleyX, legHeight + 0.75, 2.2, 0.03));
  group.add(box(2.2, 1.7, 1.6, steel, trolleyX, legHeight + 1.4, -legSpread / 2 - 0.9, 0.06));
  group.add(box(1.9, 1.1, 0.08, mat(materials, 'glassWindows', 'steelDark'), trolleyX, legHeight + 1.7, -legSpread / 2 - 1.72));

  // cables and spreader
  for (const x of [trolleyX - 0.55, trolleyX + 0.55]) {
    group.add(pipeBetween(dark, [x, legHeight - 0.3, 0], [x, 4.4, 0], 0.035));
    group.add(pipeBetween(dark, [x * 0.94, 4.4, 1.5], [x * 0.94, 4.4, -1.5], 0.025));
  }
  group.add(box(2.7, 0.5, 3.1, hazard, trolleyX, 4.2, 0, 0.04));
  group.add(box(2.5, 0.3, 2.9, dark, trolleyX, 3.9, 0, 0.03));

  // ladder up one leg
  for (const z of [-0.36, 0.36]) {
    group.add(box(0.06, legHeight - 1, 0.06, dark, -legX + 0.42, legHeight / 2, z, 0.008));
  }
  for (let i = 0; i < 10; i++) {
    group.add(box(0.05, 0.04, 0.72, dark, -legX + 0.42, 1.2 + i * 1.1, 0, 0.005));
  }

  return group;
}

// -------------------------------------------------------------------- helpers

export const PROP_SIZES = {
  container: { x: 6.06, y: 2.59, z: 2.44 },
  trailer: { x: 12.2, y: 3.21, z: 2.9 },
  crane: { x: 22, y: 16, z: 14 },
  forklift: { x: 2.6, y: 2.1, z: 1.3 },
};
