# SKYHOOP server

Jeden server pro LAN i ONLINE: servíruje hru (`dist/skyhoop.html`), rozhoduje zápasy LAN a ONLINE, drží sdílený
open world (Krakov, Řím) a jeho ekonomiku. REST API je pod `/api`, realtime na `/ws` a obojí běží na stejném portu.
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

## 2. Co kde je

| Složka | Co dělá |
| --- | --- |
| `lan.mjs` | vstupní bod: `.env`, jednorázová instalace balíčků, start, výpis adres |
| `app.js`, `services.js` | Fastify a ws na jednom portu, stránka hry s meta tagem `skyhoop-lan`, propojení služeb a hodiny zápasů |
| `config.js` | **jediný zdroj laditelných hodnot serveru** (viz mapa níže) |
| `realtime/MatchHost.js` | zápas na serveru (Simulation hry). API se nemění, používají ho LAN místnost i matchmaking |
| `plugins/` | obálka `ApiResponse` a `ERROR_CODES`, guest JWT, rate limit REST |
| `economy/` | `ledger.js` (jediné místo, kde se mění coiny), `pricing.js` (DPH, daň, zaokrouhlení), `outcome.js` (`DecisionOutcome`) |
| `dialogue/` | scénářový engine, `ScriptedProvider`, `OllamaProvider`, `ResilientProvider`, `safety.js`, `realDataGuard.js` |
| `modules/<oblast>/` | REST oblasti: `routes.js`, `service.js`, `repository.js` (kde je potřeba), testy |
| `realtime/` | `hub.js` (spojení, `hello`, směrování, limity), `WorldHost.js` (svět jednoho města), `rooms.js` (LAN místnost), `matchLoop.js` |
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
  text. Ostatní ONLINE vidí jen vygenerovanou přezdívku.
- **Žádné skutečné osobní údaje.** Každý volný text projde `realDataGuard` (obal `detectRealData`). Herní karta
  `SKY-…` projde. `isScam`, `isOfficialBranch` a prodejce nabídky klient nikdy nedostane.
- **O výsledku scénáře rozhoduje engine** podle kategorie odpovědi, nikdy text modelu. Model jen přeformuluje
  repliku a zařadí odpověď. Selže-li, nebo `safety.js` repliku odmítne, nastoupí skript.

### LAN
Dnešní klient funguje beze změny. Po připojení přijde `welcome`, zpráva lobby (`hello` bez tokenu, `name`,
`claim`, …) udělá ze spojení člena LAN místnosti a kdo je první, je hostitel. Pak běží `start`, roam,
shromáždění v aréně, `begin` a zápas. Přihlášení hosté (`hello {token}`) dostanou po zápase LAN i ONLINE prémii.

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
| `server` | port, adresa, stránka hry a meta tag LAN, automatická instalace balíčků (`autoInstall`), logování |
| `env` | výchozí hodnoty `.env` (cesta k DB, CORS, SLM provider, Ollama) |
| `auth`, `db`, `rateLimit` | platnost guest tokenu, timeout SQLite, limit REST požadavků na hráče |
| `ledger` | důvody, které smí jít pod nulu (`allowNegative`), počet vracených transakcí |
| `pricing` | krok zaokrouhlení coinů |
| `player` | startovní coiny, level, startovní inventář, platnost herní karty, náhradní LAN jméno |
| `nicknames` | slova vygenerovaných přezdívek (`cs` podle rodu, `en`), blocklist vlastních jmen |
| `lan`, `match` | hodiny zápasu, návrat do lobby po konci, krok simulace, frekvence snapshotů |
| `realtime` | tolerance rate limitu, kolik zahozených zpráv zavře spojení, kontrola pohybu (`move`: rychlost, hranice, strop, terén) |
| `taxes` | co se daní později (`liableReasons`), splatnost, interval penále, cron |
| `loans` | rozsah částek, délka „dne“ půjčky ve skutečných hodinách, rok 360 dní, sankce podle věřitele, max. půjček |
| `market` | poplatek trhu, limity nabídek a cen, délka pronájmu, tolerance míst, DPH nabídek hráčů a pronájmu skútru, cena hodiny skútru (`scooterHourShare`), doplnění zboží |
| `auctions` | interval kol (24 h), počet domů na město, délka aukce a pronájmu, minimální příhoz, vyvolávací ceny podle tieru, minimální půdorys |
| `businesses` | délka podnikatelského dne, cron |
| `crypto` | poplatek, krok ceny, délka historie, propady (`crash`), přesnost |
| `crafting` | výroba jen s pronájmem, nebo i na oficiální pobočce |
| `challenges` | limity důkazu (počet kruhů a vzorků), platnost tokenu, délka žebříčku, poloměr přítomnosti u logické úlohy. Tolerance ověření průletu jsou sdílené: `CHALLENGE_PROOF` ve `shared/src/constants.js` |
| `matchmaking` | čekání na lidi, než přijdou boti (`maxWaitSec`), prémie (`prize`: výhra, remíza, prohra, gól) |
| `dialogue` | timeout a minimální jistota SLM, délka repliky, historie, teplota |
| `inbox` | uvítací zprávy a scénáře, interval dalších zpráv, konce dialogu pro `REPORT` / `IGNORE` (`chatEndings`) |

**Nejčastější úpravy**
- **Rychlejší aukce na zkoušku:** `auctions.intervalHours` a `auctions.durationHours`.
- **Méně přísné daně:** `taxes.dueHours`, `taxes.lateFeeEveryHours`. Sazby jsou ve `shared` (`TAX_RATES`, `LATE_FEE_RATE`).
- **Půjčky v čase hry:** `loans.dayLengthHours` (1 = den půjčky trvá hodinu).
- **Vyšší prémie za zápas:** `matchmaking.prize`.

## 4. Testy a kontroly

```bash
npm --prefix server install  # i vývojové balíčky (typescript); npm run lan instaluje jen ty pro běh
npm --prefix server test     # node --test: unit, integrační (Fastify inject), realtime se dvěma ws klienty, regrese LAN a zápasu botů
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
