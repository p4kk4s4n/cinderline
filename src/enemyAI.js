import * as THREE from 'three';
import {
  DAY_CYCLE_SECONDS,
  ENEMY_DEFS,
  getTrainDeckHeightAtLocal,
  toSceneZ,
} from './config.js';
import { sound } from './audio.js';

export function createEnemyManager(scene, matLib, itemMgr, trainSys, playerCtrl, worldMgr) {
  const { mats, glowTexture } = matLib;
  const enemies = [];
  let nextEnemyId = 1;
  let nightSpawnTimer = 0;

  // Blood Eclipse celestial moon visible at night
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xbfc7d6, fog: false })
  );
  scene.add(moonMesh);

  function buildEnemyMesh(def, enemyRef) {
    const g = new THREE.Group();
    const s = def.scale;
    const isStalker = def.id === 'stalker';
    const isJug = def.id === 'juggernaut';
    const isMarauder = def.id === 'marauder';

    const torsoMat = new THREE.MeshStandardMaterial({
      color: def.bodyColor,
      roughness: 0.78,
      metalness: isJug || isStalker ? 0.6 : 0.15,
    });

    let bodyMesh;
    let headMesh;
    const limbs = [];

    if (isStalker) {
      // Sculpted quadrupedal mechanical hound
      bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.85, 6, 14), mats.ironDark);
      bodyMesh.rotation.x = Math.PI / 2;
      bodyMesh.position.set(0, 0.78, 0);
      g.add(bodyMesh);

      headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), mats.brassTarnished);
      headMesh.scale.set(0.85, 0.8, 1.25);
      headMesh.position.set(0, 0.96, -0.82);
      g.add(headMesh);

      for (const [lx, lz] of [
        [-0.26, -0.45],
        [0.26, -0.45],
        [-0.26, 0.45],
        [0.26, 0.45],
      ]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.48, 4, 8), mats.ironRiveted);
        leg.position.set(lx, 0.34, lz);
        g.add(leg);
        limbs.push(leg);
      }
    } else {
      // Sculpted bipedal silhouettes (Ghoul, Marauder, Juggernaut)
      bodyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.32 * s, 0.46 * s, 6, 14), torsoMat);
      bodyMesh.position.set(0, 1.05 * s, 0);
      g.add(bodyMesh);

      headMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.22 * s, 16, 14),
        isMarauder ? mats.brassBright : isJug ? mats.ironRiveted : torsoMat
      );
      headMesh.position.set(0, 1.72 * s, 0);
      g.add(headMesh);

      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1 * s, 0.45 * s, 4, 10), mats.ironDark);
        leg.position.set(side * 0.17 * s, 0.35 * s, 0);
        g.add(leg);
        limbs.push(leg);

        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085 * s, 0.44 * s, 4, 10), torsoMat);
        arm.position.set(side * 0.42 * s, 1.08 * s, isMarauder ? -0.18 : 0);
        if (isMarauder && side === 1) {
          arm.rotation.x = Math.PI / 2.2;
          const rifle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.95, 10), mats.ironDark);
          rifle.position.set(0, -0.45, -0.15);
          arm.add(rifle);
        }
        g.add(arm);
        limbs.push(arm);
      }

      if (isJug) {
        const boilerPack = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.9, 16), mats.emberCoal);
        boilerPack.position.set(0, 1.3 * s, 0.32 * s);
        g.add(boilerPack);
      }
    }

    // Glowing Eye Sprites
    const eyeGroup = new THREE.Group();
    for (const ex of [-0.09 * s, 0.09 * s]) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: def.eyeColor,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.scale.set(0.28 * s, 0.28 * s, 1);
      sp.position.set(ex, isStalker ? 0.98 : 1.74 * s, isStalker ? -1.09 : -0.22 * s);
      eyeGroup.add(sp);
    }
    g.add(eyeGroup);

    // Flame aura indicator when burning
    const burnHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xff5a12,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    burnHalo.scale.set(1.8 * s, 2.2 * s, 1);
    burnHalo.position.y = 1.0 * s;
    g.add(burnHalo);

    g.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.userData.enemyRef = enemyRef;
      }
    });
    headMesh.userData.isHead = true;
    headMesh.userData.enemyRef = enemyRef;

    return { g, limbs, eyeGroup, burnHalo };
  }

  function spawnEnemy(defId, x, y, dist, opts = {}, state) {
    const def = ENEMY_DEFS[defId] || ENEMY_DEFS.ghoul;
    const enemy = {
      id: nextEnemyId++,
      defId: def.id,
      def,
      x,
      y,
      dist,
      vx: 0,
      vy: 0,
      vDist: 0,
      hp: def.maxHp,
      maxHp: def.maxHp,
      alive: true,
      onTrain: false,
      attackCooldown: 0.4 + Math.random() * 0.6,
      staggerTimer: 0,
      slowTimer: 0,
      ramCooldown: 0,
      bleedTimer: 0,
      burnTimer: 0,
      burnTick: 0,
      burnByAlchemist: false,
      walkPhase: Math.random() * 6,
      group: null,
      limbs: [],
      burnHalo: null,
    };

    const { g, limbs, burnHalo } = buildEnemyMesh(def, enemy);
    enemy.group = g;
    enemy.limbs = limbs;
    enemy.burnHalo = burnHalo;

    g.position.set(x, y, toSceneZ(dist, state.originDist));
    scene.add(g);
    enemies.push(enemy);
    return enemy;
  }

  function killEnemy(enemy, state) {
    if (!enemy.alive) return;
    enemy.alive = false;
    scene.remove(enemy.group);

    state.stats.kills += 1;
    state.saveData.totalKills += 1;

    // Spawn collectible enemy corpse right where they fell
    itemMgr.spawnWorldItem(
      enemy.def.bountyItem,
      enemy.x,
      Math.max(0.05, enemy.y),
      enemy.dist,
      { onTrain: enemy.onTrain, rotY: Math.random() * Math.PI * 2 },
      state
    );

    // Alchemist Pyromaniac: burning enemies drop extra Cinder Ash-Fuel on death
    if ((enemy.burnTimer > 0 || enemy.burnByAlchemist) && state.classDef?.id === 'alchemist') {
      itemMgr.spawnWorldItem(
        'ash_fuel',
        enemy.x + 0.35,
        Math.max(0.1, enemy.y + 0.2),
        enemy.dist + 0.25,
        { onTrain: enemy.onTrain },
        state
      );
    }
  }

  function damageEnemy(enemy, amount, isHeadshot = false, source = 'player', state) {
    if (!enemy || !enemy.alive) return;
    enemy.hp -= amount;
    if (enemy.hp <= 0) {
      killEnemy(enemy, state);
    }
  }

  function updateAtmosphereAndTime(dt, state) {
    const prevHour = state.timeOfDay;
    state.timeOfDay = (state.timeOfDay + (24 / DAY_CYCLE_SECONDS) * dt) % 24;

    // Crossing midnight/dawn tracks Day count & Blood Eclipse transitions
    if (state.timeOfDay < prevHour) {
      state.dayCount += 1;
    }

    // Dusk begins at 18:30 -> Night 20:00..05:00 -> Dawn 06:30
    const h = state.timeOfDay;
    let nightFactor = 0;
    if (h >= 20 || h <= 5) {
      nightFactor = 1;
    } else if (h > 18 && h < 20) {
      nightFactor = (h - 18) / 2;
    } else if (h > 5 && h < 7) {
      nightFactor = 1 - (h - 5) / 2;
    }
    state.nightFactor = nightFactor;

    // Trigger Blood Eclipse on Night 2, Night 5, ...
    if (prevHour < 19.5 && h >= 19.5 && state.dayCount >= 2 && (state.dayCount % 3 === 2)) {
      if (!state.isBloodMoon) {
        state.isBloodMoon = true;
        sound.playBloodMoonHorn();
        state.notify('BLOOD ECLIPSE RISES! Nocturnal hordes inbound!', 'danger');
      }
    }

    // End Blood Eclipse at dawn (06:00) -> unlock Alchemist!
    if (prevHour < 6.0 && h >= 6.0 && state.isBloodMoon) {
      state.isBloodMoon = false;
      state.saveData.survivedBloodMoon = true;
      state.checkAndAnnounceUnlocks?.();
      state.notify('Dawn breaks! You survived the Blood Eclipse Night!', 'good');
    }

    // Blend Sky, Fog, Ambient & Moon lighting (Palette A: Sunlit Alabaster & Warm Brass)
    const daySky = new THREE.Color(0xc9dff0);
    const duskSky = new THREE.Color(0xebc59e);
    const nightSky = state.isBloodMoon ? new THREE.Color(0x7d3939) : new THREE.Color(0x3b4d68);

    let skyColor;
    if (nightFactor < 0.5) {
      skyColor = daySky.clone().lerp(duskSky, nightFactor * 2);
    } else {
      skyColor = duskSky.clone().lerp(nightSky, (nightFactor - 0.5) * 2);
    }

    scene.background.copy(skyColor);
    scene.fog.color.copy(skyColor);
    scene.fog.density = 0.0028 + nightFactor * (state.isBloodMoon ? 0.0075 : 0.0055);

    if (state.lights) {
      state.lights.hemi.intensity = 1.25 - nightFactor * 0.62;
      state.lights.moon.intensity = 1.45 - nightFactor * 0.68;
      state.lights.moon.color.set(
        state.isBloodMoon && nightFactor > 0.4 ? 0xff7866 : nightFactor > 0.5 ? 0xd2e2fa : 0xfff5e4
      );
    }

    // Position moon in sky relative to train
    moonMesh.visible = nightFactor > 0.25;
    moonMesh.material.color.set(state.isBloodMoon ? 0xd82820 : 0xcad4e6);
    moonMesh.position.set(
      45,
      58 + (1 - nightFactor) * 15,
      toSceneZ(state.train.dist + 210, state.originDist)
    );
  }

  function updateSpawning(dt, state) {
    const train = state.train;
    const isNight = state.nightFactor > 0.55;
    const isSafe = worldMgr.isInsideOutpostSafezone(train.dist);
    if (isSafe) return;

    // Nocturnal / Blood Eclipse / Finale wave spawning
    const inFinale = state.finale.siegeActive && !state.finale.bridgeLowered;
    if (!isNight && !inFinale) return;

    const maxActive = inFinale ? 18 : state.isBloodMoon ? 16 : 9;
    const aliveCount = enemies.filter((e) => e.alive).length;
    if (aliveCount >= maxActive) return;

    const interval = inFinale ? 2.4 : state.isBloodMoon ? 2.6 : 5.2;
    nightSpawnTimer += dt;
    if (nightSpawnTimer < interval) return;
    nightSpawnTimer = 0;

    const side = Math.random() > 0.5 ? 1 : -1;
    const spawnDist = inFinale
      ? train.dist - 30 - Math.random() * 25
      : train.dist + (Math.random() > 0.35 ? 25 + Math.random() * 22 : -22 - Math.random() * 18);
    const spawnX = side * (16 + Math.random() * 16);

    const roll = Math.random();
    let kind = 'ghoul';
    if (inFinale && roll < 0.16) kind = 'juggernaut';
    else if (roll < 0.38) kind = 'stalker';
    else if (roll < 0.62) kind = 'marauder';

    spawnEnemy(kind, spawnX, 0, spawnDist, {}, state);
  }

  function update(dt, state) {
    updateAtmosphereAndTime(dt, state);
    updateSpawning(dt, state);

    const train = state.train;
    const player = playerCtrl.player;
    const minKeepDist = train.dist - 350;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.alive) {
        enemies.splice(i, 1);
        continue;
      }

      if (e.dist < minKeepDist || e.dist > train.dist + 550) {
        scene.remove(e.group);
        enemies.splice(i, 1);
        continue;
      }

      if (e.ramCooldown > 0) e.ramCooldown -= dt;
      if (e.staggerTimer > 0) e.staggerTimer -= dt;
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      // Burn & Bleed DoT
      if (e.bleedTimer > 0) {
        e.bleedTimer -= dt;
        e.hp -= 6 * dt;
      }
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        const dps = 24 * (state.classDef?.burnDamageMult || 1.0);
        e.hp -= dps * dt;
        e.burnHalo.material.opacity = 0.72;
      } else {
        e.burnHalo.material.opacity = 0;
      }
      if (e.hp <= 0) {
        killEnemy(e, state);
        enemies.splice(i, 1);
        continue;
      }

      // Move enemies standing on moving train deck
      if (e.onTrain) {
        e.dist += train.frameDeltaDist;
      }

      // Pick nearest target (player or live crewmate)
      let targetX = player.x;
      let targetY = player.y;
      let targetDist = player.dist;
      let targetCrew = null;
      let bestTargetD = player.alive ? Math.hypot(player.x - e.x, player.dist - e.dist) : 9999;

      if (state.crew) {
        for (const c of state.crew) {
          if (!c.alive) continue;
          const d = Math.hypot(c.x - e.x, c.dist - e.dist);
          if (d < bestTargetD) {
            bestTargetD = d;
            targetX = c.x;
            targetY = c.y;
            targetDist = c.dist;
            targetCrew = c;
          }
        }
      }

      // Flee if inside 10km Garrison Outpost safezone!
      const inOutpost = worldMgr.isInsideOutpostSafezone(e.dist);
      if (inOutpost) {
        const pushDir = e.x >= 0 ? 1 : -1;
        e.x += pushDir * 10 * dt;
      } else if (e.staggerTimer <= 0) {
        const dx = targetX - e.x;
        const dd = targetDist - e.dist;
        const horizDist = Math.hypot(dx, dd);

        let moveSpd = e.def.speed * (e.slowTimer > 0 ? 0.38 : 1.0);
        if (e.defId === 'stalker' && Math.abs(train.speed) > 12 && !e.onTrain) {
          // Aether-Hound Stalker sprints alongside moving train to leap aboard!
          moveSpd = Math.min(48, Math.max(moveSpd, Math.abs(train.speed) * 1.15));
        }

        const shouldAdvance =
          e.defId === 'marauder' ? horizDist > 22 : horizDist > e.def.attackRange * 0.85;

        if (shouldAdvance && horizDist > 0.1) {
          e.x += (dx / horizDist) * moveSpd * dt;
          e.dist += (dd / horizDist) * moveSpd * dt;
          e.walkPhase += dt * moveSpd * 1.6;
        }

        // Stalker leap onto Flatbed 1 / 2 when close to train sides
        if (e.defId === 'stalker' && !e.onTrain && e.y <= 0.1) {
          const lz = train.dist - e.dist;
          if (lz >= 2.5 && lz <= 18.2 && Math.abs(e.x) <= 4.5) {
            e.vy = 7.4;
            e.vx = -Math.sign(e.x) * 3.8;
          }
        }

        // Face target
        e.group.rotation.y = Math.atan2(-dx, -(toSceneZ(targetDist, state.originDist) - toSceneZ(e.dist, state.originDist)));

        // Attacks
        if (e.attackCooldown <= 0) {
          if (e.defId === 'marauder' && horizDist <= e.def.attackRange) {
            e.attackCooldown = e.def.attackCooldown;
            // Check if shot hits a welded iron plate / wood crate on the train!
            const fromPos = { x: e.x, y: e.y + 1.4, dist: e.dist };
            const toPos = { x: targetX, y: targetY + 1.1, dist: targetDist };
            const blockedPlate = checkMarauderBlockedByArmor(fromPos, toPos, train);
            const gain = sound.gainByDistance(e.x, e.dist, player.x, player.dist, 90);
            sound.playGunshot('rifle', gain * 0.65);

            if (blockedPlate) {
              blockedPlate.durability -= e.def.damage;
              state.spawnTracer(
                fromPos,
                { x: blockedPlate.localX, y: blockedPlate.localY + 0.5, dist: train.dist - blockedPlate.localZ },
                0xff6633
              );
              sound.playMelee('metal');
            } else {
              state.spawnTracer(fromPos, toPos, 0xff5a2c);
              if (targetCrew) {
                state.damageCrew?.(targetCrew, e.def.damage);
              } else {
                playerCtrl.damagePlayer(e.def.damage, 'bullet', state);
              }
            }
          } else if (e.defId !== 'marauder' && horizDist <= e.def.attackRange && Math.abs(e.y - targetY) < 2.3) {
            e.attackCooldown = e.def.attackCooldown;
            if (targetCrew) {
              state.damageCrew?.(targetCrew, e.def.damage);
            } else {
              playerCtrl.damagePlayer(e.def.damage, 'melee', state);
              if (e.defId === 'ghoul' && Math.random() < 0.25) player.bleedTimer = 3.0;
            }
            sound.playMelee('flesh');
          }
        }
      }

      // Gravity & Train deck landing
      e.x += e.vx * dt;
      e.dist += e.vDist * dt;
      e.vx *= Math.max(0, 1 - dt * 5);
      e.vDist *= Math.max(0, 1 - dt * 5);

      e.vy -= 20 * dt;
      e.y += e.vy * dt;

      const lz = train.dist - e.dist;
      const deckY = getTrainDeckHeightAtLocal(e.x, lz);
      if (deckY !== null && e.y <= deckY + 0.2 && e.vy <= 0 && e.y >= deckY - 0.7) {
        e.y = deckY;
        e.vy = 0;
        e.onTrain = true;
      } else if (e.y <= 0) {
        e.y = 0;
        e.vy = 0;
        e.onTrain = false;
      }

      // Animate limbs
      for (let li = 0; li < e.limbs.length; li++) {
        const swing = Math.sin(e.walkPhase + (li % 2 === 0 ? 0 : Math.PI)) * 0.45;
        e.limbs[li].rotation.x = swing;
      }

      e.group.position.set(e.x, e.y, toSceneZ(e.dist, state.originDist));
    }
  }

  function checkMarauderBlockedByArmor(fromPos, toPos, train) {
    const plates = itemMgr.weldedItems.filter((w) => w.def.blocksBullets && w.durability > 0);
    if (!plates.length) return null;

    // Segment vs local bounding box approximation for each welded plate/crate
    for (const p of plates) {
      const px = p.localX;
      const pDist = train.dist - p.localZ;
      const steps = 6;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const sx = fromPos.x + (toPos.x - fromPos.x) * t;
        const sy = fromPos.y + (toPos.y - fromPos.y) * t;
        const sd = fromPos.dist + (toPos.dist - fromPos.dist) * t;
        if (Math.abs(sx - px) < 0.95 && Math.abs(sd - pDist) < 0.95 && sy >= p.localY && sy <= p.localY + 1.35) {
          return p;
        }
      }
    }
    return null;
  }

  function recenter(state) {
    for (const e of enemies) {
      if (e.alive && e.group) {
        e.group.position.z = toSceneZ(e.dist, state.originDist);
      }
    }
  }

  function clearAll() {
    for (const e of enemies) {
      if (e.group) scene.remove(e.group);
    }
    enemies.length = 0;
    nightSpawnTimer = 0;
  }

  return {
    enemies,
    spawnEnemy,
    damageEnemy: (e, dmg, isHead, src, state) => damageEnemy(e, dmg, isHead, src, state),
    update,
    recenter,
    clearAll,
  };
}
