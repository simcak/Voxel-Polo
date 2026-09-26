// A 5×7 bitmap font and pixel-art logos for everything drawn into textures (fans' cards, ads, target faces).
// Canvas text would depend on web fonts being loaded; these pixels are always crisp and always there.
// Rows: '#' is a pixel. Glyphs are trimmed to their used columns, so the font is proportional.

const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
  ',': ['..', '..', '..', '..', '..', '.#', '#.'],
  '-': ['...', '...', '...', '###', '...', '...', '...'],
  "'": ['#', '#', '.', '.', '.', '.', '.'],
  ':': ['.', '#', '#', '.', '#', '#', '.'],
  '♥': ['.....', '##.##', '#####', '#####', '.###.', '..#..', '.....'],
};

export const GLYPH_HEIGHT = 7;
const SPACE = 3;                 // width of a space
const GAP = 1;                   // pixels between two letters
const LINE_GAP = 2;              // pixels between two lines

/** Pixel-art logos for the ads (rows of '#'). */
export const LOGOS = {
  fortyTwo: [
    '....##..######',
    '...###..######',
    '..####......##',
    '.##.##......##',
    '##..##..######',
    '#######.######',
    '#######.##....',
    '....##..##....',
    '....##..######',
    '....##..######',
  ],
};

const glyph = (ch) => GLYPHS[ch] ?? GLYPHS[ch.toUpperCase()] ?? null;
const cleanText = (text) => [...String(text).toUpperCase()].filter((ch) => ch === ' ' || glyph(ch)).join('');

/** Width in pixels of one line of text at scale 1. */
export function textWidth(text) {
  const chars = [...cleanText(text)];
  return chars.reduce((w, ch, i) => w + (ch === ' ' ? SPACE : glyph(ch)[0].length) + (i < chars.length - 1 ? GAP : 0), 0);
}

/** Draws one line of text with its top-left corner at (x, y); every font pixel is a `scale` × `scale` block. */
export function drawText(ctx, text, x, y, color, scale = 1) {
  ctx.fillStyle = color;
  let cx = x;
  for (const ch of cleanText(text)) {
    if (ch === ' ') {
      cx += (SPACE + GAP) * scale;
      continue;
    }
    const rows = glyph(ch);
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') ctx.fillRect(cx + rx * scale, y + ry * scale, scale, scale);
    });
    cx += (rows[0].length + GAP) * scale;
  }
}

/** Draws pixel art (rows of '#') with its top-left corner at (x, y). */
export function drawArt(ctx, rows, x, y, color, scale = 1) {
  ctx.fillStyle = color;
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') ctx.fillRect(x + rx * scale, y + ry * scale, scale, scale);
  });
}

/** Height in pixels of `lines` lines at scale 1. */
export const linesHeight = (lines) => lines * GLYPH_HEIGHT + (lines - 1) * LINE_GAP;

/**
 * Splits `text` into lines (at spaces) and picks the biggest whole scale that fits a width × height box.
 * Returns { lines, scale } (scale 0 when not even one pixel per font pixel fits).
 */
export function fitText(text, width, height) {
  const words = cleanText(text).split(' ').filter(Boolean);
  let best = { lines: [words.join(' ')], scale: 0 };
  // Every way to break the words into lines (messages are short: a handful of words at most).
  for (let mask = 0; mask < 1 << Math.max(0, words.length - 1); mask++) {
    const lines = [words[0]];
    for (let i = 1; i < words.length; i++) {
      if (mask & (1 << (i - 1))) lines.push(words[i]);
      else lines[lines.length - 1] += ` ${words[i]}`;
    }
    const w = Math.max(...lines.map(textWidth));
    const scale = Math.floor(Math.min(width / w, height / linesHeight(lines.length)));
    if (scale > best.scale) best = { lines, scale };
  }
  return best;
}

/** Draws text fitted by fitText, centred in the box at (x, y, width, height). */
export function drawFitted(ctx, fitted, x, y, width, height, color) {
  const { lines, scale } = fitted;
  if (scale <= 0) return;
  const lineStep = (GLYPH_HEIGHT + LINE_GAP) * scale;
  const top = y + Math.floor((height - linesHeight(lines.length) * scale) / 2);
  lines.forEach((line, i) => {
    drawText(ctx, line, x + Math.floor((width - textWidth(line) * scale) / 2), top + i * lineStep, color, scale);
  });
}
