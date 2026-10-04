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

test('a wallet recovery phrase counts as real data, an ordinary sentence does not', () => {
  useLocale('en');
  assert.equal(realDataKinds('abandon ability able about above absent absorb abstract absurd abuse access accident'), 'a wallet recovery phrase');
  assert.equal(realDataKinds('1. zoo 2. wing 3. vote 4. tube 5. trip 6. toss 7. tent 8. sun 9. stem 10. spin 11. silk 12. ring'), 'a wallet recovery phrase');
  assert.equal(realDataWarning('I think Bob should save first and buy the scooter later on'), '');
});
