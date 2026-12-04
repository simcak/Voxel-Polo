# Voxel Polo server

Server servíruje hru a rozhoduje zápasy LAN a ONLINE. Je to jen `node:http` a `ws` na jednom portu. Nemá databázi ani účty: kdo letí, říká každá stránka ve zprávě `hello` (přezdívka, skin a díly z garáže).

```bash
npm run lan          # build hry a server na http://localhost:8080 (PORT=… jiný port)
npm test             # testy hry i serveru (server/test/)
```

Stránka ze serveru má v hlavičce meta tag `voxel-polo-lan`. Podle něj ví, že může hrát LAN a ONLINE na stejné adrese (`/ws`).

## Soubory

| Soubor | Co dělá |
| --- | --- |
| `lan.mjs` | Spuštění z příkazové řádky: vypíše adresy v síti a zastaví se na Ctrl+C. |
| `app.js` | `createServer()`: http (stránka na `/`), websocket hub a hodiny (`server.tickHz`). |
| `config.js` | `SERVER_CONFIG`, jediný zdroj laditelných hodnot serveru. Fyzika, arény a sestava se čtou z `src/config.js`. |
| `profile.js` | Profil spojení z `hello`. Přezdívka se vyčistí, a když vypadá jako skutečné osobní údaje nebo obsahuje slovo z blocklistu, nahradí ji `names.fallback` a číslo spojení. Neznámý skin se nahradí `DEFAULT`. |
| `realData.js` | `detectRealData`: telefon, e-mail, karta, IBAN nebo adresa v přezdívce. |
| `realtime/hub.js` | Spojení stránek, směrování zpráv podle `t` (`MSG` v `src/net/protocol.js`) a limit zpráv (`rateLimit.js`). Co neprojde, se zahodí a příliš mnoho zahozených zpráv spojení zavře. |
| `realtime/LanRoom.js` | LAN lobby, jedna na server. Kdo přijde první, je hostitel. Místa se berou po týmech, hostitel nastaví zápas (týmy, hřiště, arénu, boty a denní dobu) a spustí ho. Během zápasu jde převzít bota. Po zápase jsou všichni zpět v lobby. |
| `realtime/QuickMatch.js` | ONLINE rychlé zápasy, sestava podle arény (`CONFIG.arenas.*.match`). Sedadlo se bere v týmu s méně lidmi a po prvním přihlášení běží odpočet. Volná místa hrají boti, pozdější hráč převezme bota a kdo odejde, toho nahradí bot. |
| `realtime/MatchRun.js` | Zápas s lidmi, společný pro LAN i ONLINE: `start`, snímky, `roster` (kdo hraje kterého jezdce) a `end`. |
| `realtime/MatchHost.js`, `matchLoop.js` | Rozhodčí zápasu: `Simulation` hry s pevným krokem a snímky pro každého hráče. |

## Protokol

Zprávy jsou JSON ve tvaru `{ t, …payload }`. Jejich jména jsou `MSG` v `src/net/protocol.js` a ručně se nepíšou.

- **Stránka → server**
  - `hello` { name, skinId, gear, locale }
  - LAN: `lan:join`, `lan:claim` { slot | null }, `lan:options` { options }, `lan:start`, `lan:leave`
  - ONLINE: `quick:join` { arena, role }, `quick:ready` { ready }, `quick:leave`
  - v zápase: `state` { r }, `cmd` { name, payload }, `leave`
- **Server → stránka**
  - `welcome` { you, name }
  - LAN: `lobby`
  - ONLINE: `quick`
  - zápas: `start` { setup, you }, `snap`, `roster` { riders }, `end` { stats }
  - `snap` nese hodiny serveru `st` (sekundy kroků simulace, na milisekundy). Stránka podle nich kreslí ostatní
    jezdce v rytmu serveru, takže zpožděný nebo slepený paket jimi necukne (`net/Mirror.js`, `syncClock`). Stránka
    bez `st` (starý server) je časuje podle příchodu.
  - Jezdec (`packRider` v `src/net/protocol.js`) nese i `stagger` (jak daleko má zasažený ještě do sedla, znaménko je
    strana, ze které visí) a bit `tumbling` (padá se skútrem k zemi). Obojí určuje server (`missileHit`) a vlastníkovi
    to pošle jako efekt `staggerBy` nebo `knockOff`. Hráč šplhá psaním u sebe; server od jeho `state` přijme kratší
    zbytek nejvýš tak rychle, jak dovolí `missiles.stagger.minTime` (`MatchHost.takeClimb`). `tumbling` skončí, když
    stránka pošle, že jezdec leží (`mode: down`).

## Veřejný server

Pro ONLINE na internetu stačí stejný server na veřejné adrese. V `config.js` nastav `lan.enabled: false`, aby si cizí lidé nesdíleli jednu LAN lobby.
