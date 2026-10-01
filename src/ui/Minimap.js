import { CONFIG } from '../config.js';

const P = CONFIG.palette;
const LINES = CONFIG.pitch.markings;
const MARGIN = 2;                // pixels between the flight area and the edge of the map
const DOT = 2;                   // pixels of a rider, a missile or a beacon
const BIG = 3;                   // …of the Comet and of a scooter on the ground
const ARROW = { length: 4, width: 2 }; // the player: an arrow pointing where they fly

/**
 * Top-down pixel map of the pitch drawn to scale (one scale for both axes): the flight area, the grass
 * with its lines, the water of the creases, the goals, the penalty boxes, riders, beacons, missiles and the
 * Comet (in its carrier's hands too). Turned so the player always attacks to the right.
 */
export class Minimap {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.ctx = ctx;
    this.pitch = null;
  }

  /** Sizes the map for a pitch: the canvas keeps its height, its width follows the flight area. */
  fit(pitch) {
    const { a, b } = pitch.bounds;
    this.scale = (this.canvas.height / 2 - MARGIN) / b; // pixels per metre
    this.canvas.width = Math.round(2 * (a * this.scale + MARGIN));
    this.pitch = pitch;
  }

  draw() {
    const { g, canvas, ctx } = this;
    const { pitch } = ctx;
    if (pitch !== this.pitch) this.fit(pitch);
    const W = canvas.width;
    const H = canvas.height;
    const k = this.scale;
    const p = ctx.player;
    const flip = p && pitch.attackSign(p.team) < 0 ? -1 : 1;
    const X = (x) => W / 2 + flip * x * k;
    const Y = (z) => H / 2 + flip * z * k;
    const ellipse = (a, b) => {
      g.beginPath();
      g.ellipse(W / 2, H / 2, a * k, b * k, 0, 0, Math.PI * 2);
    };
    const box = (x, z, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(Math.round(X(x) - w / 2), Math.round(Y(z) - h / 2), w, h);
    };

    g.fillStyle = P.paper;
    g.fillRect(0, 0, W, H);
    // The flight area, the grass on it and the water of both creases (cut to the grass).
    g.fillStyle = P.grass;
    ellipse(pitch.bounds.a, pitch.bounds.b);
    g.fill();
    const { a, b } = pitch.surface;
    g.fillStyle = P.pitch;
    ellipse(a, b);
    g.fill();
    g.save();
    ellipse(a, b);
    g.clip();
    g.fillStyle = P.shallows;
    const crease = pitch.creaseX * k;
    g.fillRect(0, 0, W / 2 - crease, H);
    g.fillRect(W / 2 + crease, 0, W / 2 - crease, H);
    g.restore();
    // Lines: the edge of the grass, the centre line and the centre circle.
    g.strokeStyle = P.pitchLine;
    g.lineWidth = 1;
    ellipse(a - LINES.edge, b - LINES.edge);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, H / 2, LINES.centre * k, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = P.pitchLine;
    g.fillRect(Math.round(W / 2), Math.round(H / 2 - (b - LINES.edge) * k), 1, Math.round(2 * (b - LINES.edge) * k));

    // Goals seen from above: a bar each, as long as the frame is wide. Penalty boxes by the centre line.
    for (const g of pitch.allGoals) {
      const length = Math.max(1, Math.round(2 * Math.max(...g.outer.map(([u]) => Math.abs(u))) * k));
      box(g.pos.x, g.pos.z, DOT, length, P.goal);
    }
    for (const team of pitch.teams) {
      const spot = pitch.benchSpot(team);
      box(spot.x, spot.z, BIG, DOT, CONFIG.teams[team].color);
    }

    for (const r of ctx.riders) {
      if (r === p) continue;
      const kit = r.role === 'warden' ? CONFIG.teams[r.team].wardenKit : CONFIG.teams[r.team];
      box(r.pos.x, r.pos.z, DOT, DOT, r.ready ? kit.color : P.inkSoft);
    }
    for (const b of ctx.beacons) if (b.state !== 'hidden') box(b.pos.x, b.pos.z, DOT, DOT, b.free ? P.beacon : P.highlight);
    for (const m of ctx.missiles) box(m.pos.x, m.pos.z, DOT, DOT, p && m.team !== p.team ? P.danger : P.ink); // red: fired at the player's team
    if (p && p.mode !== 'fly') box(p.scooterPos.x, p.scooterPos.z, BIG, BIG, CONFIG.teams[p.team].color);
    if (p) this.drawPlayer(X(p.pos.x), Y(p.pos.z), flip * p.forward.x, flip * p.forward.z, CONFIG.teams[p.team].color);
    if (!ctx.comet.dead) box(ctx.comet.pos.x, ctx.comet.pos.z, BIG, BIG, P.comet);
  }

  /** The player: an arrow in their team colour, outlined, pointing where they fly. */
  drawPlayer(x, y, dx, dz, color) {
    const g = this.g;
    const len = Math.hypot(dx, dz) || 1;
    const fx = dx / len;
    const fz = dz / len;
    const { length, width } = ARROW;
    g.beginPath();
    g.moveTo(x + fx * length, y + fz * length);
    g.lineTo(x - fx * width + fz * width, y - fz * width - fx * width);
    g.lineTo(x - fx * width - fz * width, y - fz * width + fx * width);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = P.ink;
    g.stroke();
  }
}
