import { CONFIG } from '../config.js';

const P = CONFIG.palette;
// Colours of the icons of the open world (phone, map, verdicts, emotes), all from the palette.
const C = {
  X: P.ink, s: P.inkSoft, w: P.paper, o: P.accent, y: P.highlight, r: P.danger, g: P.leafDark, b: P.water, k: P.skin[0],
};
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
  // The phone and its apps
  phone: icon('Xbw', ['.XXXXXX.', '.XbbbbX.', '.XbwbbX.', '.XbbbbX.', '.XbbbbX.', '.XbbbbX.', '.XXwwXX.', '.XXXXXX.']),
  chat: icon('Xwb', ['........', '.XXXXXX.', 'XwwwwwwX', 'XwbwbwbX', 'XwwwwwwX', '.XXXwXX.', '...XX...', '..X.....']),
  inbox: icon('Xw', ['........', 'XXXXXXXX', 'XXwwwwXX', 'XwXwwXwX', 'XwwXXwwX', 'XwwwwwwX', 'XXXXXXXX', '........']),
  quest: icon('Xr', ['.Xrrrr..', '.Xrrrrr.', '.Xrrrr..', '.X......', '.X......', '.X......', 'XXX.....', '........']),
  wallet: icon('Xoy', ['........', '.XXXXXX.', 'XooooooX', 'XooooXXX', 'XooooXyX', 'XooooXXX', 'XooooooX', '.XXXXXX.']),
  map: icon('Xgbr', ['XXXXXXXX', 'XgggbbgX', 'XggbbggX', 'XgbbrggX', 'XbbgggbX', 'XbggggbX', 'XggggbbX', 'XXXXXXXX']),
  coin: icon('Xy', ['..XXXX..', '.XyyyyX.', 'XyyXXyyX', 'XyXyyyyX', 'XyXyyyyX', 'XyyXXyyX', '.XyyyyX.', '..XXXX..']),
  tax: icon('Xwr', ['XXXXXXX.', 'XwwwwwX.', 'XrwwwrX.', 'XwwwrwX.', 'XwwrwwX.', 'XwrwwwX.', 'XrwwwrX.', 'XXXXXXX.']),
  crypto: icon('Xg', ['X.......', 'X......g', 'X.....g.', 'X.g..g..', 'X.gg.g..', 'Xg..g...', 'X.......', 'XXXXXXXX']),
  video: icon('Xw', ['XXXXXXXX', 'XwwwwwwX', 'XwwXwwwX', 'XwwXXwwX', 'XwwXXXwX', 'XwwXXwwX', 'XwwXwwwX', 'XXXXXXXX']),
  // Places of the city
  shop: icon('Xrwo', ['rwrwrwrw', 'rwrwrwrw', 'XXXXXXXX', '.X....X.', '.X.oo.X.', '.X.oo.X.', 'XXXXXXXX', '.X....X.']),
  crafting: icon('Xs', ['XXXXX...', 'XsssXX..', 'XXXXXX..', '...XX...', '....XX..', '.....XX.', '......XX', '.......X']),
  bank: icon('X', ['...XX...', '.XXXXXX.', 'XXXXXXXX', '.X.XX.X.', '.X.XX.X.', '.X.XX.X.', 'XXXXXXXX', 'XXXXXXXX']),
  npc: icon('Xkb', ['..XXXX..', '..XkkX..', '..XkkX..', '...XX...', '.XbbbbX.', 'XbbbbbbX', 'XbbbbbbX', 'XXXXXXXX']),
  auction: icon('Xo', ['.XXX....', 'XoooX...', 'XoooXX..', '.XXX.XX.', '......XX', '........', 'XXXXXX..', 'XXXXXX..']),
  logic: icon('X', ['..XXXX..', '.XX..XX.', '.....XX.', '....XX..', '...XX...', '...XX...', '........', '...XX...']),
  arena: icon('Xgw', ['........', '..XXXX..', '.XggggX.', 'XggwwggX', 'XggwwggX', '.XggggX.', '..XXXX..', '........']),
  ring: icon('o', ['..oooo..', '.o....o.', 'o......o', 'o......o', 'o......o', 'o......o', '.o....o.', '..oooo..']),
  trophy: icon('Xy', ['.XXXXXX.', 'XyyyyyyX', 'XyyyyyyX', '.XyyyyX.', '..XyyX..', '...XX...', '..XyyX..', '.XXXXXX.']),
  badge: icon('Xyr', ['.rr..rr.', '..rrrr..', '...rr...', '..XXXX..', '.XyyyyX.', '.XyXXyX.', '.XyyyyX.', '..XXXX..']),
  star: icon('y', ['...yy...', '...yy...', 'yyyyyyyy', '.yyyyyy.', '..yyyy..', '.yy..yy.', 'yy....yy', '........']),
  // Verdicts and notices (always shown with a word, never colour alone)
  good: icon('g', ['........', '.......g', '......gg', 'g....gg.', 'gg..gg..', '.gggg...', '..gg....', '........']),
  bad: icon('r', ['r......r', 'rr....rr', '.rr..rr.', '..rrrr..', '..rrrr..', '.rr..rr.', 'rr....rr', 'r......r']),
  neutral: icon('s', ['..ssss..', '.s....s.', 's......s', 's.ssss.s', 's.ssss.s', 's......s', '.s....s.', '..ssss..']),
  warning: icon('Xy', ['...yy...', '..yyyy..', '..yXXy..', '.yyXXyy.', '.yyXXyy.', 'yyyyyyyy', 'yyyXXyyy', 'yyyyyyyy']),
  info: icon('bw', ['..bbbb..', '.bbwwbb.', 'bbbbbbbb', 'bbbwwbbb', 'bbbwwbbb', 'bbbwwbbb', '.bbwwbb.', '..bbbb..']),
  lock: icon('Xo', ['..XXXX..', '.X....X.', '.X....X.', 'XXXXXXXX', 'XooooooX', 'XoooXooX', 'XoooXooX', 'XXXXXXXX']),
  // Emotes (shared/src/constants.js EMOTES)
  WAVE: icon('k', ['.k.k.k..', '.k.k.k.k', '.k.k.k.k', '.kkkkkkk', 'kkkkkkkk', '.kkkkkk.', '..kkkk..', '..kkkk..']),
  THUMBS_UP: icon('k', ['...k....', '..kk....', '..kk....', 'kkkkkkk.', 'kkkkkkkk', 'kkkkkkk.', 'kkkkkkk.', 'kkkkkk..']),
  CLAP: icon('ky', ['y......y', '..k..k..', '.kk..kk.', '.kkkkkk.', '.kkkkkk.', '..kkkk..', '..kkkk..', 'y......y']),
  LAUGH: icon('Xyr', ['..yyyy..', '.yyyyyy.', 'yyXyyXyy', 'yyyyyyyy', 'yXXXXXXy', 'yyXrrXyy', '.yyXXyy.', '..yyyy..']),
  WOW: icon('Xy', ['..yyyy..', '.yyyyyy.', 'yXyyyyXy', 'yyyyyyyy', 'yyyXXyyy', 'yyXyyXyy', '.yyXXyy.', '..yyyy..']),
  HEART: icon('r', ['.rr..rr.', 'rrrrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...', '........']),
  THANKS: icon('or', ['..r..r..', '...rr...', 'oooroooo', 'oooroooo', 'oooroooo', 'oooroooo', 'oooroooo', '........']),
  GG: icon('X', ['........', '.XX..XX.', 'X...X...', 'X.XXX.XX', 'X..XX..X', '.XX..XX.', '........', '........']),
  SORRY: icon('Xb', ['..bbbb..', '.bbbbbb.', 'bbXbbXbb', 'bbbbbbbb', 'bbbXXbbb', 'bbXbbXbb', '.bbbbbb.', '..bbbb..']),
  THINK: icon('Xy', ['..yyyy..', '.yXXXyy.', 'yyyyyXyy', 'yyyyXyyy', 'yyyXyyyy', 'yyyyyyyy', '.yyXyyy.', '..yyyy..']),
};

/** The pixel rows of an icon (for canvas textures in 3D), or null. */
export const iconArt = (name) => ICONS[name] ?? null;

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
