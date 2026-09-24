import { CONFIG } from '../config.js';
import { TAU, clamp, easeInOut } from '../core/math.js';

const T = CONFIG.tricks;

/**
 * Broom tricks. Each trick spins the rider's body (not the flight path), fills the boost
 * meter and chains into combos. Barrel rolls also dodge Stingers.
 */
export class Tricks {
  constructor(events) {
    this.events = events;
  }

  start(rider, key) {
    const def = T.list[key];
    if (!def || rider.trick || !rider.ready || rider.cooldowns.trick > 0) return false;
    rider.trick = { def, t: 0 };
    if (def.dodge) rider.invuln = def.duration;
    if (def.lateral) rider.vel.addScaledVector(rider.right, def.lateral * def.dir);
    if (def.hop) rider.vel.y += def.hop;
    this.events.emit('trick:start', { rider, def });
    return true;
  }

  update(rider, dt) {
    rider.comboTimer -= dt;
    if (rider.comboTimer <= 0) rider.combo = 0;
    const trick = rider.trick;
    if (!trick) return;

    trick.t += dt;
    const { def } = trick;
    const p = clamp(trick.t / def.duration, 0, 1);
    const angle = easeInOut(p) * TAU * def.dir;
    const rot = rider.trickRotation;
    rot.set(0, 0, 0);
    if (def.axis === 'roll') rot.z = angle;
    else if (def.axis === 'pitch') rot.x = -angle;
    else if (def.axis === 'yaw') rot.y = angle;
    else if (def.axis === 'corkscrew') rot.set(0, angle, angle);

    if (p >= 1) {
      rider.trick = null;
      rot.set(0, 0, 0);
      rider.cooldowns.trick = def.cooldown;
      rider.combo = Math.min(rider.combo + 1, T.maxCombo);
      rider.comboTimer = T.comboWindow;
      const gain = def.boost * rider.combo;
      rider.boost = Math.min(1, rider.boost + gain);
      rider.stats.tricks++;
      this.events.emit('trick', { rider, label: def.label, combo: rider.combo, gain });
    }
  }
}
