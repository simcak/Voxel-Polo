import { CONFIG } from '../config.js';

const P = CONFIG.palette;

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
    const { a, b } = ctx.pitch.bounds;
    const p = ctx.player;
    const flip = p && ctx.pitch.attackSign(p.team) < 0 ? -1 : 1;
    // Riders out in the ring or a tunnel stick to the rim of the map.
    const sx = (x) => Math.round(Math.max(1, Math.min(W - 2, W / 2 + (flip * x * (W / 2 - 3)) / a)));
    const sy = (z) => Math.round(Math.max(1, Math.min(H - 2, H / 2 + (flip * z * (H / 2 - 3)) / b)));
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
    // Sand of the two creases (no goals from there)
    g.fillStyle = P.sand;
    for (const side of [-1, 1]) {
      const x1 = sx(side * ctx.pitch.creaseX);
      const x2 = sx(side * ctx.pitch.surface.a);
      g.fillRect(Math.min(x1, x2), Math.round(H * 0.3), Math.abs(x2 - x1), Math.round(H * 0.4));
    }
    g.fillStyle = P.pitchLine;
    g.fillRect(Math.round(W / 2), 4, 1, H - 8);
    g.fillStyle = P.ink;
    for (const t of ctx.pitch.tunnels) g.fillRect(sx(t.pit.x) - 1, sy(t.pit.z) - 1, 3, 3); // pits

    for (const team of ctx.pitch.teams) {
      for (const h of ctx.pitch.defendedHoops(team)) dot(h.pos, P.hoop, 2);
    }
    for (const r of ctx.riders) {
      if (r === p) continue;
      const kit = r.role === 'warden' ? CONFIG.teams[r.team].wardenKit : CONFIG.teams[r.team];
      dot(r.pos, r.ready ? kit.color : P.inkSoft, 2);
    }
    for (const s of ctx.stingers) dot(s.pos, P.ink, 2);
    if (!ctx.comet.holder) dot(ctx.comet.pos, P.comet, 3);

    if (p && p.mode !== 'fly') dot(p.broomPos, P.wood, 3);
    if (p) {
      dot(p.pos, P.ink, 4);
      dot(p.pos, p.hasComet ? P.comet : CONFIG.teams[p.team].color, 2);
      g.fillStyle = P.ink;
      g.fillRect(sx(p.pos.x + p.forward.x * 7) , sy(p.pos.z + p.forward.z * 7), 1, 1);
    }
  }
}
