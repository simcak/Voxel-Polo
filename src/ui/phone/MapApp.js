import { CONFIG } from '../../config.js';
import { fitCanvas } from '../CityMap.js';
import { drawMap } from '../mapDrawing.js';
import { icon } from '../money.js';
import { el } from '../text.js';

/** A small map round the player in the phone (names of the places only, as many as fit), with a button to the full map. */
export const mapApp = () => {
  let canvas = null;
  let phone = null;
  return {
    id: 'map',
    icon: 'map',
    mount(view, p) {
      phone = p;
      canvas = el('canvas', { class: 'phone__map', role: 'img', 'aria-label': CONFIG.ui.phone.apps.map });
      const full = el('button', { type: 'button', class: 'ubtn' }, icon('map', 16), CONFIG.ui.phone.fullMap);
      full.addEventListener('click', () => phone.game.openPanel('map'));
      view.append(canvas, full);
    },
    tick() {
      const game = phone.game;
      const region = game.ctx.pitch.region;
      const p = game.ctx.player;
      if (!region || !p || !canvas) return;
      const size = Math.max(1, Math.floor(canvas.getBoundingClientRect().width));
      const g = fitCanvas(canvas, size, size);
      const world = game.online.stores.world.get();
      const mine = world.worldId === game.ctx.pitch.arena; // the places of this city only
      const b = region.bounds;
      const scale = Math.min(size / (2 * b.a), size / (2 * b.b)) * CONFIG.phone.mapZoom;
      drawMap(g, { width: size, height: size, center: { x: p.pos.x, z: p.pos.z }, scale, zoom: CONFIG.phone.mapZoom }, {
        region, worldId: game.ctx.pitch.arena, pois: mine ? world.pois : [], kinds: new Set(Object.keys(CONFIG.poi.kinds)),
        auctions: mine ? world.auctions : [], me: { pos: p.pos, forward: p.forward }, others: mine ? game.worldPlayers.positions() : [],
        scooter: p.mode !== 'fly' ? p.scooterPos : null,
        focus: null, tiers: false, time: performance.now() / 1000, names: { districts: false, landmarks: false, places: true },
      });
    },
    unmount() {
      canvas = null;
    },
  };
};
