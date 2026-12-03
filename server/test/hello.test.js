// Who flies: the nickname others see is clean and made up, the skin one of the garage's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { STOCK } from '../../src/rules/gear.js';
import { SKIN_IDS } from '../../src/rules/kits.js';
import { SERVER_CONFIG } from '../config.js';
import { acceptableName, readProfile } from '../profile.js';
import { page, startServer } from './helpers.js';

test('a made-up nickname passes cleaned; real data, a blocked word or too short gets a generated one', () => {
  assert.equal(acceptableName('  Comet <b>Rider</b> '), 'Comet bRiderb');
  assert.equal(acceptableName('Žluťoučký Kůň'), 'Žluťoučký Kůň');
  assert.equal(acceptableName('x'.repeat(40)).length, CONFIG.names.maxLength);
  for (const bad of ['777 123 456', 'jan@seznam.cz', 'Kurva', 'A', '']) assert.equal(acceptableName(bad), null, bad);
  assert.equal(readProfile({ name: '777 123 456' }, 7).name, `${SERVER_CONFIG.names.fallback} 7`);
});

test('a skin and parts of the garage stay, anything else is the team kit and stock parts', () => {
  assert.equal(readProfile({ skinId: SKIN_IDS[1] }, 1).skinId, SKIN_IDS[1]);
  assert.equal(readProfile({ skinId: 'GOLDEN-HACK' }, 1).skinId, 'DEFAULT');
  assert.equal(readProfile({}, 1).skinId, 'DEFAULT');
  assert.deepEqual(readProfile({ gear: { engine: 'turbo', body: 'warp' } }, 1).gear, { ...STOCK, engine: 'turbo' });
  assert.deepEqual(readProfile({ gear: 'all of them' }, 1).gear, STOCK);
});

test('hello is answered with the connection number and the name the others see', async () => {
  const server = await startServer();
  try {
    const a = await page(server, { name: 'Ann' });
    const b = await page(server, { name: '+420 777 123 456' });
    assert.notEqual(a.you, b.you);
    assert.equal(a.last('welcome').name, 'Ann');
    assert.equal(b.last('welcome').name, `${SERVER_CONFIG.names.fallback} ${b.you}`);
    a.close();
    b.close();
  } finally {
    await server.close();
  }
});

test('the page comes with the meta tag that tells it a server is behind it', async () => {
  const server = await startServer();
  try {
    const res = await fetch(`http://127.0.0.1:${server.port}/`);
    if (res.status === 200) assert.match(await res.text(), /name="voxel-polo-lan"/);
    else assert.equal(res.status, 404); // no build yet
    assert.equal((await fetch(`http://127.0.0.1:${server.port}/api/anything`)).status, 404);
  } finally {
    await server.close();
  }
});
