import { CONFIG } from '../config.js';

const P = CONFIG.palette;
const PC = CONFIG.pitch;

/** Top-down pixel radar. Rotated so the player always attacks to the right. */
export class Minimap {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.ctx = ctx;
    this.time = 0;
  }

  draw(dt) {
    this.time += dt;
    const { g, canvas, ctx } = this;
    const W = canvas.width;
    const H = canvas.height;
    const { a, b } = PC.bounds;
    const p = ctx.player;
    const flip = p && ctx.pitch.attackSign(p.team) < 0 ? -1 : 1;
    const sx = (x) => Math.round(W / 2 + (flip * x * (W / 2 - 3)) / a);
    const sy = (z) => Math.round(H / 2 + (flip * z * (H / 2 - 3)) / b);
    const dot = (pos, color, size = 2) => {
      g.fillStyle = color;
      g.fillRect(sx(pos.x) - Math.floor(size / 2), sy(pos.z) - Math.floor(size / 2), size, size);
    };

    g.fillStyle = P.paper;
    g.fillRect(0, 0, W, H);
    g.fillStyle = P.pitch;
    g.beginPath();
    g.ellipse(W / 2, H / 2, W / 2 - 3, H / 2 - 3, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = P.pitchLine;
    g.fillRect(Math.round(W / 2), 4, 1, H - 8);

    for (const team of Object.keys(CONFIG.teams)) {
      for (const h of ctx.pitch.defendedHoops(team)) dot(h, P.hoop, 2);
    }
    for (const r of ctx.riders) {
      if (r === p) continue;
      dot(r.pos, r.ready ? CONFIG.teams[r.team].color : P.inkSoft, 2);
    }
    for (const s of ctx.stingers) dot(s.pos, P.ink, 2);
    if (!ctx.comet.holder) dot(ctx.comet.pos, P.comet, 3);
    if (ctx.glint.visible && p?.role === 'tracker' && Math.sin(this.time * 10) > -0.3) dot(ctx.glint.pos, P.glint, 3);

    if (p) {
      dot(p.pos, P.ink, 4);
      dot(p.pos, p.hasComet ? P.comet : CONFIG.teams[p.team].color, 2);
      g.fillStyle = P.ink;
      g.fillRect(sx(p.pos.x + p.forward.x * 7) , sy(p.pos.z + p.forward.z * 7), 1, 1);
    }
  }
}
