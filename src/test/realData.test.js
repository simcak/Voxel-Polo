import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useLocale } from '../config.js';
import { realDataKinds, realDataWarning } from '../ui/LoginForm.js';

test('the warning names what looks real, and stays quiet otherwise', () => {
  useLocale('en');
  assert.equal(realDataWarning('Comet Rider'), '');
  assert.equal(realDataWarning('SKY-4929-1234-5678-9013'), ''); // the game card is play money
  assert.equal(realDataKinds('ring me on 777 123 456'), 'a phone number');
  assert.match(realDataWarning('jan.novak@seznam.cz'), /an e-mail/);
  assert.match(realDataWarning('4111 1111 1111 1111'), /a card number/);
  useLocale('cs');
  assert.match(realDataWarning('Dlouhá 12/5, 110 00 Praha'), /adresa/);
});
