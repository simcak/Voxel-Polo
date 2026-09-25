# SKYHOOP · jak upravit hru přes kód

Skoro vše, co jde ve hře měnit, je v jednom souboru: **`src/config.js`**. Tady je, jak změnu uvidět, kde co najdeš a nejčastější úpravy.

## 1. Jak změnu uvidět

```bash
npm install        # jen poprvé
npm run dev        # http://localhost:5173
```

- Po uložení čehokoli v `src/` se hra sama přebuildí a stránka obnoví. U změn v `styles/game.css` nebo `index.html` dej F5.
- `dist/skyhoop.html` je hotová kopie hry pro hraní dvojklikem. **Změny v configu se do ní dostanou až po `npm run build`.** Když upravíš config a otevřeš starý `dist/skyhoop.html`, nic se nezmění.
- `index.html` dvojklikem nefunguje. Prohlížeč z disku nenačte moduly, použij `npm run dev`.
- **Pozor na uložené volby.** Tým, role, soupeři a hřiště z menu a citlivost, pixel a hlasitost z pauzy si prohlížeč pamatuje (localStorage, klíč `skyhoop.settings.v1`). Mají přednost před výchozími hodnotami v configu. Když měníš třeba `pitch.defaultSize` nebo `graphics.pixelSize` a nic se neděje, přepni to v menu nebo tu položku z localStorage smaž (DevTools → Application → Local Storage).

## 2. Mapa configu

| Sekce | Co ovládá |
| --- | --- |
| `match` | délka zápasu, kdy přijde Glint, zpomalení po gólu, tvrdý konec (`maxMinutes`) |
| `rules` | střelecká čára, odraz příliš vzdálené střely, faul na Wardena |
| `teams` | názvy a barvy týmů, barvy dresů Wardenů (`wardenKit`) |
| `lineup` | kolik hráčů které role tým má |
| `roles` | rychlost, zatáčení, dosah chytání, hmotnost; u Wardena vznášení, úkrok, couvání, vlastní polovina, zákroky |
| `flight` | rychlosti, zrychlení, přilnavost, náklon, boost, omráčení, zatáčení při dojezdu |
| `drift` | kdy začne a skončí smyk, samovolné zatáčení, jiskry, mini-turbo |
| `physics` | srážky jezdců: odraz, kdy vypadne míč, kdy omráčí, změkčení při barrel rollu |
| `shove` | výpad na soupeře (dosah, kužel míření, síla, cooldown) |
| `reach` | natažení pro Comet a Glint, kdy levé tlačítko sahá po míči, dojezd po minutí |
| `ground` | tlumení nad trávou, pád z koštěte, chůze, zvednutí, vzlet, ochrana po lavičce |
| `controls` | klávesy, citlivost myši, tlačítka pro rozhlížení, joystick bez zamčené myši, asistence míření |
| `balls` | Comet (hod, přihrávky, dotahování k spoluhráči), Stingery a Glint |
| `glintFinale` | řádky kódu na konci a čas na jejich napsání |
| `bat` | pálka Swattera: dosah, cooldown, síla psaného odpalu, sledování kamerou |
| `typing` | psané akce: slova, časy, kvalita, bublina, okno pro kliknutí na cíl |
| `tricks` | triky a zákroky Wardena (o kolik metrů uhnou) |
| `ai` | obtížnosti a chování botů (vyhýbání, Warden před obručemi) |
| `pitch` | rozměry hřiště, obruče (výška, poloměr, body), velikosti v menu |
| `world` | krajina: tribuny, stromy, jezero, hory, mraky |
| `graphics`, `camera`, `animation`, `palette` | vzhled, kamera, rychlost animací, všechny barvy (i HUD) |
| `audio`, `ui` | hlasitost, fonty, texty, popisky pod zaměřovačem, nápovědy a tabulka ovládání |

## 3. Nejčastější úpravy

**Jak daleko uhne barrel roll (a další triky)**

```js
tricks: { list: {
  rollLeft:  { ..., duration: 0.5, cooldown: 0.2, dodge: true, shift: 4.5 },
  backflip:  { ..., duration: 0.9, rise: 3 },
  diveLeft:  { ..., duration: 0.4, shift: 6.5, reach: 1.8, recover: 0.3 },
```

- `shift` je přesně o kolik metrů se jezdec během triku posune do strany (`dir` určuje stranu), `rise` o kolik metrů nahoru (záporné číslo dolů). Změna je vidět hned, nic ji „nespolkne“.
- `duration` je délka triku. Po tu dobu tě s `dodge: true` netrefí Stinger a nárazy i výpady jsou slabší (`physics.dodgeFactor`), takže dobře načasovaný roll udrží Comet.
- `cooldown` je pauza před dalším trikem, `reach` zvětšení dosahu chytání a `recover` dojezd bez kontroly, když zákrok mine.

**Velikost hřiště**

- `pitch.sizes` obsahuje velikosti v menu. `scale` násobí trávník, prostor pro let i tribuny. Přidat vlastní: `{ id: 'giant', name: 'Giant', scale: 2 }`.
- `pitch.defaultSize` je výchozí volba (a pozor na uloženou volbu, viz bod 1).
- Obruče zůstávají stejně velké. Jak se posunou určují:
  - `hoopHeightFollow` (výška),
  - `hoopDistanceFollow` (vzdálenost od středu),
  - `hoopSpacingFollow` (rozestup tří obručí).

  Hodnota 1 znamená stejně jako hřiště, 0 znamená vůbec.
- Základní rozměry při `scale: 1` jsou v `pitch.surface`, `pitch.bounds`, `pitch.hoopX` a `world.stands`.

**Obruče a body**

`pitch.hoops` má pro každou obruč `height`, `radius` (co se počítá jako gól) a `points`. Prostřední je za 7 a má `radius: 3.6`.

**Střelecká čára**

`rules.shootingLine` je vzdálenost čáry od obručí v metrech. Střela zpoza čáry se odrazí a obruče soupeře svítí červeně.

**Rychlost a pocit z létání**

- `flight.cruiseSpeed`, `maxSpeed` a `boostSpeed` jsou rychlosti letu.
- `flight.grip` je přilnavost: méně znamená víc klouzání.
- `flight.recoverTurn` je kolik zatáčení myší ti zbyde při dojezdu po minutí nebo po nárazu (0 = vůbec, 1 = všechno).
- Pro jednotlivou roli je násobič `roles.<role>.speed`.

**Drift (smyk jako v Mario Kart)**

Zatáčej myší (nebo šipkami) a podrž A nebo D na stranu zatáčky. Smyk pak zatáčí sám, dokud klávesu nepustíš. Po puštění přijde mini-turbo podle toho, jak dlouho smyk trval.

- `drift.minSpeed` a `minTurnRate` určují, kdy se smyk rozjede, `holdSpeed` pod jakou rychlostí skončí.
- `drift.carve` je jak rychle smyk zatáčí sám (stupně za sekundu).
- `drift.grip` je přilnavost během smyku, `sideYaw` jak moc se koště stočí bokem.
- `drift.stages` jsou časy tří stupňů jisker, `turboSpeed` a `turboTime` síla a délka mini-turba.

**Levé tlačítko myši**

Dělá vždy jednu věc, která se právě hodí, a pod zaměřovačem je napsané jakou:

1. s Cometem v ruce: podržet a pustit = hod,
2. míč v dosahu (Stinger u Swattera, Glint u Trackera, volný Comet u ostatních) = odpal nebo natažení,
3. soupeř pod zaměřovačem a blízko = výpad (nikdy ne Warden u svých obručí),
4. jinak nic (Swatter jen máchne pálkou), ať tě zbytečný klik nepotrestá dojezdem.

`reach.tryRange` určuje, jak blízko musí míč být, aby klik sáhl po něm. Popisky jsou v `ui.actions`.

**Srážky a výpad**

- `physics.knockDv` je od jaké síly nárazu vypadne Comet, `physics.stunDv` od jaké omráčí.
- `shove.speed` a `shove.cooldown` jsou síla a frekvence výpadu, `shove.range` a `shove.cone` odkud se dá mířit.
- Hmotnost rolí je v `roles.<role>.mass`.

**Pád z koštěte a chůze**

- Nad trávou koště samo brzdí pád: `ground.cushionHeight` odkud a `ground.cushion` jak silně. Shodí tě jen strmý a rychlý let do země (`ground.crashSpeed`) nebo dopad v omráčení.
- `dazeTime` je jak dlouho ležíš, `walkSpeed` rychlost chůze a `broomSlide` jak daleko koště odletí. Vstaneš čelem ke koštěti, stačí držet W. Koště na trávě označuje svítící kruh.

**Warden**

- `roles.warden.idleSpeed: 0` znamená, že se bez plynu vznáší na místě. W letí dopředu, S dozadu (`reverseSpeed`), A a D je úkrok (`strafe` násobí `flight.strafeSpeed`).
- `boostRegen` je dobíjení boostu časem, `ownHalfOnly` ho drží na vlastní polovině (u středové čáry se ukáže hláška).
- `tricks` přemapuje klávesy Q, E, R a F na zákroky `diveLeft`, `diveRight`, `diveUp` a `diveDown` v `tricks.list`.

**Faul na Wardena a lavička**

- `rules.foul.zoneDepth` je jak blízko obručí je Warden chráněný.
- `minImpact` je od jaké síly je faul výpad (levé tlačítko), `bumpImpact` od jaké síly je faul obyčejný náraz.
- `benchTime` je jak dlouho faulující sedí na lavičce u středové čáry, `ground.benchInvuln` jak dlouho ho po návratu netrefí Stinger.

**Přihrávky**

- `balls.comet.passHoming` a `homingRange` určují, jak moc se přihrávka na posledních metrech stáčí za spoluhráčem (0 vypne).
- `chaseMargin` je o kolik je přihrávka rychlejší než spoluhráč, který od ní ulétá, `passDrag` odpor vzduchu přihrávky.

**Chytání Glintu**

- `reach.glintRadius` je dosah natažení, `reach.recover` dojezd po minutí.
- `balls.glint.jukeRadius` a `jukeCooldown` určují, kdy Glint uhne.
- `visibleFor` a `hiddenFor` řídí, jak dlouho je vidět a jak dlouho schovaný.

**Kód na konci**

`glintFinale.lines` je seznam řádků, stačí přidat vlastní. Čas na napsání je `baseTime + perChar × délka řádku`.

**Psaní a míření**

- `typing.words` jsou slova, `typing.tiers` určuje, jak dlouhé slovo dostaneš podle délky přihrávky.
- `typing.aimWindow` je čas na kliknutí na cíl, `timingPenalty` ztráta přesnosti za pozdní klik.
- `typing.slowMo`: 1 znamená bez zpomalení (připravené na multiplayer), 0.3 zpomalí čas ve hře jednoho hráče.
- `typing.bubble` zapíná ochrannou bublinu při psaní.

**Obtížnost soupeřů**

- `ai.levels.easy`, `normal` a `hard`: reakční doba, rychlost, přesnost přihrávek a střel, uhýbání, šance chytit Glint, výpady a úspěšnost psaní kódu.
- `ai.personalSpace` a `swerveLead` určují, jak brzy boti uhýbají ostatním, `hoverRange` odkdy se Warden vznáší a jen uskakuje čelem ke hře.

**Ovládání**

- `controls.keys` obsahuje kódy kláves (`KeyW`, `Space`, `ShiftLeft`, …). Každá akce může mít víc kláves a tabulka v menu se podle toho přepíše sama.
- `controls.freeLookButtons` jsou tlačítka myši pro rozhlížení (2 pravé, 1 prostřední), `ctrlClickLook` zapne Ctrl + klik jako pravé tlačítko (Mac), klávesa je `keys.freeLook`.
- Když prohlížeč nedovolí zamknout myš (třeba v rámu stránky), řídí se kurzorem jako joystickem: `joystickRate` je rychlost otáčení, `joystickLook` jak moc se při rozhlížení otočí pohled na celou šířku obrazovky. Zaměřovač pak jezdí s kurzorem a kliká se tam, kam ukazuješ.

**Vzhled**

- `palette` obsahuje všechny barvy světa i HUD, `graphics.pixelSize` velikost pixelu a `graphics.riderScale` velikost jezdců.
- Kamera je v `camera` (i `walkDistance` a `walkHeight` pro chůzi), rychlost animací v `animation`.
- Pózy jezdců (úhly kloubů) jsou v `src/render/riderPoses.js`, tvary postav v `src/render/riderModel.js`.

**Texty a zvuky**

Texty jsou v `ui.texts`, `ui.actions`, `ui.hints` a `ui.controlHelp`, zvuky jako recepty v `RECIPES` v `src/audio/Sfx.js`.

## 4. Přidání nového triku

1. Do `tricks.list` přidej záznam, třeba `spinOut: { label: 'SPIN OUT', axis: 'yaw', dir: 1, duration: 0.6, cooldown: 0.3, boost: 0.1, shift: 2 }`.
2. Do `controls.keys` přidej klávesu se stejným jménem: `spinOut: ['KeyG']`.
3. Do `ui.controlHelp` přidej řádek, aby byl trik v nápovědě.

## 5. Kde je logika (když config nestačí)

| Soubor | Co dělá |
| --- | --- |
| `core/Game.js` | fáze zápasu, propojení systémů, herní smyčka |
| `core/Input.js` | klávesnice a myš: zamčení myši, joystick, Ctrl + klik, tlačítka pro rozhlížení |
| `entities/Rider.js` | let, drift, tlumení nad trávou, pád, chůze, lavička, výpad, natažení (stejné pro hráče i AI) |
| `rules/Collisions.js` | srážky jezdců a fauly |
| `rules/Contacts.js` | chytání Cometu, zásahy Stingerem, chycení Glintu |
| `rules/Match.js` | skóre, góly, odraz střely zpoza čáry, konec zápasu |
| `control/PlayerController.js` | myš a klávesnice hráče, co dělá levé tlačítko, psané akce, okno pro kliknutí na cíl |
| `control/Tricks.js` | triky a zákroky: otočka, posun o `shift` a `rise`, combo |
| `control/aiBrains.js`, `AIController.js` | rozhodování a řízení botů |
| `control/actions.js` | hod, přihrávka, odpal (sdílí hráč i AI) |
| `render/RiderView.js` | co je z jezdce vidět: pózy, pohled hlavy, bublina, koště na zemi, značka hráče |
| `world/Pitch.js`, `World.js` | rozměry hřiště jako data a krajina z nich (i lavičky) |
| `ui/Hud.js`, `Menus.js`, `Minimap.js` | rozhraní |
