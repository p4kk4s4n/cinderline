import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = parseInt(process.env.PORT || '8080', 10);
const MAX_PLAYERS = 4;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function getLanIPv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        candidates.push({ name, address: net.address });
      }
    }
  }
  const preferred =
    candidates.find((c) => /wi-fi|wlan|ethernet/i.test(c.name)) ||
    candidates.find((c) => c.address.startsWith('192.168.') || c.address.startsWith('10.')) ||
    candidates[0];
  return preferred ? preferred.address : '127.0.0.1';
}

function encodeWsText(str) {
  const payload = Buffer.from(str, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendWs(client, obj) {
  if (!client || client.closed || !client.socket || client.socket.destroyed) return;
  try {
    client.socket.write(encodeWsText(JSON.stringify(obj)));
  } catch {
    // Ignore broken pipe
  }
}

// 4-Digit Room PIN Registry (1..4 players per room)
let nextClientId = 1;
const rooms = new Map(); // roomCode -> { code, hostId, activeRunSeed, clients: Map<id, client> }

function generateRoomPin() {
  for (let i = 0; i < 40; i++) {
    const pin = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(pin)) return pin;
  }
  return String(Date.now()).slice(-4);
}

function getRoomRoster(room) {
  return Array.from(room.clients.values()).map((c) => ({
    id: c.id,
    role: c.id === room.hostId ? 'host' : 'client',
    name: c.name,
    classId: c.classId,
  }));
}

function broadcastRoom(room, obj, exceptId = null) {
  for (const [id, c] of room.clients.entries()) {
    if (id !== exceptId) sendWs(c, obj);
  }
}

function broadcastRoomLobby(room) {
  const lanIp = getLanIPv4();
  broadcastRoom(room, {
    type: 'lobby_update',
    roomCode: room.code,
    joinUrl: `http://${lanIp}:${PORT}/?room=${room.code}`,
    hostId: room.hostId,
    maxPlayers: MAX_PLAYERS,
    inGame: room.activeRunSeed !== null,
    runSeed: room.activeRunSeed,
    roster: getRoomRoster(room),
  });
}

function leaveCurrentRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;
  room.clients.delete(client.id);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId === client.id) {
    const next = room.clients.keys().next();
    room.hostId = next.done ? null : next.value;
    if (room.hostId === null) room.activeRunSeed = null;
  }
  broadcastRoom(room, { type: 'player_left', playerId: client.id });
  broadcastRoomLobby(room);
}

function handleMessage(client, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'hello') {
    leaveCurrentRoom(client);
    client.name = String(msg.name || `Player ${client.id}`).slice(0, 18);
    client.classId = String(msg.classId || 'doctor');

    let room = null;
    const requestedPin = msg.roomCode ? String(msg.roomCode).trim() : '';

    if (msg.wantHost) {
      const code = requestedPin && !rooms.has(requestedPin) ? requestedPin : generateRoomPin();
      room = { code, hostId: client.id, activeRunSeed: null, clients: new Map() };
      rooms.set(code, room);
    } else if (requestedPin) {
      room = rooms.get(requestedPin);
      if (!room) {
        sendWs(client, { type: 'error', message: `Room PIN ${requestedPin} not found.` });
        return;
      }
    } else {
      // Auto-join first available room with open seats
      for (const r of rooms.values()) {
        if (r.clients.size < MAX_PLAYERS) {
          room = r;
          break;
        }
      }
      if (!room) {
        sendWs(client, { type: 'error', message: 'No open Wi-Fi rooms found. Ask a friend to Host Room first!' });
        return;
      }
    }

    if (room.clients.size >= MAX_PLAYERS) {
      sendWs(client, { type: 'error', message: `Room ${room.code} is full (4/4 players).` });
      return;
    }

    room.clients.set(client.id, client);
    client.roomCode = room.code;
    const lanIp = getLanIPv4();

    sendWs(client, {
      type: 'welcome',
      playerId: client.id,
      roomCode: room.code,
      joinUrl: `http://${lanIp}:${PORT}/?room=${room.code}`,
      isHost: client.id === room.hostId,
      hostId: room.hostId,
      maxPlayers: MAX_PLAYERS,
      inGame: room.activeRunSeed !== null,
      runSeed: room.activeRunSeed,
      roster: getRoomRoster(room),
    });
    broadcastRoomLobby(room);
    return;
  }

  const room = client.roomCode ? rooms.get(client.roomCode) : null;
  if (!room) return;

  if (msg.type === 'update_profile') {
    if (msg.name) client.name = String(msg.name).slice(0, 18);
    if (msg.classId) client.classId = String(msg.classId);
    broadcastRoomLobby(room);
    return;
  }

  if (msg.type === 'start_run' && client.id === room.hostId) {
    room.activeRunSeed = Number(msg.runSeed) || (Date.now() & 0x7fffffff);
    broadcastRoom(room, {
      type: 'run_started',
      runSeed: room.activeRunSeed,
      hostId: room.hostId,
      roster: getRoomRoster(room),
      fillWithBots: !!msg.fillWithBots,
    });
    return;
  }

  if (msg.type === 'end_run' && client.id === room.hostId) {
    room.activeRunSeed = null;
    broadcastRoom(room, { type: 'run_ended', victory: !!msg.victory }, client.id);
    broadcastRoomLobby(room);
    return;
  }

  if (msg.type === 'host_snapshot' && client.id === room.hostId) {
    broadcastRoom(room, msg, client.id);
    return;
  }

  if (msg.type === 'player_state') {
    msg.playerId = client.id;
    broadcastRoom(room, msg, client.id);
    return;
  }

  if (msg.type === 'client_action') {
    msg.playerId = client.id;
    if (room.hostId && room.clients.has(room.hostId) && client.id !== room.hostId) {
      sendWs(room.clients.get(room.hostId), msg);
    }
    return;
  }

  if (msg.type === 'host_event' && client.id === room.hostId) {
    if (msg.targetId && room.clients.has(msg.targetId)) {
      sendWs(room.clients.get(msg.targetId), msg);
    } else {
      broadcastRoom(room, msg, client.id);
    }
  }
}

function attachWsClient(socket) {
  const id = nextClientId++;
  const client = {
    id,
    socket,
    roomCode: null,
    name: `Engineer ${id}`,
    classId: 'doctor',
    closed: false,
    buffer: Buffer.alloc(0),
  };

  const cleanup = () => {
    if (client.closed) return;
    client.closed = true;
    leaveCurrentRoom(client);
  };

  socket.on('data', (chunk) => {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    while (client.buffer.length >= 2) {
      const b0 = client.buffer[0];
      const b1 = client.buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (client.buffer.length < 4) return;
        payloadLen = client.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (client.buffer.length < 10) return;
        payloadLen = Number(client.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + payloadLen;
      if (client.buffer.length < frameLen) return;

      const frame = client.buffer.subarray(0, frameLen);
      client.buffer = client.buffer.subarray(frameLen);

      if (opcode === 0x8) {
        socket.end();
        cleanup();
        return;
      }
      if (opcode === 0x9) {
        socket.write(Buffer.from([0x8a, 0x00]));
        continue;
      }
      if (opcode !== 0x1 && opcode !== 0x2) continue;

      const payload = Buffer.alloc(payloadLen);
      if (masked) {
        const mask = frame.subarray(offset, offset + 4);
        const data = frame.subarray(offset + 4, frameLen);
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = data[i] ^ mask[i & 3];
        }
      } else {
        frame.copy(payload, 0, offset, frameLen);
      }

      try {
        const parsed = JSON.parse(payload.toString('utf8'));
        handleMessage(client, parsed);
      } catch {
        // Ignore malformed JSON
      }
    }
  });

  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/lan-info') {
    const ip = getLanIPv4();
    const openRooms = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      players: r.clients.size,
      maxPlayers: MAX_PLAYERS,
      inGame: r.activeRunSeed !== null,
    }));
    const body = JSON.stringify({
      ip,
      port: PORT,
      url: `http://${ip}:${PORT}`,
      rooms: openRooms,
      maxPlayers: MAX_PLAYERS,
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
    return;
  }

  let relPath = decodeURIComponent(urlPath).replace(/^\/+/, '');
  if (!relPath) relPath = 'index.html';

  const fullPath = path.resolve(__dirname, relPath);
  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Content-Length': stats.size,
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(fullPath).pipe(res);
  });
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  attachWsClient(socket);
});

server.listen(PORT, '0.0.0.0', () => {
  const ip = getLanIPv4();
  console.log(`Cinderline 4-Player Offline Wi-Fi Server running!`);
  console.log(`  Local:   http://localhost:${PORT}/`);
  console.log(`  Wi-Fi:   http://${ip}:${PORT}/`);
});
