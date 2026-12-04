import { CONFIG } from '../config.js';
import { kitOf, teamKit } from '../rules/kits.js';

const P = CONFIG.palette;
const LINES = CONFIG.pitch.markings;
// Sizes in CSS pixels (the canvas has as many pixels as the screen shows there: sharp on any display).
const MARGIN = 4;                // between the flight area and the edge of the map
const RIDER = 3.5;               // radius of a rider's dot…
const COMET = 4.5;               // …of the Comet (with a glow `COMET_GLOW` × as wide round it)…
const COMET_GLOW = 2;
const BEACON = 3.5;              // …half the width of a beacon's diamond…
const MISSILE = 2;               // …of a missile…
const SCOOTER = 4;               // …half the size of the scooter lying on the ground
const GOAL = 4;                  // how thick a goal is drawn
const OUTLINE = 1.5;
const ARROW = { length: 9, width: 5 }; // the player: an arrow pointing where they fly

/**
 * Top-down map of the pitch drawn to scale (one scale for both axes): the flight area, the grass with its lines, the
 * water of the creases, the goals in the colours of the teams that defend them, the penalty boxes, riders, beacons,
 * missiles and the Comet (in its carrier's hands too). Turned so the player always attacks to the right. Drawn smooth
 * at the density of the screen; what never moves (the pitch) is painted once per pitch into a layer of its own.
 */
export class Minimap {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.layer = document.createElement('canvas');
    this.ctx = ctx;
    this.key = '';
    this.cssHeight = 0;           // read once (and after a resize): reading it every frame would lay the page out
    window.addEventListener('resize', () => (this.cssHeight = 0));
  }

  /**
   * Sizes the map for a pitch and the screen (the CSS height stays, the width follows the flight area). False while the
   * map is not laid out (hidden).
   */
  fit(pitch, flip) {
    const { a, b } = pitch.bounds;
    const dpr = window.devicePixelRatio || 1;
    const height = this.cssHeight || (this.cssHeight = this.canvas.clientHeight);
    if (!height) return false;
    const key = `${pitch.arena}|${a}|${b}|${height}|${dpr}|${flip}`;
    if (key === this.key) return true;
    this.key = key;
    this.scale = (height / 2 - MARGIN) / b; // CSS pixels per metre
    this.width = 2 * (a * this.scale + MARGIN);
    this.height = height;
    this.dpr = dpr;
    this.canvas.style.width = `${this.width}px`;
    for (const c of [this.canvas, this.layer]) {
      c.width = Math.round(this.width * dpr);
      c.height = Math.round(height * dpr);
    }
    this.drawPitch(pitch, flip);
    return true;
  }

  /** x, z of the pitch → CSS pixels of the map. */
  at(x, z, flip) {
    return [this.width / 2 + flip * x * this.scale, this.height / 2 + flip * z * this.scale];
  }

  /** The pitch, painted once: grass, creases, lines, goals, penalty boxes. */
  drawPitch(pitch, flip) {
    const g = this.layer.getContext('2d');
    const k = this.scale;
    const W = this.width;
    const H = this.height;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const ellipse = (a, b) => {
      g.beginPath();
      g.ellipse(W / 2, H / 2, a * k, b * k, 0, 0, Math.PI * 2);
    };
    g.fillStyle = P.paper;
    g.fillRect(0, 0, W, H);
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
    g.strokeStyle = P.pitchLine;
    g.lineWidth = 1;
    ellipse(a - LINES.edge, b - LINES.edge);
    g.stroke();
    g.beginPath();
    g.arc(W / 2, H / 2, LINES.centre * k, 0, Math.PI * 2);
    g.moveTo(W / 2, H / 2 - (b - LINES.edge) * k);
    g.lineTo(W / 2, H / 2 + (b - LINES.edge) * k);
    g.stroke();
    // Goals seen from above, in the colours of their team, as long as the frame is wide; the penalty boxes.
    g.lineWidth = OUTLINE;
    g.strokeStyle = P.ink;
    for (const goal of pitch.allGoals) {
      const half = Math.max(...goal.outer.map(([u]) => Math.abs(u))) * k;
      const [x, y] = this.at(goal.pos.x, goal.pos.z, flip);
      g.fillStyle = teamKit(goal.team).color;
      g.fillRect(x - GOAL / 2, y - half, GOAL, 2 * half);
      g.strokeRect(x - GOAL / 2, y - half, GOAL, 2 * half);
    }
    for (const team of pitch.teams) {
      const spot = pitch.benchSpot(team);
      const [x, y] = this.at(spot.x, spot.z, flip);
      g.fillStyle = teamKit(team).color;
      g.fillRect(x - SCOOTER, y - GOAL / 2, 2 * SCOOTER, GOAL);
    }
  }

  draw() {
    const { g, ctx } = this;
    const { pitch } = ctx;
    const p = ctx.player;
    const flip = p && pitch.attackSign(p.team) < 0 ? -1 : 1;
    if (!this.fit(pitch, flip)) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.layer, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.lineWidth = OUTLINE;
    g.strokeStyle = P.ink;
    const dot = (pos, radius, color) => {
      const [x, y] = this.at(pos.x, pos.z, flip);
      g.beginPath();
      g.arc(x, y, radius, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
      g.stroke();
    };
    for (const r of ctx.riders) if (r !== p) dot(r.pos, RIDER, r.ready ? kitOf(r.team, r.role).color : P.inkSoft);
    for (const b of ctx.beacons) {
      if (b.state === 'hidden') continue;
      const [x, y] = this.at(b.pos.x, b.pos.z, flip);
      g.beginPath();
      g.moveTo(x, y - BEACON);
      g.lineTo(x + BEACON, y);
      g.lineTo(x, y + BEACON);
      g.lineTo(x - BEACON, y);
      g.closePath();
      g.fillStyle = b.free ? P.beacon : P.highlight;
      g.fill();
      g.stroke();
    }
    for (const m of ctx.missiles) dot(m.pos, MISSILE, p && m.team !== p.team ? P.danger : P.ink); // red: fired at the player's team
    if (p && p.mode !== 'fly') {
      const [x, y] = this.at(p.scooterPos.x, p.scooterPos.z, flip);
      g.fillStyle = teamKit(p.team).color;
      g.fillRect(x - SCOOTER, y - SCOOTER, 2 * SCOOTER, 2 * SCOOTER);
      g.strokeRect(x - SCOOTER, y - SCOOTER, 2 * SCOOTER, 2 * SCOOTER);
    }
    if (p) this.drawPlayer(...this.at(p.pos.x, p.pos.z, flip), flip * p.forward.x, flip * p.forward.z, teamKit(p.team).color);
    if (!ctx.comet.dead) {
      const [x, y] = this.at(ctx.comet.pos.x, ctx.comet.pos.z, flip);
      const glow = g.createRadialGradient(x, y, 0, x, y, COMET * COMET_GLOW);
      glow.addColorStop(0, P.comet);
      glow.addColorStop(1, 'transparent');
      g.fillStyle = glow;
      g.fillRect(x - COMET * COMET_GLOW, y - COMET * COMET_GLOW, 2 * COMET * COMET_GLOW, 2 * COMET * COMET_GLOW);
      dot(ctx.comet.pos, COMET, P.comet);
    }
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
    g.stroke();
  }
}
