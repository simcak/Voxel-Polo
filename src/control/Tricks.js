import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, TAU, clamp, easeInOut } from '../core/math.js';

const T = CONFIG.tricks;

/** Which trick a key triggers for this rider (roles may remap keys, e.g. warden dives). */
export function trickFor(rider, key) {
  return rider.roleCfg.tricks?.[key] ?? key;
}

/** Quick out, soft landing: how much of a trick's shift/rise is done at progress p. */
const travel = (p) => 1 - (1 - p) ** 3;

/**
 * Broom tricks and warden dives. A trick rotates the rider's body (not the flight path),
 * may move the rider a set distance (shift sideways, rise up or down), stretch the catch radius,
 * fill the boost meter and chain into combos.
 */
export class Tricks {
  constructor(events) {
    this.events = events;
  }

  start(rider, key) {
    const def = T.list[trickFor(rider, key)];
    if (!def || rider.trick || !rider.controllable || rider.cooldowns.trick > 0) return false;
    // The sideways direction is fixed when the trick starts, so turning mid-roll does not bend it.
    const side = new THREE.Vector3().copy(rider.right).multiplyScalar(def.dir ?? 1);
    rider.trick = { def, t: 0, done: 0, side };
    if (def.dodge) rider.invuln = Math.max(rider.invuln, def.duration);
    rider.endDrift(false);
    this.events.emit('trick:start', { rider, def });
    return true;
  }

  update(rider, dt) {
    rider.comboTimer -= dt;
    if (rider.comboTimer <= 0) rider.combo = 0;
    const trick = rider.trick;
    if (!trick) return;
    if (!rider.ready) {
      rider.trick = null;
      rider.trickRotation.set(0, 0, 0);
      return;
    }

    trick.t += dt;
    const { def } = trick;
    const p = clamp(trick.t / def.duration, 0, 1);

    // Displacement: exactly `shift` metres sideways and `rise` metres up over the trick.
    const moved = travel(p);
    const step = moved - trick.done;
    trick.done = moved;
    if (def.shift) rider.pos.addScaledVector(trick.side, def.shift * step);
    if (def.rise) rider.pos.y += def.rise * step;

    const angle = def.shape === 'lean' ? Math.sin(Math.PI * p) * (def.angle ?? 60) * DEG * def.dir : easeInOut(p) * TAU * def.dir;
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
      if (def.recover && !trick.caught) rider.recover = Math.max(rider.recover, def.recover); // only a missed save costs control
      if (!def.boost) return; // saves are not tricks: no combo, no boost
      rider.combo = Math.min(rider.combo + 1, T.maxCombo);
      rider.comboTimer = T.comboWindow;
      const gain = def.boost * rider.combo;
      rider.boost = Math.min(1, rider.boost + gain);
      rider.stats.tricks++;
      this.events.emit('trick', { rider, label: def.label, combo: rider.combo, gain });
    }
  }
}
