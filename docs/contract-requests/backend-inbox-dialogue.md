# Contract request (backend): zpráva v telefonu, která otevírá dialog

**Problém.** Scénáře, které přichází telefonem (`opening` ve `scenarios.json`: bankovní podvod, krypto deepfake),
se v inboxu objeví jako `InboxMessage` (CHAT, VIDEO_AD). Telefon ale nemá jak zjistit, který dialog má po
klepnutí otevřít: `InboxMessage` nemá odkaz na scénář a `POST /dialogues` potřebuje `npcId` nebo `scenarioId`.

**Návrh do `shared/src/types.js` (`InboxMessage`):**
```js
 * @property {string} [scenarioId]   a chat or video that opens a dialogue: POST /dialogues { scenarioId }
```
Taková zpráva má `availableActions: []`; po dokončení dialogu server zprávu označí `resolved: true`.

**Dočasně na serveru:** `scenarioId` se už posílá (`server/modules/inbox/service.js`, lokální typedef se značkou
`CONTRACT-REQUEST`). Je to volitelné pole navíc, mocky frontendu ho mohou ignorovat.
