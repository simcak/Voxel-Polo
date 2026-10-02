# Contract request: logická úloha jako dialog

**Od:** feature/frontend · **Týká se:** `Challenge` (§6.2), výzvy LOGIC (§2.1)

## Problém
Výzva druhu `LOGIC` má jen místo (`position`, `activeUntil`). Kontrakt neříká, kde je samotná úloha a jak se
odpovídá. `POST /challenges/:id/attempts` je pro let (`ChallengeProof`), ne pro odpověď.

## Návrh
- `Challenge.scenarioId?: string` u `LOGIC`: úloha je scénář dialogu (volby nebo otevřená otázka).
  Klient po příletu otevře `POST /dialogues { scenarioId }`, výsledek a odměna přijdou jako u NPC
  (`DecisionOutcome`, odměna `CHALLENGE_REWARD` jako zdaněný příjem).
- Místo se mění v čase (`activeUntil`, pak nové `position` v `GET /challenges` a `GET /map/pois`).

## Frontend dnes
`src/core/Game.js` (`interact`) otevře dialog, když `scenarioId` je; mock ho posílá
(`src/net/mock/routes/world.js`, scénář `logic-interest` ve fixtures). Bez pole LOGIC místo jen ukazuje na mapě.
