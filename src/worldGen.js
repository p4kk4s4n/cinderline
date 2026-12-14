import * as THREE from 'three';
import { ORE_NODE_DEFS, OUTPOST_INTERVAL, TRACK_LENGTH, toSceneZ } from './config.js';
import {
  createRoundedBoxGeo,
  createSculptedBoulderGeo,
  createSmoothHillGeo,
  createSmoothRockGeo,
} from './materials.js';
import { sound } from './audio.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorldManager(scene, matLib, itemMgr) {
  const { mats, glowTexture, createSignMaterial } = matLib;

  const CHUNK_LEN = 100;
  const activeChunks = new Map(); // chunkIdx -> { group, colliders, interactables, oreNodes, turrets, distStart }
  const activeBuildingColliders = [];
  const activeInteractables = [];
  const activeOreNodes = [];
  const activeOutpostTurrets = [];
  const spawnedPoiSet = new Set();
  const brokenOreIds = new Set();
  const openedContainerIds = new Set();

  let runSeed = 1337;
  let pois = []; // sorted array of POI descriptors
  let bastionRefs = null; // refs for animated drawbridge + winch at 80km

  // Shared geometries for track chunks & ore boulders to minimize GPU allocation
  const railGeo = new THREE.BoxGeometry(0.12, 0.16, CHUNK_LEN);
  const ballastGeo = new THREE.BoxGeometry(4.8, 0.2, CHUNK_LEN);
  const groundGeo = new THREE.PlaneGeometry(180, CHUNK_LEN);
  groundGeo.rotateX(-Math.PI / 2);
  const tieGeo = createRoundedBoxGeo(3.2, 0.12, 0.24, 0.025, 2);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 7.5, 14);
  const crossArmGeo = createRoundedBoxGeo(1.6, 0.12, 0.12, 0.02, 2);
  const rockBaseGeo = createSculptedBoulderGeo();
  const smoothHillGeo = createSmoothHillGeo();
  const oreShardGeo = createSmoothRockGeo(0.3, 2);

  function generateWorldPlan(seed) {
    runSeed = seed >>> 0;
    const rand = mulberry32(runSeed);
    pois = [];

    // 0m: Starting Depot
    pois.push({
      id: 'depot_0',
      kind: 'depot',
      dist: 0,
      seed: runSeed + 1,
    });

    // 10km .. 70km Clockwork Garrison Outposts
    for (let d = OUTPOST_INTERVAL; d < TRACK_LENGTH; d += OUTPOST_INTERVAL) {
      pois.push({
        id: `outpost_${d}`,
        kind: 'outpost',
        dist: d,
        kmIndex: d / OUTPOST_INTERVAL,
        seed: runSeed + d,
      });
    }

    // Populate Towns, Mines, and Industrial Landmarks inside each 10km leg
    for (let legStart = 0; legStart < TRACK_LENGTH; legStart += OUTPOST_INTERVAL) {
      const legEnd = legStart + OUTPOST_INTERVAL;
      let cursor = legStart + 650 + Math.floor(rand() * 350);

      while (cursor < legEnd - 550) {
        const roll = rand();
        if (roll < 0.44) {
          pois.push({
            id: `town_${cursor}`,
            kind: 'town',
            dist: cursor,
            seed: Math.floor(rand() * 1e9),
            hasBank: cursor > 4500 && rand() < 0.55,
          });
          cursor += 1550 + Math.floor(rand() * 850);
        } else if (roll < 0.78) {
          pois.push({
            id: `mine_${cursor}`,
            kind: 'mine',
            dist: cursor,
            seed: Math.floor(rand() * 1e9),
          });
          cursor += 1200 + Math.floor(rand() * 750);
        } else {
          pois.push({
            id: `ruin_${cursor}`,
            kind: 'ruin',
            dist: cursor,
            seed: Math.floor(rand() * 1e9),
          });
          cursor += 1050 + Math.floor(rand() * 700);
        }
      }
    }

    // 80,000m Finale Bastion
    pois.push({
      id: 'bastion_80000',
      kind: 'bastion',
      dist: TRACK_LENGTH,
      seed: runSeed + 80000,
    });

    const isNearExisting = (d, kinds, gap) =>
      pois.some((p) => kinds.includes(p.kind) && Math.abs(p.dist - d) < gap);

    // Guaranteed early trackside discoveries right outside 0m Depot
    pois.push({
      id: 'rocks_155',
      kind: 'rock_cluster',
      dist: 155,
      side: -1,
      seed: Math.floor(rand() * 1e9),
    });
    pois.push({
      id: 'house_255',
      kind: 'house',
      dist: 255,
      side: 1,
      variant: 'prospector',
      seed: Math.floor(rand() * 1e9),
    });

    // Dense secondary stream: Trackside Houses, Hostile Raider Outposts & Mineable Ore Clusters
    for (let legStart = 0; legStart < TRACK_LENGTH; legStart += OUTPOST_INTERVAL) {
      const legEnd = legStart + OUTPOST_INTERVAL;

      // Hostile Raider Outposts (~every 1,150-1,650m)
      let rCursor = legStart + 820 + Math.floor(rand() * 400);
      while (rCursor < legEnd - 300) {
        if (!isNearExisting(rCursor, ['depot', 'outpost', 'bastion', 'town', 'mine', 'house'], 75)) {
          pois.push({
            id: `raider_${rCursor}`,
            kind: 'raider_outpost',
            dist: rCursor,
            side: rand() > 0.5 ? 1 : -1,
            seed: Math.floor(rand() * 1e9),
          });
        }
        rCursor += 1150 + Math.floor(rand() * 500);
      }

      // Trackside Lootable Houses (~every 380-680m)
      const variants = ['homestead', 'signalman', 'prospector'];
      let hCursor = legStart === 0 ? 640 : legStart + 260 + Math.floor(rand() * 200);
      while (hCursor < legEnd - 180) {
        if (!isNearExisting(hCursor, ['depot', 'outpost', 'bastion', 'town', 'mine', 'raider_outpost'], 65)) {
          pois.push({
            id: `house_${hCursor}`,
            kind: 'house',
            dist: hCursor,
            side: rand() > 0.5 ? 1 : -1,
            variant: variants[Math.floor(rand() * variants.length)],
            seed: Math.floor(rand() * 1e9),
          });
        }
        hCursor += 380 + Math.floor(rand() * 300);
      }

      // Mineable Ore Rock Clusters (~every 200-360m)
      let oCursor = legStart === 0 ? 375 : legStart + 160 + Math.floor(rand() * 140);
      while (oCursor < legEnd - 110) {
        if (!isNearExisting(oCursor, ['depot', 'outpost', 'bastion'], 70)) {
          pois.push({
            id: `rocks_${oCursor}`,
            kind: 'rock_cluster',
            dist: oCursor,
            side: rand() > 0.5 ? 1 : -1,
            seed: Math.floor(rand() * 1e9),
          });
        }
        oCursor += 200 + Math.floor(rand() * 160);
      }
    }

    pois.sort((a, b) => a.dist - b.dist);
  }

  function addSignboard(parent, x, y, z, rotY, title, sub, accent = '#d49a3a', w = 3.6, h = 1.35) {
    const signGroup = new THREE.Group();
    signGroup.position.set(x, y, z);
    signGroup.rotation.y = rotY;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.14),
      [
        mats.ironDark,
        mats.ironDark,
        mats.ironDark,
        mats.ironDark,
        createSignMaterial(title, sub, accent),
        mats.ironDark,
      ]
    );
    signGroup.add(board);
    parent.add(signGroup);
    return signGroup;
  }

  function addBoxCollider(colliders, minX, maxX, minY, maxY, minDist, maxDist) {
    colliders.push({ minX, maxX, minY, maxY, minDist, maxDist });
  }

  function buildEnterableBuilding(chunkGroup, colliders, cx, cDist, w, d, h, doorSide, styleMat, roofMat, signTitle, state) {
    const lz = toSceneZ(cDist, state.originDist);
    const wallT = 0.28;
    const doorW = 2.0;

    // Floor slab (thin plank layer flush with y=0 so dropped loot stays visible)
    const floor = new THREE.Mesh(createRoundedBoxGeo(w, 0.08, d, 0.02, 2), mats.timberCharred);
    floor.position.set(cx, 0.04, lz);
    floor.receiveShadow = true;
    chunkGroup.add(floor);

    // Roof
    const roof = new THREE.Mesh(createRoundedBoxGeo(w + 0.4, 0.28, d + 0.4, 0.06, 3), roofMat);
    roof.position.set(cx, h + 0.14, lz);
    roof.castShadow = true;
    chunkGroup.add(roof);

    // Helper to place wall & register collider in canonical (x, y, dist)
    const addWall = (wx, wy, wz, bw, bh, bd) => {
      const m = new THREE.Mesh(createRoundedBoxGeo(bw, bh, bd, 0.05, 2), styleMat);
      m.position.set(wx, wy, wz);
      m.castShadow = true;
      m.receiveShadow = true;
      chunkGroup.add(m);
      const wDist = state.originDist - wz;
      addBoxCollider(
        colliders,
        wx - bw * 0.5,
        wx + bw * 0.5,
        wy - bh * 0.5,
        wy + bh * 0.5,
        wDist - bd * 0.5,
        wDist + bd * 0.5
      );
    };

    // North/South walls (along dist)
    addWall(cx, h * 0.5, lz - d * 0.5, w, h, wallT);
    addWall(cx, h * 0.5, lz + d * 0.5, w, h, wallT);

    // Side walls (one faces the track with doorway)
    const trackFacingX = doorSide === 'left' ? cx - w * 0.5 : cx + w * 0.5;
    const backWallX = doorSide === 'left' ? cx + w * 0.5 : cx - w * 0.5;

    addWall(backWallX, h * 0.5, lz, wallT, h, d);

    const segLen = (d - doorW) * 0.5;
    if (segLen > 0.2) {
      addWall(trackFacingX, h * 0.5, lz - (doorW * 0.5 + segLen * 0.5), wallT, h, segLen);
      addWall(trackFacingX, h * 0.5, lz + (doorW * 0.5 + segLen * 0.5), wallT, h, segLen);
    }
    // Door lintel
    const lintel = new THREE.Mesh(createRoundedBoxGeo(wallT, h - 2.6, doorW, 0.04, 2), styleMat);
    lintel.position.set(trackFacingX, 2.6 + (h - 2.6) * 0.5, lz);
    chunkGroup.add(lintel);

    if (signTitle) {
      const signRot = doorSide === 'left' ? -Math.PI / 2 : Math.PI / 2;
      addSignboard(
        chunkGroup,
        trackFacingX + (doorSide === 'left' ? -0.25 : 0.25),
        3.15,
        lz,
        signRot,
        signTitle,
        '',
        '#d49a3a',
        2.8,
        0.95
      );
    }
  }

  function spawnDepotPOI(chunkGroup, poi, state) {
    const lz = toSceneZ(poi.dist, state.originDist);

    // Flush timber loading aprons on both sides near 0m (so dropped items never sink)
    for (const side of [-1, 1]) {
      const dock = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.12, 22), mats.timberCharred);
      dock.position.set(side * 4.5, 0.06, lz - 6);
      dock.receiveShadow = true;
      chunkGroup.add(dock);
    }

    // Track bumper behind 0m
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 0.8), mats.ironRiveted);
    bumper.position.set(0, 0.7, lz + 9.5);
    chunkGroup.add(bumper);

    // Signboards
    addSignboard(
      chunkGroup,
      -4.6,
      3.1,
      lz - 12,
      Math.PI / 6,
      'CINDERLINE DEPOT • 0 KM',
      '80,000m TO SALVATION VIADUCT',
      '#e3a842',
      4.4,
      1.5
    );
    addSignboard(
      chunkGroup,
      4.6,
      2.6,
      lz - 10,
      -Math.PI / 6,
      'CAB: [E] THROTTLE / STOKE',
      '[R] WELD • [TAB] SACK • [F9] PLAYTEST',
      '#c89c54',
      4.4,
      1.5
    );

    if (!spawnedPoiSet.has(poi.id)) {
      spawnedPoiSet.add(poi.id);
      // Starter supplies right on the loading dock next to the cab & flatbed
      for (let i = 0; i < 5; i++) {
        itemMgr.spawnWorldItem('coal_chunk', -3.3 + (i % 2) * 0.65, 0.9, poi.dist + 5 + i * 1.4, {}, state);
      }
      itemMgr.spawnWorldItem('wood_crate', -4.2, 0.9, poi.dist + 13, {}, state);
      itemMgr.spawnWorldItem('brass_lantern', 3.4, 0.9, poi.dist + 11, {}, state);
      itemMgr.spawnWorldItem('iron_plate', 4.0, 0.9, poi.dist + 14.5, {}, state);
      itemMgr.spawnWorldItem('coal_briquette', 3.6, 0.9, poi.dist + 7, {}, state);
    }
  }

  function spawnOutpostPOI(chunkGroup, colliders, interactables, turrets, poi, state) {
    const lz = toSceneZ(poi.dist, state.originDist);

    // Fortified brick & iron archways spanning track at dist - 14 and dist + 14
    for (const archOff of [-14, 14]) {
      const az = lz - archOff;
      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 7.2, 2.2), mats.brickVictorian);
        pillar.position.set(side * 3.8, 3.6, az);
        pillar.castShadow = true;
        chunkGroup.add(pillar);
        const wDist = state.originDist - az;
        addBoxCollider(colliders, side * 3.8 - 1.1, side * 3.8 + 1.1, 0, 7.2, wDist - 1.1, wDist + 1.1);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(10.0, 1.4, 1.8), mats.ironRiveted);
      beam.position.set(0, 6.9, az);
      chunkGroup.add(beam);
      addSignboard(
        chunkGroup,
        0,
        6.9,
        az + (archOff < 0 ? 1.0 : -1.0),
        archOff < 0 ? 0 : Math.PI,
        `GARRISON OUTPOST #${poi.kmIndex}`,
        `${(poi.dist / 1000).toFixed(0)}KM SAFEZONE • AUTOMATED PERIMETER`,
        '#e8a93e',
        5.0,
        1.25
      );
    }

    // Flush Stone Siding Aprons (Left & Right, so delivered/dropped loot stays visible)
    for (const side of [-1, 1]) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.12, 36), mats.stoneBastion);
      plat.position.set(side * 7.8, 0.06, lz);
      plat.receiveShadow = true;
      chunkGroup.add(plat);
    }

    // 4 Automated Steam Perimeter Turrets on Watchtowers
    for (const [tx, tzOff] of [
      [-11, -15],
      [11, -15],
      [-11, 15],
      [11, 15],
    ]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.4, 2.4), mats.ironRiveted);
      tower.position.set(tx, 2.7, lz - tzOff);
      chunkGroup.add(tower);

      const turretHead = new THREE.Group();
      turretHead.position.set(tx, 5.8, lz - tzOff);
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.7, 10), mats.brassTarnished);
      turretHead.add(pod);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.4, 8), mats.brassBright);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.1, -0.75);
      turretHead.add(barrel);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.lanternGlass);
      eye.position.set(0, 0.45, 0);
      turretHead.add(eye);
      chunkGroup.add(turretHead);

      turrets.push({
        x: tx,
        y: 5.8,
        dist: poi.dist + tzOff,
        head: turretHead,
        cooldown: 0,
      });
    }

    // 1. TRADING POST & SMELTER CHUTE (Left platform, x = -4.8, dist = poi.dist - 6)
    const chuteDist = poi.dist - 6;
    const chuteZ = toSceneZ(chuteDist, state.originDist);
    const chuteBase = new THREE.Mesh(createRoundedBoxGeo(2.8, 1.35, 3.0, 0.08, 3), mats.ironRiveted);
    chuteBase.position.set(-4.8, 1.15, chuteZ);
    chunkGroup.add(chuteBase);
    const furnaceMouth = new THREE.Mesh(createRoundedBoxGeo(1.9, 0.25, 2.1, 0.05, 2), mats.emberCoal);
    furnaceMouth.position.set(-4.8, 1.85, chuteZ);
    chunkGroup.add(furnaceMouth);
    const chuteBack = new THREE.Mesh(createRoundedBoxGeo(2.8, 2.5, 0.4, 0.06, 3), mats.brickVictorian);
    chuteBack.position.set(-6.1, 2.1, chuteZ);
    chuteBack.rotation.y = Math.PI / 2;
    chunkGroup.add(chuteBack);

    const sellLever = new THREE.Mesh(createRoundedBoxGeo(0.45, 1.2, 0.45, 0.06, 3), mats.brassBright);
    sellLever.position.set(-3.4, 1.55, chuteZ + 1.1);
    chunkGroup.add(sellLever);
    sellLever.userData.interactable = {
      id: `smelter_${poi.dist}`,
      type: 'smelter',
      outpostDist: poi.dist,
      chuteX: -4.8,
      chuteDist,
      label: 'Trading Post Smelter Chute',
      sublabel: 'Press [E] to Smelt Carried / Sack Loot • Drop corpses onto chute',
      mesh: sellLever,
    };
    interactables.push(sellLever);
    addSignboard(chunkGroup, -5.8, 3.3, chuteZ, Math.PI / 2, 'TRADING POST', 'SMELTER CHUTE & BOUNTY EXCHANGE', '#ff9b3d', 3.4, 1.1);

    // 2. QUARTERMASTER & COAL DEPOT (Left platform, x = -8.6, dist = poi.dist + 8)
    const qmDist = poi.dist + 8;
    const qmZ = toSceneZ(qmDist, state.originDist);
    const qmCounter = new THREE.Mesh(createRoundedBoxGeo(1.4, 1.3, 4.2, 0.07, 3), mats.timberCharred);
    qmCounter.position.set(-8.6, 1.6, qmZ);
    chunkGroup.add(qmCounter);
    const qmCanopy = new THREE.Mesh(createRoundedBoxGeo(3.2, 0.22, 4.8, 0.05, 2), mats.corrugatedRust);
    qmCanopy.position.set(-8.6, 3.6, qmZ);
    chunkGroup.add(qmCanopy);
    qmCounter.userData.interactable = {
      id: `quartermaster_${poi.dist}`,
      type: 'shop_quartermaster',
      outpostDist: poi.dist,
      deliveryX: -4.4,
      deliveryDist: qmDist,
      label: 'Quartermaster & Coal Depot',
      sublabel: 'Press [E] to Buy Coal, Tonics, Lanterns & Armor',
      mesh: qmCounter,
    };
    interactables.push(qmCounter);
    addSignboard(chunkGroup, -7.8, 3.3, qmZ, Math.PI / 2, 'QUARTERMASTER', 'COAL • TONICS • FORTIFICATIONS', '#d4a248', 3.4, 1.1);

    // 3. GUNSMITH & ARMORY (Right platform, x = +8.6, dist = poi.dist + 8)
    const gsDist = poi.dist + 8;
    const gsZ = toSceneZ(gsDist, state.originDist);
    const gsCounter = new THREE.Mesh(createRoundedBoxGeo(1.4, 1.3, 4.2, 0.07, 3), mats.ironRiveted);
    gsCounter.position.set(8.6, 1.6, gsZ);
    chunkGroup.add(gsCounter);
    const gsCanopy = new THREE.Mesh(createRoundedBoxGeo(3.2, 0.22, 4.8, 0.05, 2), mats.ironDark);
    gsCanopy.position.set(8.6, 3.6, gsZ);
    chunkGroup.add(gsCanopy);
    gsCounter.userData.interactable = {
      id: `gunsmith_${poi.dist}`,
      type: 'shop_gunsmith',
      outpostDist: poi.dist,
      deliveryX: 4.4,
      deliveryDist: gsDist,
      label: 'Gunsmith & Armory',
      sublabel: 'Press [E] to Buy Firearms, Ammo & Upgrades',
      mesh: gsCounter,
    };
    interactables.push(gsCounter);
    addSignboard(chunkGroup, 7.8, 3.3, gsZ, -Math.PI / 2, 'GUNSMITH & ARMORY', 'FIREARMS • AMMUNITION • UPGRADES', '#d4a248', 3.4, 1.1);

    // 4. MERCENARY BARRACKS (Right platform, x = +4.8, dist = poi.dist - 6)
    const mbDist = poi.dist - 6;
    const mbZ = toSceneZ(mbDist, state.originDist);
    const mbDesk = new THREE.Mesh(createRoundedBoxGeo(1.8, 1.3, 3.2, 0.07, 3), mats.brassTarnished);
    mbDesk.position.set(5.4, 1.6, mbZ);
    chunkGroup.add(mbDesk);
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.85, 8), mats.emberCoal);
    brazier.position.set(4.1, 1.38, mbZ - 2.2);
    chunkGroup.add(brazier);
    mbDesk.userData.interactable = {
      id: `barracks_${poi.dist}`,
      type: 'shop_barracks',
      outpostDist: poi.dist,
      spawnX: 4.4,
      spawnDist: mbDist,
      label: 'Mercenary Barracks',
      sublabel: 'Press [E] to Hire or Heal AI Crewmates',
      mesh: mbDesk,
    };
    interactables.push(mbDesk);
    addSignboard(chunkGroup, 5.8, 3.3, mbZ, -Math.PI / 2, 'MERCENARY BARRACKS', 'HIRE AI CREWMATES & FIELD REVIVE', '#7ec775', 3.4, 1.1);
  }

  function spawnTownPOI(chunkGroup, colliders, poi, state) {
    const rand = mulberry32(poi.seed);
    const names = ['SALOON', 'GENERAL STORE', 'APOTHECARY', 'WORKSHOP', poi.hasBank ? 'BANK VAULT' : 'SHERIFF'];
    const numB = 3 + Math.floor(rand() * 3);

    const shouldSpawnEntities = !spawnedPoiSet.has(poi.id);
    if (shouldSpawnEntities) spawnedPoiSet.add(poi.id);

    for (let i = 0; i < numB; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const bDist = poi.dist - 22 + i * 13 + (rand() - 0.5) * 3;
      const bx = side * (9.2 + rand() * 3.5);
      const bw = 6.2 + rand() * 1.8;
      const bd = 6.5 + rand() * 2.0;
      const bh = 4.2 + rand() * 1.1;
      const doorSide = side === -1 ? 'right' : 'left';
      const mat = i % 2 === 0 ? mats.timberCharred : mats.brickVictorian;
      const title = names[i % names.length];

      buildEnterableBuilding(chunkGroup, colliders, bx, bDist, bw, bd, bh, doorSide, mat, mats.corrugatedRust, title, state);

      if (shouldSpawnEntities) {
        const lootTable =
          title === 'BANK VAULT'
            ? ['gold_bullion', 'gold_bullion', 'clockwork_relic', 'aether_core']
            : title === 'APOTHECARY'
            ? ['laudanum_tonic', 'laudanum_tonic', 'firebomb', 'silver_pocketwatch']
            : title === 'GENERAL STORE'
            ? ['coal_chunk', 'coal_briquette', 'ammo_pistol', 'iron_plate', 'brass_lantern']
            : title === 'WORKSHOP'
            ? ['iron_plate', 'barbed_wire', 'coal_crate', 'scrap_junk', 'repair_kit']
            : ['gold_nugget', 'ammo_rifle', 'ammo_shell', 'revolver', 'blunderbuss', 'repeating_rifle'];

        const lootCount = 2 + Math.floor(rand() * 3);
        for (let k = 0; k < lootCount; k++) {
          const itemDefId = lootTable[Math.floor(rand() * lootTable.length)];
          itemMgr.spawnWorldItem(
            itemDefId,
            bx + (rand() - 0.5) * (bw - 2.2),
            0.25,
            bDist + (rand() - 0.5) * (bd - 2.2),
            {},
            state
          );
        }

        // Spawn town defenders
        const ghoulCount = 1 + Math.floor(rand() * 2);
        for (let g = 0; g < ghoulCount; g++) {
          state.spawnEnemy('ghoul', bx + (rand() - 0.5) * 4, 0, bDist + (rand() - 0.5) * 6);
        }
        if (rand() < 0.7) {
          // Marauder sniper on rooftop or street
          const onRoof = rand() < 0.65;
          state.spawnEnemy('marauder', bx, onRoof ? bh + 0.35 : 0, bDist);
        }
        if (title === 'BANK VAULT') {
          state.spawnEnemy('juggernaut', bx + (side === -1 ? 4.2 : -4.2), 0, bDist);
        }
      }
    }
  }

  function pickOreKind(dist, rand) {
    const r = rand();
    if (dist < 10000) {
      if (r < 0.30) return 'coal';
      if (r < 0.54) return 'iron';
      if (r < 0.74) return 'silver';
      if (r < 0.90) return 'gold';
      if (r < 0.96) return 'aether';
      return 'ruby';
    }
    if (r < 0.20) return 'coal';
    if (r < 0.38) return 'iron';
    if (r < 0.58) return 'silver';
    if (r < 0.78) return 'gold';
    if (r < 0.90) return 'aether';
    return 'ruby';
  }

  function spawnOreBoulder(chunkGroup, oreNodes, nodeId, kindOverride, nx, nDist, rand, state) {
    if (brokenOreIds.has(nodeId)) return null;
    const kind = kindOverride || pickOreKind(nDist, rand);
    const oreDef = ORE_NODE_DEFS[kind] || ORE_NODE_DEFS.coal;
    const nodeGroup = new THREE.Group();
    nodeGroup.position.set(nx, 0.68, toSceneZ(nDist, state.originDist));

    const rock = new THREE.Mesh(rockBaseGeo, mats.rockBasalt);
    rock.scale.set(1.05 + rand() * 0.3, 0.75 + rand() * 0.3, 1.0 + rand() * 0.3);
    rock.rotation.y = rand() * Math.PI * 2;
    rock.castShadow = true;
    rock.receiveShadow = true;
    nodeGroup.add(rock);

    const veinMat = mats[oreDef.veinMatKey] || mats.goldMetal;
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2 + rand() * 0.5;
      const rad = 0.58 + rand() * 0.25;
      const shard = new THREE.Mesh(oreShardGeo, veinMat);
      shard.position.set(Math.cos(a) * rad, 0.22 + rand() * 0.38, Math.sin(a) * rad);
      shard.rotation.set((rand() - 0.5) * 1.1, rand() * Math.PI, (rand() - 0.5) * 1.1);
      shard.scale.set(0.85, 1.2 + rand() * 0.55, 0.85);
      nodeGroup.add(shard);
    }

    if (oreDef.glowHex) {
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: oreDef.glowHex,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.y = 0.45;
      halo.scale.set(2.3, 2.3, 1);
      nodeGroup.add(halo);
    }

    const node = {
      id: nodeId,
      kind,
      def: oreDef,
      x: nx,
      y: 0.68,
      dist: nDist,
      hp: oreDef.hp,
      maxHp: oreDef.hp,
      broken: false,
      mesh: nodeGroup,
    };

    nodeGroup.traverse((c) => {
      c.userData.oreNode = node;
    });
    chunkGroup.add(nodeGroup);
    oreNodes.push(node);
    return node;
  }

  function spawnLootContainer(chunkGroup, interactables, id, tier, x, y, dist, rotY, seed, state) {
    const isOpened = openedContainerIds.has(id);
    const isStrongbox = tier === 'strongbox';
    const chestGroup = new THREE.Group();
    chestGroup.position.set(x, y, toSceneZ(dist, state.originDist));
    chestGroup.rotation.y = rotY;

    const base = new THREE.Mesh(
      createRoundedBoxGeo(isStrongbox ? 1.15 : 0.95, 0.44, isStrongbox ? 0.72 : 0.58, 0.05, 3),
      isStrongbox ? mats.ironRiveted : mats.timberCharred
    );
    base.position.y = 0.22;
    base.castShadow = true;
    chestGroup.add(base);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.44, -(isStrongbox ? 0.36 : 0.29));
    const lid = new THREE.Mesh(
      createRoundedBoxGeo(isStrongbox ? 1.18 : 0.98, 0.16, isStrongbox ? 0.74 : 0.6, 0.035, 3),
      isStrongbox ? mats.brassTarnished : mats.ironRiveted
    );
    lid.position.set(0, 0.08, isStrongbox ? 0.36 : 0.29);
    lidPivot.add(lid);
    const lockPlate = new THREE.Mesh(createRoundedBoxGeo(0.18, 0.14, 0.06, 0.015, 2), mats.brassBright);
    lockPlate.position.set(0, 0.02, isStrongbox ? 0.74 : 0.6);
    lidPivot.add(lockPlate);
    if (isOpened) lidPivot.rotation.x = -1.9;
    chestGroup.add(lidPivot);

    let glint = null;
    if (!isOpened) {
      glint = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: isStrongbox ? 0xffa638 : 0xf2c968,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glint.position.set(0, 0.62, 0);
      glint.scale.set(1.2, 1.2, 1);
      chestGroup.add(glint);
    }

    const data = {
      id,
      type: 'loot_container',
      tier,
      x,
      y,
      dist,
      seed,
      lidPivot,
      glint,
      opened: isOpened,
      label: isStrongbox ? 'Raider Strongbox' : 'Supply Footlocker',
      sublabel: isOpened ? 'Already looted' : 'Press [E] to Open & Loot',
      mesh: chestGroup,
    };

    chestGroup.traverse((c) => {
      c.userData.interactable = data;
    });
    chunkGroup.add(chestGroup);
    interactables.push(chestGroup);
    return data;
  }

  function openLootContainer(data, state) {
    if (!data || data.opened || openedContainerIds.has(data.id)) {
      state.notify('Container is already empty.', 'info');
      return false;
    }
    data.opened = true;
    openedContainerIds.add(data.id);
    data.sublabel = 'Already looted';
    if (data.lidPivot) data.lidPivot.rotation.x = -1.9;
    if (data.glint) data.glint.visible = false;

    const rand = mulberry32(data.seed || 777);
    const isStrong = data.tier === 'strongbox';
    const spawnedNames = [];

    if (isStrong) {
      const highTier = ['gold_bullion', 'blood_ruby', 'aether_crystal', 'clockwork_relic'];
      const guaranteed = highTier[Math.floor(rand() * highTier.length)];
      itemMgr.spawnWorldItem(
        guaranteed,
        data.x + (rand() - 0.5) * 0.4,
        data.y + 0.58,
        data.dist + (rand() - 0.5) * 0.4,
        { vx: (rand() - 0.5) * 2.5, vy: 3.4, vDist: (rand() - 0.5) * 2.5 },
        state
      );
      spawnedNames.push(guaranteed);

      const pool = ['revolver', 'blunderbuss', 'repeating_rifle', 'ammo_rifle', 'ammo_shell', 'laudanum_tonic', 'firebomb', 'dynamite', 'gold_nugget', 'silver_ore'];
      const extra = 2 + Math.floor(rand() * 2);
      for (let i = 0; i < extra; i++) {
        const pick = pool[Math.floor(rand() * pool.length)];
        itemMgr.spawnWorldItem(
          pick,
          data.x + (rand() - 0.5) * 0.6,
          data.y + 0.58,
          data.dist + (rand() - 0.5) * 0.6,
          { vx: (rand() - 0.5) * 3, vy: 3.5, vDist: (rand() - 0.5) * 3 },
          state
        );
        spawnedNames.push(pick);
      }
    } else {
      const pool = ['gold_nugget', 'silver_ore', 'silver_pocketwatch', 'laudanum_tonic', 'coal_briquette', 'ammo_pistol', 'ammo_rifle', 'brass_lantern', 'dynamite', 'clockwork_relic', 'flintlock'];
      const count = 2 + Math.floor(rand() * 2);
      for (let i = 0; i < count; i++) {
        const pick = pool[Math.floor(rand() * pool.length)];
        itemMgr.spawnWorldItem(
          pick,
          data.x + (rand() - 0.5) * 0.6,
          data.y + 0.58,
          data.dist + (rand() - 0.5) * 0.6,
          { vx: (rand() - 0.5) * 2.6, vy: 3.3, vDist: (rand() - 0.5) * 2.6 },
          state
        );
        spawnedNames.push(pick);
      }
    }

    sound.playSmelt();
    state.combat?.spawnSparkBurst(data.x, data.y + 0.55, data.dist, 0xffcc48, 8, state);
    state.notify(`Looted ${data.label} (${spawnedNames.length} items)!`, 'good');
    if (state.net?.isMultiplayer) {
      state.net.syncWorldEvent('container_opened', { containerId: data.id });
    }
    return true;
  }

  function applyRemoteContainerOpened(containerId) {
    if (!containerId || openedContainerIds.has(containerId)) return;
    openedContainerIds.add(containerId);
    for (const obj of activeInteractables) {
      const d = obj.userData?.interactable;
      if (d && d.id === containerId) {
        d.opened = true;
        d.sublabel = 'Already looted';
        if (d.lidPivot) d.lidPivot.rotation.x = -1.9;
        if (d.glint) d.glint.visible = false;
      }
    }
  }

  function spawnMinePOI(chunkGroup, oreNodes, poi, state) {
    const rand = mulberry32(poi.seed);
    const shouldSpawnEntities = !spawnedPoiSet.has(poi.id);
    if (shouldSpawnEntities) spawnedPoiSet.add(poi.id);

    const side = rand() > 0.5 ? 1 : -1;
    const mx = side * 11;
    const mz = toSceneZ(poi.dist, state.originDist);

    // Wooden mine headframe A-frame
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.5, 0.45), mats.timberCharred);
    frameL.position.set(mx - 1.5, 3.6, mz);
    frameL.rotation.z = -0.18;
    chunkGroup.add(frameL);
    const frameR = frameL.clone();
    frameR.position.x = mx + 1.5;
    frameR.rotation.z = 0.18;
    chunkGroup.add(frameR);
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 0.6), mats.ironRiveted);
    crossBeam.position.set(mx, 6.8, mz);
    chunkGroup.add(crossBeam);

    addSignboard(chunkGroup, mx - side * 2.5, 2.5, mz, side === 1 ? -Math.PI / 2 : Math.PI / 2, 'ABANDONED MINE', 'MINE ORE BOULDERS FOR GOLD, SILVER & COAL', '#d4a248', 3.2, 1.0);

    // Composite Ore Boulders (Coal, Silver, Gold, Geodes)
    for (let i = 0; i < 5; i++) {
      const nx = mx + (rand() - 0.5) * 9.5;
      const nDist = poi.dist + (rand() - 0.5) * 20;
      const override = i === 0 ? 'gold' : i === 1 ? 'silver' : null;
      spawnOreBoulder(chunkGroup, oreNodes, `${poi.id}_ore_${i}`, override, nx, nDist, rand, state);
    }

    if (shouldSpawnEntities) {
      itemMgr.spawnWorldItem('coal_crate', mx - side * 2.2, 0.1, poi.dist + 5, {}, state);
      itemMgr.spawnWorldItem('dynamite', mx - side * 1.5, 0.1, poi.dist - 4, {}, state);
      state.spawnEnemy('ghoul', mx, 0, poi.dist + 6);
      state.spawnEnemy('ghoul', mx + side * 2, 0, poi.dist - 6);
    }
  }

  function spawnRockClusterPOI(chunkGroup, oreNodes, poi, state) {
    const rand = mulberry32(poi.seed);
    const shouldSpawnEntities = !spawnedPoiSet.has(poi.id);
    if (shouldSpawnEntities) spawnedPoiSet.add(poi.id);

    const side = poi.side || (rand() > 0.5 ? 1 : -1);
    const baseX = side * (8.0 + rand() * 3.5);
    const count = 2 + Math.floor(rand() * 3);

    for (let i = 0; i < count; i++) {
      const nx = baseX + (rand() - 0.5) * 5.0;
      const clampedX = side * Math.max(6.2, Math.abs(nx));
      const nDist = poi.dist + (rand() - 0.5) * 18;
      spawnOreBoulder(chunkGroup, oreNodes, `${poi.id}_rock_${i}`, null, clampedX, nDist, rand, state);
    }

    if (shouldSpawnEntities) {
      const loose = rand() > 0.5 ? 'coal_chunk' : 'scrap_junk';
      itemMgr.spawnWorldItem(loose, baseX - side * 1.2, 0.15, poi.dist + 2, {}, state);
    }
  }

  function spawnHousePOI(chunkGroup, colliders, interactables, oreNodes, poi, state) {
    const rand = mulberry32(poi.seed);
    const shouldSpawnEntities = !spawnedPoiSet.has(poi.id);
    if (shouldSpawnEntities) spawnedPoiSet.add(poi.id);

    const side = poi.side || (rand() > 0.5 ? 1 : -1);
    const hx = side * (10.6 + rand() * 1.4);
    const hw = 6.0;
    const hd = 6.2;
    const hh = 3.85;
    const doorSide = side === -1 ? 'right' : 'left';
    const lz = toSceneZ(poi.dist, state.originDist);

    const variantNames = {
      homestead: 'HOMESTEAD CABIN',
      signalman: 'SIGNALMAN COTTAGE',
      prospector: 'PROSPECTOR SHACK',
    };
    const title = variantNames[poi.variant] || 'FRONTIER CABIN';
    const wallMat = poi.variant === 'signalman' ? mats.brickVictorian : mats.timberCharred;
    const roofMat = poi.variant === 'prospector' ? mats.corrugatedRust : mats.timberLight;

    buildEnterableBuilding(chunkGroup, colliders, hx, poi.dist, hw, hd, hh, doorSide, wallMat, roofMat, title, state);

    // Smooth Conical Roof + Rounded Chimney
    const gable = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.85, 20), roofMat);
    gable.position.set(hx, hh + 1.05, lz);
    gable.scale.set(1.0, 1.0, hd / hw);
    chunkGroup.add(gable);

    const chimney = new THREE.Mesh(createRoundedBoxGeo(0.65, 2.2, 0.65, 0.07, 3), mats.brickVictorian);
    chimney.position.set(hx + side * 1.6, hh + 1.1, lz - 1.5);
    chunkGroup.add(chimney);

    // Front Wooden Porch + Glowing Amber Porch Lantern
    const porchX = hx - side * (hw * 0.5 + 0.85);
    const porch = new THREE.Mesh(createRoundedBoxGeo(1.7, 0.08, hd + 0.3, 0.02, 2), mats.timberLight);
    porch.position.set(porchX, 0.04, lz);
    chunkGroup.add(porch);

    const lampX = porchX - side * 0.6;
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.8, 12), mats.timberCharred);
    lampPost.position.set(lampX, 1.4, lz + 1.6);
    chunkGroup.add(lampPost);
    const lampGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 8), mats.lanternGlass);
    lampGlass.position.set(lampX, 2.6, lz + 1.6);
    chunkGroup.add(lampGlass);
    const lampHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xffab44,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lampHalo.position.set(lampX, 2.6, lz + 1.6);
    lampHalo.scale.set(2.4, 2.4, 1);
    chunkGroup.add(lampHalo);

    // Interior Table + Interactive Supply Footlocker
    const table = new THREE.Mesh(createRoundedBoxGeo(1.1, 0.72, 1.8, 0.05, 3), mats.timberLight);
    table.position.set(hx + side * 1.4, 0.45, lz - 1.4);
    chunkGroup.add(table);

    spawnLootContainer(
      chunkGroup,
      interactables,
      `${poi.id}_chest`,
      'footlocker',
      hx + side * 1.4,
      0.2,
      poi.dist - 1.4,
      side === -1 ? Math.PI / 2 : -Math.PI / 2,
      poi.seed + 17,
      state
    );

    if (poi.variant === 'prospector') {
      spawnOreBoulder(chunkGroup, oreNodes, `${poi.id}_ore_0`, null, hx - side * 1.2, poi.dist + 5.8, rand, state);
      spawnOreBoulder(chunkGroup, oreNodes, `${poi.id}_ore_1`, 'silver', hx + side * 2.0, poi.dist - 6.0, rand, state);
    }

    if (shouldSpawnEntities) {
      const loosePool = ['coal_chunk', 'silver_ore', 'gold_nugget', 'laudanum_tonic', 'ammo_pistol', 'brass_lantern', 'silver_pocketwatch', 'timber_plank'];
      const looseCount = 2 + Math.floor(rand() * 2);
      for (let i = 0; i < looseCount; i++) {
        itemMgr.spawnWorldItem(
          loosePool[Math.floor(rand() * loosePool.length)],
          hx + (rand() - 0.5) * 3.4,
          0.25,
          poi.dist + (rand() - 0.5) * 3.6,
          {},
          state
        );
      }

      if (rand() < 0.75) {
        state.spawnEnemy('ghoul', porchX - side * 1.5, 0, poi.dist + 1.5);
      }
      if (poi.dist > 1500 && rand() < 0.45) {
        state.spawnEnemy('marauder', hx, hh + 1.2, poi.dist);
      }
    }
  }

  function spawnRaiderOutpostPOI(chunkGroup, colliders, interactables, poi, state) {
    const rand = mulberry32(poi.seed);
    const shouldSpawnEntities = !spawnedPoiSet.has(poi.id);
    if (shouldSpawnEntities) spawnedPoiSet.add(poi.id);

    const side = poi.side || (rand() > 0.5 ? 1 : -1);
    const cx = side * 15.5;
    const cw = 13.0;
    const cd = 18.0;
    const wallH = 3.2;
    const lz = toSceneZ(poi.dist, state.originDist);

    const addWallBox = (wx, wy, wz, bw, bh, bd, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(wx, wy, wz);
      m.castShadow = true;
      m.receiveShadow = true;
      chunkGroup.add(m);
      const wDist = state.originDist - wz;
      addBoxCollider(
        colliders,
        wx - bw * 0.5,
        wx + bw * 0.5,
        wy - bh * 0.5,
        wy + bh * 0.5,
        wDist - bd * 0.5,
        wDist + bd * 0.5
      );
    };

    // Fortified Palisade Perimeter (open 5.6m breach facing tracks)
    addWallBox(cx, wallH * 0.5, lz - cd * 0.5, cw, wallH, 0.45, mats.timberCharred);
    addWallBox(cx, wallH * 0.5, lz + cd * 0.5, cw, wallH, 0.45, mats.timberCharred);
    addWallBox(cx + side * cw * 0.5, wallH * 0.5, lz, 0.45, wallH, cd, mats.timberCharred);

    const frontX = cx - side * cw * 0.5;
    addWallBox(frontX, wallH * 0.5, lz - 6.0, 0.45, wallH, 6.0, mats.corrugatedRust);
    addWallBox(frontX, wallH * 0.5, lz + 6.0, 0.45, wallH, 6.0, mats.corrugatedRust);

    addSignboard(
      chunkGroup,
      frontX - side * 0.4,
      3.5,
      lz - 4.5,
      side === 1 ? -Math.PI / 2 : Math.PI / 2,
      'RAIDER OUTPOST',
      'HOSTILE GARRISON • HIGH-TIER STRONGBOX',
      '#e8563a',
      4.0,
      1.25
    );

    // Sniper Watchtower on front-north corner
    const twX = frontX + side * 1.4;
    const twZ = lz - cd * 0.5 + 1.8;
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 5.2, 2.8), mats.timberCharred);
    towerBase.position.set(twX, 2.6, twZ);
    chunkGroup.add(towerBase);
    const towerDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 3.4), mats.ironRiveted);
    towerDeck.position.set(twX, 5.25, twZ);
    chunkGroup.add(towerDeck);
    const beacon = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xff5a28,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    beacon.position.set(twX, 6.2, twZ);
    beacon.scale.set(3.2, 3.2, 1);
    chunkGroup.add(beacon);

    // Central Bunkhouse / Raider Armory containing Raider Strongbox
    const bhX = cx + side * 1.8;
    buildEnterableBuilding(
      chunkGroup,
      colliders,
      bhX,
      poi.dist + 1.5,
      5.4,
      5.8,
      3.6,
      side === 1 ? 'left' : 'right',
      mats.corrugatedRust,
      mats.ironRiveted,
      'ARMORY',
      state
    );

    spawnLootContainer(
      chunkGroup,
      interactables,
      `${poi.id}_strongbox`,
      'strongbox',
      bhX + side * 1.1,
      0.2,
      poi.dist + 1.5,
      side === 1 ? -Math.PI / 2 : Math.PI / 2,
      poi.seed + 91,
      state
    );

    // Campfire Brazier in courtyard
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.9, 8), mats.emberCoal);
    brazier.position.set(cx - side * 2.2, 0.45, lz + 1.2);
    chunkGroup.add(brazier);
    const fireGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xff7c28,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    fireGlow.position.set(cx - side * 2.2, 1.35, lz + 1.2);
    fireGlow.scale.set(3.0, 3.0, 1);
    chunkGroup.add(fireGlow);

    if (shouldSpawnEntities) {
      // Haulable Fortifications & Supplies
      itemMgr.spawnWorldItem('iron_plate', cx - side * 3.8, 0.15, poi.dist - 3.5, {}, state);
      itemMgr.spawnWorldItem('barbed_wire', frontX - side * 1.1, 0.15, poi.dist, {}, state);
      itemMgr.spawnWorldItem('coal_crate', cx - side * 1.8, 0.15, poi.dist - 5.2, {}, state);
      itemMgr.spawnWorldItem('ammo_rifle', bhX, 0.25, poi.dist + 2.8, {}, state);
      itemMgr.spawnWorldItem('laudanum_tonic', bhX - side * 0.8, 0.25, poi.dist + 0.4, {}, state);

      // Hostile Raiders (Sniper on watchtower + courtyard defenders)
      state.spawnEnemy('marauder', twX, 5.4, poi.dist + cd * 0.5 - 1.8);
      state.spawnEnemy('marauder', cx - side * 2.0, 0, poi.dist - 3.0);
      state.spawnEnemy('ghoul', cx - side * 3.2, 0, poi.dist + 3.2);
      state.spawnEnemy('ghoul', frontX - side * 1.5, 0, poi.dist - 1.8);
      if (poi.dist >= 10000) {
        state.spawnEnemy('juggernaut', cx, 0, poi.dist - 1.0);
      }
    }
  }

  function spawnRuinPOI(chunkGroup, poi, state) {
    const rand = mulberry32(poi.seed);
    const shouldSpawnEntities = !spawnedPoiSet.has(poi.id);
    if (shouldSpawnEntities) spawnedPoiSet.add(poi.id);

    const side = rand() > 0.5 ? 1 : -1;
    const rx = side * (8.5 + rand() * 4);
    const rz = toSceneZ(poi.dist, state.originDist);

    // Rusted water tower / derailed boxcar silhouette
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.8, 12), mats.corrugatedRust);
    tank.position.set(rx, 4.6, rz);
    tank.castShadow = true;
    chunkGroup.add(tank);
    for (const lx of [-1.1, 1.1]) {
      for (const lzOff of [-1.1, 1.1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.4, 0.26), mats.timberCharred);
        leg.position.set(rx + lx, 1.7, rz + lzOff);
        chunkGroup.add(leg);
      }
    }

    if (shouldSpawnEntities) {
      const pool = ['coal_chunk', 'scrap_junk', 'timber_plank', 'ammo_pistol', 'silver_pocketwatch', 'brass_lantern'];
      for (let i = 0; i < 3; i++) {
        itemMgr.spawnWorldItem(
          pool[Math.floor(rand() * pool.length)],
          rx + (rand() - 0.5) * 4,
          0.1,
          poi.dist + (rand() - 0.5) * 6,
          {},
          state
        );
      }
    }
  }

  function spawnBastionPOI(chunkGroup, colliders, interactables, turrets, poi, state) {
    const lz = toSceneZ(poi.dist, state.originDist);

    // Towering Viaduct Flanking Bastion Walls
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 14, 70), mats.stoneBastion);
      wall.position.set(side * 9.5, 7.0, lz - 25);
      wall.receiveShadow = true;
      wall.castShadow = true;
      chunkGroup.add(wall);
      addBoxCollider(colliders, side * 9.5 - 5, side * 9.5 + 5, 0, 14, poi.dist - 10, poi.dist + 60);
    }

    // Glowing ember abyss pit under drawbridge
    const chasm = new THREE.Mesh(new THREE.PlaneGeometry(12, 34), mats.emberCoal);
    chasm.rotation.x = -Math.PI / 2;
    chasm.position.set(0, 0.03, lz - 34);
    chunkGroup.add(chasm);

    // Hinged Steam-Powered Drawbridge spanning 80,020m .. 80,048m
    const bridgePivot = new THREE.Group();
    bridgePivot.position.set(0, 0.3, lz - 20);
    const bridgeDeck = new THREE.Mesh(createRoundedBoxGeo(5.6, 0.55, 28, 0.08, 3), mats.ironRiveted);
    bridgeDeck.position.set(0, 0.25, -14);
    bridgePivot.add(bridgeDeck);
    for (const side of [-1, 1]) {
      const truss = new THREE.Mesh(createRoundedBoxGeo(0.35, 2.2, 28, 0.06, 2), mats.brassTarnished);
      truss.position.set(side * 2.65, 1.3, -14);
      bridgePivot.add(truss);
    }
    bridgePivot.rotation.x = -1.25; // Raised ~72 degrees initially
    chunkGroup.add(bridgePivot);

    // Steam Winch Control Gantry (x = -4.2, dist = 80,005m)
    const winchDist = poi.dist + 5;
    const winchZ = toSceneZ(winchDist, state.originDist);
    const winchPedestal = new THREE.Mesh(createRoundedBoxGeo(1.8, 1.6, 1.8, 0.09, 3), mats.ironRiveted);
    winchPedestal.position.set(-4.0, 0.8, winchZ);
    chunkGroup.add(winchPedestal);

    const winchWheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 16), mats.brassBright);
    winchWheel.position.set(-3.05, 1.45, winchZ);
    winchWheel.rotation.y = Math.PI / 2;
    chunkGroup.add(winchWheel);

    // Bastion Signal Braziers illuminating Winch & Drawbridge
    for (const bx of [-3.6, 3.6]) {
      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 1.1, 8), mats.emberCoal);
      brazier.position.set(bx, 2.2, winchZ - 3.0);
      chunkGroup.add(brazier);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0xff8c32,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glow.position.set(bx, 3.0, winchZ - 3.0);
      glow.scale.set(4.5, 4.5, 1);
      chunkGroup.add(glow);
    }

    winchWheel.userData.interactable = {
      id: 'bastion_winch',
      type: 'finale_winch',
      label: 'Bastion Steam Drawbridge Winch',
      sublabel: 'Hold/Press [E] to Crank Drawbridge & Begin Final Siege!',
      mesh: winchWheel,
    };
    interactables.push(winchWheel);

    addSignboard(
      chunkGroup,
      -4.0,
      3.5,
      winchZ,
      Math.PI / 2,
      'SALVATION VIADUCT • 80KM',
      'CRANK STEAM WINCH TO LOWER BRIDGE',
      '#ff9635',
      4.4,
      1.35
    );

    // Bastion perimeter helper turrets
    for (const side of [-1, 1]) {
      const tHead = new THREE.Group();
      tHead.position.set(side * 6.5, 14.3, lz - 5);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.8, 8), mats.brassBright);
      barrel.rotation.x = Math.PI / 2;
      tHead.add(barrel);
      chunkGroup.add(tHead);
      turrets.push({ x: side * 6.5, y: 14.3, dist: poi.dist + 5, head: tHead, cooldown: 0 });
    }

    bastionRefs = { bridgePivot, winchWheel, winchDist };
  }

  function createChunk(chunkIdx, state) {
    const distStart = chunkIdx * CHUNK_LEN;
    const distEnd = distStart + CHUNK_LEN;
    const midDist = distStart + CHUNK_LEN * 0.5;
    const chunkGroup = new THREE.Group();
    chunkGroup.position.set(0, 0, toSceneZ(midDist, state.originDist));

    const colliders = [];
    const interactables = [];
    const oreNodes = [];
    const turrets = [];

    // Wasteland Ash Ground
    const ground = new THREE.Mesh(groundGeo, mats.ashGround);
    ground.receiveShadow = true;
    chunkGroup.add(ground);

    // Gravel Ballast Bed
    const ballast = new THREE.Mesh(ballastGeo, mats.ballastTrack);
    ballast.position.y = 0.08;
    ballast.receiveShadow = true;
    chunkGroup.add(ballast);

    // Twin Iron Rails
    for (const rx of [-1.25, 1.25]) {
      const rail = new THREE.Mesh(railGeo, mats.ironRail);
      rail.position.set(rx, 0.23, 0);
      chunkGroup.add(rail);
    }

    // Instanced Timber Sleepers (100 ties per 100m chunk)
    const tieCount = 100;
    const ties = new THREE.InstancedMesh(tieGeo, mats.timberCharred, tieCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < tieCount; i++) {
      dummy.position.set(0, 0.16, -CHUNK_LEN * 0.5 + i + 0.5);
      dummy.updateMatrix();
      ties.setMatrixAt(i, dummy.matrix);
    }
    chunkGroup.add(ties);

    // Telegraph Poles + Ambient Wasteland Ridges every 50m
    const rand = mulberry32(runSeed + chunkIdx * 7919);
    for (const pz of [-25, 25]) {
      const pole = new THREE.Mesh(poleGeo, mats.timberCharred);
      pole.position.set(6.8, 3.7, pz);
      chunkGroup.add(pole);
      const arm = new THREE.Mesh(crossArmGeo, mats.timberCharred);
      arm.position.set(6.8, 6.8, pz);
      chunkGroup.add(arm);
    }

    // Smooth rolling wasteland hills outside track corridor (|x| > 24)
    for (let r = 0; r < 5; r++) {
      const side = rand() > 0.5 ? 1 : -1;
      const rx = side * (28 + rand() * 48);
      const rz = (rand() - 0.5) * CHUNK_LEN;
      const rh = 3.2 + rand() * 8.5;
      const rw = 8 + rand() * 14;
      const hill = new THREE.Mesh(
        smoothHillGeo,
        r % 2 === 0 ? mats.ashGround : mats.stoneBastion
      );
      hill.scale.set(rw, rh, rw * (0.9 + rand() * 0.45));
      hill.position.set(rx, -0.4, rz);
      hill.rotation.y = rand() * Math.PI;
      chunkGroup.add(hill);
    }

    // Distance Milepost every 500m
    if (distStart >= 0 && distStart % 500 === 0 && distStart <= TRACK_LENGTH) {
      addSignboard(
        chunkGroup,
        -4.2,
        2.1,
        CHUNK_LEN * 0.5 - 5,
        Math.PI * 0.18,
        `${(distStart / 1000).toFixed(1)} KM`,
        `${distStart.toLocaleString()}m`,
        '#c79a4b',
        1.9,
        0.95
      );
    }

    // World-space group for POIs placed in this chunk so local coordinates align seamlessly
    const poiContainer = new THREE.Group();
    poiContainer.position.set(0, 0, -toSceneZ(midDist, state.originDist));
    chunkGroup.add(poiContainer);

    // Render POIs falling in [distStart, distEnd)
    for (const poi of pois) {
      if (poi.dist >= distStart && poi.dist < distEnd) {
        if (poi.kind === 'depot') spawnDepotPOI(poiContainer, poi, state);
        else if (poi.kind === 'outpost') spawnOutpostPOI(poiContainer, colliders, interactables, turrets, poi, state);
        else if (poi.kind === 'town') spawnTownPOI(poiContainer, colliders, poi, state);
        else if (poi.kind === 'mine') spawnMinePOI(poiContainer, oreNodes, poi, state);
        else if (poi.kind === 'rock_cluster') spawnRockClusterPOI(poiContainer, oreNodes, poi, state);
        else if (poi.kind === 'house') spawnHousePOI(poiContainer, colliders, interactables, oreNodes, poi, state);
        else if (poi.kind === 'raider_outpost') spawnRaiderOutpostPOI(poiContainer, colliders, interactables, poi, state);
        else if (poi.kind === 'ruin') spawnRuinPOI(poiContainer, poi, state);
        else if (poi.kind === 'bastion') spawnBastionPOI(poiContainer, colliders, interactables, turrets, poi, state);
      }
    }

    scene.add(chunkGroup);
    activeChunks.set(chunkIdx, {
      chunkIdx,
      distStart,
      midDist,
      group: chunkGroup,
      poiContainer,
      colliders,
      interactables,
      oreNodes,
      turrets,
    });
    rebuildActiveRegistries();
  }

  function unloadChunk(chunkIdx) {
    const ch = activeChunks.get(chunkIdx);
    if (!ch) return;
    scene.remove(ch.group);
    activeChunks.delete(chunkIdx);
    rebuildActiveRegistries();
  }

  function rebuildActiveRegistries() {
    activeBuildingColliders.length = 0;
    activeInteractables.length = 0;
    activeOreNodes.length = 0;
    activeOutpostTurrets.length = 0;

    for (const ch of activeChunks.values()) {
      for (const c of ch.colliders) activeBuildingColliders.push(c);
      for (const i of ch.interactables) activeInteractables.push(i);
      for (const n of ch.oreNodes) if (!n.broken) activeOreNodes.push(n);
      for (const t of ch.turrets) activeOutpostTurrets.push(t);
    }
  }

  function update(dt, state) {
    const centerChunk = Math.floor(state.train.dist / CHUNK_LEN);
    const minChunk = Math.max(-1, centerChunk - 2);
    const maxChunk = Math.min(Math.floor((TRACK_LENGTH + 300) / CHUNK_LEN), centerChunk + 7);

    for (const idx of Array.from(activeChunks.keys())) {
      if (idx < minChunk || idx > maxChunk) {
        unloadChunk(idx);
      }
    }
    for (let idx = minChunk; idx <= maxChunk; idx++) {
      if (!activeChunks.has(idx)) {
        createChunk(idx, state);
      }
    }

    // Update Outpost Automated Perimeter Turrets (eliminate nearby hostiles!)
    for (const t of activeOutpostTurrets) {
      if (t.cooldown > 0) t.cooldown -= dt;
      if (!state.enemies || state.enemies.length === 0) continue;

      let best = null;
      let bestD = 75;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - t.x, e.dist - t.dist);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
      if (best) {
        const dx = best.x - t.x;
        const dz = toSceneZ(best.dist, state.originDist) - toSceneZ(t.dist, state.originDist);
        t.head.rotation.y = Math.atan2(-dx, -dz);
        if (t.cooldown <= 0) {
          t.cooldown = 0.28;
          state.spawnTracer(
            { x: t.x, y: t.y + 0.1, dist: t.dist },
            { x: best.x, y: best.y + 1.1, dist: best.dist },
            0xffb44c
          );
          state.damageEnemy(best, 38, false, 'outpost_turret');
          const gain = sound.gainByDistance(t.x, t.dist, state.player.x, state.player.dist, 90);
          sound.playGunshot('gatling', gain * 0.7);
        }
      }
    }

    // Animate 80km Finale Drawbridge lowering
    if (bastionRefs && state.finale) {
      const targetAngle = -1.25 * (1 - state.finale.progress / 100);
      bastionRefs.bridgePivot.rotation.x += (targetAngle - bastionRefs.bridgePivot.rotation.x) * Math.min(1, dt * 6);
      if (state.finale.siegeActive && !state.finale.bridgeLowered) {
        bastionRefs.winchWheel.rotation.z += dt * (state.finale.cranking ? 5.0 : 1.4);
      }
    }
  }

  function damageOreNode(node, dmg, state, opts = {}) {
    if (!node || node.broken) return false;
    node.hp -= dmg;
    sound.playMelee('metal');
    const oreDef = node.def || ORE_NODE_DEFS[node.kind] || ORE_NODE_DEFS.coal;
    state.combat?.spawnSparkBurst(node.x, node.y + 0.45, node.dist, oreDef.sparkHex, 6, state);

    if (node.hp > 0) {
      const hpRatio = Math.max(0.58, 0.58 + 0.42 * (node.hp / node.maxHp));
      node.mesh.scale.setScalar(hpRatio);
      return false;
    }

    node.broken = true;
    brokenOreIds.add(node.id);
    node.mesh.visible = false;

    const baseCount = oreDef.dropMin + Math.floor(Math.random() * (oreDef.dropMax - oreDef.dropMin + 1));
    const count = baseCount + (opts.minerBonus ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const dropDef = oreDef.dropPool[Math.floor(Math.random() * oreDef.dropPool.length)];
      itemMgr.spawnWorldItem(
        dropDef,
        node.x + (Math.random() - 0.5) * 0.9,
        0.65,
        node.dist + (Math.random() - 0.5) * 0.9,
        { vx: (Math.random() - 0.5) * 3.2, vy: 3.8, vDist: (Math.random() - 0.5) * 3.2 },
        state
      );
    }
    rebuildActiveRegistries();
    state.notify(`Mined ${oreDef.name} (${count} drops${opts.minerBonus ? ' +Miner Bonus' : ''})!`, 'good');
    if (state.net?.isMultiplayer) {
      state.net.syncWorldEvent('ore_broken', { nodeId: node.id });
    }
    return true;
  }

  function applyRemoteOreBroken(nodeId) {
    if (!nodeId || brokenOreIds.has(nodeId)) return;
    brokenOreIds.add(nodeId);
    for (const ch of activeChunks.values()) {
      for (const n of ch.oreNodes) {
        if (n.id === nodeId && !n.broken) {
          n.broken = true;
          n.mesh.visible = false;
        }
      }
    }
    rebuildActiveRegistries();
  }

  function recenter(state) {
    for (const ch of activeChunks.values()) {
      const zMid = toSceneZ(ch.midDist, state.originDist);
      ch.group.position.z = zMid;
      // Keep ch.poiContainer.position.z fixed at -(createdOrigin - midDist) so
      // ch.group.z + ch.poiContainer.z shifts POIs accurately by deltaOriginDist.
    }
  }

  function findNextPoiDist(fromDist, kindFilter) {
    for (const p of pois) {
      if (p.dist > fromDist + 30 && (!kindFilter || p.kind === kindFilter)) {
        return p.dist;
      }
    }
    return null;
  }

  function isInsideOutpostSafezone(dist) {
    for (let d = OUTPOST_INTERVAL; d < TRACK_LENGTH; d += OUTPOST_INTERVAL) {
      if (Math.abs(dist - d) <= 45) return true;
    }
    return dist <= 32;
  }

  function reset(newSeed) {
    for (const idx of Array.from(activeChunks.keys())) {
      unloadChunk(idx);
    }
    spawnedPoiSet.clear();
    brokenOreIds.clear();
    openedContainerIds.clear();
    bastionRefs = null;
    generateWorldPlan(newSeed);
  }

  return {
    activeBuildingColliders,
    activeInteractables,
    activeOreNodes,
    generateWorldPlan,
    update,
    damageOreNode,
    openLootContainer,
    applyRemoteOreBroken,
    applyRemoteContainerOpened,
    recenter,
    findNextPoiDist,
    isInsideOutpostSafezone,
    reset,
  };
}
