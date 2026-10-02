# Contract request: výběr podnikatelského nápadu

**Od:** feature/frontend · **Týká se:** §2.7, `Business` (§6.2), endpointy Pronájem/aukce (§6.3)

## Problém
Výherce aukce „vybírá podnikatelský nápad z nabídky“ (§2.7). Kontrakt má `GET /businesses/ideas`, ale žádný
endpoint, kterým se nápad vybere. `Business.ideaId` je povinný string, i když nápad ještě vybraný není.

## Návrh
- `POST /businesses/:id/idea` `{ ideaId }` → `{ business: Business, outcome: DecisionOutcome }`. Server strhne
  `BusinessIdea.startCost` (transakce `BUSINESS_FEES`) a nastaví `dailyFees` podle nápadu. Opakovaný výběr: `CONFLICT`.
- `Business.ideaId?: string` (nepovinné, dokud není vybráno).
- `BusinessIdea` = `{ id, title, summary, specialization, startCost, dailyFees, risk: 'LOW' | 'MEDIUM' | 'HIGH' }`
  (už ve `shared/src/types.js`).

## Frontend dnes
`EXTRA_ENDPOINTS.chooseIdea` v `src/net/contractRequests.js`, volá se z `src/ui/phone/MarketApp.js`; mock ho
implementuje. Prázdné `ideaId` bere jako „bez nápadu“.
