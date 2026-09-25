# SKYHOOP · jak hru spustit a upravit

Skoro vše, co jde ve hře měnit, je v jednom souboru: **`src/config.js`**. Níž je, jak hru spustit sám i po místní síti, kde co v configu najdeš a nejčastější úpravy.

## 1. Spuštění

Potřebuješ Node.js 18 nebo novější.

```bash
npm install        # jen poprvé
npm run dev        # vývoj: http://localhost:5173, sám proti botům
npm run build      # hotová hra do dist/skyhoop.html (hraje se dvojklikem, bez internetu)
npm run lan        # hra po místní síti (viz bod 2)
```

- Po uložení čehokoli v `src/` se hra v `npm run dev` sama přebuildí a stránka obnoví. U změn v `styles/game.css` nebo `index.html` dej F5.
- **`dist/skyhoop.html` a LAN server dostanou změny z configu až po buildu.** `npm run lan` builduje sám, `npm run build` spusť ručně, když hraješ z `dist/`.
- `index.html` dvojklikem nefunguje. Prohlížeč z disku nenačte moduly, použij `npm run dev`.
- **Pozor na uložené volby.** Tým, soupeř, role, obtížnost, hřiště a jméno z menu a citlivost, invert a hlasitost z pauzy si prohlížeč pamatuje (localStorage, klíč `skyhoop.settings.v1`). Mají přednost před výchozími hodnotami v configu. Když změníš třeba `pitch.defaultSize` a nic se neděje, přepni to v menu nebo tu položku smaž (DevTools → Application → Local Storage).

## 2. Hra po místní síti (LAN)

Víc lidí hraje jeden zápas, každý na svém počítači. Volná místa hrají boti.

1. Na jednom počítači (server) spusť `npm run lan`. Vypíše adresy, třeba `http://192.168.1.20:8080`.
2. Každý hráč (i ten na serveru) otevře v prohlížeči jednu z vypsaných adres. Na serveru stačí `http://localhost:8080`.
3. V menu se objeví panel **LAN**: napiš jméno a klikni na volné místo (Bot) v jednom z týmů. Kliknutím na svoje místo ho zase uvolníš.
4. **Hostitel** je ten, kdo se připojil první. Jeho volby v menu (tvůj tým, soupeř, obtížnost botů, hřiště) platí pro celý zápas a jen on vidí tlačítko pro start.
5. Po startu hrají všichni, kdo mají místo. Kdo přijde později, klikne na volné místo a naskočí do běžícího zápasu místo bota.
6. Když někdo odejde (pauza → menu, zavřené okno), jeho jezdce převezme bot.
7. Po konci zápasu se na koncové obrazovce klikne na „Back to the lobby“. Místo ti zůstane a hostitel může spustit další zápas.

Poznámky:

- Port je 8080. Jiný nastavíš proměnnou `PORT`, třeba `PORT=9000 npm run lan` (Windows: `set PORT=9000 && npm run lan`).
- Když se ostatní nepřipojí, povol Node.js ve firewallu serveru (Windows se na to při prvním spuštění zeptá) a ověř, že jste ve stejné síti.
- Server je rozhodčí: skóre, míče, boti a srážky běží na něm. Svého jezdce řídí každý u sebe, takže vlastní ovládání nemá zpoždění.
- Zpomalení při psaní (`typing.slowMo`) v LAN nefunguje, čas běží všem stejně.
- Publikovaná verze hry (artefakt) a `dist/skyhoop.html` otevřený dvojklikem jsou jen pro jednoho hráče. LAN panel se ukáže, jen když stránku posílá LAN server.

## 3. Mapa configu

| Sekce | Co ovládá |
| --- | --- |
| `match` | délka zápasu, kdy přijde Glint, zpomalení po gólu, tvrdý konec (`maxMinutes`), raketový start (`rocketStart`) |
| `rules` | brankoviště (`creaseDepth`), odraz neplatné střely, faul na Wardena a lavička |
| `teams` | čtyři týmy: název, znak (`crest`), barvy dresu a barvy Wardena (`wardenKit`) |
| `lineup` | kolik hráčů které role tým má |
| `roles` | rychlost, zatáčení, dosah chytání, hmotnost; u Wardena vznášení, úkrok, couvání, vlastní polovina, zákroky, čas na rozehrání |
| `flight` | rychlosti, zrychlení, přilnavost, náklon, boost, omráčení, zatáčení při dojezdu |
| `drift` | kdy začne a skončí smyk, samovolné zatáčení, jiskry, mini-turbo |
| `physics` | srážky jezdců: odraz, kdy vypadne míč, kdy omráčí, změkčení při barrel rollu |
| `shove` | výpad na soupeře (dosah, kužel míření, síla, cooldown) |
| `reach` | natažení pro Comet a Glint, kdy levé tlačítko sahá po míči, dojezd po minutí |
| `ground` | tlumení nad zemí, pád z koštěte, chůze (i pomalejší v písku), vzlet, ochrana po lavičce |
| `controls` | klávesy, citlivost myši, rozhlížení, joystick bez zamčené myši, asistence míření a přihrávek |
| `balls` | Comet (hod, přihrávky, dotahování ke spoluhráči), Stingery a Glint |
| `glintFinale` | řádky kódu na konci a čas na jejich napsání |
| `bat` | pálka Swattera: dosah, cooldown, síla psaného odpalu, navádění odpáleného Stingeru |
| `typing` | psané akce: slova, časy, přesnost, síla hodu, bublina, okno pro kliknutí na cíl |
| `tricks` | triky a zákroky Wardena (o kolik metrů uhnou) |
| `ai` | obtížnosti a chování botů (přesnost, odkud střílí, uhýbání, raketový start) |
| `pitch` | rozměry hřiště, obruče, velikosti v menu, díry (brány, jámy, tunely) |
| `world` | krajina: tribuny, stromy, jezero, hory, mraky |
| `graphics`, `camera`, `animation`, `palette` | vzhled, kamera (i široký pohled Wardena), rychlost animací, všechny barvy (i HUD a písek) |
| `audio`, `ui` | hlasitost, fonty, texty, popisky pod zaměřovačem, nápovědy a tabulka ovládání |

## 4. Nejčastější úpravy

**Týmy**

- Každý tým v `teams` má `name`, `crest` (znak z `src/ui/icons.js`: `supernova`, `eclipse`, `aurora`, `bocal`), barvy dresu `color`, `shade`, `light` a barvy Wardena `wardenKit`.
- Zápas hrají vždy dva týmy: v menu vybereš svůj tým a soupeře.
- Nový tým: přidej záznam do `teams` a použij existující `crest`, nebo nakresli nový znak v `src/ui/icons.js` (objekt `ICONS`: barvy a 8 řádků po 8 pixelech, jméno pak dej do `crest`).

**Brankoviště a platný gól**

- Před obručemi i za nimi je písek do vzdálenosti `rules.creaseDepth` metrů. Obruče svítí červeně, když jsi v něm.
- Gól platí jen ze střely zpoza písku. Střela z brankoviště se od obruče odrazí (`deniedBounce` je kolik rychlosti jí zbyde), proletět obručí s míčem v ruce se nepočítá nikdy.
- V písku se chodí pomaleji: `ground.sandWalk` násobí rychlost chůze.
- Boti nosí míč na `ai.shotSpot` metrů za písek a střílí odkudkoli do `ai.shotRange`.

**Warden**

- `roles.warden.idleSpeed: 0` znamená, že se bez plynu vznáší na místě. W letí dopředu, S dozadu (`reverseSpeed`), A a D je úkrok (`strafe` násobí `flight.strafeSpeed`).
- `holdTime` je kolik sekund má po chycení Cometu na klidné rozehrání. Nikdo ho nesmí napadnout (kolem něj je bublina). Hází myší nebo psanou přihrávkou (T). Když to nestihne, míč přihraje sám nejlepšímu spoluhráči.
- `boostRegen` je dobíjení boostu časem, `ownHalfOnly` ho drží na vlastní polovině (u středové čáry se ukáže hláška).
- `tricks` přemapuje klávesy Q, E, R a F na zákroky `diveLeft`, `diveRight`, `diveUp` a `diveDown` v `tricks.list`.
- Kamera: `camera.warden` určuje, o kolik dál (`distance`, `height`) a o kolik širší (`fov`, stupně navíc) je pohled před vlastními obručemi. Do `near` metrů od obručí platí naplno, do `far` se plynule vrací k normálu, `blend` je rychlost přechodu.

**Faul na Wardena a lavička**

- Warden ve svém brankovišti je chráněný.
- `rules.foul.minImpact` je od jaké síly je faul výpad (levé tlačítko), `bumpImpact` od jaké síly je faul obyčejný náraz.
- `benchTime` je jak dlouho faulující sedí na lavičce u středové čáry, `ground.benchInvuln` jak dlouho ho po návratu netrefí Stinger.

**Raketový start (jako v Mario Kart)**

Při odpočtu drž W. Rozhoduje, kolik sekund před startem jsi ho zmáčkl (a pak držel):

- `match.rocketStart.perfect: [1.05, 0.55]` znamená velké turbo, když zmáčkneš 1,05 až 0,55 s před startem (zhruba když se objeví „1“).
- `good` je širší okno pro malé turbo, `turboSpeed` a `turboTime` síla a délka turba (perfektní, dobré).
- Když držíš W dřív než `stallBefore` sekund před startem, koště na `stallTime` sekund zakašle.
- Boti mají šance na perfektní start, dobrý start a zakašlání v `ai.levels.*.rocketStart`.

**Přihrávky a střely**

- Levé tlačítko na spoluhráče (do `controls.passAssist` stupňů od zaměřovače) je snadná přihrávka: stačí kliknout, pod zaměřovačem se ukáže „PASS“ a jméno.
- `balls.comet.passHoming` a `homingRange` určují, jak moc se přihrávka na posledních metrech stáčí za spoluhráčem (0 vypne). `chaseMargin` je o kolik je přihrávka rychlejší než spoluhráč, který od ní ulétá, `passDrag` odpor vzduchu přihrávky.
- Přesnost: `typing.maxAimError` je chyba psané přihrávky nebo střely ve stupních (malá, psaní se vyplatí), `ai.maxAimError` chyba botů a obyčejných hodů.

**Swatter a navádění Stingeru**

Odpálený Stinger chvíli pronásleduje soupeře, na kterého jsi mířil (`bat.homing`):

- `time` je jak dlouho pronásleduje, `cone` jak přesně musíš mířit, aby si cíl vybral, `lead` jak moc míří před cíl.
- Zatáčení ve stupních za sekundu určuje, jak těžké je mu uletět: `swingTurn` pro obyčejný odpal, `typedTurn` pro psaný odpal a `clickedTurn` pro psaný odpal s kliknutím na soupeře (řízená střela).
- Rychlost psaného odpalu (a tedy pronásledování) je mezi `powerMin` a `powerMax` podle rychlosti psaní.
- Uletět se dá prudkou zatáčkou, barrel roll zámek zruší úplně.

**Díry v hřišti**

Vše je v `pitch.holes`. Úhly jsou stupně kolem stadionu: 0 je za obručemi prvního týmu, 90 strana s lavičkami.

- `gates` jsou brány mezi tribunami, kterými se dá vyletět ven na okruh kolem stadionu. `gateHalfWidth` je jejich šířka ve stupních, `gateTop` výška praporu nad bránou.
- `ring` je okruh volného nebe za tribunami (`inner` a `outer` jsou násobky elipsy tribun, `top` strop).
- `pits` jsou jámy v trávě u okraje (`pitAt` je jak blízko okraje, `pitRadius` jejich poloměr). Z jámy vede tunel pod tribunou (`tunnel.floor`, `ceiling`, `halfWidth`) a šachtou (`exitAt`, `exitRadius`) nahoru na okruh.
- Mimo tyto díry je kolem hřiště zeď. Míče z hřiště nikdy neodletí.

**Jak daleko uhne barrel roll (a další triky)**

```js
tricks: { list: {
  rollLeft:  { ..., duration: 0.5, cooldown: 0.1, boost: 0.07, dodge: true, shift: 5.5 },
  backflip:  { ..., duration: 0.9, rise: 3 },
  diveLeft:  { ..., duration: 0.4, shift: 6.5, reach: 1.8, recover: 0.3 },
```

- `shift` je přesně o kolik metrů se jezdec během triku posune do strany (`dir` určuje stranu), `rise` o kolik metrů nahoru (záporné číslo dolů).
- `duration` je délka triku. Po tu dobu tě s `dodge: true` netrefí Stinger a nárazy i výpady jsou slabší (`physics.dodgeFactor`).
- `cooldown` je pauza před dalším trikem, `boost` kolik boostu přidá, `reach` zvětšení dosahu chytání a `recover` dojezd bez kontroly, když zákrok mine.

**Velikost hřiště**

- `pitch.sizes` obsahuje velikosti v menu. `scale` násobí trávník, prostor pro let i tribuny. Přidat vlastní: `{ id: 'giant', name: 'Giant', scale: 2 }`.
- `pitch.defaultSize` je výchozí volba (a pozor na uloženou volbu, viz bod 1).
- Obruče zůstávají stejně velké. Jak se posunou určují `hoopHeightFollow` (výška), `hoopDistanceFollow` (vzdálenost od středu) a `hoopSpacingFollow` (rozestup tří obručí). Hodnota 1 znamená stejně jako hřiště, 0 vůbec.
- Základní rozměry při `scale: 1` jsou v `pitch.surface`, `pitch.bounds` (i strop `top`), `pitch.hoopX` a `world.stands`.

**Obruče a body**

`pitch.hoops` má pro každou obruč `height`, `radius` (co se počítá jako gól) a `points`.

**Rychlost a pocit z létání**

- `flight.cruiseSpeed`, `maxSpeed` a `boostSpeed` jsou rychlosti letu.
- `flight.grip` je přilnavost: méně znamená víc klouzání.
- `flight.recoverTurn` je kolik zatáčení myší ti zbyde při dojezdu po minutí nebo po nárazu (0 = vůbec, 1 = všechno).
- Pro jednotlivou roli je násobič `roles.<role>.speed`.

**Drift (smyk jako v Mario Kart)**

Zatáčej myší (nebo šipkami) a podrž A nebo D na stranu zatáčky. Smyk pak zatáčí sám, dokud klávesu nepustíš. Po puštění přijde mini-turbo podle toho, jak dlouho smyk trval.

- `drift.minSpeed` a `minTurnRate` určují, kdy se smyk rozjede, `holdSpeed` pod jakou rychlostí skončí.
- `drift.carve` je jak rychle smyk zatáčí sám (stupně za sekundu), `grip` přilnavost během smyku, `sideYaw` jak moc se koště stočí bokem.
- `drift.stages` jsou časy tří stupňů jisker, `turboSpeed` a `turboTime` síla a délka mini-turba.

**Levé tlačítko myši**

Dělá vždy jednu věc, která se právě hodí, a pod zaměřovačem je napsané jakou:

1. s Cometem v ruce: klik na spoluhráče = přihrávka, jinak podržet a pustit = hod,
2. míč v dosahu (Stinger u Swattera, Glint u Trackera, volný Comet u ostatních) = odpal nebo natažení,
3. soupeř pod zaměřovačem a blízko = výpad (nikdy ne na chráněného Wardena),
4. jinak nic (Swatter jen máchne pálkou), ať tě zbytečný klik nepotrestá dojezdem.

`reach.tryRange` určuje, jak blízko musí míč být, aby klik sáhl po něm. Popisky jsou v `ui.actions`.

**Srážky a výpad**

- `physics.knockDv` je od jaké síly nárazu vypadne Comet, `physics.stunDv` od jaké omráčí.
- `shove.speed` a `shove.cooldown` jsou síla a frekvence výpadu, `shove.range` a `shove.cone` odkud se dá mířit.
- Hmotnost rolí je v `roles.<role>.mass`.

**Pád z koštěte a chůze**

- Nad zemí koště samo brzdí pád: `ground.cushionHeight` odkud a `ground.cushion` jak silně. Shodí tě jen strmý a rychlý let do země (`ground.crashSpeed`) nebo dopad v omráčení.
- `dazeTime` je jak dlouho ležíš, `walkSpeed` rychlost chůze, `sandWalk` zpomalení v písku a `broomSlide` jak daleko koště odletí. Vstaneš čelem ke koštěti, stačí držet W. Koště na zemi označuje svítící kruh. Spadnout jde i v tunelu, pak chodíš po jeho dně.

**Glint a Tracker**

- Tracker nemá žádnou šipku ani vzdálenost ke Glintu, musí ho najít sám.
- `reach.glintRadius` je dosah natažení, `reach.recover` dojezd po minutí.
- `balls.glint.jukeRadius` a `jukeCooldown` určují, kdy Glint uhne, `visibleFor` a `hiddenFor` jak dlouho je vidět a jak dlouho schovaný.
- Kód na konci: `glintFinale.lines` je seznam řádků, stačí přidat vlastní. Čas na napsání je `baseTime + perChar × délka řádku`.

**Psaní**

- `typing.words` jsou slova, `typing.tiers` určuje, jak dlouhé slovo dostaneš podle délky přihrávky.
- `typing.aimWindow` je čas na kliknutí na cíl, `timingPenalty` ztráta přesnosti za pozdní klik, `minPower` síla hodu při nejpomalejším psaní.
- `typing.slowMo`: 1 znamená bez zpomalení, 0.3 zpomalí čas při psaní (jen ve hře jednoho hráče).
- `typing.bubble` zapíná ochrannou bublinu při psaní.
- Psát jde i znaky přes AltGr (Windows) a Option (Mac).

**Obtížnost soupeřů**

- `ai.levels.easy`, `normal` a `hard`: reakční doba, rychlost, přesnost přihrávek a střel, uhýbání, šance chytit Glint, výpady, úspěšnost psaní kódu a raketový start.
- `ai.personalSpace` a `swerveLead` určují, jak brzy boti uhýbají ostatním, `hoverRange` odkdy se Warden vznáší a jen uskakuje čelem ke hře.

**Ovládání**

- `controls.keys` obsahuje kódy kláves (`KeyW`, `Space`, `ShiftLeft`, …). Každá akce může mít víc kláves a tabulka v menu se podle toho přepíše sama.
- Rozhlížení je jen klávesou V (`keys.freeLook`). Tlačítka myši pro něj přidáš do `controls.freeLookButtons` (0 levé, 1 prostřední, 2 pravé), `ctrlClickLook` zapne Ctrl + klik.
- `aimAssist` je přichycení míření hodu k cíli, `passAssist` k spoluhráči pro snadnou přihrávku.
- Když prohlížeč nedovolí zamknout myš (třeba v rámu stránky), řídí se kurzorem jako joystickem: `joystickRate` je rychlost otáčení, `joystickLook` jak moc se při rozhlížení otočí pohled na celou šířku obrazovky.

**Vzhled**

- `palette` obsahuje všechny barvy světa i HUD (i písek `sand`, `sandDark` a kameny tunelů `rock`, `rockDark`).
- `graphics.pixelSize` je velikost pixelu. V menu už není, 1 znamená plné rozlišení, 2 a víc hrubší pixely.
- `graphics.riderScale` je velikost jezdců, kamera je v `camera` (i `walkDistance` a `walkHeight` pro chůzi), rychlost animací v `animation`.
- Pózy jezdců (úhly kloubů) jsou v `src/render/riderPoses.js`, tvary postav v `src/render/riderModel.js`.

**Texty a zvuky**

Texty jsou v `ui.texts`, `ui.actions`, `ui.hints` a `ui.controlHelp`, zvuky jako recepty v `RECIPES` v `src/audio/Sfx.js`.

## 5. Přidání nového triku

1. Do `tricks.list` přidej záznam, třeba `spinOut: { label: 'SPIN OUT', axis: 'yaw', dir: 1, duration: 0.6, cooldown: 0.3, boost: 0.1, shift: 2 }`.
2. Do `controls.keys` přidej klávesu se stejným jménem: `spinOut: ['KeyG']`.
3. Do `ui.controlHelp` přidej řádek, aby byl trik v nápovědě.

## 6. Kde je logika (když config nestačí)

| Soubor | Co dělá |
| --- | --- |
| `core/Simulation.js` | celý zápas bez grafiky: jezdci, míče, pravidla, boti, fáze. Běží v prohlížeči i na LAN serveru |
| `core/Game.js` | stránka kolem simulace: menu, zápas sám nebo v LAN, kamera, zvuky, herní smyčka |
| `core/Input.js` | klávesnice a myš: zamčení myši, joystick, AltGr při psaní |
| `entities/Rider.js` | let, drift, tlumení nad zemí, pád, chůze, lavička, výpad, raketový start (stejné pro hráče i boty) |
| `entities/Comet.js`, `Stinger.js`, `Glint.js` | chování míčů (dotahování přihrávky, navádění Stingeru) |
| `rules/Collisions.js` | srážky jezdců a fauly |
| `rules/Contacts.js` | chytání Cometu, zásahy Stingerem, chycení Glintu |
| `rules/Match.js` | skóre, góly, brankoviště, konec zápasu |
| `control/PlayerController.js` | myš a klávesnice hráče, co dělá levé tlačítko, psané akce |
| `control/commands.js` | akce s míči (hod, odpal, kód): ve hře jednoho hráče hned, v LAN se posílají serveru |
| `control/Tricks.js` | triky a zákroky: otočka, posun o `shift` a `rise`, combo |
| `control/aiBrains.js`, `AIController.js` | rozhodování a řízení botů |
| `control/actions.js` | hod, přihrávka, odpal (sdílí hráč i boti) |
| `net/NetClient.js`, `Mirror.js`, `protocol.js` | LAN na straně prohlížeče: připojení a lobby, zobrazení zápasu ze serveru, formát zpráv |
| `server/lan.mjs`, `MatchHost.js` | LAN server: posílá stránku, lobby a místa, běh zápasu |
| `render/RiderView.js`, `BallViews.js` | co je z jezdců a míčů vidět |
| `render/CameraRig.js` | kamera (i široký pohled Wardena a kamera v tunelu) |
| `world/Pitch.js`, `World.js` | rozměry hřiště, písek, díry a tunely jako data a krajina z nich |
| `ui/Hud.js`, `Menus.js`, `Minimap.js`, `icons.js` | rozhraní, LAN lobby, znaky týmů |
