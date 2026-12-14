import * as THREE from 'three';
import { toSceneZ } from './config.js';
import { CLASS_DEFS } from './classes.js';
import { sound } from './audio.js';
import { createOfflineRtcManager } from './offlineRtc.js';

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
  ctx.fillStyle = isDowned ? 'rgba(110, 24, 20, 0.9)' : 'rgba(34, 26, 20, 0.88)';
  ctx.beginPath();
  ctx.roundRect(4, 4, 248, 56, 12);
  ctx.fill();
  ctx.strokeStyle = isDowned ? '#ff6b57' : '#dfa84c';
  ctx.lineWidth = 4;
  ctx.stroke();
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
  let transport = 'none'; // 'none' | 'ws' | 'rtc'
  let lanAvailable = false;
  let mode = 'solo'; // 'solo' | 'bots' | 'host' | 'client'
  let playerId = null;
  let hostId = null;
  let roomCode = '';
  let joinUrl = '';
  let roster = [];
  let lanUrl = window.location.origin;
  let localName = `Player ${Math.floor(10 + Math.random() * 89)}`;
  let localClassId = 'doctor';
  let fillWithBots = false;
  let activeRunSeed = null;

  // Offline WebRTC seat state (seats 2..4)
  const rtcProfiles = new Map(); // seatId -> { id, role, name, classId }

  const remotePlayers = new Map(); // id -> remote avatar + synced state
  let syncTimer = 0;
  let hostSnapTimer = 0;

  const rtc = createOfflineRtcManager({
    onPeerOpen(peerId) {
      if (mode === 'host') {
        if (!rtcProfiles.has(peerId)) {
          rtcProfiles.set(peerId, { id: peerId, role: 'client', name: `Friend ${peerId}`, classId: 'miner' });
        }
        rtc.sendTo(peerId, {
          type: 'welcome',
          playerId: peerId,
          hostId: 1,
          inGame: activeRunSeed !== null,
          runSeed: activeRunSeed,
          roster: buildRtcRoster(),
        });
        broadcastRtcLobby();
        callbacks.onToast?.(`Friend joined Seat ${peerId}!`, 'good');
      } else if (mode === 'client') {
        rtc.sendTo(1, { type: 'hello_rtc', name: localName, classId: localClassId });
      }
    },
    onMessage(peerId, msg) {
      handleTransportMessage(peerId, msg);
    },
    onPeerClose(peerId) {
      rtcProfiles.delete(peerId);
      removeRemotePlayer(peerId);
      if (mode === 'host') {
        rtc.broadcast({ type: 'player_left', playerId: peerId });
        broadcastRtcLobby();
      } else {
        callbacks.onToast?.('Host disconnected from Wi-Fi room.', 'warn');
      }
    },
  });

  function buildRtcRoster() {
    const list = [{ id: 1, role: 'host', name: localName, classId: localClassId }];
    for (const p of rtcProfiles.values()) list.push(p);
    return list;
  }

  function broadcastRtcLobby() {
    roster = buildRtcRoster();
    rtc.broadcast({
      type: 'lobby_update',
      hostId: 1,
      maxPlayers: 4,
      inGame: activeRunSeed !== null,
      runSeed: activeRunSeed,
      roster,
    });
    emitLobby();
  }

  function emitLobby() {
    callbacks.onLobbyUpdate?.({
      mode,
      transport,
      lanAvailable,
      playerId,
      hostId,
      roomCode,
      joinUrl,
      roster,
      lanUrl,
      fillWithBots,
    });
  }

  function buildRemoteAvatar(id, name, classId) {
    const g = new THREE.Group();
    const coatColor = CLASS_COLORS[classId] || 0x5c4a38;
    const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.65, metalness: 0.16 });

    // Sculpted Capsule torso & shoulders
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.44, 6, 14), coatMat);
    torso.position.y = 1.06;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), mats.timberLight);
    head.position.y = 1.72;
    g.add(head);

    // Distinct smooth class headgear
    if (classId === 'doctor') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.04, 18), mats.ironDark);
      brim.position.y = 1.88;
      g.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.2, 16), mats.ironDark);
      crown.position.y = 1.98;
      g.add(crown);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 12), mats.timberCharred);
      beak.rotation.x = -Math.PI / 2;
      beak.position.set(0, 1.7, -0.25);
      g.add(beak);
    } else if (classId === 'automaton') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), mats.brassTarnished);
      dome.position.y = 1.73;
      g.add(dome);
    } else {
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, 0.19, 18), mats.brassTarnished);
      hat.position.y = 1.92;
      g.add(hat);
    }

    const visor = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.18, 4, 8), mats.lanternGlass);
    visor.rotation.z = Math.PI / 2;
    visor.position.set(0, 1.74, -0.19);
    g.add(visor);

    const limbs = [];
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.42, 6, 10), mats.ironDark);
      leg.position.set(side * 0.16, 0.34, 0);
      g.add(leg);
      limbs.push(leg);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.38, 6, 10), coatMat);
      arm.position.set(side * 0.36, 1.1, 0);
      g.add(arm);
    }

    const clsShort = CLASS_DEFS[classId]?.shortName || 'Crew';
    const plateTex = makeNameplateTexture(name, clsShort, '100 HP', false);
    const plateMat = new THREE.SpriteMaterial({ map: plateTex, transparent: true, depthTest: false });
    const nameplate = new THREE.Sprite(plateMat);
    nameplate.position.set(0, 2.48, 0);
    nameplate.scale.set(1.9, 0.48, 1);
    g.add(nameplate);

    g.traverse((c) => {
      if (c.isMesh) c.castShadow = true;
    });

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

  function sendPacket(obj) {
    if (transport === 'ws') {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      try {
        ws.send(JSON.stringify(obj));
      } catch {
        // ignore
      }
    } else if (transport === 'rtc') {
      if (mode === 'host') {
        rtc.broadcast(obj);
      } else if (mode === 'client') {
        rtc.sendTo(1, obj);
      }
    }
  }

  function handleTransportMessage(fromPeerId, msg) {
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'hello_rtc' && transport === 'rtc' && mode === 'host') {
      rtcProfiles.set(fromPeerId, {
        id: fromPeerId,
        role: 'client',
        name: String(msg.name || `Friend ${fromPeerId}`).slice(0, 18),
        classId: String(msg.classId || 'miner'),
      });
      broadcastRtcLobby();
      return;
    }

    if (msg.type === 'error') {
      callbacks.onLobbyError?.(msg.message || 'Connection refused.');
      disconnect();
      return;
    }

    if (msg.type === 'welcome') {
      connected = true;
      playerId = msg.playerId;
      hostId = msg.hostId;
      roomCode = msg.roomCode || roomCode;
      joinUrl = msg.joinUrl || joinUrl;
      mode = msg.isHost || playerId === hostId ? 'host' : 'client';
      roster = msg.roster || [];
      emitLobby();
      if (msg.inGame && mode === 'client' && msg.runSeed) {
        callbacks.onRemoteRunStarted?.(msg.runSeed, roster);
      }
      return;
    }

    if (msg.type === 'lobby_update') {
      hostId = msg.hostId;
      roomCode = msg.roomCode || roomCode;
      joinUrl = msg.joinUrl || joinUrl;
      mode = playerId === hostId ? 'host' : 'client';
      roster = msg.roster || [];
      emitLobby();
      return;
    }

    if (msg.type === 'run_started') {
      roster = msg.roster || roster;
      callbacks.onRemoteRunStarted?.(msg.runSeed, roster, !!msg.fillWithBots);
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

    if (msg.type === 'update_profile' && transport === 'rtc' && mode === 'host') {
      const prof = rtcProfiles.get(fromPeerId);
      if (prof) {
        if (msg.name) prof.name = String(msg.name).slice(0, 18);
        if (msg.classId) prof.classId = String(msg.classId);
        broadcastRtcLobby();
      }
      return;
    }

    if (msg.type === 'player_state') {
      const senderId = transport === 'rtc' && mode === 'host' ? fromPeerId : msg.playerId;
      if (!senderId || senderId === playerId) return;
      if (transport === 'rtc' && mode === 'host') {
        msg.playerId = senderId;
        rtc.broadcast(msg, senderId);
      }
      let rp = remotePlayers.get(senderId);
      if (!rp) {
        rp = buildRemoteAvatar(senderId, msg.name || `Player ${senderId}`, msg.classId || 'doctor');
        remotePlayers.set(senderId, rp);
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
      if (transport === 'rtc') msg.playerId = fromPeerId;
      callbacks.onClientAction?.(msg);
      return;
    }

    if (msg.type === 'host_event') {
      if (msg.targetId && msg.targetId !== playerId) return;
      callbacks.onHostEvent?.(msg);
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
      // Static web host / offline PWA -> uses Offline WebRTC LAN Co-op
    }
    lanAvailable = false;
    callbacks.onLanInfo?.(null);
    return null;
  }

  function setBotMode(enabled) {
    disconnect();
    mode = enabled ? 'bots' : 'solo';
    emitLobby();
  }

  function connectWs(wantHost, pinCode, playerName, classId) {
    disconnect();
    localName = (playerName || localName).trim().slice(0, 18) || 'Engineer';
    localClassId = classId || localClassId;
    transport = 'ws';
    mode = wantHost ? 'host' : 'client';

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}`;

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      callbacks.onLobbyError?.('WebSocket unavailable.');
      disconnect();
      return;
    }

    ws.addEventListener('open', () => {
      connected = true;
      sendPacket({
        type: 'hello',
        wantHost,
        roomCode: pinCode || '',
        name: localName,
        classId: localClassId,
      });
    });

    ws.addEventListener('message', (ev) => {
      try {
        handleTransportMessage(null, JSON.parse(ev.data));
      } catch {
        // ignore
      }
    });

    ws.addEventListener('close', () => {
      if (transport === 'ws') {
        connected = false;
        clearRemotePlayers();
        callbacks.onDisconnected?.();
      }
    });

    ws.addEventListener('error', () => {
      callbacks.onLobbyError?.('Could not reach local Wi-Fi server.');
    });
  }

  function hostRoom(playerName, classId) {
    localName = (playerName || localName).trim().slice(0, 18) || 'Engineer';
    localClassId = classId || localClassId;

    if (lanAvailable) {
      connectWs(true, '', localName, localClassId);
      return;
    }

    // Offline / Static PWA Host Room via WebRTC LAN
    disconnect();
    transport = 'rtc';
    mode = 'host';
    connected = true;
    playerId = 1;
    hostId = 1;
    roomCode = 'WIFI-QR';
    joinUrl = '';
    rtcProfiles.clear();
    roster = buildRtcRoster();
    emitLobby();
  }

  function prepareJoinRoom(playerName, classId) {
    localName = (playerName || localName).trim().slice(0, 18) || 'Engineer';
    localClassId = classId || localClassId;
    if (!lanAvailable) {
      disconnect();
      transport = 'rtc';
      mode = 'client';
      connected = false;
      emitLobby();
    } else {
      mode = 'client';
      transport = 'ws';
      emitLobby();
    }
  }

  function joinPinRoom(pin, playerName, classId) {
    connectWs(false, pin, playerName, classId);
  }

  async function createOfflineInvite(seatId) {
    return rtc.createHostInvite(seatId);
  }

  async function acceptOfflineReply(seatId, answerCode) {
    await rtc.acceptHostReply(seatId, answerCode);
  }

  async function joinOfflineOffer(offerCode, playerName, classId) {
    localName = (playerName || localName).trim().slice(0, 18) || 'Engineer';
    localClassId = classId || localClassId;
    transport = 'rtc';
    mode = 'client';
    connected = true;
    const reply = await rtc.acceptOfferAsClient(offerCode);
    emitLobby();
    return reply;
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
    rtc.closeAll();
    rtcProfiles.clear();
    connected = false;
    transport = 'none';
    mode = 'solo';
    playerId = null;
    hostId = null;
    roomCode = '';
    joinUrl = '';
    activeRunSeed = null;
    roster = [];
    clearRemotePlayers();
  }

  function update(dt, state) {
    if (!state || !state.running) return;
    if (mode !== 'host' && mode !== 'client') return;
    if (transport === 'ws' && !connected) return;
    if (transport === 'rtc' && rtc.connectedCount === 0 && mode === 'host') return;

    syncTimer += dt;
    if (syncTimer >= 0.055) {
      syncTimer = 0;
      sendPacket({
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

    if (mode === 'host') {
      hostSnapTimer += dt;
      if (hostSnapTimer >= 0.085) {
        hostSnapTimer = 0;
        sendPacket({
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
      return (mode === 'host' || mode === 'client') && (transport === 'ws' ? connected : rtc.connectedCount > 0 || connected);
    },
    get isHost() {
      return mode === 'host' || mode === 'solo' || mode === 'bots';
    },
    get lanAvailable() {
      return lanAvailable;
    },
    get transport() {
      return transport;
    },
    get mode() {
      return mode;
    },
    get playerId() {
      return playerId;
    },
    get roomCode() {
      return roomCode;
    },
    get joinUrl() {
      return joinUrl;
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
    get fillWithBots() {
      return fillWithBots;
    },
    setFillWithBots(val) {
      fillWithBots = !!val;
      emitLobby();
    },
    fetchLanInfo,
    setBotMode,
    hostRoom,
    prepareJoinRoom,
    joinPinRoom,
    createOfflineInvite,
    acceptOfflineReply,
    joinOfflineOffer,
    disconnect,
    updateProfile(name, classId) {
      localName = (name || localName).trim().slice(0, 18) || 'Engineer';
      if (classId) localClassId = classId;
      if (mode === 'host' || mode === 'client') {
        if (transport === 'rtc' && mode === 'host') {
          broadcastRtcLobby();
        } else {
          sendPacket({ type: 'update_profile', name: localName, classId: localClassId });
        }
      }
    },
    broadcastRunStart(runSeed) {
      activeRunSeed = runSeed;
      if (mode === 'host') {
        sendPacket({ type: 'start_run', runSeed, fillWithBots });
      }
    },
    broadcastRunEnd(victory) {
      activeRunSeed = null;
      if (mode === 'host') {
        sendPacket({ type: 'end_run', victory });
      }
    },
    sendClientAction(action, payload = {}) {
      if (mode === 'client') {
        sendPacket({ type: 'client_action', action, ...payload });
      }
    },
    sendHostEvent(evObj) {
      if (mode === 'host') {
        sendPacket({ type: 'host_event', ...evObj });
      }
    },
    syncWorldEvent(event, payload = {}) {
      if (mode === 'host') {
        sendPacket({ type: 'host_event', event, ...payload });
      } else if (mode === 'client') {
        sendPacket({ type: 'client_action', action: event, ...payload });
      }
    },
    reviveTeammate(rp, state) {
      if (!rp || !rp.downed) return false;
      const healPct = state.classDef?.id === 'doctor' ? 0.75 : 0.5;
      if (mode === 'host') {
        sendPacket({ type: 'host_event', event: 'revived', targetId: rp.id, healPct, by: localName });
      } else {
        sendPacket({ type: 'client_action', action: 'revive_player', targetId: rp.id, healPct, by: localName });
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
