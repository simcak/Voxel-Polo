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
- **Pozor na uložené volby.** Tým, soupeř, role, obtížnost, aréna, hřiště a jméno z menu a citlivost, invert a hlasitost z pauzy si prohlížeč pamatuje (localStorage, klíč `skyhoop.settings.v1`). Mají přednost před výchozími hodnotami v configu. Když změníš třeba `world.defaultArena` nebo `pitch.defaultSize` a nic se neděje, přepni to v menu nebo tu položku smaž (DevTools → Application → Local Storage).

## 2. Hra po místní síti (LAN)

Víc lidí hraje jeden zápas, každý na svém počítači. Volná místa hrají boti.

1. Na jednom počítači (server) spusť `npm run lan`. Vypíše adresy, třeba `http://192.168.1.20:8080`.
2. Každý hráč (i ten na serveru) otevře v prohlížeči jednu z vypsaných adres. Na serveru stačí `http://localhost:8080`.
3. V menu se objeví panel **LAN**: napiš jméno a klikni na volné místo (Bot) v jednom z týmů. Kliknutím na svoje místo ho zase uvolníš.
4. **Hostitel** je ten, kdo se připojil první. Jeho volby v menu (tvůj tým, soupeř, obtížnost botů, aréna, hřiště) platí pro celý zápas a jen on vidí tlačítko pro start.
5. Po startu hrají všichni, kdo mají místo. Kdo přijde později, klikne na volné místo a naskočí do běžícího zápasu místo bota.
6. Když někdo odejde (pauza → menu, zavřené okno), jeho jezdce převezme bot.
7. Po konci zápasu se na koncové obrazovce klikne na „Back to the lobby“. Místo ti zůstane a hostitel může spustit další zápas.
8. V aréně **Tauron Arena Kraków** se po startu nejdřív volně létá: všichni začínají vedle sebe nad Rynkem a vidí se navzájem. Kdo doletí do arény, uvidí seznam, kdo už tam je. Hostitel spustí zápas tlačítkem „Start match“, až jsou v aréně všichni.

Poznámky:

- Port je 8080. Jiný nastavíš proměnnou `PORT`, třeba `PORT=9000 npm run lan` (Windows: `set PORT=9000 && npm run lan`).
- Když se ostatní nepřipojí, povol Node.js ve firewallu serveru (Windows se na to při prvním spuštění zeptá) a ověř, že jste ve stejné síti.
- Server je rozhodčí: skóre, míče, boti, srážky, chytání Stingerů i trestná střílení běží na něm. Svého jezdce řídí každý u sebe, takže vlastní ovládání nemá zpoždění.
- Zpomalení při psaní (`typing.slowMo`) v LAN nefunguje, čas běží všem stejně.
- Publikovaná verze hry (artefakt) a `dist/skyhoop.html` otevřený dvojklikem jsou jen pro jednoho hráče. LAN panel se ukáže, jen když stránku posílá LAN server.

## 3. Mapa configu

| Sekce | Co ovládá |
| --- | --- |
| `match` | na kolik bodů se hraje (`targetScore`), kdy přijde Glint, zpomalení po gólu, volitelný časový limit (`maxMinutes`), raketový start (`rocketStart`) |
| `rules` | brankoviště s vodou (`creaseDepth`), odraz neplatné střely, jistý míč po chycení (`possession`), faul na Wardena, lavička a trestné střílení (`penalty`), nová role Trackera po Glintu (`afterGlint`) |
| `teams` | čtyři týmy: název, znak (`crest`), barvy dresu a barvy Wardena (`wardenKit`) |
| `lineup` | kolik hráčů které role tým má |
| `roles` | rychlost, zatáčení, dosah chytání, hmotnost; u Wardena vznášení, úkrok, couvání, vlastní polovina, zákroky, čas na rozehrání |
| `flight` | rychlosti, zrychlení, přilnavost, náklon, přemety a let hlavou dolů (`loop`), boost, omráčení, zatáčení při dojezdu |
| `drift` | kdy začne a skončí smyk, samovolné zatáčení, jiskry, mini-turbo |
| `physics` | srážky jezdců (i s rámy terčů a lavičkami): odraz, odkud náraz přišel (`hit`), zpomalení, kdy vypadne míč, kdy omráčí, spoluhráči, změkčení při barrel rollu |
| `shove` | výpad na soupeře (dosah, kužel míření, síla, cooldown) |
| `reach` | natažení pro Comet a Glint, kdy levé tlačítko sahá po míči, dojezd po minutí |
| `ground` | tlumení nad zemí, pád z koštěte, chůze (i pomalejší ve vodě), vzlet, ochrana po lavičce |
| `controls` | klávesy, citlivost myši, rozhlížení, joystick bez zamčené myši, asistence míření a přihrávek |
| `balls` | Comet (hod, přihrávky, dotahování ke spoluhráči), Stingery (koho honí) a Glint |
| `glintFinale` | řádky kódu na konci a čas na jejich napsání |
| `stingerCatch` | chytání Stingeru Swatterem: chytací okno, ideální načasování, kruh v HUD, síla hodu, navádění hozeného Stingeru |
| `typing` | psané akce: slova, časy, přesnost, síla hodu, bublina, okno pro kliknutí na cíl |
| `tricks` | triky a zákroky Wardena (o kolik metrů uhnou) |
| `ai` | obtížnosti a chování botů (přesnost, odkud střílí, napadání nosiče z boku, uhýbání, chytání a krocení Stingerů, trestné střílení, role po Glintu) |
| `pitch` | hřiště: rozměry, terče (`hoops`), zóny bodů (`zones`), voda, čáry, lavičky a jejich díly (`bench`), výkopové pozice, velikosti v menu |
| `world` | co mají všechny arény společné: výchozí aréna, mraky, pyl |
| `arenas` | jednotlivé arény: Meadow (terén, stromy, hory, tribuna, obrazovky), Colosseum (stavba, fanoušci, okolí) a Kraków (Tauron Arena, volný let `roam`, město `city`, řeky `rivers`, dominanty `landmarks`) |
| `crowd` | fanoušci na tribunách: velikost, kartičky, jak často zvedají cedule a mozaiky, texty na nich |
| `ads` | reklamy na obrazovkách a praporech: jak často se střídají a co na nich je |
| `graphics`, `camera`, `animation`, `palette` | vzhled (i výška stínů `shadowLift`), kamera (i široký pohled Wardena, průhledné terče a pohled při trestném střílení), rychlost animací, barvy (i HUD a vody) |
| `audio`, `ui` | hlasitost, fonty, texty, popisky pod zaměřovačem, nápovědy, návody k rolím (`guides`) a tabulka ovládání |

## 4. Nejčastější úpravy

**Týmy**

- Každý tým v `teams` má `name`, `crest` (znak z `src/ui/icons.js`: `supernova`, `eclipse`, `aurora`, `bocal`), barvy dresu `color`, `shade`, `light` a barvy Wardena `wardenKit`.
- Zápas hrají vždy dva týmy: v menu vybereš svůj tým a soupeře.
- Nový tým: přidej záznam do `teams` a použij existující `crest`, nebo nakresli nový znak v `src/ui/icons.js` (objekt `ICONS`: barvy a 8 řádků po 8 pixelech, jméno pak dej do `crest`).

**Arény**

- Hřiště je ve všech arénách stejné (hraje se všude stejně). Aréna je všechno kolem: terén, stavby, fanoušci, reklamy, obloha.
- V menu je volba **Arena**. Výchozí aréna je `world.defaultArena`.
- **Meadow**: kopce, jezero, lesy a hory. Na straně trestných laviček stojí tribuna (`arenas.meadow.grandstand`): `blocks` bloků po `rows` řadách a `seats` fanoušcích. Každý blok je jeden sektor mozaiky, bloky vlevo fandí týmu, který brání levou stranu. Naproti stojí obrazovky (`screens`) pro reklamy.
- **Colosseum**: Koloseum jako nové v roce 80. Podium kolem arény (`podium`), hlediště po patrech (`cavea.tiers`), tři patra oblouků se sochami a atika se stěžni (`facade`), plátěné velarium (`velarium`), císařská lóže (`pulvinar`), reklamní prapory na podiu (`banners`) a Řím kolem (`backdrop`: domy, cypřiše, pinie, akvadukt, Kolos). Fanoušci sedí ve výsečích dolních pater (`crowd`).
- **Kraków** (`arenas.krakow`): Tauron Arena Kraków (2014) na polích východně od renesančního Krakova kolem roku 1600.
  - Aréna (`tauron`) má dvě patra sedadel s LED pásem mezi nimi (`tiers`, `ribbon`) a vyboulenou fasádu z tmavého skla a LED pásů v barvách týmů (`facade`, `led`). Střecha (`roof`) je prstenec s velkým otvorem nad hřištěm, kterým se do arény vlétá. Kolem je dlážděné náměstí (`plaza`).
  - Město se staví samo z configu (`src/world/krakow/plan.js`). Čtvrti (`city.districts`) jsou elipsy s pravidelnou sítí ulic (`grid`). Domy (`city.houses`) stojí po obvodu bloků, některé mají renesanční atiku. Hradby (`city.walls`) mají věže, brány v místech, kde je protínají ulice (`gates`), nízkou vnější zeď a příkop s mosty. Náměstí (`city.squares`) zůstávají volná.
  - Dominanty (`landmarks`) mají jméno, druh modelu (`kind`: `church`, `hall`, `townHall`, `court`, `gate`, `barbican`, `castle`, `den`, `bridge`, `marker`), polohu `at` v metrech od středu Rynku (+x na východ, +z na jih), natočení `yaw` a hlavní rozměry. Patří k nim Sukiennice, radnice s věží, Mariánský kostel, Barbakán s Floriánskou bránou, Wawel s hradem a katedrálou, Kazimierz se synagogou a kostely a kopec Krakusa. Proporce modelů jsou v `src/world/krakow/landmarks.js`.
  - Visla a Stará Visla (`rivers`) jsou lomené čáry vyhloubené do terénu. Kopce (Wawel, Lasota, Krzemionki) jsou `terrain.bumps`.
  - Kde město leží vůči aréně, určuje `roam.origin` (aréna stojí v bodě 0, 0).
- **Volný let** (`arenas.*.roam`): v aréně s `roam` zápas nezačíná hned.
  - Play match (tlačítko „Fly to the arena“) postaví hráče nad Rynek (`roam.spawn`). Boti čekají v aréně a nahoře ukazuje šipka cestu k aréně i vzdálenost. Pod ní se ukazuje jméno místa, nad kterým letíš (`roam.labelRadius`).
  - Nad městem se létá rychleji (`roam.speed`). Okraj mapy je elipsa `roam.bounds`, strop je `roam.ceiling`. Domy, věže, hradby i stěny arény jsou pevné, kamera se jim vyhýbá (`roam.clearRadius`).
  - Kdo vletí do arény otvorem ve střeše, uvidí menu arény: výběr role, „Start match“ a „Keep flying“. Po zápase se dá z koncové obrazovky znovu vyletět nad město („Fly around Kraków“).
- Všechny rozměry arény jsou metry při velikosti hřiště 1 a rostou s ním. Výjimkou je město kolem Krakova: jeho metry jsou skutečné a s hřištěm nerostou. `orbit` je kamera, která krouží za menu, `sky` přebarví oblohu a mlhu. Volitelně `view.far` posune hranici dohledu kamery a `clouds` změní mraky (třeba pro velkou mapu).
- **Nová aréna s volným letem**: přidej do záznamu arény `roam`, `city`, `rivers` a `landmarks` podle Krakova. Scenérie pak vykreslí plán přes `City` (`src/world/krakow/City.js`) a fyzika ho převezme sama (`src/world/Region.js`).
- **Nová aréna**: záznam v `arenas` (`name`, `orbit`, `terrain` a co scenérie potřebuje), modul se scenérií v `src/world/arenas/` a jeden řádek v `src/world/arenas/index.js`. Scenérie postaví, co je kolem hřiště, a vrátí `stands` (sektory sedadel pro fanoušky, v řadách zleva doprava, jak je vidí hřiště) a `adSlots` (plochy pro reklamy). Vzor je `Meadow.js`.

**Fanoušci a cedule** (`crowd`)

- Každých `every` sekund zvedne jeden sektor kartičky, které dohromady tvoří velký nápis (`mosaics`), nebo pár fanoušků zvedne malé cedule (`signs`). Poměr určuje `mosaicChance`, kolik fanoušků zvedne cedule `singleShare`.
- `{team}` se nahradí jménem týmu. Písmena jsou A až Z, číslice, mezera a `! ? . , - ' : ♥` (pixelové písmo v `src/render/pixelFont.js`).
- Po gólu fanoušci střelců skáčou a zvednou `goalMosaic`, při trestném střílení `penaltyMosaics`.
- `tile` je kolik pixelů mozaiky připadá na jednu kartičku. Víc pixelů znamená jemnější písmo.

**Reklamy** (`ads`)

- `list` jsou reklamy, které se na obrazovkách (Meadow) a praporech (Colosseum) střídají po `rotate` sekundách.
- Reklama má `logo` (pixel art z `LOGOS` v `src/render/pixelFont.js`, teď `fortyTwo`), `text`, barvu `color` a pozadí `background`. Stačí text bez loga nebo logo bez textu. Nové logo nakresli do `LOGOS` stejně jako to v něm je (řádky, `#` je pixel).

**Konec zápasu**

- Hraje se, dokud jeden tým nemá aspoň `match.targetScore` bodů (242). Chycený Glint dá `glintPoints` (150), ale zápas pokračuje.
- `match.maxMinutes` je volitelný časový limit: 0 znamená hrát až do cíle, jinak po tolika minutách rozhodne skóre (hodiny pak odpočítávají).
- Jak dlouho to trvá: boti na hřišti Small a Standard zhruba 11 až 22 minut, Large 23 až 42, Huge 44 až 90 a Giant i přes dvě hodiny. Když chceš kratší zápasy, sniž `targetScore` nebo nastav `maxMinutes`.

**Brankoviště a platný gól**

- Před terči i za nimi je mělká voda do vzdálenosti `rules.creaseDepth` metrů. Terče svítí červeně, když jsi v ní s Cometem.
- Gól platí jen ze střely zpoza vody. Střela z brankoviště se od terče odrazí (`deniedBounce` je kolik rychlosti jí zbyde), proletět terčem s míčem v ruce se nepočítá nikdy.
- Ve vodě se chodí pomaleji: `ground.waterWalk` násobí rychlost chůze, `ground.splash` je jak často to cáká. Jak vysoko je hladina, určuje `pitch.waterDepth`.
- Boti nosí míč na `ai.shotSpot` metrů za vodu a střílí odkudkoli do `ai.shotRange`.

**Terče a body**

- Na každé straně jsou čtyři plovoucí terče do kosočtverce: nahoře, vlevo, vpravo a dole (`pitch.hoops`: pozice `z`, výška `height`, velikost `radius`).
- Každý terč je čtverec otočený o 45° (kosočtverec). `radius` je vzdálenost od středu do rohu.
- Rám terče je pevný (`hoopRim` je polovina jeho tloušťky). Jezdci od něj odskočí a zakolísají, míče se odrazí (`rimBounce`).
- Uvnitř rámu je terč, který vidí jen hráč, který drží Comet (na soupeřových terčích). Body určují zóny `pitch.zones` (menší kosočtverce): střela skrz vnitřní část `within` dá `points`, `label` je nápis při gólu a `color` barva zóny.

**Faul na Wardena, lavička a trestné střílení**

- Warden ve svém brankovišti je chráněný.
- `rules.foul.minImpact` je od jaké síly je faul výpad (levé tlačítko), `bumpImpact` od jaké síly je faul obyčejný náraz.
- Po faulu zazní píšťalka, objeví se nápis FOUL! a hra se na `showTime` sekund zpomalí (`slowMo`). Faulující mezitím odletí po oblouku (`benchArc` metrů vysoko, za `benchTravel` sekund) na lavičku u středové čáry (`pitch.bench`) a sedí tam `benchTime` sekund. `ground.benchInvuln` je jak dlouho ho po návratu netrefí Stinger.
- Pak faulovaný tým střílí **trestné střílení** (`rules.penalty`). Během `setup` sekund všichni doklouzají na svá místa: střelec (člověk, jinak bot striker) `distance` metrů před soupeřovou vodu do výšky `height`, ostatní na výkopové pozice. Proti střelci je jen soupeřův Warden, Stingery odpočívají a čas zápasu stojí.
- Když se objeví SHOOT!, střelec se může otáčet a házet, ale ne létat. Na střelu má `time` sekund (pak Comet dostane Warden). Letící střela je zpomalená (`shotSlowMo`) a po hodu se `after` sekund čeká, než se hraje dál. Boti míří `ai.penaltyAim` sekund.
- Kamera ukazuje trestné střílení přes rameno střelce (`camera.watch`), přechody jsou plynulé.
- Lavičky jsou pevné jako rámy terčů: jezdci od nich odskočí, míče se odrazí. Díly lavičky (paluba, zábradlí, sloupky, vlaječky, opěradlo) jsou v `pitch.bench.parts`.

**Warden**

- `roles.warden.idleSpeed: 0` znamená, že se bez plynu vznáší na místě. W letí dopředu, S dozadu (`reverseSpeed`), A a D je úkrok (`strafe` násobí `flight.strafeSpeed`).
- `holdTime` je kolik sekund má po chycení Cometu na klidné rozehrání. Nikdo ho nesmí napadnout (kolem něj je bublina). Hází myší nebo psanou přihrávkou (T). Když to nestihne, míč přihraje sám nejlepšímu spoluhráči.
- `boostRegen` je dobíjení boostu časem, `ownHalfOnly` ho drží na vlastní polovině (u středové čáry se ukáže hláška).
- `tricks` přemapuje klávesy Q, E, R a F na zákroky `diveLeft`, `diveRight`, `diveUp` a `diveDown` v `tricks.list`.
- Kamera: `camera.warden` určuje, o kolik dál (`distance`, `height`) a o kolik širší (`fov`, stupně navíc) je pohled nad vodou vlastního brankoviště. Nad vodou platí naplno až k terčům (i za nimi), za vodou se během `fade` metrů plynule vrací k normálu, `blend` přechod ještě časově vyhlazuje. Kamera se přitom klidně dívá skrz vlastní terče: terč, který stojí mezi kamerou a tvým jezdcem, zprůhlední (`camera.seeThrough`). A kamera tě nikdy neztratí ze záběru: tvůj jezdec zůstane do `camera.keepInView` poloviny záběru od středu.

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

**Swatter: chytání Stingerů** (`stingerCatch`)

Stingery honí všechny jezdce a snaží se je srazit (`balls.stinger.bias` určuje, koho mají radši). Swatter je nepálkuje, ale chytá. Návod je ve hře v pauze (návod pro tvou roli) a v menu pod „How to play“ (návody všech rolí, `ui.guides`). Swatter vidí značky všech volných Stingerů do `cueRange` metrů.

- Když na Swattera letí Stinger, objeví se kolem něj `cue` sekund před kontaktem kruh, který se zmenšuje. Klikni (levé tlačítko nebo J), když se potká s vnitřním kruhem.
- Kliknutí zvedne ruce na `window` sekund. Stinger, který v té době doletí do `radius` metrů zepředu (do `cone` stupňů), je chycený, jinak zasáhne. Nejlepší chycení je při kliknutí `ideal` sekund před kontaktem. O `tolerance` sekund vedle klesne kvalita na `floor`. Prázdné ruce stojí chvilku bez kontroly (`missRecover`).
- Chycený Stinger se v rukou cuká. Napiš slovo a zkrotíš ho (překlepy snižují kvalitu). Když to nestihneš, vytrhne se a zasáhne tě.
- Pak klikni na soupeře, na kterého ho hodíš. Rychlost hodu je mezi `powerMin` a `powerMax` podle rychlosti psaní. Kvalita hodu je načasování chycení × kvalita psaní × načasování kliku.
- Hozený Stinger `time` sekund pronásleduje cíl (`homing`) a míří tam, kde soupeř bude, až doletí (nejvýš `maxLead` s dopředu). Zatáčí po kruhu o poloměru `radius` metrů: od `radius[0]` u nejhoršího hodu po `radius[1]` u dokonalého, stejně ostře při jakékoli rychlosti. `clicked` platí, když jsi na soupeře klikl, `picked`, když cíl vybrala hra, `bot` u botů. Špatnému hodu se dá uletět prudkou zatáčkou. Barrel roll zámek zruší, ale hod aspoň `grip` dobrý se po výkrutu vrátí (`null`: nikdy). Hozený Stinger může chytit soupeřův Swatter.
- Boti: `ai.levels.*.catchError` je o kolik sekund se nejvýš spletou v načasování, `tameTime` a `tameSuccess` jak dlouho krotí a jak často to zvládnou, `stingerThrow` přesnost hodu.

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

- `pitch.sizes` obsahuje velikosti v menu. `scale` násobí trávník, prostor pro let i celou arénu kolem. Přidat vlastní: `{ id: 'giant', name: 'Giant', scale: 2 }`.
- `pitch.defaultSize` je výchozí volba (a pozor na uloženou volbu, viz bod 1).
- Terče zůstávají stejně velké. Jak se posunou určují `hoopHeightFollow` (výška), `hoopDistanceFollow` (vzdálenost od středu) a `hoopSpacingFollow` (rozestup terčů do stran). Hodnota 1 znamená stejně jako hřiště, 0 vůbec.
- Základní rozměry při `scale: 1` jsou v `pitch.surface`, `pitch.bounds` (i strop `top`) a `pitch.hoopX`. Kolem hřiště je neviditelná stěna na elipse `bounds`, míče se od ní odrážejí.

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
2. míč v dosahu (Stinger letící na Swattera, Glint u Trackera, volný Comet u ostatních) = chycení nebo natažení,
3. soupeř pod zaměřovačem a blízko = výpad (nikdy ne na chráněného Wardena),
4. jinak nic, ať tě zbytečný klik nepotrestá dojezdem.

`reach.tryRange` určuje, jak blízko musí míč být, aby klik sáhl po něm. Popisky jsou v `ui.actions`.

**Srážky a výpad**

- Náraz se chová jako ve skutečnosti a záleží, odkud přijde. Jak tvrdě ho jezdec cítí, je změna rychlosti × váha směru (`physics.hit`):
  - z boku (`side`) ho vyhodí z kurzu, zpomalí (`sideSlow`, nejvýš `maxSideLoss`) a vyrazí mu Comet,
  - čelně (`front`) oba prudce zabrzdí nebo se od sebe odrazí, míč vypadne jen při tvrdé srážce,
  - zezadu (`rear`) ho jen postrčí dopředu.
- Z tvrdosti nárazu `bumpDv` je zakolísání, `knockDv` vyražený Comet a `stunDv` omráčení. `bumpRecover` a `knockRecover` jsou jak dlouho po nárazu jezdec dojíždí bez kontroly.
- Nárazy mezi spoluhráči jsou měkčí (`physics.teammate`), spoluhráč míč prakticky nevyrazí.
- Míč jistě v rukou: `rules.possession.secure` sekund po chycení Comet nevyrazí žádný náraz ani výpad (jen omráčení). Kdo o míč přišel, nechytí ho zpátky `lostHands` sekund.
- `shove.speed` a `shove.cooldown` jsou síla a frekvence výpadu, `shove.range` a `shove.cone` odkud se dá mířit. Když by výpad šel z boku, pod zaměřovačem svítí „SIDE RAM“.
- Boti napadají nosiče jen po jednom (`ai.pressers`). Přiletí mu k boku (`flankOffset`), počkají, až míč přestane být jistý, a narazí ramenem, když je úhel dost boční (`ramSide`). Spoluhráči drží od svého nosiče odstup `carrierSpace`.
- Hmotnost rolí je v `roles.<role>.mass`.
- Boti se vyhýbají ostatním (`ai.personalSpace`, `swerveLead`) i rámům terčů a lavičkám (`ai.rimSpace`).

**Pád z koštěte a chůze**

- Nad zemí koště samo brzdí pád: `ground.cushionHeight` odkud a `ground.cushion` jak silně. Shodí tě jen strmý a rychlý let do země (`ground.crashSpeed`) nebo dopad v omráčení.
- `dazeTime` je jak dlouho ležíš, `walkSpeed` rychlost chůze, `waterWalk` zpomalení ve vodě a `broomSlide` jak daleko koště odletí. Vstaneš čelem ke koštěti, stačí držet W. Koště na zemi označuje svítící kruh.

**Glint a Tracker**

- Glint je poletující světle fialová kostička (`palette.glint`, vzhled v `balls.glint.look`).
- Tracker nemá žádnou šipku ani vzdálenost ke Glintu, musí ho najít sám.
- `reach.glintRadius` je dosah natažení, `reach.recover` dojezd po minutí.
- `balls.glint.jukeRadius` a `jukeCooldown` určují, kdy Glint uhne, `visibleFor` a `hiddenFor` jak dlouho je vidět a jak dlouho schovaný.
- Glint se unavuje. Po úprku (`burstTime` sekund výdrže) je zadýchaný a letí jen `windedSpeed`, dokud nenabere `recoverAt` výdrže: to je chvíle ho chytit. Čím déle honička trvá, tím je pomalejší (za `tireTime` sekund plně unavený, rychlost × `tiredFactor`).
- Kód na konci: `glintFinale.lines` je seznam řádků, stačí přidat vlastní. Čas na napsání je `baseTime + perChar × délka řádku`.
- Po zapečetění dostane tým `match.glintPoints` a zápas běží dál. Tracker hraje dál v jiné roli: hráč si během `rules.afterGlint.choiceTime` sekund vybere klávesou 1 nebo 2 (`controls.keys.pickRole1/2`) jednu z `afterGlint.roles`, jinak dostane `default`. Bot rovnou `ai.afterGlintRole`.
- Glint se pak na `balls.glint.respawnAfter` sekund schová a vrátí se pro Trackera druhého týmu. Když už žádný Tracker nezbývá, zmizí nadobro.

**Psaní**

- `typing.words` jsou slova, `typing.tiers` určuje, jak dlouhé slovo dostaneš podle délky přihrávky (nebo vzdálenosti soupeře při krocení Stingeru).
- `typing.aimWindow` je čas na kliknutí na cíl, `timingPenalty` ztráta přesnosti za pozdní klik, `minPower` síla hodu při nejpomalejším psaní.
- `typing.slowMo`: 1 znamená bez zpomalení, 0.3 zpomalí čas při psaní (jen ve hře jednoho hráče).
- `typing.bubble` zapíná ochrannou bublinu při psaní. Praskne jen od Stingeru, který hodil soupeř.
- Psát jde i znaky přes AltGr (Windows) a Option (Mac).

**Obtížnost soupeřů**

- `ai.levels.easy`, `normal` a `hard`: reakční doba, rychlost, přesnost přihrávek a střel, uhýbání, šance chytit Glint, výpady, úspěšnost psaní kódu, chytání a krocení Stingerů a raketový start.
- `ai.personalSpace` a `swerveLead` určují, jak brzy boti uhýbají ostatním, `hoverRange` odkdy se Warden vznáší a jen uskakuje čelem ke hře.

**Ovládání**

- `controls.keys` obsahuje kódy kláves (`KeyW`, `Space`, `ShiftLeft`, …). Každá akce může mít víc kláves a tabulka v menu se podle toho přepíše sama.
- Stoupání je Shift, boost je mezerník (`keys.up`, `keys.boost`).
- Myší nahoru nebo dolů se dá udělat přemet a letět hlavou dolů (`flight.loop`). Hlavou dolů myš zatáčí pořád tak, jak to vidíš na obrazovce, a kamera se s tebou otočí. `loop: false` vrátí dřívější omezení na `maxPitch`.
- Rozhlížení je jen klávesou V (`keys.freeLook`). Tlačítka myši pro něj přidáš do `controls.freeLookButtons` (0 levé, 1 prostřední, 2 pravé), `ctrlClickLook` zapne Ctrl + klik.
- `aimAssist` je přichycení míření hodu k cíli, `passAssist` k spoluhráči pro snadnou přihrávku.
- Když prohlížeč nedovolí zamknout myš (třeba v rámu stránky), řídí se kurzorem jako joystickem: `joystickRate` je rychlost otáčení, `joystickLook` jak moc se při rozhlížení otočí pohled na celou šířku obrazovky.

**Vzhled**

- `palette` obsahuje barvy světa i HUD (i vodu brankoviště `shallows`, `shallowsLight`, zvýraznění v HUD `highlight`). Barvy Kolosea jsou v `arenas.colosseum.colors`.
- Ploché vrstvy hřiště (trávník, čáry, voda brankoviště, čára brankoviště, stíny) se kreslí přes sebe v pevném pořadí (`DRAW_ORDER` v `render/Renderer.js`), ne podle hloubky. Proto nic z nich neproblikává ani z dálky. Jen stíny se vznášejí `graphics.shadowLift` metru nad zemí, aby je schovali jezdci, kteří jsou před nimi. Díly laviček se nikdy nepotkávají stejnou plochou (buď na sobě stojí, nebo se o pár cm překrývají).
- `graphics.pixelSize` je velikost pixelu. V menu už není, 1 znamená plné rozlišení, 2 a víc hrubší pixely.
- `graphics.riderScale` je velikost jezdců, kamera je v `camera` (i `walkDistance` a `walkHeight` pro chůzi), rychlost animací v `animation`.
- Pózy jezdců (úhly kloubů) jsou v `src/render/riderPoses.js`, tvary postav v `src/render/riderModel.js`.
- Minimapa v pravém dolním rohu je kreslená v měřítku: prostor letu, trávník, voda, terče, lavičky, jezdci, Stingery a Comet (i v rukou nosiče). Hráč je šipka a vždy útočí doprava.

**Texty a zvuky**

Texty jsou v `ui.texts`, `ui.actions`, `ui.hints` a `ui.controlHelp`, texty cedulí v `crowd`, reklamy v `ads`, zvuky jako recepty v `RECIPES` v `src/audio/Sfx.js`.

## 5. Přidání nového triku

1. Do `tricks.list` přidej záznam, třeba `spinOut: { label: 'SPIN OUT', axis: 'yaw', dir: 1, duration: 0.6, cooldown: 0.3, boost: 0.1, shift: 2 }`.
2. Do `controls.keys` přidej klávesu se stejným jménem: `spinOut: ['KeyG']`.
3. Do `ui.controlHelp` přidej řádek, aby byl trik v nápovědě.

## 6. Kde je logika (když config nestačí)

| Soubor | Co dělá |
| --- | --- |
| `core/Simulation.js` | celý zápas bez grafiky: jezdci, míče, pravidla, boti, fáze (i faul, trestné střílení a volný let `roam` před zápasem), změna role po Glintu. Běží v prohlížeči i na LAN serveru |
| `core/Game.js` | stránka kolem simulace: menu, zápas sám nebo v LAN, kamera, zvuky, herní smyčka |
| `core/Input.js` | klávesnice a myš: zamčení myši, joystick, AltGr při psaní |
| `entities/Rider.js` | let, drift, tlumení nad zemí, pád, chůze, lavička, výpad, chytací okno Swattera, raketový start (stejné pro hráče i boty) |
| `entities/Comet.js`, `Stinger.js`, `Glint.js` | chování míčů (dotahování přihrávky, Stinger v rukou a navádění hozeného Stingeru) |
| `rules/Collisions.js` | srážky jezdců podle směru nárazu a fauly |
| `rules/Contacts.js` | chytání Cometu, chycení a zásahy Stingerem, chycení Glintu |
| `rules/Match.js` | skóre, góly podle zón terče, brankoviště, konec zápasu |
| `control/PlayerController.js` | myš a klávesnice hráče, co dělá levé tlačítko, psané akce, krocení Stingeru, trestné střílení |
| `control/commands.js` | akce s míči (hod, hod Stingerem, kód): ve hře jednoho hráče hned, v LAN se posílají serveru |
| `control/Tricks.js` | triky a zákroky: otočka, posun o `shift` a `rise`, combo |
| `control/aiBrains.js`, `AIController.js` | rozhodování a řízení botů |
| `control/actions.js` | hod, přihrávka, chycení, zkrocení a hod Stingerem (sdílí hráč i boti) |
| `net/NetClient.js`, `Mirror.js`, `protocol.js` | LAN na straně prohlížeče: připojení a lobby, zobrazení zápasu ze serveru, formát zpráv |
| `server/lan.mjs`, `MatchHost.js` | LAN server: posílá stránku, lobby a místa, běh zápasu |
| `render/RiderView.js`, `BallViews.js` | co je z jezdců a míčů vidět |
| `render/CameraRig.js` | kamera (i široký pohled Wardena a pohled přes rameno při trestném střílení) |
| `render/pixelFont.js` | pixelové písmo a loga pro cedule, reklamy a čísla na terčích |
| `world/Pitch.js` | hřiště jako data: rozměry, kosočtvercové terče a jejich pevné rámy, zóny, voda, pevné lavičky, výkopové pozice |
| `world/World.js` | vše, co je vidět: obloha, trávník s čarami a vodou, lavičky, mraky, a aréna kolem |
| `world/Hoops.js`, `Crowd.js`, `AdBoards.js` | terče (i terč jen pro střelce), fanoušci s kartičkami a mozaikami, reklamní plochy |
| `world/Terrain.js`, `terrainShape.js`, `geometry.js` | terén arény jako mesh a jako čistá čísla (kopce, jezero, samostatné kopce, řeky), pomocné funkce pro stavby na elipsách (i fanoušci po sektorech) |
| `world/solids.js` | pevná tělesa (otočené kvádry, válce), odrazy od nich a mřížka pro rychlé hledání |
| `world/Region.js` | volný let jako fyzika: terén a voda města, okraj mapy, strop, pevné budovy, stěny arény, kdo je v aréně, start nad Rynkem. Běží i na LAN serveru |
| `world/krakow/` | renesanční Krakov: plán města ze configu (`plan.js`), modely dominant (`landmarks.js`) a jejich vykreslení (`City.js`) |
| `world/arenas/` | scenérie arén (`Meadow.js`, `Colosseum.js`, `Krakow.js`) a jejich seznam (`index.js`) |
| `ui/Hud.js`, `Menus.js`, `Minimap.js`, `icons.js` | rozhraní (i kruh pro chytání Stingeru), menu a LAN lobby, minimapa, znaky týmů |
