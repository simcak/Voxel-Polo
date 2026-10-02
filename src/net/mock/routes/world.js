// The shared world: who is in it (a few bots fly between the landmarks and send emotes), snapshots, emotes, places on
// the map, challenges with their proofs and leaderboards, and ONLINE matchmaking with the prize after a match.
import { CONFIG } from '../../../config.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { checkRun } from '../../../../shared/src/challengeProof.js';
import { EMOTES, REALTIME } from '../../../../shared/src/constants.js';
import { maxRoamSpeed } from '../../../rules/restrictions.js';
import { r2 } from '../../protocol.js';
import { MockError } from '../server.js';
import { FIXTURES as F } from '../fixtures.js';
import { nameOf, nameSeed } from './profile.js';

const M = CONFIG.mock;
const MS = 1000;

/** Where bots fly: the landmarks of a city (world metres, at a height over every roof). */
function waypoints(worldId) {
  const cfg = CONFIG.arenas[worldId];
  const [ox, oz] = cfg.roam.origin;
  return Object.values(cfg.landmarks).map((l) => ({ x: l.at[0] + ox, z: l.at[1] + oz }));
}

function challengeOut(server, c) {
  const out = { id: c.id, worldId: c.worldId, kind: c.kind, label: server.loc(c.label), position: c.position, reward: c.reward };
  if (c.rings) out.rings = c.rings;
  if (c.timeLimitSec) out.timeLimitSec = c.timeLimitSec;
  if (c.kind === 'LOGIC') {
    const st = server.state.challenges;
    out.position = c.rotation[st.logicIndex % c.rotation.length];
    out.activeUntil = server.iso(st.logicUntil);
    out.npcId = F.scenarios[c.scenarioId].npcId; // the puzzle is a dialogue with this NPC
  }
  return out;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * Checks a flight against its challenge: a RINGS flight exactly like the server (shared checkRun: the run token it
 * handed out, the rings, the speed, the clock); a DISCOVERY flight reaches the place without going faster than a
 * scooter can.
 */
export function verifyProof(server, c, { timeMs, proof }) {
  const samples = proof?.samples ?? [];
  if (!Array.isArray(samples) || samples.length < 2) return false;
  if (c.kind === 'RINGS') {
    const run = server.state.challenges.runs[proof.token] ?? null;
    const topSpeed = maxRoamSpeed(c.worldId, server.restrictions());
    return checkRun({ challenge: c, run, timeMs, proof: { ringTimesMs: proof.ringTimesMs ?? [], samples }, now: server.now(), topSpeed }) === null;
  }
  if (c.kind !== 'DISCOVERY') return false;
  for (let i = 1; i < samples.length; i++) {
    const [t0, x0, y0, z0] = samples[i - 1];
    const [t1, x1, y1, z1] = samples[i];
    if (t1 <= t0) return false;
    if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) / ((t1 - t0) / MS) > M.challenges.maxSpeed) return false;
  }
  return samples.some(([, x, y, z]) => dist({ x, y, z }, c.position) <= c.radius);
}

export function install(server) {
  const world = { peers: new Map(), bots: [], snapshotTimer: null, emoteAt: new Map() };
  server.world = world;

  const inWorld = (worldId) => [...world.peers].filter(([, w]) => w.worldId === worldId).map(([peer]) => peer);

  function spawnBots(worldId) {
    if (world.bots.some((b) => b.worldId === worldId)) return;
    const points = waypoints(worldId);
    for (let i = 0; i < M.bots.count; i++) {
      const from = server.pick(points);
      world.bots.push({
        id: `bot-${worldId}-${i}`, worldId, name: nameSeed(server), skinId: server.pick(M.bots.skins),
        pos: { x: from.x, y: server.between(M.bots.height), z: from.z }, to: server.pick(points), speed: server.between(M.bots.speed),
        yaw: 0, emoteAt: server.now() + server.between(M.bots.emoteEvery) * MS,
      });
    }
  }

  function roster(worldId) {
    const st = server.state;
    const players = [];
    const skinId = server.restrictions().includes('NO_SKINS') ? 'DEFAULT' : st.player.skinId;
    if (inWorld(worldId).length) players.push({ id: st.player.id, nickname: server.publicName, skinId });
    for (const b of world.bots) if (b.worldId === worldId) players.push({ id: b.id, nickname: nameOf(server, b.name), skinId: b.skinId });
    return players;
  }

  function moveBots(dt) {
    for (const b of world.bots) {
      const dx = b.to.x - b.pos.x;
      const dz = b.to.z - b.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < b.speed * dt) {
        b.to = server.pick(waypoints(b.worldId));
        continue;
      }
      b.pos.x += (dx / d) * b.speed * dt;
      b.pos.z += (dz / d) * b.speed * dt;
      b.yaw = Math.atan2(dx, dz);
    }
  }

  function snapshot() {
    const now = server.now();
    moveBots(1 / REALTIME.worldSnapshotHz);
    for (const worldId of new Set([...world.peers.values()].map((w) => w.worldId))) {
      const peers = inWorld(worldId);
      const players = [];
      for (const [, w] of world.peers) if (w.worldId === worldId && w.pos) players.push([server.state.player.id, ...w.pos.map(r2), r2(w.rot[0]), r2(w.rot[1])]);
      for (const b of world.bots) {
        if (b.worldId !== worldId) continue;
        players.push([b.id, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), r2(b.yaw), 0]);
        if (now > b.emoteAt) {
          b.emoteAt = now + server.between(M.bots.emoteEvery) * MS;
          server.emit(EVENTS.EMOTE_RECEIVED, { playerId: b.id, emoteId: server.pick(EMOTES) }, peers);
        }
      }
      server.emit(EVENTS.WORLD_SNAPSHOT, { at: now, players }, peers);
    }
  }

  function leave(peer) {
    const w = world.peers.get(peer);
    if (!w) return;
    world.peers.delete(peer);
    server.emit(EVENTS.WORLD_ROSTER, { players: roster(w.worldId) }, inWorld(w.worldId));
    if (!world.peers.size) {
      clearInterval(world.snapshotTimer);
      world.snapshotTimer = null;
    }
  }

  server.on(EVENTS.WORLD_JOIN, (peer, { worldId }) => {
    if (!CONFIG.arenas[worldId]?.roam) return;
    leave(peer);
    world.peers.set(peer, { worldId, pos: null, rot: [0, 0] });
    server.state.joinedAt ??= server.now();
    spawnBots(worldId);
    server.emit(EVENTS.WORLD_ROSTER, { players: roster(worldId) }, inWorld(worldId));
    world.snapshotTimer ??= setInterval(snapshot, MS / REALTIME.worldSnapshotHz);
  });
  server.on(EVENTS.WORLD_LEAVE, (peer) => leave(peer));
  server.on('disconnect', (peer) => leave(peer));

  server.on(EVENTS.PLAYER_MOVE, (peer, { p, r }) => {
    const w = world.peers.get(peer);
    if (!w || !Array.isArray(p) || p.length !== 3) return;
    w.pos = p.map(Number);
    w.rot = Array.isArray(r) ? r.map(Number) : [0, 0];
  });

  server.on(EVENTS.EMOTE_SEND, (peer, { emoteId }) => {
    const w = world.peers.get(peer);
    if (!w || !EMOTES.includes(emoteId)) return;
    const now = server.now();
    if (now - (world.emoteAt.get(peer) ?? 0) < REALTIME.emoteCooldownSec * MS) return; // rate limit
    world.emoteAt.set(peer, now);
    const peers = inWorld(w.worldId);
    server.emit(EVENTS.EMOTE_RECEIVED, { playerId: server.state.player.id, emoteId }, peers);
    // Somebody nearby answers a wave.
    const near = world.bots.find((b) => b.worldId === w.worldId && w.pos && Math.hypot(b.pos.x - w.pos[0], b.pos.z - w.pos[2]) < M.bots.answerRadius);
    if (near && emoteId === M.bots.answers.to) setTimeout(() => server.emit(EVENTS.EMOTE_RECEIVED, { playerId: near.id, emoteId: M.bots.answers.with }, peers), M.bots.answerDelay * MS);
  });

  server.on(EVENTS.CHALLENGE_START, (peer, { challengeId }) => {
    const c = F.challenges.find((x) => x.id === challengeId);
    if (!c || c.kind !== 'RINGS') return;
    const token = `run-${server.id('run')}`;
    const startedAt = server.now();
    server.state.challenges.runs = { [token]: { challengeId, startedAt } }; // one run at a time
    server.emit(EVENTS.CHALLENGE_STARTED, { challengeId, token, startedAt }, [peer]);
  });

  // ── REST ──
  server.route('pois', ({ query }) => F.pois.filter((p) => !query.worldId || p.worldId === query.worldId).map((p) => {
    const out = { id: p.id, worldId: p.worldId, kind: p.kind, label: server.loc(p.label), position: p.position };
    if (p.refId) out.refId = p.refId;
    if (p.kind === 'LOGIC') out.position = challengeOut(server, F.challenges.find((c) => c.id === p.refId)).position;
    return out;
  }));

  server.route('challenges', ({ query }) => F.challenges.filter((c) => !query.worldId || c.worldId === query.worldId).map((c) => challengeOut(server, c)));

  // Entries keep a name seed (or `mine`), so the names read in the language of the moment.
  const board = (id) => {
    const lb = server.state.leaderboards;
    lb[id] ??= M.challenges.seedTimes.map((timeMs) => ({ name: nameSeed(server), timeMs }));
    return lb[id];
  };
  const ranked = (id) => board(id).slice().sort((a, b) => a.timeMs - b.timeMs).slice(0, M.challenges.boardLength);
  const boardOut = (id) => ranked(id).map((e, i) => ({ rank: i + 1, nickname: e.mine ? server.publicName : nameOf(server, e.name), timeMs: e.timeMs }));

  server.route('leaderboard', ({ params }) => boardOut(params.challengeId));

  server.route('attempt', ({ params, body }) => {
    const c = F.challenges.find((x) => x.id === params.id);
    if (!c) throw new MockError('NOT_FOUND', params.id);
    const timeMs = Math.round(Number(body.timeMs));
    const accepted = verifyProof(server, c, { timeMs, proof: body.proof });
    if (c.kind === 'RINGS') delete server.state.challenges.runs[body.proof?.token];
    const result = { accepted, timeMs, leaderboard: boardOut(c.id) };
    if (!accepted) return result;
    if (c.kind === 'RINGS') {
      board(c.id).push({ timeMs, mine: true });
      result.leaderboard = boardOut(c.id);
      const at = ranked(c.id).findIndex((e) => e.mine && e.timeMs === timeMs);
      result.rank = at >= 0 ? at + 1 : undefined;
    }
    if (!server.state.challenges.done[c.id]) {
      server.state.challenges.done[c.id] = true;
      for (const q of F.quests) if (q.kind === 'CHALLENGE' && q.position && dist(q.position, c.position) < 1) server.state.quests[q.id] = 'DONE';
      if (c.kind === 'DISCOVERY') server.state.quests[M.challenges.discoveryQuest] = 'DONE';
      const amounts = server.taxed(c.reward);
      const label = F.pois.find((p) => p.refId === c.id)?.label ?? c.label;
      const template = { ...F.lessons.challengeReward, ...amounts, coinsDelta: amounts.netAmount };
      result.outcome = server.settle(template, { gross: amounts.grossAmount, tax: amounts.taxAmount, net: amounts.netAmount, label }, { type: 'REWARD' });
      result.transaction = server.txOut(server.state.ledger[0]);
    }
    return result;
  });

  server.scenarioHooks.push((s) => {
    const c = F.challenges.find((x) => x.scenarioId === s.scenarioId);
    if (c && s.outcome?.verdict === 'GOOD') server.state.challenges.done[c.id] = true;
  });

  // ── Matchmaking ──
  server.route('matchmakingJoin', ({ body }) => {
    if (body.mode !== 'ONLINE' || !CONFIG.arenas[body.arenaId]) throw new MockError('VALIDATION', 'settings');
    server.state.matchmaking = { settings: { ...body }, at: server.now() + M.matchmaking.wait * MS };
    return { status: 'QUEUED', queued: 1 };
  });

  server.route('matchmakingLeave', () => {
    server.state.matchmaking = null;
    return { status: 'IDLE' };
  });

  server.onTick((now) => {
    const st = server.state;
    const logic = F.challenges.find((c) => c.kind === 'LOGIC');
    if (logic && now > st.challenges.logicUntil) {
      st.challenges.logicIndex += 1;
      st.challenges.logicUntil = now + server.hours(logic.activeHours);
    }
    const mm = st.matchmaking;
    if (mm && now > mm.at) {
      st.matchmaking = null;
      const matchId = server.id('match');
      st.matches[matchId] = { settings: mm.settings };
      const humans = Math.min(mm.settings.humansPerTeam, M.matchmaking.found);
      const players = [{ id: st.player.id, nickname: server.publicName, skinId: st.player.skinId, team: '' }];
      for (let i = 1; i < humans * 2; i++) players.push({ id: `mm-${i}`, nickname: nameOf(server, nameSeed(server)), skinId: server.pick(M.bots.skins), team: '' });
      server.emit(EVENTS.MATCH_FOUND, { matchId, settings: mm.settings, players });
    }
  });

  /** The local match standing in for the server's ended: the prize is taxed income, like the server would pay. */
  server.reportMatch = (matchId, { won, goals }) => {
    if (!server.state.matches[matchId]) return;
    delete server.state.matches[matchId];
    const P = M.prize;
    const amounts = server.taxed(P.played + (won ? P.win : 0) + goals * P.goal);
    const tx = server.book({ amount: amounts.netAmount, type: 'INCOME', reasonCode: 'MATCH_PRIZE', description: server.both('txPrize'), ...amounts });
    server.emit(EVENTS.MATCH_PRIZE, { matchId, transaction: server.txOut(tx) });
    server.save();
  };
}
