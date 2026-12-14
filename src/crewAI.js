import * as THREE from 'three';
import { SHOP_CATALOG, getTrainDeckHeightAtLocal, toSceneZ } from './config.js';
import { sound } from './audio.js';

export function createCrewManager(scene, matLib, trainSys, itemMgr, playerCtrl) {
  const { mats } = matLib;
  const crew = [];
  let stance = 'HOLD_TRAIN'; // 'HOLD_TRAIN' | 'FOLLOW'
  let nextCrewId = 1;

  function buildCrewMesh(role) {
    const g = new THREE.Group();
    const isEng = role === 'engineer';
    const coatMat = isEng ? mats.brassTarnished : mats.brickVictorian;

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.44, 6, 14), coatMat);
    torso.position.y = 1.05;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 14), mats.timberLight);
    head.position.y = 1.7;
    g.add(head);

    // Goggles / Garrison Helmet
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.2, 18),
      isEng ? mats.brassBright : mats.ironRiveted
    );
    hat.position.y = 1.9;
    g.add(hat);

    const visor = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 4, 8), mats.aetherGlow);
    visor.rotation.z = Math.PI / 2;
    visor.position.set(0, 1.72, -0.18);
    g.add(visor);

    const limbs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.42, 6, 10), mats.ironDark);
      leg.position.set(side * 0.16, 0.32, 0);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.4, 6, 10), coatMat);
      arm.position.set(side * 0.38, 1.08, side === 1 ? -0.16 : 0);
      if (side === 1) {
        arm.rotation.x = Math.PI / 2.3;
        const gun = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.035, isEng ? 0.52 : 0.88, 12),
          mats.ironDark
        );
        gun.position.set(0, -0.4, -0.05);
        arm.add(gun);
      }
      g.add(arm);
      limbs.push(arm);
    }

    g.traverse((c) => {
      if (c.isMesh) c.castShadow = true;
    });

    return { g, limbs };
  }

  function hireCrew(roleId, x, dist, state) {
    if (crew.length >= 2) return null;
    const spec = SHOP_CATALOG.mercenaries.find((m) => m.id === roleId) || SHOP_CATALOG.mercenaries[0];
    const idx = crew.length;
    const { g, limbs } = buildCrewMesh(roleId);

    const member = {
      id: nextCrewId++,
      role: roleId,
      name: spec.name,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      damage: spec.damage,
      fireRate: spec.fireRate,
      range: spec.range,
      alive: true,
      x,
      y: 0.2,
      dist,
      onTrain: false,
      deckSlotX: idx === 0 ? -0.95 : 0.95,
      deckSlotZ: idx === 0 ? 5.6 : 13.6,
      fireCooldown: 0,
      repairTimer: 0,
      mannedTurret: null,
      walkPhase: 0,
      group: g,
      limbs,
    };

    // Place straight aboard train if holding train
    if (stance === 'HOLD_TRAIN') {
      member.x = member.deckSlotX;
      member.y = 1.25;
      member.dist = state.train.dist - member.deckSlotZ;
      member.onTrain = true;
    }

    g.position.set(member.x, member.y, toSceneZ(member.dist, state.originDist));
    scene.add(g);
    crew.push(member);
    return member;
  }

  function damageCrew(member, amount, state) {
    if (!member || !member.alive) return;
    member.hp = Math.max(0, member.hp - amount);
    if (member.hp <= 0) {
      member.alive = false;
      if (member.mannedTurret) {
        member.mannedTurret.mountedBy = null;
        member.mannedTurret = null;
      }
      member.group.rotation.x = Math.PI / 2;
      state.notify(`${member.name} is incapacitated! Revive at Mercenary Barracks.`, 'danger');
    }
  }

  function reviveAndHealAll(state) {
    let count = 0;
    for (const c of crew) {
      if (!c.alive || c.hp < c.maxHp) {
        c.alive = true;
        c.hp = c.maxHp;
        c.group.rotation.x = 0;
        if (stance === 'HOLD_TRAIN') {
          c.x = c.deckSlotX;
          c.y = 1.25;
          c.dist = state.train.dist - c.deckSlotZ;
          c.onTrain = true;
        }
        count++;
      }
    }
    return count;
  }

  function toggleStance(state) {
    stance = stance === 'HOLD_TRAIN' ? 'FOLLOW' : 'HOLD_TRAIN';
    for (const c of crew) {
      if (stance === 'FOLLOW' && c.mannedTurret) {
        c.mannedTurret.mountedBy = null;
        c.mannedTurret = null;
      }
    }
    state.notify(
      stance === 'HOLD_TRAIN' ? 'AI Crew Command: HOLD POSITION ON TRAIN' : 'AI Crew Command: FOLLOW & DEFEND',
      'info'
    );
    return stance;
  }

  function rallyToTrain(state) {
    stance = 'HOLD_TRAIN';
    for (const c of crew) {
      if (!c.alive) continue;
      if (Math.hypot(c.x, c.dist - state.train.dist) < 42) {
        c.x = c.deckSlotX;
        c.y = 1.25;
        c.dist = state.train.dist - c.deckSlotZ;
        c.onTrain = true;
      }
    }
  }

  function update(dt, state) {
    const train = state.train;
    const player = playerCtrl.player;

    for (let i = 0; i < crew.length; i++) {
      const c = crew[i];
      if (!c.alive) {
        if (c.onTrain) c.dist += train.frameDeltaDist;
        c.group.position.set(c.x, c.y + 0.25, toSceneZ(c.dist, state.originDist));
        continue;
      }

      if (c.fireCooldown > 0) c.fireCooldown = Math.max(0, c.fireCooldown - dt);

      // Carry train motion
      if (c.onTrain) {
        c.dist += train.frameDeltaDist;
      }

      // Steam Engineer passively repairs damaged welded armor/turrets
      if (c.role === 'engineer') {
        c.repairTimer += dt;
        if (c.repairTimer >= 2.0) {
          c.repairTimer = 0;
          for (const w of itemMgr.weldedItems) {
            if (w.durability < w.maxDurability) {
              w.durability = Math.min(w.maxDurability, w.durability + 15);
              break;
            }
          }
        }
      }

      // Determine desired anchor position
      if (stance === 'HOLD_TRAIN') {
        // Seek unmanned welded Gatling Turret if available
        if (!c.mannedTurret || !c.mannedTurret.isWelded || c.mannedTurret.durability <= 0) {
          c.mannedTurret = null;
          const freeTurret = itemMgr.weldedItems.find(
            (w) => w.isWelded && w.defId === 'gatling_turret' && !w.mountedBy
          );
          if (freeTurret) {
            freeTurret.mountedBy = `crew_${c.id}`;
            c.mannedTurret = freeTurret;
          }
        }

        if (c.mannedTurret) {
          c.x = c.mannedTurret.localX;
          c.y = c.mannedTurret.localY;
          c.dist = train.dist - c.mannedTurret.localZ - 0.55;
          c.onTrain = true;
        } else {
          const targetX = c.deckSlotX;
          const targetDist = train.dist - c.deckSlotZ;
          const dx = targetX - c.x;
          const dd = targetDist - c.dist;
          const d = Math.hypot(dx, dd);
          if (d > 26 && Math.abs(train.speed) > 10) {
            // Board instantaneously if train sped away while far behind
            c.x = targetX;
            c.y = 1.25;
            c.dist = targetDist;
            c.onTrain = true;
          } else if (d > 0.35) {
            const spd = Math.max(7.8, Math.abs(train.speed) + 4);
            c.x += (dx / d) * spd * dt;
            c.dist += (dd / d) * spd * dt;
            c.walkPhase += dt * 10;
          }
        }
      } else {
        // FOLLOW stance: stay ~3.2m behind/flanking player
        const offsetAngle = i === 0 ? -2.3 : 2.3;
        const targetX = player.x + Math.sin(player.yaw + offsetAngle) * 2.8;
        const targetDist = player.dist - Math.cos(player.yaw + offsetAngle) * 2.8;
        const dx = targetX - c.x;
        const dd = targetDist - c.dist;
        const d = Math.hypot(dx, dd);
        if (d > 1.0) {
          const spd = d > 12 ? 12 : 7.4;
          c.x += (dx / d) * spd * dt;
          c.dist += (dd / d) * spd * dt;
          c.walkPhase += dt * 9;
        }
      }

      // Snap Y to train deck or ground
      const lz = train.dist - c.dist;
      const deckY = getTrainDeckHeightAtLocal(c.x, lz);
      if (deckY !== null) {
        c.y = deckY;
        c.onTrain = true;
      } else {
        c.y = 0;
        c.onTrain = false;
      }

      // Acquire & fire at nearest enemy
      let nearest = null;
      const effectiveRange = c.mannedTurret ? 72 : c.range;
      let bestD = effectiveRange;
      for (const e of state.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - c.x, e.dist - c.dist);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }

      if (nearest) {
        const dx = nearest.x - c.x;
        const dz = toSceneZ(nearest.dist, state.originDist) - toSceneZ(c.dist, state.originDist);
        const aimYaw = Math.atan2(-dx, -dz);
        c.group.rotation.y = aimYaw;

        if (c.mannedTurret) {
          const swivel = c.mannedTurret.mesh.getObjectByName('turretSwivel');
          if (swivel) swivel.rotation.y = aimYaw - (c.mannedTurret.rotY || 0);
        }

        if (c.fireCooldown <= 0) {
          c.fireCooldown = c.mannedTurret ? 0.16 : c.fireRate;
          const dmg = c.mannedTurret ? 30 : c.damage;
          const origin = { x: c.x, y: c.y + 1.35, dist: c.dist };
          const target = { x: nearest.x, y: nearest.y + 1.1, dist: nearest.dist };
          state.spawnTracer(origin, target, c.mannedTurret ? 0xffbb44 : 0xffe48c);
          state.damageEnemy(nearest, dmg, false, 'crew');
          const gain = sound.gainByDistance(c.x, c.dist, player.x, player.dist, 75);
          sound.playGunshot(c.mannedTurret ? 'gatling' : 'rifle', gain * 0.65);
        }
      }

      for (let li = 0; li < Math.min(2, c.limbs.length); li++) {
        c.limbs[li].rotation.x = Math.sin(c.walkPhase + li * Math.PI) * 0.35;
      }

      c.group.position.set(c.x, c.y, toSceneZ(c.dist, state.originDist));
    }
  }

  function recenter(state) {
    for (const c of crew) {
      c.group.position.z = toSceneZ(c.dist, state.originDist);
    }
  }

  function clearAll() {
    for (const c of crew) scene.remove(c.group);
    crew.length = 0;
    stance = 'HOLD_TRAIN';
  }

  return {
    crew,
    get stance() {
      return stance;
    },
    hireCrew,
    damageCrew,
    reviveAndHealAll,
    toggleStance,
    rallyToTrain,
    update,
    recenter,
    clearAll,
  };
}
