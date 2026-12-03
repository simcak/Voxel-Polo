// @ts-check
// SERVER_CONFIG: the only source of tunable values of the server (ports, rates, timings, limits). Physics, arenas,
// the line-up and names are read from src/config.js; none of it is copied here.

export const SERVER_CONFIG = {
  server: {
    port: 8080,                       // when PORT is not set
    host: '0.0.0.0',                  // every network interface: the computers of the LAN reach it
    page: 'dist/voxel-polo.html',     // the game, relative to the repository root
    lanMetaTag: '<meta name="voxel-polo-lan" content="1">', // tells the page a server is behind it
    tickHz: 120,                      // the clock of the lobby, the line-ups and their matches
  },

  match: {
    stepHz: 60,                       // fixed simulation step of a match on the server
    snapshotEverySteps: 2,            // a snapshot goes out every this many steps (30 per second)
    maxCatchUpSec: 0.25,              // a late tick simulates at most this much time
    dayDigits: 1e4,                   // the time of day travels in the snapshots with this precision
  },

  // The LAN lobby: one per server, a host and places by team. `enabled: false` on a public server (ONLINE only).
  // `returnToLobbySec` after the end celebration of a match everybody is back in the lobby.
  lan: {
    enabled: true,
    returnToLobbySec: 4,
  },

  // ONLINE quick matches, one line-up per arena at a time (its match: src CONFIG.arenas.*.match). The first to join
  // starts a countdown of `startDelaySec`, cut to `readyDelaySec` once everybody is ready or every place is taken.
  // `returnAfterSec` after a match is over everybody is back on the ONLINE page. Everybody in it sees one sky, a mode of
  // src CONFIG.daylight.modes.
  quick: {
    startDelaySec: 20,
    readyDelaySec: 4,
    returnAfterSec: 6,
    daytime: 'cycle',
  },

  // A nickname that is refused (too short, real personal data, a word of the blocklist) becomes `fallback` and the
  // number of the connection. Blocklisted words are lower case, without diacritics.
  names: {
    fallback: 'Pilot',
    blocklist: ['kurv', 'kokot', 'pica', 'debil', 'zmrd', 'fuck', 'shit', 'bitch', 'nigg', 'hitler', 'nazi', 'admin', 'moderator'],
  },

  realtime: {
    rateSlack: 1.5,                   // a client may send this many times the nominal rate (network jitter)
    burstSec: 1,                      // the token bucket holds this many seconds of messages
    maxViolations: 40,                // dropped messages within `violationWindowSec` before the connection is closed
    violationWindowSec: 10,
    closeCode: 1008,                  // websocket close code: policy violation
    maxPayloadBytes: 65536,
    otherHz: 10,                      // any message but a match's (hello, the lobby, the line-up)
  },
};
