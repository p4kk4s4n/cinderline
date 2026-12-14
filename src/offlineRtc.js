// Offline Local Wi-Fi WebRTC DataChannel Manager + Compact QR SDP Compression + Offline QR Renderer/Scanner

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function compressSdp(desc) {
  if (!desc || !desc.sdp) throw new Error('Missing SDP description');
  const lines = desc.sdp.split(/\r?\n/);
  let ufrag = '';
  let pwd = '';
  let fp = '';
  let setup = 'ap';
  const cands = [];

  for (const line of lines) {
    if (line.startsWith('a=ice-ufrag:')) {
      ufrag = line.slice(12).trim();
    } else if (line.startsWith('a=ice-pwd:')) {
      pwd = line.slice(10).trim();
    } else if (line.startsWith('a=fingerprint:sha-256 ')) {
      fp = line.slice(22).trim().replace(/:/g, '').toLowerCase();
    } else if (line.startsWith('a=setup:')) {
      const s = line.slice(8).trim();
      setup = s === 'active' ? 'ac' : s === 'passive' ? 'pa' : 'ap';
    } else if (line.startsWith('a=candidate:')) {
      const parts = line.slice(12).trim().split(/\s+/);
      // foundation(0) comp(1) proto(2) prio(3) ip(4) port(5) typ(6) type(7)
      if (parts.length >= 8 && parts[1] === '1' && parts[6] === 'typ' && parts[7] === 'host') {
        const proto = parts[2].toLowerCase() === 'tcp' ? 't' : 'u';
        const ip = parts[4];
        const port = parseInt(parts[5], 10);
        if (ip && port > 0 && cands.length < 4 && !cands.some((c) => c[0] === ip && c[1] === port && c[2] === proto)) {
          cands.push([ip, port, proto]);
        }
      }
    }
  }

  if (!ufrag || !pwd || !fp) {
    throw new Error('Incomplete WebRTC ICE/DTLS attributes in SDP');
  }

  const payload = {
    t: desc.type === 'answer' ? 'a' : 'o',
    u: ufrag,
    p: pwd,
    f: fp,
    s: setup,
    c: cands,
  };
  return 'CL1:' + toBase64Url(JSON.stringify(payload));
}

export function decompressSdp(token) {
  const trimmed = String(token || '').trim();
  if (!trimmed.startsWith('CL1:')) {
    throw new Error('Invalid Cinderline room code');
  }
  const obj = JSON.parse(fromBase64Url(trimmed.slice(4)));
  const type = obj.t === 'a' ? 'answer' : 'offer';
  const setup = obj.s === 'ac' ? 'active' : obj.s === 'pa' ? 'passive' : 'actpass';
  const fpClean = String(obj.f || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  const fpColon = (fpClean.match(/.{1,2}/g) || []).join(':');

  const lines = [
    'v=0',
    'o=- 1495799811 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=extmap-allow-mixed',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${obj.u}`,
    `a=ice-pwd:${obj.p}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fpColon}`,
    `a=setup:${setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
  ];

  const cands = Array.isArray(obj.c) ? obj.c : [];
  cands.forEach((c, idx) => {
    const ip = c[0];
    const port = c[1];
    const proto = c[2] === 't' ? 'tcp' : 'udp';
    const prio = proto === 'udp' ? 2122260223 - idx * 100 : 1518280447 - idx * 100;
    const tcpTail = proto === 'tcp' ? ' tcptype passive' : '';
    lines.push(`a=candidate:${100 + idx} 1 ${proto} ${prio} ${ip} ${port} typ host${tcpTail} generation 0`);
  });
  lines.push('a=end-of-candidates', '');

  return { type, sdp: lines.join('\r\n') };
}

export function renderQrToCanvas(canvas, text) {
  if (!canvas || typeof window.qrcode !== 'function') return false;
  try {
    const qr = window.qrcode(0, 'L');
    qr.addData(text);
    qr.make();
    const count = qr.getModuleCount();
    const quiet = 3;
    const total = count + quiet * 2;
    const size = canvas.width || 240;
    const cell = Math.floor(size / total) || 4;
    const drawSize = cell * total;
    canvas.width = drawSize;
    canvas.height = drawSize;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f8ecd4';
    ctx.fillRect(0, 0, drawSize, drawSize);
    ctx.fillStyle = '#1f160e';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

let activeStream = null;
let scanRaf = 0;

export function stopQrScanner() {
  if (scanRaf) {
    cancelAnimationFrame(scanRaf);
    scanRaf = 0;
  }
  if (activeStream) {
    for (const tr of activeStream.getTracks()) tr.stop();
    activeStream = null;
  }
}

export async function startQrScanner(videoEl, canvasEl, onCode, onError) {
  stopQrScanner();
  if (!navigator.mediaDevices?.getUserMedia) {
    onError?.('Camera unavailable in this browser. Use Copy / Paste Room Pass instead.');
    return false;
  }
  if (typeof window.jsQR !== 'function') {
    onError?.('Offline QR scanner script missing.');
    return false;
  }

  try {
    activeStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    videoEl.srcObject = activeStream;
    await videoEl.play();

    const ctx = canvasEl.getContext('2d', { willReadFrequently: true });
    let lastTick = 0;
    const loop = (now) => {
      if (!activeStream) return;
      if (now - lastTick >= 90 && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        lastTick = now;
        canvasEl.width = videoEl.videoWidth;
        canvasEl.height = videoEl.videoHeight;
        ctx.drawImage(videoEl, 0, 0, canvasEl.width, canvasEl.height);
        const img = ctx.getImageData(0, 0, canvasEl.width, canvasEl.height);
        const result = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        if (result?.data) {
          stopQrScanner();
          onCode?.(result.data);
          return;
        }
      }
      scanRaf = requestAnimationFrame(loop);
    };
    scanRaf = requestAnimationFrame(loop);
    return true;
  } catch {
    stopQrScanner();
    onError?.('Camera permission denied or unavailable. Use Copy / Paste Room Pass instead.');
    return false;
  }
}

function waitForIceGathering(pc, timeoutMs = 1500) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    };
    const onChange = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    pc.addEventListener('icegatheringstatechange', onChange);
    setTimeout(finish, timeoutMs);
  });
}

export function createOfflineRtcManager(callbacks) {
  const peers = new Map(); // peerId -> { pc, dc, open }
  let localRole = 'none'; // 'host' | 'client' | 'none'

  function attachChannel(peerId, dc) {
    const entry = peers.get(peerId);
    if (!entry) return;
    entry.dc = dc;

    dc.onopen = () => {
      entry.open = true;
      callbacks.onPeerOpen?.(peerId);
    };
    dc.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        callbacks.onMessage?.(peerId, msg);
      } catch {
        // ignore malformed packets
      }
    };
    dc.onclose = () => {
      entry.open = false;
      peers.delete(peerId);
      callbacks.onPeerClose?.(peerId);
    };
  }

  async function createHostInvite(seatId) {
    localRole = 'host';
    closePeer(seatId);
    const pc = new RTCPeerConnection({ iceServers: [] });
    const entry = { pc, dc: null, open: false };
    peers.set(seatId, entry);

    const dc = pc.createDataChannel('cinderline', { ordered: true });
    attachChannel(seatId, dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 1500);
    return compressSdp(pc.localDescription);
  }

  async function acceptHostReply(seatId, answerCode) {
    const entry = peers.get(seatId);
    if (!entry) throw new Error('Invite expired. Generate a fresh invite QR first.');
    const desc = decompressSdp(answerCode);
    await entry.pc.setRemoteDescription(desc);
  }

  async function acceptOfferAsClient(offerCode) {
    localRole = 'client';
    closeAll();
    localRole = 'client';

    const pc = new RTCPeerConnection({ iceServers: [] });
    const entry = { pc, dc: null, open: false };
    peers.set(1, entry);

    pc.ondatachannel = (ev) => {
      attachChannel(1, ev.channel);
    };

    const offerDesc = decompressSdp(offerCode);
    await pc.setRemoteDescription(offerDesc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceGathering(pc, 1500);
    return compressSdp(pc.localDescription);
  }

  function sendTo(peerId, obj) {
    const entry = peers.get(peerId);
    if (!entry || !entry.open || !entry.dc || entry.dc.readyState !== 'open') return;
    try {
      entry.dc.send(JSON.stringify(obj));
    } catch {
      // ignore
    }
  }

  function broadcast(obj, exceptPeerId = null) {
    const raw = JSON.stringify(obj);
    for (const [id, entry] of peers.entries()) {
      if (id === exceptPeerId || !entry.open || !entry.dc || entry.dc.readyState !== 'open') continue;
      try {
        entry.dc.send(raw);
      } catch {
        // ignore
      }
    }
  }

  function closePeer(peerId) {
    const entry = peers.get(peerId);
    if (!entry) return;
    try {
      entry.dc?.close();
      entry.pc?.close();
    } catch {
      // ignore
    }
    peers.delete(peerId);
  }

  function closeAll() {
    stopQrScanner();
    for (const id of Array.from(peers.keys())) {
      closePeer(id);
    }
    localRole = 'none';
  }

  return {
    get role() {
      return localRole;
    },
    get connectedCount() {
      let n = 0;
      for (const e of peers.values()) if (e.open) n++;
      return n;
    },
    createHostInvite,
    acceptHostReply,
    acceptOfferAsClient,
    sendTo,
    broadcast,
    closePeer,
    closeAll,
  };
}
