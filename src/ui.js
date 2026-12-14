import {
  ITEM_DEFS,
  OUTPOST_INTERVAL,
  SACK_CAPACITY,
  SHOP_CATALOG,
  THROTTLE_LABELS,
  TRACK_LENGTH,
} from './config.js';
import { CLASS_DEFS, CLASS_ORDER, persistSaveData } from './classes.js';
import { sound } from './audio.js';
import { renderQrToCanvas, startQrScanner, stopQrScanner } from './offlineRtc.js';

export function createUIManager(callbacks) {
  const els = {
    classScreen: document.getElementById('class-select-screen'),
    careerLedger: document.getElementById('career-ledger'),
    classGrid: document.getElementById('class-grid'),
    btnLaunchRun: document.getElementById('btn-launch-run'),

    hud: document.getElementById('hud'),
    hudDist: document.getElementById('hud-dist'),
    hudNextOutpost: document.getElementById('hud-next-outpost'),
    hudDistFill: document.getElementById('hud-dist-fill'),
    hudFinaleBar: document.getElementById('hud-finale-bar'),
    hudFinaleText: document.getElementById('hud-finale-text'),
    hudFinaleFill: document.getElementById('hud-finale-fill'),

    clockSkyDisc: document.getElementById('clock-sky-disc'),
    hudTimeLabel: document.getElementById('hud-time-label'),
    hudPhaseLabel: document.getElementById('hud-phase-label'),
    hudPocketWatch: document.getElementById('hud-pocket-watch'),
    hudCash: document.getElementById('hud-cash'),
    hudSquadList: document.getElementById('hud-squad-list'),
    hudCrewList: document.getElementById('hud-crew-list'),
    hudClassBadge: document.getElementById('hud-class-badge'),

    coopNameInput: document.getElementById('coop-name-input'),
    chkHelperBots: document.getElementById('chk-helper-bots'),
    btnCoopHost: document.getElementById('btn-coop-host'),
    btnCoopJoin: document.getElementById('btn-coop-join'),
    offlineReadyPill: document.getElementById('offline-ready-pill'),
    classSpotlight: document.getElementById('class-spotlight'),

    modalCoopRoom: document.getElementById('modal-coop-room'),
    roomModalTitle: document.getElementById('room-modal-title'),
    roomModeSub: document.getElementById('room-mode-sub'),
    btnLeaveRoom: document.getElementById('btn-leave-room'),
    roomSeatsGrid: document.getElementById('room-seats-grid'),
    roomHostPanel: document.getElementById('room-host-panel'),
    roomLanBox: document.getElementById('room-lan-box'),
    roomPinDisplay: document.getElementById('room-pin-display'),
    roomLanQr: document.getElementById('room-lan-qr'),
    roomLanUrl: document.getElementById('room-lan-url'),
    roomRtcHostBox: document.getElementById('room-rtc-host-box'),
    roomSeatTabs: document.getElementById('room-seat-tabs'),
    roomOfferQr: document.getElementById('room-offer-qr'),
    btnCopyOffer: document.getElementById('btn-copy-offer'),
    btnRegenOffer: document.getElementById('btn-regen-offer'),
    btnHostScanReply: document.getElementById('btn-host-scan-reply'),
    hostReplyInput: document.getElementById('host-reply-input'),
    btnHostAcceptReply: document.getElementById('btn-host-accept-reply'),
    chkRoomFillBots: document.getElementById('chk-room-fill-bots'),
    btnRoomStart: document.getElementById('btn-room-start'),
    roomJoinPanel: document.getElementById('room-join-panel'),
    roomJoinLanBox: document.getElementById('room-join-lan-box'),
    joinPinInput: document.getElementById('join-pin-input'),
    btnJoinPin: document.getElementById('btn-join-pin'),
    roomJoinRtcBox: document.getElementById('room-join-rtc-box'),
    btnJoinScanOffer: document.getElementById('btn-join-scan-offer'),
    joinOfferInput: document.getElementById('join-offer-input'),
    btnJoinPasteOffer: document.getElementById('btn-join-paste-offer'),
    roomJoinReplyBox: document.getElementById('room-join-reply-box'),
    joinReplyQr: document.getElementById('join-reply-qr'),
    btnCopyReply: document.getElementById('btn-copy-reply'),
    joinWaitStatus: document.getElementById('join-wait-status'),
    qrScannerBox: document.getElementById('qr-scanner-box'),
    qrVideo: document.getElementById('qr-video'),
    qrScanCanvas: document.getElementById('qr-scan-canvas'),
    btnStopScan: document.getElementById('btn-stop-scan'),

    hitmarker: document.getElementById('hitmarker'),
    reloadRing: document.getElementById('reload-ring'),
    enemyBountyTag: document.getElementById('enemy-bounty-tag'),
    interactPrompt: document.getElementById('interact-prompt'),
    toastContainer: document.getElementById('toast-container'),
    damageFlash: document.getElementById('damage-flash'),

    hudHpFill: document.getElementById('hud-hp-fill'),
    hudHpText: document.getElementById('hud-hp-text'),
    hudStamFill: document.getElementById('hud-stam-fill'),
    hudStamText: document.getElementById('hud-stam-text'),
    hudFuelFill: document.getElementById('hud-fuel-fill'),
    hudFuelText: document.getElementById('hud-fuel-text'),
    hudTrainMeta: document.getElementById('hud-train-meta'),
    hudStatusEffects: document.getElementById('hud-status-effects'),

    hudAmmoReadout: document.getElementById('hud-ammo-readout'),
    hudHotbar: document.getElementById('hud-hotbar'),
    hudSackPill: document.getElementById('hud-sack-pill'),

    modalSack: document.getElementById('modal-sack'),
    sackCarryNote: document.getElementById('sack-carry-note'),
    sackGrid: document.getElementById('sack-grid'),

    modalEconomy: document.getElementById('modal-economy'),
    econTitle: document.getElementById('econ-title'),
    econCash: document.getElementById('econ-cash'),
    econBody: document.getElementById('econ-body'),

    modalPause: document.getElementById('modal-pause'),
    modalSettings: document.getElementById('modal-settings'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    btnPauseSettings: document.getElementById('btn-pause-settings'),
    setCurVer: document.getElementById('set-cur-ver'),
    setLatVer: document.getElementById('set-lat-ver'),
    setUpdStatus: document.getElementById('set-upd-status'),
    chkAutoUpdate: document.getElementById('chk-auto-update'),
    selInstallMode: document.getElementById('sel-install-mode'),
    selTouchMode: document.getElementById('sel-touch-mode'),
    btnCheckUpdates: document.getElementById('btn-check-updates'),
    btnInstallUpdate: document.getElementById('btn-install-update'),
    btnInstallApp: document.getElementById('btn-install-app'),
    btnToggleMute: document.getElementById('btn-toggle-mute'),
    btnPauseRestart: document.getElementById('btn-pause-restart'),
    btnPauseClasses: document.getElementById('btn-pause-classes'),

    debugPanel: document.getElementById('debug-panel'),
    btnHudDebug: document.getElementById('btn-hud-debug'),
    btnCloseDebug: document.getElementById('btn-close-debug'),

    debriefScreen: document.getElementById('debrief-screen'),
    debriefTitle: document.getElementById('debrief-title'),
    debriefSubtitle: document.getElementById('debrief-subtitle'),
    debriefStats: document.getElementById('debrief-stats'),
    debriefUnlocks: document.getElementById('debrief-unlocks'),
    btnDebriefRetry: document.getElementById('btn-debrief-retry'),
    btnDebriefClasses: document.getElementById('btn-debrief-classes'),
  };

  let hitmarkerTimer = 0;
  let activeEconomyContext = null;
  let activeEconomyMode = null;
  let getStateRef = () => null;
  let netRef = null;
  let lastSaveRef = null;
  let activeRtcSeatId = 2;
  let currentOfferToken = '';
  let currentReplyToken = '';
  let lastLanQrText = '';
  const seatOfferCache = new Map();

  function refreshOfflineBadge() {
    if (!els.offlineReadyPill) return;
    const swActive = !!navigator.serviceWorker?.controller;
    if (!navigator.onLine) {
      els.offlineReadyPill.textContent = swActive ? 'OFFLINE MODE • CACHED' : 'OFFLINE MODE';
    } else {
      els.offlineReadyPill.textContent = swActive ? 'OFFLINE READY • CACHED' : 'OFFLINE READY';
    }
  }

  function releasePointerLock() {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  function renderClassSelection(saveData) {
    lastSaveRef = saveData;
    els.careerLedger.innerHTML = `
      <span>BEST DISTANCE: <b>${Math.floor(saveData.bestDistance).toLocaleString()}m</b></span>
      <span>80KM VICTORIES: <b>${saveData.completedRuns}</b></span>
      <span>BOUNTIES SMELTED: <b>$${Math.floor(saveData.totalBountiesSold).toLocaleString()}</b></span>
      <span>BLOOD ECLIPSES SURVIVED: <b>${saveData.survivedBloodMoon ? 'YES' : 'NO'}</b></span>
    `;

    if (!CLASS_DEFS[saveData.selectedClass]?.isUnlocked(saveData)) {
      saveData.selectedClass = 'doctor';
    }

    els.classGrid.innerHTML = '';
    for (const id of CLASS_ORDER) {
      const cls = CLASS_DEFS[id];
      const unlocked = cls.isUnlocked(saveData);
      const selected = saveData.selectedClass === id;

      const card = document.createElement('div');
      card.className = `class-card${unlocked ? '' : ' locked'}${selected ? ' selected' : ''}`;
      card.dataset.classId = id;
      card.innerHTML = `
        <div class="class-card-head">
          <div class="class-name-wrap">
            <div class="class-badge">${cls.badge}</div>
            <h3>${cls.name}</h3>
          </div>
          <span class="status-pill ${unlocked ? 'open' : 'lock'}">${unlocked ? 'UNLOCKED' : 'LOCKED'}</span>
        </div>
        <ul class="gear-list">${cls.gearList.map((g) => `<li>${g}</li>`).join('')}</ul>
        <div class="passive-box"><b>${cls.passiveName}:</b> ${cls.passiveDesc}</div>
        <div class="unlock-progress">${unlocked ? cls.unlockText : cls.progressText(saveData)}</div>
      `;

      if (unlocked) {
        card.addEventListener('click', () => {
          saveData.selectedClass = id;
          persistSaveData(saveData);
          netRef?.updateProfile(els.coopNameInput?.value, id);
          renderClassSelection(saveData);
        });
      }
      els.classGrid.appendChild(card);
    }

    const activeCls = CLASS_DEFS[saveData.selectedClass] || CLASS_DEFS.doctor;
    if (els.classSpotlight) {
      els.classSpotlight.innerHTML = `
        <div>
          <b>Selected: ${activeCls.badge} ${activeCls.name}</b> —
          <span>${activeCls.passiveName}: ${activeCls.passiveDesc}</span>
        </div>
        <div class="spotlight-gear">Loadout: ${activeCls.gearList.join(' • ')}</div>
      `;
    }
    refreshOfflineBadge();
  }

  function showClassSelection(saveData) {
    releasePointerLock();
    els.classScreen.classList.remove('hidden');
    els.hud.classList.add('hidden');
    els.debriefScreen.classList.add('hidden');
    closeAllModals(null);
    els.debugPanel.classList.add('hidden');
    renderClassSelection(saveData);
  }

  function showInGameHUD(state) {
    closeAllModals(state);
    els.classScreen.classList.add('hidden');
    els.debriefScreen.classList.add('hidden');
    els.hud.classList.remove('hidden');
    els.hudClassBadge.textContent = `${state.classDef.badge} ${state.classDef.shortName}`;
  }

  function addToast(text, kind = 'info') {
    const div = document.createElement('div');
    div.className = `toast ${kind}`;
    div.textContent = text;
    els.toastContainer.appendChild(div);
    while (els.toastContainer.children.length > 4) {
      els.toastContainer.removeChild(els.toastContainer.firstChild);
    }
    setTimeout(() => {
      div.remove();
    }, 3600);
  }

  function triggerHitmarker(isHeadshot) {
    hitmarkerTimer = 0.16;
    els.hitmarker.classList.remove('hidden');
    els.hitmarker.classList.toggle('headshot', !!isHeadshot);
  }

  function triggerDamageFlash() {
    els.damageFlash.classList.add('active');
    setTimeout(() => els.damageFlash.classList.remove('active'), 160);
  }

  function stopScannerUI() {
    stopQrScanner();
    els.qrScannerBox?.classList.add('hidden');
  }

  function openCoopRoomModal() {
    releasePointerLock();
    els.modalCoopRoom?.classList.remove('hidden');
  }

  function isAnyModalOpen() {
    return (
      !els.modalSack.classList.contains('hidden') ||
      !els.modalEconomy.classList.contains('hidden') ||
      !els.modalPause.classList.contains('hidden') ||
      (els.modalSettings && !els.modalSettings.classList.contains('hidden')) ||
      (els.modalCoopRoom && !els.modalCoopRoom.classList.contains('hidden'))
    );
  }

  function closeAllModals(stateArg) {
    const st = stateArg === undefined ? getStateRef() : stateArg;
    stopScannerUI();
    els.modalSack.classList.add('hidden');
    els.modalEconomy.classList.add('hidden');
    els.modalPause.classList.add('hidden');
    els.modalSettings?.classList.add('hidden');
    els.modalCoopRoom?.classList.add('hidden');
    if (st) {
      st.modalOpen = false;
      st.paused = false;
    }
  }

  function openSackModal(state) {
    releasePointerLock();
    closeAllModals(state);
    els.modalSack.classList.remove('hidden');
    state.modalOpen = true;
    renderSackContents(state);
  }

  function renderSackContents(state) {
    const sack = state.itemMgr.sack;
    const carried = state.player.carriedItem;
    els.sackCarryNote.textContent = carried
      ? `Currently Carrying: ${carried.def.name} (Press [X] to stow small item or [G] to drop)`
      : `Sack Capacity: ${sack.length} / ${SACK_CAPACITY} slots`;

    els.sackGrid.innerHTML = '';
    if (!sack.length) {
      els.sackGrid.innerHTML = '<div class="muted-text">Your sack is empty. Press [F] on small loot or [X] while carrying to stow items.</div>';
      return;
    }

    sack.forEach((entry, idx) => {
      const def = ITEM_DEFS[entry.defId];
      const cell = document.createElement('div');
      cell.className = 'sack-slot';

      const isCoalHeal = state.classDef?.coalHeals && (def.id === 'coal_chunk' || def.id === 'coal_briquette' || def.id === 'ash_fuel');
      const isTonic = def.id === 'laudanum_tonic' && !state.classDef?.coalHeals;

      cell.innerHTML = `
        <div class="sack-slot-info">
          <div><b>${def.name}</b></div>
          <div class="muted-text">Val: $${def.value}${def.fuel ? ` • Fuel: +${def.fuel}%` : ''}</div>
        </div>
        <div class="sack-slot-actions">
          ${isCoalHeal ? `<button class="brass-btn mini act-eat">Heal +35</button>` : ''}
          ${isTonic ? `<button class="brass-btn mini act-tonic">Drink</button>` : ''}
          <button class="brass-btn mini act-take">${def.category === 'weapon' || def.category === 'consumable' || def.category === 'throwable' ? 'Hotbar' : 'Hold'}</button>
          <button class="brass-btn mini act-drop">Drop</button>
        </div>
      `;

      cell.querySelector('.act-eat')?.addEventListener('click', () => {
        state.itemMgr.removeFromSack(idx);
        state.playerCtrl.healPlayer(35, state);
        sound.playFireboxStoke();
        state.notify(`Automaton Boiler Core consumed ${def.name} (+35 HP)`, 'good');
        renderSackContents(state);
      });

      cell.querySelector('.act-tonic')?.addEventListener('click', () => {
        state.itemMgr.removeFromSack(idx);
        const healAmt = Math.round(def.heal * (state.classDef?.healMult || 1.0));
        state.playerCtrl.healPlayer(healAmt, state);
        sound.playSmelt();
        state.notify(`Drank ${def.name} (+${healAmt} HP)`, 'good');
        renderSackContents(state);
      });

      cell.querySelector('.act-take')?.addEventListener('click', () => {
        if (def.category === 'weapon' || def.category === 'consumable' || def.category === 'throwable') {
          if (state.playerCtrl.giveHotbarItem(def.id, entry)) {
            state.itemMgr.removeFromSack(idx);
            renderSackContents(state);
            return;
          }
        }
        if (state.player.carriedItem) {
          state.notify('Drop or stow currently carried item first!', 'warn');
          return;
        }
        state.itemMgr.removeFromSack(idx);
        state.player.carriedItem = { defId: def.id, def };
        renderSackContents(state);
      });

      cell.querySelector('.act-drop')?.addEventListener('click', () => {
        state.itemMgr.removeFromSack(idx);
        state.itemMgr.spawnWorldItem(
          def.id,
          state.player.x + 0.5,
          state.player.y + 0.8,
          state.player.dist + 0.5,
          { onTrain: state.player.onTrain },
          state
        );
        renderSackContents(state);
      });

      els.sackGrid.appendChild(cell);
    });
  }

  function openEconomyModal(mode, context, stateArg) {
    const st = stateArg || getStateRef();
    releasePointerLock();
    closeAllModals(st);
    activeEconomyMode = mode;
    activeEconomyContext = context;
    els.modalEconomy.classList.remove('hidden');
    if (st) st.modalOpen = true;
    renderEconomyModal(st);
  }

  function renderEconomyModal(state) {
    els.econCash.textContent = `$${state.cash.toLocaleString()}`;
    const body = els.econBody;
    body.innerHTML = '';

    if (activeEconomyMode === 'smelter') {
      els.econTitle.textContent = 'TRADING POST & SMELTER CHUTE';
      const topBar = document.createElement('div');
      topBar.className = 'head-right';
      topBar.innerHTML = `<button id="btn-smelt-all" class="brass-btn primary">SMELT ALL VALUABLES & BOUNTIES</button>`;
      body.appendChild(topBar);
      topBar.querySelector('#btn-smelt-all').addEventListener('click', () => {
        state.economy.smeltAllValuables(state);
        renderEconomyModal(state);
      });

      const grid = document.createElement('div');
      grid.className = 'econ-grid';

      if (state.player.carriedItem && state.player.carriedItem.def.value > 0) {
        const cDef = state.player.carriedItem.def;
        const price = state.economy.calcItemSellPrice(cDef, state);
        const card = document.createElement('div');
        card.className = 'econ-card';
        card.innerHTML = `
          <div><h4>[CARRIED] ${cDef.name}</h4><p>${cDef.description}</p></div>
          <div class="econ-card-foot"><span class="cash-val">+$${price}</span><button class="brass-btn mini">Smelt</button></div>
        `;
        card.querySelector('button').addEventListener('click', () => {
          state.economy.smeltCarried(state);
          renderEconomyModal(state);
        });
        grid.appendChild(card);
      }

      state.itemMgr.sack.forEach((entry, idx) => {
        const def = ITEM_DEFS[entry.defId];
        if (!def || def.value <= 0) return;
        const price = state.economy.calcItemSellPrice(def, state);
        const card = document.createElement('div');
        card.className = 'econ-card';
        card.innerHTML = `
          <div><h4>${def.name}</h4><p>${def.description}</p></div>
          <div class="econ-card-foot"><span class="cash-val">+$${price}</span><button class="brass-btn mini">Smelt</button></div>
        `;
        card.querySelector('button').addEventListener('click', () => {
          state.economy.smeltSackIndex(idx, state);
          renderEconomyModal(state);
        });
        grid.appendChild(card);
      });

      if (!grid.children.length) {
        grid.innerHTML = '<div class="muted-text">Drop corpses/crates onto the physical Smelter Chute outside, or bring loot in your hands/Sack.</div>';
      }
      body.appendChild(grid);
      return;
    }

    if (activeEconomyMode === 'quartermaster' || activeEconomyMode === 'gunsmith') {
      els.econTitle.textContent = activeEconomyMode === 'quartermaster'
        ? 'QUARTERMASTER & COAL DEPOT'
        : 'GUNSMITH & ARMORY';

      const grid = document.createElement('div');
      grid.className = 'econ-grid';

      for (const entry of SHOP_CATALOG[activeEconomyMode]) {
        const def = ITEM_DEFS[entry.itemId];
        const card = document.createElement('div');
        card.className = 'econ-card';
        card.innerHTML = `
          <div><h4>${def.name}</h4><p>${def.description}</p></div>
          <div class="econ-card-foot"><span class="cash-val">$${entry.price}</span><button class="brass-btn mini">Buy</button></div>
        `;
        const btn = card.querySelector('button');
        btn.disabled = state.cash < entry.price;
        btn.addEventListener('click', () => {
          state.economy.buyItem(entry, activeEconomyContext, state);
          renderEconomyModal(state);
        });
        grid.appendChild(card);
      }
      body.appendChild(grid);

      if (activeEconomyMode === 'gunsmith') {
        const upgHeader = document.createElement('h3');
        upgHeader.textContent = 'WORKBENCH WEAPON UPGRADES';
        upgHeader.style.color = '#e3b254';
        body.appendChild(upgHeader);

        const uGrid = document.createElement('div');
        uGrid.className = 'econ-grid';
        for (const upg of SHOP_CATALOG.upgrades) {
          const cur = state.player.upgrades[upg.id] || 0;
          const maxed = cur >= upg.maxLevel;
          const cost = upg.price * (cur + 1);
          const card = document.createElement('div');
          card.className = 'econ-card';
          card.innerHTML = `
            <div><h4>${upg.name} (${cur}/${upg.maxLevel})</h4><p>${upg.description}</p></div>
            <div class="econ-card-foot"><span class="cash-val">${maxed ? 'MAX' : '$' + cost}</span><button class="brass-btn mini">${maxed ? 'MAXED' : 'Upgrade'}</button></div>
          `;
          const btn = card.querySelector('button');
          btn.disabled = maxed || state.cash < cost;
          btn.addEventListener('click', () => {
            state.economy.buyUpgrade(upg, state);
            renderEconomyModal(state);
          });
          uGrid.appendChild(card);
        }
        body.appendChild(uGrid);
      }
      return;
    }

    if (activeEconomyMode === 'barracks') {
      els.econTitle.textContent = `MERCENARY BARRACKS (${state.crew.length}/2 CREW)`;
      const grid = document.createElement('div');
      grid.className = 'econ-grid';

      for (const merc of SHOP_CATALOG.mercenaries) {
        const card = document.createElement('div');
        card.className = 'econ-card';
        card.innerHTML = `
          <div><h4>${merc.name}</h4><p>${merc.description}</p></div>
          <div class="econ-card-foot"><span class="cash-val">$${merc.price}</span><button class="brass-btn mini">Recruit</button></div>
        `;
        const btn = card.querySelector('button');
        btn.disabled = state.crew.length >= 2 || state.cash < merc.price;
        btn.addEventListener('click', () => {
          state.economy.hireMercenary(merc, activeEconomyContext, state);
          renderEconomyModal(state);
        });
        grid.appendChild(card);
      }

      const reviveCost = Math.round(50 * (state.classDef?.crewCostMult || 1.0));
      const healCard = document.createElement('div');
      healCard.className = 'econ-card';
      healCard.innerHTML = `
        <div><h4>Barracks Surgeon (Revive & Heal Crew)</h4><p>Restores all hired AI crewmates to 100% HP.</p></div>
        <div class="econ-card-foot"><span class="cash-val">$${reviveCost}</span><button class="brass-btn mini">Heal Crew</button></div>
      `;
      const hBtn = healCard.querySelector('button');
      hBtn.disabled = state.crew.length === 0 || state.cash < reviveCost;
      hBtn.addEventListener('click', () => {
        state.economy.healCrewService(state);
        renderEconomyModal(state);
      });
      grid.appendChild(healCard);
      body.appendChild(grid);
    }
  }

  function showDebrief(victory, state, newlyUnlocked = []) {
    releasePointerLock();
    closeAllModals(state);
    els.debugPanel.classList.add('hidden');
    els.hud.classList.add('hidden');
    els.debriefScreen.classList.remove('hidden');

    els.debriefTitle.textContent = victory ? 'SALVATION REACHED — 80,000M' : 'DERAILED IN THE ASHES';
    els.debriefSubtitle.textContent = victory
      ? 'You lowered the Salvation Viaduct drawbridge and piloted the Ironclad across the chasm!'
      : 'Your journey ends upon the cinders of Sector IX.';

    els.debriefStats.innerHTML = `
      <div class="stat-cell">DISTANCE: <b>${Math.floor(state.train.dist).toLocaleString()}m / 80,000m</b></div>
      <div class="stat-cell">CLASS: <b>${state.classDef.name}</b></div>
      <div class="stat-cell">ENEMIES SLAIN: <b>${state.stats.kills}</b></div>
      <div class="stat-cell">BOUNTIES SMELTED: <b>$${state.stats.bountiesSold.toLocaleString()}</b></div>
      <div class="stat-cell">TOTAL CASH EARNED: <b>$${state.stats.cashEarned.toLocaleString()}</b></div>
      <div class="stat-cell">DAYS SURVIVED: <b>${state.dayCount}</b></div>
    `;

    els.debriefUnlocks.innerHTML = newlyUnlocked.length
      ? `NEW CLASS UNLOCKED: ${newlyUnlocked.map((c) => c.name).join(', ')}!`
      : '';
  }

  function updateHUD(dt, state) {
    if (els.hud.classList.contains('hidden')) return;

    const train = state.train;
    const player = state.player;
    const distClamped = Math.min(TRACK_LENGTH, Math.max(0, Math.floor(train.dist)));
    els.hudDist.textContent = `${distClamped.toLocaleString()}m / 80,000m`;
    els.hudDistFill.style.width = `${(distClamped / TRACK_LENGTH) * 100}%`;

    const nextIdx = Math.floor(distClamped / OUTPOST_INTERVAL) + 1;
    if (nextIdx <= 7) {
      const nextDist = nextIdx * OUTPOST_INTERVAL;
      els.hudNextOutpost.textContent = `${(nextDist - distClamped).toLocaleString()}m to Garrison #${nextIdx}`;
    } else if (distClamped < TRACK_LENGTH) {
      els.hudNextOutpost.textContent = `${(TRACK_LENGTH - distClamped).toLocaleString()}m to Salvation Viaduct`;
    } else {
      els.hudNextOutpost.textContent = 'SALVATION VIADUCT REACHED';
    }

    // Finale Drawbridge bar
    if (train.dist >= TRACK_LENGTH - 80) {
      els.hudFinaleBar.classList.remove('hidden');
      els.hudFinaleFill.style.width = `${state.finale.progress}%`;
      els.hudFinaleText.textContent = state.finale.bridgeLowered
        ? 'DRAWBRIDGE LOWERED! DRIVE TRAIN ACROSS TO WIN!'
        : state.finale.siegeActive
        ? `SIEGE IN PROGRESS: ${Math.floor(state.finale.progress)}% — HOLD [E] ON WINCH TO SPEED UP!`
        : 'PULL WINCH [E] ON LEFT PLATFORM TO LOWER DRAWBRIDGE!';
    } else {
      els.hudFinaleBar.classList.add('hidden');
    }

    // Mechanical 24h Clock Dial
    const hour = Math.floor(state.timeOfDay);
    const min = Math.floor((state.timeOfDay % 1) * 60);
    els.hudTimeLabel.textContent = `DAY ${state.dayCount} • ${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    const rotDeg = (state.timeOfDay / 24) * 360 - 180;
    els.clockSkyDisc.setAttribute('transform', `rotate(${rotDeg} 40 40)`);

    if (state.isBloodMoon && state.nightFactor > 0.35) {
      els.hudPhaseLabel.textContent = 'BLOOD ECLIPSE NIGHT';
      els.hudPhaseLabel.style.color = '#ff5744';
    } else if (state.nightFactor > 0.55) {
      els.hudPhaseLabel.textContent = 'Pitch-Black Night';
      els.hudPhaseLabel.style.color = '#9eb6df';
    } else if (state.nightFactor > 0.15) {
      els.hudPhaseLabel.textContent = 'Amber Dusk / Dawn';
      els.hudPhaseLabel.style.color = '#e3a252';
    } else {
      els.hudPhaseLabel.textContent = 'Ash-Lit Day';
      els.hudPhaseLabel.style.color = '#b69e79';
    }

    if (state.classDef?.hasPocketWatch) {
      els.hudPocketWatch.classList.remove('hidden');
      const isDay = state.timeOfDay >= 6 && state.timeOfDay < 19;
      const targetH = isDay ? 19 : 6;
      const hrsLeft = (targetH - state.timeOfDay + 24) % 24;
      const secLeft = Math.round((hrsLeft / 24) * 240);
      els.hudPocketWatch.textContent = `${isDay ? 'Dusk' : 'Dawn'} in ${secLeft}s`;
    } else {
      els.hudPocketWatch.classList.add('hidden');
    }

    // Cash, Co-op Squad (Separate Wallets) & AI Crew
    els.hudCash.textContent = `$${state.cash.toLocaleString()}`;
    if (els.hudSquadList) {
      const mates = state.net?.getRemotePlayersList?.() || [];
      if (mates.length) {
        els.hudSquadList.innerHTML = mates
          .map(
            (m) =>
              `<div class="crew-pill squad-pill ${m.downed ? 'down' : ''}">
                <span>${m.name}</span>
                <span>${m.downed ? 'DOWN' : `${Math.ceil(m.hp)}HP • $${m.cash}`}</span>
              </div>`
          )
          .join('');
      } else {
        els.hudSquadList.innerHTML = '';
      }
    }
    if (state.crew.length) {
      els.hudCrewList.innerHTML = state.crew
        .map(
          (c) =>
            `<div class="crew-pill ${c.alive ? '' : 'down'}">
              <span>${c.role === 'engineer' ? '⚙' : '⌖'} ${c.role === 'engineer' ? 'Eng' : 'Guard'} (${state.crewMgr.stance === 'HOLD_TRAIN' ? 'Train' : 'Follow'})</span>
              <span>${c.alive ? `${Math.ceil(c.hp)}HP` : 'DOWN'}</span>
            </div>`
        )
        .join('');
    } else {
      els.hudCrewList.innerHTML = '<div class="muted-text" style="font-size:0.74rem;">Crew: None (Hire at 10km Garrison)</div>';
    }

    // Vitals
    els.hudHpFill.style.width = `${(player.hp / player.maxHp) * 100}%`;
    els.hudHpText.textContent = `${Math.ceil(player.hp)}/${player.maxHp}`;
    els.hudStamFill.style.width = `${(player.stamina / player.maxStamina) * 100}%`;
    els.hudStamText.textContent = `${Math.round(player.stamina)}`;
    els.hudFuelFill.style.width = `${(train.boilerFuel / train.maxFuel) * 100}%`;
    els.hudFuelText.textContent = `${Math.round(train.boilerFuel)}%`;

    els.hudTrainMeta.textContent = `SPD: ${Math.round(train.speed)} m/s • ${THROTTLE_LABELS[train.throttleIndex]}${train.brakeEngaged ? ' [BRAKE]' : ''}`;

    const statuses = [];
    if (player.bleedTimer > 0 && !state.classDef?.bleedImmune) statuses.push('BLEEDING');
    if (player.burnTimer > 0 && !state.classDef?.fireImmune) statuses.push('BURNING');
    if (player.headlampOn) statuses.push('HEADLAMP ON');
    if (player.mountedTurret) statuses.push('GATLING MOUNTED');
    els.hudStatusEffects.innerHTML = statuses.map((s) => `<span class="status-tag">${s}</span>`).join('');

    // Hotbar & Ammo
    const activeSlot = player.hotbar[player.activeSlot];
    const activeDef = activeSlot ? ITEM_DEFS[activeSlot.defId] : null;
    if (activeDef && activeDef.category === 'weapon' && !activeDef.isMelee) {
      els.hudAmmoReadout.classList.remove('hidden');
      els.hudAmmoReadout.textContent = `${activeDef.name}: ${activeSlot.mag} / ${player.ammo[activeDef.ammoType] || 0}`;
    } else if (player.carriedItem) {
      els.hudAmmoReadout.classList.remove('hidden');
      const weldHint = player.carriedItem.def.weldable ? ' • [R] Weld • [RMB] Rotate' : '';
      els.hudAmmoReadout.textContent = `Carrying: ${player.carriedItem.def.name} ([LMB/G] Drop${weldHint})`;
    } else {
      els.hudAmmoReadout.classList.add('hidden');
    }

    els.hudHotbar.innerHTML = player.hotbar
      .map((slot, idx) => {
        const d = slot ? ITEM_DEFS[slot.defId] : null;
        const countStr = slot
          ? d.magSize !== undefined
            ? `${slot.mag}/${d.magSize}`
            : slot.count > 1
            ? `×${slot.count}`
            : ''
          : '';
        return `<div class="hotbar-slot ${idx === player.activeSlot ? 'active' : ''}" data-slot="${idx}">
          <span class="slot-key">${idx + 1}</span>
          <span class="slot-name">${d ? d.name : '—'}</span>
          <span class="slot-count">${countStr}</span>
        </div>`;
      })
      .join('');

    els.hudSackPill.textContent = `[Tab] Sack: ${state.itemMgr.sack.length} / ${SACK_CAPACITY}`;

    // Hitmarker & Reload
    if (hitmarkerTimer > 0) {
      hitmarkerTimer -= dt;
      if (hitmarkerTimer <= 0) els.hitmarker.classList.add('hidden');
    }
    const relProg = state.combat.reloadProgress;
    if (relProg !== null) {
      els.reloadRing.classList.remove('hidden');
      els.reloadRing.textContent = `RELOADING ${Math.round(relProg * 100)}%`;
    } else {
      els.reloadRing.classList.add('hidden');
    }

    // Bounty Hunter Wanted Ledger hover
    if (player.hoveredEnemy) {
      const bVal = Math.round(player.hoveredEnemy.def.bountyValue * (state.classDef?.bountyCashMult || 1));
      els.enemyBountyTag.classList.remove('hidden');
      els.enemyBountyTag.textContent = `${player.hoveredEnemy.def.name} • Bounty: $${bVal} (${Math.ceil(player.hoveredEnemy.hp)} HP)`;
    } else {
      els.enemyBountyTag.classList.add('hidden');
    }

    // Crosshair Interaction Prompt
    const hit = player.hoveredTarget;
    if (hit && !state.modalOpen) {
      let title = '';
      let sub = '';
      if (hit.kind === 'cab' || hit.kind === 'world_interactable') {
        title = hit.data.label;
        sub = hit.data.sublabel;
      } else if (hit.kind === 'item') {
        const it = hit.item;
        if (it.isWelded) {
          title = `${it.def.name} (Welded ${Math.round(it.durability)}/${it.maxDurability} HP)`;
          sub = it.defId === 'gatling_turret' ? '[E] Mount Gatling • [R] Unweld' : '[R] Unweld';
        } else {
          const valStr = it.def.value ? ` • $${it.def.value}` : '';
          const fuelStr = it.def.fuel ? ` • Fuel +${it.def.fuel}%` : '';
          title = `${it.def.name}${valStr}${fuelStr}`;
          sub = it.def.size === 'small' ? '[E] Carry • [F] Stow in Sack' : '[E] Carry (Large)';
        }
      } else if (hit.kind === 'ore') {
        const oreName = hit.node.def?.name || `${hit.node.kind === 'gold' ? 'Gold' : 'Coal'} Vein`;
        title = `${oreName} (${Math.ceil(hit.node.hp)}/${hit.node.maxHp} HP)`;
        sub = '[LMB] Strike / Shoot • [E] Chip Ore • Dynamite';
      }
      if (title) {
        els.interactPrompt.classList.remove('hidden');
        els.interactPrompt.innerHTML = `<div class="p-title">${title}</div><div class="p-sub">${sub}</div>`;
      } else {
        els.interactPrompt.classList.add('hidden');
      }
    } else {
      els.interactPrompt.classList.add('hidden');
    }
  }

  function renderRoomSeats(info) {
    if (!els.roomSeatsGrid) return;
    const roster = info?.roster || [];
    const fillBots = !!info?.fillWithBots;
    let botsRemaining = fillBots ? Math.max(0, Math.min(2, 4 - roster.length)) : 0;
    const botNames = ['Rifleman Guard (Bot)', 'Steam Engineer (Bot)'];
    let botCursor = 0;

    els.roomSeatsGrid.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const seat = document.createElement('div');
      const player = roster[i];
      if (player) {
        const clsName = CLASS_DEFS[player.classId]?.shortName || player.classId || 'Crew';
        seat.className = 'seat-card filled';
        seat.innerHTML = `
          <div><b>Seat ${i + 1}: ${player.name}</b></div>
          <div class="muted-text">${player.role === 'host' ? 'Host' : 'Teammate'} • ${clsName}</div>
        `;
      } else if (botsRemaining > 0) {
        botsRemaining--;
        seat.className = 'seat-card bot';
        seat.innerHTML = `
          <div><b>Seat ${i + 1}: ${botNames[botCursor++ % botNames.length]}</b></div>
          <div class="muted-text">AI Helper Bot</div>
        `;
      } else {
        seat.className = 'seat-card';
        seat.innerHTML = `
          <div><b>Seat ${i + 1}: Open</b></div>
          <div class="muted-text">Waiting to join...</div>
        `;
      }
      els.roomSeatsGrid.appendChild(seat);
    }
  }

  async function refreshHostSeatOffer(seatId, forceNew = false) {
    activeRtcSeatId = seatId;
    els.roomSeatTabs?.querySelectorAll('[data-seat]').forEach((btn) => {
      btn.classList.toggle('active-dbg', Number(btn.dataset.seat) === seatId);
    });
    if (!netRef || netRef.transport !== 'rtc') return;
    if (!forceNew && seatOfferCache.has(seatId)) {
      currentOfferToken = seatOfferCache.get(seatId);
    } else {
      currentOfferToken = (await netRef.createOfflineInvite(seatId)) || '';
      if (currentOfferToken) seatOfferCache.set(seatId, currentOfferToken);
    }
    if (els.roomOfferQr && currentOfferToken) {
      renderQrToCanvas(els.roomOfferQr, currentOfferToken);
    }
  }

  async function handleJoinOfferToken(rawToken) {
    const token = String(rawToken || '').trim();
    if (!token || !netRef) return;
    try {
      const replyCode = await netRef.joinOfflineOffer(
        token,
        els.coopNameInput?.value,
        lastSaveRef?.selectedClass || 'doctor'
      );
      if (replyCode) {
        currentReplyToken = replyCode;
        els.roomJoinReplyBox?.classList.remove('hidden');
        if (els.joinReplyQr) renderQrToCanvas(els.joinReplyQr, replyCode);
        if (els.joinWaitStatus) {
          els.joinWaitStatus.textContent = 'Show this Reply QR (or Copy Code) to the Host to connect!';
        }
        addToast('Step 2 Reply Ready! Show QR or Send Code to Host.', 'good');
      }
    } catch (err) {
      addToast(err?.message || 'Invalid invite code. Try scanning again.', 'warn');
    }
  }

  function updateCoopLanInfo(info) {
    refreshOfflineBadge();
    if (els.roomLanUrl && info?.url) {
      els.roomLanUrl.textContent = `Share URL: ${info.url}`;
    }
    if (els.roomJoinLanBox) {
      els.roomJoinLanBox.classList.toggle('hidden', !info);
    }
    if (els.roomJoinRtcBox) {
      els.roomJoinRtcBox.classList.toggle('hidden', !!info);
    }
  }

  function updateCoopLobby(info) {
    const mode = info?.mode || 'solo';
    const transport = info?.transport || netRef?.transport || 'none';
    const roster = info?.roster || [];
    els.btnCoopHost?.classList.toggle('active-dbg', mode === 'host');
    els.btnCoopJoin?.classList.toggle('active-dbg', mode === 'client');
    if (els.chkHelperBots) {
      els.chkHelperBots.checked = mode === 'bots';
    }

    if (mode === 'solo' || mode === 'bots') {
      seatOfferCache.clear();
      currentOfferToken = '';
      currentReplyToken = '';
      lastLanQrText = '';
      if (els.btnLaunchRun) {
        els.btnLaunchRun.disabled = false;
        els.btnLaunchRun.textContent = mode === 'bots' ? 'PLAY SOLO + 2 BOTS' : 'BOARD THE CINDERLINE';
      }
      return;
    }

    if (!els.classScreen.classList.contains('hidden')) {
      els.modalCoopRoom?.classList.remove('hidden');
    }

    renderRoomSeats(info);
    const isHostMode = mode === 'host';
    els.roomHostPanel?.classList.toggle('hidden', !isHostMode);
    els.roomJoinPanel?.classList.toggle('hidden', isHostMode);

    if (isHostMode) {
      if (els.roomModalTitle) {
        els.roomModalTitle.textContent = transport === 'ws' ? 'Wi-Fi Room Ready!' : 'Offline Wi-Fi Room Ready!';
      }
      if (els.roomModeSub) {
        els.roomModeSub.textContent =
          transport === 'ws'
            ? 'Local Server Active • Teammates can scan the QR or type the 4-digit Room PIN'
            : 'No Server Needed! • Pair up to 3 teammates over local Wi-Fi using QR or Copy/Paste';
      }

      const useLan = transport === 'ws';
      els.roomLanBox?.classList.toggle('hidden', !useLan);
      els.roomRtcHostBox?.classList.toggle('hidden', useLan);

      if (useLan) {
        if (els.roomPinDisplay) els.roomPinDisplay.textContent = info.roomCode || '----';
        const qrTarget = info.joinUrl || info.lanUrl || window.location.origin;
        if (els.roomLanUrl) els.roomLanUrl.textContent = qrTarget;
        if (els.roomLanQr && qrTarget && qrTarget !== lastLanQrText) {
          lastLanQrText = qrTarget;
          renderQrToCanvas(els.roomLanQr, qrTarget);
        }
      } else {
        if (!currentOfferToken) {
          refreshHostSeatOffer(activeRtcSeatId, false);
        }
      }

      if (els.chkRoomFillBots) {
        els.chkRoomFillBots.checked = !!info.fillWithBots;
      }
      if (els.btnRoomStart) {
        els.btnRoomStart.textContent = `START GAME TOGETHER (${roster.length}P)!`;
      }
      if (els.btnLaunchRun) {
        els.btnLaunchRun.disabled = false;
        els.btnLaunchRun.textContent = `LAUNCH ${roster.length}P CO-OP RUN`;
      }
    } else {
      if (els.roomModalTitle) els.roomModalTitle.textContent = 'Join a Wi-Fi Room';
      if (els.roomModeSub) {
        els.roomModeSub.textContent = info?.lanAvailable
          ? 'Type the 4-digit Room PIN from Host, or pair Offline via QR / Code'
          : 'Offline Wi-Fi Pairing • Scan Host QR or paste Step 1 Invite Code';
      }
      els.roomJoinLanBox?.classList.toggle('hidden', !info?.lanAvailable);
      els.roomJoinRtcBox?.classList.toggle('hidden', !!info?.lanAvailable);
      const joined = (transport === 'ws' && !!info?.roomCode) || (transport === 'rtc' && roster.length > 0);
      if (joined && els.joinWaitStatus) {
        els.joinWaitStatus.textContent = info?.roomCode
          ? `Joined Room ${info.roomCode} (${roster.length}/4)! Waiting for Host to tap Start Game...`
          : `Connected to Host (${roster.length}/4)! Waiting for Host to tap Start Game...`;
      }
      if (els.btnLaunchRun) {
        els.btnLaunchRun.disabled = true;
        els.btnLaunchRun.textContent = 'WAITING FOR HOST TO START...';
      }
    }
  }

  function renderUpdaterSettings(snap) {
    if (!snap || !els.setCurVer) return;
    els.setCurVer.textContent = `v${snap.currentVersion}`;
    els.setLatVer.textContent = `v${snap.latestVersion}`;
    els.setUpdStatus.textContent = snap.lastCheckedAt
      ? `${snap.statusText} (Checked ${snap.lastCheckedAt})`
      : snap.statusText;
    if (els.chkAutoUpdate) els.chkAutoUpdate.checked = !!snap.autoUpdateEnabled;
    if (els.selInstallMode) els.selInstallMode.value = snap.installMode || 'idle';
    if (els.btnInstallUpdate) {
      els.btnInstallUpdate.classList.toggle('hidden', !snap.updateAvailable);
    }
    if (els.btnInstallApp) {
      els.btnInstallApp.textContent = snap.isStandalone ? 'App Installed' : 'Install App';
      els.btnInstallApp.disabled = !!snap.isStandalone;
    }
  }

  function openSettingsModal() {
    releasePointerLock();
    const st = getStateRef();
    closeAllModals(st);
    els.modalSettings?.classList.remove('hidden');
    if (st) {
      st.modalOpen = true;
      st.paused = true;
    }
  }

  function bindStaticControls(getState, net, updater, mobileCtrl) {
    getStateRef = getState;
    netRef = net || null;
    els.btnOpenSettings?.addEventListener('click', openSettingsModal);
    els.btnPauseSettings?.addEventListener('click', openSettingsModal);
    els.chkAutoUpdate?.addEventListener('change', () => updater?.setAutoUpdate(els.chkAutoUpdate.checked));
    els.selInstallMode?.addEventListener('change', () => updater?.setInstallMode(els.selInstallMode.value));
    if (els.selTouchMode && mobileCtrl) {
      els.selTouchMode.value = mobileCtrl.mode;
      els.selTouchMode.addEventListener('change', () => {
        mobileCtrl.setMode(els.selTouchMode.value);
        addToast(`Touch Controls: ${els.selTouchMode.value.toUpperCase()}`, 'info');
      });
    }
    els.hudHotbar?.addEventListener('click', (e) => {
      const slotEl = e.target.closest('.hotbar-slot');
      const st = getState();
      if (!slotEl || !st || !st.running || st.modalOpen) return;
      const idx = parseInt(slotEl.dataset.slot, 10);
      if (!Number.isNaN(idx)) {
        st.player.activeSlot = idx;
        st.combat?.onSlotChanged();
      }
    });
    els.hudSackPill?.addEventListener('click', () => {
      const st = getState();
      if (st && st.running && st.player.alive) {
        if (els.modalSack.classList.contains('hidden')) openSackModal(st);
        else closeAllModals(st);
      }
    });
    els.btnCheckUpdates?.addEventListener('click', () => updater?.checkForUpdates(true));
    els.btnInstallUpdate?.addEventListener('click', () => updater?.installUpdate());
    els.btnInstallApp?.addEventListener('click', () => updater?.promptInstallApp());
    if (els.coopNameInput && netRef) {
      els.coopNameInput.value = netRef.localName;
      els.coopNameInput.addEventListener('change', () => {
        netRef.updateProfile(els.coopNameInput.value, lastSaveRef?.selectedClass || 'doctor');
      });
    }
    window.addEventListener('online', refreshOfflineBadge);
    window.addEventListener('offline', refreshOfflineBadge);
    refreshOfflineBadge();

    els.chkHelperBots?.addEventListener('change', () => {
      netRef?.setBotMode(!!els.chkHelperBots.checked);
    });
    els.btnCoopHost?.addEventListener('click', async () => {
      openCoopRoomModal();
      await netRef?.hostRoom(els.coopNameInput?.value, lastSaveRef?.selectedClass || 'doctor');
    });
    els.btnCoopJoin?.addEventListener('click', () => {
      els.roomJoinReplyBox?.classList.add('hidden');
      if (els.joinWaitStatus) els.joinWaitStatus.textContent = '';
      openCoopRoomModal();
      netRef?.prepareJoinRoom(els.coopNameInput?.value, lastSaveRef?.selectedClass || 'doctor');
    });
    els.btnLeaveRoom?.addEventListener('click', () => {
      netRef?.disconnect();
      closeAllModals(getState());
    });
    els.chkRoomFillBots?.addEventListener('change', () => {
      netRef?.setFillWithBots(!!els.chkRoomFillBots.checked);
    });
    els.btnRoomStart?.addEventListener('click', () => {
      sound.ensureInit();
      closeAllModals(getState());
      callbacks.onStartRun();
    });
    els.btnJoinPin?.addEventListener('click', () => {
      const pin = els.joinPinInput?.value?.trim();
      if (!pin) {
        addToast('Enter the 4-digit Room PIN from the Host.', 'warn');
        return;
      }
      netRef?.joinPinRoom(pin, els.coopNameInput?.value, lastSaveRef?.selectedClass || 'doctor');
    });

    els.roomSeatTabs?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-seat]');
      if (!btn) return;
      const seatId = parseInt(btn.dataset.seat, 10);
      if (seatId >= 2 && seatId <= 4) {
        refreshHostSeatOffer(seatId, false);
      }
    });
    els.btnRegenOffer?.addEventListener('click', () => refreshHostSeatOffer(activeRtcSeatId, true));
    els.btnCopyOffer?.addEventListener('click', async () => {
      if (!currentOfferToken) return;
      try {
        await navigator.clipboard?.writeText(currentOfferToken);
        addToast(`Copied Step 1 Invite Code for Seat ${activeRtcSeatId}!`, 'good');
      } catch {
        addToast('Copy blocked — use the QR code above or allow clipboard access.', 'warn');
      }
    });
    els.btnHostAcceptReply?.addEventListener('click', async () => {
      const raw = els.hostReplyInput?.value?.trim();
      if (!raw) {
        addToast('Paste the Reply Code from your teammate first.', 'warn');
        return;
      }
      try {
        await netRef?.acceptOfflineReply(activeRtcSeatId, raw);
        if (els.hostReplyInput) els.hostReplyInput.value = '';
        addToast(`Accepted Seat ${activeRtcSeatId} Reply! Connecting...`, 'good');
      } catch (err) {
        addToast(err?.message || 'Invalid reply code.', 'warn');
      }
    });

    els.btnJoinPasteOffer?.addEventListener('click', () => {
      handleJoinOfferToken(els.joinOfferInput?.value);
    });
    els.btnCopyReply?.addEventListener('click', async () => {
      if (!currentReplyToken) return;
      try {
        await navigator.clipboard?.writeText(currentReplyToken);
        addToast('Copied Reply Code! Paste or send it to the Host.', 'good');
      } catch {
        addToast('Show the Reply QR above directly to the Host camera.', 'warn');
      }
    });

    els.btnHostScanReply?.addEventListener('click', () => {
      els.qrScannerBox?.classList.remove('hidden');
      startQrScanner(
        els.qrVideo,
        els.qrScanCanvas,
        async (code) => {
          stopScannerUI();
          if (els.hostReplyInput) els.hostReplyInput.value = code;
          try {
            await netRef?.acceptOfflineReply(activeRtcSeatId, code);
            addToast(`Scanned Seat ${activeRtcSeatId} Reply! Connecting...`, 'good');
          } catch (err) {
            addToast(err?.message || 'Scanned invalid reply code.', 'warn');
          }
        },
        (err) => {
          stopScannerUI();
          addToast(err?.message || 'Camera unavailable — use Copy/Paste code instead.', 'warn');
        }
      );
    });

    els.btnJoinScanOffer?.addEventListener('click', () => {
      els.qrScannerBox?.classList.remove('hidden');
      startQrScanner(
        els.qrVideo,
        els.qrScanCanvas,
        async (code) => {
          stopScannerUI();
          if (els.joinOfferInput) els.joinOfferInput.value = code;
          await handleJoinOfferToken(code);
        },
        (err) => {
          stopScannerUI();
          addToast(err?.message || 'Camera unavailable — use Copy/Paste code instead.', 'warn');
        }
      );
    });
    els.btnStopScan?.addEventListener('click', stopScannerUI);

    els.btnLaunchRun.addEventListener('click', () => {
      sound.ensureInit();
      callbacks.onStartRun();
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeAllModals(getState());
      });
    });

    els.btnToggleMute.addEventListener('click', () => {
      const m = sound.toggleMute();
      els.btnToggleMute.textContent = m ? 'Audio: MUTED' : 'Audio: ON';
    });

    els.btnPauseRestart.addEventListener('click', () => {
      closeAllModals(getState());
      callbacks.onStartRun();
    });

    els.btnPauseClasses.addEventListener('click', () => {
      callbacks.onReturnToClasses();
    });

    els.btnDebriefRetry.addEventListener('click', () => {
      callbacks.onStartRun();
    });

    els.btnDebriefClasses.addEventListener('click', () => {
      callbacks.onReturnToClasses();
    });

    // Debug panel toggles & playtest controls
    const toggleDbg = () => {
      const hidden = els.debugPanel.classList.toggle('hidden');
      if (!hidden) releasePointerLock();
    };
    els.btnHudDebug.addEventListener('click', toggleDbg);
    els.btnCloseDebug.addEventListener('click', () => els.debugPanel.classList.add('hidden'));

    document.querySelectorAll('.dbg-spd').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mult = parseFloat(btn.dataset.mult);
        const st = getState();
        if (st) st.debugSpeedMult = mult;
        document.querySelectorAll('.dbg-spd').forEach((b) => b.classList.toggle('active-dbg', b === btn));
        addToast(`Speed Multiplier set to ${mult}×`, 'info');
      });
    });

    document.getElementById('dbg-warp-1k').addEventListener('click', () => callbacks.onDebugWarp('plus1k'));
    document.getElementById('dbg-warp-rocks').addEventListener('click', () => callbacks.onDebugWarp('nextRocks'));
    document.getElementById('dbg-warp-house').addEventListener('click', () => callbacks.onDebugWarp('nextHouse'));
    document.getElementById('dbg-warp-raider').addEventListener('click', () => callbacks.onDebugWarp('nextRaider'));
    document.getElementById('dbg-warp-town').addEventListener('click', () => callbacks.onDebugWarp('nextTown'));
    document.getElementById('dbg-warp-outpost').addEventListener('click', () => callbacks.onDebugWarp('nextOutpost'));
    document.getElementById('dbg-warp-80k').addEventListener('click', () => callbacks.onDebugWarp('bastion'));

    document.getElementById('dbg-day').addEventListener('click', () => callbacks.onDebugTime('day'));
    document.getElementById('dbg-night').addEventListener('click', () => callbacks.onDebugTime('night'));
    document.getElementById('dbg-blood').addEventListener('click', () => callbacks.onDebugTime('blood'));
    document.getElementById('dbg-cash').addEventListener('click', () => callbacks.onDebugSupply('cash'));
    document.getElementById('dbg-fuel').addEventListener('click', () => callbacks.onDebugSupply('fuel'));
    document.getElementById('dbg-unlock').addEventListener('click', () => callbacks.onDebugSupply('unlock'));
  }

  return {
    showClassSelection,
    showInGameHUD,
    addToast,
    triggerHitmarker,
    triggerDamageFlash,
    isAnyModalOpen,
    closeAllModals,
    openSackModal,
    openEconomyModal,
    showDebrief,
    updateHUD,
    updateCoopLanInfo,
    updateCoopLobby,
    renderUpdaterSettings,
    bindStaticControls,
    toggleSackModal(stateArg) {
      const st = stateArg || getStateRef();
      if (els.modalSack.classList.contains('hidden')) openSackModal(st);
      else closeAllModals(st);
    },
    togglePause(stateArg) {
      const st = stateArg || getStateRef();
      if (els.modalPause.classList.contains('hidden')) {
        releasePointerLock();
        closeAllModals(st);
        els.modalPause.classList.remove('hidden');
        if (st) {
          st.modalOpen = true;
          st.paused = true;
        }
      } else {
        closeAllModals(st);
      }
    },
    toggleDebugPanel() {
      const hidden = els.debugPanel.classList.toggle('hidden');
      if (!hidden) releasePointerLock();
    },
  };
}
