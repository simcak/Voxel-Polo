import { Colosseum } from './Colosseum.js';
import { Krakow } from './Krakow.js';
import { Meadow } from './Meadow.js';

/**
 * Scenery builders by arena id (their settings live in CONFIG.arenas). A builder gets (world, settings),
 * adds its scenery to the world and sets `stands` (crowd sections) and `adSlots` (ad faces); `update(dt, time)`
 * is optional. See Meadow.js.
 */
export const SCENERY = { meadow: Meadow, colosseum: Colosseum, krakow: Krakow };
