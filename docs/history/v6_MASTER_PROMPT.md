# Master prompt v6 – Voxel Polo

> Navazuješ na projekt Voxel Polo (three.js, ES moduly, jediný zdroj nastavení `src/config.js`, event bus, stejná pravidla pro hráče i boty, LAN s autoritativním serverem). Zachovej architekturu. **Každá nová hodnota patří do `config.js`, žádná magická čísla v kódu.** Žádné názvy chráněné autorským právem.

**0. Oproti v5**
- Třetí aréna je Tauron Arena Kraków (`arenas.krakow`). Stojí vedle stylizovaného renesančního Krakova kolem roku 1600.
- V aréně s `roam` se před zápasem volně létá: start nad Rynkem, přílet do arény otvorem ve střeše, menu arény a pak zápas. V LAN se nejdřív musí v aréně sejít všichni lidé.

**1. Volný let (fáze `roam`)**
- `Simulation.setup({ …, roam })`: `'city'` postaví lidi na `Region.spawn(i)`, `'arena'` je nechá na místě (po zápase). Boti jsou `frozen` na výkopových pozicích. `roamPhysics` hýbe jen lidmi, bez AI, míčů, kontaktů a hodin.
- `updateArrivals` vede `arrived` a vysílá `roam:arrived` a `roam:left`. `gathered` (Simulation i Mirror) znamená, že je v aréně každý člověk.
- Zápas je vždycky nový `setup` bez roam. Pitch i World zůstanou stejné, protože se nemění velikost, týmy ani aréna.
- Stránka:
  - `Game.startMatch` spustí u arény s `roam` `startRoam('city')`, jinak `beginMatch`.
  - `watchArrival` s hysterezí otevře UI stav `'arrival'` (`Menus.showArrival`). V sólu zastaví simulaci, v LAN jezdec visí (`PlayerController.hover`).
  - „Keep flying“ vrátí let. „Start match“ spustí v sólu `beginMatch`, v LAN pošle `net.begin()`.
  - End screen má „Fly around {city}“, které zavolá `startRoam('arena')`.
- HUD v roam:
  - skryje skóre a minimapu (`.hud.is-roam`),
  - kompas k aréně se vzdáleností,
  - jméno nejbližší dominanty (`Region.labels`, `roam.labelRadius`),
  - nápovědy `roam`, `roamWait`, `roamReady`, `gathering`,
  - okraj mapy (`rider.edge === 'edge'`, `texts.mapEdge`).
- LAN:
  - `MatchHost({ …, roam })`. `setupMessage` nese `phase` a u jezdců `at`, snímek nese `ar` (id lidí v aréně).
  - `lan.mjs`: zpráva `begin` platí jen od hosta a jen když `match.gathered`. Pak vznikne nový `MatchHost` bez roam.
  - `Mirror` přebírá `phase`, `at`, `ar` a `pitch.setOpen`.

**2. Otevřený svět ve fyzice**
- `Pitch.region` je `Region` (jen u arény s `roam`), `Pitch.setOpen`/`open`. Když je otevřeno:
  - `confine` hlídá okraj mapy a strop,
  - `groundAt`/`surfaceAt`/`inWater` berou terén a řeky,
  - `pushOffSolids` pracuje i s budovami a skořepinou arény,
  - `clearFlat` odsouvá chodce a upuštěné koště z budov,
  - pravidlo poloviny pro Wardena neplatí.
- `inArena` znamená uvnitř přední zdi hlediště (`arenaShell().base`) a pod střechou.
- `world/solids.js`: `boxOffset`, `cylinderOffset`, `pushOutFlat`, `bounceOff`, `removeInto` a `SolidGrid` (mřížka po `roam.grid` m). Používá je Pitch (lavičky) i Region.
- `world/terrainShape.js` je čistý terén: kopce, jezero, `bumps` (dome/cone/mesa), řeky a příkopy vyhloubené podle `terrain.water`, `fixed` (neškáluje se s hřištěm). `Terrain` z něj dědí mesh; `smooth` znamená indexovaný mesh pro velkou mapu.
- `CameraRig.keepClear` v otevřeném světě nedrží kameru u hřiště, jen ji vytlačí ze země a z budov.

**3. Město (`world/krakow/`)**
- `plan.js` (`cityPlan(cfg)`, cache podle configu) je deterministický a bez DOM, takže běží i na serveru. Staví:
  - řeky a příkopy,
  - `TerrainShape`,
  - dominanty (`landmarks.js`, díly v jejich rámu otočené o `yaw`),
  - hradby (segmenty, věže, brány na průsečících s ulicemi `gates`, vnější zeď, můstky přes příkop),
  - domy po obvodu bloků sítě `grid` (mimo `squares`, dominanty, brány a vodu),
  - statky a stromy za hradbami (mimo náměstí arény),
  - jména míst,
  - mřížku pevných těles (střechy a kužele jako nižší či užší tělesa, `city.roof`).
- Díl je `{ kind, p (střed dole), s: [š, v, h], yaw, c, solid }`. Druhy jsou box, cylinder, octagon, cone, spire, pyramid, prism (sedlová střecha) a dome.
- `City.js`: jeden InstancedMesh na druh dílu, stromy a vodní pásy podél řek na `water.level`.
- `arenas/Krakow.js`:
  - terén s mozaikou polí, čtvrtěmi a zelenými svahy,
  - dlážděné náměstí (`DRAW_ORDER.ground` + půl),
  - hlediště ve dvou patrech s LED ribbonem a sektory fanoušků (`ellipseCrowd` z `geometry.js`, sdílené s Koloseem),
  - vyboulená fasáda s posouvanou LED texturou v barvách týmů,
  - střešní prstenec s trámy,
  - reklamy na fasádě a na ribbonu.
- Per aréna: `view.far` (kamera), `clouds` (přepis `world.clouds`), `terrain.size/segments/smooth/fixed`.

**4. Dodávka**
- `npm run build`. README popisuje arénu Kraków, volný let a jak přidat další město.
- Hotovo znamená, že build projde a projdou headless kontroly:
  - zápasy botů ve všech 3 arénách, velikostech a obtížnostech,
  - sólo roam: start, kompas, přílet, menu, start zápasu; kolize s budovou,
  - LAN se dvěma prohlížeči: roam, `ar`, `begin` až po shromáždění, pak odpočet,
  - screenshoty města, arény a obou starších arén.
