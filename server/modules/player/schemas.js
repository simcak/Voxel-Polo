// @ts-check
import { z } from 'zod';
import { LOCALES } from '../../../shared/src/constants.js';

const RAW_NAME_MAX = 64; // longer input is not a name; cleanName cuts the rest to NICKNAME.maxLength

export const guestLogin = z.object({ nickname: z.string().max(RAW_NAME_MAX), locale: z.enum(LOCALES) });
export const patchMe = z.object({ locale: z.enum(LOCALES) });
