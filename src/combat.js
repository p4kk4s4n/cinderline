import * as THREE from 'three';
import { ITEM_DEFS, toSceneZ } from './config.js';
import { createItemMesh } from './items.js';
import { sound } from './audio.js';
import { createRoundedBoxGeo } from './materials.js';

export function createCombatSystem(scene, camera, matLib, playerCtrl, itemMgr, worldMgr) {
  const { mats, glowTexture } = matLib;

  const viewmodelGroup = new THREE.Group();
  viewmodelGroup.position.set(0.32, -0.28, -0.52);
  camera.add(viewmodelGroup);

  const muzzleLight = new THREE.PointLight(0xffb44c, 0, 12, 2);
  muzzleLight.position.set(0.2, -0.1, -0.8);
  camera.add(muzzleLight);

  let currentVmDefId = null;
  let fireCooldown = 0;
  let swingAnim = 0;
  let recoilOffset = 0;
  let reloadState = null; // { slotIdx, defId, remaining, duration }
  let bobPhase = 0;
  let isAiming = false;

  // Pooled tracers, projectiles, fire zones, and blast particles
  const tracers = [];
  const throwables = [];
  const fireZones = [];

  function syncViewmodel(player) {
    const slot = player.hotbar[player.activeSlot];
    const targetDef = player.carriedItem || player.mountedTurret || !slot ? null : slot.defId;
    if (currentVmDefId === targetDef) return;
    currentVmDefId = targetDef;

    while (viewmodelGroup.children.length > 0) {
      viewmodelGroup.remove(viewmodelGroup.children[0]);
    }
    if (!targetDef) return;

    const def = ITEM_DEFS[targetDef];
    const vm = buildViewmodelMesh(def);
    viewmodelGroup.add(vm);
  }

  function buildViewmodelMesh(def) {
    const g = new THREE.Group();
    if (!def) return g;

    if (def.isMelee) {
      if (def.id === 'bone_saw') {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.18, 12), mats.timberCharred);
        g.add(grip);
        const blade = new THREE.Mesh(createRoundedBoxGeo(0.015, 0.44, 0.09, 0.004, 2), mats.silverMetal);
        blade.position.set(0, 0.28, -0.02);
        g.add(blade);
      } else if (def.id === 'iron_pickaxe') {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.62, 12), mats.timberLight);
        shaft.position.y = 0.2;
        g.add(shaft);
        const head = new THREE.Mesh(createRoundedBoxGeo(0.06, 0.07, 0.46, 0.015, 2), mats.ironRiveted);
        head.position.set(0, 0.48, -0.04);
        g.add(head);
      } else if (def.id === 'heavy_wrench') {
        const shaft = new THREE.Mesh(createRoundedBoxGeo(0.04, 0.5, 0.06, 0.01, 2), mats.ironRiveted);
        shaft.position.y = 0.2;
        g.add(shaft);
        const jaw = new THREE.Mesh(createRoundedBoxGeo(0.06, 0.14, 0.16, 0.015, 2), mats.brassTarnished);
        jaw.position.set(0, 0.46, -0.03);
        g.add(jaw);
      } else if (def.id === 'steam_gauntlets') {
        const fist = new THREE.Mesh(createRoundedBoxGeo(0.16, 0.18, 0.26, 0.035, 3), mats.brassTarnished);
        fist.position.set(0, 0.08, -0.1);
        g.add(fist);
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 12), mats.emberCoal);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(0.05, 0.16, -0.04);
        g.add(pipe);
      } else {
        const hilt = new THREE.Mesh(createRoundedBoxGeo(0.04, 0.16, 0.08, 0.01, 2), mats.brassBright);
        g.add(hilt);
        const blade = new THREE.Mesh(createRoundedBoxGeo(0.015, 0.58, 0.055, 0.004, 2), mats.silverMetal);
        blade.position.set(0, 0.34, -0.01);
        g.add(blade);
      }
      g.rotation.x = -0.35;
      return g;
    }

    if (def.category === 'weapon') {
      const isLong = def.id === 'repeating_rifle' || def.id === 'steam_repeater' || def.id === 'blunderbuss';
      const stock = new THREE.Mesh(createRoundedBoxGeo(0.06, 0.11, isLong ? 0.34 : 0.18, 0.015, 2), mats.timberCharred);
      stock.position.set(0, -0.02, 0.06);
      g.add(stock);

      const receiver = new THREE.Mesh(
        createRoundedBoxGeo(0.065, 0.095, 0.18, 0.015, 2),
        def.id === 'revolver' || def.id === 'steam_repeater' ? mats.brassTarnished : mats.ironRiveted
      );
      receiver.position.set(0, 0.03, -0.06);
      g.add(receiver);

      const barrelLen = isLong ? 0.58 : 0.26;
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(
          def.id === 'blunderbuss' ? 0.038 : 0.018,
          0.022,
          barrelLen,
          14
        ),
        def.id === 'steam_repeater' ? mats.brassBright : mats.ironDark
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.055, -0.14 - barrelLen * 0.5);
      g.add(barrel);

      if (def.id === 'revolver') {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.08, 14), mats.brassBright);
        cyl.rotation.x = Math.PI / 2;
        cyl.position.set(0, 0.04, -0.08);
        g.add(cyl);
      }
      return g;
    }

    // Consumable / throwable fallback
    const itemVis = createItemMesh(def.id, matLib);
    itemVis.scale.setScalar(0.65);
    return itemVis;
  }

  function spawnTracer(fromPos, toPos, colorHex = 0xffc663) {
    const start = new THREE.Vector3(fromPos.x, fromPos.y, toSceneZ(fromPos.dist, window.__originDistCache || 0));
    const end = new THREE.Vector3(toPos.x, toPos.y, toSceneZ(toPos.dist, window.__originDistCache || 0));
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    tracers.push({ line, geo, mat, age: 0, maxAge: 0.09, fromPos, toPos });
  }

  function spawnSparkBurst(x, y, dist, colorHex, count = 6, state) {
    const sz = toSceneZ(dist, state.originDist);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.07, 0.07),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      m.position.set(x, y, sz);
      scene.add(m);
      tracers.push({
        line: m,
        geo: m.geometry,
        mat: m.material,
        age: 0,
        maxAge: 0.35,
        isParticle: true,
        vx: (Math.random() - 0.5) * 7,
        vy: 2 + Math.random() * 5,
        vz: (Math.random() - 0.5) * 7,
      });
    }
  }

  function startReload(state) {
    const player = playerCtrl.player;
    const slot = player.hotbar[player.activeSlot];
    if (!slot) return;
    const def = ITEM_DEFS[slot.defId];
    if (!def || def.category !== 'weapon' || def.isMelee) return;
    if (reloadState) return;
    if (slot.mag >= def.magSize) return;
    const reserve = player.ammo[def.ammoType] || 0;
    if (reserve <= 0) {
      state.notify(`Out of ${def.ammoType.toUpperCase()} ammunition!`, 'warn');
      return;
    }

    const qlLvl = player.upgrades.quickloader || 0;
    const reloadMult = Math.pow(0.75, qlLvl);
    const dur = def.reloadTime * reloadMult;
    reloadState = { slotIdx: player.activeSlot, defId: slot.defId, remaining: dur, duration: dur };
    sound.playReload();
  }

  function performMeleeSwing(def, state) {
    const player = playerCtrl.player;
    const meleeBonus = 1 + (player.upgrades.honed_edge || 0) * 0.25;
    const dmg = Math.round(def.damage * meleeBonus);
    fireCooldown = def.fireRate;
    swingAnim = 1.0;
    sound.playMelee('swing');

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = def.range;

    // 1. Check enemies
    const enemyMeshes = state.enemies.filter((e) => e.alive).map((e) => e.group);
    if (enemyMeshes.length) {
      const hits = raycaster.intersectObjects(enemyMeshes, true);
      if (hits.length) {
        let obj = hits[0].object;
        const isHead = !!obj.userData.isHead;
        while (obj && !obj.userData.enemyRef) obj = obj.parent;
        const enemy = obj?.userData.enemyRef;
        if (enemy && enemy.alive) {
          const finalDmg = isHead ? Math.round(dmg * 1.45) : dmg;
          state.damageEnemy(enemy, finalDmg, isHead, def.id);
          enemy.staggerTimer = (def.stagger || 0.5) * (state.classDef?.staggerMult || 1.0);
          if (def.bleedDps) enemy.bleedTimer = Math.max(enemy.bleedTimer || 0, 4.0);
          sound.playMelee('flesh');
          state.ui?.triggerHitmarker(isHead);
          return;
        }
      }
    }

    // 2. Check breakable Ore Veins
    if (worldMgr.activeOreNodes.length) {
      const oreHits = raycaster.intersectObjects(
        worldMgr.activeOreNodes.map((n) => n.mesh),
        true
      );
      if (oreHits.length) {
        let oObj = oreHits[0].object;
        while (oObj && !oObj.userData.oreNode) oObj = oObj.parent;
        const node = oObj?.userData.oreNode;
        if (node && !node.broken) {
          const oreDmg = Math.round(dmg * (def.oreDamageMult || 1.0));
          const minerBonus = state.classDef?.id === 'miner' && def.id === 'iron_pickaxe';
          worldMgr.damageOreNode(node, oreDmg, state, { minerBonus });
          state.ui?.triggerHitmarker(false);
        }
        return;
      }
    }

    // 3. Heavy Wrench repairs welded fortifications & Automaton self-repair
    if (def.repairsTrain) {
      let repairedAny = false;
      for (const w of itemMgr.weldedItems) {
        if (w.durability < w.maxDurability) {
          w.durability = Math.min(w.maxDurability, w.durability + 35);
          repairedAny = true;
        }
      }
      if (state.classDef?.coalHeals && player.hp < player.maxHp) {
        playerCtrl.healPlayer(20, state);
        repairedAny = true;
      }
      if (repairedAny) {
        sound.playWeld();
        state.notify('Spanner Wrench: +35 Armor/Turret Integrity restored!', 'good');
      }
    }
  }

  function performGunshot(slot, def, state) {
    const player = playerCtrl.player;
    if (slot.mag <= 0) {
      startReload(state);
      return;
    }

    slot.mag -= 1;
    fireCooldown = def.fireRate;
    recoilOffset = def.pellets > 1 ? 0.16 : 0.095;
    muzzleLight.intensity = 4.5;
    sound.playGunshot(def.id, 1.0);

    const gunBonus = 1 + (player.upgrades.rifling || 0) * 0.2;
    const spreadScale = (isAiming ? 0.35 : 1.0) * (player.crouching ? 0.65 : 1.0);
    const pellets = def.pellets || 1;
    let landedHit = false;
    let landedHeadshot = false;

    const enemyMeshes = state.enemies.filter((e) => e.alive).map((e) => e.group);
    const armorMeshes = itemMgr.weldedItems
      .filter((w) => w.def.blocksBullets)
      .map((w) => w.mesh);
    const oreMeshes = worldMgr.activeOreNodes.map((n) => n.mesh);

    const eyePos = { x: player.x, y: player.y + (player.crouching ? 1.04 : 1.56), dist: player.dist };

    for (let p = 0; p < pellets; p++) {
      const sx = (Math.random() - 0.5) * 2 * def.spread * spreadScale;
      const sy = (Math.random() - 0.5) * 2 * def.spread * spreadScale;
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);
      raycaster.far = def.range;

      const targets = [...enemyMeshes, ...armorMeshes, ...oreMeshes];
      const hits = targets.length ? raycaster.intersectObjects(targets, true) : [];
      const endPtWorld = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, def.range);

      if (hits.length) {
        const h = hits[0];
        let obj = h.object;
        const isHead = !!obj.userData.isHead;
        let oreObj = h.object;
        while (oreObj && !oreObj.userData.oreNode) oreObj = oreObj.parent;
        const oreNode = oreObj?.userData.oreNode;

        while (obj && !obj.userData.enemyRef) obj = obj.parent;
        const enemy = obj?.userData.enemyRef;
        const hitDist = state.originDist - h.point.z;

        spawnTracer(eyePos, { x: h.point.x, y: h.point.y, dist: hitDist }, 0xffd27a);

        if (enemy && enemy.alive) {
          const hsMult = isHead
            ? (def.headshotMult || 2.0) * (state.classDef?.headshotBonusMult || 1.0)
            : 1.0;
          const dmg = Math.round(def.damage * gunBonus * hsMult);
          state.damageEnemy(enemy, dmg, isHead, def.id);
          spawnSparkBurst(h.point.x, h.point.y, hitDist, isHead ? 0xff4422 : 0xbb3322, 4, state);
          landedHit = true;
          if (isHead) landedHeadshot = true;
        } else if (oreNode && !oreNode.broken) {
          const chipDmg = Math.max(8, Math.round(def.damage * 0.35));
          worldMgr.damageOreNode(oreNode, chipDmg, state, { minerBonus: false });
          landedHit = true;
        } else {
          spawnSparkBurst(h.point.x, h.point.y, hitDist, 0xffc65a, 4, state);
        }
      } else {
        const endDist = state.originDist - endPtWorld.z;
        spawnTracer(eyePos, { x: endPtWorld.x, y: endPtWorld.y, dist: endDist }, 0xffc663);
      }
    }

    if (landedHit) {
      sound.playHitmarker(landedHeadshot);
      state.ui?.triggerHitmarker(landedHeadshot);
    }

    if (slot.mag <= 0 && (player.ammo[def.ammoType] || 0) > 0) {
      startReload(state);
    }
  }

  function fireTurretShot(turret, yaw, pitch, state) {
    sound.playGunshot('gatling', 0.9);
    muzzleLight.intensity = 3.2;

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(
      new THREE.Vector2((Math.random() - 0.5) * 0.025, (Math.random() - 0.5) * 0.025),
      camera
    );
    raycaster.far = 75;

    const turretDist = state.train.dist - turret.localZ;
    const originPos = { x: turret.localX, y: turret.localY + 0.95, dist: turretDist };
    const enemyMeshes = state.enemies.filter((e) => e.alive).map((e) => e.group);
    const hits = enemyMeshes.length ? raycaster.intersectObjects(enemyMeshes, true) : [];

    if (hits.length) {
      const h = hits[0];
      let obj = h.object;
      const isHead = !!obj.userData.isHead;
      while (obj && !obj.userData.enemyRef) obj = obj.parent;
      const enemy = obj?.userData.enemyRef;
      const hitDist = state.originDist - h.point.z;
      spawnTracer(originPos, { x: h.point.x, y: h.point.y, dist: hitDist }, 0xffb84a);
      if (enemy && enemy.alive) {
        state.damageEnemy(enemy, isHead ? 45 : 30, isHead, 'gatling_turret');
        sound.playHitmarker(isHead);
        state.ui?.triggerHitmarker(isHead);
      }
    } else {
      const endPt = raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 65);
      spawnTracer(originPos, { x: endPt.x, y: endPt.y, dist: state.originDist - endPt.z }, 0xffb84a);
    }
  }

  function throwItem(slot, def, state) {
    const player = playerCtrl.player;
    fireCooldown = 0.55;
    slot.count -= 1;
    if (slot.count <= 0) {
      player.hotbar[player.activeSlot] = null;
    }

    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    const mesh = createItemMesh(def.id, matLib);
    const startX = player.x + dir.x * 0.6;
    const startY = player.y + 1.45;
    const startDist = player.dist - dir.z * 0.6;
    mesh.position.set(startX, startY, toSceneZ(startDist, state.originDist));
    scene.add(mesh);

    throwables.push({
      defId: def.id,
      def,
      mesh,
      x: startX,
      y: startY,
      dist: startDist,
      vx: dir.x * 19,
      vy: dir.y * 19 + 4.5,
      vDist: -dir.z * 19,
      fuse: def.id === 'dynamite' ? 2.1 : 99,
      impactDetonate: def.id === 'firebomb',
    });
    sound.playMelee('swing');
  }

  function detonateThrowable(th, state) {
    scene.remove(th.mesh);
    const gain = sound.gainByDistance(th.x, th.dist, state.player.x, state.player.dist, 110);

    if (th.defId === 'dynamite') {
      sound.playExplosion(Math.max(0.35, gain));
      spawnSparkBurst(th.x, th.y + 0.5, th.dist, 0xff7722, 14, state);
      const r = th.def.blastRadius;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - th.x, e.dist - th.dist);
        if (d <= r) {
          const dmg = Math.round(th.def.damage * (1 - (d / r) * 0.5));
          state.damageEnemy(e, dmg, false, 'dynamite');
        }
      }
      // Shatter nearby ore nodes
      for (const node of [...worldMgr.activeOreNodes]) {
        const d = Math.hypot(node.x - th.x, node.dist - th.dist);
        if (d <= r) worldMgr.damageOreNode(node, 999, state);
      }
    } else if (th.defId === 'firebomb') {
      sound.playExplosion(Math.max(0.25, gain * 0.7));
      spawnSparkBurst(th.x, th.y + 0.3, th.dist, 0xff5a18, 12, state);
      const zoneMesh = new THREE.Mesh(
        new THREE.CircleGeometry(th.def.blastRadius, 18),
        new THREE.MeshBasicMaterial({
          color: 0xff621a,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      );
      zoneMesh.rotation.x = -Math.PI / 2;
      zoneMesh.position.set(th.x, Math.max(0.06, th.y), toSceneZ(th.dist, state.originDist));
      scene.add(zoneMesh);
      fireZones.push({
        x: th.x,
        y: Math.max(0.06, th.y),
        dist: th.dist,
        radius: th.def.blastRadius,
        remaining: th.def.burnDuration,
        dps: th.def.burnDps,
        mesh: zoneMesh,
      });
    }
  }

  function tryUseActiveItem(state, isInitialClick = false) {
    const player = playerCtrl.player;
    if (fireCooldown > 0 || reloadState) return;
    const slot = player.hotbar[player.activeSlot];
    if (!slot) return;
    const def = ITEM_DEFS[slot.defId];
    if (!def) return;

    if (def.category === 'weapon') {
      if (def.isMelee) {
        if (isInitialClick) performMeleeSwing(def, state);
      } else {
        if (isInitialClick || def.id === 'steam_repeater') {
          performGunshot(slot, def, state);
        }
      }
      return;
    }

    if (!isInitialClick) return;

    if (def.category === 'throwable') {
      throwItem(slot, def, state);
      return;
    }

    if (def.id === 'laudanum_tonic') {
      if (state.classDef?.coalHeals) {
        state.notify('Clockwork Automaton cannot drink tonics — heal via Coal in Sack [Tab] or Wrench!', 'warn');
        return;
      }
      if (player.healCooldown > 0) return;
      if (player.hp >= player.maxHp) {
        state.notify('Already at full health.', 'info');
        return;
      }
      const healAmt = Math.round(def.heal * (state.classDef?.healMult || 1.0));
      playerCtrl.healPlayer(healAmt, state);
      player.healCooldown = 1.6 / (state.classDef?.healSpeedMult || 1.0);
      slot.count -= 1;
      if (slot.count <= 0) player.hotbar[player.activeSlot] = null;

      // Plague Doctor Field Surgeon splashes 50% healing to nearby crewmates
      if (state.classDef?.id === 'doctor' && state.crew) {
        for (const c of state.crew) {
          if (c.alive && c.hp < c.maxHp) {
            c.hp = Math.min(c.maxHp, c.hp + Math.round(healAmt * 0.5));
          }
        }
      }
      sound.playSmelt();
      state.notify(`Drank Laudanum Tonic (+${healAmt} HP)`, 'good');
      return;
    }

    if (def.id === 'repair_kit') {
      let repaired = 0;
      for (const w of itemMgr.weldedItems) {
        if (w.durability < w.maxDurability) {
          w.durability = w.maxDurability;
          repaired++;
        }
      }
      slot.count -= 1;
      if (slot.count <= 0) player.hotbar[player.activeSlot] = null;
      sound.playWeld();
      state.notify(`Repair Kit applied (${repaired} train fortifications restored)`, 'good');
    }
  }

  function update(dt, state) {
    window.__originDistCache = state.originDist;
    const player = playerCtrl.player;
    syncViewmodel(player);

    if (fireCooldown > 0) fireCooldown = Math.max(0, fireCooldown - dt);
    if (muzzleLight.intensity > 0) muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 32);

    // Reload timer
    if (reloadState) {
      if (reloadState.slotIdx !== player.activeSlot) {
        reloadState = null;
      } else {
        reloadState.remaining -= dt;
        if (reloadState.remaining <= 0) {
          const slot = player.hotbar[reloadState.slotIdx];
          const def = ITEM_DEFS[reloadState.defId];
          if (slot && def) {
            const needed = def.magSize - slot.mag;
            const avail = player.ammo[def.ammoType] || 0;
            const loaded = Math.min(needed, avail);
            slot.mag += loaded;
            player.ammo[def.ammoType] -= loaded;
            sound.playReload();
          }
          reloadState = null;
        }
      }
    }

    // ADS FOV & Viewmodel animation
    const targetFov = isAiming && !player.carriedItem ? 54 : 74;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 14);
      camera.updateProjectionMatrix();
    }

    if (swingAnim > 0) swingAnim = Math.max(0, swingAnim - dt * 4.5);
    if (recoilOffset > 0) recoilOffset = Math.max(0, recoilOffset - dt * 0.6);

    const speedH = Math.hypot(player.vx, player.vDist);
    bobPhase += dt * (player.grounded ? 6.5 + speedH * 0.4 : 2.0);
    const targetX = isAiming ? 0.0 : 0.32;
    const targetY = (isAiming ? -0.2 : -0.28) + Math.sin(bobPhase) * 0.012 - (reloadState ? 0.16 : 0);
    const targetZ = -0.52 + recoilOffset;

    viewmodelGroup.position.x += (targetX - viewmodelGroup.position.x) * Math.min(1, dt * 16);
    viewmodelGroup.position.y += (targetY - viewmodelGroup.position.y) * Math.min(1, dt * 16);
    viewmodelGroup.position.z = targetZ;

    viewmodelGroup.rotation.x = -Math.sin(swingAnim * Math.PI) * 1.15 + recoilOffset * 2.2 - (reloadState ? 0.4 : 0);
    viewmodelGroup.rotation.z = Math.sin(swingAnim * Math.PI) * 0.55;

    // Update Tracers & Spark Particles
    for (let i = tracers.length - 1; i >= 0; i--) {
      const t = tracers[i];
      t.age += dt;
      if (t.age >= t.maxAge) {
        scene.remove(t.line);
        if (!t.isParticle) t.geo.dispose();
        t.mat.dispose();
        tracers.splice(i, 1);
        continue;
      }
      if (t.isParticle) {
        t.vy -= 14 * dt;
        t.line.position.x += t.vx * dt;
        t.line.position.y += t.vy * dt;
        t.line.position.z += t.vz * dt;
      } else {
        t.mat.opacity = 1 - t.age / t.maxAge;
      }
    }

    // Update Throwables
    for (let i = throwables.length - 1; i >= 0; i--) {
      const th = throwables[i];
      th.fuse -= dt;
      th.x += th.vx * dt;
      th.dist += th.vDist * dt;
      th.vy -= 21 * dt;
      th.y += th.vy * dt;
      th.mesh.position.set(th.x, Math.max(0.08, th.y), toSceneZ(th.dist, state.originDist));
      th.mesh.rotation.x += dt * 7;

      const hitGround = th.y <= 0.1;
      if (hitGround) {
        th.y = 0.1;
        th.vy = 0;
        th.vx *= 0.4;
        th.vDist *= 0.4;
      }

      if (th.fuse <= 0 || (th.impactDetonate && hitGround)) {
        throwables.splice(i, 1);
        detonateThrowable(th, state);
      }
    }

    // Update Fire Zones
    for (let i = fireZones.length - 1; i >= 0; i--) {
      const fz = fireZones[i];
      fz.remaining -= dt;
      if (fz.remaining <= 0) {
        scene.remove(fz.mesh);
        fz.mesh.geometry.dispose();
        fz.mesh.material.dispose();
        fireZones.splice(i, 1);
        continue;
      }
      fz.mesh.material.opacity = 0.35 + Math.sin(state.elapsed * 16 + i) * 0.15;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        if (Math.hypot(e.x - fz.x, e.dist - fz.dist) <= fz.radius) {
          e.burnTimer = Math.max(e.burnTimer || 0, 3.5);
          e.burnByAlchemist = state.classDef?.id === 'alchemist';
        }
      }
    }
  }

  function recenter(state) {
    for (const th of throwables) {
      th.mesh.position.z = toSceneZ(th.dist, state.originDist);
    }
    for (const fz of fireZones) {
      fz.mesh.position.z = toSceneZ(fz.dist, state.originDist);
    }
  }

  function reset() {
    reloadState = null;
    fireCooldown = 0;
    swingAnim = 0;
    recoilOffset = 0;
    isAiming = false;
    currentVmDefId = null;
    for (const t of tracers) {
      scene.remove(t.line);
      t.mat.dispose();
    }
    tracers.length = 0;
    for (const th of throwables) scene.remove(th.mesh);
    throwables.length = 0;
    for (const fz of fireZones) scene.remove(fz.mesh);
    fireZones.length = 0;
  }

  return {
    get isAiming() {
      return isAiming;
    },
    get reloadProgress() {
      return reloadState ? 1 - reloadState.remaining / reloadState.duration : null;
    },
    setAiming(v) {
      isAiming = !!v;
    },
    onSlotChanged() {
      reloadState = null;
    },
    startReload,
    tryUseActiveItem,
    fireTurretShot,
    spawnTracer,
    spawnSparkBurst,
    update,
    recenter,
    reset,
  };
}
