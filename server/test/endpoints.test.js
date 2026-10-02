// Every endpoint of the contract exists, needs the guest token (except the guest login) and answers an ApiResponse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENDPOINTS } from '../../shared/src/api.js';
import { createTestServer, call } from './helpers.js';

const SAMPLE_ID = 'x';

test('every endpoint of shared/src/api.js is served and protected', async () => {
  const server = await createTestServer();
  for (const [name, e] of Object.entries(ENDPOINTS)) {
    const url = e.path.replace(/:\w+/g, SAMPLE_ID);
    const res = await call(server, e.method, url, { body: e.method === 'GET' ? undefined : {} });
    assert.equal(res.body.ok, false, name);
    assert.ok(typeof res.body.error.message === 'string' && res.body.error.message, `${name}: a message`);
    assert.equal(res.body.error.code, name === 'guest' ? 'VALIDATION' : 'UNAUTHORIZED', `${name} ${e.method} ${url}`);
  }
  assert.equal((await call(server, 'GET', '/no-such-thing')).body.error.code, 'NOT_FOUND');
  await server.close();
});
