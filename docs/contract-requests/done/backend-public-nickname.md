# Contract request (backend): veřejná přezdívka v profilu hráče

**Problém.** ONLINE ostatní vidí jen vygenerovanou přezdívku (např. „Rychlý Sokol“): v `world:roster`,
v žebříčcích a v `match:found`. `Player.nickname` je vlastní jméno z `POST /auth/guest` (zkontrolované přes
`cleanName`, `detectRealData` a blocklist). Hráč tak v telefonu nevidí, pod jakým jménem ho znají ostatní.

**Návrh do `shared/src/types.js` (`Player`):**
```js
 * @property {string} publicNickname   generated; the only name others see ONLINE
```

**Dočasně na serveru:** ukládá se jako `players.public_nickname`. Klientovi se zatím neposílá, kromě rosteru,
žebříčků a `match:found`, kde už je.
