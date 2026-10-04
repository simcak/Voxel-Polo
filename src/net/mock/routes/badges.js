// Badges: earned by the same triggers as on the server (shared/src/badges.js). The mock has no chain, so a badge
// stays PENDING: what reaching Solana looks like needs the server.
import { triggers } from '../../../../shared/src/badges.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { isSolanaAddress } from '../../../../shared/src/realData.js';
import { MockError } from '../server.js';
import { FIXTURES as F } from '../fixtures.js';

const earnedOf = (server) => (server.state.badges ??= {});

function badgeOut(id, b) {
  const badge = { badgeId: id, earnedAt: b.earnedAt, status: 'PENDING' };
  if (b.claimedTo) badge.claimedTo = b.claimedTo;
  return badge;
}

function book(server) {
  return {
    defs: F.badges.map((d) => ({ id: d.id, name: server.loc(d.name), description: server.loc(d.description) })),
    earned: Object.entries(earnedOf(server)).map(([id, b]) => badgeOut(id, b)),
  };
}

/** The badges an event earns, each once: badge:updated and a notification. */
function award(server, event, payload) {
  const earned = earnedOf(server);
  for (const def of F.badges) {
    if (earned[def.id] || !triggers(def.trigger, event, payload)) continue;
    earned[def.id] = { earnedAt: server.iso() };
    server.emit(EVENTS.BADGE_UPDATED, { badge: badgeOut(def.id, earned[def.id]) });
    server.notify('BADGE', 'badgeTitle', 'badgeBody', { name: def.name, description: def.description }, def.id);
  }
}

export function install(server) {
  server.settleHooks.push((t) => award(server, 'outcome:settled', { lessonId: t.lessonId, verdict: t.verdict }));
  server.scenarioHooks.push((s) => award(server, 'scenario:finished', { scenarioId: s.scenarioId, outcomeKey: F.scenarios[s.scenarioId]?.nodes[s.node]?.outcome }));

  server.route('badges', () => book(server));
  server.route('claimBadges', ({ body }) => {
    if (!isSolanaAddress(body.address)) throw new MockError('VALIDATION', 'address');
    for (const b of Object.values(earnedOf(server))) b.claimedTo = body.address;
    return book(server);
  });
}
