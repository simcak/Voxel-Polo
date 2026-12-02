import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, TAU, clamp, easeInOut } from '../core/math.js';

const T = CONFIG.tricks;

/** Which trick a key triggers for this rider (roles may remap keys, e.g. warden dives). */
export function trickFor(rider, key) {
  return rider.roleCfg.tricks?.[key] ?? key;
}

/** The body rotation of a trick at progress p (0..1). Also used to show other LAN players' tricks. */
export function trickRotation(out, def, p) {
  const angle = def.shape === 'lean' ? Math.sin(Math.PI * p) * (def.angle ?? 60) * DEG * def.dir : easeInOut(p) * TAU * def.dir;
  out.set(0, 0, 0);
  if (def.axis === 'roll') out.z = angle;
  else if (def.axis === 'pitch') out.x = -angle;
  else if (def.axis === 'yaw') out.y = angle;
  else if (def.axis === 'corkscrew') out.set(0, angle, angle);
  return out;
}

/** Quick out, soft landing: how much of a trick's shift/rise is done at progress p. */
const travel = (p) => 1 - (1 - p) ** 3;

/**
 * Scooter tricks and warden dives. A trick rotates the rider's body (not the flight path),
 * may move the rider a set distance (shift sideways, rise up or down), stretch the catch radius,
 * fill the boost meter (less and less while you keep tricking, see tricks.fatigue) and chain into combos.
 */
export class Tricks {
  constructor(events) {
    this.events = events;
  }

  start(rider, key) {
    const name = trickFor(rider, key);
    const def = T.list[name];
    if (!def || rider.trick || !rider.controllable || rider.pinned || rider.cooldowns.trick > 0) return false;
    // The sideways direction is fixed when the trick starts, so turning mid-roll does not bend it (a warden dives
    // along his goal, see roles.*.goalFrame).
    const side = new THREE.Vector3().copy(rider.side).multiplyScalar(def.dir ?? 1);
    rider.trick = { key: name, def, t: 0, done: 0, side };
    if (def.dodge) rider.invuln = Math.max(rider.invuln, def.dodge); // only the start of a roll dodges: it needs timing
    rider.endDrift(false);
    this.events.emit('trick:start', { rider, def });
    return true;
  }

  update(rider, dt) {
    rider.comboTimer -= dt;
    if (rider.comboTimer <= 0) rider.combo = 0;
    rider.trickFresh = Math.min(1, rider.trickFresh + T.fatigue.recover * dt);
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

    trickRotation(rider.trickRotation, def, p);

    if (p >= 1) {
      rider.trick = null;
      rider.trickRotation.set(0, 0, 0);
      rider.cooldowns.trick = def.cooldown;
      if (def.recover && !trick.caught) rider.recover = Math.max(rider.recover, def.recover); // only a missed save costs control
      if (def.carry) rider.vel.addScaledVector(trick.side, def.carry); // a dive slides on instead of stopping dead
      if (!def.boost || rider.speed < T.minSpeed) return; // saves are not tricks, and hovering tricks pay nothing
      rider.combo = Math.min(rider.combo + 1, T.maxCombo);
      rider.comboTimer = T.comboWindow;
      const gain = def.boost * rider.combo * rider.trickFresh;
      rider.trickFresh = Math.max(0, rider.trickFresh - T.fatigue.cost);
      rider.boost = Math.min(1, rider.boost + gain);
      rider.stats.tricks++;
      this.events.emit('trick', { rider, label: def.label, combo: rider.combo, gain });
    }
  }
}
