import { CONFIG } from '../../config.js';
import { el } from '../text.js';

const P = CONFIG.palette;
// The pixel art of the talking head, in video pixels from the middle of the frame: [x, y, width, height].
const FACE = {
  head: [-12, 10, 24, 28], hair: [-13, 6, 26, 8], jacket: [-18, 38, 36, 16],
  eyes: [[-7, 20], [3, 20]], eye: [4, 3], mouth: [-4, 30, 8, 4], ground: 0.7, tear: [4, 3],
};
const rect = (g, cx, [x, y, w, h], dx = 0) => g.fillRect(cx + x + dx, y, w, h);

/**
 * The "deepfake" video of an ad: a famous face talking, drawn in pixels, with the tells of a fake built in: the lips
 * lag behind the words, the edges of the face ghost, now and then a frame tears. The outcome names the tells later.
 */
export function deepfakeVideo(caption) {
  const V = CONFIG.phone.video;
  const T = CONFIG.ui.inbox.video;
  const canvas = el('canvas', { class: 'video__canvas', width: String(V.width), height: String(V.height), role: 'img', 'aria-label': caption });
  const play = el('button', { type: 'button', class: 'video__play ubtn ubtn--primary' }, `▶ ${T.play}`);
  const words = caption.split(' ');
  const node = el('figure', { class: 'video' }, el('span', { class: 'video__badge' }, T.sponsored), el('span', { class: 'video__live' }, T.live), canvas, play);
  const g = canvas.getContext('2d');
  let start = 0;
  let timer = null;

  const draw = (t) => {
    const W = V.width;
    const H = V.height;
    g.fillStyle = P.skyTop;
    g.fillRect(0, 0, W, H);
    g.fillStyle = P.skyHorizon;
    g.fillRect(0, H * FACE.ground, W, H * (1 - FACE.ground));
    const cx = W / 2;
    const face = (dx, alpha) => {
      g.globalAlpha = alpha;
      g.fillStyle = P.skin[1];
      rect(g, cx, FACE.head, dx);
      g.fillStyle = P.hair[1];
      rect(g, cx, FACE.hair, dx);
      g.fillStyle = P.comet;
      rect(g, cx, FACE.jacket, dx);
      g.globalAlpha = 1;
    };
    face(V.ghost, V.ghostAlpha);                          // the ghost of a pasted face
    face(0, 1);
    const blink = t % V.blink < V.blinkTime;
    g.fillStyle = P.ink;
    for (const [x, y] of FACE.eyes) g.fillRect(cx + x, y, FACE.eye[0], blink ? 1 : FACE.eye[1]);
    // The mouth moves with the words from `lipLag` seconds ago: out of step with the caption.
    const spoken = Math.floor(Math.max(0, t - V.lipLag) / V.wordTime);
    const open = spoken < words.length && Math.sin((t - V.lipLag) * Math.PI * 2 / V.wordTime) > 0;
    g.fillStyle = P.danger;
    const [mx, my, mw, mh] = FACE.mouth;
    g.fillRect(cx + mx, my, mw, open ? mh : 1);
    if (Math.random() < V.glitch) {                       // a torn frame
      const y = Math.floor(Math.random() * H);
      const [band, shift] = FACE.tear;
      g.drawImage(canvas, 0, y, W, band, shift, y, W, band);
    }
    const shown = words.slice(0, Math.min(words.length, Math.floor(t / V.wordTime) + 1)).join(' ');
    canvas.setAttribute('aria-label', shown);
    node.dataset.caption = shown;
  };

  play.addEventListener('click', () => {
    play.hidden = true;
    start = performance.now();
    clearInterval(timer);
    timer = setInterval(() => {
      if (!node.isConnected) return clearInterval(timer);
      draw((performance.now() - start) / 1000);
    }, 1000 / V.fps);
  });
  draw(0);
  return node;
}
