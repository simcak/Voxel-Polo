// The mock backend (development builds only, see net/source.js): REST and realtime on top of shared/fixtures, plus
// the developer hooks of the DevPanel.
import { MockServer } from './server.js';
import { MockSocket } from './socket.js';
import { install as installProfile } from './routes/profile.js';
import { install as installTalk, fillInbox, startScam } from './routes/talk.js';
import { install as installMoney, setTaxDebt } from './routes/money.js';
import { install as installMarket } from './routes/market.js';
import { install as installWorld } from './routes/world.js';
import { install as installArena } from './routes/arena.js';
import { install as installBadges, mintDemoBadges } from './routes/badges.js';

/** A mock server with every route installed (tests make their own with a seeded random and no storage). */
export function createMockServer(options) {
  const server = new MockServer(options);
  for (const install of [installProfile, installTalk, installMoney, installMarket, installWorld, installArena, installBadges]) install(server);
  return server;
}

export function createMockBackend() {
  const server = createMockServer();
  server.start();
  return {
    request: (req) => server.request(req),
    openSocket: () => new MockSocket(server),
    dev: {
      server,
      addCoins(amount) {
        server.book({ amount, type: 'REWARD', reasonCode: 'QUEST_REWARD', description: server.both('txDev') });
        server.save();
      },
      mintDemoBadges() {
        mintDemoBadges(server);
        server.save();
      },
      /** The first variant of every type of the inbox at once, instead of one by one. */
      fillInbox() {
        fillInbox(server);
        server.save();
      },
      triggerScam() {
        startScam(server);
        server.save();
      },
      setTaxDebt(amount, overdue) {
        setTaxDebt(server, amount, overdue);
      },
      endAuction() {
        const a = server.state.auctions.find((x) => !x.ended);
        if (a) a.endsAt = server.now();
        server.tick();
      },
      /** Moves every deadline `hours` game hours closer, as if the time had passed. */
      advance(hours) {
        const ms = server.hours(hours);
        const st = server.state;
        const earlier = (iso) => new Date(Date.parse(iso) - ms).toISOString();
        if (st.taxes.dueAt) st.taxes.dueAt -= ms;
        if (st.taxes.returnDueAt) st.taxes.returnDueAt -= ms;
        for (const l of st.loans) for (const p of l.schedule) p.dueAt = earlier(p.dueAt);
        for (const a of st.auctions) a.endsAt -= ms;
        for (const r of st.rentals) r.endsAt -= ms;
        for (const b of st.businesses) Object.assign(b, { leaseEndsAt: b.leaseEndsAt - ms, settledAt: b.settledAt - ms });
        st.challenges.logicUntil -= ms;
        server.tick();
      },
      reportMatch: (matchId, result) => server.reportMatch(matchId, result),
      /** The sky of the mock world: a mode of daylight.modes (screenshots, tests). */
      setDaytime: (mode) => server.world.day.set(mode),
      reset: () => server.reset(),
    },
  };
}
