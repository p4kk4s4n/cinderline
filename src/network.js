import * as THREE from 'three';
import { ITEM_DEFS, toSceneZ } from './config.js';
import { CLASS_DEFS } from './classes.js';
import { sound } from './audio.js';

const CLASS_COLORS = {
  doctor: 0x3b5c4d,
  miner: 0x7b5832,
  conductor: 0x455873,
  bounty_hunter: 0x7a3832,
  alchemist: 0x995724,
  automaton: 0x8a7242,
};

function makeNameplateTexture(name, clsShort, hpText, isDowned) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = isDowned ? 'rgba(110, 24, 20, 0.88)' : 'rgba(34, 26, 20, 0.86)';
  ctx.fillRect(4, 4, 248, 56);
  ctx.strokeStyle = isDowned ? '#ff6b57' : '#dfa84c';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#fff2d8';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 128, 28, 232);
  ctx.fillStyle = isDowned ? '#ffb3a8' : '#e8be6b';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillText(isDowned ? 'DOWNED • [E] REVIVE' : `${clsShort} • ${hpText}`, 128, 49, 232);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNetworkManager(scene, matLib, callbacks) {
  const { mats } = matLib;

  let ws = null;
  let connected = false;
  let lanAvailable = false;
  let mode = 'solo'; // 'solo' | 'bots' | 'host' | 'client'
  let playerId = null;
  let hostId = null;
  let roster = [];
  let lanUrl = window.location.origin;
  let localName = `Player ${Math.floor(10 + Math.random() * 89)}`;

  const remotePlayers = new Map(); // id -> remote avatar + synced state
  let syncTimer = 0;
  let hostSnapTimer = 0;

  function buildRemoteAvatar(id, name, classId) {
    const g = new THREE.Group();
    const coatColor = CLASS_COLORS[classId] || 0x5c4a38;
    const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.72, metalness: 0.18 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.92, 0.4), coatMat);
    torso.position.y = 1.06;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), mats.timberLight);
    head.position.y = 1.72;
    g.add(head);

    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.22, 10), mats.brassTarnished);
    hat.position.y = 1.94;
    g.add(hat);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.08), mats.lanternGlass);
    visor.position.set(0, 1.73, -0.19);
    g.add(visor);

    const limbs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.22), mats.ironDark);
      leg.position.set(side * 0.17, 0.32, 0);
      g.add(leg);
      limbs.push(leg);
    }

    const clsShort = CLASS_DEFS[classId]?.shortName || 'Crew';
    const plateTex = makeNameplateTexture(name, clsShort, '100 HP', false);
    const plateMat = new THREE.SpriteMaterial({ map: plateTex, transparent: true, depthTest: false });
    const nameplate = new THREE.Sprite(plateMat);
    nameplate.position.set(0, 2.48, 0);
    nameplate.scale.set(1.9, 0.48, 1);
    g.add(nameplate);

    scene.add(g);
    return {
      id,
      name,
      classId,
      x: 0,
      y: 1.25,
      dist: 12.2,
      yaw: 0,
      targetX: 0,
      targetY: 1.25,
      targetDist: 12.2,
      targetYaw: 0,
      hp: 100,
      maxHp: 100,
      cash: 60,
      downed: false,
      walkPhase: 0,
      group: g,
      limbs,
      nameplate,
      lastPlateKey: '',
    };
  }

  function removeRemotePlayer(id) {
    const rp = remotePlayers.get(id);
    if (!rp) return;
    scene.remove(rp.group);
    remotePlayers.delete(id);
  }

  function clearRemotePlayers() {
    for (const id of Array.from(remotePlayers.keys())) {
      removeRemotePlayer(id);
    }
  }

  function send(obj) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      // Ignore transient send errors
    }
  }

  async function fetchLanInfo() {
    try {
      const res = await fetch('./api/lan-info', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        lanAvailable = true;
        lanUrl = data.url || window.location.origin;
        callbacks.onLanInfo?.(data);
        return data;
      }
    } catch {
      // Static hosting (e.g. GitHub Pages) without local Node.js WebSocket server
    }
    lanAvailable = false;
    callbacks.onLanInfo?.(null);
    return null;
  }

  function setBotMode(enabled) {
    disconnect();
    mode = enabled ? 'bots' : 'solo';
    callbacks.onLobbyUpdate?.({ mode, roster: [], lanUrl, lanAvailable });
  }

  function connect(wantHost, playerName, classId) {
    if (!lanAvailable) {
      setBotMode(true);
      callbacks.onLobbyError?.('Static web host detected — switched to Solo + AI Bots! Run "npm start" locally for Wi-Fi LAN Co-op.');
      return;
    }
    disconnect();
    localName = (playerName || localName).trim().slice(0, 18) || 'Engineer';
    mode = wantHost ? 'host' : 'client';

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}`;

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      callbacks.onLobbyError?.('WebSocket unavailable. Start game via server.mjs (start.bat).');
      mode = 'solo';
      return;
    }

    ws.addEventListener('open', () => {
      connected = true;
      send({ type: 'hello', wantHost, name: localName, classId });
    });

    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (msg.type === 'error') {
        callbacks.onLobbyError?.(msg.message || 'Connection refused.');
        disconnect();
        return;
      }

      if (msg.type === 'welcome') {
        playerId = msg.playerId;
        hostId = msg.hostId;
        mode = msg.isHost ? 'host' : 'client';
        roster = msg.roster || [];
        callbacks.onLobbyUpdate?.({ mode, playerId, hostId, roster, inGame: msg.inGame, lanUrl });
        if (msg.inGame && !msg.isHost && msg.runSeed) {
          callbacks.onRemoteRunStarted?.(msg.runSeed, roster);
        }
        return;
      }

      if (msg.type === 'lobby_update') {
        hostId = msg.hostId;
        mode = playerId === hostId ? 'host' : 'client';
        roster = msg.roster || [];
        callbacks.onLobbyUpdate?.({ mode, playerId, hostId, roster, inGame: msg.inGame, lanUrl });
        return;
      }

      if (msg.type === 'run_started') {
        roster = msg.roster || roster;
        callbacks.onRemoteRunStarted?.(msg.runSeed, roster);
        return;
      }

      if (msg.type === 'run_ended') {
        callbacks.onRemoteRunEnded?.(!!msg.victory);
        return;
      }

      if (msg.type === 'player_left') {
        removeRemotePlayer(msg.playerId);
        callbacks.onPlayerLeft?.(msg.playerId);
        return;
      }

      if (msg.type === 'player_state') {
        if (msg.playerId === playerId) return;
        let rp = remotePlayers.get(msg.playerId);
        if (!rp) {
          rp = buildRemoteAvatar(msg.playerId, msg.name || `Player ${msg.playerId}`, msg.classId || 'doctor');
          remotePlayers.set(msg.playerId, rp);
        }
        rp.name = msg.name || rp.name;
        rp.classId = msg.classId || rp.classId;
        rp.targetX = msg.x;
        rp.targetY = msg.y;
        rp.targetDist = msg.dist;
        rp.targetYaw = msg.yaw;
        rp.hp = msg.hp;
        rp.maxHp = msg.maxHp;
        rp.cash = msg.cash ?? rp.cash;
        rp.downed = !!msg.downed;
        return;
      }

      if (msg.type === 'host_snapshot' && mode === 'client') {
        callbacks.onHostSnapshot?.(msg);
        return;
      }

      if (msg.type === 'client_action' && mode === 'host') {
        callbacks.onClientAction?.(msg);
        return;
      }

      if (msg.type === 'host_event') {
        callbacks.onHostEvent?.(msg);
      }
    });

    ws.addEventListener('close', () => {
      connected = false;
      clearRemotePlayers();
      callbacks.onDisconnected?.();
    });

    ws.addEventListener('error', () => {
      callbacks.onLobbyError?.('Could not reach Wi-Fi Co-op server. Make sure server.mjs is running.');
    });
  }

  function disconnect() {
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      ws = null;
    }
    connected = false;
    mode = 'solo';
    playerId = null;
    hostId = null;
    roster = [];
    clearRemotePlayers();
  }

  function update(dt, state) {
    if (!connected || mode === 'solo' || !state || !state.running) return;

    // Broadcast local player state at ~18 Hz
    syncTimer += dt;
    if (syncTimer >= 0.055) {
      syncTimer = 0;
      send({
        type: 'player_state',
        name: localName,
        classId: state.classDef.id,
        x: Number(state.player.x.toFixed(2)),
        y: Number(state.player.y.toFixed(2)),
        dist: Number(state.player.dist.toFixed(2)),
        yaw: Number(state.player.yaw.toFixed(2)),
        hp: Math.ceil(state.player.hp),
        maxHp: state.player.maxHp,
        cash: state.cash,
        downed: !state.player.alive,
      });
    }

    // Host broadcasts authoritative world snapshot at ~12 Hz
    if (mode === 'host') {
      hostSnapTimer += dt;
      if (hostSnapTimer >= 0.085) {
        hostSnapTimer = 0;
        send({
          type: 'host_snapshot',
          train: {
            dist: Number(state.train.dist.toFixed(2)),
            speed: Number(state.train.speed.toFixed(2)),
            throttleIndex: state.train.throttleIndex,
            brakeEngaged: state.train.brakeEngaged,
            boilerFuel: Number(state.train.boilerFuel.toFixed(1)),
          },
          timeOfDay: Number(state.timeOfDay.toFixed(2)),
          dayCount: state.dayCount,
          isBloodMoon: state.isBloodMoon,
          finale: {
            siegeActive: state.finale.siegeActive,
            progress: Number(state.finale.progress.toFixed(1)),
            bridgeLowered: state.finale.bridgeLowered,
          },
        });
      }
    }

    // Interpolate remote player 3D avatars
    for (const rp of remotePlayers.values()) {
      const dx = rp.targetX - rp.x;
      const dy = rp.targetY - rp.y;
      const dd = rp.targetDist - rp.dist;
      const moveAmt = Math.hypot(dx, dd);

      if (moveAmt > 30) {
        rp.x = rp.targetX;
        rp.y = rp.targetY;
        rp.dist = rp.targetDist;
      } else {
        const lerp = Math.min(1, dt * 14);
        rp.x += dx * lerp;
        rp.y += dy * lerp;
        rp.dist += dd * lerp;
      }

      rp.yaw += (rp.targetYaw - rp.yaw) * Math.min(1, dt * 14);
      rp.group.position.set(rp.x, rp.y + (rp.downed ? 0.2 : 0), toSceneZ(rp.dist, state.originDist));
      rp.group.rotation.y = rp.yaw;
      rp.group.rotation.x = rp.downed ? Math.PI / 2 : 0;

      if (!rp.downed && moveAmt > 0.06) {
        rp.walkPhase += dt * 10;
        rp.limbs[0].rotation.x = Math.sin(rp.walkPhase) * 0.4;
        rp.limbs[1].rotation.x = -Math.sin(rp.walkPhase) * 0.4;
      } else {
        rp.limbs[0].rotation.x = 0;
        rp.limbs[1].rotation.x = 0;
      }

      const key = `${rp.name}|${rp.hp}|${rp.downed}`;
      if (key !== rp.lastPlateKey) {
        rp.lastPlateKey = key;
        const clsShort = CLASS_DEFS[rp.classId]?.shortName || 'Crew';
        const oldMap = rp.nameplate.material.map;
        rp.nameplate.material.map = makeNameplateTexture(rp.name, clsShort, `${rp.hp} HP`, rp.downed);
        rp.nameplate.material.needsUpdate = true;
        oldMap?.dispose();
      }
    }
  }

  function recenter(state) {
    for (const rp of remotePlayers.values()) {
      rp.group.position.z = toSceneZ(rp.dist, state.originDist);
    }
  }

  function getRemotePlayersList() {
    return Array.from(remotePlayers.values());
  }

  function findNearbyDownedTeammate(player) {
    for (const rp of remotePlayers.values()) {
      if (!rp.downed) continue;
      if (Math.hypot(rp.x - player.x, rp.dist - player.dist) <= 3.2) {
        return rp;
      }
    }
    return null;
  }

  return {
    get isMultiplayer() {
      return connected && (mode === 'host' || mode === 'client');
    },
    get isHost() {
      return mode === 'host' || mode === 'solo' || mode === 'bots';
    },
    get lanAvailable() {
      return lanAvailable;
    },
    get mode() {
      return mode;
    },
    get playerId() {
      return playerId;
    },
    get roster() {
      return roster;
    },
    get lanUrl() {
      return lanUrl;
    },
    get localName() {
      return localName;
    },
    fetchLanInfo,
    setBotMode,
    connect,
    disconnect,
    updateProfile(name, classId) {
      localName = (name || localName).trim().slice(0, 18) || 'Engineer';
      if (connected) send({ type: 'update_profile', name: localName, classId });
    },
    broadcastRunStart(runSeed) {
      if (connected && mode === 'host') send({ type: 'start_run', runSeed });
    },
    broadcastRunEnd(victory) {
      if (connected && mode === 'host') send({ type: 'end_run', victory });
    },
    sendClientAction(action, payload = {}) {
      if (connected && mode === 'client') {
        send({ type: 'client_action', action, ...payload });
      }
    },
    sendHostEvent(evObj) {
      if (connected && mode === 'host') {
        send({ type: 'host_event', ...evObj });
      }
    },
    reviveTeammate(rp, state) {
      if (!rp || !rp.downed) return false;
      const healPct = state.classDef?.id === 'doctor' ? 0.75 : 0.5;
      if (mode === 'host') {
        send({ type: 'host_event', event: 'revived', targetId: rp.id, healPct, by: localName });
      } else {
        send({ type: 'client_action', action: 'revive_player', targetId: rp.id, healPct, by: localName });
      }
      sound.playSmelt();
      state.notify(`Revived ${rp.name}!`, 'good');
      return true;
    },
    findNearbyDownedTeammate,
    getRemotePlayersList,
    update,
    recenter,
    clearRemotePlayers,
  };
}
