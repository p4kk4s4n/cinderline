import * as THREE from 'three';

function makeCanvas(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx, size };
}

function makeSeededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return tex;
}

function createIronRivetedTextures() {
  const { canvas, ctx, size } = makeCanvas(512);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(512);
  const rand = makeSeededRand(101);

  const baseGrad = ctx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#626b75');
  baseGrad.addColorStop(0.5, '#545c66');
  baseGrad.addColorStop(1, '#68717c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, size, size);

  // Soft radial brushed pewter sheen
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 44;
    const v = 92 + Math.floor(rand() * 34);
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, `rgba(${v},${v + 4},${v + 10},0.22)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft beveled panel seams
  ctx.strokeStyle = 'rgba(42, 47, 54, 0.55)';
  ctx.lineWidth = 4;
  bCtx.strokeStyle = '#323232';
  bCtx.lineWidth = 5;
  for (const pos of [0, 256]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, size);
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(pos, 0);
    bCtx.lineTo(pos, size);
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
  }

  const drawRivet = (rx, ry) => {
    const rg = ctx.createRadialGradient(rx - 2, ry - 2, 1, rx, ry, 7);
    rg.addColorStop(0, '#bcc5d1');
    rg.addColorStop(0.6, '#7a838f');
    rg.addColorStop(1, '#3b414a');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();

    const bg = bCtx.createRadialGradient(rx, ry, 1, rx, ry, 7);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#585858');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(rx, ry, 7, 0, Math.PI * 2);
    bCtx.fill();
  };

  for (let i = 28; i < size; i += 48) {
    drawRivet(i, 18);
    drawRivet(i, 238);
    drawRivet(i, 274);
    drawRivet(i, 494);
    drawRivet(18, i);
    drawRivet(238, i);
    drawRivet(274, i);
    drawRivet(494, i);
  }

  return {
    map: configureTex(canvas, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
  };
}

function createBrassTarnishedTextures() {
  const { canvas, ctx, size } = makeCanvas(512);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(512);
  const rand = makeSeededRand(202);

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#e6b85c');
  grad.addColorStop(0.5, '#d4a448');
  grad.addColorStop(1, '#ecc26b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const y = rand() * size;
    const alpha = 0.05 + rand() * 0.1;
    ctx.fillStyle = rand() > 0.35 ? `rgba(255,235,175,${alpha})` : `rgba(145,104,36,${alpha})`;
    ctx.fillRect(0, y, size, 1.5 + rand() * 2.5);
  }

  for (let i = 0; i < 55; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 12 + rand() * 34;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.78 ? 'rgba(120,165,140,0.16)' : 'rgba(165,120,48,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: configureTex(canvas, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
  };
}

function createTimberCharredTextures() {
  const { canvas, ctx, size } = makeCanvas(512);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(512);
  const rand = makeSeededRand(303);

  ctx.fillStyle = '#b48452';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankW = 64;
  for (let px = 0; px < size; px += plankW) {
    const tone = Math.floor(rand() * 18) - 9;
    const pg = ctx.createLinearGradient(px, 0, px + plankW, 0);
    pg.addColorStop(0, `rgb(${176 + tone},${128 + tone},${78 + tone})`);
    pg.addColorStop(0.5, `rgb(${194 + tone},${144 + tone},${92 + tone})`);
    pg.addColorStop(1, `rgb(${172 + tone},${124 + tone},${76 + tone})`);
    ctx.fillStyle = pg;
    ctx.fillRect(px + 2, 0, plankW - 4, size);

    // Smooth curved Bezier honey-oak wood grain
    for (let g = 0; g < 18; g++) {
      const gx = px + 6 + rand() * (plankW - 12);
      const ctrl = gx + (rand() - 0.5) * 14;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(115,74,38,0.24)' : 'rgba(232,192,142,0.28)';
      ctx.lineWidth = 1.5 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.quadraticCurveTo(ctrl, size * 0.5, gx + (rand() - 0.5) * 6, size);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(98, 66, 38, 0.48)';
    ctx.fillRect(px, 0, 3, size);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(px, 0, 3, size);

    for (const ny of [44, 256, 468]) {
      ctx.fillStyle = '#5c646e';
      ctx.beginPath();
      ctx.arc(px + plankW * 0.5, ny, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return {
    map: configureTex(canvas, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
  };
}

function createEmberCoalTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: emC, ctx: eCtx } = makeCanvas(256);
  const rand = makeSeededRand(404);

  ctx.fillStyle = '#181617';
  ctx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Glowing cracks
  for (let i = 0; i < 42; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.strokeStyle = '#ff6a18';
    ctx.lineWidth = 2 + rand() * 3;
    eCtx.strokeStyle = rand() > 0.3 ? '#ff5510' : '#ffaa30';
    eCtx.lineWidth = 2.5 + rand() * 4;
    ctx.beginPath();
    eCtx.beginPath();
    ctx.moveTo(x, y);
    eCtx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.5) * 44;
      ctx.lineTo(x, y);
      eCtx.lineTo(x, y);
    }
    ctx.stroke();
    eCtx.stroke();
  }

  // Dark coal lumps over cracks
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 14;
    ctx.fillStyle = `rgb(${18 + Math.floor(rand() * 20)},${17 + Math.floor(rand() * 16)},${19 + Math.floor(rand() * 16)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: configureTex(canvas, 1, 1, true),
    emissiveMap: configureTex(emC, 1, 1, true),
  };
}

function createAshGroundTextures() {
  const { canvas, ctx, size } = makeCanvas(512);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(512);
  const rand = makeSeededRand(505);

  ctx.fillStyle = '#c9bca6';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 26;
    const v = 178 + Math.floor(rand() * 44);
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, `rgba(${v + 12},${v + 2},${v - 14},0.28)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 80 + Math.floor(rand() * 75);
    const bg = bCtx.createRadialGradient(x, y, 1, x, y, r);
    bg.addColorStop(0, `rgba(${bv},${bv},${bv},0.25)`);
    bg.addColorStop(1, 'rgba(124,124,124,0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  return {
    map: configureTex(canvas, 10, 10, true),
    bumpMap: configureTex(bumpC, 10, 10, false),
  };
}

export function createRoundedBoxGeo(w, h, d, radius = 0.05, segments = 3) {
  const r = Math.max(0.002, Math.min(radius, Math.abs(w) * 0.22, Math.abs(h) * 0.22, Math.abs(d) * 0.22));
  const iw = Math.max(0.002, w - 2 * r);
  const ih = Math.max(0.002, h - 2 * r);
  const id = Math.max(0.002, d - 2 * r);
  const cr = Math.min(r * 0.6, iw * 0.25, ih * 0.25);

  const shape = new THREE.Shape();
  const hw = iw * 0.5;
  const hh = ih * 0.5;
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: id,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: segments,
    curveSegments: segments,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

export function createSmoothRockGeo(radius = 0.24, detail = 2) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const s = 1 + 0.1 * Math.sin(vx * 9.3 + vy * 7.1) * Math.cos(vz * 8.7);
    pos.setXYZ(i, vx * s, vy * s * 0.85, vz * s);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedBoulderGeo() {
  const geo = new THREE.IcosahedronGeometry(1.05, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 1 + 0.14 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 3.3);
    pos.setXYZ(i, vx * n, vy * n * 0.82, vz * n);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSmoothHillGeo() {
  const geo = new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  geo.computeVertexNormals();
  return geo;
}

function createBallastTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const rand = makeSeededRand(606);

  ctx.fillStyle = '#999084';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 4;
    const v = 132 + Math.floor(rand() * 58);
    ctx.fillStyle = `rgb(${v + 6},${v},${v - 6})`;
    ctx.fillRect(x, y, w, w);
  }

  return {
    map: configureTex(canvas, 2, 18, true),
  };
}

function createBrickVictorianTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(707);

  ctx.fillStyle = '#dfd5c5';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset;
      const by = r * rh;
      const shade = Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${186 + shade},${98 + Math.floor(shade * 0.65)},${68 + Math.floor(shade * 0.5)})`;
      ctx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
      bCtx.fillStyle = '#b4b4b4';
      bCtx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
    }
  }

  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = 'rgba(248,238,220,0.16)';
    ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 18, 20 + rand() * 50);
  }

  return {
    map: configureTex(canvas, 2, 2, true),
    bumpMap: configureTex(bumpC, 2, 2, false),
  };
}

function createStoneBastionTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(808);

  ctx.fillStyle = '#a89f92';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  const rows = 4;
  const cols = 2;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const v = 186 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgb(${v + 6},${v + 2},${v - 8})`;
      ctx.fillRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
      bCtx.fillStyle = '#c4c4c4';
      bCtx.fillRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }

  return {
    map: configureTex(canvas, 2, 2, true),
    bumpMap: configureTex(bumpC, 2, 2, false),
  };
}

function createCorrugatedRustTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(909);

  for (let x = 0; x < size; x += 16) {
    const grad = ctx.createLinearGradient(x, 0, x + 16, 0);
    grad.addColorStop(0, '#9c5c3a');
    grad.addColorStop(0.5, '#c97e54');
    grad.addColorStop(1, '#8e5132');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 16, size);

    const bGrad = bCtx.createLinearGradient(x, 0, x + 16, 0);
    bGrad.addColorStop(0, '#404040');
    bGrad.addColorStop(0.5, '#d0d0d0');
    bGrad.addColorStop(1, '#404040');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, 16, size);
  }

  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = 'rgba(218,142,88,0.22)';
    ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 26, 6 + rand() * 26);
  }

  return {
    map: configureTex(canvas, 2, 1, true),
    bumpMap: configureTex(bumpC, 2, 1, false),
  };
}

function createGlowTexture() {
  const { canvas, ctx, size } = makeCanvas(128);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,225,165,0.75)');
  grad.addColorStop(0.65, 'rgba(255,150,60,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(title, subtitle = '', accentColor = '#d49a3a') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Light Ivory Parchment plaque + deep espresso text
  ctx.fillStyle = '#f8eed8';
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.strokeStyle = '#c5ae86';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 152);

  // Corner brass rivets
  for (const [rx, ry] of [[24, 24], [488, 24], [24, 168], [488, 168]]) {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#2d2219';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 76 : 96, 446);

  if (subtitle) {
    ctx.fillStyle = '#8b5a14';
    ctx.font = 'bold 21px "Courier New", monospace';
    ctx.fillText(subtitle, 256, 130, 446);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary() {
  const ironTex = createIronRivetedTextures();
  const brassTex = createBrassTarnishedTextures();
  const timberTex = createTimberCharredTextures();
  const emberTex = createEmberCoalTextures();
  const ashTex = createAshGroundTextures();
  const ballastTex = createBallastTextures();
  const brickTex = createBrickVictorianTextures();
  const stoneTex = createStoneBastionTextures();
  const rustTex = createCorrugatedRustTextures();
  const glowTexture = createGlowTexture();

  const mats = {
    ironRiveted: new THREE.MeshStandardMaterial({
      map: ironTex.map,
      bumpMap: ironTex.bumpMap,
      bumpScale: 0.03,
      metalness: 0.72,
      roughness: 0.48,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      color: 0x454d56,
      bumpMap: ironTex.bumpMap,
      bumpScale: 0.02,
      metalness: 0.68,
      roughness: 0.44,
    }),
    ironRail: new THREE.MeshStandardMaterial({
      color: 0x9aa4ae,
      metalness: 0.82,
      roughness: 0.28,
    }),
    brassTarnished: new THREE.MeshStandardMaterial({
      map: brassTex.map,
      bumpMap: brassTex.bumpMap,
      bumpScale: 0.02,
      metalness: 0.78,
      roughness: 0.3,
    }),
    brassBright: new THREE.MeshStandardMaterial({
      color: 0xf0c975,
      metalness: 0.84,
      roughness: 0.22,
    }),
    timberCharred: new THREE.MeshStandardMaterial({
      map: timberTex.map,
      bumpMap: timberTex.bumpMap,
      bumpScale: 0.02,
      metalness: 0.04,
      roughness: 0.76,
    }),
    timberLight: new THREE.MeshStandardMaterial({
      color: 0xd8b182,
      map: timberTex.map,
      roughness: 0.74,
    }),
    emberCoal: new THREE.MeshStandardMaterial({
      map: emberTex.map,
      emissive: new THREE.Color(0xff5b16),
      emissiveMap: emberTex.emissiveMap,
      emissiveIntensity: 2.2,
      roughness: 0.9,
    }),
    ashGround: new THREE.MeshStandardMaterial({
      map: ashTex.map,
      bumpMap: ashTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.96,
      metalness: 0.04,
    }),
    ballastTrack: new THREE.MeshStandardMaterial({
      map: ballastTex.map,
      roughness: 0.95,
      metalness: 0.05,
    }),
    brickVictorian: new THREE.MeshStandardMaterial({
      map: brickTex.map,
      bumpMap: brickTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.86,
      metalness: 0.05,
    }),
    stoneBastion: new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.84,
      metalness: 0.12,
    }),
    corrugatedRust: new THREE.MeshStandardMaterial({
      map: rustTex.map,
      bumpMap: rustTex.bumpMap,
      bumpScale: 0.04,
      metalness: 0.56,
      roughness: 0.65,
    }),
    goldMetal: new THREE.MeshStandardMaterial({
      color: 0xf4c443,
      metalness: 0.92,
      roughness: 0.2,
      emissive: new THREE.Color(0x3a2604),
    }),
    silverMetal: new THREE.MeshStandardMaterial({
      color: 0xbac3cb,
      metalness: 0.88,
      roughness: 0.24,
    }),
    rockBasalt: new THREE.MeshStandardMaterial({
      color: 0xb0a79a,
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.05,
    }),
    ironVein: new THREE.MeshStandardMaterial({
      color: 0xa67858,
      metalness: 0.65,
      roughness: 0.4,
    }),
    rubyGem: new THREE.MeshStandardMaterial({
      color: 0xde2334,
      emissive: new THREE.Color(0x880b18),
      emissiveIntensity: 1.5,
      metalness: 0.35,
      roughness: 0.16,
    }),
    lanternGlass: new THREE.MeshStandardMaterial({
      color: 0xffd07a,
      emissive: new THREE.Color(0xff9b32),
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
    aetherGlow: new THREE.MeshStandardMaterial({
      color: 0x5be5f5,
      emissive: new THREE.Color(0x28cbe0),
      emissiveIntensity: 1.7,
      roughness: 0.2,
    }),
    crimsonGlow: new THREE.MeshStandardMaterial({
      color: 0xd93c28,
      emissive: new THREE.Color(0xb82414),
      emissiveIntensity: 1.4,
      roughness: 0.35,
    }),
    smokePuff: new THREE.MeshBasicMaterial({
      color: 0xeae5dc,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
    weldGhostValid: new THREE.MeshBasicMaterial({
      color: 0xf3b642,
      transparent: true,
      opacity: 0.48,
      wireframe: false,
      depthWrite: false,
    }),
  };

  return {
    mats,
    glowTexture,
    createSignMaterial(title, subtitle, accentColor) {
      return new THREE.MeshBasicMaterial({
        map: createSignTexture(title, subtitle, accentColor),
      });
    },
  };
}
