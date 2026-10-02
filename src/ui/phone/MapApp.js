import { CONFIG } from '../../config.js';
import { drawMap } from '../mapDrawing.js';
import { icon } from '../money.js';
import { el } from '../text.js';

/** A small map round the player in the phone, with a button to the full map. */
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
      const box = view.getBoundingClientRect();
      canvas.width = Math.floor(box.width);
      canvas.height = Math.floor(box.width);
    },
    tick() {
      const game = phone.game;
      const region = game.ctx.pitch.region;
      const p = game.ctx.player;
      if (!region || !p || !canvas) return;
      const world = game.online.stores.world.get();
      const b = region.bounds;
      const scale = Math.min(canvas.width / (2 * b.a), canvas.height / (2 * b.b)) * CONFIG.phone.mapZoom;
      drawMap(canvas.getContext('2d'), { width: canvas.width, height: canvas.height, center: { x: p.pos.x, z: p.pos.z }, scale, zoom: CONFIG.phone.mapZoom }, {
        region, worldId: game.ctx.pitch.arena, pois: world.pois, kinds: new Set(Object.keys(CONFIG.poi.kinds)), auctions: world.auctions,
        me: { pos: p.pos, forward: p.forward, color: CONFIG.teams[p.team].color }, others: game.worldPlayers.positions(), focus: null,
        tiers: false, time: performance.now() / 1000, font: `${CONFIG.ui.fontSize.small}px ${CONFIG.ui.fontRead}`,
      });
    },
    unmount() {
      canvas = null;
    },
  };
};
