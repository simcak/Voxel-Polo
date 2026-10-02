import { test } from 'node:test';
import assert from 'node:assert/strict';

// The server reads these modules of the game (docs/CLAUDE.md §5 rule 4): they must keep running in Node, without DOM.
test('the modules the server reads load in Node', async () => {
  assert.equal(typeof document, 'undefined');
  const { CONFIG } = await import('../config.js');
  const { Simulation } = await import('../core/Simulation.js');
  const { NET, packRider } = await import('../net/protocol.js');
  const { Pitch, pitchScale } = await import('../world/Pitch.js');
  const { cityPlan } = await import('../world/city/plan.js');
  await import('../control/commands.js');
  await import('../core/DayClock.js');
  assert.equal(NET.path, CONFIG.server.wsPath);
  assert.equal(typeof packRider, 'function');
  const pitch = new Pitch({ scale: pitchScale(CONFIG.pitch.defaultSize), arena: 'krakow' });
  assert.ok(pitch.region);
  assert.ok(cityPlan(CONFIG.arenas.krakow, pitch.scale).houses.length > 0);
  assert.equal(typeof Simulation, 'function');
});

test('a bot match runs headless and both teams score', async () => {
  const { Simulation } = await import('../core/Simulation.js');
  const sim = new Simulation({ settings: { difficulty: 'normal' } });
  sim.setup({ teams: ['supernova', 'eclipse'], pitchSize: 'standard', arena: 'meadow', humans: [] });
  const minutes = 6;
  for (let i = 0; i < minutes * 60 * 60 && sim.phase !== 'over'; i++) sim.step(1 / 60);
  const score = Object.values(sim.ctx?.match?.score ?? sim.match.score);
  assert.ok(score.every((s) => s > 0), `score ${score}`);
});
