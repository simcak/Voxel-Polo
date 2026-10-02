// @ts-check
import { z } from 'zod';
import { SERVER_CONFIG } from '../../config.js';

const M = SERVER_CONFIG.market;

export const worldQuery = z.object({ worldId: z.string().optional() });
export const params = z.object({ id: z.string() });
export const createOffer = z.object({
  locationId: z.string(),
  itemId: z.string(),
  qty: z.number().int().min(1).max(M.maxQty),
  basePrice: z.number().int().min(M.minBasePrice).max(M.maxBasePrice),
});
export const buy = z.object({ qty: z.number().int().min(1).max(M.maxQty).optional() });
