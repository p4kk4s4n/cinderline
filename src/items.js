import * as THREE from 'three';
import {
  ITEM_DEFS,
  SACK_CAPACITY,
  getTrainDeckHeightAtLocal,
  toSceneZ,
  toWorldDist,
} from './config.js';
import { sound } from './audio.js';
import { createRoundedBoxGeo, createSmoothRockGeo } from './materials.js';

export function createItemMesh(defId, matLib) {
  const { mats, glowTexture } = matLib;
  const def = ITEM_DEFS[defId] || ITEM_DEFS.scrap_junk;
  const g = new THREE.Group();

  switch (def.meshType) {
    case 'coal': {
      const m = new THREE.Mesh(createSmoothRockGeo(0.24, 2), mats.ironDark);
      m.scale.set(1.2, 0.85, 1.0);
      m.position.y = 0.18;
      g.add(m);
      break;
    }
    case 'briquette': {
      const m = new THREE.Mesh(createRoundedBoxGeo(0.34, 0.18, 0.24, 0.04, 3), mats.ironDark);
      m.position.y = 0.1;
      g.add(m);
      const band = new THREE.Mesh(createRoundedBoxGeo(0.36, 0.045, 0.26, 0.015, 2), mats.brassTarnished);
      band.position.y = 0.1;
      g.add(band);
      break;
    }
    case 'coal_crate': {
      const box = new THREE.Mesh(createRoundedBoxGeo(0.95, 0.65, 0.78, 0.06, 3), mats.timberCharred);
      box.position.y = 0.33;
      g.add(box);
      for (let i = -1; i <= 1; i++) {
        const lump = new THREE.Mesh(createSmoothRockGeo(0.22, 2), mats.ironDark);
        lump.position.set(i * 0.24, 0.68, (i % 2) * 0.1);
        g.add(lump);
      }
      break;
    }
    case 'plank': {
      const p = new THREE.Mesh(createRoundedBoxGeo(1.15, 0.1, 0.34, 0.025, 3), mats.timberLight);
      p.position.y = 0.06;
      g.add(p);
      break;
    }
    case 'scrap': {
      const gear = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 10, 18), mats.corrugatedRust);
      gear.rotation.x = Math.PI / 2;
      gear.position.y = 0.08;
      g.add(gear);
      const bar = new THREE.Mesh(createRoundedBoxGeo(0.45, 0.08, 0.12, 0.02, 2), mats.ironRiveted);
      bar.rotation.y = 0.6;
      bar.position.y = 0.1;
      g.add(bar);
      break;
    }
    case 'ash_fuel': {
      const c = new THREE.Mesh(createSmoothRockGeo(0.22, 2), mats.emberCoal);
      c.position.y = 0.2;
      g.add(c);
      break;
    }
    case 'gold_nugget': {
      const n = new THREE.Mesh(createSmoothRockGeo(0.24, 2), mats.goldMetal);
      n.scale.set(1.25, 0.9, 1.05);
      n.position.y = 0.2;
      g.add(n);
      break;
    }
    case 'gold_bullion': {
      const b = new THREE.Mesh(createRoundedBoxGeo(0.42, 0.16, 0.2, 0.035, 3), mats.goldMetal);
      b.position.y = 0.09;
      g.add(b);
      const b2 = new THREE.Mesh(createRoundedBoxGeo(0.4, 0.14, 0.18, 0.03, 3), mats.goldMetal);
      b2.position.set(0.03, 0.24, 0);
      b2.rotation.y = 0.15;
      g.add(b2);
      break;
    }
    case 'relic': {
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 12, 22), mats.brassBright);
      ring1.position.y = 0.26;
      g.add(ring1);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 12, 20), mats.goldMetal);
      ring2.rotation.y = Math.PI / 2;
      ring2.position.y = 0.26;
      g.add(ring2);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), mats.aetherGlow);
      core.position.y = 0.26;
      g.add(core);
      break;
    }
    case 'pocketwatch': {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16), mats.silverMetal);
      disc.position.y = 0.06;
      g.add(disc);
      break;
    }
    case 'aether_core': {
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.56, 16, 1, true), mats.brassTarnished);
      cage.position.y = 0.3;
      g.add(cage);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), mats.aetherGlow);
      orb.position.y = 0.3;
      g.add(orb);
      break;
    }
    case 'silver_ore': {
      const m = new THREE.Mesh(createSmoothRockGeo(0.24, 2), mats.silverMetal);
      m.scale.set(1.25, 0.9, 1.05);
      m.position.y = 0.2;
      g.add(m);
      break;
    }
    case 'iron_ingot': {
      const bar = new THREE.Mesh(createRoundedBoxGeo(0.42, 0.2, 0.24, 0.04, 3), mats.ironVein);
      bar.position.y = 0.11;
      g.add(bar);
      const band = new THREE.Mesh(createRoundedBoxGeo(0.14, 0.22, 0.26, 0.03, 2), mats.ironDark);
      band.position.y = 0.11;
      g.add(band);
      break;
    }
    case 'aether_crystal': {
      const c1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 6, 12), mats.aetherGlow);
      c1.position.y = 0.24;
      c1.rotation.z = 0.22;
      g.add(c1);
      const c2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.18, 6, 10), mats.aetherGlow);
      c2.position.set(0.11, 0.16, 0.05);
      c2.rotation.z = -0.35;
      g.add(c2);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0x4ee6f5,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.y = 0.24;
      halo.scale.set(1.0, 1.0, 1);
      g.add(halo);
      break;
    }
    case 'blood_ruby': {
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), mats.rubyGem);
      gem.scale.set(1.0, 1.22, 0.9);
      gem.position.y = 0.22;
      g.add(gem);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0xf03846,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.y = 0.22;
      halo.scale.set(0.95, 0.95, 1);
      g.add(halo);
      break;
    }
    case 'tonic': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.28, 10), mats.crimsonGlow);
      body.position.y = 0.15;
      g.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 8), mats.brassTarnished);
      neck.position.y = 0.33;
      g.add(neck);
      break;
    }
    case 'dynamite': {
      for (const ox of [-0.07, 0, 0.07]) {
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8), mats.crimsonGlow);
        stick.rotation.z = Math.PI / 2;
        stick.position.set(0, 0.07, ox);
        g.add(stick);
      }
      break;
    }
    case 'firebomb': {
      const flask = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), mats.lanternGlass);
      flask.position.y = 0.16;
      g.add(flask);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 8), mats.brassTarnished);
      cap.position.y = 0.32;
      g.add(cap);
      break;
    }
    case 'repair_kit': {
      const box = new THREE.Mesh(createRoundedBoxGeo(0.45, 0.24, 0.3, 0.04, 3), mats.brassTarnished);
      box.position.y = 0.13;
      g.add(box);
      break;
    }
    case 'lantern':
    case 'oil_lantern': {
      const isOil = def.meshType === 'oil_lantern';
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.1, 10), mats.brassTarnished);
      base.position.y = 0.06;
      g.add(base);
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.26, 10),
        isOil ? mats.aetherGlow : mats.lanternGlass
      );
      glass.position.y = 0.24;
      g.add(glass);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.16, 10), mats.brassTarnished);
      hood.position.y = 0.44;
      g.add(hood);
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: isOil ? 0xff9b3a : 0xffbe5a,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.y = 0.25;
      halo.scale.set(1.3, 1.3, 1);
      g.add(halo);
      break;
    }
    case 'iron_plate': {
      const plate = new THREE.Mesh(createRoundedBoxGeo(1.75, 1.25, 0.14, 0.035, 3), mats.ironRiveted);
      plate.position.y = 0.64;
      g.add(plate);
      const trim = new THREE.Mesh(createRoundedBoxGeo(1.78, 0.1, 0.16, 0.025, 2), mats.brassTarnished);
      trim.position.y = 1.22;
      g.add(trim);
      break;
    }
    case 'barbed_wire': {
      for (let i = -2; i <= 2; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 6, 14), mats.ironRail);
        ring.position.set(i * 0.26, 0.29, 0);
        ring.rotation.y = i * 0.35;
        g.add(ring);
      }
      const stakeL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 6), mats.timberCharred);
      stakeL.position.set(-0.62, 0.36, 0);
      g.add(stakeL);
      const stakeR = stakeL.clone();
      stakeR.position.x = 0.62;
      g.add(stakeR);
      break;
    }
    case 'turret': {
      const tripod = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 0.78, 8), mats.ironDark);
      tripod.position.y = 0.39;
      g.add(tripod);

      const swivel = new THREE.Group();
      swivel.name = 'turretSwivel';
      swivel.position.set(0, 0.92, 0);
      const shield = new THREE.Mesh(createRoundedBoxGeo(0.62, 0.42, 0.08, 0.02, 2), mats.ironRiveted);
      shield.position.set(0, 0.12, -0.18);
      swivel.add(shield);

      const receiver = new THREE.Mesh(createRoundedBoxGeo(0.28, 0.26, 0.56, 0.04, 3), mats.brassTarnished);
      swivel.add(receiver);

      const barrels = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 16), mats.brassBright);
      barrels.rotation.x = Math.PI / 2;
      barrels.position.set(0, 0.03, -0.62);
      swivel.add(barrels);

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 18), mats.ironRiveted);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0.2, 0.05, 0);
      swivel.add(drum);

      g.add(swivel);
      break;
    }
    case 'crate': {
      const box = new THREE.Mesh(createRoundedBoxGeo(0.92, 0.85, 0.92, 0.06, 3), mats.timberCharred);
      box.position.y = 0.43;
      g.add(box);
      const brace = new THREE.Mesh(createRoundedBoxGeo(0.95, 0.12, 0.95, 0.025, 2), mats.ironDark);
      brace.position.y = 0.43;
      g.add(brace);
      break;
    }
    case 'ammo_box': {
      const box = new THREE.Mesh(createRoundedBoxGeo(0.38, 0.24, 0.24, 0.035, 3), mats.brassTarnished);
      box.position.y = 0.12;
      g.add(box);
      const lid = new THREE.Mesh(createRoundedBoxGeo(0.4, 0.055, 0.26, 0.015, 2), mats.ironDark);
      lid.position.y = 0.25;
      g.add(lid);
      break;
    }
    case 'corpse_ghoul':
    case 'corpse_marauder':
    case 'corpse_stalker':
    case 'corpse_juggernaut': {
      const isJug = def.meshType === 'corpse_juggernaut';
      const isStalker = def.meshType === 'corpse_stalker';
      const s = isJug ? 1.5 : isStalker ? 0.88 : 1.0;
      const bodyMat = isStalker ? mats.ironDark : isJug ? mats.ironRiveted : mats.corrugatedRust;
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22 * s, 0.62 * s, 6, 12), bodyMat);
      torso.rotation.x = Math.PI / 2;
      torso.position.y = 0.2 * s;
      g.add(torso);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.18 * s, 14, 12),
        def.meshType === 'corpse_marauder' ? mats.brassTarnished : mats.timberCharred
      );
      head.position.set(0, 0.22 * s, -0.58 * s);
      g.add(head);
      if (isJug) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 16), mats.emberCoal);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(0, 0.45, 0.1);
        g.add(tank);
      }
      break;
    }
    default: {
      // Weapon pickups & generic gear
      const isGun = def.category === 'weapon' && !def.isMelee;
      if (isGun) {
        const stock = new THREE.Mesh(createRoundedBoxGeo(0.1, 0.14, 0.42, 0.025, 2), mats.timberCharred);
        stock.position.set(0, 0.1, 0.12);
        g.add(stock);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.56, 14), mats.brassTarnished);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.15, -0.22);
        g.add(barrel);
      } else {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 12), mats.timberLight);
        handle.rotation.x = Math.PI / 2;
        handle.position.y = 0.08;
        g.add(handle);
        const head = new THREE.Mesh(createRoundedBoxGeo(0.32, 0.08, 0.16, 0.02, 2), mats.ironRail);
        head.position.set(0, 0.1, -0.28);
        g.add(head);
      }
      break;
    }
  }

  g.traverse((ch) => {
    if (ch.isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });

  return g;
}

export function createItemManager(scene, matLib, trainSys) {
  const { mats } = matLib;
  let nextId = 1;
  const worldItems = [];
  const weldedItems = [];
  const sack = []; // max SACK_CAPACITY = 10 entries: { defId, meta }

  // Pool of 4 real dynamic PointLights shared by the 4 nearest welded lanterns
  const lanternLightPool = [];
  for (let i = 0; i < 4; i++) {
    const l = new THREE.PointLight(0xffa442, 0, 24, 1.5);
    scene.add(l);
    lanternLightPool.push(l);
  }

  // Translucent brass weld ghost preview
  const weldGhostGroup = new THREE.Group();
  weldGhostGroup.visible = false;
  scene.add(weldGhostGroup);
  let weldGhostDefId = null;

  function tagItemGroup(mesh, itemId, isWelded) {
    mesh.traverse((c) => {
      c.userData.worldItemId = itemId;
      c.userData.isWeldedItem = isWelded;
    });
  }

  function spawnWorldItem(defId, x, y, dist, opts = {}, state) {
    const def = ITEM_DEFS[defId];
    if (!def) return null;

    const mesh = createItemMesh(defId, matLib);
    const id = nextId++;
    const maxDur = Math.round((def.maxDurability || 100) * (opts.durabilityMult || 1));

    const item = {
      id,
      defId,
      def,
      x,
      y,
      dist,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      vDist: opts.vDist || 0,
      rotY: opts.rotY || 0,
      onTrain: !!opts.onTrain,
      isWelded: false,
      localX: 0,
      localY: 0,
      localZ: 0,
      durability: maxDur,
      maxDurability: maxDur,
      turretCooldown: 0,
      mountedBy: null,
      smeltTimer: 0,
      mesh,
    };

    mesh.position.set(x, y, toSceneZ(dist, state.originDist));
    mesh.rotation.y = item.rotY;
    tagItemGroup(mesh, id, false);
    scene.add(mesh);
    worldItems.push(item);
    return item;
  }

  function spawnWeldedOnTrain(defId, lx, ly, lz, rotY, state) {
    const item = spawnWorldItem(defId, lx, ly, state.train.dist - lz, {}, state);
    if (!item) return null;
    weldItemDirect(item, lx, ly, lz, rotY, state, true);
    return item;
  }

  function weldItemDirect(item, lx, ly, lz, rotY, state, silent = false) {
    const durMult = state.classDef?.weldDurabilityMult || 1.0;
    const baseMax = item.def.maxDurability || 100;
    item.maxDurability = Math.round(baseMax * durMult);
    item.durability = item.maxDurability;

    scene.remove(item.mesh);
    item.isWelded = true;
    item.onTrain = true;
    item.localX = lx;
    item.localY = ly;
    item.localZ = lz;
    item.rotY = rotY;
    item.vx = 0;
    item.vy = 0;
    item.vDist = 0;

    item.mesh.position.set(lx, ly, lz);
    item.mesh.rotation.set(0, rotY, 0);
    tagItemGroup(item.mesh, item.id, true);
    trainSys.train.group.add(item.mesh);

    if (!weldedItems.includes(item)) weldedItems.push(item);
    if (!silent) sound.playWeld();
  }

  function unweldItem(item, state) {
    if (!item.isWelded) return;
    trainSys.train.group.remove(item.mesh);
    item.isWelded = false;
    item.onTrain = false;
    item.mountedBy = null;
    const idx = weldedItems.indexOf(item);
    if (idx !== -1) weldedItems.splice(idx, 1);

    item.x = item.localX;
    item.y = item.localY;
    item.dist = state.train.dist - item.localZ;
    item.mesh.position.set(item.x, item.y, toSceneZ(item.dist, state.originDist));
    tagItemGroup(item.mesh, item.id, false);
    scene.add(item.mesh);
    sound.playWeld();
  }

  function removeWorldItem(item) {
    if (item.isWelded) {
      trainSys.train.group.remove(item.mesh);
      const wIdx = weldedItems.indexOf(item);
      if (wIdx !== -1) weldedItems.splice(wIdx, 1);
    } else {
      scene.remove(item.mesh);
    }
    const idx = worldItems.indexOf(item);
    if (idx !== -1) worldItems.splice(idx, 1);
  }

  function getItemById(id) {
    return worldItems.find((i) => i.id === id) || null;
  }

  function addToSack(defId, meta = {}) {
    if (sack.length >= SACK_CAPACITY) return false;
    const def = ITEM_DEFS[defId];
    if (!def || def.size !== 'small') return false;
    sack.push({ defId, ...meta });
    return true;
  }

  function removeFromSack(index) {
    if (index < 0 || index >= sack.length) return null;
    const [removed] = sack.splice(index, 1);
    return removed;
  }

  function computeWeldPlacement(player, camera, carryDefId, carryRotY) {
    const def = ITEM_DEFS[carryDefId];
    if (!def || !def.weldable || !camera) return null;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 6.5;

    const hits = raycaster.intersectObjects(trainSys.train.weldSurfaces, false);
    if (!hits.length) return null;

    const hit = hits[0];
    const localPt = trainSys.train.group.worldToLocal(hit.point.clone());
    // Compute surface normal in train local space
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld);
    const worldNormal = hit.face.normal.clone().applyMatrix3(normalMatrix).normalize();
    const trainInvQuat = trainSys.train.group.getWorldQuaternion(new THREE.Quaternion()).invert();
    const localNormal = worldNormal.applyQuaternion(trainInvQuat).normalize();

    const lx = Math.max(-1.85, Math.min(1.85, localPt.x + localNormal.x * 0.04));
    const ly = Math.max(1.15, Math.min(3.9, localPt.y + localNormal.y * 0.03));
    const lz = Math.max(-7.2, Math.min(18.2, localPt.z + localNormal.z * 0.04));

    return { lx, ly, lz, rotY: carryRotY, localNormal };
  }

  function updateWeldGhost(state, carryItem, carryRotY, cameraArg = null) {
    const cam = cameraArg || state?.camera;
    if (!carryItem || !carryItem.def.weldable || state?.modalOpen || !cam) {
      weldGhostGroup.visible = false;
      return null;
    }

    const placement = computeWeldPlacement(state.player, cam, carryItem.defId, carryRotY);
    if (!placement) {
      weldGhostGroup.visible = false;
      return null;
    }

    if (weldGhostDefId !== carryItem.defId) {
      while (weldGhostGroup.children.length > 0) {
        weldGhostGroup.remove(weldGhostGroup.children[0]);
      }
      const preview = createItemMesh(carryItem.defId, matLib);
      preview.traverse((c) => {
        if (c.isMesh) {
          c.material = mats.weldGhostValid;
          c.castShadow = false;
        }
      });
      weldGhostGroup.add(preview);
      weldGhostDefId = carryItem.defId;
    }

    weldGhostGroup.visible = true;
    weldGhostGroup.position.set(
      placement.lx,
      placement.ly,
      toSceneZ(state.train.dist - placement.lz, state.originDist)
    );
    weldGhostGroup.rotation.set(0, placement.rotY, 0);
    return placement;
  }

  function update(dt, state) {
    const train = state.train;
    const minKeepDist = train.dist - 1200;

    for (let i = worldItems.length - 1; i >= 0; i--) {
      const item = worldItems[i];

      if (item.isWelded) {
        // Barbed wire hazard against boarding enemies
        if (item.defId === 'barbed_wire' && state.enemies) {
          const wx = item.localX;
          const wDist = train.dist - item.localZ;
          for (const e of state.enemies) {
            if (!e.alive) continue;
            if (Math.abs(e.x - wx) < 1.15 && Math.abs(e.dist - wDist) < 1.0 && Math.abs(e.y - item.localY) < 1.5) {
              e.slowTimer = 0.45;
              e.barbedTick = (e.barbedTick || 0) + dt;
              if (e.barbedTick >= 0.5) {
                e.barbedTick = 0;
                state.damageEnemy(e, 9, false, 'barbed_wire');
                item.durability -= 4;
              }
            }
          }
        }
        if (item.turretCooldown > 0) item.turretCooldown = Math.max(0, item.turretCooldown - dt);
        if (item.durability <= 0) {
          removeWorldItem(item);
          state.notify(`${item.def.name} destroyed!`, 'warn');
        }
        continue;
      }

      // Cull loose items left > 1200m behind
      if (item.dist < minKeepDist) {
        removeWorldItem(item);
        continue;
      }

      // Move loose items riding on train deck
      if (item.onTrain) {
        item.dist += train.frameDeltaDist;
      }

      const hasMotion = Math.abs(item.vx) > 0.02 || Math.abs(item.vDist) > 0.02 || item.y > 0.02;
      if (hasMotion || item.onTrain) {
        item.x += item.vx * dt;
        item.dist += item.vDist * dt;
        item.vy -= 20 * dt;
        item.y += item.vy * dt;

        const lz = train.dist - item.dist;
        const deckY = getTrainDeckHeightAtLocal(item.x, lz);
        if (deckY !== null && item.y <= deckY + 0.05 && item.vy <= 0 && item.y >= deckY - 0.5) {
          item.y = deckY;
          item.vy = 0;
          item.vx *= Math.max(0, 1 - dt * 10);
          item.vDist *= Math.max(0, 1 - dt * 10);
          item.onTrain = true;
        } else if (item.y <= 0) {
          item.y = 0;
          item.vy = 0;
          item.vx *= Math.max(0, 1 - dt * 9);
          item.vDist *= Math.max(0, 1 - dt * 9);
          item.onTrain = false;
        }
      }

      item.mesh.position.set(item.x, item.y, toSceneZ(item.dist, state.originDist));
    }

    // Dynamic Lantern Light Pool (assign up to 4 nearest welded lanterns)
    const lanterns = [];
    for (const w of weldedItems) {
      if (w.def.lightColor) {
        const wDist = train.dist - w.localZ;
        const dSq = Math.pow(w.localX - state.player.x, 2) + Math.pow(wDist - state.player.dist, 2);
        lanterns.push({ w, wDist, dSq });
      }
    }
    lanterns.sort((a, b) => a.dSq - b.dSq);
    for (let i = 0; i < lanternLightPool.length; i++) {
      const pl = lanternLightPool[i];
      if (i < lanterns.length) {
        const { w, wDist } = lanterns[i];
        pl.color.set(w.def.lightColor);
        pl.intensity = w.def.lightIntensity * (0.9 + Math.sin(state.elapsed * 11 + i) * 0.08);
        pl.distance = w.def.lightRange;
        pl.position.set(w.localX, w.localY + 0.35, toSceneZ(wDist, state.originDist));
      } else {
        pl.intensity = 0;
      }
    }
  }

  function recenter(state) {
    for (const item of worldItems) {
      if (!item.isWelded) {
        item.mesh.position.z = toSceneZ(item.dist, state.originDist);
      }
    }
  }

  function clearAll() {
    while (worldItems.length > 0) {
      removeWorldItem(worldItems[0]);
    }
    sack.length = 0;
    for (const l of lanternLightPool) l.intensity = 0;
    weldGhostGroup.visible = false;
  }

  return {
    worldItems,
    weldedItems,
    sack,
    spawnWorldItem,
    spawnWeldedOnTrain,
    weldItemDirect,
    unweldItem,
    removeWorldItem,
    getItemById,
    addToSack,
    removeFromSack,
    computeWeldPlacement,
    updateWeldGhost,
    update,
    recenter,
    clearAll,
  };
}
