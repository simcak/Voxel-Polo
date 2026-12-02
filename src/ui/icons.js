import { CONFIG } from '../config.js';

const P = CONFIG.palette;
// Colours of the small icons of the tips (info, warning), all from the palette.
const C = { X: P.ink, w: P.paper, y: P.highlight, b: P.water };
const icon = (keys, rows) => ({ colors: Object.fromEntries([...keys].map((k) => [k, C[k]])), rows });

// 8×8 pixel-art icons. Each character maps to a colour; '.' is transparent.
const ICONS = {
  comet: {
    colors: { X: P.ink, o: P.comet, s: P.cometSeam },
    rows: ['..XXXX..', '.XoosoX.', 'XooosooX', 'XssssssX', 'XooosooX', 'XooosooX', '.XoosoX.', '..XXXX..'],
  },
  goal: {
    colors: { X: P.ink, o: P.goal, r: P.missileTip },
    rows: ['........', '..oooo..', '.o....o.', 'o..rr..o', '.o....o.', '..oooo..', '...XX...', '..XXXX..'],
  },
  missile: {
    colors: { X: P.ink, o: P.missile, r: P.missileTip, f: P.missileFlame },
    rows: ['......rr', '.....orr', '....ooo.', '.X.ooo..', '..ooo...', '.ooo.X..', 'ff......', 'f.......'],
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
  // Tips (always shown with a word, never colour alone)
  warning: icon('Xy', ['...yy...', '..yyyy..', '..yXXy..', '.yyXXyy.', '.yyXXyy.', 'yyyyyyyy', 'yyyXXyyy', 'yyyyyyyy']),
  info: icon('bw', ['..bbbb..', '.bbwwbb.', 'bbbbbbbb', 'bbbwwbbb', 'bbbwwbbb', 'bbbwwbbb', '.bbwwbb.', '..bbbb..']),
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
