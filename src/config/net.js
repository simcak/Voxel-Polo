// The connection to a Voxel Polo server (LAN, ONLINE) and what the page shows of other people.
// A part of CONFIG (src/config.js); the same units and rules as there.

export default {
  // Names over the other people of a match: within `radius` metres, `lift` metres over the rider, the nearest `max` at
  // once, fading out over the last `fade` share of the radius.
  nameTags: { radius: 140, lift: 2.4, max: 12, fade: 0.3 },
  // The nickname others see in LAN and ONLINE: letters, digits, spaces and `_.-`, this many characters. The server
  // refuses one that looks like real personal data (server/realData.js) and gives a generated one instead.
  names: { minLength: 2, maxLength: 16 },
  // Tips in the corner (src/ui/Toasts.js): seconds on screen, how many at once.
  toasts: { life: 7, max: 4 },

  // The server of LAN and ONLINE (src/net/source.js): a page the server sent (it adds a meta tag) talks to its own
  // origin; a development page (on one of `devHosts`) to `devOrigin`; the dist file opened from the disk is offline
  // (SOLO only). Any other web page (GitHub Pages) talks to `publicOrigin`, e.g. 'https://voxel-polo.example.com' of a
  // hosted server/; while it is null that page plays SOLO only.
  server: {
    devOrigin: 'http://localhost:8080',
    devHosts: ['localhost', '127.0.0.1'],
    publicOrigin: null,
    wsPath: '/ws',
    reconnect: [1, 15],         // seconds before the connection tries again (doubling up to the second value)
  },
};
