import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, createApi, requestOf } from '../net/api.js';
import { ENDPOINTS } from '../../shared/src/api.js';

const recorder = (response) => {
  const calls = [];
  const transport = async (req) => {
    calls.push(req);
    return typeof response === 'function' ? response(req) : response;
  };
  return { calls, transport };
};

test('path parameters, query and body are split by the endpoint', () => {
  assert.deepEqual(requestOf(ENDPOINTS.inboxAction, { id: 'm 1', action: 'REPORT' }), { path: '/api/inbox/m%201/action', body: { action: 'REPORT' } });
  assert.deepEqual(requestOf(ENDPOINTS.loanOffers, { amount: 2500, other: 1 }), { path: '/api/loans/offers?amount=2500', body: undefined });
  assert.deepEqual(requestOf(ENDPOINTS.wallet), { path: '/api/wallet', body: undefined });
});

test('a call unwraps the envelope and sends the token', async () => {
  const { calls, transport } = recorder({ ok: true, data: { coins: 5 } });
  const api = createApi(transport, { token: 't1' });
  assert.deepEqual(await api.wallet(), { coins: 5 });
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.Authorization, 'Bearer t1');
  api.setToken(null);
  await api.wallet();
  assert.equal(calls[1].headers.Authorization, undefined);
});

test('errors of the envelope become ApiError with the contract code', async () => {
  const api = createApi(recorder({ ok: false, error: { code: 'REAL_DATA_BLOCKED', message: 'no' } }).transport);
  await assert.rejects(api.dialogueMessage({ id: 'd', text: 'x' }), (err) => err instanceof ApiError && err.code === 'REAL_DATA_BLOCKED' && !err.network);
});

test('unknown codes and network failures map to INTERNAL', async () => {
  await assert.rejects(createApi(recorder({ ok: false, error: { code: 'WHAT' } }).transport).me(), (err) => err.code === 'INTERNAL');
  const broken = createApi(async () => {
    throw new Error('offline');
  });
  await assert.rejects(broken.me(), (err) => err.code === 'INTERNAL' && err.network);
});

test('UNAUTHORIZED tells the session', async () => {
  let told = 0;
  const api = createApi(recorder({ ok: false, error: { code: 'UNAUTHORIZED', message: '' } }).transport, { onUnauthorized: () => told++ });
  await assert.rejects(api.me());
  assert.equal(told, 1);
});

test('every endpoint of the contract has a function', () => {
  const api = createApi(recorder({ ok: true, data: null }).transport);
  for (const name of Object.keys(ENDPOINTS)) assert.equal(typeof api[name], 'function', name);
});
