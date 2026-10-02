// @ts-check
import { z } from 'zod';
import { DIALOGUE, INBOX_ACTIONS } from '../../../shared/src/constants.js';

export const params = z.object({ id: z.string() });
export const action = z.object({ action: z.enum(INBOX_ACTIONS), payload: z.string().max(DIALOGUE.maxMessageLength).optional() });
