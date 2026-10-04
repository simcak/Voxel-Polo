// Badges: earned by the same triggers as on the server (shared/src/badges.js). The mock has no chain, so a badge
// stays PENDING; the DevPanel's demo badge "mints" them with the sample transaction (shared/fixtures/solanaSample.json),
// to show the transaction story without a chain.
import { triggers } from '../../../../shared/src/badges.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { isSolanaAddress } from '../../../../shared/src/realData.js';
import { summarizeTransaction } from '../../../../shared/src/solanaRead.js';
import { MockError } from '../server.js';
import { FIXTURES as F } from '../fixtures.js';

const earnedOf = (server) => (server.state.badges ??= {});
const SAMPLE = F.solanaSample;
const DEMO_BADGE = 'DRAINER_DODGER';

function badgeOut(id, b) {
  const badge = { badgeId: id, earnedAt: b.earnedAt, status: b.minted ? 'MINTED' : 'PENDING' };
  if (b.minted) Object.assign(badge, { owner: SAMPLE.owner, signature: SAMPLE.signature });
  if (b.claimedTo) badge.claimedTo = b.claimedTo;
  return badge;
}

function book(server) {
  return {
    defs: F.badges.map((d) => ({ id: d.id, name: server.loc(d.name), description: server.loc(d.description) })),
    earned: Object.entries(earnedOf(server)).map(([id, b]) => badgeOut(id, b)),
    sample: true, // the demo badge's signature is made up
  };
}

/** The badges an event earns, each once: badge:updated and a notification. */
function award(server, event, payload, only = null) {
  const earned = earnedOf(server);
  for (const def of F.badges) {
    if (earned[def.id] || !(only ? def.id === only : triggers(def.trigger, event, payload))) continue;
    earned[def.id] = { earnedAt: server.iso() };
    server.emit(EVENTS.BADGE_UPDATED, { badge: badgeOut(def.id, earned[def.id]) });
    server.notify('BADGE', 'badgeTitle', 'badgeBody', { name: def.name, description: def.description }, def.id);
  }
}

/** DevPanel: every earned badge (the demo one when none is) on the sample chain. */
export function mintDemoBadges(server) {
  const earned = earnedOf(server);
  if (!Object.keys(earned).length) award(server, 'demo', {}, DEMO_BADGE);
  for (const [id, b] of Object.entries(earned)) {
    b.minted = true;
    server.emit(EVENTS.BADGE_UPDATED, { badge: badgeOut(id, b) });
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
  server.route('badgeTransaction', ({ params }) => {
    if (!earnedOf(server)[params.badgeId]?.minted) throw new MockError('NOT_FOUND', params.badgeId);
    return summarizeTransaction(SAMPLE.transaction, { owner: SAMPLE.owner, mint: SAMPLE.mint });
  });
}
