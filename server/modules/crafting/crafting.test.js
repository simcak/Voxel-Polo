import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

test('crafting at a rented place, the inventory, equipping a skin (not with NO_SKINS)', async () => {
  const server = await createTestServer();
  const g = await guest(server);
  const api = (method, url, body) => call(server, method, url, { token: g.token, body });
  const all = (await api('GET', '/crafting/recipes')).body.data;
  expectShapes(all, 'Recipe');
  const skins = (await api('GET', '/crafting/recipes?locationId=krk-sukiennice')).body.data;
  assert.ok(skins.length && skins.every((r) => r.locationSpecialization === 'SKIN'));
  assert.equal((await api('POST', '/crafting/craft', { recipeId: 'recipe-skin-mint' })).body.error.code, 'CONFLICT');
  await api('POST', '/market/locations/krk-sukiennice/rent');
  const made = (await api('POST', '/crafting/craft', { recipeId: 'recipe-skin-mint' })).body.data;
  expectShape(made.item, 'InventoryItem');
  assert.deepEqual([made.item.item.itemId, made.item.qty], ['skin-mint', 1]);
  assert.equal(made.outcome.lessonId, server.ctx.content.lessons.craft.lessonId);
  const inventory = (await api('GET', '/inventory')).body.data;
  expectShapes(inventory, 'InventoryItem');
  for (const { item } of inventory) expectShape(item, 'ItemRef');
  assert.equal(inventory.find((i) => i.item.itemId === 'skin-mint').item.skinId, 'MINT', 'a skin item says which look it gives');
  assert.equal(inventory.find((i) => i.item.itemId === 'part-paint').qty, 2, 'two of four paints used');

  assert.equal((await api('POST', '/inventory/equip', { itemId: 'part-paint' })).body.error.code, 'VALIDATION');
  const me = (await api('POST', '/inventory/equip', { itemId: 'skin-mint' })).body.data;
  expectShape(me, 'Player');
  assert.equal(me.skinId, 'MINT');
  assert.equal((await api('POST', '/inventory/equip', { itemId: null })).body.data.skinId, 'DEFAULT', 'null takes the skin off');
  server.ctx.players.setRestrictions(g.player.id, ['NO_SKINS']);
  assert.equal((await api('POST', '/inventory/equip', { itemId: 'skin-mint' })).body.error.code, 'RESTRICTED');
  await server.close();
});
