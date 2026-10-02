// @ts-check
import { z } from 'zod';
import { DIALOGUE } from '../../../shared/src/constants.js';

export const start = z.object({ npcId: z.string().optional(), scenarioId: z.string().optional() })
  .refine((b) => b.npcId || b.scenarioId, 'npcId or scenarioId');
export const choice = z.object({ choiceId: z.string() });
export const message = z.object({ text: z.string().trim().min(1).max(DIALOGUE.maxMessageLength) });
export const params = z.object({ id: z.string() });
