const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST_TO_PROBE = process.env.MC_HOST || 'psychic-celebrity.tun.ply.gg';
const PORT_TO_PROBE = Number(process.env.MC_PORT) || 19132;
const HEARTBEAT_SECRET = process.env.HEARTBEAT_SECRET || '';
const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
const WORLD_ICON_PATH = path.join(__dirname, 'public', 'world-icon.jpg');
const WORLD_ICON = fs.existsSync(WORLD_ICON_PATH) ? fs.readFileSync(WORLD_ICON_PATH) : null;

const DEFAULT_MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 30;

let heartbeatState = {
  state: 'offline',
  uptimeSeconds: 0,
  playersOnline: null,
  playerNames: [],
  maxPlayers: DEFAULT_MAX_PLAYERS,
  tunnelPingMs: null,
  message: '',
  updatedAt: 0
};

let probeCache = {
  checkedAt: 0,
  online: false,
  pingMs: null
};

function probeTcp(host, port, timeoutMs = 3000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;

    const finish = (online) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ online, pingMs: online ? Date.now() - start : null });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function getLiveStatus() {
  const now = Date.now();
  const heartbeatFresh = heartbeatState.updatedAt > 0 && (now - heartbeatState.updatedAt) < 40000;

  if (heartbeatFresh) {
    return {
      state: heartbeatState.state,
      uptimeSeconds: heartbeatState.uptimeSeconds,
      playersOnline: heartbeatState.playersOnline,
      playerNames: heartbeatState.playerNames,
      maxPlayers: heartbeatState.maxPlayers,
      tunnelPingMs: heartbeatState.tunnelPingMs,
      message: heartbeatState.message || (heartbeatState.state === 'starting' ? 'Preparando backup e abrindo servidor...' : 'Servidor ativo e pronto para entrar'),
      source: 'heartbeat'
    };
  }

  // Fallback: probe the public Playit NetherNet signaling port directly (cached for 4s)
  if (now - probeCache.checkedAt > 4000) {
    const res = await probeTcp(HOST_TO_PROBE, PORT_TO_PROBE, 3000);
    probeCache = { checkedAt: now, online: res.online, pingMs: res.pingMs };
  }

  return {
    state: probeCache.online ? 'online' : 'offline',
    uptimeSeconds: null,
    playersOnline: null,
    playerNames: [],
    maxPlayers: DEFAULT_MAX_PLAYERS,
    tunnelPingMs: probeCache.pingMs,
    message: probeCache.online ? 'Pronto para entrar' : 'Servidor fechado pelo dono',
    source: 'probe'
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 8192) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(INDEX_HTML);
    return;
  }

  if (req.method === 'GET' && urlPath === '/world-icon.jpg' && WORLD_ICON) {
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=86400'
    });
    res.end(WORLD_ICON);
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/status') {
    const status = await getLiveStatus();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(status));
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/heartbeat') {
    if (!HEARTBEAT_SECRET || req.headers['x-heartbeat-secret'] !== HEARTBEAT_SECRET) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
    try {
      const body = await readJsonBody(req);
      const allowed = new Set(['online', 'starting', 'offline']);
      const nextState = allowed.has(body.state) ? body.state : 'offline';
      const names = Array.isArray(body.playerNames)
        ? body.playerNames.filter(n => typeof n === 'string').slice(0, 50).map(n => n.slice(0, 32))
        : [];
      heartbeatState = {
        state: nextState,
        uptimeSeconds: Number.isFinite(body.uptimeSeconds) ? body.uptimeSeconds : 0,
        playersOnline: Number.isFinite(body.playersOnline) ? body.playersOnline : null,
        playerNames: names,
        maxPlayers: Number.isFinite(body.maxPlayers) ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
        tunnelPingMs: Number.isFinite(body.tunnelPingMs) ? body.tunnelPingMs : null,
        message: typeof body.message === 'string' ? body.message.slice(0, 120) : '',
        updatedAt: Date.now()
      };
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid JSON' }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

server.listen(PORT, () => {
  console.log(`Site de status rodando em http://localhost:${PORT}`);
});
