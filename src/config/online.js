// The open world (other players, emotes, places, map, phone, economy UI, challenges) and the server.
// A part of CONFIG (src/config.js); the same units and rules as there.
import { API_PREFIX } from '../../shared/src/api.js';

export default {
  // ── The open world: other players, emotes, places, restrictions, the map ──
  // Other players of the shared world: shown NET.interpDelay late (like a LAN match) from the last `keep` snapshots.
  // Within `nearRadius` metres a whole rider on a scooter (their skin, the clothes of the roamer), further only a marker
  // (screen size, metres above them), beyond `farRadius` nothing.
  worldPlayers: { nearRadius: 260, farRadius: 3000, keep: 12, marker: { size: 0.016, lift: 3 } },
  // Names over the other players (and the people of a match): within `radius` metres, `lift` metres over the rider,
  // the nearest `max` at once, fading out over the last `fade` share of the radius.
  nameTags: { radius: 140, lift: 2.4, max: 12, fade: 0.3 },
  // Emotes over a rider: shown `show` seconds, `size` of the screen, `lift` metres above, bobbing (metres, rad/s), within
  // `radius` metres of the camera.
  // The wheel (G): its radius in px, the centre that picks nothing (share of the radius).
  emotes: { show: 3.2, size: 0.05, lift: 4.6, bob: [0.25, 3], radius: 500, wheel: { radius: 130, deadzone: 0.3 } }, // radius: metres they are seen from
  // Places of the city (GET /map/pois): a beam of light and a floating icon per place within `viewRadius` metres,
  // fading out over the last `fade` share. Fly within `interact.radius` metres slower than `maxSpeed` m/s and Enter
  // goes in. Buildings up for auction glow (`highlight`: opacity, pulse amount and speed, metres around the house).
  poi: {
    viewRadius: 1100,
    fade: 0.25,
    nearFade: [6, 30],          // metres from a beam's axis: invisible within the first, full beyond the second
    beam: { radius: 0.9, height: 70, opacity: 0.3 },
    icon: { size: 6, lift: 20, bob: [1.2, 1.4] },
    interact: { radius: 34, maxSpeed: 9, height: 30 }, // height: metres above or below the place that still count
    highlight: { color: '#ffd23f', opacity: 0.32, pulse: [0.12, 2.2], margin: 1.5, roof: 0.5 }, // roof: × the depth
    kinds: {
      SHOP: { icon: 'shop', color: '#e5534b' },
      CRAFTING: { icon: 'crafting', color: '#b98a5a' },
      QUEST: { icon: 'ring', color: '#e070a8' },
      NPC: { icon: 'npc', color: '#6fb7e8' },
      LOGIC: { icon: 'logic', color: '#c77dff' },
      ARENA: { icon: 'arena', color: '#5aa962' },
      AUCTION: { icon: 'auction', color: '#ffd23f' },
      BANK: { icon: 'bank', color: '#4f9d6b' },
    },
  },
  // The map of the city (M): the whole plan fitted in the screen, zoomable (wheel, + and -), places as icons, the
  // price bands of DISTRICT_TIERS as rings round the arena, players as dots.
  // Names on the maps are placed by priority (the arena, districts, places, landmarks) and left out where they would
  // cover one already placed or an icon (`labelPad` px apart): districts from zoom 1, landmarks from `landmarkZoom`.
  fullMap: {
    zoom: { min: 1, max: 4, step: 1.25 },
    icon: 20,                   // px of a place's icon
    font: { district: 16, label: 14, weight: 700 }, // px of the names (the readable font, ui.fontRead)
    labelPad: 3,                // px of free space round a name
    halo: 3,                    // px of the paper outline round a name
    playerDot: 5,               // px
    arrow: { length: 9, width: 6 },
    tierColors: { 3: '#e5534b', 2: '#f2b33d', 1: '#5aa962' },
    tierAlpha: 0.12,
    focusPulse: [14, 3],        // px and rad/s of the ring round a place shown from a quest
    labelGap: 4,                // px between an icon and its name
    landmarkZoom: 2,            // names of the landmarks show from this zoom on
    tierDash: [6, 4],           // px: the dashed rings of the price bands…
    line: 2,                    // …their width, and of a highlighted house
    highlightLine: 3,
    iconPad: 2,                 // px of colour round a place's icon
    pan: 0.15,                  // share of the view the arrow keys move it
  },

  // The phone (key P, only in free flight): its apps in the order of the home screen, the zoom of its map app.
  // The deepfake ad plays in `video` (pixels, scaled up): the lips lag `lipLag` s behind the words, the face ghosts by
  // `ghost` pixels, and a frame glitches with `glitch` chance; words of the caption come every `wordTime` s.
  phone: {
    apps: ['chat', 'inbox', 'quests', 'wallet', 'market', 'crypto', 'badges', 'map'], mapZoom: 3, clock: 24,
    video: { width: 96, height: 54, fps: 12, lipLag: 0.45, ghost: 1, ghostAlpha: 0.35, glitch: 0.06, wordTime: 0.42, blink: 3.1, blinkTime: 0.12 },
  },
  // Badges (phone app): where a minted one is shown, how much of an address shows (characters at each end), lamports in
  // one SOL and the decimals a fee in SOL shows.
  badges: { explorer: 'https://explorer.solana.com', addressEnds: 4, lamportsPerSol: 1e9, solDigits: 9 },
  // The crypto chart (a line of one asset): seconds between refreshes, its height (px), padding for the axes (px),
  // the dash of your average buy price, how many points the table view lists, the step of the amount field.
  cryptoChart: { poll: 5, height: 180, pad: [10, 12, 22, 44], dash: [5, 4], line: 2, marker: 4, table: 12, qty: 1, qtyStep: 0.1 },
  // Chats with NPCs: seconds an NPC "types" before each new line shows (none with reduced motion).
  chat: { typing: 0.7 },
  // Notifications (toasts): seconds on screen, how many at once.
  toasts: { life: 7, max: 4 },
  // The panel of the arena (in it, or signed up): the result of the last match stays `resultSec` seconds after the
  // way back; the line-up lists at most `seatsShown` people per team.
  arenaPanel: { resultSec: 25, seatsShown: 6 },
  // The money UI: seconds the coins of an outcome count up (none with reduced motion), transactions shown.
  // Loans: the amount asked for at first and the step of its field.
  // Hours a scooter can be rented for in a scooter shop; the price an offer starts with (the player sets it).
  economyUi: { countUp: 1.1, ledger: 40, loanAmount: 2500, loanStep: 100, rentalHours: [1, 2, 4, 8, 24], offerPrice: 100 },

  // Challenges of the city (GET /challenges): rings (TorusGeometry: tube thickness, segments) glowing `next` for the ring
  // to fly through, `idle` for the others; `countdown` seconds before the clock runs; a DISCOVERY counts within
  // `discoveryRadius` metres of its place (the server checks again); the leaderboard shows `board` rows.
  challenges: {
    tube: 0.8, segments: [10, 40], colors: { idle: '#f2b33d', next: '#ffd23f', start: '#e070a8' }, opacity: { idle: 0.35, next: 0.95 },
    pulse: [0.08, 4], countdown: 3, discoveryRadius: 25, board: 10,
  },

  // ── Server and the online world ────────────────────────────────────────────
  // Where the economy and the shared world come from (src/net/source.js): a page the server sent (it adds a meta tag)
  // talks to its own origin; otherwise the mocks (development builds only, src/net/mock/); otherwise `devOrigin` when
  // the page runs on http(s). With none of them answering the game is offline: Solo, free flight and bot matches.
  server: {
    mocks: false,               // the development build talks to devOrigin; true (or ?mocks in the address) uses the mocks
    devOrigin: 'http://localhost:8080',
    apiPath: API_PREFIX,        // from the shared contract
    wsPath: '/ws',
    timeout: 6,                 // seconds before a REST call counts as failed
    probeTimeout: 2,            // seconds the first call may take before the game decides it is offline
    reconnect: [1, 15],         // seconds before the realtime connection tries again (doubling up to the second value)
    sessionKey: 'skyhoop.session.v1', // localStorage: the guest token
    autostartKey: 'skyhoop.autostart', // sessionStorage: take off right after a reload for a new language
  },

  // The DevPanel of the mocks (development builds only): its key, the coins it adds, the tax debt it sets, the game hours
  // it moves the time on by.
  devPanel: { key: 'F9', coins: 1000, taxDebt: 300, advance: [6, 24] },
};
