import { RENAISSANCE } from './renaissance.js';
import { ROMAN } from './roman.js';

// The landmarks of the cities, by kind (CONFIG.arenas.*.landmarks: kind). Every model is drawn in its own frame: +z
// runs along the building (for a church from the front to the apse), +x across it, y up from the ground; the city plan
// turns and moves it into place.
//
// A model calls add(kind, [x, y, z], [width, height, depth], colour, { yaw, solid }) for each part, where y is the
// bottom of the part and kind is one of box · cylinder · octagon · cone · spire · pyramid · prism (a gable roof,
// ridge along z) · dome · arch (a wall with a round-headed opening, facing z) · vault (a half cylinder along z).
// It returns its footprint on the ground: [width, depth].

const MODELS = { ...RENAISSANCE, ...ROMAN };

/** Builds one landmark with `add` from its config `L` and the city colours `C`; returns its footprint. */
export function buildLandmark(L, C, add) {
  return MODELS[L.kind](L, C, add);
}

export { tower } from './renaissance.js';
