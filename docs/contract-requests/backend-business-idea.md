# Contract request (backend): vybrat podnikatelský nápad

**Problém.** Vítěz aukce má „vybrat podnikatelský nápad z nabídky“ (CLAUDE.md §2.7), ale kontrakt má jen
`GET /businesses/ideas`, ne endpoint pro výběr. `Business.ideaId` je povinný string, i když nápad ještě není vybraný.

**Návrh do `shared/src/api.js`:**
```js
/** @typedef {{ ideaId: string }} ChooseIdeaRequest */
chooseIdea: { method: 'POST', path: '/businesses/:id/idea' },   // ChooseIdeaRequest → Business
```
a v `types.js` u `Business`: `@property {string | null} ideaId` (null = ještě nevybráno).
Chyby: `NOT_FOUND` (cizí nebo skončený podnik, neznámý nápad), `CONFLICT` (nápad už vybraný),
`INSUFFICIENT_FUNDS` (startovní náklad `startCost`).

**Dočasně na serveru:** `POST /api/businesses/:id/idea {ideaId}` → `Business` je implementovaný
(`server/modules/businesses/routes.js`, značka `CONTRACT-REQUEST`). Do výběru vrací `ideaId: ''`.
