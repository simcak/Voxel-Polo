# Kontrolní seznam před merge

Pro lidi i pro Clauda. Projdi ho před každým merge do `main` (a po větším zásahu do kódu). Na konci připiš
výsledek do sekce **Historie kontrol**, aby bylo vidět, co se od minula změnilo.

## 1. Automatické kontroly

Všechny musí projít. Spouštěj z kořene repa:

```bash
npm run build                       # build hry; dist/ commitni
npm test                            # unit testy hry (src/test/) i serveru (server/test/)
npm run lint                        # ESLint celého repa
npm run review                      # nepoužívané soubory a exporty (chyba), opakované helpery a dlouhé soubory (rada)
npm run test:e2e                    # produkční build z disku v Chromiu: SOLO, klávesnice, garáž po krocích, maják přes gól, tajný let nad městy
npm run test:e2e:server             # dvě stránky proti skutečnému serveru: LAN lobby a zápas, ONLINE rychlý zápas
npm run balance                     # po změně dílů garáže, letu nebo botů: žádný díl nevyhrává výrazně častěji
```

Doplňkové hledání:

```bash
grep -rnE "console\.(log|debug)|debugger" src server | grep -v test   # zapomenuté výpisy
grep -rnE "TODO|FIXME|XXX|HACK" src server                           # nedodělky
git diff --stat main -- dist/                                        # dist/ odpovídá buildu
```

Scénáře, které měří let, čekají v čase hry (`ctx.time`), ne v reálném čase: pomalý počítač je jen zdrží. Nové scénáře
piš stejně.

## 2. Co kontrolovat ručně

**Kód**
- [ ] Žádné magické číslo: nová hodnota je v configu svého balíčku (`src/config/*.js`, `server/config.js`). Výjimka
      jsou datové tabulky (modely, zvukové recepty).
- [ ] Žádný text pro hráče v kódu: texty jsou v `src/texts/cs.js` a `en.js` (stejné klíče).
- [ ] Zprávy ze sítě jsou nedůvěryhodné: server zprávu zahodí, když neprojde (`MSG`, platné místo, `normalizeLoadout`,
      limit zpráv), `JSON.parse` cizích dat je v `try`.
- [ ] Listenery a časovače: co se registruje opakovaně (za zápas, za otevření stránky menu), se taky odregistruje
      (`events.on` vrací funkci pro odhlášení). Herní smyčka je jen jedna (`Game.frame`). Náhled garáže uvolní WebGL.
- [ ] Žádný zakomentovaný kód ani ladicí výpisy.
- [ ] Bezpečnost: hráči si nepíšou. Jediný jejich text je přezdívka a server ji pustí jen přes `server/profile.js`
      (délka, `detectRealData`, blocklist).

**Hra**
- [ ] Stejná pravidla pro hráče i boty: nová mechanika jde přes `Simulation` a funguje v SOLO i v zápase serveru.
- [ ] Díly garáže: každý díl má součet pipů 0 (`src/test/gear.test.js`) a `npm run balance` je v šumu sériového
      skútru.
- [ ] Volný let nad městem nemá herní logiku: žádné úkoly, značky ani odměny. Zůstává skrytý: spustí ho jen
      `ui.flyCode` na obrazovce konce zápasu, na stránce SOLO nebo v pauze SOLO zápasu, žádný text ani tlačítko ve
      hře o něm neví.
- [ ] Boti chytají a uhýbají stejnými pravidly jako hráč (žádný bonus k dosahu), obtížnost je jen v jejich
      rozhodování (`ai.levels`).

**Duplicity**
- [ ] Nová pomocná funkce už neexistuje jinde (`npm run review`, sekce opakovaných helperů). Sdílené místo:
      `src/core/math.js` (čísla, vektory), `src/core/format.js` (formátování), `src/ui/text.js` (DOM a texty v UI),
      `server/test/helpers.js` (testy serveru).
- [ ] Co počítá server i stránka, je jedna funkce v `src/` (simulace, `rules/gear.js`, `net/protocol.js`) a server ji
      importuje.
- [ ] Opakované CSS patří do společné třídy ve `styles/game.css`.

**Nepoužívané soubory**
- [ ] `npm run review` nehlásí soubory ani exporty, které nic nepoužívá.
- [ ] Žádná závislost v `package.json`, kterou nic neimportuje (`grep -rn "from '<balíček>'"`).
- [ ] Nejisté soubory se nemažou: přesuň je do `_to_review/` a napiš proč.

**Struktura**
- [ ] Soubor je ve správné složce (pravidla níže) a má jednu odpovědnost. Nad 600 řádků zvaž rozdělení
      (`npm run review` je vypíše).
- [ ] Moduly `src/`, které čte server, zůstávají spustitelné v Node bez DOM (`src/test/serverModules.test.js`).

**README a dokumentace**
- [ ] README (anglické představení hry: odkaz na web, ovládání, režimy, rychlý start) a `docs/GUIDE.md` odpovídají
      skutečnosti: příkazy, požadavky, ovládání, režimy, struktura, nové sekce configu (`docs/GUIDE.md` body 6, 9 a 10,
      `server/README.md` pro server a protokol).

## 3. Pravidla struktury a pojmenování

| Kde | Co tam patří |
| --- | --- |
| `src/config.js`, `src/config/` | `CONFIG` hry; `config.js` skládá části, kód importuje vždy `config.js` |
| `src/core/` | stránka a smyčka (`Game`, části v `core/game/`), simulace zápasu bez DOM (`Simulation`), vstup, nastavení, matematika |
| `src/entities/`, `src/rules/`, `src/control/` | herní objekty; pravidla a čisté výpočty (i díly garáže); ovládání hráče a botů |
| `src/world/`, `src/render/`, `src/audio/` | arény a města jako data i 3D; vykreslování; zvuky |
| `src/ui/` | DOM rozhraní; stránky menu v `ui/menu/` |
| `src/net/` | spojení se serverem, protokol (`MSG`), zápas serveru na stránce (`Mirror`) |
| `src/test/` | unit testy hry (`*.test.js`), E2E v `src/test/e2e/` |
| `server/` | `app.js` (http a ws), `lan.mjs` (spuštění), `config.js`, přezdívky (`profile.js`, `realData.js`) |
| `server/realtime/` | spojení a směrování (`hub.js`), LAN lobby, ONLINE rychlé zápasy, zápas na serveru (`MatchRun`, `MatchHost`) |
| `server/test/` | testy serveru (`*.test.js`) a jejich pomocníci (`helpers.js`) |
| `docs/` | `GUIDE.md` (příručka pro vývoj), tento seznam, `images/` (obrázky README);  `CLAUDE.md` |

- **Soubory:** `PascalCase.js` je třída nebo UI komponenta (funkce, která vrací DOM), `camelCase.js` pomocný nebo
  datový modul.
- **Velká třída** se dělí podle odpovědnosti na části v podsložce se jménem třídy malým písmenem (`core/game/`,
  `entities/rider/`, `ui/menu/`). Každá část exportuje `<název>Part` a třída je přidá do svého prototypu, takže se
  volání nemění.
- **Testy:** `<modul>.test.js`. Hra je má ve `src/test/`, server ve `server/test/`.
- **Konstanty:** `UPPER_SNAKE` pro sdílené konstanty a zkratky configu na začátku souboru (`const M = CONFIG.match`).
- **Pořadí importů:** vestavěné moduly Node (`node:…`), externí balíčky (`three`, `ws`), config, ostatní místní
  moduly. V nových a měněných souborech to dodržuj, staré se kvůli tomu nepřepisují.
- **Komentáře:** anglicky, krátce, popisují *proč*. Dokumentace a texty pro hráče česky (+ angličtina v `en.js`).
- **Commity:** malé, s prefixem `feat(…):`, `fix(…):`, `refactor(…):`, `test:`, `docs:`, `chore:`, `build:`.

## 4. Historie kontrol

### 2026-10-02: první úplný audit (větev `chore/audit-cleanup`)

**Výsledek:** build ✅, unit testy hry 42/42 ✅, testy serveru 59/59 ✅, lint ✅, review ✅, tsc shared i server ✅,
E2E 6/8 (mocky i server), integrační checklist §8.5 9/9 (`npm run test:integration`). `taxDebtRestricts` a `steerWhileFlying` selhávají kvůli 9 FPS headless WebGL na
testovacím počítači, na `main` před auditem stejně.

**Opravené chyby:**
- `npm test` a `npm --prefix server test` nefungovaly na Node 20 (vzor `**` umí `node --test` až od Node 21).
- 2 testy dialogu se rušily: falešný „zaseknutý“ fetch nedržel proces naživu.
- Mocky ověřovaly průlet kruhy mírněji než server. Teď obě strany volají `shared/src/challengeProof.js`.

**Změny bez změny chování:**
- Odstraněno: mrtvé exporty `mocksBuilt`, `ellipseLength`, `addJob`, nepoužívaná kořenová závislost `ws`, dvojitý
  import, nepoužívané proměnné (lint).
- Sloučeno: `reducedMotion` (`ui/dom.js`), `vec3` (`core/math.js`), `apiAs` (`server/test/helpers.js`).
- Magická čísla do configu: `CONFIG.feedback` (částice, stopy, otřesy), `graphics.maxFrameStep`,
  `ui.popupLife` / `popupLongLife` / `feedFade`, `server.lanRetry`.
- Rozdělení: `core/feedback.js` z `Game.js`, `src/config.js` na části v `src/config/` (výsledný `CONFIG` je
  identický), `MatchHost.js` do `server/realtime/`, `maxRoamSpeed` do `src/rules/restrictions.js`.
- Nové nástroje: ESLint (`npm run lint`), `npm run review`, `npm run test:integration` (checklist §8.5
  automaticky; Bob, inbox a DPH pokrývá `test:e2e:server`).
- Dokumentace: README přepsané (požadavky, ovládání, struktura, testy, přispívání), vyřízené contract requests
  v `done/`, prompty v1–v7 v `docs/history/`.

**Otevřené (po prvním auditu):** viz záznam níže.

### 2026-10-02: dokončení doporučení auditu

**Výsledek:** build ✅, unit testy 42/42 a 59/59 ✅, lint ✅, review ✅ (jen `src/texts/*.js` nad 600 řádků: jsou to
data), E2E 8/8 proti mockům i serveru ✅, integrační checklist 9/9 ✅.

**Změny (chování beze změny):**
- E2E scénáře letu čekají v čase hry. Na pomalém stroji už neselhávají.
- `Game.js` 869 → 532 řádků: části `core/game/` (world, arrival, lan, panels) se přidávají do `Game.prototype`,
  takže API zůstalo stejné.
- `Rider.js` 671 → 413 řádků: části `entities/rider/` (ground, knocks, moves). `BENCH_TURN` je teď
  `CONFIG.rules.foul.benchTurn`.
- CSS: barvy z `CONFIG.palette` (nová skupina `device` pro telefon, video a herní kartu), styly fokusu sloučené.
  Spočítané barvy jsou ověřené jako stejné. Ostatní shodná těla pravidel (`flex` + `gap`) jsou náhodné shody
  nesouvisejících komponent a zůstávají.

**Otevřené:**
- Ručně: průlet kruhy skutečným letem a ONLINE zápas dvou lidí v reálném čase (integrační test posouvá hodiny serveru).
- `docs/contract-requests/backend-lan-rooms.md` (víc LAN místností) jen pro případ potřeby.
- Drobná čísla v `Rider.remoteTick` (0.25 s) a `Rider.handPosition` (offset ruky), interní konstanty `Effects.js`.

### 2026-10-03: otevřený svět a aréna v něm (větev `fix/open-world-arena`, docs/PLAN.md)

**Výsledek:** build ✅, unit testy 58/58 a 65/65 ✅, lint ✅, review ✅ (jen `src/texts/*.js` nad 600 řádků: data),
typy `shared` a `server` ✅, E2E 11/11 proti mockům i serveru ✅, integrační checklist 8/8 ✅, WebGL snímky obou
měst ve dne i v noci ✅, hledání výpisů, nedodělků a `CONTRACT-REQUEST` čisté. Zápasy botů před a po změně
střel a výpadů jsou vyrovnané stejně (rozdíl v šumu).

**Změny:**
- Opravy z hlášení hráčů (A1–A6): zásah střelou hned brzdí a nikdy nepostrčí dopředu, výpad platí z každé strany a
  trvá, dokud nedoletí; tempomat a rada pro touchpad na Linuxu; žádná čeština v anglickém režimu (profil podle
  stránky, texty účetnictví a dialogů ze serveru pro každého čtenáře, migrace `002_ledger_text_keys.sql`); čitelné
  texty na světlém pozadí; telefon neprozradí podvod a ovládá se šipkami; čitelná mapa města (ostrá na každém
  displeji, popisky bez překryvů, vlastní barvy).
- Otevřený svět (B1–B8): město je hlavní místo, aréna jedno jeho místo na stejném hřišti. Každá aréna má pevný
  zápas (`arenas.*.match`), ve městě je neutrální jezdec. Server: `ArenaHost` v každém `WorldHost` (sestava,
  vyrovnání týmů, odpočet, pozdní příchod převezme bota, odchod předá bota, po zápase zůstáváš ve světě).
  Prohlížeč: panel arény bez modálního okna, trénink v místě, minimální menu a jeden panel nastavení. Chůze, běh a
  zaparkovaný skútr vidí ostatní (`RIDER_MODES`), jmenovky nad hráči, skiny a jména i v zápase, jedna obloha serveru
  pro všechny.
- Kvalita grafiky (C): úrovně low–ultra a auto mění rozlišení, detail měst, dohled, fanoušky, částice, hvězdy, pyl
  a dosah ostatních hráčů.
- Kontrakt: nové události a typy arény, `RIDER_MODES`, `INBOX_KIND_ACTIONS`; pryč `MATCH_FOUND`, `MATCH_MODES`,
  matchmaking. `docs/contract-requests/backend-lan-rooms.md` je v `done/` (nahrazený arénou ve světě).
- Drobnost: `dist` sdílený z `shared/src/challengeProof.js` místo kopie v mockách.

**Otevřené:**
- Ručně: zápas 2–4 lidí v reálných prohlížečích (sestava, připravení, pozdní příchod a odchod), touchpad na Linuxu.
- Z minula: drobná čísla v `Rider.remoteTick` a `Rider.handPosition`, interní konstanty `Effects.js`.

### 2026-10-04: odznaky na Solaně (větev `feat/solana-badges`, SolanaCZE Build Station)

**Výsledek:** build ✅, unit testy 60/60 a 71/71 ✅, lint ✅, review ✅ (jen `src/texts/*.js` nad 600 řádků: data),
typy `shared` a `server` ✅, E2E 12/12 proti mockům i serveru ✅, integrační checklist 8/8 ✅.

**Změny:**
- Odznaky (`BADGE_IDS`, `shared/fixtures/badges.json`): získané dobrým rozhodnutím podle událostí busu serveru
  (`outcome:settled`, `scenario:finished`, `taxes:paid`, `business:started`, `auction:won`, `challenge:completed`,
  `match:won`), stejná pravidla v mocích (`shared/src/badges.js`). Kontrakt: `GET /badges`, `POST /badges/claim`,
  `badge:updated`, notifikace `BADGE`.
- Server: `modules/badges` (tabulka `badges`, migrace `003_badges.sql`), worker mintů po `badges.mintEverySec`,
  `chain/` (Token-2022 `NonTransferable` s metadaty, custodial adresy z tajemství, `chain:setup`), metadata pro
  peněženky `/badges/meta/:id.json|svg`. Bez blockchainu odznaky čekají (`PENDING`).
- Hra: aplikace Odznaky v telefonu (stav, odkaz na Solana Explorer, kopie do peněženky rodiče), toast odznaku.
- Nový scam `inbox-airdrop` (vykradač peněženek, obnovovací fráze) a `detectRealData` hlásí obnovovací frázi
  (`SEED_PHRASE`).
- `server/package.json`: `@solana/web3.js`, `@solana/spl-token(-metadata)`, `@types/ws@8` (web3.js by vytáhl staré
  typy), `allowScripts` pro `better-sqlite3` (npm 12 blokuje instalační skripty).

**Otevřené:**
- Mint na skutečném Solana devnetu není ověřený a ověřovat se nebude (rozhodnutí 4. 10.): faucet devnetu chce
  veřejný GitHub účet s aktivitou. Celý tok ukazuje ukázkový blockchain (`SOLANA_SAMPLE=1`, viz další záznam).

### 2026-10-04: ověření odznaků bez serveru a příběh transakce (větev `feat/solana-verify`)

**Výsledek:** build ✅, unit testy 61/61 a 75/75 ✅, lint ✅, review ✅ (jen `src/texts/*.js` nad 600 řádků: data),
typy `shared` a `server` ✅, E2E 12/12 proti mockům i serveru ✅ (server na ukázkovém blockchainu), integrační
checklist 8/8 ✅.

**Změny:**
- Stránka `/verify` pro rodiče a učitele: odznaky adresy přímo z RPC Solany v prohlížeči, pravost podle klíče
  vydavatele, `NonTransferable` a držení (`shared/src/solanaRead.js`, sdílené se serverem i mocky).
- `GET /api/badges/:badgeId/transaction` a v telefonu příběh transakce odznaku (kdo platil, poplatek, slot, kroky,
  podpis, lekce o nevratnosti). `BadgeBook.verifyUrl`, odkaz „Ověřit na Solaně“ s adresou odznaků.
- Ukázkový blockchain `SOLANA_SAMPLE=1` (`server/chain/sample.js`, `shared/fixtures/solanaSample.json`) pro demo bez
  peněz na devnetu a pro e2e; stránka má banner UKÁZKOVÁ DATA. DevPanel mocků: „Vyrazit ukázkový odznak“.
- Opravené dva nestabilní testy arény (`server/realtime/arena.test.js`): snapshot z doby před zápasem a jezdec, který
  letí dál mezi zprávou o odchodu a jejím zpracováním.

**Otevřené:**
- Nic na skutečné síti: stránka `/verify` proti skutečnému RPC devnetu a `getParsedTransaction` jsou ověřené jen
  na připravených odpovědích ve stejném tvaru.

### 2026-10-04: ověření odznaků srozumitelněji (větev `fix/badge-verify-ux`, hlášení uživatele)

**Výsledek:** build ✅, unit testy 61/61 a 76/76 ✅, lint ✅, review ✅, typy `shared` a `server` ✅, E2E 12/12 proti
mockům i serveru ✅, integrační checklist 8/8 ✅.

**Změny:**
- Telefon ukazuje celou adresu odznaků (dá se označit a zkopírovat), ne zkrácenou.
- `/verify` bere i ID transakce (`isSolanaSignature`, `transactionRequest`, `mintedTo`): ověří adresu, na kterou
  transakce odznak vyrazila. Na nesmysl odpoví, že to není adresa ani ID transakce.
- Ukázkový blockchain (`BadgeBook.sample`, mocky i `SOLANA_SAMPLE=1`): místo odkazů do Exploreru, který ukázková
  ID nezná, je poznámka „Ukázka: na skutečné Solaně není“; totéž na stránce `/verify`.

**Otevřené:**
- `src/test/serverModules.test.js` „a bot match runs headless and both teams score“ občas spadne: náhodný zápas botů,
  kde jeden tým nedá gól. Nesouvisí s odznaky, starší nestabilita.

### 2026-10-04: `/verify` kontroluje jen to, na co se člověk ptá (větev `fix/verify-only-asked`, hlášení uživatele)

**Výsledek:** build ✅, unit testy 61/61 a 76/76 ✅, lint ✅, review ✅, typy ✅, E2E 12/12 proti mockům i serveru ✅,
integrační checklist 8/8 ✅ (třikrát po sobě).

**Změny:**
- Adresa: stránka ukáže jen pravé odznaky Voxel Polo, ostatní tokeny na adrese vynechá (dřív je vypsala jako nepravé, což
  vedle pravého odznaku působilo divně). ID transakce: jen ten jeden odznak, který vyrazila (`mintedBadge`).
- Z ukázkových dat (`solanaSample.json`) zmizel podstrčený cizí token FREESOL; cizího vydavatele hlídá unit test.
- Integrační test: čeká, až HUD po omezení za daně překreslí boost (občas ho kontroloval o snímek dřív).
- Ukázkový blockchain (`server/chain/sample.js`) odpovídá podle vyražených odznaků v databázi: vlastní mint pro každý
  odznak, vlastní adresa pro každého hráče, vlastní transakce pro každý mint. Dřív měl všechno jedno, takže `/verify`
  ukázal jen první odznak a druhý měl transakci prvního (hlášení uživatele). Test na serveru i v E2E: odznak, ověření,
  další odznak, ověření obou.


### 2026-10-05: pošta chodí po jedné (větev `feat/inbox-drip`, hlášení uživatele)

**Výsledek:** build ✅, unit testy 62/62 a 77/77 ✅, lint ✅, review ✅ (jen rada: `src/texts/*.js` přes 600 řádků),
typy `shared` a `server` ✅, E2E 12/12 proti mockům i serveru ✅, integrační checklist 8/8 ✅.

**Změny:**
- Nový hráč už nedostane 7 zpráv najednou. Zprávy chodí po jedné, jen online hráčům, po náhodné pauze
  (`inbox.firstAfterSec`, `dripSec`; mocky `mock.inbox`). Dokud čeká `INBOX_MAX_OPEN` nevyřízených (shared), další
  nepřijde a Pošta to hráči řekne. Pořadí: `inbox.first`, pak zbytek obsahu; bankovní podvod je ve frontě (mocky:
  `mock.inbox.scamAt`, zmizel samostatný časovač `scam.after`).
- Výběr další zprávy je jedna funkce (`nextTemplate` v `server/modules/inbox/service.js`, `deliverNext` v mockách),
  připravená na pozdější rozšíření podvodů o typy a varianty.
- Aplikace „Zprávy“ je teď „Pošta“ (EN „Mail“): má e-maily, SMS, reklamy i videa; Chat je rozhovor s NPC.
- Testy a E2E si poštu naplní najednou (`fillInbox` v `server/test/helpers.js`, DevPanel / `online.dev.fillInbox`).
- `minutesAgo` z fixtures zmizelo (zprávy se už nepředdatovávají), stav mocků má verzi 3.

### 2026-10-05: pestřejší pošta (větev `feat/inbox-variety`, přání uživatele)

**Výsledek:** build ✅, unit testy 65/65 a 79/79 ✅ (server pětkrát po sobě), lint ✅, review ✅ (jen rada:
`src/texts/*.js` přes 600 řádků), typy `shared` a `server` ✅, E2E 12/12 proti mockům i serveru ✅, integrační
checklist 8/8 ✅.

**Změny:**
- `shared/fixtures/inbox.json` má 26 typů zpráv (13 podvodů, 13 pravých), každý se 4 variantami (104 zpráv, cs i en).
  Výsledky patří typu, varianta mění odesílatele, předmět a text. Zprávy jen ze serveru (`server/content/inbox.json`)
  se přesunuly do fixtures, takže je mají i mocky.
- Náhodná čísla zprávy (`vars`: poplatky, výhry, lhůty, čísla zásilek) se hodí při doručení, ukládají se se zprávou
  (migrace `004_inbox_vars.sql`, ve mockách na zprávě) a výsledek počítá s nimi (`"coinsDelta": "-fee"`).
- Výběr další zprávy je jedna funkce pro server i mocky (`shared/src/inboxPick.js`): vlastní mix každého hráče (na
  serveru seed z id hráče), podvody a pravé zprávy půl na půl, typ nikdy dvakrát po sobě, varianta znovu až po všech.
  Scénáře s chatem přijdou jako n-tá zpráva (`inbox.openings`).
- Nahlásit všechno se už nevyplácí: některé pravé zprávy odmění správnou akci (brigáda, pojistka, ověřená sbírka)
  a nahlášená pravá faktura nebo výzva úřadu stojí penále.
- Loader hlídá jazyky variant, známé `{proměnné}`, rozsahy a aspoň `content.inboxMinVariants` variant.
- Nové lekce podvodů (`money-mule`, `verify-charity`) se počítají do odznaku Scam Spotter. Popisek deepfake videa je
  neutrální, sedí ke všem variantám.

### 2026-10-05: výsledek nahlášení bankovního podvodu (větev `fix/bank-scam-report-text`, hlášení uživatele)

**Výsledek:** build ✅, unit testy 65/65 a 79/79 ✅, lint ✅.

**Změny:**
- Výsledek `reported` scénáře `bank-scam` vede ke stejnému konci z Pošty (hráč viděl jen úvodní zprávu), z první
  repliky chatu i po vágních odpovědích. Text tvrdil „vágní odpovědi a žádost o údaje z karty“, i když je hráč, který
  nahlásil hned v Poště, neviděl. Teď jmenuje znaky, které má už úvodní zpráva, a říká, co by v chatu přišlo dál.

### 2026-10-05: ignorovat informační zprávu je dobrá volba (větev `fix/info-message-verdicts`, hlášení uživatele)

**Výsledek:** build ✅, unit testy 65/65 a 80/80 ✅, lint ✅.

**Změny:**
- Poděkování banky po nahlášení (`bank-scam` follow-up `bankThanks`) a připomínka daňového úřadu (`inbox-tax-reminder`)
  nic nežádají, ignorovat je správně. Výsledek měl verdikt NEUTRAL („Hmm, šlo to i líp“), teď GOOD.
- Test obsahu: každá pravá zpráva (typ pošty i follow-up scénáře) má aspoň jednu akci s verdiktem GOOD.

### 2026-10-05: „null“ v Odznacích (větev `fix/badges-null`, hlášení uživatele)

**Výsledek:** build ✅, unit testy 65/65 ✅, lint ✅, E2E 12/12 proti mockům i serveru ✅.

**Změny:**
- Bez odznaku Odznaky ukazovaly nahoře a dole text „null“: řádek s adresou a formulář pro převod jsou do prvního
  odznaku `null` a `replaceChildren` je vypsal jako text. Teď se prázdné části vynechají (`.filter(Boolean)` jako
  v Úkolech). E2E `badgeEarned` to hlídá: před prvním odznakem nic nečte „null“ (na starém kódu selže).

### 2026-12-02: v9 hra na prvním místě (větev `refactor/game-first`, docs/CLAUDE.md v9)

**Výsledek:** build ✅, unit testy hry i serveru 40/40 ✅, lint ✅, review ✅, E2E 7/7 z disku ✅ a 2/2 proti serveru ✅
(LAN se dvěma stránkami, ONLINE rychlý zápas), WebGL snímky všech arén ve dne i v noci a letu nad oběma městy ✅,
`npm run balance` (24 zápasů na díl, 4 minuty): každý díl v šumu sériového proti sériovému (7 až 16 výher z 24).

**Změny:**
- Otevřený svět je pryč (tag `v8-open-world`): ekonomika, telefon, pošta a podvody, daně, obchody, aukce, výzvy,
  odznaky, chůze a parkování ve městě, mocky, `shared/`, Fastify, SQLite a účty.
- Server je jen `node:http` a `ws` (`server/app.js`): LAN lobby (`LanRoom`), ONLINE rychlé zápasy podle arény
  (`QuickMatch`), společný `MatchRun` a `roster`. Bez databáze: kdo letí, říká `hello`.
- Menu s režimy SOLO, LAN, ONLINE a Garáž (`ui/menu/`), konec zápasu podle režimu, `Game` po částech `match.js` a
  `net.js`.
- Garáž: skiny a díly (`src/config/garage.js`, `rules/gear.js`), násobiče v letu, driftu, boostu a srážkách, díly
  botů podle obtížnosti, náhled skútru, `npm run balance`, díly a skiny po drátě až do `Mirror`.
- Volný let nad Římem a Krakovem po zápase, bez kompasu a značek zápasu.
- Testy: nové e2e scénáře a `server/test/protocol.test.js`. Scénář klávesnice našel ztracený fokus po návratu do
  menu na stránku režimu (opraveno v `Menus.show`).

**Otevřené:**
- Ručně: LAN na dvou skutečných počítačích, touchpad na Linuxu, přepnutí cs/en v celé hře.
- `src/test/serverModules.test.js` „a bot match runs headless and both teams score“ dál občas spadne (náhodný zápas
  botů, kde jeden tým nedá gól).
- Tagy `v7-sport` a `v8-open-world` jsou jen lokálně. Push a merge do `main` čekají na pokyn.

### 2026-12-03: v10 pocit ze hry: Warden, zásahy, turbo, tajný let, garáž po krocích (větev `feat/game-feel`, přání uživatele)

**Výsledek:** build ✅ (`dist/` beze změny proti commitu), unit testy hry i serveru 53/53 ✅, lint ✅, review ✅, E2E 8/8 z
disku ✅ a 2/2 proti serveru ✅. `npm run balance` (24 zápasů na díl, 4 minuty): díly 7 až 17 výher z 24, jen
`wings.fins` 21 z 24. Při kontrole na 48 zápasech fins 27 ze 48, sériový proti sériovému 21 ze 48: v šumu. Tempo
zápasu botů (sériový proti sériovému, 4 minuty): 7,8 gólu místo 6,3, 13,7 zákroku místo 15.

**Změny:**
- Turbo z triků: únava (`tricks.fatigue`), nic ve vznášení (`tricks.minSpeed`), delší cooldown sudu. Sudy dokola
  dřív daly asi +0,58 boostu za sekundu proti spotřebě 0,3.
- Barrel roll uhýbá jen prvních `dodge` sekund (`rider.dodging`), dřív byl jezdec 83 % času nezasažitelný.
- Zásahy: střela nebo výpad, který dopadne, roztočí (`spinOut`, `rider:spin`, Warden jen `spinShare`) a vždy vyrazí
  Comet. Lehký náraz míč nevyrazí (`knockDv` 7 → 11). HUD, zvuky a kamera potvrdí zásah oběma stranám, úhyb
  (`missile:dodged`) a blok (`shield:block` s `by`) se taky ukážou.
- Opravy: gól už nezruší psaní slova majáku (`interrupt({ keepBeacon })`). Server natáčí jezdce lidí
  (`MatchHost.applyState` volá `orient`), dřív zásah a náraz online počítaly se směrem z výkopu. Bot Warden už
  nepálí zákrok na „úhyb“ klávesou, která je pro něj zákrok.
- Warden: úkrok a zákroky podél brány (`goalFrame`, `rider.side`), delší a rychlejší zákrok s dojezdem (`carry`),
  buffer kláves triků (`controls.trickBuffer`), kruh střely pro hráče v bráně (`rules/shots.js`,
  `render/ShotMarker.js`). Boti bez bonusu k dosahu (`catchBonus` a `wardenReach` pryč), `catchRadius` 3 → 2,6,
  `saveError` 5 / 3 / 2. Chycený míč do ruky doletí (`animation.catchPull`).
- Let nad městem je tajný kód `ui.flyCode` na konci zápasu, tlačítko a jeho text jsou pryč.
- Garáž po krocích (lak, motor, trup, křídla, souhrn) s obrázky skútru na dlaždicích, staty dopředu při najetí,
  Esc o krok zpět, šipky. Obrázky kreslí stejný WebGL jako náhled (`ScooterPreview.thumbnail`).
- Testy: `tricks.test.js`, `warden.test.js`, nové případy v `hits.test.js` a `protocol.test.js`, e2e
  `beaconSurvivesGoal`, tajný kód v `flyAround` a `soloMatch`, garáž po krocích v `garagePersists`.

**Otevřené:**
- Ručně: pocit ze zákroků a kruhu střely s myší, roztočení a zásahy v LAN na dvou počítačích.
- Tempo zápasu je o čtvrtinu rychlejší (poctivý dosah brankáře). Kdyby zápasy byly moc krátké, ladí se
  `roles.warden.catchRadius` a `ai.levels.*.saveError`.

### 2026-12-03: v11 voxelová grafika: detailní jezdci a skútry, záře, stíny, efekty (větev `game-only`, dřív `feat/game-feel`, přání uživatele)

**Výsledek:** build ✅, unit testy 53/53 ✅, lint ✅, review ✅ (žádné nepoužité soubory ani exporty, nic nad 600
řádků), E2E 8/8 z disku ✅. `test:e2e:server` a `balance` se nespouštěly: síť, server ani pravidla se neměnily.
Ve hře v headless Chromiu (kvalita `high`, 1280 × 800) Louka v poledne ~61 fps, Koloseum v noci ~49 fps.

**Změny:**
- Modely jsou data: `src/config/models.js` (`voxels`, `rider`, `scooter`, `ballModels`) popisuje tvary (kvádr, koule,
  válec, profil) a `render/voxels.js` z nich staví kostičky se stínováním rohů a svítícími kostičkami. Jezdec má
  kostru z configu a výbavu podle role, skútr řídítka a kormidlo, která se natáčí v zatáčce, plameny z kostiček.
  Díly garáže mají `look` ve stejném formátu. Skútr se staví ~15 ms a má ~17 tisíc trojúhelníků.
- Vykreslení: stíny od slunce kolem kamery, záře (bloom) přes HDR, vyhlazení hran (MSAA) a barevné ladění
  (`render/PostFX.js`, `graphics` v `look.js`, `shadows` / `bloom` / `msaa` v `quality.levels`).
- Aréna: voda se shaderem (`render/water.js`), tráva, neonové brány s běžícími LED, které po gólu slaví, svítící lampy.
- Efekty (`src/config/effects.js`, `render/Effects.js`, `render/Trails.js`): svítící částice, trosky, konfety,
  rázové vlny, ohňostroj, záblesk světla, světelné stopy za tryskami a Kometou. Všechno z poolů postavených při startu.
- Prohlížeč modelů `viewer.html` a kořenový `CLAUDE.md`: kde se co mění, formát tvarů, recepty a pravidla
  jednoduchého kódu. README (body 2, 4, 6, 9, 13) a `docs/CLAUDE.md` na něj odkazují.
- Stopy uvolní geometrii a materiál starých pásků, když se staví nový zápas.

**Otevřené:**
- Ručně: výkon na slabém notebooku (kvalita `low` a `auto`), pocit ze záře a stínů na skutečné grafice.
- Shader vody má frekvence vln v kódu jako recept vzoru (jako datová tabulka); laditelné jsou `pitch.water`
  `pixel`, `scale`, `speed`, `glint`, `opacity`.

### 2026-12-03: plynulá hra i na slabší grafice, v LAN a ONLINE (větev `perf-smooth-play`, hlášení uživatele: `ultra` se na Intel i7 seká)

**Výsledek:** build ✅, unit testy 53/53 ✅, lint ✅, review ✅ (žádné nepoužité soubory ani exporty, nic nad 600 řádků), E2E
8/8 z disku ✅ a 2/2 proti serveru ✅, snímky všech arén ve dne i v noci ✅. Hledání výpisů a nedodělků čisté (jen
výpis startu serveru v `server/lan.mjs` a pixely ikon v `ui/icons.js`). `npm run balance` se nespouštěl: let, díly ani
boti se neměnily. E2E běžely s nainstalovaným Chromiem jiné revize, revizi Playwrightu stáhne `npx playwright install`.

Měřeno na Apple M5 v headless Chromiu (`ultra`, snímek dokončený na GPU): zápas 4,0 → 2,3 ms na displeji 1×, 8,9 →
3,6 ms na Retině, 1,9 → 0,52 milionu trojúhelníků. Za 90 s zápasu 0 kompilací shaderů (dřív 5), přepnutí kvality
0 (dřív až 26). Při kolísání sítě 0–40 ms je cukání jezdců serveru 20× menší (p95 zrychlení 32,7 → 1,5 m/s za snímek),
bez kolísání beze změny.

**Změny:**
- Krajina kolem arény s městem je ve `world.outside`. `world/city/Sight.js` z výšek domů, stromů a země spočítá, pod
  kterou výškou ji zdi arény celou schovají, a tam se nekreslí (0 změněných pixelů v ~27 tisících pohledech). Zápas a
  menu kreslí lehčí zem (`detail.ground`: kolem arény stejně jemná, dál řidší) a žádné detaily domů. Plná zem a
  detaily jen při volném letu, kdy se krajina kreslí vždy.
- Shadery se kompilují při stavbě světa (`Renderer.warm`, i se stíny přepnutými pro `auto` a s průhlednými branami
  `Goals.whileSeeThrough`). Každá kvalita kreslí přes PostFX, reklamy mají textury předem, detaily měst stejný shader
  jako město. Volný let kompiluje jen při přechodu (staví se nový svět), za letu nic.
- MSAA jen do `quality.msaaUntil` pixelů na CSS pixel a jen v bufferu scény (druhý buffer PostFX ho nepotřebuje).
- Vzdálení jezdci z 2× větších kostiček (`voxels.far`, `RiderView.setFar`), od vzdálenosti, kde vypadají stejně.
- Síť: server dává do `snap` svůj čas `st`. `Mirror` z něj odhadne hodiny serveru (`NET.clockWindow`) a podle nich
  interpoluje jezdce i stáří míče, ne podle příchodu zprávy. Starší server bez `st` funguje postaru.
- `Terrain` po částech (`build`, `mesh`, `buildLake`), `gradedGrid` ve `world/geometry.js`.
- Z kontroly: výška a rozpětí stromů pro `Sight` se počítají z tvaru koruny (byla to opsaná čísla); při volném letu
  `Sight` krajinu neschovává, protože komíny a cimbuří detailů jsou vyšší než domy, se kterými počítá.

**Viditelné změny:** v zápase nejsou okna, okenice a další detaily domů (dohodnuto s uživatelem); `low` má barevné
ladění jako ostatní úrovně; na Retině je vyhlazování hran (MSAA) vypnuté.

**Otevřené:**
- Ručně: výkon na Intel i7 na `ultra` (měřeno jen na M5), LAN a ONLINE přes skutečnou síť.

### 2026-12-03: Voxel Polo: nový název, SOLO na GitHub Pages, README pro návštěvníky (větev `feat/voxel-polo-web`, přání uživatele)

**Výsledek:** build ✅, unit testy 56/56 ✅ (nový `source.test.js`), lint ✅, review ✅ (žádné nepoužité soubory ani
exporty, nic nad 600 řádků), E2E 8/8 z disku ✅ a 2/2 proti serveru ✅ (meta tag `voxel-polo-lan`, LAN i ONLINE). Stránka
servírovaná jako na webu (`http://voxel.localhost`, mimo `devHosts`): druh `web`, LAN a ONLINE zašedlé s „Coming soon“,
žádný websocket, žádné chyby, SOLO zápas ve všech třech arénách a let nad Římem i Krakovem běží. Starý název nikde (`grep`). Let,
díly ani boti se neměnili, `npm run balance` se nespouštěl.

**Změny:**
- Přejmenování všude: balíček, titulky, logo menu (`meta.title: 'VOXEL POLO'`, v úzkém menu se zalomí na dva řádky),
  texty, server a meta tag `voxel-polo-lan`, build `dist/voxel-polo.html`, klíč nastavení `voxel-polo.settings.v1`
  (uložené volby začnou jednou od nuly, hra ještě nikde veřejně neběžela), globál `window.voxelPolo`, testy, všechna
  dokumentace i archiv `docs/history/`.
- `net/source.js`: nový druh `web` (http(s) stránka mimo server a mimo `devHosts`) se připojí na
  `server.publicOrigin`; dokud je `null`, hraje jen SOLO a menu píše `menu.webOff`. Dřív se každá http(s) stránka
  bez meta tagu chovala jako vývojová a zkoušela `localhost:8080` (týkalo se i publikovaného artefaktu).
- `.github/workflows/pages.yml`: push do `main` → `npm ci`, `npm test`, `npm run build`, nasazení na GitHub Pages
  (`index.html` = `dist/voxel-polo.html`, `og.jpg` pro náhled odkazu). Žádná zvláštní větev.
- README je anglické představení hry (obrázky z `npm run shots` v angličtině v `docs/images/`, tlačítko Hrát, role,
  ovládání, režimy, rychlý start, diagram v Mermaid). Celá dosavadní příručka je beze ztráty v `docs/GUIDE.md` se
  stejným číslováním bodů; odkazy v `CLAUDE.md`, `docs/CLAUDE.md` a v tomto checklistu na ni ukazují.

**Otevřené:**
- Jednorázově na GitHubu: Settings → Pages → Source: GitHub Actions (repo musí být veřejné). Pak ověřit první běh
  workflow a stránku <https://simcak.github.io/Voxel-Polo/>.
- ONLINE z webu: nasadit `server/` na hosting s WebSockety (`lan.enabled: false`) a jeho adresu dát do
  `server.publicOrigin`.

### 2026-12-03: bez archivu `docs/history/` (větev `feat/voxel-polo-web`, přání uživatele)

**Výsledek:** unit testy 56/56 ✅, lint ✅, review ✅. Kód beze změny (jen komentář v `serverModules.test.js`).

**Změny:**

- Archiv zadání `docs/history/` uživatel smazal. Odkazy na něj a na `docs/CLAUDE.md` v README, `docs/GUIDE.md` a v
  živých částech checklistu jsou pryč; starší záznamy historie kontrol zůstávají, jak byly.

### 2026-12-04: zásahy, animace, nastavení, jazyk, výkon, brány, diváci (větve `fix/performance` → `feat/goals-crowd`, přání uživatele)

**Výsledek:** unit testy 62/62 ✅, lint ✅, review ✅, `test:e2e` 12/12 ✅ (nové: `settingsPage`,
`languageWithoutReload`, `secretFromSolo`, `climbBack`), `test:e2e:server` 2/2 ✅, `npm run balance` v šumu (sériový
proti sériovému −1,0 až +7,8 gólu rozdílu, díly −8,6 až +9,6).

**Výkon** (`npm run perf`, MacBook s Apple GPU, Chromium s ANGLE/Metal, 1280×800): snímky drží obnovovací frekvenci
displeje (120), CPU kolem 2 ms na snímek, takže rozhodují trojúhelníky, volání a přenosy. Menu (kamera kolem arény,
stabilní záběr), trojúhelníky před → po:

| aréna | low | ultra |
|---|---|---|
| Louka | 187k → 186k | 213k → 264k (diváci s rukama) |
| Koloseum | 863k → 604k | 933k → 1006k |
| Krakov | 527k → 385k | 615k → 714k |

Navíc bez čísla v tabulce: `low` kreslí bez PostFX (bez HalfFloat bufferu a dvou průchodů přes pixely), diváci
neposílají ~1 MB matic za snímek (animace ve vertex shaderu), stopy, částice a kostičky nic nenahrávají, když se nic
nehýbe, HUD a jmenovky nečtou layout každý snímek, auto kvalita začne na integrované grafice na `low`.

**Změny:**
- Zásah střelou: napůl shozený (`stagger`), šplhání psaním, druhý nebo silný zásah shodí i se skútrem (`knock`);
  nápisy SHOZEN a NABÍJENÍ PŘERUŠENO. Protokol nese `stagger` a bit `tumbling` (`server/README.md`).
- Animace: visení a šplhání, pád se skútrem, vstávání přes klek, běh, nasedání z boku (`riderPoses.js`,
  `animation.*`).
- Nastavení v kartách (stránka menu a pauza), tmavý motiv i pro menu, angličtina výchozí, jazyk bez reloadu, iddqd i
  ze SOLO, ostrá minimapa.
- Brány v barvách týmů s vlajkami, čára brankoviště v barvě týmu; diváci s rukama a vlasy, mexická vlna, sledují
  Kometu.

**Otevřené:**
- Ověřit na skutečném slabém notebooku (`?perf`): stroj s Apple GPU frekvenci neomezí, rozhoduje integrovaná grafika.
- Jména botů v zápase serveru zůstávají v jazyce serveru (server jména nepřekládá).

