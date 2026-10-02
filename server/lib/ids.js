// @ts-check
import { randomUUID } from 'node:crypto';

/** A new id: `prefix` and a random UUID (ids are strings, docs/CLAUDE.md §6.0). */
export const newId = (/** @type {string} */ prefix) => `${prefix}-${randomUUID()}`;
