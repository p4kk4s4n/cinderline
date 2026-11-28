import { ITEM_DEFS, OUTPOST_INTERVAL, SHOP_CATALOG, TRACK_LENGTH } from './config.js';
import { sound } from './audio.js';

export function createEconomyManager(itemMgr, playerCtrl, crewMgr) {
  function calcItemSellPrice(def, state) {
    if (!def || !def.value) return 0;
    let price = def.value;
    if (def.isBounty && state.classDef?.bountyCashMult) {
      price = Math.round(price * state.classDef.bountyCashMult);
    }
    return price;
  }

  function creditSale(def, state) {
    const earned = calcItemSellPrice(def, state);
    if (earned <= 0) return 0;

    state.cash += earned;
    state.stats.cashEarned += earned;
    state.saveData.totalCashEarned += earned;
    if (def.isBounty) {
      state.stats.bountiesSold += earned;
      state.saveData.totalBountiesSold += earned;
      state.checkAndAnnounceUnlocks?.();
    }
    sound.playSmelt();
    return earned;
  }

  function updateChutes(dt, state) {
    // Physical Smelter Chute drop-off zones sit at x = -4.8, dist = outpostDist - 6
    const trainDist = state.train.dist;
    const nearestOutpost = Math.round(trainDist / OUTPOST_INTERVAL) * OUTPOST_INTERVAL;
    if (nearestOutpost < OUTPOST_INTERVAL || nearestOutpost >= TRACK_LENGTH) return;
    if (Math.abs(trainDist - nearestOutpost) > 120) return;

    const chuteX = -4.8;
    const chuteDist = nearestOutpost - 6;

    for (let i = itemMgr.worldItems.length - 1; i >= 0; i--) {
      const item = itemMgr.worldItems[i];
      if (item.isWelded || item.def.value <= 0) continue;
      if (
        Math.abs(item.x - chuteX) <= 1.65 &&
        Math.abs(item.dist - chuteDist) <= 1.75 &&
        item.y >= -0.2 &&
        item.y <= 3.0
      ) {
        item.smeltTimer += dt;
        if (item.smeltTimer >= 0.55) {
          const def = item.def;
          const ownerId = item.droppedBy || null;
          itemMgr.removeWorldItem(item);
          state.combat?.spawnSparkBurst(chuteX, 2.0, chuteDist, 0xffb833, 10, state);
          if (ownerId && state.net?.isMultiplayer && ownerId !== state.net.playerId) {
            const baseVal = def.value || 0;
            state.net.sendHostEvent({
              type: 'host_event',
              event: 'credit_sale',
              targetId: ownerId,
              defId: def.id,
              baseVal,
            });
            state.notify(`Partner smelted ${def.name} at Smelter Chute!`, 'info');
          } else {
            const earned = creditSale(def, state);
            state.notify(`Smelted ${def.name} for +$${earned}`, 'good');
          }
        }
      } else {
        item.smeltTimer = 0;
      }
    }
  }

  function buyItem(entry, context, state) {
    const def = ITEM_DEFS[entry.itemId];
    if (!def) return false;
    if (state.cash < entry.price) {
      state.notify(`Need $${entry.price} (Have $${state.cash})`, 'warn');
      return false;
    }

    const player = playerCtrl.player;
    const dx = context?.deliveryX ?? (player.x >= 0 ? 4.2 : -4.2);
    const dd = context?.deliveryDist ?? state.train.dist;

    if (def.category === 'ammo') {
      state.cash -= entry.price;
      player.ammo[def.ammoType] = (player.ammo[def.ammoType] || 0) + def.ammoAmount;
      sound.playReload();
      state.notify(`Purchased ${def.name} (+${def.ammoAmount} rounds)`, 'good');
      return true;
    }

    if (def.category === 'weapon' || def.category === 'consumable' || def.category === 'throwable') {
      if (playerCtrl.giveHotbarItem(def.id)) {
        state.cash -= entry.price;
        sound.playSmelt();
        state.notify(`Purchased ${def.name}`, 'good');
        return true;
      }
      // If hotbar and sack are both full, deliver physically
    }

    // Spawn physical item on delivery pallet beside train
    state.cash -= entry.price;
    const jitterX = (Math.random() - 0.5) * 1.4;
    const jitterD = (Math.random() - 0.5) * 2.0;
    itemMgr.spawnWorldItem(def.id, dx + jitterX, 1.05, dd + jitterD, {}, state);
    sound.playSmelt();
    state.notify(`Delivered ${def.name} onto Outpost loading pallet!`, 'good');
    return true;
  }

  function buyUpgrade(upg, state) {
    const player = playerCtrl.player;
    const cur = player.upgrades[upg.id] || 0;
    if (cur >= upg.maxLevel) {
      state.notify(`${upg.name} already at Max Level!`, 'info');
      return false;
    }
    const cost = upg.price * (cur + 1);
    if (state.cash < cost) {
      state.notify(`Need $${cost} for ${upg.name} Lv.${cur + 1}`, 'warn');
      return false;
    }
    state.cash -= cost;
    player.upgrades[upg.id] = cur + 1;
    sound.playWeld();
    state.notify(`Upgraded ${upg.name} to Lv.${cur + 1}!`, 'good');
    return true;
  }

  function hireMercenary(spec, context, state) {
    if (crewMgr.crew.length >= 2) {
      state.notify('Crew roster full (Max 2 AI Crewmates).', 'warn');
      return false;
    }
    if (state.cash < spec.price) {
      state.notify(`Need $${spec.price} to hire ${spec.name}`, 'warn');
      return false;
    }
    state.cash -= spec.price;
    const sx = context?.spawnX ?? 4.2;
    const sd = context?.spawnDist ?? state.train.dist;
    crewMgr.hireCrew(spec.id, sx, sd, state);
    sound.playSmelt();
    state.notify(`Recruited ${spec.name}! Press [V] to toggle Follow / Hold Train.`, 'good');
    return true;
  }

  function healCrewService(state) {
    const injured = crewMgr.crew.filter((c) => !c.alive || c.hp < c.maxHp);
    if (!injured.length) {
      state.notify('All hired crewmates are already at full health.', 'info');
      return false;
    }
    const cost = Math.round(50 * (state.classDef?.crewCostMult || 1.0));
    if (state.cash < cost) {
      state.notify(`Need $${cost} for Barracks Surgeon service`, 'warn');
      return false;
    }
    state.cash -= cost;
    crewMgr.reviveAndHealAll(state);
    sound.playSmelt();
    state.notify(`All Crewmates revived & healed for $${cost}!`, 'good');
    return true;
  }

  function smeltCarried(state) {
    const player = playerCtrl.player;
    if (!player.carriedItem) return 0;
    const def = player.carriedItem.def;
    if (!def.value) {
      state.notify(`${def.name} has no scrap/bounty value.`, 'warn');
      return 0;
    }
    const earned = creditSale(def, state);
    player.carriedItem = null;
    state.notify(`Smelted ${def.name} for +$${earned}`, 'good');
    return earned;
  }

  function smeltSackIndex(idx, state) {
    const entry = itemMgr.removeFromSack(idx);
    if (!entry) return 0;
    const def = ITEM_DEFS[entry.defId];
    const earned = creditSale(def, state);
    state.notify(`Smelted ${def.name} for +$${earned}`, 'good');
    return earned;
  }

  function smeltAllValuables(state) {
    let total = 0;
    const player = playerCtrl.player;
    if (player.carriedItem && (player.carriedItem.def.category === 'valuable' || player.carriedItem.def.isBounty)) {
      total += smeltCarried(state);
    }
    for (let i = itemMgr.sack.length - 1; i >= 0; i--) {
      const def = ITEM_DEFS[itemMgr.sack[i].defId];
      if (def && (def.category === 'valuable' || def.isBounty || def.id === 'scrap_junk')) {
        const entry = itemMgr.removeFromSack(i);
        total += creditSale(ITEM_DEFS[entry.defId], state);
      }
    }
    if (total > 0) {
      state.notify(`Trading Post Smelted Total: +$${total}!`, 'good');
    } else {
      state.notify('No valuables or bounties in hands/Sack to smelt.', 'warn');
    }
    return total;
  }

  return {
    calcItemSellPrice,
    updateChutes,
    buyItem,
    buyUpgrade,
    hireMercenary,
    healCrewService,
    smeltCarried,
    smeltSackIndex,
    smeltAllValuables,
    openSmelterModal(context, state) {
      state.ui?.openEconomyModal('smelter', context);
    },
    openShopModal(shopKey, context, state) {
      state.ui?.openEconomyModal(shopKey, context);
    },
    openBarracksModal(context, state) {
      state.ui?.openEconomyModal('barracks', context);
    },
  };
}
