# Contract request: chat s NPC navázaný na zprávu v inboxu

**Od:** feature/frontend · **Týká se:** `InboxMessage` (§6.2), `inbox:new` (§6.4)

## Problém
Bankovní podvod (§2.3) „píše do chatu“: server založí `DialogueSession` scénáře `bank-scam` a pošle `inbox:new`
se zprávou druhu `CHAT`. Klient ale nemá jak zjistit, ke kterému dialogu zpráva patří (žádné `refId`, `npcId`
ani id dialogu), a `GET /dialogues/:id` potřebuje id.

## Návrh
- `InboxMessage.dialogueId?: string`: u zprávy druhu `CHAT` id `DialogueSession`, kterou otevírá.
- U takové zprávy `availableActions` = `['REPORT', 'IGNORE']`. `POST /inbox/:id/action` s `REPORT` / `IGNORE`
  ukončí její dialog (uzly `endReported` / `endIgnored` scénáře) a vrátí jeho `DecisionOutcome`.
- Odpověď hráče jde přes `POST /dialogues/:id/message` / `choice` jako u ostatních NPC.

## Frontend dnes
Čte `message.dialogueId`, pokud je, a nabídne „Otevřít chat“ (`src/ui/phone/InboxApp.js`). Mock to posílá
(`src/net/mock/routes/talk.js`). Bez pole zpráva funguje jen přes akce inboxu.
