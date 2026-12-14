import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Procedural PBR material library for a dockside container terminal at dusk.
// Every texture is painted on a canvas at load: no downloads, no image files.
// Colour maps are sRGB. Height, normal and roughness maps stay linear.
// ---------------------------------------------------------------------------

let cache = null;

// ------------------------------------------------------------------ helpers

function makeRng(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function surface(w, h, fill) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }
  return { canvas, ctx, w, h };
}

function toTexture(canvas, repeat, srgb) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Sobel height -> tangent space normal map, wrap-around so it tiles.
function normalFromHeight(heightCanvas, strength) {
  // Big maps are halved first: the Sobel pass is the slowest part of the build.
  let source = heightCanvas;
  if (heightCanvas.width > 256) {
    const half = surface(256, 256);
    half.ctx.drawImage(heightCanvas, 0, 0, 256, 256);
    source = half.canvas;
  }
  const w = source.width;
  const h = source.height;
  const src = source.getContext('2d').getImageData(0, 0, w, h).data;
  const out = surface(w, h);
  const img = out.ctx.createImageData(w, h);
  const at = (x, y) => {
    const px = ((x % w) + w) % w;
    const py = ((y % h) + h) % h;
    return src[(py * w + px) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const u = at(x, y - 1);
      const d = at(x, y + 1);
      let nx = (l - r) * strength;
      let ny = (d - u) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * w + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  out.ctx.putImageData(img, 0, 0);
  return out.canvas;
}

function standard(opts) {
  const repeat = opts.repeat || [1, 1];
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color === undefined ? 0xffffff : opts.color,
    map: opts.colorCanvas ? toTexture(opts.colorCanvas, repeat, true) : null,
    normalMap: opts.heightCanvas
      ? toTexture(normalFromHeight(opts.heightCanvas, opts.normalStrength || 1.6), repeat, false)
      : null,
    roughnessMap: opts.roughCanvas ? toTexture(opts.roughCanvas, repeat, false) : null,
    roughness: opts.roughness === undefined ? 0.9 : opts.roughness,
    metalness: opts.metalness === undefined ? 0.05 : opts.metalness,
    transparent: !!opts.transparent,
    opacity: opts.opacity === undefined ? 1 : opts.opacity,
    alphaTest: opts.alphaTest || 0,
    side: opts.side || THREE.FrontSide,
    depthWrite: opts.depthWrite === undefined ? true : opts.depthWrite,
  });
  if (opts.normalScale !== undefined) {
    mat.normalScale.set(opts.normalScale, opts.normalScale);
  } else {
    mat.normalScale.set(0.9, 0.9);
  }
  if (opts.emissiveCanvas) {
    mat.emissive = new THREE.Color(opts.emissive || 0xffffff);
    mat.emissiveMap = toTexture(opts.emissiveCanvas, repeat, true);
    mat.emissiveIntensity = opts.emissiveIntensity === undefined ? 1 : opts.emissiveIntensity;
  }
  return mat;
}

// ------------------------------------------------------- shared paint strokes

function grain(ctx, w, h, rand, count, lightAlpha, darkAlpha, maxSize) {
  const la = lightAlpha === undefined ? 0.08 : lightAlpha;
  const da = darkAlpha === undefined ? 0.14 : darkAlpha;
  const ms = maxSize === undefined ? 3 : maxSize;
  for (let i = 0; i < count; i++) {
    const light = rand() < 0.48;
    const a = (rand() * (light ? la : da)).toFixed(3);
    ctx.fillStyle = light ? `rgba(255,253,244,${a})` : `rgba(8,10,8,${a})`;
    const s = 1 + rand() * ms;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
}

function blotches(ctx, w, h, rand, count, minR, maxR, dark, light) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = minR + rand() * (maxR - minR);
    const useDark = rand() < 0.68;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, useDark ? dark : light);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function streaksDown(ctx, w, h, rand, count, color) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.6;
    const len = 20 + rand() * h * 0.55;
    const wide = 1 + rand() * 5;
    const grd = ctx.createLinearGradient(x, y, x, y + len);
    grd.addColorStop(0, color);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, wide, len);
  }
}

function cracks(ctx, w, h, rand, count, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width === undefined ? 1 : width;
  for (let i = 0; i < count; i++) {
    let x = rand() * w;
    let y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 3 + Math.floor(rand() * 5);
    for (let s = 0; s < segs; s++) {
      x += (rand() - 0.5) * 40;
      y += (rand() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function scuffs(ctx, w, h, rand, count) {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 4 + rand() * 26;
    const ang = (rand() - 0.5) * 1.4;
    ctx.strokeStyle = rand() < 0.5
      ? `rgba(255,255,248,${(0.04 + rand() * 0.08).toFixed(3)})`
      : `rgba(12,12,10,${(0.05 + rand() * 0.12).toFixed(3)})`;
    ctx.lineWidth = 0.7 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
}

function grainHeight(heightCtx, w, h, rand, count, contrast) {
  for (let i = 0; i < count; i++) {
    const v = Math.floor(128 + (rand() - 0.5) * contrast);
    heightCtx.fillStyle = `rgb(${v},${v},${v})`;
    const s = 1 + rand() * 3;
    heightCtx.fillRect(rand() * w, rand() * h, s, s);
  }
}

function roughCanvas(seed, base, spots, spotColor) {
  const rand = makeRng(seed);
  const rs = surface(256, 256, base);
  for (let i = 0; i < (spots || 2600); i++) {
    rs.ctx.fillStyle = spotColor || `rgba(255,255,255,${(rand() * 0.25).toFixed(3)})`;
    const s = 1 + rand() * 5;
    rs.ctx.fillRect(rand() * 256, rand() * 256, s, s);
  }
  return rs.canvas;
}

// ------------------------------------------------------------------ surfaces

function makeAsphalt() {
  const rand = makeRng(1077);
  const { canvas, ctx, w, h } = surface(512, 512, '#565d60');

  for (let i = 0; i < 16000; i++) {
    const v = 80 + Math.floor(rand() * 55);
    ctx.fillStyle = `rgba(${v},${v + 2},${v - 2},${(0.06 + rand() * 0.22).toFixed(3)})`;
    const s = 1 + rand() * 2.2;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }

  blotches(ctx, w, h, rand, 22, 20, 90, 'rgba(34,35,32,0.16)', 'rgba(170,168,158,0.05)');

  // polished tyre lanes
  for (const y of [h * 0.3, h * 0.66]) {
    const grd = ctx.createLinearGradient(0, y - 46, 0, y + 46);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(0.5, 'rgba(158,158,150,0.12)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, y - 46, w, 92);
  }

  // tar seams
  ctx.strokeStyle = 'rgba(16,16,15,0.85)';
  ctx.lineWidth = 4;
  for (const y of [h * 0.52, h * 0.94]) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const yy = y + Math.sin(x * 0.05) * 2 + (rand() - 0.5) * 2;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  for (const x of [w * 0.36, w * 0.78]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 3, h);
    ctx.stroke();
  }

  cracks(ctx, w, h, rand, 14, 'rgba(20,20,18,0.6)', 1.2);
  scuffs(ctx, w, h, rand, 80);

  // oil stains
  for (let i = 0; i < 5; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 18 + rand() * 42;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(8,10,12,0.42)');
    grd.addColorStop(0.6, 'rgba(20,22,24,0.2)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const height = surface(512, 512, 'rgb(128,128,128)');
  grainHeight(height.ctx, w, h, rand, 12000, 120);
  height.ctx.strokeStyle = 'rgb(60,60,60)';
  height.ctx.lineWidth = 3;
  height.ctx.beginPath();
  height.ctx.moveTo(0, h * 0.52);
  height.ctx.lineTo(w, h * 0.52);
  height.ctx.stroke();

  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    roughCanvas: roughCanvas(1007, '#e2e2e2', 3200, 'rgba(120,120,120,0.3)'),
    repeat: [24, 24],
    normalStrength: 0.85,
    normalScale: 0.45,
    roughness: 0.97,
    metalness: 0.0,
  });
}

function paintConcrete(canvas, ctx, w, h, rand, base) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, rand, 12000, 0.07, 0.13, 3);
  // formwork board lines
  ctx.strokeStyle = 'rgba(40,42,38,0.25)';
  ctx.lineWidth = 1.6;
  for (let y = 0; y < h; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(250,250,240,0.05)';
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(w, y + 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,42,38,0.25)';
  }
  blotches(ctx, w, h, rand, 18, 16, 70, 'rgba(30,32,26,0.2)', 'rgba(220,220,200,0.05)');
  streaksDown(ctx, w, h, rand, 16, 'rgba(28,30,24,0.18)');
  // rust bleed from fixings
  for (let i = 0; i < 7; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.5;
    const grd = ctx.createLinearGradient(x, y, x, y + 40 + rand() * 60);
    grd.addColorStop(0, 'rgba(128,76,42,0.32)');
    grd.addColorStop(1, 'rgba(128,76,42,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, 2 + rand() * 4, 100);
  }
  cracks(ctx, w, h, rand, 6, 'rgba(26,28,24,0.35)', 1);
}

function makeConcrete() {
  const rand = makeRng(2044);
  const { canvas, ctx, w, h } = surface(512, 512);
  paintConcrete(canvas, ctx, w, h, rand, '#63665e');
  const height = surface(512, 512, 'rgb(128,128,128)');
  grainHeight(height.ctx, w, h, rand, 9000, 90);
  height.ctx.strokeStyle = 'rgb(70,70,70)';
  height.ctx.lineWidth = 2;
  for (let y = 0; y < h; y += 34) {
    height.ctx.beginPath();
    height.ctx.moveTo(0, y);
    height.ctx.lineTo(w, y);
    height.ctx.stroke();
  }
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    roughCanvas: roughCanvas(2003, '#e2e2e2', 2600, 'rgba(110,110,110,0.3)'),
    repeat: [6, 2],
    normalStrength: 1.2,
    normalScale: 0.8,
    roughness: 0.92,
    metalness: 0.03,
  });
}

function makeConcreteFloor() {
  const rand = makeRng(3001);
  const { canvas, ctx, w, h } = surface(512, 512);
  paintConcrete(canvas, ctx, w, h, rand, '#5f635c');
  ctx.fillStyle = 'rgba(30,32,28,0.35)';
  for (let i = 0; i <= w; i += 170) {
    ctx.fillRect(i, 0, 2, h);
    ctx.fillRect(0, i, w, 2);
  }
  grain(ctx, w, h, rand, 5000, 0.05, 0.1, 2);
  blotches(ctx, w, h, rand, 10, 24, 90, 'rgba(16,18,16,0.18)', 'rgba(210,210,200,0.04)');
  scuffs(ctx, w, h, rand, 90);
  const height = surface(512, 512, 'rgb(132,132,132)');
  grainHeight(height.ctx, w, h, rand, 6000, 60);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [8, 8],
    normalStrength: 1,
    normalScale: 0.55,
    roughness: 0.9,
    metalness: 0.04,
  });
}

function makeCurb() {
  const rand = makeRng(3011);
  const { canvas, ctx, w, h } = surface(256, 256);
  ctx.fillStyle = '#8a8c80';
  ctx.fillRect(0, 0, w, h);
  grain(ctx, w, h, rand, 5000, 0.1, 0.16, 3);
  ctx.fillStyle = 'rgba(20,24,20,0.35)';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  streaksDown(ctx, w, h, rand, 8, 'rgba(30,32,26,0.25)');
  scuffs(ctx, w, h, rand, 40);
  const height = surface(256, 256, 'rgb(140,140,140)');
  grainHeight(height.ctx, w, h, rand, 3000, 80);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [2, 1],
    normalStrength: 1.2,
    roughness: 0.9,
    metalness: 0.04,
  });
}

function makeGravel() {
  const rand = makeRng(3111);
  const { canvas, ctx, w, h } = surface(256, 256, '#4a4a44');
  for (let i = 0; i < 5200; i++) {
    const v = 60 + Math.floor(rand() * 80);
    ctx.fillStyle = `rgba(${v},${v - 2},${v - 8},${(0.25 + rand() * 0.5).toFixed(3)})`;
    const s = 1.5 + rand() * 4;
    ctx.fillRect(rand() * w, rand() * h, s, s * 0.8);
  }
  blotches(ctx, w, h, rand, 12, 14, 54, 'rgba(16,16,12,0.3)', 'rgba(180,175,160,0.05)');
  const height = surface(256, 256, 'rgb(110,110,110)');
  for (let i = 0; i < 5200; i++) {
    const v = 60 + Math.floor(rand() * 150);
    height.ctx.fillStyle = `rgb(${v},${v},${v})`;
    const s = 2 + rand() * 4;
    height.ctx.fillRect(rand() * w, rand() * h, s, s * 0.8);
  }
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [10, 10],
    normalStrength: 2.2,
    normalScale: 1,
    roughness: 0.98,
    metalness: 0.02,
  });
}

// --------------------------------------------------------------- containers

const CONTAINER_PAINTS = [
  { base: '#7a4034', seed: 4101 }, // rust red
  { base: '#3f5c6b', seed: 4102 }, // faded steel blue
  { base: '#535a3d', seed: 4103 }, // olive drab
  { base: '#8b8368', seed: 4104 }, // sand / cream
  { base: '#2f5250', seed: 4105 }, // dark teal
];

function makeContainer(paint) {
  const rand = makeRng(paint.seed);
  const { canvas, ctx, w, h } = surface(256, 256);
  ctx.fillStyle = paint.base;
  ctx.fillRect(0, 0, w, h);

  // corrugation ribs
  const rib = 16;
  for (let x = -rib; x < w + rib; x += rib) {
    const grd = ctx.createLinearGradient(x, 0, x + rib, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.38)');
    grd.addColorStop(0.28, 'rgba(255,255,255,0.11)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.04)');
    grd.addColorStop(0.8, 'rgba(0,0,0,0.1)');
    grd.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, 14, rib, h - 40);
  }

  // top and bottom rails
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, h - 26, w, 26);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(0, 14, w, 2);
  ctx.fillRect(0, h - 26, w, 2);

  // panel seams
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  for (const x of [w * 0.33, w * 0.66]) {
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, h - 26);
    ctx.stroke();
  }

  // faded patches and paint wear
  blotches(ctx, w, h, rand, 14, 12, 56, 'rgba(24,26,24,0.16)', 'rgba(214,214,196,0.09)');
  grain(ctx, w, h, rand, 6000, 0.07, 0.15, 3);

  // drip rust below fittings
  for (let i = 0; i < 16; i++) {
    const x = rand() * w;
    const y = 14 + rand() * h * 0.35;
    const len = 20 + rand() * 90;
    const grd = ctx.createLinearGradient(x, y, x, y + len);
    grd.addColorStop(0, 'rgba(96,48,24,0.5)');
    grd.addColorStop(1, 'rgba(96,48,24,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, 1 + rand() * 3, len);
  }

  // chipped paint over grey primer
  for (let i = 0; i < 40; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 2 + rand() * 7;
    ctx.fillStyle = `rgba(122,120,112,${(0.18 + rand() * 0.3).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.6, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // dirt band at the bottom
  const dirt = ctx.createLinearGradient(0, h * 0.62, 0, h);
  dirt.addColorStop(0, 'rgba(16,14,11,0)');
  dirt.addColorStop(1, 'rgba(16,14,11,0.55)');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);

  scuffs(ctx, w, h, rand, 60);

  // ribbed height map
  const height = surface(256, 256, 'rgb(96,96,96)');
  for (let x = -rib; x < w + rib; x += rib) {
    const grd = height.ctx.createLinearGradient(x, 0, x + rib, 0);
    grd.addColorStop(0, 'rgb(60,60,60)');
    grd.addColorStop(0.3, 'rgb(205,205,205)');
    grd.addColorStop(0.6, 'rgb(170,170,170)');
    grd.addColorStop(1, 'rgb(58,58,58)');
    height.ctx.fillStyle = grd;
    height.ctx.fillRect(x, 14, rib, h - 40);
  }
  height.ctx.fillStyle = 'rgb(220,220,220)';
  height.ctx.fillRect(0, 0, w, 14);
  height.ctx.fillRect(0, h - 26, w, 26);
  grainHeight(height.ctx, w, h, rand, 4000, 40);

  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    roughCanvas: roughCanvas(paint.seed + 40, '#bdbdbd', 2400, 'rgba(70,70,70,0.3)'),
    repeat: [3, 1],
    normalStrength: 2.4,
    normalScale: 1.1,
    roughness: 0.62,
    metalness: 0.35,
  });
}

// ------------------------------------------------------------------- metals

function makeSteelDark() {
  const rand = makeRng(5101);
  const { canvas, ctx, w, h } = surface(256, 256, '#3a3f3c');
  grain(ctx, w, h, rand, 7000, 0.09, 0.2, 3);
  // weld beads
  ctx.strokeStyle = 'rgba(120,124,116,0.35)';
  ctx.lineWidth = 3;
  for (const y of [h * 0.25, h * 0.7]) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      ctx.lineTo(x, y + Math.sin(x * 0.6) * 1.2);
    }
    ctx.stroke();
  }
  scuffs(ctx, w, h, rand, 90);
  blotches(ctx, w, h, rand, 10, 10, 40, 'rgba(90,54,28,0.22)', 'rgba(200,205,200,0.04)');
  streaksDown(ctx, w, h, rand, 6, 'rgba(90,52,26,0.22)');
  const height = surface(256, 256, 'rgb(140,140,140)');
  grainHeight(height.ctx, w, h, rand, 3000, 60);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [2, 2],
    normalStrength: 1.4,
    roughness: 0.58,
    metalness: 0.72,
  });
}

function makeSteelPainted() {
  const rand = makeRng(5201);
  const { canvas, ctx, w, h } = surface(256, 256, '#5e6a63');
  grain(ctx, w, h, rand, 8000, 0.08, 0.16, 3);
  blotches(ctx, w, h, rand, 14, 12, 46, 'rgba(24,30,26,0.2)', 'rgba(230,232,220,0.05)');
  // edge wear
  ctx.fillStyle = 'rgba(150,150,140,0.25)';
  ctx.fillRect(0, 0, w, 3);
  ctx.fillRect(0, h - 3, w, 3);
  scuffs(ctx, w, h, rand, 70);
  streaksDown(ctx, w, h, rand, 8, 'rgba(96,52,26,0.2)');
  const height = surface(256, 256, 'rgb(150,150,150)');
  grainHeight(height.ctx, w, h, rand, 2600, 50);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [2, 2],
    normalStrength: 1.2,
    roughness: 0.66,
    metalness: 0.5,
  });
}

function makeRust() {
  const rand = makeRng(5301);
  const { canvas, ctx, w, h } = surface(256, 256, '#6a3f26');
  for (let i = 0; i < 2600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 2 + rand() * 14;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    const warm = rand() < 0.6;
    grd.addColorStop(0, warm ? 'rgba(148,84,42,0.5)' : 'rgba(56,32,20,0.5)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, w, h, rand, 6000, 0.1, 0.18, 2.5);
  const height = surface(256, 256, 'rgb(120,120,120)');
  grainHeight(height.ctx, w, h, rand, 5000, 150);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [2, 2],
    normalStrength: 2.6,
    normalScale: 1.1,
    roughness: 0.95,
    metalness: 0.3,
  });
}

// --------------------------------------------------------------------- wood

function makeWood() {
  const rand = makeRng(6101);
  const { canvas, ctx, w, h } = surface(256, 256, '#6b5335');
  const plank = 36;
  for (let y = 0; y < h; y += plank) {
    const shade = 88 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${shade + 22},${shade - 4},${Math.floor(shade * 0.62)})`;
    ctx.fillRect(0, y, w, plank - 2);
    ctx.fillStyle = 'rgba(20,12,6,0.55)';
    ctx.fillRect(0, y + plank - 2, w, 2);
    // grain lines
    ctx.strokeStyle = 'rgba(38,24,12,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const yy = y + 3 + rand() * (plank - 8);
      ctx.beginPath();
      ctx.moveTo(0, yy);
      for (let x = 0; x <= w; x += 16) {
        ctx.lineTo(x, yy + Math.sin(x * 0.05 + i) * 1.4);
      }
      ctx.stroke();
    }
    // knots
    if (rand() < 0.5) {
      const kx = rand() * w;
      const ky = y + plank * 0.5;
      ctx.fillStyle = 'rgba(40,24,12,0.5)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 3 + rand() * 3, 2 + rand() * 2, rand(), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // nail stains and splits
  for (let i = 0; i < 14; i++) {
    const x = rand() * w;
    const y = Math.floor(rand() * (h / plank)) * plank + plank * 0.5;
    const grd = ctx.createLinearGradient(x, y, x, y + 26);
    grd.addColorStop(0, 'rgba(48,32,18,0.55)');
    grd.addColorStop(1, 'rgba(48,32,18,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, 2, 26);
  }
  scuffs(ctx, w, h, rand, 60);
  const height = surface(256, 256, 'rgb(130,130,130)');
  for (let y = 0; y < h; y += plank) {
    height.ctx.fillStyle = 'rgb(80,80,80)';
    height.ctx.fillRect(0, y + plank - 3, w, 3);
    grainHeight(height.ctx, w, h, rand, 800, 70);
  }
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [2, 2],
    normalStrength: 1.6,
    roughness: 0.9,
    metalness: 0.02,
  });
}

function makeTarp() {
  const rand = makeRng(6201);
  const { canvas, ctx, w, h } = surface(256, 256, '#4a5348');
  grain(ctx, w, h, rand, 9000, 0.08, 0.12, 2);
  // folds
  for (let i = 0; i < 9; i++) {
    const x = rand() * w;
    const band = 6 + rand() * 18;
    const grd = ctx.createLinearGradient(x, 0, x + band, 0);
    grd.addColorStop(0, 'rgba(0,0,0,0.22)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.08)');
    grd.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = grd;
    ctx.fillRect(x, 0, band, h);
  }
  blotches(ctx, w, h, rand, 12, 14, 54, 'rgba(20,24,18,0.22)', 'rgba(200,205,190,0.04)');
  const height = surface(256, 256, 'rgb(128,128,128)');
  grainHeight(height.ctx, w, h, rand, 6000, 110);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [2, 2],
    normalStrength: 1.8,
    roughness: 0.88,
    metalness: 0.03,
  });
}

function makeRubber() {
  const rand = makeRng(6301);
  const { canvas, ctx, w, h } = surface(256, 256, '#16181a');
  grain(ctx, w, h, rand, 4000, 0.05, 0.12, 2);
  // tread lines
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 6;
  for (let y = 0; y < h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const height = surface(256, 256, 'rgb(130,130,130)');
  for (let y = 0; y < h; y += 22) {
    height.ctx.fillStyle = 'rgb(70,70,70)';
    height.ctx.fillRect(0, y, w, 6);
  }
  grainHeight(height.ctx, w, h, rand, 2000, 50);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [1, 1],
    normalStrength: 1.6,
    roughness: 0.95,
    metalness: 0.02,
  });
}

function makeHazard() {
  const rand = makeRng(6401);
  const { canvas, ctx, w, h } = surface(256, 256, '#2b2d27');
  ctx.save();
  ctx.strokeStyle = 'rgba(206,168,52,0.92)';
  ctx.lineWidth = 30;
  for (let i = -h * 2; i < w + h * 2; i += 78) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();
  }
  ctx.restore();
  grain(ctx, w, h, rand, 7000, 0.06, 0.2, 3);
  scuffs(ctx, w, h, rand, 120);
  blotches(ctx, w, h, rand, 10, 12, 44, 'rgba(12,14,12,0.35)', 'rgba(240,230,200,0.05)');
  const height = surface(256, 256, 'rgb(130,130,130)');
  grainHeight(height.ctx, w, h, rand, 2500, 50);
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [1, 3],
    normalStrength: 1.2,
    roughness: 0.9,
    metalness: 0.12,
  });
}

// ------------------------------------------------------------- transparency

function makeChainLink() {
  const rand = makeRng(7101);
  const { canvas, ctx, w, h } = surface(256, 256);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(176,182,180,0.95)';
  ctx.lineWidth = 3;
  const step = 32;
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + h, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }
  // dirt on the wire
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(70,64,52,${(0.1 + rand() * 0.35).toFixed(3)})`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  return standard({
    colorCanvas: canvas,
    repeat: [6, 3],
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.6,
    metalness: 0.55,
  });
}

function makeRoadPaint() {
  const rand = makeRng(7201);
  const { canvas, ctx, w, h } = surface(512, 512);
  ctx.clearRect(0, 0, w, h);

  const paint = (alpha) => `rgba(226,226,214,${alpha})`;
  ctx.strokeStyle = paint(0.85);
  ctx.lineWidth = 14;
  // continuous edge line
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(20, h);
  ctx.stroke();
  // lane dashes
  ctx.setLineDash([90, 70]);
  ctx.lineWidth = 12;
  for (const x of [w * 0.42, w * 0.78]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // stop bar
  ctx.fillStyle = paint(0.8);
  ctx.fillRect(0, h * 0.62, w * 0.36, 16);
  // chevrons
  ctx.strokeStyle = paint(0.7);
  ctx.lineWidth = 16;
  for (let i = 0; i < 3; i++) {
    const y = h * 0.12 + i * 62;
    ctx.beginPath();
    ctx.moveTo(w * 0.52, y);
    ctx.lineTo(w * 0.62, y + 30);
    ctx.lineTo(w * 0.52, y + 60);
    ctx.stroke();
  }

  // worn: erase specks and streaks
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${(0.2 + rand() * 0.8).toFixed(3)})`;
    const s = 1 + rand() * 7;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
  ctx.globalCompositeOperation = 'source-over';

  return standard({
    colorCanvas: canvas,
    repeat: [1, 1],
    transparent: true,
    alphaTest: 0.3,
    roughness: 0.92,
    metalness: 0.02,
    depthWrite: false,
  });
}

function makeStencil() {
  const rand = makeRng(7301);
  const { canvas, ctx, w, h } = surface(512, 512);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(228,228,216,0.9)';
  ctx.font = 'bold 300px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('07', w / 2, h * 0.42);
  ctx.font = 'bold 62px monospace';
  ctx.fillStyle = 'rgba(228,228,216,0.8)';
  ctx.fillText('KEEP CLEAR', w / 2, h * 0.76);

  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 4200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${(0.15 + rand() * 0.75).toFixed(3)})`;
    const s = 1 + rand() * 6;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
  ctx.globalCompositeOperation = 'source-over';

  return standard({
    colorCanvas: canvas,
    repeat: [1, 1],
    transparent: true,
    alphaTest: 0.3,
    roughness: 0.95,
    metalness: 0.02,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- buildings

function makeGlassWindows() {
  const rand = makeRng(8101);
  const { canvas, ctx, w, h } = surface(512, 512);
  const emissive = surface(512, 512, '#000000');
  ctx.fillStyle = '#20272b';
  ctx.fillRect(0, 0, w, h);

  const cols = 10;
  const rows = 8;
  const cw = w / cols;
  const ch = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 4;
      const y = r * ch + 5;
      const ww = cw - 8;
      const hh = ch - 10;
      const lit = rand() < 0.24;
      if (lit) {
        const warm = rand() < 0.75;
        const grd = ctx.createLinearGradient(x, y, x, y + hh);
        grd.addColorStop(0, warm ? '#ffd8a2' : '#cfe6ff');
        grd.addColorStop(1, warm ? '#c99356' : '#8fb4cc');
        ctx.fillStyle = grd;
        ctx.fillRect(x, y, ww, hh);

        const egrd = emissive.ctx.createLinearGradient(x, y, x, y + hh);
        egrd.addColorStop(0, warm ? '#ffd09a' : '#cfe6ff');
        egrd.addColorStop(1, warm ? '#a8703c' : '#6f92ad');
        emissive.ctx.fillStyle = egrd;
        emissive.ctx.fillRect(x, y, ww, hh);
        // silhouettes / blinds
        emissive.ctx.fillStyle = 'rgba(0,0,0,0.35)';
        emissive.ctx.fillRect(x, y, ww, hh * (0.15 + rand() * 0.2));
      } else {
        const grd = ctx.createLinearGradient(x, y, x + ww, y + hh);
        grd.addColorStop(0, 'rgba(58,72,80,0.9)');
        grd.addColorStop(0.5, 'rgba(28,38,44,0.95)');
        grd.addColorStop(1, 'rgba(16,22,26,0.95)');
        ctx.fillStyle = grd;
        ctx.fillRect(x, y, ww, hh);
        // reflection streak
        ctx.fillStyle = `rgba(150,175,190,${(0.05 + rand() * 0.12).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(x, y + hh);
        ctx.lineTo(x + ww * 0.55, y);
        ctx.lineTo(x + ww, y);
        ctx.lineTo(x + ww * 0.4, y + hh);
        ctx.closePath();
        ctx.fill();
      }
      // mullion and sill
      ctx.strokeStyle = 'rgba(14,18,20,0.9)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, ww, hh);
    }
    ctx.fillStyle = 'rgba(90,94,92,0.55)';
    ctx.fillRect(0, r * ch, w, 4);
  }

  grain(ctx, w, h, rand, 3000, 0.04, 0.08, 2);

  const height = surface(512, 512, 'rgb(110,110,110)');
  for (let r = 0; r < rows; r++) {
    height.ctx.fillStyle = 'rgb(40,40,40)';
    height.ctx.fillRect(0, r * ch, w, 4);
  }

  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    emissiveCanvas: emissive.canvas,
    emissive: 0xffd8a8,
    emissiveIntensity: 1.15,
    repeat: [4, 2],
    normalStrength: 1,
    normalScale: 0.6,
    roughness: 0.55,
    metalness: 0.35,
  });
}

function makeFacade() {
  const rand = makeRng(8201);
  const { canvas, ctx, w, h } = surface(512, 512, '#767a72');
  grain(ctx, w, h, rand, 9000, 0.07, 0.14, 3);
  // floor slab lines
  for (let y = 0; y < h; y += 96) {
    ctx.fillStyle = 'rgba(28,30,26,0.35)';
    ctx.fillRect(0, y, w, 5);
    ctx.fillStyle = 'rgba(240,240,228,0.06)';
    ctx.fillRect(0, y + 5, w, 2);
  }
  // concrete panel joints
  for (let x = 0; x < w; x += 128) {
    ctx.fillStyle = 'rgba(28,30,26,0.22)';
    ctx.fillRect(x, 0, 3, h);
  }
  streaksDown(ctx, w, h, rand, 26, 'rgba(22,24,20,0.2)');
  blotches(ctx, w, h, rand, 14, 20, 80, 'rgba(26,28,22,0.18)', 'rgba(220,220,205,0.04)');
  scuffs(ctx, w, h, rand, 60);
  const height = surface(512, 512, 'rgb(134,134,134)');
  grainHeight(height.ctx, w, h, rand, 6000, 70);
  for (let y = 0; y < h; y += 96) {
    height.ctx.fillStyle = 'rgb(60,60,60)';
    height.ctx.fillRect(0, y, w, 5);
  }
  return standard({
    colorCanvas: canvas,
    heightCanvas: height.canvas,
    repeat: [4, 4],
    normalStrength: 1.2,
    normalScale: 0.7,
    roughness: 0.94,
    metalness: 0.03,
  });
}

// --------------------------------------------------------------- water, decals

function makeWater() {
  const rand = makeRng(9101);
  const height = surface(512, 512, 'rgb(128,128,128)');
  for (let i = 0; i < 26; i++) {
    const cy = rand() * 512;
    const amp = 6 + rand() * 16;
    const freq = 0.02 + rand() * 0.05;
    for (let x = 0; x < 512; x++) {
      const v = 128 + Math.sin(x * freq + i) * amp;
      height.ctx.fillStyle = `rgb(${Math.round(v)},${Math.round(v)},${Math.round(v)})`;
      height.ctx.fillRect(x, cy, 1, 2 + rand() * 3);
    }
  }
  grainHeight(height.ctx, 512, 512, rand, 4000, 40);

  return standard({
    color: 0x0d1518,
    heightCanvas: height.canvas,
    repeat: [8, 8],
    normalStrength: 1.1,
    normalScale: 0.45,
    roughness: 0.08,
    metalness: 0.85,
  });
}

function makePuddle() {
  const rand = makeRng(9201);
  const height = surface(256, 256, 'rgb(128,128,128)');
  for (let i = 0; i < 10; i++) {
    const cx = rand() * 256;
    const cy = rand() * 256;
    const r = 20 + rand() * 70;
    const grd = height.ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grd.addColorStop(0, 'rgba(180,180,180,0.5)');
    grd.addColorStop(1, 'rgba(128,128,128,0)');
    height.ctx.fillStyle = grd;
    height.ctx.beginPath();
    height.ctx.arc(cx, cy, r, 0, Math.PI * 2);
    height.ctx.fill();
  }
  return standard({
    color: 0x0b1012,
    heightCanvas: height.canvas,
    repeat: [1, 1],
    normalStrength: 0.8,
    normalScale: 0.25,
    roughness: 0.04,
    metalness: 0.9,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
}

// ------------------------------------------------------------------- factory

export function createMaterials() {
  if (cache) return cache;

  const materials = {
    asphalt: makeAsphalt(),
    concrete: makeConcrete(),
    concreteFloor: makeConcreteFloor(),
    curb: makeCurb(),
    gravel: makeGravel(),
    container: CONTAINER_PAINTS.map((paint) => makeContainer(paint)),
    steelDark: makeSteelDark(),
    steelPainted: makeSteelPainted(),
    rust: makeRust(),
    wood: makeWood(),
    tarp: makeTarp(),
    rubber: makeRubber(),
    hazard: makeHazard(),
    chainLink: makeChainLink(),
    glassWindows: makeGlassWindows(),
    facade: makeFacade(),
    water: makeWater(),
    puddle: makePuddle(),
    roadPaint: makeRoadPaint(),
    stencil: makeStencil(),
  };

  cache = materials;
  return materials;
}

export default createMaterials;
