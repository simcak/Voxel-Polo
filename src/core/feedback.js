import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { teamKit } from '../rules/kits.js';

const P = CONFIG.palette;
const FB = CONFIG.feedback;
const B = FB.bursts;
const RG = FB.rings;
const FW = CONFIG.effects.fireworks;

/** A burst that grows with the strength of a hit (m/s): see CONFIG.feedback.bursts.bump. */
const scaled = (b, strength) => ({
  count: Math.min(b.maxCount, b.count + strength * b.countPerDv),
  speed: b.speed + strength * b.speedPerDv,
  life: b.life,
  gravity: b.gravity,
});

/** Sound, particles and camera shake: purely cosmetic reactions of the page to game events. */
export function bindFeedback(game) {
  const { ctx, events, sfx, effects } = game;
  const live = () => game.ui !== 'menu';
  const near = (pos, rider) => live() && (rider === ctx.player || pos.distanceTo(ctx.camera.position) < FB.hearRadius);
  const shake = (rider, amount) => rider === ctx.player && game.cameraRig.addShake(amount);
  const punch = (degrees) => game.cameraRig.addPunch(degrees);
  const mine = (rider) => !!rider && rider === ctx.player;
  const bumpSound = (strength) => (strength >= CONFIG.physics.knockDv ? 'crash' : 'bump');
  // A mini-turbo or a rocket start: a ring of light and a puff of sparks out of the jets.
  const turbo = (rider) => {
    effects.ring(rider.pos, teamKit(rider.team).light, RG.turbo);
    effects.burst(rider.pos, [teamKit(rider.team).light, P.paper], B.turbo);
  };
  // Rockets from round the stands, bursting over the pitch.
  const fireworks = (colors) => {
    const { a, b } = ctx.pitch.bounds;
    effects.fireworks(Array.from({ length: FW.count }, (_, k) => {
      const t = (k / FW.count) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(t) * a * FW.out, 0, Math.sin(t) * b * FW.out);
    }), colors);
  };

  events.on('catch', ({ rider, kind }) => {
    effects.burst(ctx.comet.pos, [P.comet, P.cometSeam], B.catch);
    effects.ring(ctx.comet.pos, P.cometSeam, RG.catch);
    if (near(rider.pos, rider)) sfx.play(kind === 'pass' ? 'pass' : 'catch');
  });
  events.on('throw', ({ rider }) => near(rider.pos, rider) && sfx.play('throw'));
  events.on('beacon:spawn', ({ beacon }) => live() && ctx.player?.roleCfg.missiles && near(beacon.pos, ctx.player) && sfx.play('beacon'));
  events.on('beacon:claim', ({ rider, beacon }) => {
    effects.burst(beacon.pos, [P.beacon, P.beaconCore], B.beaconClaim);
    effects.ring(beacon.pos, P.beacon, RG.beaconClaim);
    if (mine(rider)) sfx.play('beacon');
  });
  events.on('missile:load', ({ rider, success }) => mine(rider) && sfx.play(success ? 'load' : 'typeBad'));
  events.on('missile:fire', ({ rider, missile }) => {
    if (missile) effects.burst(missile.pos, [P.missileFlame, P.smoke], B.missileFire);
    if (near(rider.pos, rider)) sfx.play('launch');
    shake(rider, FB.shake.missileFire);
  });
  events.on('missile:hit', ({ rider, pos }) => {
    effects.burst(pos, [P.missileFlame, P.danger, P.paper], B.missileHit);
    effects.burst(pos, [P.smoke, P.inkSoft], B.missileSmoke);
    effects.debris(pos, [P.missile, P.inkSoft, P.missileTip, teamKit(rider.team).color]);
    effects.ring(pos, P.missileFlame, RG.missileHit);
    effects.flash(pos, P.missileFlame, FB.flash.missileHit);
    if (near(rider.pos, rider)) sfx.play('blast');
    shake(rider, FB.shake.missileHit);
  });
  events.on('missile:blast', ({ pos }) => {
    effects.burst(pos, [P.smoke, P.inkSoft], B.missileBlast); // a miss: smoke only, so it never looks like a hit
    if (near(pos, null)) sfx.play('fizzle');
  });
  // A spin-out (a missile or a ram that landed): whoever caused it hears it wherever they are.
  events.on('rider:spin', ({ rider, by }) => {
    if (mine(by)) {
      sfx.play('hit');
      shake(by, FB.shake.hitConfirm);
      punch(FB.punch.hit);
    }
    if (mine(rider)) {
      sfx.play('spin');
      punch(FB.punch.hurt);
    }
  });
  events.on('missile:dodged', ({ rider, by }) => (mine(rider) || mine(by)) && sfx.play('swing'));
  events.on('bump', ({ a, b, strength, pos }) => {
    effects.burst(pos, [P.paper, P.paperShade], scaled(B.bump, strength));
    if (near(pos, mine(a) ? a : b)) sfx.play(bumpSound(strength));
    shake(a, strength * FB.shake.perDv);
    shake(b, strength * FB.shake.perDv);
  });
  events.on('knock', ({ rider, victim }) => (near(victim.pos, victim) || mine(rider)) && sfx.play('steal'));
  events.on('shove', ({ rider }) => mine(rider) && sfx.play('swing'));
  events.on('reach', ({ rider }) => mine(rider) && sfx.play('reach'));
  events.on('reach:miss', ({ rider }) => mine(rider) && sfx.play('grabMiss'));
  events.on('rider:fell', ({ rider }) => {
    const wet = ctx.pitch.inWater(rider.pos);
    effects.burst(rider.pos, wet ? [P.shallows, P.shallowsLight, P.paper] : [P.grassDark, P.pitch, P.paper], B.fall);
    effects.debris(rider.pos, wet ? [P.shallowsLight, P.paper] : [P.grassDark, P.pitch, P.shore]);
    effects.ring(rider.pos, P.paper, RG.fall);
    if (near(rider.pos, rider)) sfx.play(wet ? 'splash' : 'crash');
    shake(rider, FB.shake.fall);
  });
  events.on('solid:bump', ({ rider, strength, pos }) => {
    effects.burst(pos, [P.goal, P.paper], scaled(B.solidBump, strength));
    if (near(pos, rider)) sfx.play(bumpSound(strength));
    shake(rider, strength * FB.shake.perDv);
  });
  events.on('rider:mounted', ({ rider }) => mine(rider) && sfx.play('go'));
  events.on('foul', ({ fouler, victim }) => {
    if (live()) sfx.play('whistle');
    effects.burst(victim.pos, [P.danger, P.paper], B.foulVictim);
    effects.burst(fouler.pos, [P.paper, P.paperShade], B.foulBench); // arrives on the bench
  });
  events.on('rider:unbenched', ({ rider }) => {
    effects.burst(rider.pos, [teamKit(rider.team).light, P.paper], B.unbenched);
    if (mine(rider)) sfx.play('go');
  });
  events.on('notice', () => sfx.play('notice'));
  events.on('goal:denied', ({ goal }) => {
    effects.burst(ctx.comet.pos, [P.goalBlocked, P.paper], B.goalDenied);
    if (near(goal.pos, null)) sfx.play('denied');
  });
  events.on('kickoff', ({ rider, kind }) => {
    if (!mine(rider)) return;
    sfx.play(kind === 'stall' ? 'grabMiss' : 'turbo');
    if (kind === 'stall') effects.burst(rider.pos, [P.inkSoft, P.paperShade], B.stall);
    else turbo(rider);
  });
  events.on('warden:autopass', ({ rider }) => mine(rider) && sfx.play('pass'));
  events.on('penalty:start', ({ team }) => {
    if (live()) sfx.play('whistle');
    game.world?.penalty(team);
  });
  events.on('penalty:go', () => live() && sfx.play('countdown'));
  events.on('penalty:end', ({ result }) => live() && result === 'saved' && sfx.play('denied'));
  events.on('drift:start', ({ rider }) => mine(rider) && sfx.play('skid'));
  events.on('drift:stage', ({ rider }) => mine(rider) && sfx.play('spark'));
  events.on('drift:turbo', ({ rider }) => {
    turbo(rider);
    if (mine(rider)) sfx.play('turbo');
  });
  events.on('shield:block', ({ rider, by }) => (near(rider.pos, rider) || mine(by)) && sfx.play('bubble'));
  events.on('shield:pop', ({ rider }) => near(rider.pos, rider) && sfx.play('pop'));
  events.on('trick:start', ({ rider }) => {
    effects.burst(rider.pos, [P.paper, teamKit(rider.team).light], B.trickStart);
    effects.ring(rider.pos, teamKit(rider.team).light, RG.trick);
  });
  events.on('trick', ({ rider, combo }) => mine(rider) && sfx.play(combo > 1 ? 'combo' : 'trick'));
  events.on('typing:start', () => sfx.play('aim'));
  events.on('typing:key', ({ correct }) => sfx.play(correct ? 'key' : 'keyError'));
  events.on('typing:end', ({ quality, reason }) => sfx.play(reason === 'done' && quality >= FB.goodTyping ? 'typeGood' : 'typeBad'));
  events.on('aim:open', () => sfx.play('aim'));
  events.on('goal', ({ team }) => {
    const T = CONFIG.teams[team];
    const colors = [T.color, T.light, P.paper, P.accent];
    effects.burst(ctx.comet.pos, colors, B.goal);
    effects.ring(ctx.comet.pos, T.light, RG.goal);
    effects.flash(ctx.comet.pos, T.light, FB.flash.goal);
    effects.confetti(ctx.comet.pos, colors);
    fireworks(colors);
    game.world?.goals.cheer(ctx.pitch.otherTeam(team));
    game.world?.celebrate(team, CONFIG.match.goalCelebration + FB.celebrate.afterGoal);
    if (live()) sfx.play('goal');
  });
  events.on('match:over', ({ winner }) => {
    if (winner) game.world?.celebrate(winner, FB.celebrate.matchOver);
    if (winner) fireworks([CONFIG.teams[winner].color, CONFIG.teams[winner].light, P.paper, P.accent]);
    if (live()) sfx.play('victory');
  });
}
