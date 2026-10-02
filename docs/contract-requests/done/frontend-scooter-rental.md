# Contract request: pronájem skútru

**Od:** feature/frontend · **Týká se:** §2.8 („Skútry jde prodávat i pronajímat“), Trh (§6.3)

## Problém
Frontend prompt chce „pronájem skútru“, kontrakt na něj nemá endpoint.

## Návrh
- `POST /market/scooters/:itemId/rent` `{ hours }` → `{ rental: { itemId, endsAt }, outcome: DecisionOutcome }`.
  Jen položky druhu `SCOOTER`. Cena je služba s DPH (`PriceBreakdown` počítá server), transakce `PURCHASE`.
- Výsledek učí rozdíl mezi pronájmem a koupí („koupě se vyplatí zhruba po N hodinách“).
- Pronajatý skútr je kosmetický (vzhled), na fyziku nemá vliv.

## Frontend dnes
`EXTRA_ENDPOINTS.rentScooter` v `src/net/contractRequests.js`, záložka „Půjčit skútr“ v obchodech se skútry
(`src/ui/ShopPlace.js`); mock ho implementuje.
