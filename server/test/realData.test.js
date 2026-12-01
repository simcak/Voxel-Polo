import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectRealData } from '../realData.js';

test('a made-up nickname passes, real personal data does not', () => {
  for (const name of ['Comet Rider', 'Pilot 7', 'Žluťoučký kůň']) assert.equal(detectRealData(name).blocked, false, name);
  assert.deepEqual(detectRealData('777 123 456').kinds, ['PHONE']);
  assert.deepEqual(detectRealData('jan.novak@seznam.cz').kinds, ['EMAIL']);
  assert.deepEqual(detectRealData('4111 1111 1111 1111').kinds, ['CARD']);
  assert.deepEqual(detectRealData('Dlouhá 12/5').kinds, ['ADDRESS']);
});
