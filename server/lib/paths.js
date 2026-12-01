// @ts-check
// Paths of the config are absolute, or relative to the repository root.
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const fromRoot = (/** @type {string} */ path) => (isAbsolute(path) ? path : join(ROOT, path));
