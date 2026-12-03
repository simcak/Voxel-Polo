jakekoliv mozne upravy chceme mit moznost upravovat pres `config.js`. velikosti, pravidla, rychlosti, obtiznost, ovladani, barvy, texty. vsechno co je v configu je jenom jedna hodnota a neni to magicke cislo v kodu.

zadne spaghetti, zadne magicke cisla, zadne hardkodovane hodnoty.

strucnost, spravnost a efektivita je priorita.

pred kazdym merge a po vetsi zmene kontroluj podle `docs/REVIEW_CHECKLIST.md` a vysledek zapis do jeho historie.

detailni informace o projektu jsou v `docs/history/vX_MASTER_PROMPT.md`, kde nejvetsi X je cislo verze promptu.

# CLAUDE.md — MASTER PROMPT v9: hra na prvním místě

> Soubor je `docs/CLAUDE.md` a čte se jako první. Navazuje na `docs/history/v7_MASTER_PROMPT.md` (sport, jak vznikl)
> a `docs/GUIDE.md` (spuštění, ovládání, mapa configu). `README.md` je anglické představení hry pro návštěvníky.
> **Fáze 9:** Voxel Polo je zase hra a nic jiného. Otevřený svět fáze 8 (ekonomika, telefon, podvody, daně, obchod,
> výzvy, odznaky, sdílené město) je pryč. Zůstává ve stavu tagu `v8-open-world` a v `docs/history/v8_*`.
> Cíl: dotažená, zábavná arkádová létací hra ve stylu Mario Kartu na skútrech s tryskami. Jádrem je sport
> Voxel Polo 6 na 6. Hraje se SOLO (v prohlížeči s boty), v LAN a ONLINE na různých mapách, se skiny a vybavením.
> Let nad starým Římem a Krakovem je jen skrytý easter egg po zápase (tajný kód), bez herní logiky.

---

## 0. Co máme

| Co | Kde |
|---|---|
| Hra v prohlížeči: three.js, ES moduly, esbuild, žádný framework | `src/`, `index.html`, `styles/`, `dev.mjs` (`:5173`), `build.mjs` → `dist/voxel-polo.html` (jeden soubor, hraje i offline) |
| Jediný zdroj laditelných hodnot | `src/config.js` (skládá `CONFIG` z `src/config/*.js`), texty cs/en v `src/texts/` položené přes něj; `server/config.js` pro server |
| Simulace bez grafiky, stejná pravidla pro hráče i boty | `core/Simulation.js`, event bus `core/events.js`. Běží v prohlížeči i v Node |
| Server LAN a ONLINE | `server/`: `node:http` a `ws` na jednom portu, bez databáze a účtů (`server/README.md`) |
| Kontroly | `npm test` (`node --test`), `npm run lint` (ESLint), `npm run review`, e2e v Playwrightu, `npm run balance` |
| SOLO na webu | `.github/workflows/pages.yml`: push do `main` → testy, build, GitHub Pages (<https://simcak.github.io/Voxel-Polo/>) |
| Grafika: voxelové modely jako data, efekty, záře, stíny, prohlížeč modelů | [`CLAUDE.md`](../CLAUDE.md) v kořeni repa, `src/config/models.js`, `src/config/effects.js`, `viewer.html` |

## 1. Hra

- **Zápas** 6 na 6 (`lineup`: 3 útočníci, Warden, 2 střelci). Comet do soupeřovy brány `<=>`, body podle zóny
  (`pitch.zones`), hraje se do `match.targetScore` (70). Brankoviště s vodou, faul na Wardena, lavička a trestné
  střílení. Střelci nabíjejí naváděné střely psaním na majácích. Výpad, drift s mini-turbem, triky, raketový start,
  psané přihrávky a střely. Podrobně v `docs/GUIDE.md` bod 7.
- **Zásahy jsou cítit** (`missiles.hit`, `physics.ram`): střela nebo výpad, který dopadne, soupeře roztočí (`spinOut`,
  `rider:spin`, Warden jen `spinShare`) a vždy mu vyrazí Comet. Lehký náraz míč nevyrazí (`physics.knockDv`). Kdo
  zasáhl, má značku na zaměřovači, nápis, zvuk a cuknutí kamery; kdo byl zasažen, červený záblesk a otřes. Úhyb
  (`missile:dodged`) a blok chráněného Wardena (`shield:block`) se ukážou obou stranám.
- **Boost z triků** (`tricks.fatigue`, `minSpeed`): každý další trik po sobě dá méně, ve vznášení nic. Barrel roll
  uhýbá jen prvních `dodge` sekund (`rider.dodging`).
- **Warden** (`roles.warden.goalFrame`, `rider.side`): úkrok a zákroky jdou podél brány na stranu obrazovky, zákrok je
  dlouhý a dojede (`carry`), trik zmáčknutý předem počká (`controls.trickBuffer`). Hráč v bráně vidí, kam letí střela
  (`rules/shots.js` → `render/ShotMarker.js`). Boti chytají stejným dosahem jako hráč (žádný bonus), chybují o
  `saveError`.
- **Arény** (`CONFIG.arenas`): Louka (`meadow`), Koloseum uprostřed antického Říma (`colosseum`), Tauron Arena u
  renesančního Krakova (`krakow`). Hřiště je všude stejné, aréna je všechno kolem. Každá má pevný ONLINE zápas
  (`arenas.*.match`, čte ho `arenaMatch`).
- **Volby zápasu:** čtyři týmy (`teams`), pět velikostí hřiště (`pitch.sizes`), tři obtížnosti botů (`ai.levels`),
  denní doba (`daylight.modes`).

## 2. Režimy a tok stránky

`Game.ui` je `menu | playing | paused | over`, `Game.mode` (co se hrálo naposled) je `solo | lan | online`.

- **Menu** (`ui/Menus.js`, stránky v `ui/menu/`): domovská stránka s režimy SOLO, LAN, ONLINE a Garáž, nastavení
  (`SettingsPanel`) a Jak hrát. Za menu hrají boti zápas podle voleb SOLO (`startDemo`). Esc na stránce režimu vrací
  domů a menu jde celé ovládat klávesnicí.
- **SOLO** (`startSolo`): tým, soupeř, role, boti, aréna, hřiště a Hrát. Celý zápas běží ve stránce.
- **LAN** (`joinLobby`): jedna lobby na server. První je hostitel a jeho volby SOLO (a denní doba) jsou volby lobby.
  Místa se berou kliknutím na bota, hostitel spustí zápas. Pozdní příchod převezme bota, odchod ho vrátí botovi a po
  zápase jsou všichni zpět v lobby.
- **ONLINE** (`quickJoin`): rychlý zápas arény a role. Sestava podle arény, odpočet (`quick.startDelaySec`), který se
  zkrátí na `readyDelaySec`, když jsou všichni připravení nebo je plno. Volná místa hrají boti, pozdní příchod
  převezme bota.
- **Konec zápasu** (`finish`, `ui/menu/end.js`):
  - Hrát znovu: SOLO nový zápas, LAN Zpět do lobby, ONLINE další sestava;
  - Změnit tým nebo roli (ONLINE: Změnit arénu, LAN ho nemá, místo se mění v lobby);
  - tajný kód `ui.flyCode` napsaný na této obrazovce spustí let nad městem (jen aréna s `roam`). Nikde se neukazuje.
- **Pauza** (Esc): pokračovat, nastavení, průvodce rolí a Do menu. V zápase serveru Do menu jezdce předá botovi
  (`leaveNetMatch`). Zápas serveru během pauzy běží dál, SOLO stojí.
- **Bez serveru** (`dist/voxel-polo.html` z disku, artefakt, GitHub Pages) jsou LAN a ONLINE zašedlé a vysvětlí proč
  (`net/source.js`: `server` → `offline` → `dev` → `web`). Stránka na webu se připojí na `server.publicOrigin`,
  dokud je `null`, hraje jen SOLO a píše „Brzy“.

## 3. Garáž a vybavení

- **Garáž** v menu jde po krocích jako v Mario Kartu (`ui/menu/garage.js`): lak (skin, `SKIN_IDS`, `DEFAULT` jsou
  barvy týmu), díl do každého slotu (`garage.slots`: motor, trup, křídla) a souhrn. Dlaždice mají obrázek skútru
  s tou volbou, najetí ji ukáže na velkém náhledu a staty dopředu, výběr jde dál, Esc o krok zpět. Všechno je hned
  k dispozici, bez měny a postupu. Volba se ukládá v `settings` (localStorage) a do LAN a ONLINE jde v `hello`.
  Náhled i obrázky dlaždic kreslí `render/ScooterPreview.js` jedním malým `WebGLRenderer` (obrázek do rohu plátna
  a hned ven, `garage.preview.views`); vytvoří se při otevření garáže a uvolní při zavření.
- **Staty** (`garage.stats`): díl je mění o celé pipy, jeden pip násobí stat × (1 ± `perPip`). Součet přes díly se
  ořízne na ±`maxPips`. `rules/gear.js` (`normalizeLoadout`, `pipsOf`, `perfOf`, `botLoadout`) je stejný pro
  stránku i server.

| Stat | Kde působí (`rider.perf`) |
|---|---|
| `speed` | cílová rychlost v `Rider.updateFlight` (volnoběh, plyn, boost) |
| `accel` | zrychlení (brzda beze změny) |
| `handling` | přilnavost, úkrok a stoupání, `drift.carve`, otáčení botů (`AIController`); myš hráče limit otáčení nemá |
| `boost` | spotřeba ÷ a dobíjení × boostu, délka mini-turba a raketového startu |
| `weight` | hmotnost (`mass` = `roleCfg.mass × perf.weight`), odhození nárazem ÷ (`rider/knocks.js`) |

- Násobí se hodnota, kterou už určila role, takže Warden má dál vlastní pohyb. `speedFactor` je zvlášť (AI ho
  přepisuje každý snímek).
- **Pravidlo rovnováhy:** pipy každého dílu dávají součet 0 a jeden díl posune jeden stat nejvýš o `partPips`. Něco
  lepšího vždycky něco stojí. Hlídá to `src/test/gear.test.js`. `npm run balance` hraje zápasy botů s dílem proti
  sériovému skútru. Při zavedení garáže (24 zápasů na díl, 4 minuty) byly všechny díly v šumu sériového proti
  sériovému (7 až 16 výher z 24).
- **Boti** dostávají díly podle obtížnosti (`ai.levels.*.gear`): `stock`, `random`, `preset` (sada role
  `garage.presets`).
- **Drát:** `hello {skinId, gear}` → `server/profile.js` (neznámý skin je `DEFAULT`, díly přes `normalizeLoadout`) →
  `MatchHost` (`setLoadout`) → `start.setup.riders[].gear` a `roster` → `Mirror.setup` a `applyRoster` (přestaví jen
  pohledy, kterým se změnil skútr).
- **Model:** `look` dílu skryje části `scooter.parts` podle `id` (`hide`) a přidá vlastní (`add`). Díly jsou v klíči
  cache geometrie (`createScooter(kit, team, missiles, loadout)`).

## 4. Volný let nad městem (easter egg)

- Spustí ho jen tajný kód `ui.flyCode` (`iddqd`) napsaný na obrazovce konce zápasu v aréně s `roam`
  (`ui/menu/end.js` → `Game.flyAround`). Žádné tlačítko, nápověda ani text ve hře o něm neví. Je to
  `Simulation.setupRoam`: jeden jezdec nad hlavním náměstím, bez botů a bez zápasu, na stejném hřišti, takže se svět
  nestaví znovu.
- Nad městem se létá rychleji (`roam.speed`), boost je nekonečný. HUD ukazuje jen jméno místa (`roam.labelRadius`) a
  mapu města (`ui.cityMap`). **Žádné úkoly, kompas, značky zápasu ani odměny.** Tak to zůstane.
- Let je jen ve stránce. V LAN zůstane místo v lobby (další start hostitele hráče vrátí do zápasu), ONLINE sestava
  skončila se zápasem. Esc otevře pauzu, Do menu vrátí menu na stránku režimu.

## 5. Architektura

- **Simulace** (`core/Simulation.js` a co importuje: `entities/`, `rules/`, `control/` bez DOM, `world/` data) běží
  v prohlížeči i na serveru. `MatchHost` na serveru je rozhodčí: boti, míče, srážky, pravidla a skóre. Svého jezdce
  řídí každý u sebe a server mu posílá, co se mu stalo.
- **`Game`** (`core/Game.js`): stránka, smyčka, kamera, HUD, menu. Části v `core/game/` přidané do prototypu:
  - `match.js`: `soloMatch`, `startSolo`, `startNetMatch`, `detachNet`, `leaveNetMatch`, `finish`, `backToPage`,
    `playAgain`, `changeTeamRole`, `flyAround`;
  - `net.js`: `connectNet` (jedno spojení `net/realtime.js`, otevřené, jen když ho LAN, ONLINE nebo zápas
    potřebuje), `helloPayload`, `rename`, `profileChanged`, lobby (`joinLobby`, `claimPlace`, `startLan`…),
    sestava (`quickJoin`, `quickReady`, `quickLeave`), `matchEnded`. Přání (být v lobby, v sestavě) se po
    znovupřipojení pošlou znovu (`sendWishes`).
- **Zápas serveru na stránce:** `this.sim` je buď `localSim` (SOLO, demo, volný let), nebo `mirror` (`net/Mirror.js`:
  vlastní jezdec hned, ostatní interpolovaně ze snímků, míče předpovídané, události přehrané pro zvuk a HUD).
  `inNetMatch` je `sim === mirror`.
- **Server** (`server/`): `app.js` (stránka na `/` s meta tagem `voxel-polo-lan`, `ws` na `/ws`, hodiny
  `server.tickHz`), `realtime/hub.js` (spojení `{id, ws, profile, room}`, směrování podle `MSG`, limit zpráv),
  `LanRoom.js`, `QuickMatch.js` (`QuickMatches`: otevřená sestava arény nebo nová), `MatchRun.js` (zápas s lidmi:
  `start`, snímky, `roster`, `end`), `MatchHost.js` a `matchLoop.js`. `lan.enabled: false` na veřejném serveru.

## 6. Protokol

Zprávy jsou JSON `{ t, …payload }` a jejich jména jsou `MSG` v `src/net/protocol.js` (nikdy se nepíšou ručně).

| Směr | Zprávy |
|---|---|
| stránka → server | `hello {name, skinId, gear, locale}`; `lan:join`, `lan:claim {slot\|null}`, `lan:options {options}`, `lan:start`, `lan:leave`; `quick:join {arena, role}`, `quick:ready {ready}`, `quick:leave`; v zápase `state {r}`, `cmd {name, payload}`, `leave` |
| server → stránka | `welcome {you, name}`; `lobby`; `quick`; `start {setup, you}`, `snap`, `roster {riders}`, `end {stats}` |

- Server nevěří ničemu: neznámá nebo příliš častá zpráva se zahodí (`realtime.rateSlack`, `otherHz`), mnoho
  zahozených zpráv spojení zavře. Přezdívku čistí `server/profile.js` (`names`, `detectRealData`, blocklist; náhrada
  je `names.fallback` s číslem spojení).
- `server/test/protocol.test.js` hlídá, že `MatchHost.setupMessage` a `Mirror` se shodnou na jezdcích, skinech a
  dílech i po `roster`.

## 7. Pravidla projektu

1. **Config.** Každá laditelná hodnota je v configu svého balíčku: `src/config.js` (skládá `CONFIG` z `src/config/*`)
   pro hru a `server/config.js` pro server. Žádná magická čísla v kódu. Server smí číst `src/config.js`.
2. **Texty.** Texty pro hráče jsou v `src/texts/cs.js` a `src/texts/en.js` se stejnými klíči. Žádný český text
   mimo `src/texts/` (hlídá `src/test/texts.test.js`).
3. **Komentáře** jsou krátké, anglicky a vysvětlují *proč*, ne *co*.
4. **Struktura.** Jeden modul = jedna odpovědnost. Velká třída se dělí na části v podsložce s malým písmenem
   (`src/core/game/`, `src/entities/rider/`, `src/ui/menu/`). Soubory do 600 řádků.
5. **Simulace** (`src/core/Simulation.js` a co importuje) běží v prohlížeči i v Node bez DOM. Stejná pravidla pro
   hráče i boty, i díly garáže.
6. **Vyváženost.** Nový nebo změněný díl má součet pipů 0. Změna dílů, letu nebo botů projde `npm run balance` bez
   dílu, který by vyhrával výrazně častěji.
7. **Žádný otevřený svět.** Nic, co by z volného letu dělalo hru (úkoly, měna, obchody, odemykání), ani nic, co by
   hráče mezi sebou nechalo psát. Jediný text hráče je přezdívka.
8. **Commity** jsou malé, s prefixem `feat(...)`, `fix(...)`, `refactor(...)`, `test`, `docs`, `chore`, `build`.
   `dist/` se builduje a commituje (`build:`).

## 8. Definition of Done

1. Projdou `npm run build`, `npm test`, `npm run lint` a `npm run review`.
2. Změna menu, toku stránky nebo HUD: projde `npm run test:e2e`. Změna sítě nebo serveru: `npm run test:e2e:server`.
   Nový tok má svůj scénář.
3. Změna dílů, letu nebo botů: `npm run balance` v šumu (pravidlo 6).
4. `README.md` (a `server/README.md` u serveru a protokolu) odpovídá skutečnosti.
5. Před merge projde `docs/REVIEW_CHECKLIST.md` a výsledek je zapsaný v jeho historii.

## 9. Další kroky (mimo v9)

- Ladění zábavy: pocit z letu, tempo zápasu, další mapy, skiny a díly.
- Případný závodní režim.
- Soukromé ONLINE místnosti s kódem pro kamarády.
- Kontrola rychlosti jezdce na serveru podle `perfOf` (dnes server věří stavu jezdce ze stránky).
