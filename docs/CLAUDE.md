# Voxel Polo · CLAUDE.md

Arkádová létací hra v prohlížeči: sport 6 na 6 na skútrech s tryskami ve stylu Mario Kartu. three.js, ES moduly,
esbuild, žádný framework. SOLO s boty (i na GitHub Pages), LAN a ONLINE přes vlastní server (`server/`, `ws`).
Platí pro Clauda i pro lidi: kolegové musí kód přečíst a změnit bez vysvětlování.

Další dokumentace: [docs/GUIDE.md](docs/GUIDE.md) (česky: spuštění, ovládání, mapa configu po sekcích, nejčastější
úpravy, který soubor co dělá), [server/README.md](server/README.md) (server a protokol), [README.md](README.md)
(anglické představení hry pro návštěvníky GitHubu), [docs/REVIEW_CHECKLIST.md](docs/REVIEW_CHECKLIST.md) (před merge).

Priorita: stručnost, správnost, efektivita. Žádné spaghetti, magická čísla ani hardkódované hodnoty.

## 1. Pravidla

1. **Všechno laditelné je v configu.** Velikosti, pravidla, rychlosti, obtížnost, ovládání, barvy, časy, jasy i tvary
   modelů: `src/config/*.js` (skládá je `src/config.js`, kód importuje vždy `config.js`), server `server/config.js`.
   Každá hodnota je v configu jednou a v kódu není číslo navíc. Výjimka: datové tabulky (modely, zvukové recepty).
   Server smí číst `src/config.js`, nic z něj nekopíruje.
2. **Nová věc = nová data, ne nový kód.** Než přidáš funkci, zkus, jestli nestačí záznam v configu. API je malé:
   efekty mají pár sloves (`burst`, `ring`, `debris`, `confetti`, `fireworks`, `flash`), modely jednu funkci
   (`createRiderModel`, `createScooter`).
3. **Texty pro hráče** jsou jen v `src/texts/cs.js` a `en.js` se stejnými klíči. Žádná čeština jinde
   (`src/test/texts.test.js`).
4. **Jednoduchý kód.** Jeden soubor = jedna odpovědnost, krátké funkce s jasným jménem, žádné chytré abstrakce,
   továrny továren ani dědičnost, kde stačí funkce. Na začátku souboru pár řádků, co dělá a kde se ladí. Komentáře
   anglicky, krátce, *proč*. Soubory do 600 řádků; velká třída se dělí na části v podsložce s malým písmenem
   (`core/game/`, `entities/rider/`, `ui/menu/`), každá exportuje `<název>Part` a třída je přidá do prototypu.
5. **Simulace běží i na serveru.** `core/Simulation.js` a co importuje (`entities/`, `rules/`, `control/`, data z
   `world/`) jsou bez DOM (`src/test/serverModules.test.js`). Stejná pravidla pro hráče i boty, i díly garáže. Boti
   nemají bonus k dosahu, obtížnost je jen v jejich rozhodování (`ai.levels`). Co počítá server i stránka, je jedna
   funkce v `src/`.
6. **Nic se netvoří během hry.** Meshe, materiály, částice a shadery vzniknou při stavbě zápasu (cache, pooly,
   `Renderer.warm`), smyčka je jen posouvá a barví. Herní smyčka je jedna (`Game.frame`). Co se registruje za zápas
   nebo za otevření stránky menu, se odregistruje (`events.on` vrací odhlášení).
7. **Vyváženost.** Pipy každého dílu garáže dávají součet 0 a jeden díl posune stat nejvýš o `partPips`
   (`src/test/gear.test.js`). Něco lepšího vždycky něco stojí.
8. **Žádný otevřený svět.** Volný let nad městem je skrytý easter egg bez herní logiky: žádné úkoly, kompas, značky,
   měna, obchody, odměny ani odemykání. Hráči si nepíšou: jejich jediný text je přezdívka a ta jde přes
   `server/profile.js` (délka, `detectRealData`, blocklist).
9. **Síť je nedůvěryhodná.** Server zprávu, která neprojde (`MSG`, platné místo, `normalizeLoadout`, limit zpráv),
   zahodí. `JSON.parse` cizích dat je v `try`.
10. **Výkon hlídej čísly.** Velikost kostičky `voxels.size` je kompromis detail/výkon (skútr se staví ~15 ms a má
    ~17 tisíc trojúhelníků). Novou grafiku zkontroluj na kvalitě `low` i `ultra` (`quality.levels`): `npm run perf` a
    v prohlížeči `?perf` (volání, trojúhelníky, čas CPU). Co se hýbe po tisících (diváci), patří do vertex shaderu,
    ne do přenosu bufferů za snímek.

## 2. Příkazy a Definition of Done

```bash
npm run dev                # :5173 hra, :5173/viewer.html prohlížeč modelů; po uložení v src/ se sám přebuildí
npm run build              # dist/voxel-polo.html (jeden soubor, hraje z disku) a dist/artifact.html
npm run lan                # build + server na :8080 (stránka, LAN a ONLINE na /ws); PORT=… jiný port
npm test                   # unit testy hry (src/test/) i serveru (server/test/)
npm run lint               # ESLint celého repa
npm run review             # nepoužívané soubory a exporty (chyba), opakované helpery a dlouhé soubory (rada)
npm run test:e2e           # build z disku v Chromiu: menu, SOLO, klávesnice, garáž, tajný let (E2E_ONLY=a,b)
npm run test:e2e:server    # dvě stránky proti skutečnému serveru: LAN lobby a zápas, ONLINE rychlý zápas
npm run balance            # zápasy botů: každý díl garáže proti sériovému skútru
npm run shots              # screenshoty všech arén ve dne i v noci a letu nad městy (E2E_OUT=složka)
npm run perf               # výkon každé arény na nejnižší a nejvyšší kvalitě (menu i SOLO); ?perf v adrese hry
```

**Hotovo je, když:**
1. projdou `build`, `test`, `lint` a `review`; po změně menu, toku stránky nebo HUD i `test:e2e` (nový tok má svůj
   scénář), po změně sítě nebo serveru `test:e2e:server`, po změně dílů, letu nebo botů `balance` v šumu;
2. `docs/GUIDE.md` (nová sekce configu do mapy v bodě 6), `server/README.md` (server, protokol) a `README.md`
   odpovídají skutečnosti;
3. je projitý `docs/REVIEW_CHECKLIST.md` a výsledek zapsaný do jeho historie;
4. `dist/` je přebuilděný a commitnutý.

**Git:** práce na větvi z `main` (`feat/…`, `fix/…`, `chore/…`). Malé commity s prefixem `feat(…):`, `fix(…):`,
`refactor(…):`, `test:`, `docs:`, `chore:`, nový `dist/` jako `build:`. Push do `main` spustí
`.github/workflows/pages.yml` (`npm ci`, `npm test`, `npm run build`) a nasadí SOLO na
<https://simcak.github.io/Voxel-Polo/>.

**Na co se zapomíná:**
- Uložené volby v prohlížeči (localStorage `voxel-polo.settings.v1`: menu, garáž, nastavení) mají přednost před
  výchozími hodnotami configu. Změna `world.defaultArena`, `quality.default` apod. se pak zdánlivě neprojeví.
- `dist/` a LAN server vidí změny až po buildu. `index.html` z disku nefunguje (moduly), vždy `npm run dev`.
- E2E potřebují Chromium revize, kterou chce Playwright: `npx playwright install chromium`. Scénáře čekají v čase
  hry (`ctx.time`), ne v reálném čase. Se softwarovým WebGL trvá `npm run shots` kolem 10 minut.
- V konzoli prohlížeče je hra `window.voxelPolo` (`ctx`, `sim`, `settings`, `menus`, `startSolo()`, `flyAround()`).

## 3. Kde co je

| Co | Kde |
|---|---|
| CONFIG hry po tématech | `src/config/`: `match` (zápas, pravidla, týmy, role), `flight`, `balls`, `ai`, `pitch`, `scenery` (den a noc, kvalita), `arenas`, `look` (grafika, kamera, reakce na události, UI), `models`, `effects`, `garage`, `net`. Co je v které sekci: `docs/GUIDE.md` bod 6 |
| Zápas bez grafiky | `core/Simulation.js`, event bus `core/events.js`; pravidla `rules/` (`Match`, `Collisions`, `Contacts`, `shots`, `gear`, `kits`); jezdci a míče `entities/`; hráč a boti `control/` |
| Stránka kolem simulace | `core/Game.js` a jeho části `core/game/match.js` (SOLO, zápas serveru, konec, let) a `core/game/net.js` (spojení, lobby, sestava); `core/settings.js`; reakce na události `core/feedback.js` |
| UI | `ui/Menus.js`, stránky `ui/menu/` (`solo`, `lan`, `online`, `garage`, `end`), `Hud.js`, `SettingsPanel.js`, `NameTags.js` |
| Síť na stránce | `net/source.js` (kde je server), `realtime.js`, `NetClient.js`, `Mirror.js` (zápas serveru), `protocol.js` (`MSG`) |
| Server | `server/app.js` (http a ws), `lan.mjs`, `config.js`, `profile.js`, `realtime/` (`hub`, `LanRoom`, `QuickMatch`, `MatchRun`, `MatchHost`, `matchLoop`) |
| Svět | `world/` (`Pitch`, `World`, `Region`, `Goals`, `arenas/`, `city/`) |
| Grafika | `render/` (sekce 6), prohlížeč modelů `tools/viewer.js` |
| Testy | `src/test/*.test.js`, E2E `src/test/e2e/`, server `server/test/` (pomocníci `helpers.js`) |
| Sdílené pomocné funkce | `core/math.js` (čísla, vektory), `core/format.js`, `ui/text.js` (DOM a texty v UI) |

## 4. Hra

- **Zápas** 6 na 6 (`lineup`: 3 útočníci, Warden, 2 střelci). Comet do soupeřovy brány `<=>`, body podle zóny
  (`pitch.zones`), hraje se do `match.targetScore` (70). Brankoviště s vodou, faul na Wardena, lavička a trestné
  střílení. Střelci nabíjejí naváděné střely psaním na majácích. Výpad, drift s mini-turbem, triky, raketový start,
  psané přihrávky a střely.
- **Zásahy jsou cítit** (`missiles.hit`, `physics.ram`): výpad, který dopadne, soupeře roztočí (`spinOut`). Střela
  ho napůl shodí (`rider.stagger`, `missiles.stagger`): visí z boku skútru, neřídí, nechytá, nestřílí a šplhá zpátky;
  hráč rychleji psaním slova, boti za `ai.levels.*.climbTime`, Warden za `spinShare` času. Druhá střela, dokud visí,
  nebo silná střela (`knock.strongPower`) do nosiče Komety ho shodí i se skútrem (`rider.tumbling` → `fall`). Obojí
  vždy vyrazí Comet; lehký náraz míč nevyrazí (`physics.knockDv`). Kdo zasáhl, má značku na zaměřovači, nápis (i
  SHOZEN a NABÍJENÍ PŘERUŠENO), zvuk a cuknutí kamery; kdo byl zasažen, červený záblesk a otřes. Úhyb
  (`missile:dodged`) a blok chráněného Wardena (`shield:block`) se ukážou oběma stranám.
- **Boost z triků** (`tricks.fatigue`, `minSpeed`): každý další trik po sobě dá méně, ve vznášení nic. Barrel roll
  uhýbá jen prvních `dodge` sekund (`rider.dodging`).
- **Warden** (`roles.warden.goalFrame`, `rider.side`): úkrok a zákroky jdou podél brány na stranu obrazovky, zákrok je
  dlouhý a dojede (`carry`), trik zmáčknutý předem počká (`controls.trickBuffer`). Hráč v bráně vidí, kam letí střela
  (`rules/shots.js` → `render/ShotMarker.js`). Boti chytají stejným dosahem jako hráč a chybují o `saveError`.
- **Arény** (`CONFIG.arenas`): Louka (`meadow`), Koloseum uprostřed antického Říma (`colosseum`), Tauron Arena u
  renesančního Krakova (`krakow`). Hřiště je všude stejné, aréna je všechno kolem. Každá má pevný ONLINE zápas
  (`arenas.*.match`, čte ho `arenaMatch`). Volby zápasu: čtyři týmy (`teams`), pět velikostí hřiště
  (`pitch.sizes`), tři obtížnosti botů (`ai.levels`), denní doba (`daylight.modes`).
- **Garáž** jde po krocích (`ui/menu/garage.js`): lak (`SKIN_IDS`, `DEFAULT` jsou barvy týmu), motor, trup, křídla
  (`garage.slots`) a souhrn. Všechno je hned k dispozici, bez měny a postupu. Díl mění staty `speed`, `accel`,
  `handling`, `boost`, `weight` o celé pipy (× (1 ± `perPip`), součet oříznutý na ±`maxPips`); násobí se hodnota
  role, takže Warden má dál vlastní pohyb. `rules/gear.js` (`normalizeLoadout`, `perfOf`, `botLoadout`) je společný
  pro stránku i server. Boti dostávají díly podle `ai.levels.*.gear` (`stock`, `random`, `preset`). Náhled kreslí
  `render/ScooterPreview.js` jedním malým `WebGLRenderer`, který se při zavření garáže uvolní.
- **Volný let (easter egg):** spustí ho jen tajný kód `ui.flyCode` napsaný na obrazovce konce zápasu, na stránce SOLO
  nebo v pauze SOLO zápasu v aréně s `roam` (`ui/secretCode.js` → `Game.flyAround`). Žádné tlačítko, nápověda ani text ve hře o něm neví. Je to
  `Simulation.setupRoam`: jeden jezdec nad náměstím, bez botů a zápasu, na stejném hřišti. Rychlejší let
  (`roam.speed`), nekonečný boost, HUD jen jméno místa a mapa města (`ui.cityMap`). Jen ve stránce, ne na serveru.

## 5. Stránka, režimy a síť

`Game.ui` je `menu | playing | paused | over`, `Game.mode` (co se hrálo naposled) `solo | lan | online`.

- **Menu** (`ui/Menus.js`): režimy SOLO, LAN, ONLINE, Garáž a Nastavení (široká stránka v kartách, stejný panel je v
  pauze), Jak hrát. Výchozí jazyk je angličtina; přepnutí jazyka přepíše texty na místě (`Game.switchLocale`). Za menu hrají boti zápas podle
  voleb SOLO (`startDemo`). Celé jde ovládat klávesnicí, Esc na stránce režimu vrací domů.
- **SOLO** (`startSolo`): celý zápas běží ve stránce. **LAN** (`joinLobby`): jedna lobby na server, první je hostitel
  a jeho volby jsou volby lobby, místa se berou kliknutím na bota, po zápase jsou všichni zpět v lobby. **ONLINE**
  (`quickJoin`): sestava podle arény, odpočet `quick.startDelaySec` zkrácený na `readyDelaySec`. V obou pozdní
  příchod převezme bota a odchod ho botovi vrátí.
- **Konec zápasu** (`finish`, `ui/menu/end.js`): Hrát znovu, Změnit tým nebo roli, tajný kód. **Pauza** (Esc): v
  zápase serveru běží zápas dál a Do menu předá jezdce botovi (`leaveNetMatch`), SOLO stojí.
- **Kde je server** (`net/source.js`, `CONFIG.server`): stránka ze serveru (meta tag `voxel-polo-lan`) → jeho origin;
  soubor z disku → `offline`; stránka z `devHosts` → `devOrigin`; jiná http(s) stránka (GitHub Pages, artefakt) →
  `web` a `publicOrigin`. Bez originu jsou LAN a ONLINE zašedlé (`ui.menu.serverOff`, na webu `ui.menu.webOff`). ONLINE z
  webu = nasadit `server/` s `lan.enabled: false` a jeho adresu dát do `publicOrigin`.
- **Server je rozhodčí** (`MatchHost`): boti, míče, srážky, pravidla a skóre. Svého jezdce řídí každý u sebe a server
  mu posílá, co se mu stalo. Na stránce je `this.sim` buď `localSim` (SOLO, demo, let), nebo `mirror` (vlastní jezdec
  hned, ostatní interpolovaně podle hodin serveru, míče předpovídané); `inNetMatch` je `sim === mirror`. Spojení
  (`net/realtime.js`) je otevřené, jen když ho LAN, ONLINE nebo zápas potřebuje; přání (lobby, sestava) se po
  znovupřipojení pošlou znovu (`sendWishes`).
- **Skin a díly po drátě:** `hello {skinId, gear}` → `server/profile.js` → `MatchHost` (`rider.setLoadout`) →
  `start.setup.riders[].gear` a `roster` → `Mirror`. Zprávy a jejich tvar: `server/README.md`; jména jen přes `MSG`
  (`src/net/protocol.js`), nikdy ručně. Shodu serveru a stránky hlídá `server/test/protocol.test.js`.

## 6. Grafika: modely jsou data

Model měň v prohlížeči modelů (`npm run dev` → `/viewer.html`, myší otáčíš), ne ve hře.

| Chceš změnit | Soubor |
|---|---|
| jezdec (hlava, dres, rukavice, helma každé role) | `src/config/models.js` → `rider` |
| skútr, světla, plameny, skiny | `src/config/models.js` → `scooter` |
| vzhled dílů garáže | `src/config/garage.js` → `parts.*.look` |
| Kometa a střela | `src/config/models.js` → `ballModels` |
| částice, kostičky, rázové vlny, ohňostroj, záblesk, světelné stopy | `src/config/effects.js` |
| co se stane při gólu, zásahu, chycení… | `src/core/feedback.js` (+ čísla `feedback` v `src/config/look.js`) |
| záře (bloom), stíny, barevné ladění, jas všeho, co svítí | `src/config/look.js` → `graphics` |
| kvalita (rozlišení, stíny, bloom, vyhlazování) | `src/config/scenery.js` → `quality.levels` |
| brány (neon, běžící LED), voda, tráva | `src/config/pitch.js` → `goalLook`, `water`, `grass` |
| pózy jezdce a rychlost animací | `src/render/riderPoses.js`, `src/config/look.js` → `animation` |

Kód v `src/render/`: `voxels.js` (seznam tvarů → mřížka kostiček → jeden mesh se stínováním rohů, hrubší dvojče pro
vzdálené jezdce), `riderModel.js` (kostra a voxely těla), `scooterModel.js` (skútr s díly garáže), `models.js`
(Kometa, střela, maják, stín), `RiderView.js` (pózy, plameny, řídítka a kormidlo, dýchání), `Effects.js`, `Trails.js`,
`water.js`, `Renderer.js` a `PostFX.js` (stíny od slunce, vyhlazení, bloom, ladění).

Model je seznam tvarů v metrech (+x levá ruka jezdce, +y nahoru, +z dopředu):

```js
{ box: [šířka, výška, hloubka], at: [x, y, z], color: 'kit' }        // kvádr
{ ball: [rx, ry, rz], at: [x, y, z], color: 'skin' }                 // koule / elipsoid
{ tube: poloměr, length: 0.4, axis: 'z', at: [...], color: 'metal' } // válec (r2 = kužel)
{ profile: [[z, y], ...], width: 0.6, at: [x], color: 'team' }       // obrys z boku vytažený do šířky
```

Volitelně `mirror: true` (kopie na druhé straně), `paint: true` (jen přebarví, co tam je: pruhy, čísla, oči),
`cut: true` (vyřízne díru), `id` (role nebo díl garáže ho může schovat), `part` (pohyblivý kus). Pozdější tvar maluje
přes dřívější. Barva je jméno z barev modelu; **co svítí, má `{ color, glow }` s `glow` nad 1**, jinak nesvítí přes
bloom. Jas všeho najednou `graphics.glow`, síla záře `graphics.bloom`.

**Recepty**
- *Jiná helma útočníka:* uprav tvary v `rider.roles.striker.add.head`.
- *Nový díl garáže:* zkopíruj díl v `garage.js`, změň `pips` (součet 0) a `look: { hide: [id], add: [tvary] }`,
  jméno a popis do `src/texts/cs.js` i `en.js`, pak `npm run balance`.
- *Nový skin:* záznam do `scooter.skins` a jméno do `src/texts/cs.js` a `en.js`.
- *Pohyblivý kus skútru:* tvarům `part: 'jmeno'`, bod otáčení do `scooter.pivots`, pohyb do `RiderView.updateJets`
  (vzor `bars` a `rudder`).
- *Efekt k události:* v `core/feedback.js` zavolej `effects.burst / debris / confetti / ring / fireworks / flash`,
  čísla do `config/effects.js` nebo `feedback` v `look.js`.

## 7. Další kroky

- ONLINE přímo ze stránky na GitHub Pages (hostovaný server, `server.publicOrigin`).
- Ladění zábavy: pocit z letu, tempo zápasu, další mapy, skiny a díly; případný závodní režim.
- Soukromé ONLINE místnosti s kódem pro kamarády.
- Kontrola rychlosti jezdce na serveru podle `perfOf` (dnes server věří stavu jezdce ze stránky).
