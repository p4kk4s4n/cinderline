import * as THREE from 'three';
import {
  HOTBAR_SIZE,
  ITEM_DEFS,
  TRAIN_BOUNDS,
  getTrainDeckHeightAtLocal,
  toSceneZ,
} from './config.js';
import { createItemMesh } from './items.js';
import { sound } from './audio.js';

export function createPlayerController(scene, camera, domElement, matLib, trainSys, itemMgr, worldMgr) {
  const player = {
    x: 0,
    y: 1.25,
    dist: 12.2, // Inside cab looking forward at controls & tracks
    vx: 0,
    vy: 0,
    vDist: 0,
    yaw: 0,
    pitch: -0.14,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    crouching: false,
    grounded: true,
    onTrain: true,
    alive: true,
    headlampOn: false,
    bleedTimer: 0,
    burnTimer: 0,
    healCooldown: 0,
    carriedItem: null, // { defId, def, dur }
    carryRotY: 0,
    mountedTurret: null,
    hotbar: new Array(HOTBAR_SIZE).fill(null),
    activeSlot: 0,
    ammo: { pistol: 0, rifle: 0, shell: 0 },
    upgrades: { rifling: 0, quickloader: 0, honed_edge: 0 },
    hoveredTarget: null,
    hoveredEnemy: null,
    crankHold: false,
  };

  const keys = new Set();
  let mouseDownLeft = false;
  let mouseDownRight = false;
  let chipCooldown = 0;
  let touchFwd = 0;
  let touchStrafe = 0;
  let touchSprint = false;
  let touchJump = false;
  let touchFire = false;

  // Player Headlamp / Lantern PointLight + SpotLight
  const headlamp = new THREE.SpotLight(0xffe1a0, 0, 48, Math.PI / 4.2, 0.5, 1.2);
  const headlampTarget = new THREE.Object3D();
  headlampTarget.position.set(0, -0.3, -15);
  camera.add(headlamp);
  camera.add(headlampTarget);
  headlamp.target = headlampTarget;

  const heldLanternLight = new THREE.PointLight(0xff9b38, 0, 18, 1.6);
  camera.add(heldLanternLight);

  // 3D Carry Holder attached to camera bottom-right
  const carryHolder = new THREE.Group();
  carryHolder.position.set(0.45, -0.42, -0.82);
  camera.add(carryHolder);
  let carryMeshDef = null;

  function syncCarryVisual() {
    const defId = player.carriedItem?.defId || null;
    if (carryMeshDef === defId) return;
    while (carryHolder.children.length > 0) {
      carryHolder.remove(carryHolder.children[0]);
    }
    carryMeshDef = defId;
    if (defId) {
      const m = createItemMesh(defId, matLib);
      m.scale.setScalar(0.55);
      m.traverse((c) => {
        if (c.isMesh) c.castShadow = false;
      });
      carryHolder.add(m);
    }
  }

  function giveHotbarItem(defId, extra = {}) {
    const def = ITEM_DEFS[defId];
    if (!def) return false;

    // Stackable consumables/throwables
    if (def.category === 'consumable' || def.category === 'throwable') {
      for (const slot of player.hotbar) {
        if (slot && slot.defId === defId) {
          slot.count = (slot.count || 1) + (extra.count || 1);
          return true;
        }
      }
    }

    const emptyIdx = player.hotbar.findIndex((s) => s === null);
    if (emptyIdx !== -1) {
      player.hotbar[emptyIdx] = {
        defId,
        count: extra.count || 1,
        mag: def.magSize !== undefined ? (extra.mag ?? def.magSize) : undefined,
      };
      return true;
    }

    // Fallback to sack if small
    if (itemMgr.addToSack(defId, extra)) return true;
    return false;
  }

  function initForClass(clsDef) {
    player.x = 0;
    player.y = 1.25;
    player.dist = 12.2;
    player.vx = 0;
    player.vy = 0;
    player.vDist = 0;
    player.yaw = 0;
    player.pitch = -0.14;
    player.maxHp = clsDef.maxHp;
    player.hp = clsDef.maxHp;
    player.stamina = 100;
    player.crouching = false;
    player.grounded = true;
    player.onTrain = true;
    player.alive = true;
    player.headlampOn = !!clsDef.hasHeadlamp;
    player.bleedTimer = 0;
    player.burnTimer = 0;
    player.healCooldown = 0;
    player.carriedItem = null;
    player.carryRotY = 0;
    player.mountedTurret = null;
    player.hotbar = new Array(HOTBAR_SIZE).fill(null);
    player.activeSlot = 0;
    player.ammo = { ...clsDef.startingAmmo };
    player.upgrades = { rifling: 0, quickloader: 0, honed_edge: 0 };
    player.hoveredTarget = null;
    player.hoveredEnemy = null;

    for (const item of clsDef.startingHotbar) {
      giveHotbarItem(item.defId, item);
    }
    for (const sItem of clsDef.startingSack) {
      itemMgr.addToSack(sItem.defId, sItem);
    }
    syncCarryVisual();
  }

  function damagePlayer(amount, sourceType = 'physical', state) {
    if (!player.alive) return;
    if (sourceType === 'fire' && state.classDef?.fireImmune) return;
    if (sourceType === 'bleed' && state.classDef?.bleedImmune) return;

    player.hp = Math.max(0, player.hp - amount);
    state.triggerDamageFlash?.();
    if (player.hp <= 0) {
      player.alive = false;
      player.mountedTurret = null;
      state.onPlayerDeath?.();
    }
  }

  function healPlayer(amount, state) {
    if (!player.alive) return 0;
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + amount);
    player.bleedTimer = 0;
    return player.hp - before;
  }

  function dropCarriedItem(tossSpeed = 4.5, state) {
    if (!player.carriedItem) return false;
    const fwdX = -Math.sin(player.yaw);
    const fwdDist = Math.cos(player.yaw);
    const dropX = player.x + fwdX * 0.9;
    const dropDist = player.dist + fwdDist * 0.9;
    const item = itemMgr.spawnWorldItem(
      player.carriedItem.defId,
      dropX,
      player.y + 0.9,
      dropDist,
      {
        vx: fwdX * tossSpeed,
        vy: 1.6,
        vDist: fwdDist * tossSpeed,
        rotY: player.carryRotY,
        onTrain: player.onTrain,
      },
      state
    );
    if (item) {
      item.droppedBy = state.net?.playerId || null;
      if (player.carriedItem.durability) {
        item.durability = player.carriedItem.durability;
      }
    }
    player.carriedItem = null;
    syncCarryVisual();
    return true;
  }

  function stokeCarriedOrSackFuel(state) {
    const fuelMult = state.classDef?.fuelYieldMult || 1.0;

    if (player.carriedItem && player.carriedItem.def.fuel > 0) {
      const gained = Math.round(player.carriedItem.def.fuel * fuelMult);
      trainSys.addFuel(gained);
      state.notify(`Stoked ${player.carriedItem.def.name} (+${gained}% Boiler Fuel)`, 'good');
      player.carriedItem = null;
      syncCarryVisual();
      return true;
    }

    // Pull highest-fuel item from Sack if empty-handed
    const idx = itemMgr.sack.findIndex((s) => ITEM_DEFS[s.defId]?.fuel > 0);
    if (idx !== -1) {
      const pulled = itemMgr.removeFromSack(idx);
      const def = ITEM_DEFS[pulled.defId];
      const gained = Math.round(def.fuel * fuelMult);
      trainSys.addFuel(gained);
      state.notify(`Stoked ${def.name} from Sack (+${gained}% Fuel)`, 'good');
      return true;
    }

    state.notify('Need Coal, Timber, Scrap, or a Corpse to stoke Firebox!', 'warn');
    return false;
  }

  function raycastTarget(state) {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 5.2;

    // 1. Train cab controls
    const cabHits = raycaster.intersectObjects(trainSys.train.interactables, true);
    if (cabHits.length) {
      let obj = cabHits[0].object;
      while (obj && !obj.userData.interactable) obj = obj.parent;
      if (obj?.userData.interactable) {
        return { kind: 'cab', data: obj.userData.interactable, distance: cabHits[0].distance };
      }
    }

    // 2. Outpost / Finale interactables
    if (worldMgr.activeInteractables.length) {
      const wpHits = raycaster.intersectObjects(worldMgr.activeInteractables, true);
      if (wpHits.length) {
        let obj = wpHits[0].object;
        while (obj && !obj.userData.interactable) obj = obj.parent;
        if (obj?.userData.interactable) {
          return { kind: 'world_interactable', data: obj.userData.interactable, distance: wpHits[0].distance };
        }
      }
    }

    // 3. World & Welded Items
    const itemMeshes = itemMgr.worldItems.map((i) => i.mesh);
    if (itemMeshes.length) {
      const iHits = raycaster.intersectObjects(itemMeshes, true);
      if (iHits.length) {
        let obj = iHits[0].object;
        while (obj && obj.userData.worldItemId === undefined) obj = obj.parent;
        const item = obj ? itemMgr.getItemById(obj.userData.worldItemId) : null;
        if (item) {
          return { kind: 'item', item, distance: iHits[0].distance };
        }
      }
    }

    // 4. Breakable Ore Veins
    const oreMeshes = worldMgr.activeOreNodes.map((n) => n.mesh);
    if (oreMeshes.length) {
      const oHits = raycaster.intersectObjects(oreMeshes, true);
      if (oHits.length) {
        let obj = oHits[0].object;
        while (obj && !obj.userData.oreNode) obj = obj.parent;
        if (obj?.userData.oreNode) {
          return { kind: 'ore', node: obj.userData.oreNode, distance: oHits[0].distance };
        }
      }
    }

    // 5. Proximity fallback for loose floor/deck drops at player's feet
    let closestItem = null;
    let closestDist = 1.85;
    for (const item of itemMgr.worldItems) {
      if (item.isWelded) continue;
      if (Math.abs(item.y - player.y) > 1.35) continue;
      const d = Math.hypot(item.x - player.x, item.dist - player.dist);
      if (d < closestDist) {
        closestDist = d;
        closestItem = item;
      }
    }
    if (closestItem) {
      return { kind: 'item', item: closestItem, distance: closestDist };
    }

    return null;
  }

  function raycastHoveredEnemy(state) {
    if (!state.enemies || !state.enemies.length) return null;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
    raycaster.far = 45;
    const meshes = [];
    for (const e of state.enemies) {
      if (e.alive && e.group) meshes.push(e.group);
    }
    if (!meshes.length) return null;
    const hits = raycaster.intersectObjects(meshes, true);
    if (!hits.length) return null;
    let obj = hits[0].object;
    while (obj && !obj.userData.enemyRef) obj = obj.parent;
    return obj?.userData.enemyRef || null;
  }

  function handleInteract(state, isSecondary = false) {
    if (!player.alive || state.modalOpen) return;

    // Dismount Gatling Turret
    if (player.mountedTurret) {
      player.mountedTurret.mountedBy = null;
      player.mountedTurret = null;
      state.notify('Dismounted Gatling Turret', 'info');
      return;
    }

    // Revive nearby downed co-op teammate
    const downedMate = state.net?.findNearbyDownedTeammate(player);
    if (downedMate) {
      state.net.reviveTeammate(downedMate, state);
      return;
    }

    const hit = player.hoveredTarget;
    if (!hit) return;

    if (hit.kind === 'cab') {
      const act = hit.data.id;
      if (act === 'throttle') {
        const delta = isSecondary ? -1 : 1;
        if (state.net?.isMultiplayer && !state.net.isHost) {
          state.net.sendClientAction('throttle', { delta });
        }
        trainSys.adjustThrottle(delta);
      } else if (act === 'brake') {
        if (state.net?.isMultiplayer && !state.net.isHost) {
          state.net.sendClientAction('brake');
        }
        const engaged = trainSys.toggleBrake();
        state.notify(engaged ? 'Air-Brake LOCKED' : 'Air-Brake RELEASED', engaged ? 'warn' : 'good');
      } else if (act === 'whistle') {
        if (state.net?.isMultiplayer && !state.net.isHost) {
          state.net.sendClientAction('whistle');
        }
        trainSys.blowWhistle(state);
        state.rallyCrewToTrain?.();
        state.notify('Steam Whistle blown — Crew boarding!', 'info');
      } else if (act === 'firebox') {
        const stoked = stokeCarriedOrSackFuel(state);
        if (stoked && state.net?.isMultiplayer && !state.net.isHost) {
          state.net.sendClientAction('stoke', { fuel: trainSys.train.boilerFuel });
        }
      }
      return;
    }

    if (hit.kind === 'world_interactable') {
      const data = hit.data;
      if (data.type === 'smelter') {
        state.economy.openSmelterModal(data, state);
      } else if (data.type === 'shop_quartermaster') {
        state.economy.openShopModal('quartermaster', data, state);
      } else if (data.type === 'shop_gunsmith') {
        state.economy.openShopModal('gunsmith', data, state);
      } else if (data.type === 'shop_barracks') {
        state.economy.openBarracksModal(data, state);
      } else if (data.type === 'loot_container') {
        worldMgr.openLootContainer(data, state);
      } else if (data.type === 'finale_winch') {
        state.triggerFinaleWinch?.();
      }
      return;
    }

    if (hit.kind === 'ore') {
      if (chipCooldown <= 0 && !hit.node.broken) {
        chipCooldown = 0.42;
        const minerBonus = state.classDef?.id === 'miner';
        const chipDmg = minerBonus ? 34 : 24;
        worldMgr.damageOreNode(hit.node, chipDmg, state, { minerBonus });
        state.ui?.triggerHitmarker(false);
      }
      return;
    }

    if (hit.kind === 'item') {
      const item = hit.item;
      if (item.isWelded && item.defId === 'gatling_turret' && !item.mountedBy) {
        player.mountedTurret = item;
        item.mountedBy = 'player';
        state.notify('Mounted Gatling Turret! [LMB] Fire • [E] Dismount', 'good');
        return;
      }

      if (!item.isWelded) {
        // Ammo boxes auto-apply on pickup
        if (item.def.category === 'ammo') {
          player.ammo[item.def.ammoType] = (player.ammo[item.def.ammoType] || 0) + item.def.ammoAmount;
          itemMgr.removeWorldItem(item);
          sound.playReload();
          state.notify(`+${item.def.ammoAmount} ${item.def.ammoType.toUpperCase()} Ammo`, 'good');
          return;
        }
        // Weapons try hotbar first
        if (item.def.category === 'weapon') {
          if (giveHotbarItem(item.defId)) {
            itemMgr.removeWorldItem(item);
            sound.playReload();
            state.notify(`Equipped ${item.def.name}`, 'good');
            return;
          }
        }
        // Otherwise pick up into physical carry hands
        if (!player.carriedItem) {
          player.carriedItem = { defId: item.defId, def: item.def, durability: item.durability };
          player.carryRotY = item.rotY || 0;
          itemMgr.removeWorldItem(item);
          syncCarryVisual();
          sound.playThrottleClick();
        } else {
          state.notify('Hands full! Drop [G], Stow [X], or Weld [R] first.', 'warn');
        }
      }
    }
  }

  function handleWeldOrReload(state) {
    if (!player.alive || state.modalOpen) return;

    // 1. Carrying a weldable item -> Weld onto train
    if (player.carriedItem) {
      if (!player.carriedItem.def.weldable) {
        state.notify(`${player.carriedItem.def.name} cannot be welded.`, 'warn');
        return;
      }
      const placement = itemMgr.computeWeldPlacement(player, camera, player.carriedItem.defId, player.carryRotY);
      if (!placement) {
        state.notify('Aim closer at the train deck, cab wall, or rails to weld!', 'warn');
        return;
      }
      const spawned = itemMgr.spawnWeldedOnTrain(
        player.carriedItem.defId,
        placement.lx,
        placement.ly,
        placement.lz,
        placement.rotY,
        state
      );
      if (spawned && player.carriedItem.durability) {
        spawned.durability = Math.min(spawned.maxDurability, player.carriedItem.durability);
      }
      if (spawned && state.net?.isMultiplayer) {
        state.net.syncWorldEvent('item_welded', {
          defId: spawned.defId,
          lx: placement.lx,
          ly: placement.ly,
          lz: placement.lz,
          rotY: placement.rotY,
        });
      }
      player.carriedItem = null;
      syncCarryVisual();
      state.notify(`Welded ${spawned.def.name} onto the train!`, 'good');
      return;
    }

    // 2. Empty-handed looking at a welded item -> Unweld back to carry
    if (player.hoveredTarget?.kind === 'item' && player.hoveredTarget.item.isWelded) {
      const wItem = player.hoveredTarget.item;
      if (wItem.mountedBy) return;
      itemMgr.unweldItem(wItem, state);
      player.carriedItem = { defId: wItem.defId, def: wItem.def, durability: wItem.durability };
      player.carryRotY = wItem.rotY || 0;
      itemMgr.removeWorldItem(wItem);
      syncCarryVisual();
      state.notify(`Unwelded ${wItem.def.name}`, 'info');
      return;
    }

    // 3. Otherwise trigger manual firearm reload
    state.combat?.startReload(state);
  }

  function handleStowSack(state) {
    if (!player.alive || state.modalOpen) return;
    if (player.carriedItem) {
      if (player.carriedItem.def.size !== 'small') {
        state.notify(`${player.carriedItem.def.name} is too large for your Sack — carry or weld it!`, 'warn');
        return;
      }
      if (itemMgr.addToSack(player.carriedItem.defId)) {
        state.notify(`Stowed ${player.carriedItem.def.name} in Sack`, 'info');
        player.carriedItem = null;
        syncCarryVisual();
      } else {
        state.notify('Sack is full (10/10 slots)!', 'warn');
      }
      return;
    }

    // F key quick-stow looked-at small world item
    const hit = player.hoveredTarget;
    if (hit?.kind === 'item' && !hit.item.isWelded) {
      const item = hit.item;
      if (item.def.size !== 'small') {
        state.notify(`${item.def.name} is too large for the Sack — press [E] to carry!`, 'warn');
        return;
      }
      if (itemMgr.addToSack(item.defId)) {
        itemMgr.removeWorldItem(item);
        sound.playThrottleClick();
        state.notify(`Stowed ${item.def.name} (${itemMgr.sack.length}/10)`, 'info');
      } else {
        state.notify('Sack is full (10/10)!', 'warn');
      }
    }
  }

  function resolvePlayerCollisions(state, prevX, prevDist) {
    const r = 0.36;
    const train = trainSys.train;
    const lz = train.dist - player.dist;

    // 1. Train boiler & cab bulkheads when near train
    if (Math.abs(player.x) < 2.5 && lz > -9.5 && lz < 20.5) {
      // Boiler obstacle (cannot walk through engine cylinder)
      const b = TRAIN_BOUNDS.boiler;
      if (player.y < b.maxY && player.y + 1.6 > b.minY) {
        if (player.x > b.minX - r && player.x < b.maxX + r && lz > b.minZ - r && lz < b.maxZ + r) {
          player.x = prevX;
          player.dist = prevDist;
        }
      }

      // Cab front bulkhead
      if (lz > -2.2 - r && lz < -1.78 + r && Math.abs(player.x) < 1.7 && player.y < 3.7) {
        player.dist = prevDist;
      }

      // Cab side walls (open doorways at localZ -0.55 .. +1.05)
      if ((lz >= -2.0 && lz <= -0.6) || (lz >= 1.1 && lz <= 2.2)) {
        const inCabX = Math.abs(prevX) < 1.48;
        if (inCabX && Math.abs(player.x) > 1.48 - r && player.y >= 1.1 && player.y < 3.6) {
          player.x = prevX;
        } else if (!inCabX && Math.abs(player.x) < 1.75 + r && Math.abs(player.x) > 1.35 && player.y >= 1.1 && player.y < 3.6) {
          player.x = prevX;
        }
      }
    }

    // 2. Active World Building Colliders (Towns, Outpost Pillars, Bastion Walls)
    for (const box of worldMgr.activeBuildingColliders) {
      if (player.y + 1.55 <= box.minY || player.y >= box.maxY) continue;
      if (
        player.x + r > box.minX &&
        player.x - r < box.maxX &&
        player.dist + r > box.minDist &&
        player.dist - r < box.maxDist
      ) {
        // Resolve along shallower axis
        const penX = Math.min(player.x + r - box.minX, box.maxX - (player.x - r));
        const penZ = Math.min(player.dist + r - box.minDist, box.maxDist - (player.dist - r));
        if (penX < penZ) {
          player.x = prevX;
        } else {
          player.dist = prevDist;
        }
      }
    }

    // Clamp lateral world boundary
    player.x = Math.max(-75, Math.min(75, player.x));
    player.dist = Math.max(-6, Math.min(80105, player.dist));
  }

  function update(dt, state) {
    if (!player.alive) return;

    const train = trainSys.train;
    if (player.healCooldown > 0) player.healCooldown = Math.max(0, player.healCooldown - dt);
    if (chipCooldown > 0) chipCooldown = Math.max(0, chipCooldown - dt);

    // Status effects (Bleed & Fire)
    if (player.bleedTimer > 0 && !state.classDef?.bleedImmune) {
      player.bleedTimer -= dt;
      damagePlayer(3.5 * dt, 'bleed', state);
    }
    if (player.burnTimer > 0 && !state.classDef?.fireImmune) {
      player.burnTimer -= dt;
      damagePlayer(7.0 * dt, 'fire', state);
    }

    // Mounted Turret lock
    if (player.mountedTurret) {
      if (!player.mountedTurret.isWelded || player.mountedTurret.durability <= 0) {
        player.mountedTurret = null;
      } else {
        const t = player.mountedTurret;
        player.x = t.localX;
        player.y = t.localY;
        player.dist = train.dist - t.localZ - 0.55;
        player.onTrain = true;
        player.grounded = true;
        player.vy = 0;

        const swivel = t.mesh.getObjectByName('turretSwivel');
        if (swivel) {
          swivel.rotation.y = player.yaw - (t.rotY || 0);
          swivel.rotation.x = Math.max(-0.4, Math.min(0.45, player.pitch));
        }

        if ((mouseDownLeft || touchFire) && !state.modalOpen && t.turretCooldown <= 0) {
          t.turretCooldown = 0.12;
          state.combat?.fireTurretShot(t, player.yaw, player.pitch, state);
        }
      }
    } else {
      // Train attachment carry-over
      if (player.onTrain) {
        player.dist += train.frameDeltaDist;
      }

      // Movement vector from WASD relative to yaw (yaw=0 looks down -Z which is +dist!)
      let fwd = 0;
      let strafe = 0;
      if (!state.modalOpen) {
        if (keys.has('KeyW')) fwd += 1;
        if (keys.has('KeyS')) fwd -= 1;
        if (keys.has('KeyD')) strafe += 1;
        if (keys.has('KeyA')) strafe -= 1;
        fwd += touchFwd;
        strafe += touchStrafe;
        if (keys.has('ArrowLeft')) player.yaw += 1.9 * dt;
        if (keys.has('ArrowRight')) player.yaw -= 1.9 * dt;
        if (keys.has('ArrowUp')) player.pitch = Math.min(1.38, player.pitch + 1.5 * dt);
        if (keys.has('ArrowDown')) player.pitch = Math.max(-1.38, player.pitch - 1.5 * dt);
      }

      const len = Math.hypot(fwd, strafe);
      if (len > 1) {
        fwd /= len;
        strafe /= len;
      }

      const wantsSprint =
        ((keys.has('ShiftLeft') || keys.has('ShiftRight')) && fwd > 0 && !player.crouching) ||
        (touchSprint && !player.crouching);
      let moveSpeed = 6.2;
      if (player.crouching) {
        moveSpeed = 3.5;
      } else if (wantsSprint && player.stamina > 3) {
        moveSpeed = 9.4;
        player.stamina = Math.max(0, player.stamina - 22 * dt);
      } else {
        player.stamina = Math.min(player.maxStamina, player.stamina + 16 * dt);
      }

      // Convert camera yaw into world (x, dist) axes
      const sinY = Math.sin(player.yaw);
      const cosY = Math.cos(player.yaw);
      const moveX = (-sinY * fwd + cosY * strafe) * moveSpeed;
      const moveDist = (cosY * fwd + sinY * strafe) * moveSpeed;

      const prevX = player.x;
      const prevDist = player.dist;

      player.x += (moveX + player.vx) * dt;
      player.dist += (moveDist + player.vDist) * dt;

      // Dampen airborne/knockback horizontal momentum
      player.vx *= Math.max(0, 1 - dt * 5.5);
      player.vDist *= Math.max(0, 1 - dt * 5.5);

      resolvePlayerCollisions(state, prevX, prevDist);

      // Jump
      if (!state.modalOpen && (keys.has('Space') || touchJump) && player.grounded) {
        player.vy = 7.6;
        player.grounded = false;
        if (player.onTrain && Math.abs(train.speed) > 2) {
          player.vDist += train.speed * 0.42;
        }
        player.onTrain = false;
      }

      // Gravity & deck/ground landing
      player.vy -= 21 * dt;
      player.y += player.vy * dt;

      const lz = train.dist - player.dist;
      const deckY = getTrainDeckHeightAtLocal(player.x, lz);
      if (deckY !== null && player.y <= deckY + 0.08 && player.vy <= 0 && player.y >= deckY - 0.85) {
        player.y = deckY;
        player.vy = 0;
        player.grounded = true;
        player.onTrain = true;
        player.vDist = 0;
      } else {
        // Also check 80km Finale viaduct floor over pit when bridge is lowered
        let groundFloor = 0;
        if (player.dist > 80019 && player.dist < 80049 && Math.abs(player.x) < 2.8 && !state.finale.bridgeLowered) {
          groundFloor = -4.5; // open chasm!
        }

        if (player.y <= groundFloor) {
          // Impact damage if leaping off high-speed train
          if (!player.grounded && Math.abs(player.vDist) > 24) {
            const impactDmg = Math.min(35, Math.round((Math.abs(player.vDist) - 20) * 0.8));
            damagePlayer(impactDmg, 'fall', state);
            state.notify('Hard landing off moving train!', 'warn');
          }
          player.y = groundFloor;
          player.vy = 0;
          player.grounded = true;
          player.onTrain = false;
          if (groundFloor < -2) {
            damagePlayer(999, 'fall', state);
          }
        } else {
          player.grounded = false;
          if (deckY === null) player.onTrain = false;
        }
      }
    }

    // Continuous crank holding at 80km Finale Winch
    player.crankHold =
      !state.modalOpen &&
      keys.has('KeyE') &&
      player.hoveredTarget?.data?.type === 'finale_winch';

    // Camera placement
    const eyeHeight = player.crouching ? 1.08 : 1.62;
    camera.position.set(player.x, player.y + eyeHeight, toSceneZ(player.dist, state.originDist));
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;

    // Headlamp & Carried/Equipped Lantern Light
    const headlampIntensity = player.headlampOn ? 4.8 : 0;
    headlamp.intensity += (headlampIntensity - headlamp.intensity) * Math.min(1, dt * 12);

    const activeItem = player.hotbar[player.activeSlot];
    const carryingLantern =
      player.carriedItem?.defId === 'brass_lantern' || player.carriedItem?.defId === 'oil_lantern';
    const holdingLantern =
      activeItem?.defId === 'brass_lantern' || activeItem?.defId === 'oil_lantern';
    heldLanternLight.intensity = carryingLantern || holdingLantern ? 3.2 : 0;

    // Raycast hover targets
    player.hoveredTarget = raycastTarget(state);
    player.hoveredEnemy = state.classDef?.hasWantedLedger ? raycastHoveredEnemy(state) : null;

    // Update weld ghost & carry visual
    syncCarryVisual();
    itemMgr.updateWeldGhost(state, player.carriedItem, player.carryRotY, camera);

    // Trigger continuous automatic fire / melee hold
    if ((mouseDownLeft || touchFire) && !state.modalOpen && !player.mountedTurret && !player.carriedItem) {
      state.combat?.tryUseActiveItem(state);
    }
  }

  function bindEvents(getState) {
    window.addEventListener('keydown', (e) => {
      keys.add(e.code);
      const state = getState();
      if (!state || !state.running) return;

      if (e.code === 'F9') {
        e.preventDefault();
        state.ui?.toggleDebugPanel();
        return;
      }

      if (e.code === 'Escape') {
        if (state.modalOpen) {
          state.ui?.closeAllModals();
        } else {
          state.ui?.togglePause();
        }
        return;
      }

      if (e.code === 'Tab') {
        e.preventDefault();
        if (player.alive) state.ui?.toggleSackModal();
        return;
      }

      if (state.modalOpen || state.paused || !player.alive) return;

      if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        player.crouching = !player.crouching;
      } else if (e.code === 'KeyE') {
        handleInteract(state, false);
      } else if (e.code === 'KeyQ') {
        if (player.hoveredTarget?.data?.id === 'throttle') {
          handleInteract(state, true);
        }
      } else if (e.code === 'KeyR') {
        handleWeldOrReload(state);
      } else if (e.code === 'KeyF') {
        handleStowSack(state);
      } else if (e.code === 'KeyX') {
        if (player.carriedItem) handleStowSack(state);
      } else if (e.code === 'KeyG') {
        dropCarriedItem(4.0, state);
      } else if (e.code === 'KeyL') {
        if (state.classDef?.hasHeadlamp) {
          player.headlampOn = !player.headlampOn;
          sound.playThrottleClick();
          state.notify(player.headlampOn ? 'Brass Headlamp ON' : 'Brass Headlamp OFF', 'info');
        }
      } else if (e.code === 'KeyV') {
        state.toggleCrewStance?.();
      } else if (e.code >= 'Digit1' && e.code <= 'Digit5') {
        const slot = parseInt(e.code.replace('Digit', ''), 10) - 1;
        player.activeSlot = slot;
        state.combat?.onSlotChanged();
      }
    });

    window.addEventListener('keyup', (e) => {
      keys.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      const state = getState();
      if (!state || !state.running || state.modalOpen || state.paused || !player.alive) return;
      if (document.pointerLockElement !== domElement && !mouseDownRight) return;
      const sens = state.combat?.isAiming ? 0.0014 : 0.0022;
      player.yaw -= e.movementX * sens;
      player.pitch = Math.max(-1.38, Math.min(1.38, player.pitch - e.movementY * sens));
    });

    domElement.addEventListener('mousedown', (e) => {
      sound.ensureInit();
      const state = getState();
      if (!state || !state.running || state.modalOpen || state.paused || !player.alive) return;

      if (document.pointerLockElement !== domElement) {
        try {
          const p = domElement.requestPointerLock?.();
          if (p && p.catch) p.catch(() => {});
        } catch {
          // Ignore pointer lock rejections in automated tests
        }
      }

      if (e.button === 0) {
        mouseDownLeft = true;
        if (player.carriedItem) {
          dropCarriedItem(7.5, state);
        } else if (!player.mountedTurret) {
          state.combat?.tryUseActiveItem(state, true);
        }
      } else if (e.button === 2) {
        mouseDownRight = true;
        if (player.carriedItem?.def.weldable) {
          player.carryRotY += Math.PI / 4;
          sound.playThrottleClick();
        } else {
          state.combat?.setAiming(true);
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      const state = getState();
      if (e.button === 0) mouseDownLeft = false;
      if (e.button === 2) {
        mouseDownRight = false;
        state?.combat?.setAiming(false);
      }
    });

    domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      const state = getState();
      if (!state || !state.running || state.modalOpen || state.paused) return;
      if (e.deltaY > 0) player.activeSlot = (player.activeSlot + 1) % HOTBAR_SIZE;
      else if (e.deltaY < 0) player.activeSlot = (player.activeSlot + HOTBAR_SIZE - 1) % HOTBAR_SIZE;
      state.combat?.onSlotChanged();
    });
  }

  return {
    player,
    initForClass,
    giveHotbarItem,
    damagePlayer,
    healPlayer,
    dropCarriedItem,
    stokeCarriedOrSackFuel,
    handleInteract,
    handleWeldOrReload,
    handleStowSack,
    setTouchMove(fwd, strafe, sprinting) {
      touchFwd = fwd;
      touchStrafe = strafe;
      touchSprint = !!sprinting;
    },
    addLookDelta(dx, dy) {
      const sens = 0.0046;
      player.yaw -= dx * sens;
      player.pitch = Math.max(-1.38, Math.min(1.38, player.pitch - dy * sens));
    },
    setTouchJump(held) {
      touchJump = !!held;
    },
    setTouchFire(held) {
      touchFire = !!held;
    },
    update,
    bindEvents,
  };
}
