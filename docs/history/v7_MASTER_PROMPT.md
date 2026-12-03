# Master prompt v7 – Voxel Polo

> Navazuješ na projekt Voxel Polo (three.js, ES moduly, jediný zdroj nastavení `src/config.js`, event bus, stejná pravidla pro hráče i boty, LAN s autoritativním serverem). Zachovej architekturu. **Každá nová hodnota patří do `config.js`, žádná magická čísla v kódu.** Žádné názvy chráněné autorským právem.

**0. Oproti v6**
- Košťata nahradily závodní skútry s tryskami. Chytač (Tracker) a Glint jsou pryč, hraje se 6 na 6 (`lineup`: 3 Strikeři, Warden, 2 Gunneři).
- Odrážeči (Swatter) a volné Stingery jsou pryč. Gunner sbírá majáky, psaním nabíjí naváděné střely a střílí je po soupeřích.
- Místo čtyř kosočtvercových terčů brání každý tým jednu velkou bránu tvaru `<=>`. Hřiště je kulatější (1,2 : 1).
- Warden se ovládá v rovině brány. Nosič míče je pomalejší, mimo arénu je boost nekonečný.
- Den a noc, Koloseum uprostřed antického Říma s volným letem, detaily měst podle vzdálenosti (LOD) a mapa města.
- `match.targetScore` je 70 (bez Glintu).

**1. Skútr**
- `CONFIG.scooter`:
  - díly (`parts`: kvádr, vytažený profil nebo válec, `mirror`, barvy dresu nebo `scooter.colors`);
  - plameny trysek (`jets`);
  - lišty na střely (`rails`).
- `render/scooterModel.js` sloučí tělo do jednoho meshe s barvami ve vrcholech a přidá dvě skupiny plamenů. Ty se škálují podél své osy podle rychlosti, boostu a vznášení.
- `riderModel.js` slučuje kvádry každého kloubu do jednoho meshe (méně draw callů). `kitOf(team, role)` vrací dres.
- `RiderView`:
  - skútr na zemi po pádu, kruh u něj;
  - plameny se třesou a při stallu prskají;
  - střely na lištách podle `rider.ammo.length`.
- Přejmenování: `broomPos/broomYaw` → `scooterPos/scooterYaw`, `ground.broomSlide` → `scooterSlide` (+ `slideShare`, `mountLift`).
- Výfuk efektů jde z trysek (`Game.exhaust`). `Sfx` má hukot motoru a pípání varování před střelou (`audio.engine`, `audio.alarm`).

**2. Hřiště a brána `<=>`**
- `pitch.surface` 92×77, `bounds` 106×88.
- `pitch.goal { x, height, width, span, tip, rim }`, `pitch.goalFollow { height, distance, size }`, `pitch.goalLook` (terč, pruh, záře, záblesk, `blockedTint`).
- `world/polygon.js` (čisté počty):
  - `goalOutline`, `polygonEdges`, `offsetPolygon` (zkosené rohy);
  - `gauge` (0 střed, 1 hrana, lineární, takže zóny jsou zmenšené tvary);
  - `edgeDistance`, `nearestOnOutline`.
- `Pitch`:
  - `goals[team]` / `goalOf` / `rivalGoalOf` / `allGoals`, `goalShape` (face, centre, outer, edges, halfWidth/Height);
  - `goalX`; `faceOffset` přes `gauge`; `rimOffset` = vzdálenost od osy rámu;
  - `outsideFrame` (rychlé odmítnutí v `pushOffSolids`);
  - `goalSpot(goal, across, up)`, `goalAim(goal, origin, dir, margin, inside)`.
  - `hoops`, `hoopX`, `frameSize` a `hoopSpan` zmizely.
- `world/Goals.js` (místo `Hoops.js`):
  - rám a pruh z `ExtrudeGeometry` polygonu s dírou;
  - textura terče podle `gauge` se správným poměrem stran;
  - záře pod spodní hranou;
  - průhlednost: průsečík úsečky kamera–hráč s rovinou brány uvnitř vnějšího obrysu + `seeThrough.margin` (i pod branou, kde visí záře).
- `Match`: jedna brána na stranu, událost `goal`/`goal:denied` nese `goal`, v LAN se posílá jen tým. `rules.deniedPush`.
- Míření hráče: hod letí do průsečíku zaměřovače s rovinou brány (`controls.goalAim`), jinak volně (`controls.freeAim`). `AimWindow` má `aimPoint()` pro psanou střelu.
- AI: `bestShotSpot` vybírá z `ai.shotSpots` podle krytí brankářem, bodů zóny (`shotZoneWeight`) a náhody (`shotPick`).
- `World.buildPitch` počítá opakování textur z `pitch.texture`. Meadow má rovinu `terrain.flat` 125×108.

**3. Warden**
- Role může mít vlastní osy kláves: `roles.warden.axes { throttle, strafe, lift }` (výchozí `controls.axes`). Warden má W/S nahoru a dolů, A/D do stran, Shift/C dopředu a dozadu. `PlayerController.axes`.
- Nové volitelné klíče role v `Rider.updateFlight`:
  - `forwardSpeed`, `climb`, `grip`;
  - `boostAxes` (boost zrychlí úkrok a stoupání místo letu boostem);
  - `drift: false`.
- AI:
  - `ai.warden` (line, follow, margin, holdTime, clearOut, shotSpeed/Time/Plane, dive, chase, hover);
  - každou střelu čte o `ai.levels.*.saveError` metrů vedle (jednou na střelu);
  - na zákrok klouže v hover režimu s boostem.
- Nápovědy: `{wardenUp} {wardenDown} {wardenLeft} {wardenRight} {wardenOut} {wardenIn}` (`ui/text.js`).

**4. Gunner, majáky, střely**
- `entities/Beacon.js`:
  - stavy `hidden` / `free` / `claimed`, `timer`;
  - `place` vybírá náhodné místo mimo brankoviště, co nejdál od ostatních (`beacons.tries`, `apart`).
- `entities/Missile.js`:
  - navádění jako dřív hozený Stinger (kruh o poloměru podle kvality, `maxLead`, barrel roll zruší zámek bez `grip`);
  - vybuchne na ničem pevném, na zemi, na okraji nebo po `life`;
  - `id` kvůli LAN.
- `control/actions.js`: `armed` (`sim.armed`: hra a žádná penalta), `claimBeacon`, `loadMissile`, `missileHoming(kind, quality)`, `railPosition`, `fireMissile` (střídá lišty, `cooldowns.fire`), `missileHit`, `missileTargets`, `pickMissileTarget`.
- `rules/Contacts.js`:
  - maják zabere první Gunner (`roles.*.missiles`) s místem na lištách;
  - nárok propadne po `claimTimeout`, nebo když Gunner nemůže letět.
- Zásah `missiles.hit`:
  - vyražený Comet, odhození a zpomalení `Rider.slowBy(factor, seconds)` (efekt pro LAN);
  - krátký dojezd, zrušené psaní na majáku;
  - neomráčí;
  - chráněný Warden střelu zablokuje, bublina praskne.
- `Simulation`:
  - `ctx.beacons`, `ctx.missiles` (pole, znovu přiřazované), `clearMissiles` → `missile:blast`;
  - při penaltě majáky `rest`, střely shoří;
  - `releaseRider` zruší nárok.
- Hráč:
  - událost `beacon:claim` spustí psaní `kind: 'load'` (`TypingChallenge` vybírá slovo podle `length`, strict režim zmizel);
  - příkazy `load` a `fire`;
  - levé tlačítko `fire` má přednost před výpadem;
  - HUD ukazuje munici u karty role, značky majáků, rámeček zaměření a šipky k přilétajícím střelám;
  - vinětu a varování řídí `missileDanger`.
- Boti:
  - `aiBrains.gunner` (maják, cíl, doprovod), `AIController.loading` (`loadTime`, `loadSuccess`, `loadQuality`), `act` `fire` (`fireChance`);
  - úhyb `ai.dodge`.
- `MissileViews` (pool modelů podle týmu), `BeaconView`.

**5. Nosič a boost**
- `rules.carry { speed, boost, turbo }` v `Rider.updateFlight`.
- `roam.infiniteBoost` drží boost plný mimo arénu.
- `flight.boostRegen` je 0,022, Warden 0,12.

**6. Den a noc**
- `CONFIG.daylight`:
  - `cycle`, `modes` (Cycle/Morning/Noon/Evening/Night), `path`;
  - `keys` podle výšky slunce, denní klíč bere palette a `arena.sky`;
  - `horizonFade`, `sun`, `moon`, `stars`, `floodlight`, `lamps`, `windows`.
- `core/DayClock.js` (čistý):
  - sólo: vlastní ho `Game` a čas neresetuje mezi roam a zápasem;
  - LAN: vlastní ho `lan.mjs` (`lobby.day`, host posílá `daytime` v options), čas jde ve snapshotu jako `dt`, `Mirror.dayTime` ho převezme.
- `render/Daylight.js`:
  - kopule s barvami ve vrcholech, slunce a měsíc proti sobě, hvězdy otočené kolem pólu dráhy;
  - mlha a pozadí;
  - světla z `Renderer.lights` (`hemi`, `sun`); směr světla od slunce nebo měsíce, intenzita slábne u obzoru;
  - mraky přes `World.tintClouds`;
  - `night` pro svět.
- `World`:
  - `buildFog`;
  - `buildNightLights`: `SpotLight` nad hřištěm (`decay 0`) a instancované lampy ze `scenery.lamps`, barva off → on podle noci;
  - `update(dt, camera, { dayTime, shooterTeam, focus, detail })`.
- Lampy:
  - Meadow: stožáry (`masts`);
  - Colosseum: ohniště (`braziers`);
  - Tauron: světla pod nosníky střechy (`tauron.lamp`).
- `DRAW_ORDER` má `stars` a `moon`. Menu „Time of day“ je v `settings.daytime`.

**7. Města a antický Řím**
- `world/krakow/` → `world/city/`:
  - `plan.js`: `cityPlan(cfg, scale)` (cache podle cfg a velikosti hřiště);
  - `City.js`;
  - `ground.js` (`cityGround`, sdílená zem měst);
  - `landmarks/index.js` (registr) + `renaissance.js` + `roman.js`;
  - `facades.js`, `details.js`, `CityDetail.js`.
- `world/arenas/shells.js`: `arenaShell(cfg, bounds, scale)` podle `roam.shell` (`tauron`, `colosseum`) vrací base, outer, widest, roof a plaza. Používají ho `Region`, plán i scenérie.
- Plán:
  - náměstí arény je volné, kopce k němu klesají (`TerrainShape` option `clear`, `roam.plazaFade`);
  - dominanty na náměstí se posunou radiálně ven;
  - `grid.yaw` (otočené sítě), `houses.*.roofKind` (`gable`, `hip`), `walls`/`roofs` barevné klíče;
  - `houses[]` (záznamy pro okna a detaily), `wallTops[]`, `aqueducts`, `farms.walls/roof`;
  - `trees.kinds` (round, umbrella, cypress), `district.paved`, `mark` na dílech (mapa);
  - tvary `arch` (průletný oblouk: pro fyziku dva pilíře a pás nahoře) a `vault`.
  - Kraków dává při stejném náměstí (scale 2) přesně stejný plán jako v6 (počet dílů i otisk).
- `arenas.colosseum`:
  - `roam` (Roma, start nad Forem, `shell: 'colosseum'`), `plaza`, `view`, `clouds`;
  - terén se sedmi pahorky, Pinciem a Janiculem, Tibera;
  - čtvrti: insulae a domus, sítě otočené;
  - fora jako náměstí, Aqua Claudia;
  - dominanty v `roman.js`: chrámy (i kruhový), baziliky, Circus Maximus, divadla, lázně, Titův oblouk, Meta Sudans, Kolos, paláce, mauzoleum, pyramida, obelisk, portiky, kamenné mosty, Tiberský ostrov.
  - Polohy jsou ze skutečných souřadnic, ale 1,5× dál od Kolosea.
- `Colosseum.js` staví zem a město z plánu, `backdrop` zmizel.

**8. LOD**
- `CONFIG.detail`: `levels` (base 0 m, high, ultra), `default: 'auto'`, `auto { start, up, down, sample, name }`, `chunk`, `hysteresis`, `budget`, `house`, `wall`, `tree`, `colors`.
- `details.js` (čisté, podle hashe) vyrábí z domů:
  - okna s okenicemi, balkony insulae, krámy nebo dveře;
  - římsy, komíny;
  - k tomu cimbuří hradeb a další koruny stromů.
- `CityDetail`:
  - dlaždice podle `chunk`, stavba nejbližších v časovém rozpočtu;
  - jeden `InstancedMesh` kvádrů a jeden korun na dlaždici;
  - zahození za `radius × hysteresis`.
- `render/Quality.js`: `auto` podle průměrných FPS.
- Volba „City detail“ je v menu i v pauze (`settings.detail`). Fyzika ani LAN detaily nevidí.
- Okna v noci: jeden `InstancedMesh` svítících plošek ze všech domů (`facades.windowsOf`, podíl `daylight.windows.share`, polygon offset). Jsou i v základní grafice, takže v noci LOD neprobliká.

**9. Mapa města**
- `ui/CityMap.js`:
  - jednou předkreslí plán (zem stínovaná podle výšky, čtvrti, řeky, domy, hradby a akvadukty, dominanty, náměstí a aréna);
  - každý snímek vyřízne `ui.cityMap.radius` kolem hráče, sever nahoře;
  - šipka hráče, lidé v LAN, šipka k aréně na okraji.
- Hud ji v roam kreslí místo minimapy hřiště (`.citymap`).

**10. Dodávka**
- `npm run build`. README popisuje všechno výše a jak přidat další město.
- Hotovo znamená, že build projde a projdou tyto kontroly:
  - zápasy botů ve 3 arénách × 5 velikostech × 3 obtížnostech až do cíle (oba týmy skórují, střely zasahují, brankáři chytají);
  - plán Krakova je stejný jako v6;
  - plány měst: domy mimo náměstí arény při všech velikostech, start mimo pevná tělesa;
  - prohlížeč: skútr zblízka, brána a kulaté hřiště ve všech arénách, maják → psaní → střela → zásah, průhledná brána za Wardenem;
  - prohlížeč: pět denních dob ve všech arénách, Řím z několika míst, LOD Base vs Ultra, okna v noci, mapa města;
  - měření kláves Wardena;
  - LAN se dvěma prohlížeči: Řím, roam, shromáždění, `begin`, maják, nabití, střela a zásah synchronní, stejná denní doba.
