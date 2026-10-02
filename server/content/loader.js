// @ts-check
// Content of the game: data, not code. Base content comes from shared/fixtures (the same data the game's mocks use),
// the server adds its own in server/content/*.json.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function loadContent() {
  return { texts: readJson(join(HERE, 'texts.json')) };
}
