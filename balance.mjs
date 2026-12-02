// The balance of the garage: headless bot matches, one team on a part of the garage (the rest stock), the other all
// stock, sides swapped every other match. Prints the wins, draws and the goal difference per part: no part should win
// far more often than stock.
//   npm run balance                 (BALANCE_MATCHES matches per part, default below; BALANCE_MINUTES each)
import { CONFIG } from './src/config.js';
import { Simulation } from './src/core/Simulation.js';
import { STOCK } from './src/rules/gear.js';

const MATCHES = Number(process.env.BALANCE_MATCHES) || 8;
const MINUTES = Number(process.env.BALANCE_MINUTES) || 4;   // match time of each (the clock stops it, or the target)
const STEP = 1 / 60;
const ARENA = 'meadow';
const LEVEL = 'normal';

/** One match: the riders of `team` fly `gear`, everybody else stock. Returns the goal difference for that team. */
function play(gear, team) {
  const sim = new Simulation({});
  const teams = Object.keys(CONFIG.teams).slice(0, 2);
  sim.setup({ teams, pitchSize: CONFIG.pitch.defaultSize, arena: ARENA, difficulty: LEVEL, humans: [] });
  for (const r of sim.ctx.riders) r.setLoadout(r.team === teams[team] ? gear : STOCK);
  for (let t = 0; t < MINUTES * 60 && sim.phase !== 'over'; t += STEP) sim.step(STEP);
  const score = sim.ctx.match.score;
  return score[teams[team]] - score[teams[1 - team]];
}

const rows = [];
for (const slot of CONFIG.garage.slots) {
  for (const id of Object.keys(CONFIG.garage.parts[slot])) {
    const gear = { ...STOCK, [slot]: id };
    let wins = 0;
    let draws = 0;
    let diff = 0;
    for (let i = 0; i < MATCHES; i++) {
      const d = play(gear, i % 2);
      wins += d > 0 ? 1 : 0;
      draws += d === 0 ? 1 : 0;
      diff += d;
    }
    rows.push({ part: `${slot}.${id}`, wins, draws, losses: MATCHES - wins - draws, goalDiff: (diff / MATCHES).toFixed(1) });
    console.log(rows.at(-1));
  }
}
console.table(rows);
