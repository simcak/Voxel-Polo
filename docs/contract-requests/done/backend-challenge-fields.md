# Contract request (backend): název výzvy a NPC logické úlohy

**Problém.**
1. `Challenge` nemá název. Telefon a mapa ho mají jen přes `MapPoi.label` nebo `Quest.title`.
   Výzva bez POI (objevování, které se na mapě schválně neukazuje) nemá v seznamu výzev jméno.
2. LOGIC výzva se řeší dialogem s jejím NPC (strážce Barbakanu), jehož místo a hádanka se mění
   (`activeUntil`). `Challenge` ale neříká, se kterým NPC mluvit.

**Návrh do `shared/src/types.js` (`Challenge`):**
```js
 * @property {string} label      in the player's locale
 * @property {string} [npcId]    LOGIC: start the puzzle with POST /dialogues { npcId }
```

**Dočasně na serveru:** obsah výzev `label` má (`{ cs, en }`), jen ho zatím neposílá. Dialog
`POST /dialogues { npcId: 'barbican-guard' }` vrací dnešní hádanku. Pokud hráč právě létá ve světě, musí být
u jejího místa (`config.challenges.logicPresenceRadius`).
