// The Warden: he slides and dives along his goal whichever way he looks, a dive slides on at its end, bots catch with
// the same reach as a player, and the shot prediction (rules/shots.js) is where a shot really crosses the goal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG } from '../core/math.js';
import { Simulation } from '../core/Simulation.js';
import { resolveContacts } from '../rules/Contacts.js';
import { shotCrossing } from '../rules/shots.js';

const STEP = 1 / 120;
const LOOK = 40 * DEG;           // the warden looks this far off straight out of his goal
const SLIDE = 0.5;               // seconds of sliding
const SHOT_FROM = 30;            // metres in front of the goal a shot is thrown from
const SHOT_SPEED = 32;
const SHOT_RISE = 4;             // m/s upwards at the throw
const SHOT_WIDE = 6;             // m/s across the goal
const TOLERANCE = 0.25;          // metres between the predicted and the flown crossing (the flight is stepped)

/** A bot match on the meadow; returns the context and the warden of the first team, hovering in front of his goal. */
function scene(difficulty = 'normal') {
  const sim = new Simulation({ settings: { difficulty } });
  sim.setup({ teams: ['supernova', 'eclipse'], pitchSize: CONFIG.pitch.defaultSize, arena: 'meadow', difficulty, humans: [] });
  const { ctx } = sim;
  const team = ctx.pitch.teams[0];
  const warden = ctx.riders.find((r) => r.team === team && r.role === 'warden');
  const goal = ctx.pitch.goalOf(team);
  const out = -ctx.pitch.defendSide(team); // +1 or -1 along x, out of the goal into the pitch
  const yawOut = Math.atan2(out, 0);       // facing straight out (yaw 0 faces +z)
  warden.placeAt(goal.pos.clone().add(new THREE.Vector3(out * 6, 0, 0)), yawOut + LOOK);
  return { sim, ctx, warden, goal, out };
}

test('the warden slides along his goal line, not along his own sideways, when he looks off to one side', () => {
  const { ctx, warden } = scene();
  const from = warden.pos.clone();
  warden.intent.strafe = 1;
  for (let t = 0; t < SLIDE; t += STEP) warden.update(STEP, ctx.pitch);
  const moved = warden.pos.clone().sub(from);
  assert.ok(Math.abs(moved.z) > 1, `slid ${moved.z.toFixed(2)} m along the goal`);
  assert.ok(Math.abs(moved.x) < 1e-6, `and ${moved.x} m out of it`);
  assert.equal(Math.sign(moved.z), Math.sign(warden.right.z), 'to the side of the screen the key is');
});

test('a dive covers its full length along the goal and slides on at the end', () => {
  const { ctx, warden } = scene();
  const def = CONFIG.tricks.list.diveRight;
  const from = warden.pos.clone();
  assert.ok(ctx.tricks.start(warden, 'rollRight'), 'the roll key dives for a warden');
  for (let t = 0; t < def.duration + STEP; t += STEP) ctx.tricks.update(warden, STEP);
  const moved = warden.pos.clone().sub(from);
  assert.ok(Math.abs(Math.abs(moved.z) - def.shift) < 1e-6, `dove ${moved.z.toFixed(2)} m`);
  assert.ok(Math.abs(moved.x) < 1e-6);
  assert.ok(warden.vel.dot(warden.side) >= def.carry - 1e-6, 'slides on');
});

test('a bot warden catches with exactly the reach a player has, on every level', () => {
  for (const level of Object.keys(CONFIG.ai.levels)) {
    const { sim, ctx, warden } = scene(level);
    sim.ai.update(STEP);
    const reach = warden.roleCfg.catchRadius + ctx.comet.radius;
    ctx.comet.reset(warden.pos.clone().add(new THREE.Vector3(0, reach * 1.02, 0)));
    resolveContacts(ctx);
    assert.equal(ctx.comet.holder, null, `${level}: just out of reach`);
    ctx.comet.reset(warden.pos.clone().add(new THREE.Vector3(0, reach * 0.98, 0)));
    resolveContacts(ctx);
    assert.equal(ctx.comet.holder, warden, `${level}: just within reach`);
  }
});

test('the predicted crossing of a shot is where it really crosses the goal plane', () => {
  const { ctx, warden, goal, out } = scene();
  const { comet, pitch } = ctx;
  warden.pos.y += 50; // out of the way
  comet.reset(goal.pos.clone().add(new THREE.Vector3(out * SHOT_FROM, 0, 0)));
  comet.vel.set(-out * SHOT_SPEED, SHOT_RISE, SHOT_WIDE);
  const shot = shotCrossing(ctx, warden.team);
  assert.ok(shot, 'a shot on the way');
  const predicted = shot.point.clone();
  const plane = goal.pos.x + out * CONFIG.rules.shot.plane;
  let flown = 0;
  while ((comet.pos.x - plane) * out > 0) {
    comet.update(STEP, pitch);
    flown += STEP;
  }
  assert.ok(comet.pos.distanceTo(predicted) < TOLERANCE, `${comet.pos.distanceTo(predicted).toFixed(2)} m off`);
  assert.ok(Math.abs(flown - shot.t) < TOLERANCE / SHOT_SPEED + STEP, `${flown} s vs ${shot.t} s`);
});
