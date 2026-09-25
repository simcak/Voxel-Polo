import { CONFIG } from '../config.js';

const P = CONFIG.palette;

// 8×8 pixel-art icons. Each character maps to a colour; '.' is transparent.
const ICONS = {
  comet: {
    colors: { X: P.ink, o: P.comet, s: P.cometSeam },
    rows: ['..XXXX..', '.XoosoX.', 'XooosooX', 'XssssssX', 'XooosooX', 'XooosooX', '.XoosoX.', '..XXXX..'],
  },
  hoop: {
    colors: { X: P.ink, o: P.hoop },
    rows: ['..oooo..', '.o....o.', 'o......o', 'o......o', '.o....o.', '..oooo..', '...XX...', '..XXXX..'],
  },
  bat: {
    colors: { X: P.ink, o: P.wood },
    rows: ['......oo', '.....ooo', '....ooo.', '...ooo..', '..ooo...', '.XX.....', 'XX......', 'X.......'],
  },
  glint: {
    colors: { X: P.ink, o: P.glint, w: P.skyTop },
    rows: ['ww....ww', 'www..www', '.wwXXww.', '..XooX..', '..XooX..', '.wwXXww.', 'www..www', 'ww....ww'],
  },
  // Team crests
  supernova: {
    colors: { y: '#ffcf4a', o: '#ff6a1a', W: '#fff6d0', r: '#d22f2f' },
    rows: ['r..y..yr', '...yy...', 'y.yooy.y', '.yoWWoy.', '.yoWWoy.', 'y.yooy.y', '...yy...', 'r.y..y.r'],
  },
  eclipse: {
    colors: { o: '#ffb52a', X: '#15131f', w: '#fff0c4' },
    rows: ['..oooo..', '.oXXXXo.', 'oXXXXXXo', 'oXXXXXXw', 'oXXXXXXo', 'oXXXXXXo', '.oXXXXo.', '..oooo..'],
  },
  aurora: {
    colors: { g: '#6fe3b0', p: '#e58ac0', X: '#1e2a33', s: '#ffffff' },
    rows: ['gg....pp', '.ggpppp.', '...gg..s', '........', '.XX.....', 'XXXXXXX.', 'XXXXXXXX', '.X.X.X.X'],
  },
  bocal: {
    colors: { w: '#bfe9ff', b: '#3aa7e0', o: '#ff8a1e', X: '#2b2a3a' },
    rows: ['.wwwwww.', '.w....w.', 'wbbbbbbw', 'wbooXobw', 'wooooobw', 'wboobobw', 'wbbbbbbw', '.wwwwww.'],
  },
  stinger: {
    colors: { X: P.stinger, r: P.stingerGlow },
    rows: ['...XX...', '..XXXX..', '.XXXXXX.', 'XrrrrrrX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'],
  },
};

export function pixelIcon(name, size = 32) {
  const art = ICONS[name];
  if (!art) return '';
  let rects = '';
  art.rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      const fill = art.colors[ch];
      if (fill) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    });
  });
  return `<svg class="px-icon" viewBox="0 0 8 8" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
