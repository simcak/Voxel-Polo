// SKYHOOP LAN server: serves the game to every computer on the local network and referees the match.
// Start with `npm run lan`, then open the printed address in a browser on each computer.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { WebSocketServer } from 'ws';
import { CONFIG } from '../src/config.js';
import { arenaId, matchTeams, TEAM_IDS } from '../src/world/Pitch.js';
import { NET, teamSlots } from '../src/net/protocol.js';
import { DayClock } from '../src/core/DayClock.js';
import { MatchHost } from './MatchHost.js';

const PORT = Number(process.env.PORT) || 8080;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = join(ROOT, 'dist', 'skyhoop.html');
const RETURN_TO_LOBBY = CONFIG.match.endCelebration + 8; // seconds after the end before the lobby opens again
const DAY_DIGITS = 1e4;          // the time of day travels with this precision (a cycle of 20 min: 0.12 s steps)

if (!existsSync(PAGE)) {
  console.error('dist/skyhoop.html is missing: run `npm run build` first (or use `npm run lan`).');
  process.exit(1);
}

// The page learns that a LAN server is behind it from this meta tag.
const page = () => readFileSync(PAGE, 'utf8').replace('<head>', '<head><meta name="skyhoop-lan" content="1">');

const http = createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/?')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(page());
  } else {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

// ── Lobby ──────────────────────────────────────────────────────────────────
const lobby = {
  hostId: null,
  options: {
    teams: matchTeams(TEAM_IDS[0], TEAM_IDS[1]),
    pitchSize: CONFIG.pitch.defaultSize,
    arena: CONFIG.world.defaultArena,
    difficulty: CONFIG.ai.difficulty,
    daytime: CONFIG.daylight.default,
  },
  players: new Map(),   // id → { id, name, ws, slot: { team, role, index } | null }
  match: null,
  nextId: 1,
  day: new DayClock(),  // the time of day everybody sees
};

const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
const cleanName = (name) => String(name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Player';
const validSlot = (s) =>
  !!s && lobby.options.teams.includes(s.team) && teamSlots().some((t) => t.role === s.role && t.index === s.index);
const taken = (s, exceptId) =>
  [...lobby.players.values()].some((p) => p.id !== exceptId && p.slot && p.slot.team === s.team && p.slot.role === s.role && p.slot.index === s.index);

function lobbyState() {
  return {
    t: 'lobby',
    hostId: lobby.hostId,
    options: lobby.options,
    running: !!lobby.match,
    players: [...lobby.players.values()].map((p) => ({ id: p.id, name: p.name, slot: p.slot })),
  };
}

function broadcastLobby() {
  const state = lobbyState();
  for (const p of lobby.players.values()) send(p.ws, { ...state, you: p.id });
}

function humans() {
  return [...lobby.players.values()].filter((p) => p.slot).map((p) => ({ ...p.slot, name: p.name, owner: p.id }));
}

/** Starts a match (in an arena with free flight: the flight there first, `roam`) for everybody with a place. */
function startMatch(roam = !!CONFIG.arenas[lobby.options.arena]?.roam) {
  if (lobby.match || !humans().length) return;
  lobby.match = new MatchHost({ ...lobby.options, humans: humans(), roam });
  const setup = lobby.match.setupMessage();
  for (const p of lobby.players.values()) if (p.slot) send(p.ws, { t: 'start', setup, you: p.id });
  broadcastLobby();
}

function endMatch() {
  const stats = lobby.match.stats();
  for (const p of lobby.players.values()) send(p.ws, { t: 'end', stats });
  lobby.match = null;
  broadcastLobby();
}

// ── Messages ──────────────────────────────────────────────────────────────
function onMessage(player, msg) {
  const isHost = player.id === lobby.hostId;
  const match = lobby.match;
  switch (msg.t) {
    case 'hello':
    case 'name':
      player.name = cleanName(msg.name);
      broadcastLobby();
      break;
    case 'claim': {
      // Take a free slot (a bot's place) or give yours up (slot null). During a match this joins it.
      const slot = msg.slot === null ? null : { team: msg.slot?.team, role: msg.slot?.role, index: Number(msg.slot?.index) };
      if (slot && (!validSlot(slot) || taken(slot, player.id))) break;
      if (match && player.slot) match.leave(player.id);
      player.slot = slot;
      if (match && slot && match.join(player.id, player.name, slot.team, slot.role, slot.index)) {
        send(player.ws, { t: 'start', setup: match.setupMessage(), you: player.id });
      }
      broadcastLobby();
      break;
    }
    case 'options':
      if (!isHost || match) break;
      if (msg.options?.teams) {
        const teams = matchTeams(msg.options.teams[0], msg.options.teams[1]);
        if (teams.join() !== lobby.options.teams.join()) {
          lobby.options.teams = teams;
          for (const p of lobby.players.values()) if (p.slot && !teams.includes(p.slot.team)) p.slot = null;
        }
      }
      if (CONFIG.pitch.sizes.some((s) => s.id === msg.options?.pitchSize)) lobby.options.pitchSize = msg.options.pitchSize;
      if (CONFIG.arenas[msg.options?.arena]) lobby.options.arena = arenaId(msg.options.arena);
      if (CONFIG.ai.levels[msg.options?.difficulty]) lobby.options.difficulty = msg.options.difficulty;
      if (CONFIG.daylight.modes[msg.options?.daytime]) {
        lobby.options.daytime = msg.options.daytime;
        lobby.day.set(msg.options.daytime);
      }
      broadcastLobby();
      break;
    case 'start':
      if (isHost) startMatch();
      break;
    case 'begin':
      // Everybody has flown into the arena: the match itself.
      if (isHost && match?.gathered) {
        lobby.match = null;
        startMatch(false);
      }
      break;
    case 'leave':
      if (match && player.slot) match.leave(player.id);
      player.slot = null;
      broadcastLobby();
      break;
    case 'state':
      match?.applyState(player.id, msg.r);
      break;
    case 'cmd':
      if (typeof msg.name === 'string') match?.command(player.id, msg.name, msg.payload);
      break;
    default:
      break;
  }
}

const wss = new WebSocketServer({ server: http, path: NET.path });
wss.on('connection', (ws) => {
  const player = { id: lobby.nextId++, name: 'Player', ws, slot: null };
  lobby.players.set(player.id, player);
  lobby.hostId ??= player.id;
  send(ws, { t: 'welcome', you: player.id });
  broadcastLobby();
  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (msg && typeof msg.t === 'string') onMessage(player, msg);
  });
  ws.on('close', () => {
    lobby.match?.leave(player.id);
    lobby.players.delete(player.id);
    if (lobby.hostId === player.id) lobby.hostId = lobby.players.keys().next().value ?? null;
    if (lobby.match && !humans().length) lobby.match = null; // nobody left to play for
    broadcastLobby();
  });
});

// ── Match clock ───────────────────────────────────────────────────────────
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const elapsed = (now - last) / 1000;
  last = now;
  lobby.day.advance(elapsed);
  const match = lobby.match;
  if (!match) return;
  if (match.tick(elapsed)) {
    const base = { ...match.snapshotBase(), dt: Math.round(lobby.day.time * DAY_DIGITS) / DAY_DIGITS };
    for (const p of lobby.players.values()) if (p.slot) send(p.ws, { ...match.snapshotFor(base, p.id), t: 'snap' });
    match.clearPending();
  }
  if (match.overFor > RETURN_TO_LOBBY) endMatch();
}, 1000 / 120);

http.listen(PORT, '0.0.0.0', () => {
  const addresses = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal);
  console.log('SKYHOOP LAN server is running. Open one of these in a browser on each computer:');
  console.log(`  http://localhost:${PORT}   (this computer)`);
  for (const a of addresses) console.log(`  http://${a.address}:${PORT}`);
  console.log('The first player to connect is the host: they pick the teams, bots, arena and pitch and start the match.');
});

// For tests and tinkering from a Node REPL: the lobby (and its running match).
export { lobby };
