# SKYHOOP server

Jeden server pro místní síť i internet: servíruje hru (`dist/skyhoop.html`), drží sdílený open world (Krakov, Řím)
a jeho ekonomiku a rozhoduje zápasy arény každého města. REST API je pod `/api`, realtime na `/ws` a obojí běží na stejném portu.
Kontrakt s hrou je v `shared/` (typy, `ENDPOINTS`, `EVENTS`, konstanty). Server ho jen čte.

## 1. Spuštění

```bash
npm install            # v kořeni: hra a three.js (moduly ze src/, které server čte, berou three z kořenových node_modules)
npm run lan            # build hry + server; při prvním spuštění se samy nainstalují balíčky serveru (server/node_modules)
```

Server vypíše adresy pro prohlížeče v síti (`http://localhost:8080` a IP adresy počítače).
Ruční postup bez buildu hry:

```bash
npm --prefix server install
cp server/.env.example server/.env    # a nastav JWT_SECRET
npm --prefix server start
```

- **Node 20.12+** (kvůli `process.loadEnvFile`), ověřeno na Node 26. `better-sqlite3` je nativní modul s hotovými
  binárkami pro Node 20–26.
- **Data** jsou v `server/data/skyhoop.db` (SQLite, v `.gitignore`). Smazáním souboru začne svět znovu
  a obsah se nasadí ze seedu (`db/seed.js`).
- **Vlastní `package.json` a lockfile**, žádný kořenový workspace. Kořenový `npm run lan` volá
  `node server/lan.mjs`.

### `.env` (`server/.env`, vzor v `.env.example`)

| Proměnná | Výchozí | Co dělá |
| --- | --- | --- |
| `PORT` | `8080` | port REST, realtime i stránky |
| `DB_PATH` | `server/data/skyhoop.db` | databáze (relativně ke kořeni repa) |
| `JWT_SECRET` | – | podpis tokenů hostů. Bez něj se vygeneruje na jeden běh a tokeny restart nepřežijí |
| `CORS_ORIGIN` | `http://localhost:5173` | vývojový frontend (`npm run dev`) |
| `SLM_PROVIDER` | `scripted` | `scripted`, nebo `ollama` (se skriptovanou zálohou) |
| `OLLAMA_URL`, `OLLAMA_MODEL` | `http://127.0.0.1:11434`, `qwen2.5:3b` | Ollama běží zvlášť (`ollama serve` nebo `docker-compose.yml`) |
| `SOLANA_PAYER_SECRET` | `server/data/solanaPayer.json` | klíč, který platí minty odznaků (JSON pole 64 bajtů); bez něj ho `chain:setup` vytvoří |
| `SOLANA_CUSTODY_SECRET` | tajemství plátce | z něj se odvozují adresy hráčů. Později ho neměň |
| `SOLANA_RPC_URL` | `https://api.devnet.solana.com` | RPC devnetu |
| `SOLANA_SAMPLE` | – | `1`: ukázkový blockchain s připravenými odpověďmi (`shared/fixtures/solanaSample.json`) místo Solany, celý tok odznaků bez peněz na devnetu |
| `PUBLIC_URL` | `http://localhost:8080` | veřejná adresa serveru, odkud peněženky berou obrázky odznaků (zapíše se do mintu při `chain:setup`) |

### Odznaky na Solaně

```bash
npm --prefix server run chain:setup   # klíč plátce, devnet SOL z faucetu, jeden mint na odznak (server/data/badgeMints.json)
npm run lan                           # server pak mintuje získané odznaky každých badges.mintEverySec s
```

Když faucet odmítne (devnet ho často omezuje), skript vypíše adresu plátce: pošli na ni devnet SOL z
https://faucet.solana.com a spusť ho znovu. Další spuštění přidá jen chybějící minty. Bez mintů a klíče server běží
dál a odznaky jsou `PENDING`. Každý odznak je Token-2022 mint s `NonTransferable` a metadaty (`/badges/meta/:id.json`
a `.svg` na serveru); hráč drží jeden token na adrese, kterou server odvozuje z `SOLANA_CUSTODY_SECRET` a id hráče.
`POST /api/badges/claim` pošle kopie na veřejnou adresu rodiče nebo učitele.

**Ověření bez důvěry k serveru:** `GET /verify?address=…&lang=cs|en` je stránka pro rodiče a učitele. Server jí dá jen klíč
vydavatele (`issuer`) a sdílené skripty (`/verify/solanaRead.js`). Odznaky adresy si stránka zjistí přímo z RPC Solany
v prohlížeči. Pravý je token, který vydal klíč hry, má `NonTransferable` a adresa ho drží (`shared/src/solanaRead.js`).
Stránka ukáže jen to, na co se ptáš: u adresy jen její pravé odznaky SKYHOOP (jiné tokeny na adrese neřeší), u ID
transakce jen ten jeden odznak, který transakce vyrazila. Na ukázkovém
blockchainu stránka ani hra neodkazují do Exploreru (ukázková ID tam nejsou), jen to napíšou.
**Příběh transakce:** `GET /api/badges/:badgeId/transaction` vrátí mint odznaku vysvětlený pro dítě (kdo platil, poplatek,
slot, kroky), z RPC jen jednou (transakce se nemění).

**Bez peněz na devnetu** (faucet chce GitHub účet): `SOLANA_SAMPLE=1 npm run lan`. Odznaky se „vyrazí“ hned: každý má
vlastní vymyšlený mint, každý hráč vlastní adresu a každý mint vlastní transakci (stejné při každém běhu). Stránka
`/verify` se ptá ukázkových odpovědí serveru, které vychází z vyražených odznaků v databázi, a má banner UKÁZKOVÁ DATA.
Na Solanu nejde nic.

## 2. Co kde je

| Složka | Co dělá |
| --- | --- |
| `lan.mjs` | vstupní bod: `.env`, jednorázová instalace balíčků, start, výpis adres |
| `app.js`, `services.js` | Fastify a ws na jednom portu, stránka hry s meta tagem `skyhoop-lan`, propojení služeb a hodiny světů (`server.tickHz`) |
| `config.js` | **jediný zdroj laditelných hodnot serveru** (viz mapa níže) |
| `realtime/MatchHost.js` | zápas na serveru (Simulation hry), používá ho aréna (`ArenaHost.js`) |
| `plugins/` | obálka `ApiResponse` a `ERROR_CODES`, guest JWT, rate limit REST |
| `economy/` | `ledger.js` (jediné místo, kde se mění coiny; texty řádků se skládají v jazyce čtenáře), `pricing.js` (DPH, daň, zaokrouhlení), `outcome.js` (`DecisionOutcome`), `prizes.js` (prémie za zápas arény) |
| `dialogue/` | scénářový engine, `ScriptedProvider`, `OllamaProvider`, `ResilientProvider`, `safety.js`, `realDataGuard.js` |
| `modules/<oblast>/` | REST oblasti: `routes.js`, `service.js`, `repository.js` (kde je potřeba), testy |
| `realtime/` | `hub.js` (spojení, `hello`, směrování, limity), `world.js` (zprávy světa a arény), `WorldHost.js` (svět jednoho města: pohyb, chůze, denní doba), `ArenaHost.js` (aréna města: sestava, odpočet, zápas, prémie), `matchLoop.js` |
| `jobs/` | cron: aukce, podniky, splatnost daní, splátky půjček, ceny krypta, rotace logických úloh, inbox, doplnění zboží |
| `db/` | SQLite, migrace `migrations/NNN_*.sql`, seed ze `shared/fixtures` |
| `content/` | `loader.js` a obsah navíc k fixtures (hlavně Krakov): scénáře, NPC, inbox, obchody, výzvy, questy, texty serveru |
| `lib/` | `worldGeometry.js` (Region a plán města jako ve hře, kontrola míst, tier), čas, náhoda, texty. Max. rychlost letu je `maxRoamSpeed` ve `src/rules/restrictions.js`, kontrola důkazu výzvy `checkRun` ve `shared/src/challengeProof.js` (stejně ji používají mocky) |

### Obsah
Základ je `shared/fixtures/*.json`, tedy stejná data, která používají mocky hry. `server/content/*.json`
přidávají další obsah. Stejné id v obou je chyba. Při startu se ověří všechno: odkazy mezi obsahem a každé místo
proti `Region` svého města (ne v budově, ne pod terénem, na mapě, tier podle vzdálenosti od arény). Při chybě
server nenastartuje a vypíše přesný seznam problémů. Nový scénář, zprávu nebo obchod přidáš jen úpravou JSON.

### Pravidla, která server drží
- **Ekonomika je jen na serveru.** Každá změna coinů je transakce v `ledger.js` s důvodem a vysvětlením. Po commitu
  jde hráči `wallet:updated`.
- **Daně.** Odměny, rozhodnutí, výzvy a prémie za zápas se daní hned (gross, tax a net na transakci). Tržby podniku
  a prodej na trhu (`taxes.liableReasons`) zakládají daňový dluh se splatností. Po splatnosti platí
  `NO_BOOST`, `NO_SKINS` a `SLOWED`, penále `LATE_FEE_RATE` a `restrictions:updated`. `POST /taxes/pay` vše zruší.
- **Žádná textová komunikace mezi hráči.** Realtime přeposílá jen emoty z `EMOTES`. Nabídky a podniky nemají volný
  text. Ostatní vidí vždy jen vygenerovanou přezdívku.
- **Žádné skutečné osobní údaje.** Každý volný text projde `realDataGuard` (obal `detectRealData`). Herní karta
  `SKY-…` projde. `isScam`, `isOfficialBranch` a prodejce nabídky klient nikdy nedostane.
- **O výsledku scénáře rozhoduje engine** podle kategorie odpovědi, nikdy text modelu. Model jen přeformuluje
  repliku a zařadí odpověď. Selže-li, nebo `safety.js` repliku odmítne, nastoupí skript.

### Aréna města (a LAN)
Každý svět (město) má jednu arénu (`realtime/ArenaHost.js`), LAN je tentýž server v místní síti, kam se hráči
přihlásí jako hosté. Kdo je v aréně, pošle `arena:join {role}` a dostane místo v týmu s méně lidmi (role, je-li
volná, jinak první volné místo). První místo spustí odpočet `arena.startDelaySec`, když jsou všichni připraveni
(`arena:ready`), zkrátí se na `readyDelaySec`. Při startu hrají jen ti, kdo jsou v aréně, zbytek hrají boti; zápas
(`MatchHost`, pevné nastavení `arenas.*.match` ze `src/config.js`) běží po stejném spojení protokolem hry
(`start {setup, you, matchId}`, `snap`, `state`, `cmd`, `end`). Kdo se přihlásí do běžícího zápasu, převezme bota,
kdo pošle `arena:leave` nebo zavře stránku, toho převezme bot. Hráči zůstávají ve svém světě (`busy`: nejsou ve
`world:snapshot`, jejich pohyb se nebere) a po odchodu nebo konci je `WorldHost.place` vrátí tam, kde byl jejich
jezdec. Po konci zápasu přijde jednou zdaněná prémie (`match:prize` a notifikace `MATCH`), po `returnAfterSec` `end`
a aréna je zase volná. Stav jde všem ve světě jako `arena:state`.

### Zpráva v telefonu, která otevírá dialog
Bankovní podvod (chat) a krypto deepfake (video) přichází telefonem. Když zpráva dorazí, server založí dialog
jejího scénáře a zpráva nese `dialogueId`. Hráč odpovídá v chatu (`/dialogues/:id`), nebo zprávu v inboxu
nahlásí či ignoruje: `REPORT` / `IGNORE` ukončí dialog v uzlu `endReported` / `endIgnored`
(`config.inbox.chatEndings`, nabízí se jen akce, jejíž uzel scénář má).

### Rozšíření kontraktu
Kde kontrakt něco nemá, navrhne se změna v `docs/contract-requests/backend-*.md` a do schválení ji server přidává
se značkou `CONTRACT-REQUEST` (`grep -rn CONTRACT-REQUEST server`). Dnes žádná taková není.

## 3. Mapa configu (`server/config.js`)

Fyziku a arény server čte ze `src/config.js` (nekopíruje je). Hodnoty potřebné na obou stranách jsou
v `shared/src/constants.js`.

| Sekce | Co ovládá |
| --- | --- |
| `server` | port, adresa, stránka hry a meta tag LAN, automatická instalace balíčků (`autoInstall`), logování, hodiny světů (`tickHz`) |
| `env` | výchozí hodnoty `.env` (cesta k DB, CORS, SLM provider, Ollama) |
| `auth`, `db`, `rateLimit` | platnost guest tokenu, timeout SQLite, limit REST požadavků na hráče |
| `ledger` | důvody, které smí jít pod nulu (`allowNegative`), počet vracených transakcí |
| `pricing` | krok zaokrouhlení coinů |
| `player` | startovní coiny, level, startovní inventář, platnost herní karty |
| `nicknames` | slova vygenerovaných přezdívek (`cs` podle rodu, `en`), blocklist vlastních jmen |
| `world` | denní doba světů (režim `daytime` ze `src/config.js daylight.modes`, přesnost `dayDigits`) |
| `arena` | odpočet po prvním přihlášení (`startDelaySec`) a po připravenosti všech (`readyDelaySec`), návrat po konci (`returnAfterSec`), prémie (`prize`: výhra, remíza, prohra, gól) |
| `match` | krok simulace, frekvence snapshotů, dohánění zpožděného ticku |
| `realtime` | tolerance rate limitu, kolik zahozených zpráv zavře spojení, kontrola pohybu (`move`: rychlost, hranice, strop, terén, chodec na zemi `footTolerance`) |
| `taxes` | co se daní později (`liableReasons`), splatnost, interval penále, cron |
| `loans` | rozsah částek, délka „dne“ půjčky ve skutečných hodinách, rok 360 dní, sankce podle věřitele, max. půjček |
| `market` | poplatek trhu, limity nabídek a cen, délka pronájmu, tolerance míst, DPH nabídek hráčů a pronájmu skútru, cena hodiny skútru (`scooterHourShare`), doplnění zboží |
| `auctions` | interval kol (24 h), počet domů na město, délka aukce a pronájmu, minimální příhoz, vyvolávací ceny podle tieru, minimální půdorys |
| `businesses` | délka podnikatelského dne, cron |
| `crypto` | poplatek, krok ceny, délka historie, propady (`crash`), přesnost |
| `crafting` | výroba jen s pronájmem, nebo i na oficiální pobočce |
| `challenges` | limity důkazu (počet kruhů a vzorků), platnost tokenu, délka žebříčku, poloměr přítomnosti u logické úlohy. Tolerance ověření průletu jsou sdílené: `CHALLENGE_PROOF` ve `shared/src/constants.js` |
| `dialogue` | timeout a minimální jistota SLM, délka repliky, historie, teplota |
| `content` | slova, která by prozradila podvod před rozhodnutím (`giveawayWords`; hlídá test obsahu) |
| `badges` | stránka ověření (`verifyPath`), RPC a explorer, soubory mintů a klíče plátce, veřejná adresa metadat, worker (`mintEverySec`, `batch`, `maxAttempts`), airdrop při `chain:setup` |
| `inbox` | podíl podvodů v mixu hráče (`scamShare`), kolikátá zpráva otevře scénář chatem (`openings`), náhodná pauza před první a mezi dalšími (`firstAfterSec`, `dripSec`; jen online hráči, nic, dokud jich čeká `INBOX_MAX_OPEN`), konce dialogu pro `REPORT` / `IGNORE` (`chatEndings`). Akce zprávy určuje její druh (`INBOX_KIND_ACTIONS` ve `shared/`), akce bez vlastního výsledku dostane lekci `inboxFallback` |

**Nejčastější úpravy**
- **Rychlejší aukce na zkoušku:** `auctions.intervalHours` a `auctions.durationHours`.
- **Méně přísné daně:** `taxes.dueHours`, `taxes.lateFeeEveryHours`. Sazby jsou ve `shared` (`TAX_RATES`, `LATE_FEE_RATE`).
- **Půjčky v čase hry:** `loans.dayLengthHours` (1 = den půjčky trvá hodinu).
- **Vyšší prémie za zápas:** `arena.prize`.
- **Kratší čekání v aréně:** `arena.startDelaySec`, `arena.readyDelaySec`; jiný zápas arény (týmy, hřiště, boti) je `arenas.*.match` ve `src/config/arenas.js`.

## 4. Testy a kontroly

```bash
npm --prefix server install  # i vývojové balíčky (typescript); npm run lan instaluje jen ty pro běh
npm --prefix server test     # node --test: unit, integrační (Fastify inject), realtime se dvěma ws klienty, aréna (sestava, zápas, odchod, prémie) a zápas botů
npm --prefix server run check    # tsc --noEmit nad soubory s // @ts-check
```

Testy běží nad databází v paměti s vypnutými cron joby. Hodiny serveru (`lib/clock.js`) jde v testu posunout,
takže splatnosti, aukce, rotace i krypto se testují bez čekání.

## 5. Ollama (volitelné)

```bash
ollama serve                                 # v jiném terminálu (nebo: docker compose -f server/docker-compose.yml up -d)
ollama pull qwen2.5:3b
SLM_PROVIDER=ollama npm run lan
```

Systémový prompt a pokyny pro model jsou v `content/texts.json` (`slm`), slova, na která `safety.js` hlídá, jsou
v `safety`.
