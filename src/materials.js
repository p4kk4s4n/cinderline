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
  tex.anisotropy = 4;
  return tex;
}

function createIronRivetedTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(101);

  ctx.fillStyle = '#25272b';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  // Soot & brushed metal mottling
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 6 + rand() * 24;
    const h = 2 + rand() * 8;
    const v = 28 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    ctx.fillRect(x, y, w, h);
    const bv = 100 + Math.floor(rand() * 40);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.25)`;
    bCtx.fillRect(x, y, w, h);
  }

  // Panel seams
  ctx.strokeStyle = '#141518';
  ctx.lineWidth = 4;
  bCtx.strokeStyle = '#202020';
  bCtx.lineWidth = 4;
  for (const pos of [0, 128]) {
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

  // Embossed rivets along edges
  const drawRivet = (rx, ry) => {
    ctx.fillStyle = '#121316';
    ctx.beginPath();
    ctx.arc(rx + 1, ry + 1, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#484c54';
    ctx.beginPath();
    ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6c727c';
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();

    bCtx.fillStyle = '#ececec';
    bCtx.beginPath();
    bCtx.arc(rx, ry, 3.8, 0, Math.PI * 2);
    bCtx.fill();
  };

  for (let i = 16; i < size; i += 24) {
    drawRivet(i, 10);
    drawRivet(i, 118);
    drawRivet(i, 138);
    drawRivet(i, 246);
    drawRivet(10, i);
    drawRivet(118, i);
    drawRivet(138, i);
    drawRivet(246, i);
  }

  return {
    map: configureTex(canvas, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
  };
}

function createBrassTarnishedTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(202);

  ctx.fillStyle = '#9c7834';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const y = rand() * size;
    const alpha = 0.08 + rand() * 0.16;
    ctx.fillStyle = rand() > 0.4 ? `rgba(218,176,84,${alpha})` : `rgba(68,52,24,${alpha})`;
    ctx.fillRect(0, y, size, 1 + rand() * 2);
  }

  // Tarnish & verdigris crevices
  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.75 ? 'rgba(54,84,68,0.28)' : 'rgba(58,42,18,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(50,36,14,0.6)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 3;
  bCtx.strokeRect(2, 2, size - 4, size - 4);

  return {
    map: configureTex(canvas, 1, 1, true),
    bumpMap: configureTex(bumpC, 1, 1, false),
  };
}

function createTimberCharredTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(303);

  ctx.fillStyle = '#473122';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const plankW = 32;
  for (let px = 0; px < size; px += plankW) {
    const tone = Math.floor(rand() * 18) - 9;
    ctx.fillStyle = `rgb(${72 + tone},${50 + tone},${35 + tone})`;
    ctx.fillRect(px + 1, 0, plankW - 2, size);

    // Wood grain
    for (let g = 0; g < 18; g++) {
      const gx = px + 3 + rand() * (plankW - 6);
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(28,18,12,0.45)' : 'rgba(98,70,48,0.28)';
      ctx.lineWidth = 1 + rand();
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx + (rand() - 0.5) * 4, size);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = '#1b120c';
    ctx.fillRect(px, 0, 2, size);
    bCtx.fillStyle = '#242424';
    bCtx.fillRect(px, 0, 2, size);

    // Nail heads
    for (const ny of [22, 128, 234]) {
      ctx.fillStyle = '#18191c';
      ctx.beginPath();
      ctx.arc(px + plankW * 0.5, ny, 2.2, 0, Math.PI * 2);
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
  const { canvas, ctx, size } = makeCanvas(256);
  const { canvas: bumpC, ctx: bCtx } = makeCanvas(256);
  const rand = makeSeededRand(505);

  ctx.fillStyle = '#363433';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 5;
    const v = 36 + Math.floor(rand() * 36);
    ctx.fillStyle = `rgba(${v + 4},${v + 1},${v},0.45)`;
    ctx.fillRect(x, y, r, r);
    const bv = 70 + Math.floor(rand() * 90);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(x, y, r, r);
  }

  // Cinder fissures
  ctx.strokeStyle = 'rgba(20,18,17,0.5)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rand() - 0.5) * 50;
      y += (rand() - 0.5) * 50;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return {
    map: configureTex(canvas, 12, 12, true),
    bumpMap: configureTex(bumpC, 12, 12, false),
  };
}

function createBallastTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const rand = makeSeededRand(606);

  ctx.fillStyle = '#2d2a28';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 4;
    const v = 28 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgb(${v + 4},${v},${v - 2})`;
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

  ctx.fillStyle = '#2a2220';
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
      const shade = Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${78 + shade},${45 + Math.floor(shade * 0.6)},${38 + Math.floor(shade * 0.5)})`;
      ctx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
      bCtx.fillStyle = '#b4b4b4';
      bCtx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
    }
  }

  // Soot grime streaks
  for (let i = 0; i < 35; i++) {
    ctx.fillStyle = 'rgba(14,13,13,0.3)';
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

  ctx.fillStyle = '#242629';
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
      const v = 58 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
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
    grad.addColorStop(0, '#302925');
    grad.addColorStop(0.5, '#584436');
    grad.addColorStop(1, '#2a2422');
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
    ctx.fillStyle = 'rgba(116,52,22,0.28)';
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

  // Aged dark iron plate + parchment inset
  ctx.fillStyle = '#1b1815';
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.strokeStyle = '#4e3b20';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 152);

  // Corner brass rivets
  for (const [rx, ry] of [[24, 24], [488, 24], [24, 168], [488, 168]]) {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#f2dec0';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, subtitle ? 76 : 96, 446);

  if (subtitle) {
    ctx.fillStyle = accentColor;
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
      color: 0x202226,
      bumpMap: ironTex.bumpMap,
      bumpScale: 0.02,
      metalness: 0.75,
      roughness: 0.52,
    }),
    ironRail: new THREE.MeshStandardMaterial({
      color: 0x62676f,
      metalness: 0.85,
      roughness: 0.32,
    }),
    brassTarnished: new THREE.MeshStandardMaterial({
      map: brassTex.map,
      bumpMap: brassTex.bumpMap,
      bumpScale: 0.02,
      metalness: 0.82,
      roughness: 0.34,
    }),
    brassBright: new THREE.MeshStandardMaterial({
      color: 0xd8a648,
      metalness: 0.88,
      roughness: 0.25,
    }),
    timberCharred: new THREE.MeshStandardMaterial({
      map: timberTex.map,
      bumpMap: timberTex.bumpMap,
      bumpScale: 0.025,
      metalness: 0.08,
      roughness: 0.85,
    }),
    timberLight: new THREE.MeshStandardMaterial({
      color: 0x765136,
      map: timberTex.map,
      roughness: 0.82,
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
      color: 0x434140,
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.08,
    }),
    ironVein: new THREE.MeshStandardMaterial({
      color: 0x7d5840,
      metalness: 0.72,
      roughness: 0.44,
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
      color: 0x2c2b2d,
      transparent: true,
      opacity: 0.55,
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
