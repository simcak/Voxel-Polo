// The solid outer shell of every arena with free flight, as plain numbers (the LAN server needs them for the open
// world, see Region): rings round the flight area and the height of the top. Picked by CONFIG.arenas.*.roam.shell.
//   base:   the front wall of the stands (inside it is the arena)
//   outer:  the foot of the outer wall
//   widest: where the outer wall reaches out furthest
//   roof:   the height of the top (you fly in over it)
//   plaza:  the paved square round the building
//   ring(d): the ellipse `d` metres (at pitch scale 1) out from the flight area

const sum = (list, key) => list.reduce((n, item) => n + item[key], 0);

const SHELLS = {
  /** Tauron Arena Kraków: two tiers of stands, a swelling facade, a roof ring open over the pitch. */
  tauron(cfg, ring, scale) {
    const T = cfg.tauron;
    const outer = T.gap + sum(T.tiers, 'depth') + T.concourse + T.facade.gap;
    return { base: ring(T.gap), outer: ring(outer), widest: ring(outer + T.facade.bulge), roof: T.roof.height * scale, plaza: T.plaza };
  },

  /** The Colosseum: the podium wall, the stands and the arcades up to the attic, open to the sky. */
  colosseum(cfg, ring, scale) {
    const F = cfg.facade;
    const outer = cfg.podium.gap + cfg.cavea.depth + F.gap;
    return { base: ring(cfg.podium.gap), outer: ring(outer), widest: ring(outer + F.thickness), roof: (sum(F.stories, 'height') + F.attic) * scale, plaza: cfg.plaza };
  },
};

/** The shell of arena `cfg` (CONFIG.arenas.*) for flight `bounds` { a, b } at pitch `scale`. */
export function arenaShell(cfg, bounds, scale) {
  const ring = (d) => ({ a: bounds.a + d * scale, b: bounds.b + d * scale });
  const shell = SHELLS[cfg.roam.shell](cfg, ring, scale);
  return { ...shell, plaza: { a: shell.widest.a * shell.plaza, b: shell.widest.b * shell.plaza }, ring };
}
