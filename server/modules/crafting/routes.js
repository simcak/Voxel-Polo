// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';

const recipesQuery = z.object({ locationId: z.string().optional() });
const craft = z.object({ recipeId: z.string() });
const equip = z.object({ itemId: z.string().nullable() }); // null: back to the DEFAULT look

export default function craftingRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  const svc = () => ctx.services.crafting;
  app.get(ENDPOINTS.recipes.path, auth, async (r) => ok(svc().recipes(parse(recipesQuery, r.query).locationId, r.player.locale)));
  app.post(ENDPOINTS.craft.path, auth, async (r) => ok(svc().craft(r.player, parse(craft, r.body).recipeId)));
  app.get(ENDPOINTS.inventory.path, auth, async (r) => ok(svc().inventory(r.player)));
  app.post(ENDPOINTS.equip.path, auth, async (r) => ok(svc().equip(r.player, parse(equip, r.body).itemId)));
}
