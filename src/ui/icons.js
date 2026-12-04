import { CONFIG } from '../config.js';

const P = CONFIG.palette;
// Colours of the small icons of the tips (info, warning), all from the palette.
const C = { X: P.ink, w: P.paper, y: P.highlight, b: P.water, o: P.accent, r: P.danger, s: P.inkSoft, m: P.marker, g: P.pitch };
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
  // The settings: the time of day, the cards' headings
  sunrise: icon('yoX', ['...yy...', 'y..yy..y', '.y....y.', '...oo...', '..oooo..', '.oooooo.', 'XXXXXXXX', '........']),
  sun: icon('yo', ['y..yy..y', '..yyyy..', '.yyooyy.', 'yyooooyy', 'yyooooyy', '.yyooyy.', '..yyyy..', 'y..yy..y']),
  sunset: icon('roXs', ['........', '.r....r.', '...oo...', '..oooo..', '.oooooo.', 'XXXXXXXX', '.ssssss.', '..ssss..']),
  moon: icon('my', ['...mmm..', '..mm...y', '.mm.....', '.mm..y..', '.mm.....', '.mm.....', '..mm...m', '...mmmm.']),
  cycle: icon('ym', ['..yy....', '.yyyy.mm', 'yyyy.mm.', 'yyy..mm.', 'yyy..mm.', 'yyyy.mm.', '.yyyy.mm', '..yy....']),
  mouse: icon('Xw', ['..XXXX..', '.XwXwwX.', '.XwXwwX.', '.XXXXXX.', '.XwwwwX.', '.XwwwwX.', '.XwwwwX.', '..XXXX..']),
  screen: icon('Xbg', ['XXXXXXXX', 'XbbbbbbX', 'XbbbbbbX', 'XggbbggX', 'XggggggX', 'XXXXXXXX', '...XX...', '.XXXXXX.']),
  brush: icon('Xory', ['.....XX.', '....XyX.', '...XyX..', '..XyX...', '.oXX....', 'oorX....', 'ooo.....', 'oo......']),
  globe: icon('bgX', ['..XXXX..', '.XbggbX.', 'XbggbbbX', 'XbbgggbX', 'XgbbggbX', 'XggbbbbX', '.XbbgbX.', '..XXXX..']),
};

// Flags of the languages (src/texts/), drawn as vectors: 3:2, any language without a flag gets none.
const FLAGS = {
  cs: '<rect width="60" height="20" fill="#ffffff"/><rect y="20" width="60" height="20" fill="#d7141a"/><path d="M0 0L30 20L0 40z" fill="#11457e"/>',
  en: '<rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#ffffff" stroke-width="8"/>'
    + '<path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" stroke-width="3"/><path d="M30 0V40M0 20H60" stroke="#ffffff" stroke-width="12"/>'
    + '<path d="M30 0V40M0 20H60" stroke="#c8102e" stroke-width="7"/>',
};

/** The flag of a language, `height` px tall (3:2), or '' when it has none. */
export function flagIcon(locale, height = 20) {
  const art = FLAGS[locale];
  return art ? `<svg class="flag" viewBox="0 0 60 40" width="${Math.round(height * 1.5)}" height="${height}" aria-hidden="true">${art}</svg>` : '';
}

/** Paints the pixels of an icon onto a 2D canvas at (x, y), `scale` canvas pixels per pixel (a team's crest on its flag). */
export function paintIcon(g, name, x, y, scale = 1) {
  const art = ICONS[name];
  art?.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (!art.colors[ch]) return;
    g.fillStyle = art.colors[ch];
    g.fillRect(x + c * scale, y + r * scale, scale, scale);
  }));
}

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
