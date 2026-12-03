jakekoliv mozne upravy chceme mit moznost upravovat pres `config.js`. velikosti, pravidla, rychlosti, obtiznost, ovladani, barvy, texty. vsechno co je v configu je jenom jedna hodnota a neni to magicke cislo v kodu.

jestli bude kod nekvalitni, tak pujdu zapnout chatGPT. zadne spaghetti, zadne magicke cisla, zadne hardkodovane hodnoty.

strucnost, spravnost a efektivita je priorita.

pred kazdym merge a po vetsi zmene kontroluj podle `docs/REVIEW_CHECKLIST.md` a vysledek zapis do jeho historie.

detailni informace o projektu jsou v `docs/history/vX_MASTER_PROMPT.md`, kde nejvetsi X je cislo verze promptu.

budeme spojovat to co mame s novou strukturou, kterou popisujeme nize do detailu. je to masivni rozsireni aplikace, kterou uz mame. budeme pracovat na dvou vetvich, backend a frontend, kazda na svem zarizeni s odlisnym uctem a promptem.

# CLAUDE.md — MASTER PROMPT v8 (sdílený kontext pro obě větve)

> Soubor je `docs/CLAUDE.md` a obě větve ho čtou jako první. Navazuje na `docs/history/v7_MASTER_PROMPT.md`
> (stav hry před touto fází) a `README.md` (spuštění a mapa configu).
> **Fáze 8:** Voxel Polo se mění ze sportovní hry na vzdělávací multiplayer open world o finanční gramotnosti.
> Zápas 6 na 6 v aréně zůstává jako jedno místo živého města s ekonomikou.
> Backend a frontend vznikají paralelně na dvou zařízeních (`feature/backend`, `feature/frontend`) a pak se
> mergují do `main`. Všechno níže je navržené tak, aby merge proběhl bez konfliktů.

---

## 0. Co už máme a zachováváme

| Co | Kde |
|---|---|
| Hra v prohlížeči: three.js, ES moduly, esbuild, žádný framework | `src/`, `index.html`, `styles/`, `dev.mjs` (`:5173`), `build.mjs` → `dist/voxel-polo.html` (jeden soubor, hraje i offline) |
| Jediný zdroj laditelných hodnot | `src/config.js` (skládá `CONFIG` z částí v `src/config/*.js`); `ui/theme.js` z něj plní CSS proměnné |
| Simulace bez grafiky, stejná pravidla pro hráče i boty | `core/Simulation.js`, event bus `core/events.js`. Běží v prohlížeči i v Node |
| Město jako hlavní místo hry (`roam`) | antický Řím (`arenas.colosseum`), renesanční Krakov (`arenas.krakow`). `world/Region.js` (fyzika města), `world/city/plan.js` (deterministický plán, `houses[]`, dominanty), `ui/CityMap.js`. Aréna je jedno místo města se stejným hřištěm (`Pitch.pitchFor`) |
| Autoritativní server | `server/lan.mjs` + `server/realtime/` (`WorldHost` svět města, `ArenaHost` jeho aréna, `MatchHost` zápas), `ws` na `/ws`, zprávy `{ t, … }` (`net/protocol.js` pro zápas). LAN je tentýž server v místní síti, hráči se přihlásí jako hosté |
| UI | DOM (`ui/Menus.js` minimální menu, `ui/SettingsPanel.js`, `ui/Hud.js`, panel arény `ui/ArenaPanel.js`, jmenovky `ui/NameTags.js`), pixelové fonty |
| Ověřování | headless zápasy botů (Simulation v Node), WebGL screenshoty v Playwright Chromiu (`window.voxelPolo`) |

**Nepřepisujeme.** Žádný React, žádná migrace do TypeScriptu, žádný nový engine. Pravidla sportu, fyzika
a protokol zápasu zůstávají. Nové systémy se k nim přidávají jako další moduly ve stejném stylu.

---

## 1. Vize hry

Vzdělávací multiplayer open-world hra o finanční gramotnosti. Mix stylu Drama/roleplay, GTA a Minecraftu,
atmosféra rušného tržiště (jako ve filmu Valerian). Hráči létají na závodních skútrech s tryskami nad
sdíleným městem (Řím, Krakov). Obchodují, podnikají, plní questy a učí se pracovat s penězi: daně, půjčky,
investice, krypto a hlavně rozpoznávání podvodů. Uprostřed města stojí aréna, kde se hraje Voxel Polo 6 na 6.

**Hlavní princip:** hráči sdílí svět a ekonomiku, ale **nekomunikují spolu textem** (ochrana před
zneužitím a manipulací, cílovka jsou i nezletilí). Jediný kontakt mezi hráči jsou předdefinované emotikony
a anonymní obchod přes nabídky.

Situace musí působit jako přirozené každodenní události. Hráč je:
- **pozorovatel a „kamarád“ s radou** v příbězích NPC (např. Bob si chce půjčit),
- **přímý účastník** u e-mailů, zpráv, reklam a nákupů v obchodech.

Správná rozhodnutí přináší coiny, špatná je stojí. Po každém rozhodnutí hra ukáže, co se stalo a proč,
kolik hráč vydělal **před a po zdanění** a **co by se stalo, kdyby zvolil jinou cestu**.

**Jak do sebe zapadá sport a ekonomika:**
- Město z volného letu je open world. Obchody, banky, NPC, aukce budov a výzvy stojí na skutečných místech
  plánu města.
- Zápasy arény rozhoduje server, proto vítězství a góly vyplácí prémii jako **zdaněný příjem**
  (hrubá částka, daň a čistá částka v kartě výsledku panelu arény). Trénink v aréně (a hra bez serveru) běží
  jen v prohlížeči. Je to trénink bez coinů, protože výsledek nejde ověřit.
- Hra (zápas) není středem aplikace: hráči jsou ve světě, do arény přiletí, zahrají si, odletí a jsou dál ve
  městě na místě, kde byli. Týmy a role existují jen v aréně, ve městě je každý neutrální jezdec (`CONFIG.roamer`).
- Skiny z craftingu jsou vidět i v zápase, ale jsou jen kosmetické.
- Omezení za nezaplacené daně `NO_BOOST` a `SLOWED` platí ve volném letu. V aréně mají všichni stejnou
  fyziku, aby to bylo fér vůči spoluhráčům. `NO_SKINS` platí všude.

---

## 2. Herní systémy (doména)

### 2.1 Svět, start a arény
- **Start:** uvítací overlay (ovládání, telefon, cíl hry), pak přezdívka (guest login). Menu je minimální: město,
  Vzlétnout, Nastavení, Jak hrát. Hráč se objeví nad hlavním náměstím města (`roam.spawn`) ve sdíleném online
  světě. Každé město s `roam` je samostatný svět, jeho `worldId` je id arény (`colosseum`, `krakow`). Meadow nemá
  město a v menu není (zůstává pro testy botů).
- **Bez serveru** (`dist/voxel-polo.html` dvojklikem nebo publikovaný artefakt) hráč létá nad městem sám a v aréně
  trénuje s boty. Telefon ukáže „offline“ a ekonomika je vypnutá.
- **Ve městě** se dá zaparkovat (B, nízko a pomalu), chodit a běhat (Shift); ostatní vidí chůzi i zaparkovaný
  skútr. Nad ostatními hráči jsou jejich přezdívky, jejich skiny jsou vidět všude.
- **Aréna města je jedna pro všechny** (`server/realtime/ArenaHost.js`). Zápas je pro arénu pevný
  (`arenas.*.match`: týmy, velikost hřiště, obtížnost botů). V aréně se ukáže panel (`ui/ArenaPanel.js`, myš
  nebere): 1/2/3 role, Enter přihlášení a pak připraven, 4 trénink s boty, 0 odhlášení. Týmy se vyrovnávají
  samy, volná místa hrají boti. Odpočet `arena.startDelaySec` začne prvním přihlášením, když jsou všichni
  připraveni, zkrátí se na `readyDelaySec`. Kdo přijde do běžícího zápasu, převezme bota; kdo odejde (Esc →
  Opustit zápas), toho převezme bot. Po zápase (i po odchodu) je hráč dál ve městě tam, kde byl jeho jezdec.
- **LAN** je tentýž server v místní síti (`npm run lan`), hráči se přihlásí jako hosté a hrají ve sdíleném městě.
- **Klávesa M** otevře celou mapu (rozšíření `CityMap`) s popisky a legendou: obchody, crafting, banky,
  NPC a questy, aukce a logické úlohy, jejichž místa se mění v čase. Má filtry podle druhu.
- **Výzvy:** kruhy („proleť oblouky Aqua Claudia za X s“), objevování dominant (stačí k nim doletět, jména
  už ukazuje `roam.labelRadius`) a logické úlohy na rotujících místech. Odměnou jsou coiny a zápis do
  žebříčku nejrychlejších letců.
- Fonty musí být čitelné (viz frontend prompt).

### 2.2 Telefon hráče (hlavní UI ve městě)
Aplikace: **Chat** (jen NPC a systémové zprávy, žádný chat mezi hráči), **Quest log**, **Peněženka**
(coiny, transakce, daně, půjčky, herní karta), **Mapa**, **Pošta** (inbox: e-maily, SMS, reklamy, videa).
Otevírá se klávesou P. Pauza zůstává na Esc a při ztrátě zámku myši jako dnes. Během zápasu v aréně je
telefon zavřený, chodí jen notifikace.

### 2.3 NPC a dialogy (SLM)
- NPC přichází s problémem, nebo je to podvodník, který se snaží napálit hráče či někoho jiného. NPC stojí
  na místech ve městě (značka na mapě) nebo píše do telefonu.
- Otázky jsou otevřené i uzavřené. Uzavřené jsou volby, otevřené jsou volný text vyhodnocený SLM.
- **Pravidlo:** odměny, tresty a výsledek scénáře určuje vždy deterministická logika scénáře, **nikdy SLM**.
  SLM jen (a) formuluje repliky NPC v jeho roli a (b) zařadí volnou odpověď hráče do předem
  definovaných kategorií scénáře. Když SLM selže nebo není dostupné, nastoupí skriptovaný dialog.
- **Bob a půjčka:** Bobovi chybí pár tisíc na nový skútr s tryskami. Ptá se hráče, zda si má půjčit.
  Když ano, Bob nabídne typy půjček (rodina, kamarádi, banka, nebankovka) s plusy a minusy, úrokem a RPSN.
  Když ne, Bob se ptá proč a co dělat místo toho. Cílem je, aby hráč přemýšlel.
- **Bankovní podvod:** „finanční poradce z tvé banky“ píše do chatu. Je záměrně vágní ve všem, co by
  skutečná banka věděla, a chce údaje z herní karty. Když je hráč dá, ztratí coiny a hra vysvětlí lekci.
  Když ho hráč odhalí a nahlásí, přijde zpráva od skutečné banky a coiny za zodpovědnost.

### 2.4 Inbox podvodů a reklam
Nigerijský princ, phishing, falešné „vládní“ reklamy, zdravotní reklamy, deepfake videa, „zbohatni rychle“,
pyramidové hry, falešní finanční poradci (i dobří poradci, hráč musí rozlišovat).
Akce hráče: ignorovat, nahlásit, odpovědět, kliknout, poslat údaje, investovat.
Každý typ zprávy má aspoň 4 varianty a náhodná čísla (částky, lhůty), každý hráč dostane vlastní mix: polovina
podvodů, polovina pravých zpráv, a u některých pravých se vyplatí jednat (brigáda, pojistka), nahlásit vše se nevyplácí.
Zprávy chodí po jedné v náhodných rozestupech a jen online hráči. Dokud má hráč `INBOX_MAX_OPEN` nevyřízených,
další nepřijde a Pošta to řekne: pošta se nehromadí a hráč má důvod zprávy vyřizovat.
Motto: *když je něco příliš dobré, než aby to byla pravda, nejspíš to pravda není.*

### 2.5 Peníze, daně, půjčky, investice
- **Peněženka** s účetní knihou (ledger): každá změna coinů je transakce s důvodem (reason code) a vysvětlením.
- **Daně:** DPH u nákupů (cena + daň, ukázat rozpis), daň z příjmu z podnikání a z prémií za zápasy,
  poplatky, daňové přiznání.
- **Nezaplacené daně:** ve volném letu hráč nemá boost (ani nekonečný `roam.infiniteBoost`) a letí
  pomaleji. Skiny se nezobrazí nikde. Po zaplacení daně a penále za pozdní platbu se omezení zruší.
- **Půjčky:** rodina, kamarádi, banka, nebankovní instituce. Liší se úrokem, RPSN, poplatky, riziky
  a splátkovým kalendářem.
- **Krypto:** simulovaný volatilní trh, rozdíl mezi flippingem a dlouhodobou investicí.
- **Finanční poradci:** dobří i špatní.

### 2.6 Trh a obchody
- Ve městě jsou **pevná místa obchodů se specializací** (výroba skútrů, motorů, skinů, oblečení, dílů) na
  skutečných místech plánu: tržiště na Foru, Sukiennice, dílny v Subuře, Kazimierz…
- Hráč si místo **pronajme** (platí hře) a tam vyrábí a prodává ostatním hráčům.
- Víc hráčů může prodávat na stejném místě. Kupující vidí **jen nabídky, ne prodejce** (anonymita).
  Nabídka nemá volný text, jen položku z inventáře a cenu. Jinak by se z ní stal kanál mezi hráči.
- Hra má i **vlastní pobočky, produkty a služby**: buď legitimní, nebo zjevný scam (učí obezřetnosti).
  Vypadají stejně jako ostatní obchody.
- Žádné chat roomy v obchodech.

### 2.7 Podnikatelská cesta (special quest)
- **Aukce budov každých 24 hodin** po celém městě. Dražené budovy jsou skutečné domy z plánu města
  (`cityPlan(...).houses`), takže je frontend zvýrazní na mapě i ve 3D. Čím blíž k aréně (bod 0, 0), tím dražší (`districtTier`).
- Výherce provozuje obchod 24 hodin. Platí poplatky a nájem a vybírá podnikatelský nápad z nabídky
  (ne volný text).
- Hráč může mít víc podniků naráz (např. tvoří skiny a prodává je).

### 2.8 Crafting
Skiny skútrů (barvy dílů `scooter.parts` / `scooter.colors`), díly skútrů, oblečení jezdce. Skútry jde
prodávat i pronajímat.

### 2.9 Odznaky na Solaně (SolanaCZE Build Station / Colosseum)
- **Odznak je důkaz toho, co se hráč naučil, nikdy peníze.** Nahlášený podvod, odhalený falešný bankéř, dobrá rada
  Bobovi, zaplacené daně, první podnik, vyhraná aukce, kruhy, výhra v aréně, odhalený „airdrop“ (`BADGE_IDS`).
  Co odznak získá, je obsah: `shared/fixtures/badges.json` (událost busu serveru a pole, která musí sedět,
  `shared/src/badges.js`). Mocky rozhodují stejně.
- **Na blockchainu:** každý odznak je jeden Token-2022 mint na Solana **devnetu** (`SOLANA_CLUSTER`) s rozšířením
  `NonTransferable` (nejde prodat ani darovat) a metadaty v mintu. Hráč (dítě) nepotřebuje peněženku: server mu token
  pošle na adresu, kterou odvozuje z tajemství a id hráče, a platí poplatky. Získání je hned ve hře (`PENDING`), mint
  udělá worker (`MINTED` s podpisem transakce). Bez blockchainu hra běží dál a odznaky čekají.
- **Rodič nebo učitel** může zadat veřejnou adresu své peněženky (`isSolanaAddress`) a dostane kopie. Hra nikdy
  nežádá obnovovací frázi; `detectRealData` ji hlásí jako skutečný údaj (`SEED_PHRASE`) a učí to i scam
  `inbox-airdrop` (vykradač peněženek).
- **Ověření bez nás:** stránka `/verify` serveru zjistí odznaky adresy přímo z RPC Solany v prohlížeči (pravý = vydal
  klíč hry, `NonTransferable`, adresa ho drží; `shared/src/solanaRead.js`). Server dává jen klíč vydavatele.
- **Příběh transakce:** vyražený odznak v telefonu vysvětlí svou transakci (kdo platil, poplatek, slot, kroky, podpis)
  a lekci „na blockchainu nic nevrátíš“.
- **Bez peněz na devnetu** (`SOLANA_SAMPLE=1`, e2e testy, DevPanel mocků) jede tok na ukázkových datech
  `shared/fixtures/solanaSample.json`, vždy označených jako ukázka.

---

## 3. Bezpečnost (platí pro obě větve, nepřekročitelné)

1. **Žádná textová komunikace mezi hráči.** Jen emotikony z pevného whitelistu (`EMOTES` v `shared/`).
   Nabídky, podniky a výzvy nemají volný text.
2. **Hra nikdy nesbírá skutečné osobní údaje.** Podvodné scénáře žádají jen herní údaje: herní kartu
   s fiktivním číslem v telefonu. Její formát nikdy nevypadá jako skutečná karta (prefix `SKY-`, záměrně
   neplatný Luhn), aby ji detektor odlišil. Volný text hráče se kontroluje funkcí `detectRealData` ze `shared/`.
   Vypadá-li jako skutečné číslo karty, IBAN, e-mail, telefon nebo adresa, backend ho odmítne a frontend
   hráče předem varuje.
3. **Přezdívka je jediný text, který vidí ostatní.** Ostatní (i v LAN) vidí vždy jen vygenerovanou přezdívku
   (dvojice slov ze `server/config.js`). Vlastní jméno vidí jen hráč sám (`cleanName`, `detectRealData` a
   blocklist hlídají i to).
4. SLM má striktní systémový prompt: zůstává v roli NPC, nepíše nevhodný obsah, nežádá reálná data
   a má limit délky odpovědi. Výstup SLM se před zobrazením kontroluje.
5. Ekonomika je **server-authoritative**. Klient nikdy sám nemění coiny, výsledky ani ceny.
6. Realtime má rate limit (pohyb, emoty). Server dál nepřeposílá nic, co není v kontraktu.

---

## 4. Technologický stack

- **Jazyk:** JavaScript (ES moduly) jako dnes. Typy kontraktu jsou JSDoc `@typedef` a nové moduly
  kontraktu mají `// @ts-check`. Kontrola `tsc --noEmit` s `checkJs`, TypeScript je jen devDependency.
- **Frontend:** stávající hra (three.js r186, DOM UI v `src/ui/`, esbuild). Mocky jsou vlastní mock transport
  v `src/net/mock/`, MSW ne, protože jde o jeden bundle bez service workeru. Testy `node --test` pro čisté
  moduly a Playwright pro scénáře a screenshoty.
- **Backend:** rozšířený `server/` na Node 20+. Fastify (REST), `ws` (realtime, jako dnes), SQLite přes
  `better-sqlite3` (synchronní transakce pro ledger, bez dockeru, běží i na notebooku pro LAN), Zod,
  node-cron, Pino (logger Fastify) a testy `node --test`.
- **SLM:** Ollama (např. Qwen2.5 3B / Llama 3.2 3B) přes HTTP za rozhraním `DialogueProvider`.
- **Obsah** (scénáře, NPC, scamy, lekce, recepty, položky) je **datově řízený** v JSON v `server/content/`,
  aby šel přidávat bez kódu.
- **Texty:** čeština výchozí, angličtina druhá. Texty hry jsou v `src/texts/cs.js` a `src/texts/en.js`,
  které `src/config.js` importuje a vystavuje podle jazyka. Dál se upravují „přes config“, jen ve vlastním
  souboru. Texty obsahu posílá server v jazyce hráče (`Player.locale`).

---

## 5. Struktura repozitáře a pravidla pro bezkonfliktní merge

```
/
├── docs/                   ← main: CLAUDE.md, REVIEW_CHECKLIST.md, history/ (v*_MASTER_PROMPT.md)
│   └── contract-requests/  ← návrhy změn kontraktu, každý v novém souboru <větev>-<název>.md; promítnuté v done/
├── .gitignore              ← main
├── shared/                 ← SDÍLENÝ KONTRAKT, vlastní jen main. Na feature větvích JEN ČÍST.
│   ├── package.json        ← "type": "module", žádné runtime závislosti, devDependency typescript
│   ├── jsconfig.json       ← checkJs, strict
│   ├── src/types.js        ← doménové typy (JSDoc @typedef)
│   ├── src/api.js          ← ENDPOINTS (metoda + cesta) + typy request/response
│   ├── src/events.js       ← EVENTS (názvy realtime zpráv) + typy payloadů
│   ├── src/constants.js    ← EMOTES, TAX_RATES, LATE_FEE_RATE, REASON_CODES, ERROR_CODES, …
│   ├── src/realData.js     ← detectRealData(text): čistá funkce (regexy + Luhn), používají ji obě strany
│   ├── src/index.js
│   └── fixtures/*.json     ← ukázková data pro mocky frontendu a seed backendu
├── src/ styles/ index.html build.mjs dev.mjs package.json(+lock) README.md dist/   ← vlastní JEN feature/frontend
└── server/                 ← vlastní JEN feature/backend (vlastní package.json + lock, README.md)
```

**Pravidla:**
1. `feature/frontend` mění **pouze** `src/**`, `styles/**`, `index.html`, `build.mjs`, `dev.mjs`, kořenový
   `package.json` a lockfile, `README.md`, `dist/**` a nové soubory `docs/contract-requests/frontend-*.md`.
2. `feature/backend` mění **pouze** `server/**` a nové soubory `docs/contract-requests/backend-*.md`.
3. `shared/**`, `docs/CLAUDE.md`, `docs/*PROMPT*.md` a `.gitignore` se na feature větvích **nemění**.
   Potřebuješ změnu kontraktu? Napiš návrh do `docs/contract-requests/<větev>-<krátký-název>.md`
   (nový soubor znamená žádný konflikt). Do té doby si typ nebo konstantu dočasně rozšiř lokálně ve svém
   balíčku s komentářem `// CONTRACT-REQUEST: <soubor>`.
4. **Server čte kód hry jen pro čtení** jako dnes: `src/config.js` (+ `src/config/*`), `src/core/Simulation.js` (a co importuje),
   `src/net/protocol.js`, `src/control/commands.js`, `src/core/DayClock.js`, `src/world/Pitch.js`,
   `src/world/Region.js`, `src/world/city/plan.js`, `src/rules/restrictions.js` (`maxRoamSpeed`). Backend je nikdy nemění. Frontend je drží spustitelné
   v Node (bez DOM) a jejich veřejné API (`Simulation.setup/step`, `MatchHost` zprávy, `cityPlan`, `Region`)
   mění jen zpětně kompatibilně, jinak přes contract-request.
5. **Žádný kořenový workspace.** Kořenový `package.json` patří hře, `server/` a `shared/` mají vlastní.
   `shared/` se importuje relativně (`../shared/src/…`, ze `src/` `../../shared/src/…`), stejně jako dnes
   `server/` importuje `src/`.
6. **Config: každý balíček má právě jeden.** `src/config.js` pro hru a klienta (texty v `src/texts/*`
   importované configem) a `server/config.js` pro laditelné hodnoty serveru (ceny, intervaly cronu, limity,
   SLM). Tajné hodnoty jsou jen v `.env`. Hodnoty, které potřebují obě strany, jsou **jen**
   v `shared/src/constants.js` a nikde se neopakují. Server smí číst `src/config.js` (fyzika, arény).
   Žádná magická čísla.
7. **Porty:** server `8080` (REST `/api`, realtime `/ws`, stránka `dist/voxel-polo.html` jako dnes), vývojový
   frontend `5173`. Server povoluje CORS pro `http://localhost:5173`.
8. `dist/` builduje a commituje jen frontend. Backend ho jen servíruje.
9. Commity jsou malé, s prefixem `feat(backend):`, `feat(frontend):`, `fix(...)`, `test(...)`.

---

## 6. Sdílený kontrakt (zdroj pravdy)

### 6.0 Konvence
- Id jsou stringy, čas je ISO 8601 string (`createdAt`, `endsAt`), ve snapshotech serverový čas v ms.
- Coiny jsou celá čísla. Daně a poplatky zaokrouhluje jen server (`pricing.js`). Množství krypta smí být
  desetinné.
- `Vec3 { x; y; z }` jsou metry světa: aréna stojí v (0, 0, 0), +x je východ, +z jih a y výška. Je to stejná
  soustava jako `Region` a `cityPlan` (město je posunuté o `roam.origin`). Realtime posílá polohy jako
  pole `[x, y, z]` zaokrouhlená na cm (`r2` jako v `net/protocol.js`).
- `WorldId` je id arény s `roam` v `src/config.js` (`colosseum`, `krakow`). Seznam se neopakuje
  v `shared/`, server ho čte z configu.
- Texty obsahu jsou v jazyce hráče. `Locale = 'cs' | 'en'`.

### 6.1 Obálka odpovědí
```ts
type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: { code: ErrorCode; message: string } };
ErrorCode = 'UNAUTHORIZED' | 'VALIDATION' | 'NOT_FOUND' | 'INSUFFICIENT_FUNDS' | 'REAL_DATA_BLOCKED'
          | 'RESTRICTED' | 'CONFLICT' | 'RATE_LIMITED' | 'INTERNAL'
```
Auth: `Authorization: Bearer <token>`, realtime posílá token v první zprávě `hello`. Pro MVP stačí guest
login (přezdívka, bez reálných údajů).

### 6.2 Klíčové typy (výběr)
```ts
Player { id; nickname; locale: Locale; level; coins; taxDebt; restrictions: PlayerRestriction[]; skinId; createdAt }
PlayerRestriction = 'NO_BOOST' | 'NO_SKINS' | 'SLOWED'
Wallet { coins; taxDebt; restrictions: PlayerRestriction[]; gameCard: { number; holder; expires } }  // fiktivní karta SKY-…

Transaction { id; amount; type: 'INCOME' | 'PURCHASE' | 'TAX' | 'FEE' | 'LOAN' | 'INVESTMENT' | 'REWARD' | 'PENALTY';
              reasonCode: ReasonCode; grossAmount?; taxAmount?; netAmount?; description; createdAt }

DecisionOutcome {               // vrací se po KAŽDÉM vzdělávacím rozhodnutí
  coinsDelta; grossAmount?; taxAmount?; netAmount?;
  verdict: 'GOOD' | 'NEUTRAL' | 'BAD';
  lessonId; title; explanation;
  alternativePaths: { choiceLabel; outcomeSummary; coinsDelta }[];   // „co kdyby“
}

DialogueSession { id; npcId; npcName; scenarioId; messages: DialogueMessage[];
                  pendingChoices?: DialogueChoice[]; allowsFreeText: boolean;
                  status: 'ACTIVE' | 'FINISHED'; outcome?: DecisionOutcome }
DialogueMessage { id; from: 'NPC' | 'PLAYER' | 'SYSTEM'; text; createdAt }
DialogueChoice  { id; label }

InboxMessage { id; kind: 'EMAIL' | 'SMS' | 'AD' | 'VIDEO_AD' | 'CHAT'; sender; subject; body; mediaUrl?;
               availableActions: InboxAction[]; resolved: boolean; createdAt }
               // isScam a interní hodnocení existují JEN na serveru, v typu pro klienta nejsou;
               // availableActions podle druhu (INBOX_KIND_ACTIONS), nikdy podle toho, jestli je to podvod
InboxAction = 'IGNORE' | 'REPORT' | 'REPLY' | 'CLICK_LINK' | 'SHARE_DATA' | 'INVEST'

Quest { id; kind: 'STORY' | 'BUSINESS' | 'CHALLENGE'; title; summary; status: 'AVAILABLE' | 'ACTIVE' | 'DONE';
        npcId?; worldId?; position?: Vec3 }

LoanOffer { id; lenderType: 'FAMILY' | 'FRIEND' | 'BANK' | 'NON_BANK';
            amount; interestRate; apr; fees; termDays; installment; risks: string[]; pros: string[] }
Loan      { id; offerId; principal; remaining; nextDueAt; status: 'ACTIVE' | 'LATE' | 'PAID'; schedule: { dueAt; amount }[] }

TaxState { taxDebt; dueAt?; lateFee; isOverdue; breakdown: { label; amount }[] }
PriceBreakdown { basePrice; vatRate; vatAmount; fees; total }

ItemRef       { itemId; kind: 'SCOOTER' | 'PART' | 'SKIN' | 'CLOTHING'; name }
InventoryItem { item: ItemRef; qty }
ShopLocation  { id; worldId; name; specialization: ShopSpecialization; position: Vec3;
                districtTier: 1|2|3; rentPerDay; isOfficialBranch: boolean }   // isOfficialBranch klient nedostane
MarketOffer   { id; locationId; item: ItemRef; price: PriceBreakdown; stock }   // BEZ sellerId, bez volného textu
Auction       { id; worldId; buildingId; position: Vec3; districtTier; startingPrice; currentBid; minStep; endsAt; leaseHours }
Business      { id; buildingId; ownerId; ideaId; leaseEndsAt; dailyFees; revenueToday }
                // buildingId = '<worldId>:<index do cityPlan(...).houses>'

CryptoAsset  { id; symbol; price; history: { t; price }[] }
Recipe       { id; output: ItemRef; inputs: { itemId; qty }[]; cost; locationSpecialization }
Challenge    { id; worldId; kind: 'RINGS' | 'DISCOVERY' | 'LOGIC'; position: Vec3;
               rings?: { position: Vec3; radius; yaw }[]; timeLimitSec?; reward; activeUntil? }
ChallengeProof { token; ringTimesMs: number[]; samples: [tMs, x, y, z][] }
LeaderboardEntry { rank; nickname; timeMs }
MapPoi       { id; worldId; kind: 'SHOP' | 'CRAFTING' | 'QUEST' | 'NPC' | 'LOGIC' | 'ARENA' | 'AUCTION' | 'BANK';
               label; position: Vec3; refId? }
ArenaSeat    { playerId; nickname; skinId; team; role; index; ready: boolean; riderId? }
ArenaState   { worldId; phase: 'IDLE' | 'GATHERING' | 'RUNNING'; seats: ArenaSeat[]; startsIn?; matchId?; score? }
Notification { kind: 'INFO' | 'WARNING' | 'REWARD' | 'TAX' | 'AUCTION' | 'MATCH' | 'BADGE'; title; body; refId? }
BadgeDef     { id: BadgeId; name; description; mint? }                  // mint: adresa tokenu na Solaně
Badge        { badgeId; earnedAt; status: 'PENDING' | 'MINTED' | 'FAILED'; owner?; signature?; claimedTo? }
BadgeTransaction { signature; slot; blockTime; feeLamports; feePayer; owner; mint;
                   steps: { program: 'SYSTEM' | 'ATA' | 'TOKEN_2022' | 'OTHER'; action }[] }
```

### 6.3 REST endpointy (prefix `/api`)
| Oblast | Endpointy |
|---|---|
| Auth/profil | `POST /auth/guest` {nickname, locale}, `GET /me`, `PATCH /me` {locale} |
| Peněženka | `GET /wallet`, `GET /wallet/transactions` |
| Questy | `GET /quests`, `POST /quests/:id/accept` |
| Dialogy | `POST /dialogues` (start: npcId/scenarioId), `GET /dialogues/:id`, `POST /dialogues/:id/choice` {choiceId}, `POST /dialogues/:id/message` {text} |
| Inbox | `GET /inbox`, `POST /inbox/:id/action` {action, payload?} → `DecisionOutcome` |
| Půjčky | `GET /loans/offers?amount=`, `POST /loans` {offerId}, `GET /loans`, `POST /loans/:id/repay` |
| Daně | `GET /taxes`, `POST /taxes/pay`, `POST /taxes/return` |
| Trh | `GET /market/locations?worldId=`, `GET /market/locations/:id/offers`, `POST /market/offers` {locationId, itemId, qty, basePrice}, `POST /market/offers/:id/buy` |
| Pronájem/aukce | `POST /market/locations/:id/rent`, `GET /auctions?worldId=`, `POST /auctions/:id/bids` {amount}, `GET /businesses`, `GET /businesses/ideas` |
| Krypto | `GET /crypto/assets`, `POST /crypto/trade` {assetId, side, qty} |
| Crafting | `GET /crafting/recipes?locationId=`, `POST /crafting/craft` {recipeId}, `GET /inventory`, `POST /inventory/equip` {itemId} |
| Výzvy | `GET /challenges?worldId=`, `POST /challenges/:id/attempts` {timeMs, proof: ChallengeProof}, `GET /leaderboards/:challengeId` |
| Mapa | `GET /map/pois?worldId=` |
| Odznaky | `GET /badges` → {defs, earned, verifyUrl?, sample?}, `POST /badges/claim` {address} (kopie do peněženky rodiče), `GET /badges/:badgeId/transaction` → BadgeTransaction |
| Zápasy | žádné REST: aréna jde po realtime (`arena:*`, §6.4) |

### 6.4 Realtime (`ws` na `/ws`)
Zprávy jsou JSON `{ t: EVENTS.X, …payload }`, stejně jako protokol zápasu (payload nemá klíč `t`).
Názvy jsou konstanty v `shared/src/events.js`, nikdy je nepiš jako stringy ručně. Frekvence jsou
v `REALTIME` (`shared/src/constants.js`).
- **Klient → server:** `hello` {token, locale?}, `world:join` {worldId}, `world:leave`,
  `player:move` {p: [x,y,z], r: [yaw, pitch], v: [x,y,z], m?: index do RIDER_MODES, s?: [x,y,z,yaw] skútru, když je
  jezdec mimo něj}, `emote:send` {emoteId}, `challenge:start` {challengeId}, `arena:join` {role}, `arena:ready` {ready},
  `arena:leave`
- **Server → klient:** `world:roster` {players: {id, nickname, skinId}[]} (při změně),
  `world:snapshot` {at, dt: denní doba světa, players: [id, x, y, z, yaw, pitch, mode (, sx, sy, sz, syaw)][]} (10–15 Hz,
  hráči v zápase arény v něm nejsou), `emote:received` {playerId, emoteId},
  `notification` {Notification}, `wallet:updated` {Wallet}, `auction:updated` {Auction},
  `restrictions:updated` {restrictions}, `inbox:new` {InboxMessage}, `challenge:started` {challengeId, token, startedAt},
  `arena:state` {ArenaState} (po `world:join` a při změně), `match:prize` {matchId, transaction: Transaction},
  `badge:updated` {Badge} (získaný, a znovu po mintu)
- **Zápas arény:** když běží (`arena:state` RUNNING), server pošle hráčům v sestavě `start` {setup, you, matchId} a zápas
  běží po stejném spojení protokolem z `src/net/protocol.js` (`start`, `snap`, `state`, `cmd`, `end`). Ten patří hře,
  není v `shared/` a backend ho jen používá. Hráč zůstává ve světě (busy) a po `end` nebo odchodu je zpět tam, kde
  byl jeho jezdec.

---

## 7. Fáze 0 — spustit JEDNOU na `main`, PŘED vytvořením větví

Když tě uživatel požádá o „Fázi 0“, udělej přesně toto a nic víc (`src/` a `server/` se nemění):
1. Vytvoř `shared/` podle sekce 5 a `docs/contract-requests/.gitkeep`.
2. V `shared/` vytvoř `package.json`, `jsconfig.json` a soubory `types.js`, `api.js`, `events.js`,
   `constants.js`, `realData.js`, `index.js` přesně podle sekce 6.
   Konstanty: `EMOTES` (10 id, např. WAVE, THUMBS_UP, CLAP, LAUGH, WOW, HEART, THANKS, GG, SORRY, THINK),
   `TAX_RATES` (DPH 21 %, snížená 12 %, daň z příjmu 15 %), `LATE_FEE_RATE`, `REASON_CODES`, `ERROR_CODES`,
   `RESTRICTIONS`, `SHOP_SPECIALIZATIONS` (SCOOTER, ENGINE, SKIN, CLOTHING, PARTS), `LENDER_TYPES`,
   `INBOX_ACTIONS`, `POI_KINDS`, `SKIN_IDS`, `LOCALES`, `REALTIME` {worldSnapshotHz, moveHz, emoteCooldownSec}.
3. Do `shared/fixtures/` dej realistická data: hráč, 3 NPC, scénář Bob + půjčka, scénář bankovního podvodu,
   5 inbox zpráv (mix scam/legit, `isScam` jen ve fixtures pro server), 4 nabídky půjček, 6 obchodních míst
   (3 v Římě, 3 v Krakově), 2 aukce (skutečné `buildingId` z `cityPlan`), 3 krypto aktiva, 3 výzvy
   (kruhy, objevování, logika) a POI. Pozice ověř jednorázovým skriptem proti `Region` a `cityPlan`:
   nesmí být v pevném tělese ani pod terénem. Skript necommituj.
4. Do `.gitignore` přidej `server/data/`, `.env`, `shared/node_modules`, `server/node_modules`.
5. Ověř `npx tsc -p shared --noEmit` a že `npm run build` projde beze změny hry.
   Commit `chore: phase 0 – shared contract`. Pak vytvoř větve `feature/backend` a `feature/frontend`.

---

## 8. Merge a integrace (po dokončení obou větví)

1. Na `main` mergni nejdřív `feature/backend`, pak `feature/frontend`. Konflikty by neměly vzniknout.
2. Projdi `docs/contract-requests/*`, schválené změny promítni do `shared/` a odstraň dočasné lokální typy
   (`grep -rn "CONTRACT-REQUEST" src server`).
3. Přepni frontend z mocků na server: `CONFIG.server.mocks = false`. Žádná další změna kódu.
4. Kořenové skripty: `npm run lan` nainstaluje a spustí server (`npm --prefix server …`) a README odkáže
   na `server/README.md`. `npm run build`, commit `dist/`.
5. Integrační checklist (dva prohlížeče proti `npm run lan`):
   guest login → spawn nad městem, druhý hráč vidí prvního → peněženka → dialog s Bobem → inbox scam
   a nahlášení → nákup v obchodě s DPH → nezaplacená daň: bez boostu a pomaleji, po zaplacení zpět
   → aukce budovy a vlastní podnik → výzva s kruhy a žebříček → emote mezi klienty → oba v aréně Krakova se
   přihlásí do jednoho zápasu → jeden odejde (zpět ve městě, kde byl jezdec) a převezme bota znovu → prémie s daní
   v panelu arény → oba zpět v aréně bez nového načtení města → `dist/voxel-polo.html` dvojklikem: město a trénink.
6. Kontroly z v7 platí dál: zápasy botů ve 3 arénách × 5 velikostech × 3 obtížnostech, WebGL screenshoty
   obou měst (den i noc) s novými značkami.

## 9. Definition of Done (obě větve)
- `npx tsc -p shared --noEmit`, testy (`node --test`) a `npm run build` projdou.
- Každá změna coinů má transakci a vzdělávací vysvětlení.
- Žádný kód mimo vlastní složky větve. Žádná textová komunikace mezi hráči.
- Žádná magická čísla: každá nová hodnota je v configu svého balíčku nebo v `shared/src/constants.js`.
- Stávající hra funguje dál (město, aréna se zápasem i tréninkem, LAN přes server, zápasy botů).
- README dané části popisuje spuštění a nové sekce configu.
- Před merge projdi `docs/REVIEW_CHECKLIST.md` (příkazy, ruční kontrola, pravidla struktury a pojmenování)
  a zapiš výsledek do jeho historie.
