import * as THREE from 'three';
import {
  BASE_MAX_SPEED,
  REVERSE_MAX_SPEED,
  THROTTLE_LABELS,
  THROTTLE_NOTCHES,
  TRACK_LENGTH,
  TRAIN_BOUNDS,
  toSceneZ,
} from './config.js';
import { sound } from './audio.js';
import { createRoundedBoxGeo } from './materials.js';

function createDialTexture(bg = '#1b1612') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

function drawAnalogDial(dial, value01, label, readout, accent = '#e89d38') {
  const { ctx, tex } = dial;
  ctx.clearRect(0, 0, 256, 256);

  // Dark parchment dial face
  ctx.fillStyle = '#1b1611';
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#9c7834';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Ticks
  const startAngle = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  for (let i = 0; i <= 10; i++) {
    const a = startAngle + (i / 10) * sweep;
    const r1 = i % 2 === 0 ? 86 : 94;
    const r2 = 108;
    ctx.strokeStyle = i >= 8 ? '#c9432b' : '#d7c29e';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.lineTo(128 + Math.cos(a) * r2, 128 + Math.sin(a) * r2);
    ctx.stroke();
  }

  ctx.fillStyle = '#c8b490';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 76);

  ctx.fillStyle = accent;
  ctx.font = 'bold 28px "Courier New", monospace';
  ctx.fillText(readout, 128, 198);

  // Needle
  const clamped = Math.max(0, Math.min(1, value01));
  const na = startAngle + clamped * sweep;
  ctx.strokeStyle = '#e5492c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(na) * 86, 128 + Math.sin(na) * 86);
  ctx.stroke();

  ctx.fillStyle = '#d4a248';
  ctx.beginPath();
  ctx.arc(128, 128, 12, 0, Math.PI * 2);
  ctx.fill();

  tex.needsUpdate = true;
}

function drawOdometerDial(dial, distMeters, notchLabel, brakeOn) {
  const { ctx, tex } = dial;
  ctx.fillStyle = '#181410';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#9c7834';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 240);

  ctx.fillStyle = '#c7b08a';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ODOMETER', 128, 48);

  // Mechanical drum box
  ctx.fillStyle = '#0d0c0b';
  ctx.fillRect(22, 74, 212, 58);
  ctx.strokeStyle = '#6c5429';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 74, 212, 58);

  ctx.fillStyle = '#f2dec0';
  ctx.font = 'bold 34px "Courier New", monospace';
  const metersStr = `${Math.floor(distMeters).toString().padStart(5, '0')}m`;
  ctx.fillText(metersStr, 128, 114);

  ctx.fillStyle = '#d4a248';
  ctx.font = 'bold 24px "Courier New", monospace';
  ctx.fillText(`THROTTLE: ${notchLabel}`, 128, 175);

  ctx.fillStyle = brakeOn ? '#df4b35' : '#6ea862';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(brakeOn ? 'AIR BRAKE: LOCKED' : 'AIR BRAKE: OPEN', 128, 216);

  tex.needsUpdate = true;
}

export function createTrainSystem(scene, matLib) {
  const { mats, glowTexture } = matLib;
  const group = new THREE.Group();
  scene.add(group);

  const interactables = [];
  const weldSurfaces = [];
  const drivingWheels = [];
  const bogieWheels = [];
  const connectingRods = [];
  const pistonHeads = [];

  const registerWeldSurface = (mesh) => {
    mesh.userData.isWeldSurface = true;
    weldSurfaces.push(mesh);
    return mesh;
  };

  const registerInteractable = (mesh, id, label, sublabel, type) => {
    mesh.userData.interactable = { id, label, sublabel, type, mesh };
    interactables.push(mesh);
    return mesh;
  };

  // --- UNDERFRAME CHASSIS (Locomotive) ---
  const chassis = new THREE.Mesh(createRoundedBoxGeo(2.7, 0.45, 11.4, 0.06, 3), mats.ironDark);
  chassis.position.set(0, 0.92, -3.5);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // --- COWCATCHER PLOW (localZ -9.5 .. -7.5) ---
  const plowGroup = new THREE.Group();
  plowGroup.position.set(0, 0.55, -8.35);
  const plowBase = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.85, 4), mats.ironRiveted);
  plowBase.rotation.x = -Math.PI / 2;
  plowBase.rotation.y = Math.PI / 4;
  plowBase.scale.set(1.0, 0.72, 1.0);
  plowGroup.add(plowBase);

  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(createRoundedBoxGeo(0.08, 0.95, 0.12, 0.02, 2), mats.brassTarnished);
    bar.position.set(i * 0.28, 0.08, -0.25 + Math.abs(i) * 0.16);
    bar.rotation.x = 0.52;
    plowGroup.add(bar);
  }
  group.add(plowGroup);

  // --- BOILER & CHIMNEY (localZ -7.5 .. -2.0) ---
  const boilerGeo = new THREE.CylinderGeometry(1.12, 1.12, 5.5, 36);
  const boiler = new THREE.Mesh(boilerGeo, mats.ironRiveted);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 2.25, -4.75);
  boiler.castShadow = true;
  group.add(boiler);
  registerWeldSurface(boiler);

  // Brass boiler rings & curved side handrails
  for (const bz of [-7.1, -6.0, -4.8, -3.6, -2.4]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.065, 14, 36), mats.brassTarnished);
    ring.position.set(0, 2.25, bz);
    group.add(ring);
  }
  for (const side of [-1, 1]) {
    const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 5.3, 12), mats.brassBright);
    handrail.rotation.x = Math.PI / 2;
    handrail.position.set(side * 1.18, 2.7, -4.75);
    group.add(handrail);
  }

  // Smokebox front plate + brass insignia
  const smokeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.35, 32), mats.ironDark);
  smokeFront.rotation.x = Math.PI / 2;
  smokeFront.position.set(0, 2.25, -7.58);
  group.add(smokeFront);

  // Steam Dome
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.75, 28), mats.brassTarnished);
  dome.position.set(0, 3.45, -4.2);
  group.add(dome);
  const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), mats.brassTarnished);
  domeCap.position.set(0, 3.82, -4.2);
  group.add(domeCap);

  // Chimney Smokestack
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.45, 28), mats.ironDark);
  chimney.position.set(0, 3.85, -6.35);
  chimney.castShadow = true;
  group.add(chimney);
  const chimneyRim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.34, 0.25, 28), mats.brassTarnished);
  chimneyRim.position.set(0, 4.58, -6.35);
  group.add(chimneyRim);

  // Locomotive Front Headlamp
  const headlampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.48, 14), mats.brassTarnished);
  headlampHousing.rotation.x = Math.PI / 2;
  headlampHousing.position.set(0, 3.05, -7.65);
  group.add(headlampHousing);
  const headlampLens = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), mats.lanternGlass);
  headlampLens.rotation.y = Math.PI;
  headlampLens.position.set(0, 3.05, -7.91);
  group.add(headlampLens);

  const headlampHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffb347,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  headlampHalo.position.set(0, 3.05, -8.02);
  headlampHalo.scale.set(2.4, 2.4, 1);
  group.add(headlampHalo);

  // Forward SpotLight mounted to engine nose
  const locoHeadlight = new THREE.SpotLight(0xffb55c, 5.2, 65, Math.PI / 5.5, 0.55, 1.2);
  locoHeadlight.position.set(0, 3.05, -7.95);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.4, -36);
  group.add(headlightTarget);
  locoHeadlight.target = headlightTarget;
  group.add(locoHeadlight);

  // --- STEAM CYLINDERS & DRIVING WHEELS + CONNECTING RODS ---
  for (const side of [-1, 1]) {
    const steamCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.35, 14), mats.ironRiveted);
    steamCyl.rotation.x = Math.PI / 2;
    steamCyl.position.set(side * 1.42, 1.05, -7.1);
    group.add(steamCyl);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 8), mats.silverMetal);
    piston.rotation.x = Math.PI / 2;
    piston.position.set(side * 1.42, 1.05, -6.1);
    group.add(piston);
    pistonHeads.push({ mesh: piston, side, baseZ: -6.1 });

    for (const wz of [-6.0, -4.3, -2.6]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(side * 1.38, 0.72, wz);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.18, 32), mats.ironDark);
      tire.rotation.z = Math.PI / 2;
      wheelGroup.add(tire);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 12, 32), mats.brassTarnished);
      rim.rotation.y = Math.PI / 2;
      wheelGroup.add(rim);

      for (let sp = 0; sp < 4; sp++) {
        const spoke = new THREE.Mesh(createRoundedBoxGeo(0.1, 1.2, 0.09, 0.02, 2), mats.ironRiveted);
        spoke.rotation.x = (sp * Math.PI) / 4;
        wheelGroup.add(spoke);
      }

      group.add(wheelGroup);
      drivingWheels.push(wheelGroup);
    }

    const rod = new THREE.Mesh(createRoundedBoxGeo(0.08, 0.14, 3.85, 0.02, 2), mats.brassBright);
    rod.position.set(side * 1.52, 0.55, -4.3);
    group.add(rod);
    connectingRods.push({ mesh: rod, side, baseY: 0.72, baseZ: -4.3 });
  }

  // --- LOCOMOTIVE CAB (localZ -2.0 .. +2.2, floor y=1.25, roof y=3.7) ---
  const cabFloor = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(3.3, 0.25, 4.3, 0.05, 3), mats.timberCharred));
  cabFloor.position.set(0, 1.125, 0.1);
  cabFloor.receiveShadow = true;
  group.add(cabFloor);

  // Side cab entry steps
  for (const side of [-1, 1]) {
    const step = new THREE.Mesh(createRoundedBoxGeo(0.45, 0.12, 1.65, 0.025, 2), mats.ironRiveted);
    step.position.set(side * 1.85, 0.6, 0.25);
    group.add(step);
  }

  // Cab front bulkhead (with twin armored glass lookout slits)
  const frontWallBottom = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(3.3, 1.35, 0.22, 0.04, 3), mats.ironRiveted));
  frontWallBottom.position.set(0, 1.92, -1.98);
  group.add(frontWallBottom);

  const frontWallTop = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(3.3, 0.75, 0.22, 0.04, 3), mats.ironRiveted));
  frontWallTop.position.set(0, 3.32, -1.98);
  group.add(frontWallTop);

  for (const px of [-1.54, 0, 1.54]) {
    const pillar = new THREE.Mesh(createRoundedBoxGeo(0.24, 0.75, 0.24, 0.035, 2), mats.ironRiveted);
    pillar.position.set(px, 2.75, -1.98);
    group.add(pillar);
  }

  // Cab side walls (leave doorway opening at localZ -0.55 .. +1.05)
  for (const side of [-1, 1]) {
    const frontSide = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(0.2, 2.45, 1.45, 0.04, 3), mats.ironRiveted));
    frontSide.position.set(side * 1.56, 2.47, -1.28);
    group.add(frontSide);

    const rearSide = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(0.2, 2.45, 1.15, 0.04, 3), mats.ironRiveted));
    rearSide.position.set(side * 1.56, 2.47, 1.62);
    group.add(rearSide);

    const doorHeader = new THREE.Mesh(createRoundedBoxGeo(0.2, 0.52, 1.65, 0.035, 2), mats.ironRiveted);
    doorHeader.position.set(side * 1.56, 3.44, 0.25);
    group.add(doorHeader);
  }

  // Cab roof (extended overhang)
  const cabRoof = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(3.55, 0.2, 4.7, 0.05, 3), mats.ironRiveted));
  cabRoof.position.set(0, 3.75, 0.15);
  cabRoof.castShadow = true;
  group.add(cabRoof);

  // Cab interior warm brass lantern
  const cabLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 8), mats.lanternGlass);
  cabLamp.position.set(-1.3, 3.3, -1.2);
  group.add(cabLamp);

  // --- INTERACTIVE CAB CONTROLS ---
  // 1. Open Firebox
  const fireboxFrame = new THREE.Mesh(createRoundedBoxGeo(1.1, 0.95, 0.42, 0.05, 3), mats.ironDark);
  fireboxFrame.position.set(0, 1.72, -1.82);
  group.add(fireboxFrame);

  const emberBed = new THREE.Mesh(createRoundedBoxGeo(0.76, 0.56, 0.28, 0.04, 3), mats.emberCoal);
  emberBed.position.set(0, 1.7, -1.73);
  group.add(emberBed);

  registerInteractable(
    emberBed,
    'firebox',
    'Boiler Firebox',
    'Press [E] to stoke carried fuel or pull coal from Sack',
    'firebox'
  );

  const fireboxLight = new THREE.PointLight(0xff7728, 4.4, 16, 1.5);
  fireboxLight.position.set(0, 2.35, -1.2);
  group.add(fireboxLight);

  // 2. Brass Throttle Lever (ergonomic waist-to-chest height for standing cab view)
  const throttleBase = new THREE.Mesh(createRoundedBoxGeo(0.34, 0.56, 0.34, 0.045, 3), mats.ironRiveted);
  throttleBase.position.set(0.78, 2.08, -1.78);
  group.add(throttleBase);

  const throttlePivot = new THREE.Group();
  throttlePivot.position.set(0.78, 2.28, -1.76);
  const throttleStick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.58, 10), mats.brassBright);
  throttleStick.position.set(0, 0.28, 0);
  throttlePivot.add(throttleStick);
  const throttleHandle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), mats.crimsonGlow);
  throttleHandle.position.set(0, 0.58, 0);
  throttlePivot.add(throttleHandle);
  group.add(throttlePivot);

  registerInteractable(
    throttleBase,
    'throttle',
    'Brass Throttle Lever',
    '[E] Notch Up • [Q] Notch Down',
    'throttle'
  );
  registerInteractable(
    throttleStick,
    'throttle',
    'Brass Throttle Lever',
    '[E] Notch Up • [Q] Notch Down',
    'throttle'
  );
  registerInteractable(
    throttleHandle,
    'throttle',
    'Brass Throttle Lever',
    '[E] Notch Up • [Q] Notch Down',
    'throttle'
  );

  // 3. Air-Brake Valve Wheel
  const brakeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.42, 10), mats.ironDark);
  brakeStem.position.set(-0.78, 2.12, -1.78);
  group.add(brakeStem);

  const brakeWheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 16), mats.crimsonGlow);
  brakeWheel.rotation.x = Math.PI / 2;
  brakeWheel.position.set(-0.78, 2.34, -1.78);
  group.add(brakeWheel);

  registerInteractable(
    brakeWheel,
    'brake',
    'Air-Brake Valve',
    'Press [E] to toggle Emergency Air-Brake',
    'brake'
  );

  // 4. Steam Whistle Pull Cord & Brass Handle
  const whistleCord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6), mats.timberLight);
  whistleCord.position.set(0, 3.36, -1.55);
  group.add(whistleCord);
  const whistlePull = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.28, 10), mats.brassBright);
  whistlePull.position.set(0, 3.04, -1.55);
  group.add(whistlePull);

  registerInteractable(
    whistleCord,
    'whistle',
    'Steam Whistle Cord',
    'Press [E] to blow Whistle & rally AI Crew aboard',
    'whistle'
  );
  registerInteractable(
    whistlePull,
    'whistle',
    'Steam Whistle Cord',
    'Press [E] to blow Whistle & rally AI Crew aboard',
    'whistle'
  );

  // 5. 3D Canvas-Textured Gauges & Odometer with Brass Bezels (y = 2.52, localZ = -1.84)
  const speedDialData = createDialTexture();
  const speedDialMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 32),
    new THREE.MeshBasicMaterial({ map: speedDialData.tex })
  );
  speedDialMesh.position.set(-0.56, 2.52, -1.84);
  group.add(speedDialMesh);
  const speedBezel = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.02, 10, 32), mats.brassBright);
  speedBezel.position.set(-0.56, 2.52, -1.84);
  group.add(speedBezel);

  const fuelDialData = createDialTexture();
  const fuelDialMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 32),
    new THREE.MeshBasicMaterial({ map: fuelDialData.tex })
  );
  fuelDialMesh.position.set(0, 2.52, -1.84);
  group.add(fuelDialMesh);
  const fuelBezel = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.02, 10, 32), mats.brassBright);
  fuelBezel.position.set(0, 2.52, -1.84);
  group.add(fuelBezel);

  const odoDialData = createDialTexture();
  const odoDialMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.42),
    new THREE.MeshBasicMaterial({ map: odoDialData.tex })
  );
  odoDialMesh.position.set(0.56, 2.52, -1.84);
  group.add(odoDialMesh);

  // --- FLATBED 1 (localZ +2.5 .. +10.2) & FLATBED 2 (localZ +10.8 .. +18.4) ---
  const buildFlatbed = (zStart, zEnd) => {
    const length = zEnd - zStart;
    const zCenter = (zStart + zEnd) * 0.5;

    const deck = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(3.4, 0.24, length, 0.045, 3), mats.timberCharred));
    deck.position.set(0, 1.13, zCenter);
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    const frame = new THREE.Mesh(createRoundedBoxGeo(3.52, 0.28, length + 0.1, 0.05, 3), mats.ironDark);
    frame.position.set(0, 0.88, zCenter);
    group.add(frame);

    // Corner iron stanchions + low side curb rails (still easy to walk/shoot over)
    for (const side of [-1, 1]) {
      const curb = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(0.14, 0.22, length, 0.03, 2), mats.ironRiveted));
      curb.position.set(side * 1.65, 1.34, zCenter);
      group.add(curb);

      for (let pz = zStart + 0.45; pz <= zEnd - 0.35; pz += 2.3) {
        const post = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(0.12, 0.85, 0.12, 0.025, 2), mats.ironRiveted));
        post.position.set(side * 1.65, 1.65, pz);
        group.add(post);
      }

      const topRail = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(0.09, 0.09, length - 0.5, 0.02, 2), mats.brassTarnished));
      topRail.position.set(side * 1.65, 2.02, zCenter);
      group.add(topRail);
    }

    // Bogies & wheels under flatbed
    for (const bz of [zStart + 1.4, zEnd - 1.4]) {
      const bolster = new THREE.Mesh(createRoundedBoxGeo(2.5, 0.26, 1.2, 0.045, 2), mats.ironDark);
      bolster.position.set(0, 0.62, bz);
      group.add(bolster);
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), mats.ironDark);
        w.rotation.z = Math.PI / 2;
        w.position.set(side * 1.35, 0.45, bz);
        group.add(w);
        bogieWheels.push(w);
      }
    }
  };

  buildFlatbed(TRAIN_BOUNDS.flatbed1.minZ, TRAIN_BOUNDS.flatbed1.maxZ);
  buildFlatbed(TRAIN_BOUNDS.flatbed2.minZ, TRAIN_BOUNDS.flatbed2.maxZ);

  // Coupler Gangplank (localZ +10.2 .. +10.8)
  const gangplank = registerWeldSurface(new THREE.Mesh(createRoundedBoxGeo(1.9, 0.18, 0.72, 0.035, 2), mats.ironRiveted));
  gangplank.position.set(0, 1.16, 10.5);
  group.add(gangplank);

  // Rear Boarding Ramp (localZ +18.4 .. +20.2, y=1.25 down to 0.15)
  const rampLen = Math.hypot(1.8, 1.1);
  const rampAngle = Math.atan2(1.1, 1.8);
  const ramp = new THREE.Mesh(createRoundedBoxGeo(2.9, 0.16, rampLen, 0.035, 2), mats.ironRiveted);
  ramp.position.set(0, 0.64, 19.3);
  ramp.rotation.x = -rampAngle;
  group.add(ramp);

  // --- CHIMNEY SMOKE & EMBER PARTICLE POOL (Soft Radial Clouds) ---
  const MAX_SMOKE = 52;
  const smokePool = [];
  for (let i = 0; i < MAX_SMOKE; i++) {
    const isEmber = i % 7 === 0;
    const mat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: isEmber ? 0xff7f2e : 0x3a3735,
      transparent: true,
      opacity: isEmber ? 0.9 : 0.46,
      blending: isEmber ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Sprite(mat);
    mesh.visible = false;
    scene.add(mesh);
    smokePool.push({
      mesh,
      isEmber,
      active: false,
      age: 0,
      maxAge: 2.2,
      x: 0,
      y: 0,
      dist: 0,
      vx: 0,
      vy: 0,
      vDist: 0,
      scale0: isEmber ? 0.35 : 1.15,
    });
  }

  // --- STATE OBJECT ---
  const train = {
    group,
    dist: 12, // Start just clear of 0m bumper so rear ramp sits cleanly at ~0m
    speed: 0,
    throttleIndex: 1, // Neutral
    brakeEngaged: false,
    boilerFuel: 75, // Start with generous boiler pressure
    maxFuel: 100,
    wheelPhase: 0,
    frameDeltaDist: 0,
    smokeTimer: 0,
    whistleAnim: 0,
    dialRefreshTimer: 0,
    interactables,
    weldSurfaces,
    smokePool,
    fireboxLight,
    emberBed,
    locoHeadlight,
    headlampHalo,
    throttlePivot,
    brakeWheel,
    whistlePull,
  };

  function adjustThrottle(delta) {
    const next = Math.max(0, Math.min(THROTTLE_NOTCHES.length - 1, train.throttleIndex + delta));
    if (next !== train.throttleIndex) {
      train.throttleIndex = next;
      if (next !== 1 && train.brakeEngaged) {
        // Keep brake state explicit unless player toggles, or allow notify
      }
      sound.playThrottleClick();
      return true;
    }
    return false;
  }

  function toggleBrake() {
    train.brakeEngaged = !train.brakeEngaged;
    sound.playAirBrake();
    return train.brakeEngaged;
  }

  function blowWhistle(state) {
    train.whistleAnim = 0.85;
    const prox = sound.gainByDistance(0, train.dist, state.player.x, state.player.dist, 140);
    sound.playWhistle(Math.max(0.25, prox));
  }

  function addFuel(amount) {
    const before = train.boilerFuel;
    train.boilerFuel = Math.min(train.maxFuel, train.boilerFuel + amount);
    sound.playFireboxStoke();
    return train.boilerFuel - before;
  }

  function spawnSmokeParticle(state) {
    const p = smokePool.find((s) => !s.active);
    if (!p) return;
    p.active = true;
    p.age = 0;
    p.maxAge = p.isEmber ? 1.1 + Math.random() * 0.6 : 1.9 + Math.random() * 1.1;
    p.x = (Math.random() - 0.5) * 0.25;
    p.y = 4.75;
    p.dist = train.dist + 6.35; // chimney sits at localZ -6.35 -> +6.35m ahead of train origin
    p.vx = (Math.random() - 0.5) * 1.4;
    p.vy = (p.isEmber ? 6.5 : 3.8) + Math.abs(train.speed) * 0.05;
    p.vDist = train.speed * 0.25 - 1.5;
    p.mesh.visible = true;
    p.mesh.position.set(p.x, p.y, toSceneZ(p.dist, state.originDist));
  }

  function update(dt, state) {
    const cls = state.classDef;
    const speedMult = (cls?.trainSpeedMult || 1) * (state.debugSpeedMult || 1);
    const hasEngineer = state.crew?.some((c) => c.role === 'engineer' && c.alive);
    const burnMult = (cls?.fuelBurnMult || 1) * (hasEngineer ? 0.9 : 1.0);

    const notchVal = THROTTLE_NOTCHES[train.throttleIndex];
    const topForward = BASE_MAX_SPEED * speedMult;
    const topReverse = REVERSE_MAX_SPEED * speedMult;

    // Fuel consumption proportional to throttle load & speed
    if (Math.abs(notchVal) > 0.01 && train.boilerFuel > 0) {
      const burnRate = (0.16 + Math.abs(notchVal) * 0.68) * burnMult;
      train.boilerFuel = Math.max(0, train.boilerFuel - burnRate * dt);
    }

    // Target velocity
    let targetSpeed = 0;
    if (train.brakeEngaged || train.boilerFuel <= 0) {
      targetSpeed = 0;
    } else if (notchVal > 0) {
      targetSpeed = notchVal * topForward;
    } else if (notchVal < 0) {
      targetSpeed = (notchVal / -0.35) * topReverse;
    }

    const accelRate = train.brakeEngaged
      ? 24.0
      : Math.abs(targetSpeed) > Math.abs(train.speed)
      ? 9.5 * (cls?.trainSpeedMult || 1) * (state.debugSpeedMult || 1)
      : 4.2;

    if (train.speed < targetSpeed) {
      train.speed = Math.min(targetSpeed, train.speed + accelRate * dt);
    } else if (train.speed > targetSpeed) {
      train.speed = Math.max(targetSpeed, train.speed - accelRate * dt);
    }

    const prevDist = train.dist;
    let nextDist = train.dist + train.speed * dt;

    // Track start clamp
    if (nextDist < 12) {
      nextDist = 12;
      if (train.speed < 0) train.speed = 0;
    }

    // Finale Drawbridge stop until lowered (100%)
    const drawbridgeLocked = !state.finale.bridgeLowered;
    const maxAllowedDist = drawbridgeLocked ? TRACK_LENGTH + 5 : TRACK_LENGTH + 110;
    if (nextDist > maxAllowedDist) {
      nextDist = maxAllowedDist;
      if (train.speed > 0) train.speed = 0;
    }

    train.dist = nextDist;
    train.frameDeltaDist = train.dist - prevDist;

    // Position group in scene
    group.position.set(0, 0, toSceneZ(train.dist, state.originDist));

    // Animate wheels & pistons
    train.wheelPhase += (train.speed * dt) / 0.68;
    for (const w of drivingWheels) {
      w.rotation.x = -train.wheelPhase;
    }
    for (const w of bogieWheels) {
      w.rotation.x = -(train.speed * dt) / 0.42 + w.rotation.x;
    }
    const rodOffY = Math.sin(train.wheelPhase) * 0.22;
    const rodOffZ = Math.cos(train.wheelPhase) * 0.22;
    for (const r of connectingRods) {
      r.mesh.position.y = r.baseY + rodOffY;
      r.mesh.position.z = r.baseZ + rodOffZ;
    }
    for (const p of pistonHeads) {
      p.mesh.position.z = p.baseZ + rodOffZ;
    }

    // Animate cab levers & firebox flicker
    const targetLeverRot = -0.55 + (train.throttleIndex / (THROTTLE_NOTCHES.length - 1)) * 1.1;
    throttlePivot.rotation.x += (targetLeverRot - throttlePivot.rotation.x) * Math.min(1, dt * 14);
    const targetBrakeRot = train.brakeEngaged ? Math.PI * 1.2 : 0;
    brakeWheel.rotation.y += (targetBrakeRot - brakeWheel.rotation.y) * Math.min(1, dt * 10);

    if (train.whistleAnim > 0) {
      train.whistleAnim = Math.max(0, train.whistleAnim - dt * 1.5);
      whistlePull.position.y = 3.04 - Math.sin(train.whistleAnim * Math.PI) * 0.14;
    } else {
      whistlePull.position.y = 3.04;
    }

    const pulse = 0.85 + Math.sin(state.elapsed * 14) * 0.15 + Math.sin(state.elapsed * 31) * 0.08;
    const fuelFactor = train.boilerFuel > 0 ? 0.55 + 0.45 * Math.min(1, train.boilerFuel / 40) : 0.12;
    fireboxLight.intensity = 3.6 * fuelFactor * pulse;
    mats.emberCoal.emissiveIntensity = 2.1 * fuelFactor * pulse;

    // Brighten loco headlight at night
    const darkness = state.nightFactor || 0;
    locoHeadlight.intensity = 3.0 + darkness * 6.5;
    headlampHalo.material.opacity = 0.45 + darkness * 0.45;

    // Refresh 3D dials at ~10 Hz
    train.dialRefreshTimer += dt;
    if (train.dialRefreshTimer >= 0.1) {
      train.dialRefreshTimer = 0;
      const spdVal = Math.abs(train.speed) / topForward;
      drawAnalogDial(speedDialData, spdVal, 'VELOCITY', `${Math.round(train.speed)} m/s`, '#e6a23c');
      drawAnalogDial(
        fuelDialData,
        train.boilerFuel / train.maxFuel,
        'BOILER',
        `${Math.round(train.boilerFuel)}%`,
        train.boilerFuel < 20 ? '#e34832' : '#ff9838'
      );
      drawOdometerDial(odoDialData, train.dist, THROTTLE_LABELS[train.throttleIndex], train.brakeEngaged);
    }

    // Spawn chimney smoke
    const smokeRate = train.boilerFuel > 0 ? 4 + Math.abs(notchVal) * 14 + Math.abs(train.speed) * 0.12 : 1.2;
    train.smokeTimer += dt * smokeRate;
    while (train.smokeTimer >= 1) {
      train.smokeTimer -= 1;
      spawnSmokeParticle(state);
    }

    // Update smoke pool
    for (const s of smokePool) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const t = s.age / s.maxAge;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.dist += s.vDist * dt;
      s.vy *= 1 - dt * 0.45;
      s.mesh.position.set(s.x, s.y, toSceneZ(s.dist, state.originDist));
      const sc = s.scale0 * (1 + t * (s.isEmber ? 0.5 : 3.2));
      s.mesh.scale.setScalar(sc);
      s.mesh.material.opacity = (s.isEmber ? 0.9 : 0.48) * (1 - t);
    }

    // Cowcatcher ramming against enemies
    if (Math.abs(train.speed) > 8 && state.enemies) {
      const cowFront = train.dist + 9.6;
      const cowBack = train.dist + 7.2;
      for (const e of state.enemies) {
        if (!e.alive || e.ramCooldown > 0) continue;
        if (e.dist >= cowBack && e.dist <= cowFront && Math.abs(e.x) <= 1.7 && e.y < 2.2) {
          const ramDmg = Math.round(Math.abs(train.speed) * 3.8);
          e.ramCooldown = 0.55;
          const knockSide = (e.x >= 0 ? 1 : -1) * (10 + Math.random() * 6);
          e.vx += knockSide;
          e.vy = 6.5;
          state.damageEnemy(e, ramDmg, false, 'cowcatcher');
          sound.playMelee('metal');
        }
      }
    }
  }

  function recenter(state) {
    group.position.z = toSceneZ(train.dist, state.originDist);
    for (const s of smokePool) {
      if (s.active) {
        s.mesh.position.z = toSceneZ(s.dist, state.originDist);
      }
    }
  }

  function reset() {
    train.dist = 12;
    train.speed = 0;
    train.throttleIndex = 1;
    train.brakeEngaged = false;
    train.boilerFuel = 75;
    train.wheelPhase = 0;
    train.frameDeltaDist = 0;
    train.whistleAnim = 0;
    for (const s of smokePool) {
      s.active = false;
      s.mesh.visible = false;
    }
  }

  return {
    train,
    adjustThrottle,
    toggleBrake,
    blowWhistle,
    addFuel,
    update,
    recenter,
    reset,
  };
}
