import { RIDER_MODES } from '../../shared/src/constants.js';
import { lerp, wrapAngle } from '../core/math.js';

/**
 * Snapshots of other players kept a little in the past and blended, like the riders of a LAN match (net/Mirror.js):
 * shown `delay` seconds late, every player is between two snapshots that both arrived. Times are the local clock at
 * arrival (seconds), so a late or uneven server does not stutter. Pure: no three.js, no DOM.
 */
export class SnapshotBuffer {
  constructor({ delay, keep }) {
    this.delay = delay;          // seconds shown in the past (NET.interpDelay)
    this.keep = keep;            // snapshots kept
    this.snaps = [];             // { at, players: Map(id → [x, y, z, yaw, pitch]) }
  }

  /** A world:snapshot arrived at local time `at`: players [id, x, y, z, yaw, pitch, mode (, sx, sy, sz, syaw)][]. */
  push(at, players) {
    this.snaps.push({ at, players: new Map(players.map(([id, ...rest]) => [id, rest])) });
    if (this.snaps.length > this.keep) this.snaps.shift();
  }

  clear() {
    this.snaps.length = 0;
  }

  /**
   * Where everybody is at local time `now`: Map(id → { x, y, z, yaw, pitch, mode, scooter }). A player missing from the
   * newer of the two snapshots has left; one only in the newer has just come and stands there. What they do (mode) and
   * where their scooter stands ([x, y, z, yaw] while off it, else null) are the newer snapshot's.
   */
  sample(now) {
    const out = new Map();
    const S = this.snaps;
    if (!S.length) return out;
    const t = now - this.delay;
    let i = S.findIndex((s) => s.at > t);
    if (i === -1) i = S.length - 1;          // past the newest: hold it
    const b = S[i];
    const a = S[Math.max(0, i - 1)];
    const span = b.at - a.at;
    const k = span > 0 ? Math.min(1, Math.max(0, (t - a.at) / span)) : 1;
    for (const [id, nb] of b.players) {
      const na = a.players.get(id) ?? nb;
      out.set(id, {
        x: lerp(na[0], nb[0], k),
        y: lerp(na[1], nb[1], k),
        z: lerp(na[2], nb[2], k),
        yaw: na[3] + wrapAngle(nb[3] - na[3]) * k,
        pitch: lerp(na[4], nb[4], k),
        mode: RIDER_MODES[nb[5]] ?? RIDER_MODES[0],
        scooter: nb.length > 6 ? nb.slice(6, 10) : null,
      });
    }
    return out;
  }
}
