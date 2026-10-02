# Contract request (backend): důvody transakcí pro příhozy v aukci

**Problém.** Příhoz se drží z peněženky, dokud aukce neskončí. Přehozenému se vrací. `REASON_CODES` mají jen
`AUCTION_WON`, takže zadržení i vrácení teď nesou stejný kód a liší se jen popisem.

**Návrh do `shared/src/constants.js` (`REASON_CODES`):** přidat `'AUCTION_BID'` (zadržený příhoz, záporný)
a `'AUCTION_REFUND'` (vrácený příhoz, kladný). `AUCTION_WON` zůstane pro vyhranou aukci.

**Dočasně na serveru:** obojí jde jako `AUCTION_WON` s popisem „Příhoz v aukci“ / „Vrácený příhoz“
(`server/modules/auctions/service.js`, značka `CONTRACT-REQUEST`).
