import * as THREE from 'three';
import {
  FINALE_SIEGE_DURATION,
  OUTPOST_INTERVAL,
  RECENTER_THRESHOLD,
  TRACK_LENGTH,
  toSceneZ,
} from './config.js';
import { createMaterialLibrary } from './materials.js';
import { sound } from './audio.js';
import {
  CLASS_DEFS,
  checkNewUnlocks,
  getUnlockedSet,
  loadSaveData,
  persistSaveData,
} from './classes.js';
import { createTrainSystem } from './trainPhysics.js';
import { createItemManager } from './items.js';
import { createWorldManager } from './worldGen.js';
import { createPlayerController } from './playerController.js';
import { createCombatSystem } from './combat.js';
import { createEnemyManager } from './enemyAI.js';
import { createCrewManager } from './crewAI.js';
import { createEconomyManager } from './economy.js';
import { createUIManager } from './ui.js';
import { createNetworkManager } from './network.js';
import { createUpdaterManager } from './updater.js';
import { createMobileControls } from './mobileControls.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9dff0);
scene.fog = new THREE.FogExp2(0xd8e4ec, 0.0028);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 560);
scene.add(camera);

const hemiLight = new THREE.HemisphereLight(0xf7f2e8, 0xb8a68e, 1.25);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0xfff5e4, 1.45);
moonLight.position.set(35, 65, 25);
scene.add(moonLight);

const matLib = createMaterialLibrary();
const trainSys = createTrainSystem(scene, matLib);
const itemMgr = createItemManager(scene, matLib, trainSys);
const worldMgr = createWorldManager(scene, matLib, itemMgr);
const playerCtrl = createPlayerController(scene, camera, canvas, matLib, trainSys, itemMgr, worldMgr);
const combat = createCombatSystem(scene, camera, matLib, playerCtrl, itemMgr, worldMgr);
const enemyMgr = createEnemyManager(scene, matLib, itemMgr, trainSys, playerCtrl, worldMgr);
const crewMgr = createCrewManager(scene, matLib, trainSys, itemMgr, playerCtrl);
const economy = createEconomyManager(itemMgr, playerCtrl, crewMgr);

const net = createNetworkManager(scene, matLib, {
  onLanInfo(info) {
    ui?.updateCoopLanInfo(info);
  },
  onLobbyUpdate(info) {
    ui?.updateCoopLobby(info);
  },
  onLobbyError(msg) {
    ui?.addToast(msg, 'warn');
  },
  onToast(msg, kind) {
    ui?.addToast(msg, kind || 'info');
  },
  onRemoteRunStarted(runSeed, _roster, fillWithBots) {
    if (net.isHost) return;
    startRun(runSeed, !!fillWithBots);
  },
  onRemoteRunEnded(victory) {
    if (state && state.running) finishRun(victory, true);
  },
  onHostSnapshot(snap) {
    if (!state || !state.running || net.isHost) return;
    const t = snap.train;
    if (t) {
      if (Math.abs(t.dist - state.train.dist) > 4) {
        state.train.dist = t.dist;
      } else {
        state.train.dist += (t.dist - state.train.dist) * 0.45;
      }
      state.train.speed = t.speed;
      state.train.throttleIndex = t.throttleIndex;
      state.train.brakeEngaged = t.brakeEngaged;
      state.train.boilerFuel = t.boilerFuel;
    }
    if (snap.timeOfDay !== undefined) state.timeOfDay = snap.timeOfDay;
    if (snap.dayCount !== undefined) state.dayCount = snap.dayCount;
    if (snap.isBloodMoon !== undefined) state.isBloodMoon = snap.isBloodMoon;
    if (snap.finale) {
      state.finale.siegeActive = snap.finale.siegeActive;
      state.finale.progress = snap.finale.progress;
      state.finale.bridgeLowered = snap.finale.bridgeLowered;
    }
  },
  onClientAction(msg) {
    if (!state || !state.running || !net.isHost) return;
    if (msg.action === 'throttle') trainSys.adjustThrottle(msg.delta || 1);
    else if (msg.action === 'brake') trainSys.toggleBrake();
    else if (msg.action === 'whistle') {
      trainSys.blowWhistle(state);
      state.rallyCrewToTrain?.();
    } else if (msg.action === 'stoke' && typeof msg.fuel === 'number') {
      state.train.boilerFuel = Math.min(state.train.maxFuel, Math.max(state.train.boilerFuel, msg.fuel));
    } else if (msg.action === 'revive_player') {
      if (msg.targetId === net.playerId && !state.player.alive) {
        state.player.alive = true;
        state.player.hp = Math.round(state.player.maxHp * (msg.healPct || 0.5));
        state.notify(`Revived by ${msg.by || 'Teammate'}!`, 'good');
      } else {
        net.sendHostEvent({ event: 'revived', targetId: msg.targetId, healPct: msg.healPct, by: msg.by });
      }
    } else {
      const evName = msg.action === 'world_event' ? msg.event : msg.action;
      if (evName === 'ore_broken' && msg.nodeId) {
        worldMgr.applyRemoteOreBroken(msg.nodeId);
        net.sendHostEvent({ event: 'ore_broken', nodeId: msg.nodeId, senderId: msg.senderId || msg.fromId });
      } else if (evName === 'container_opened' && msg.containerId) {
        worldMgr.applyRemoteContainerOpened(msg.containerId);
        net.sendHostEvent({
          event: 'container_opened',
          containerId: msg.containerId,
          senderId: msg.senderId || msg.fromId,
        });
      } else if (evName === 'item_welded' && msg.defId) {
        itemMgr.spawnWeldedOnTrain(msg.defId, msg.lx, msg.ly, msg.lz, msg.rotY || 0, state);
        net.sendHostEvent({
          event: 'item_welded',
          defId: msg.defId,
          lx: msg.lx,
          ly: msg.ly,
          lz: msg.lz,
          rotY: msg.rotY || 0,
          senderId: msg.senderId || msg.fromId,
        });
      }
    }
  },
  onHostEvent(msg) {
    if (!state || !state.running) return;
    if (msg.senderId && msg.senderId === net.playerId) return;
    if (msg.event === 'revived' && msg.targetId === net.playerId) {
      state.player.alive = true;
      state.player.hp = Math.round(state.player.maxHp * (msg.healPct || 0.5));
      sound.playSmelt();
      state.notify(`Revived by ${msg.by || 'Teammate'}!`, 'good');
    } else if (msg.event === 'credit_sale' && msg.targetId === net.playerId) {
      const bonus = state.classDef?.bountyCashMult || 1.0;
      const earned = Math.round((msg.baseVal || 0) * bonus);
      if (earned > 0) {
        state.cash += earned;
        state.stats.cashEarned += earned;
        sound.playSmelt();
        state.notify(`Smelter Chute credited +$${earned} to your wallet!`, 'good');
      }
    } else if (msg.event === 'ore_broken' && msg.nodeId) {
      worldMgr.applyRemoteOreBroken(msg.nodeId);
    } else if (msg.event === 'container_opened' && msg.containerId) {
      worldMgr.applyRemoteContainerOpened(msg.containerId);
    } else if (msg.event === 'item_welded' && msg.defId) {
      itemMgr.spawnWeldedOnTrain(msg.defId, msg.lx, msg.ly, msg.lz, msg.rotY || 0, state);
    }
  },
  onPlayerLeft() {
    if (state?.running) state.notify('A co-op teammate disconnected.', 'warn');
  },
  onDisconnected() {
    ui?.updateCoopLobby({ mode: 'solo', roster: [], lanUrl: net.lanUrl });
  },
});

// Pooled Atmospheric Ashfall Particles
const ASH_COUNT = 320;
const ashGeo = new THREE.BufferGeometry();
const ashPositions = new Float32Array(ASH_COUNT * 3);
for (let i = 0; i < ASH_COUNT; i++) {
  ashPositions[i * 3] = (Math.random() - 0.5) * 70;
  ashPositions[i * 3 + 1] = Math.random() * 18;
  ashPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
}
ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPositions, 3));
const ashPoints = new THREE.Points(
  ashGeo,
  new THREE.PointsMaterial({
    color: 0xbcb6ad,
    size: 0.14,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  })
);
scene.add(ashPoints);

const saveData = loadSaveData();
let unlockedSet = getUnlockedSet(saveData);
let state = null;
let lastOutpostAnnounced = 0;

function updateAshfall(dt, st) {
  const posArr = ashGeo.attributes.position.array;
  const px = st.player.x;
  const pz = toSceneZ(st.player.dist, st.originDist);

  for (let i = 0; i < ASH_COUNT; i++) {
    const ix = i * 3;
    posArr[ix] += Math.sin(st.elapsed * 0.7 + i) * 0.7 * dt;
    posArr[ix + 1] -= (1.3 + (i % 5) * 0.25) * dt;
    posArr[ix + 2] += 0.5 * dt;

    if (posArr[ix + 1] < 0) posArr[ix + 1] = 18;
    if (posArr[ix] - px > 35) posArr[ix] -= 70;
    else if (posArr[ix] - px < -35) posArr[ix] += 70;
    if (posArr[ix + 2] - pz > 35) posArr[ix + 2] -= 70;
    else if (posArr[ix + 2] - pz < -35) posArr[ix + 2] += 70;
  }
  ashGeo.attributes.position.needsUpdate = true;
}

function recenterAll(st) {
  st.originDist = st.train.dist;
  window.__originDistCache = st.originDist;
  trainSys.recenter(st);
  worldMgr.recenter(st);
  itemMgr.recenter(st);
  enemyMgr.recenter(st);
  crewMgr.recenter(st);
  combat.recenter(st);
  st.net?.recenter(st);
}

function warpTrainAndPlayer(targetDist) {
  if (!state) return;
  const clamped = Math.max(12, Math.min(TRACK_LENGTH + 2, targetDist));
  const delta = clamped - state.train.dist;
  state.train.dist = clamped;
  state.train.speed = 0;
  state.train.frameDeltaDist = 0;

  if (state.player.onTrain) {
    state.player.dist += delta;
  } else {
    state.player.x = 0;
    state.player.y = 1.25;
    state.player.dist = clamped + 0.2;
    state.player.onTrain = true;
  }

  for (const it of itemMgr.worldItems) {
    if (it.onTrain && !it.isWelded) it.dist += delta;
  }
  for (const c of crewMgr.crew) {
    if (c.onTrain) c.dist += delta;
  }

  recenterAll(state);
  worldMgr.update(0, state);
}

const ui = createUIManager({
  onStartRun() {
    startRun();
  },
  onReturnToClasses() {
    if (state) state.running = false;
    ui.showClassSelection(saveData);
  },
  onDebugWarp(mode) {
    if (!state || !state.running) return;
    let target = state.train.dist;
    if (mode === 'plus1k') {
      target = state.train.dist + 1000;
    } else if (mode === 'nextRocks') {
      const nextR = worldMgr.findNextPoiDist(state.train.dist, 'rock_cluster');
      target = nextR ? nextR - 10 : state.train.dist + 300;
    } else if (mode === 'nextHouse') {
      const nextH = worldMgr.findNextPoiDist(state.train.dist, 'house');
      target = nextH ? nextH - 10 : state.train.dist + 450;
    } else if (mode === 'nextRaider') {
      const nextRa = worldMgr.findNextPoiDist(state.train.dist, 'raider_outpost');
      target = nextRa ? nextRa - 14 : state.train.dist + 1200;
    } else if (mode === 'nextTown') {
      const nextT = worldMgr.findNextPoiDist(state.train.dist, 'town');
      target = nextT ? nextT - 12 : state.train.dist + 1500;
    } else if (mode === 'nextOutpost') {
      const nextO = Math.floor(state.train.dist / OUTPOST_INTERVAL + 1) * OUTPOST_INTERVAL;
      target = Math.min(TRACK_LENGTH - 15, nextO - 10);
    } else if (mode === 'bastion') {
      target = TRACK_LENGTH - 18;
    }
    warpTrainAndPlayer(target);
    state.notify(`Warped to ${Math.floor(state.train.dist).toLocaleString()}m`, 'info');
  },
  onDebugTime(mode) {
    if (!state || !state.running) return;
    if (mode === 'day') {
      state.timeOfDay = 10.5;
      state.isBloodMoon = false;
      state.notify('Time set to Ash-Lit Day (10:30)', 'info');
    } else if (mode === 'night') {
      state.timeOfDay = 21.5;
      state.isBloodMoon = false;
      state.notify('Time set to Pitch-Black Night (21:30)', 'warn');
    } else if (mode === 'blood') {
      state.timeOfDay = 21.5;
      state.isBloodMoon = true;
      sound.playBloodMoonHorn();
      state.notify('BLOOD ECLIPSE TRIGGERED!', 'danger');
    }
  },
  onDebugSupply(kind) {
    if (!state || !state.running) return;
    if (kind === 'cash') {
      state.cash += 500;
      state.notify('Playtest: +$500 Cash granted', 'good');
    } else if (kind === 'fuel') {
      trainSys.addFuel(100);
      state.notify('Playtest: Boiler Fuel restored to 100%', 'good');
    } else if (kind === 'unlock') {
      saveData.debugUnlockAll = true;
      persistSaveData(saveData);
      unlockedSet = getUnlockedSet(saveData);
      state.notify('All 6 Classes unlocked for playtesting!', 'good');
    }
  },
});

function checkAndAnnounceUnlocks() {
  const newOnes = checkNewUnlocks(saveData, unlockedSet);
  persistSaveData(saveData);
  for (const cls of newOnes) {
    ui.addToast(`CLASS UNLOCKED: ${cls.name}!`, 'good');
  }
  return newOnes;
}

function finishRun(victory, fromRemote = false) {
  if (!state || !state.running) return;
  if (!victory && !fromRemote && net.isMultiplayer) {
    const aliveTeammates = net.getRemotePlayersList().filter((rp) => !rp.downed);
    if (aliveTeammates.length > 0) {
      state.notify('You are DOWNED! A teammate can revive you with [E]!', 'danger');
      return;
    }
  }
  state.running = false;
  if (!fromRemote && net.isMultiplayer && net.isHost) {
    net.broadcastRunEnd(victory);
  }
  saveData.totalRuns += 1;
  if (state.train.dist > saveData.bestDistance) {
    saveData.bestDistance = Math.floor(state.train.dist);
  }
  if (victory) {
    saveData.completedRuns += 1;
    saveData.bestDistance = TRACK_LENGTH;
  }
  const newlyUnlocked = checkAndAnnounceUnlocks();
  persistSaveData(saveData);
  ui.showDebrief(victory, state, newlyUnlocked);
}

function startRun(seedOverride = null, remoteFillBots = false) {
  const runSeed = seedOverride ?? (Date.now() & 0x7fffffff);
  if (net.isMultiplayer && net.isHost && seedOverride === null) {
    net.broadcastRunStart(runSeed);
  }

  trainSys.reset();
  itemMgr.clearAll();
  enemyMgr.clearAll();
  crewMgr.clearAll();
  combat.reset();
  worldMgr.reset(runSeed);

  const clsDef = CLASS_DEFS[saveData.selectedClass] || CLASS_DEFS.doctor;
  lastOutpostAnnounced = 0;

  state = {
    running: true,
    paused: false,
    modalOpen: false,
    elapsed: 0,
    originDist: trainSys.train.dist,
    timeOfDay: 8.5,
    dayCount: 1,
    nightFactor: 0,
    isBloodMoon: false,
    cash: 60,
    debugSpeedMult: 1,
    saveData,
    classDef: clsDef,
    stats: { kills: 0, bountiesSold: 0, cashEarned: 0 },
    finale: {
      siegeActive: false,
      progress: 0,
      bridgeLowered: false,
      cranking: false,
      crankSoundTimer: 0,
    },
    lights: { hemi: hemiLight, moon: moonLight },
    camera,
    train: trainSys.train,
    player: playerCtrl.player,
    enemies: enemyMgr.enemies,
    crew: crewMgr.crew,
    ui,
    itemMgr,
    worldMgr,
    playerCtrl,
    combat,
    crewMgr,
    economy,
    net,
    notify: (msg, kind) => ui.addToast(msg, kind),
    spawnEnemy: (defId, x, y, dist, opts) => enemyMgr.spawnEnemy(defId, x, y, dist, opts, state),
    damageEnemy: (e, dmg, isHead, src) => enemyMgr.damageEnemy(e, dmg, isHead, src, state),
    damageCrew: (c, dmg) => crewMgr.damageCrew(c, dmg, state),
    spawnTracer: (fromP, toP, col) => combat.spawnTracer(fromP, toP, col),
    toggleCrewStance: () => crewMgr.toggleStance(state),
    rallyCrewToTrain: () => crewMgr.rallyToTrain(state),
    triggerDamageFlash: () => ui.triggerDamageFlash(),
    checkAndAnnounceUnlocks,
    onPlayerDeath: () => finishRun(false),
    triggerFinaleWinch() {
      if (state.finale.bridgeLowered) return;
      if (!state.finale.siegeActive) {
        state.finale.siegeActive = true;
        sound.playBloodMoonHorn();
        state.notify('FINAL SIEGE STARTED! Hold off the hordes while the drawbridge lowers!', 'danger');
      } else {
        state.finale.progress = Math.min(100, state.finale.progress + 3.5);
        sound.playCrank();
      }
    },
  };

  playerCtrl.initForClass(clsDef);
  worldMgr.update(0, state);

  // Solo + AI Bots OR Host-enabled Fill Empty Seats with AI Bots
  const fillBots =
    net.mode === 'bots' ||
    ((net.mode === 'host' || net.mode === 'client') && (net.fillWithBots || remoteFillBots));
  let botsSpawned = 0;
  if (fillBots) {
    const humanCount = net.isMultiplayer ? Math.max(1, net.roster?.length || 1) : 1;
    const botSlots = Math.max(0, Math.min(2, 4 - humanCount));
    if (botSlots >= 1) {
      crewMgr.hireCrew('rifleman', -0.95, trainSys.train.dist - 3.6, state);
      botsSpawned++;
    }
    if (botSlots >= 2) {
      crewMgr.hireCrew('engineer', 0.95, trainSys.train.dist - 5.4, state);
      botsSpawned++;
    }
  }

  ui.showInGameHUD(state);
  ui.addToast(
    botsSpawned > 0
      ? `Boarded as ${clsDef.name} with ${botsSpawned} AI Helper Bot(s)! Press [V] to toggle Hold/Follow.`
      : `Boarded as ${clsDef.name}. Stoke firebox [E] & pull Throttle Lever!`,
    'info'
  );
}

function updateFinale(dt, st) {
  if (st.finale.siegeActive && !st.finale.bridgeLowered) {
    st.finale.cranking = st.player.crankHold;
    const rate = (100 / FINALE_SIEGE_DURATION) * (st.finale.cranking ? 1.85 : 1.0);
    st.finale.progress = Math.min(100, st.finale.progress + rate * dt);

    if (st.finale.cranking) {
      st.finale.crankSoundTimer += dt;
      if (st.finale.crankSoundTimer >= 0.7) {
        st.finale.crankSoundTimer = 0;
        sound.playCrank();
      }
    }

    if (st.finale.progress >= 100) {
      st.finale.bridgeLowered = true;
      sound.playWhistle(1.0);
      st.notify('SALVATION DRAWBRIDGE LOWERED! Drive across 80,060m to escape!', 'good');
    }
  }

  // Victory crossing
  if (st.finale.bridgeLowered && st.train.dist >= TRACK_LENGTH + 55) {
    finishRun(true);
  }
}

// Initialize bindings, updater & starting screen
const updater = createUpdaterManager({
  isBusy: () => !!(state && state.running && !state.paused),
  onChange: (snap) => ui.renderUpdaterSettings(snap),
  onToast: (msg, kind) => ui.addToast(msg, kind),
});
const mobileCtrl = createMobileControls(playerCtrl, {});

ui.bindStaticControls(() => state, net, updater, mobileCtrl);
playerCtrl.bindEvents(() => state);
mobileCtrl.bindEvents(() => state);
ui.showClassSelection(saveData);
net.fetchLanInfo().then((lanInfo) => {
  const roomPin = new URLSearchParams(window.location.search).get('room')?.trim();
  if (roomPin && lanInfo) {
    net.joinPinRoom(roomPin, net.localName, saveData.selectedClass || 'doctor');
  }
});
updater.init();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.__cinderline = {
  getState: () => state,
  warp: warpTrainAndPlayer,
  net,
};

// Main Render & Simulation Loop
let prevTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = (now - prevTime) / 1000;
  prevTime = now;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));

  if (state && state.running) {
    if (!state.paused) {
      state.elapsed += dt;

      if (Math.abs(state.train.dist - state.originDist) > RECENTER_THRESHOLD) {
        recenterAll(state);
      }

      trainSys.update(dt, state);
      worldMgr.update(dt, state);
      itemMgr.update(dt, state);
      economy.updateChutes(dt, state);
      playerCtrl.update(dt, state);
      combat.update(dt, state);
      enemyMgr.update(dt, state);
      crewMgr.update(dt, state);
      net.update(dt, state);
      updateFinale(dt, state);
      updateAshfall(dt, state);

      // Persist bestDistance milestones mid-run so Conductor (20km) unlocks live
      if (state.train.dist > saveData.bestDistance) {
        saveData.bestDistance = Math.floor(state.train.dist);
        if (saveData.bestDistance >= 20000 && !unlockedSet.has('conductor')) {
          checkAndAnnounceUnlocks();
        }
      }

      // Announce 10km Garrison Safezone entries
      const outpostIdx = Math.round(state.train.dist / OUTPOST_INTERVAL);
      if (
        outpostIdx >= 1 &&
        outpostIdx <= 7 &&
        Math.abs(state.train.dist - outpostIdx * OUTPOST_INTERVAL) < 42 &&
        lastOutpostAnnounced !== outpostIdx
      ) {
        lastOutpostAnnounced = outpostIdx;
        state.notify(`Entered Clockwork Garrison #${outpostIdx} (${outpostIdx * 10}km Safezone)`, 'good');
      }
    }

    sound.updateContinuous(dt, state.train, state.player, state.paused);
    ui.updateHUD(dt, state);
    mobileCtrl.update(state);
  } else {
    mobileCtrl.update(null);
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
