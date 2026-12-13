import * as THREE from 'three';

const BOUNDS = 38;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

// ------------------------------------------------------------------ textures

function makeTexture(w, h, paint, rx = 1, ry = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  paint(g, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function paintConcrete(g, w, h, base) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 3400; i++) {
    const light = Math.random() < 0.5;
    g.fillStyle = light
      ? `rgba(255,255,245,${(Math.random() * 0.07).toFixed(3)})`
      : `rgba(18,20,16,${(Math.random() * 0.14).toFixed(3)})`;
    const s = 1 + Math.random() * 3;
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }

  for (let i = 0; i < 7; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 18 + Math.random() * 60;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(22,24,18,0.18)');
    grd.addColorStop(1, 'rgba(22,24,18,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = 'rgba(24,26,20,0.32)';
  g.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    let x = Math.random() * w;
    let y = Math.random() * h;
    g.moveTo(x, y);
    for (let j = 0; j < 5; j++) {
      x += (Math.random() - 0.5) * 46;
      y += (Math.random() - 0.5) * 46;
      g.lineTo(x, y);
    }
    g.stroke();
  }

  g.fillStyle = 'rgba(28,30,24,0.3)';
  g.fillRect(0, h * 0.5, w, 2);
  g.fillStyle = 'rgba(255,255,245,0.05)';
  g.fillRect(0, h * 0.5 + 2, w, 1);
}

function paintFloor(g, w, h) {
  g.fillStyle = '#6d7167';
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 9000; i++) {
    const light = Math.random() < 0.45;
    g.fillStyle = light
      ? `rgba(240,240,228,${(Math.random() * 0.07).toFixed(3)})`
      : `rgba(24,26,22,${(Math.random() * 0.12).toFixed(3)})`;
    const s = 1 + Math.random() * 3;
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }

  for (let i = 0; i < 16; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 30 + Math.random() * 90;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() < 0.6;
    grd.addColorStop(0, dark ? 'rgba(25,26,22,0.16)' : 'rgba(180,175,150,0.06)');
    grd.addColorStop(1, 'rgba(25,26,22,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = 'rgba(28,30,25,0.55)';
  g.lineWidth = 3;
  for (let i = 0; i <= w; i += 128) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, h);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(w, i);
    g.stroke();
  }

  g.strokeStyle = 'rgba(230,230,215,0.06)';
  g.lineWidth = 1;
  for (let i = 3; i <= w; i += 128) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, h);
    g.stroke();
  }
}

function paintContainer(g, w, h, base) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 16) {
    const grd = g.createLinearGradient(x, 0, x + 16, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.3)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.1)');
    grd.addColorStop(0.7, 'rgba(0,0,0,0.04)');
    grd.addColorStop(1, 'rgba(0,0,0,0.34)');
    g.fillStyle = grd;
    g.fillRect(x, 0, 16, h);
  }

  g.fillStyle = 'rgba(0,0,0,0.36)';
  g.fillRect(0, 0, w, 10);
  g.fillRect(0, h - 13, w, 13);
  g.fillStyle = 'rgba(255,255,255,0.07)';
  g.fillRect(0, 10, w, 2);

  g.fillStyle = 'rgba(92,52,28,0.5)';
  for (let i = 0; i < 34; i++) {
    const x = Math.random() * w;
    const y = h * 0.4 + Math.random() * h * 0.6;
    const s = 2 + Math.random() * 12;
    g.beginPath();
    g.ellipse(x, y, s, s * 0.55, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }

  const grime = g.createLinearGradient(0, h * 0.65, 0, h);
  grime.addColorStop(0, 'rgba(20,16,12,0)');
  grime.addColorStop(1, 'rgba(20,16,12,0.5)');
  g.fillStyle = grime;
  g.fillRect(0, h * 0.65, w, h * 0.35);
}

function paintCrate(g, w, h) {
  g.fillStyle = '#6b5233';
  g.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 34) {
    g.fillStyle = `rgba(30,20,10,${0.15 + Math.random() * 0.15})`;
    g.fillRect(0, y, w, 2);
    g.fillStyle = 'rgba(255,220,170,0.05)';
    g.fillRect(0, y + 3, w, 1);
  }

  g.strokeStyle = 'rgba(45,30,15,0.85)';
  g.lineWidth = 14;
  g.strokeRect(7, 7, w - 14, h - 14);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(240,220,180,0.1)';
  g.strokeRect(16, 16, w - 32, h - 32);

  g.fillStyle = 'rgba(30,22,12,0.8)';
  for (const [x, y] of [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]]) {
    g.beginPath();
    g.arc(x, y, 3.5, 0, Math.PI * 2);
    g.fill();
  }

  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(20,12,6,${(Math.random() * 0.1).toFixed(3)})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}

function paintHazard(g, w, h) {
  g.fillStyle = '#2a2c26';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(224,178,48,0.9)';
  g.lineWidth = 26;
  for (let i = -h; i < w + h; i += 74) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + h, h);
    g.stroke();
  }
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = `rgba(0,0,0,${(Math.random() * 0.16).toFixed(3)})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

function paintPad(g, w, h) {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(58,63,56,0.92)';
  g.fillRect(0, 0, w, h);

  for (let i = 0; i < 5000; i++) {
    g.fillStyle = `rgba(0,0,0,${(Math.random() * 0.12).toFixed(3)})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  g.strokeStyle = 'rgba(216,172,50,0.8)';
  g.lineWidth = 8;
  g.beginPath();
  g.arc(w / 2, h / 2, w * 0.36, 0, Math.PI * 2);
  g.stroke();

  g.lineWidth = 3;
  g.beginPath();
  g.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2);
  g.stroke();

  g.fillStyle = 'rgba(216,172,50,0.85)';
  g.font = 'bold 150px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', w / 2, h / 2 - 6);

  g.font = 'bold 22px monospace';
  g.fillStyle = 'rgba(216,172,50,0.55)';
  g.fillText('SECTOR 07', w / 2, h * 0.82);
}

function paintBanner(g, w, h) {
  g.fillStyle = '#2c3730';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h);
  g.strokeStyle = '#a98c42';
  g.lineWidth = 5;
  g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = '#d9c07a';
  g.font = 'bold 54px sans-serif';
  g.textAlign = 'center';
  g.fillText('SITE 07', w / 2, h * 0.48);
  g.font = '22px monospace';
  g.fillStyle = 'rgba(217,192,122,0.75)';
  g.fillText('C O N T A I N M E N T', w / 2, h * 0.7);
}

// ---------------------------------------------------------------- world class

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
    this._containerTextures = {};

    this._build();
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
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    return this._addMesh(mesh, opts);
  }

  _containerTexture(color) {
    if (!this._containerTextures[color]) {
      this._containerTextures[color] = makeTexture(256, 256, (g, w, h) => paintContainer(g, w, h, color), 2, 1);
    }
    return this._containerTextures[color];
  }

  _container(x, z, rotY, level, color) {
    const mat = new THREE.MeshStandardMaterial({
      map: this._containerTexture(color),
      roughness: 0.68,
      metalness: 0.35,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(5.9, 2.6, 2.4), mat);
    mesh.position.set(x, 1.3 + level * 2.6, z);
    mesh.rotation.y = rotY;
    this._addMesh(mesh);
  }

  _cover(x, z, rotY, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.25, 0.55), mat);
    mesh.position.set(x, 0.625, z);
    mesh.rotation.y = rotY;
    this._addMesh(mesh);
  }

  _crate(x, z, size, lift = 0, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), mat);
    mesh.position.set(x, size / 2 + lift, z);
    mesh.rotation.y = (Math.random() - 0.5) * 0.35;
    this._addMesh(mesh);
  }

  _barrel(x, z, mat) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12), mat);
    mesh.position.set(x, 0.55, z);
    mesh.rotation.y = Math.random() * Math.PI;
    this._addMesh(mesh);
  }

  _build() {
    const scene = this.scene;
    scene.background = new THREE.Color(0xa8b7ba);
    scene.fog = new THREE.Fog(0xaebbb8, 52, 165);

    // gradient sky dome
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 8;
    skyCanvas.height = 256;
    const skyCtx = skyCanvas.getContext('2d');
    const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0, '#456579');
    skyGrad.addColorStop(0.45, '#819ca7');
    skyGrad.addColorStop(0.72, '#c2cbc4');
    skyGrad.addColorStop(1, '#d8cfb8');
    skyCtx.fillStyle = skyGrad;
    skyCtx.fillRect(0, 0, 8, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(190, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    scene.add(sky);

    // lighting
    const hemi = new THREE.HemisphereLight(0xc6d8df, 0x4a4a3c, 1.25);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe8c4, 2.5);
    sun.position.set(38, 48, 24);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -52;
    sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52;
    sun.shadow.camera.bottom = -52;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);

    const fill = new THREE.DirectionalLight(0xa8c4d4, 0.5);
    fill.position.set(-26, 20, -30);
    scene.add(fill);

    // materials
    const floorMat = new THREE.MeshStandardMaterial({
      map: makeTexture(512, 512, paintFloor, 26, 26),
      roughness: 0.96,
      metalness: 0.04,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: makeTexture(256, 256, (g, w, h) => paintConcrete(g, w, h, '#787c71'), 2, 2),
      roughness: 0.92,
      metalness: 0.04,
    });
    const coverMat = new THREE.MeshStandardMaterial({
      map: makeTexture(256, 256, (g, w, h) => paintConcrete(g, w, h, '#8b8d80'), 1.2, 1),
      roughness: 0.95,
      metalness: 0.02,
    });
    const platformMat = new THREE.MeshStandardMaterial({
      map: makeTexture(256, 256, (g, w, h) => paintConcrete(g, w, h, '#6a6f68'), 2, 1.4),
      roughness: 0.88,
      metalness: 0.1,
    });
    const hazardMat = new THREE.MeshStandardMaterial({
      map: makeTexture(256, 256, paintHazard, 1, 3),
      roughness: 0.85,
      metalness: 0.08,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: makeTexture(256, 256, paintCrate, 1, 1),
      roughness: 0.9,
      metalness: 0.02,
    });
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x3f5348,
      roughness: 0.5,
      metalness: 0.6,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x333a35,
      roughness: 0.7,
      metalness: 0.35,
    });

    // ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), floorMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    this.hitMeshes.push(ground);

    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 13),
      new THREE.MeshStandardMaterial({
        map: makeTexture(512, 512, paintPad),
        transparent: true,
        roughness: 0.95,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, 0.012, 19);
    scene.add(pad);

    // perimeter walls
    this._box(78, 8, 1.4, 0, 4, -BOUNDS - 0.7, wallMat);
    this._box(78, 8, 1.4, 0, 4, BOUNDS + 0.7, wallMat);
    this._box(1.4, 8, 78, -BOUNDS - 0.7, 4, 0, wallMat);
    this._box(1.4, 8, 78, BOUNDS + 0.7, 4, 0, wallMat);

    // perimeter coping
    this._box(78.6, 0.4, 1.9, 0, 8.15, -BOUNDS - 0.7, trimMat, { los: false, cast: false });
    this._box(78.6, 0.4, 1.9, 0, 8.15, BOUNDS + 0.7, trimMat, { los: false, cast: false });
    this._box(1.9, 0.4, 78.6, -BOUNDS - 0.7, 8.15, 0, trimMat, { los: false, cast: false });
    this._box(1.9, 0.4, 78.6, BOUNDS + 0.7, 8.15, 0, trimMat, { los: false, cast: false });

    // warehouse
    const whZ = -29.2;
    this._box(40, 7, 0.8, 0, 3.5, -36, wallMat);
    this._box(0.8, 7, 14, -19.7, 3.5, whZ, wallMat);
    this._box(0.8, 7, 14, 19.7, 3.5, whZ, wallMat);
    this._box(41, 0.4, 14.8, 0, 7.05, whZ, trimMat);
    this._box(40, 0.55, 0.7, 0, 6.6, -22.4, trimMat);
    this._box(0.55, 6.6, 0.55, -8, 3.3, -22.4, trimMat);
    this._box(0.55, 6.6, 0.55, 8, 3.3, -22.4, trimMat);

    const whFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 13.6),
      new THREE.MeshStandardMaterial({ color: 0x4c5049, roughness: 1 }),
    );
    whFloor.rotation.x = -Math.PI / 2;
    whFloor.position.set(0, 0.014, whZ);
    whFloor.receiveShadow = true;
    scene.add(whFloor);

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x2a2c28,
      emissive: 0xffb066,
      emissiveIntensity: 2.4,
    });
    for (const lx of [-12, 12]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.45), lampMat);
      lamp.position.set(lx, 6.35, -27);
      scene.add(lamp);
      const light = new THREE.PointLight(0xffb066, 34, 26, 2);
      light.position.set(lx, 5.8, -27);
      scene.add(light);
    }

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 2.8),
      new THREE.MeshStandardMaterial({
        map: makeTexture(512, 160, paintBanner),
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    banner.position.set(0, 5.1, -22.02);
    scene.add(banner);

    // loading dock platform + ramp
    this._box(9, 2.6, 6, 2, 1.3, -14, platformMat);
    this._box(9.2, 0.18, 6.2, 2, 2.66, -14, hazardMat, { los: false, cast: false });
    this._box(6, 1.1, 0.4, 2, 3.15, -16.7, coverMat);

    this._addRamp(2, -8.2, 3.4, 5.6, 2.6, 'negZ', hazardMat);

    // shipping containers
    const colors = ['#7b4b30', '#3f5b52', '#6a3b3a', '#41576a', '#706b3f'];
    const containers = [
      [-17, -5, 0, 0],
      [-17, -5, 0, 1],
      [17, -4, Math.PI / 2, 0],
      [-25, 14, Math.PI / 2, 0],
      [14, 17, 0, 0],
      [27, 9, Math.PI / 2, 0],
      [-8, 24, 0, 0],
      [24, -22, 0, 0],
      [-8, -26, 0, 0],
      [33, -14, Math.PI / 2, 0],
      [-31, 30, 0, 0],
    ];
    containers.forEach(([x, z, rot, level], i) => this._container(x, z, rot, level, colors[i % colors.length]));

    // concrete cover walls
    const covers = [
      [-9, 5, 0],
      [10, 8, Math.PI / 2],
      [-22, -1, Math.PI / 2],
      [20, 20, 0],
      [-5, 17, Math.PI / 2],
      [13, -9, Math.PI / 4],
      [-27, -14, 0],
      [4, 27, 0],
      [-14, 8, 0],
      [30, -4, 0],
      [-20, 20, Math.PI / 2],
      [22, 6, Math.PI / 2],
    ];
    for (const [x, z, rot] of covers) this._cover(x, z, rot, coverMat);

    // crates
    const crates = [
      [10, -18, 1.6],
      [11.5, -18.3, 1.3],
      [-13, 18, 1.7],
      [-14.6, 18.7, 1.3],
      [22, 2, 1.6],
      [-20, 25, 1.8],
      [7, -3.4, 1.2],
      [-30, -24, 1.7],
      [20, 27, 1.5],
      [26, 18, 1.4],
      [-12, -18, 1.5],
    ];
    for (const [x, z, s] of crates) this._crate(x, z, s, 0, crateMat);

    // warehouse interior crates
    this._crate(-12, -30.5, 1.7, 0, crateMat);
    this._crate(-10.2, -30.9, 1.7, 0, crateMat);
    this._crate(-11.1, -30.7, 1.7, 1.7, crateMat);
    this._crate(12, -33, 2.1, 0, crateMat);
    this._crate(9.8, -31.6, 1.7, 0, crateMat);
    this._crate(13.6, -31.4, 1.5, 0, crateMat);

    // barrels
    const barrels = [
      [9, 20],
      [9.9, 20.6],
      [-23, 6],
      [26, -10],
      [-11, -21],
      [29, 20],
      [-6, -4],
    ];
    for (const [x, z] of barrels) this._barrel(x, z, barrelMat);

    // lamp posts
    for (const [x, z] of [[-34, -2], [34, 2], [-2, 35], [34, 20]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 5.2, 6), trimMat);
      pole.position.set(x, 2.6, z);
      pole.castShadow = true;
      scene.add(pole);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.16, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x2a2e2b, emissive: 0xffd9a0, emissiveIntensity: 1.8 }),
      );
      head.position.set(x, 5.1, z);
      scene.add(head);
    }

    // distant skyline
    const skyMat = new THREE.MeshStandardMaterial({ color: 0x5a666d, roughness: 1 });
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2 + Math.random() * 0.18;
      const radius = 64 + Math.random() * 36;
      const w = 8 + Math.random() * 16;
      const d = 8 + Math.random() * 16;
      const h = 10 + Math.random() * 34;
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skyMat);
      block.position.set(Math.cos(angle) * radius, h / 2 - 3, Math.sin(angle) * radius);
      scene.add(block);
    }

    // floating dust
    const dustCount = 320;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 72;
      dustPositions[i * 3 + 1] = 0.4 + Math.random() * 7;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 72;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xd9e2dc,
        size: 0.05,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    scene.add(dust);

    this._buildPoints();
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

  _buildPoints() {
    // cover points beside every ground-level obstacle
    const cover = [];
    const tryAdd = (x, z) => {
      if (Math.abs(x) > 36 || Math.abs(z) > 36) return;
      if (!this.pointFree(x, z, 0.7)) return;
      if (this.groundHeightAt(x, z) > 0.35) return;
      for (const p of cover) {
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < 9) return;
      }
      cover.push(new THREE.Vector3(x, 0, z));
    };

    for (const s of this.solids) {
      if (s.min.y > 0.4) continue;
      if (s.max.y < 0.9) continue;
      const cx = (s.min.x + s.max.x) / 2;
      const cz = (s.min.z + s.max.z) / 2;
      const hx = (s.max.x - s.min.x) / 2;
      const hz = (s.max.z - s.min.z) / 2;
      if (hx > 20 || hz > 20) continue; // skip perimeter walls
      tryAdd(cx, s.max.z + 1.15);
      tryAdd(cx, s.min.z - 1.15);
      tryAdd(s.max.x + 1.15, cz);
      tryAdd(s.min.x - 1.15, cz);
      tryAdd(cx, s.max.z + 0.8);
      tryAdd(cx, s.min.z - 0.8);
      tryAdd(s.max.x + 0.8, cz);
      tryAdd(s.min.x - 0.8, cz);
    }
    this.coverPoints = cover;

    // patrol grid
    const patrol = [];
    for (let x = -31; x <= 31; x += 7) {
      for (let z = -33; z <= 31; z += 7) {
        const px = x + (Math.random() - 0.5) * 3;
        const pz = z + (Math.random() - 0.5) * 3;
        if (Math.abs(px) > 35 || Math.abs(pz) > 35) continue;
        if (!this.pointFree(px, pz, 0.9)) continue;
        if (this.groundHeightAt(px, pz) > 0.2) continue;
        patrol.push(new THREE.Vector3(px, 0, pz));
      }
    }
    this.patrolPoints = patrol;

    // enemy spawns
    const spawns = [
      [-31, -29],
      [31, -29],
      [-33, 2],
      [33, 28],
      [0, 32],
      [-18, 32],
      [16, -19],
      [-26, 22],
      [30, 14],
      [-12, -33],
      [12, -33],
      [32, -8],
    ];
    this.spawnPoints = spawns
      .map(([x, z]) => new THREE.Vector3(x, 0, z))
      .filter((p) => this.pointFree(p.x, p.z, 0.8));
  }

  // ------------------------------------------------------------- collision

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
