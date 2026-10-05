# SKYHOOP

Vzdělávací multiplayerová hra v prohlížeči o finanční gramotnosti. Hráči létají na závodních skútrech s tryskami nad sdíleným městem (antický Řím, renesanční Krakov). Obchodují, podnikají, plní úkoly a učí se pracovat s penězi: daně, půjčky, investice, krypto a hlavně rozpoznávání podvodů. Uprostřed města stojí aréna se sportem SKYHOOP 6 na 6: kdo do ní přiletí, přihlásí se do zápasu (volná místa hrají boti), zahraje si a letí dál po městě. Hra je jen jedno místo otevřeného světa.

Bez serveru (`dist/skyhoop.html` dvojklikem) hra běží offline: létáš nad městem sám a v aréně trénuješ s boty. Online svět, telefon a ekonomika potřebují server (`server/`, viz [server/README.md](server/README.md)).

Skoro vše, co jde ve hře měnit, je v configu: **`src/config.js`** (skládá `CONFIG` z částí v `src/config/`). Texty jsou v `src/texts/`. Pravidla projektu jsou v [docs/CLAUDE.md](docs/CLAUDE.md), kontrola před každým merge v [docs/REVIEW_CHECKLIST.md](docs/REVIEW_CHECKLIST.md).

## 1. Požadavky

- **Node.js 20.12 nebo novější** (server potřebuje `process.loadEnvFile`), npm.
- Prohlížeč s WebGL (Chrome, Firefox, Safari, Edge).
- Pro E2E testy Chromium pro Playwright: jednou `npx playwright install chromium`.

## 2. Instalace a spuštění

```bash
npm install        # jen poprvé (hra, three.js, esbuild; nástroje testů a lintu)
npm run lan        # build + server na http://localhost:8080 (hra, REST /api, realtime /ws); balíčky serveru se nainstalují samy
npm run dev        # vývoj na http://localhost:5173: přebuildí se při uložení a mluví se serverem z `npm run lan`
                   # bez serveru otevři http://localhost:5173/?mocks (mock server v prohlížeči, viz bod 10)
npm run build      # hotová hra do dist/skyhoop.html (hraje se dvojklikem, bez internetu; mocky v ní nejsou)
```

- Po uložení čehokoli v `src/` se hra v `npm run dev` sama přebuildí a stránka obnoví. U změn v `styles/game.css` nebo `index.html` dej F5.
- **`dist/skyhoop.html` a LAN server dostanou změny z configu až po buildu.** `npm run lan` builduje sám, `npm run build` spusť ručně, když hraješ z `dist/`.
- `index.html` dvojklikem nefunguje. Prohlížeč z disku nenačte moduly, použij `npm run dev`.
- **Pozor na uložené volby.** Město, přezdívku a nastavení (citlivost, invert, hlasitost, kvalita grafiky, písmo, barvy, jazyk, denní doba bez serveru) si prohlížeč pamatuje (localStorage, klíč `skyhoop.settings.v1`). Mají přednost před výchozími hodnotami v configu. Když změníš třeba `world.defaultArena`, `daylight.default` nebo `quality.default` a nic se neděje, přepni to v nastavení nebo tu položku smaž (DevTools → Application → Local Storage). Co starší verze ukládaly (tým, soupeř, role, hřiště, boti), se při čtení zahodí.

## 3. Ovládání

Klávesy se mění v `controls.keys` (`src/config/flight.js`), nápověda ve hře je v `ui.controlHelp` (`src/texts/*.js`).

| Klávesa | Co dělá |
| --- | --- |
| myš | řízení (klikni do hry a zamkni myš); levé tlačítko přihrávka, hod, výstřel, natažení, náraz; pravé drž a rozhlížej se |
| W / S | zrychlit / brzdit a vznášet se |
| A / D | úkrok, v zatáčce drift |
| Shift / C, X | stoupat / klesat |
| mezerník | boost |
| H | tempomat: drží plyn bez držení W (S nebo znovu H ho vypne) |
| šipky | zatáčení a sklon bez myši |
| J | totéž co levé tlačítko myši |
| T | psaná přihrávka nebo střela |
| V | drž a rozhlížej se |
| Q / E, R, F | triky: sud vlevo / vpravo, salto vzad, vývrtka |
| Esc | pauza (v otevřeném panelu nejdřív zpět) |
| P, M, G, Enter | nad městem: telefon, mapa města, kolo emotů, vstup do obchodu / rozhovor / start výzvy |
| B, Shift | ve městě: zaparkovat skútr (nízko a pomalu, třeba se S) a jít pěšky, Shift běh; u skútru B zpátky na něj |
| 1 / 2 / 3, Enter, 4, 0 | v aréně: role (útočník, brankář, střelec), přihlásit se a pak připraven, trénink s boty, odhlásit se |
| Esc | v zápase: pauza s tlačítkem Opustit zápas (jezdce převezme bot, ty jsi dál ve městě) |
| F9 | DevPanel (jen vývojový build s mocky) |

**Linux a touchpad:** Linux při držení kláves vypíná touchpad („disable while typing“), takže s drženým W přestane fungovat řízení. Použij tempomat (H), nebo touchpad při psaní povol: `gsettings set org.gnome.desktop.peripherals.touchpad disable-while-typing false` (GNOME; v KDE Nastavení → Touchpad). Hra to pozná (myš se hýbala a s drženými klávesami ztichne na `controls.touchpadHint.quietSec`) a jednou to sama připomene.

## 4. Struktura projektu

```
/
├── index.html, styles/game.css   stránka hry a její styly
├── build.mjs, dev.mjs            build do dist/ a vývojový server (esbuild)
├── review.mjs, eslint.config.js  automatické kontroly (npm run review, npm run lint)
├── dist/                         hotová hra v jednom souboru (commituje se)
├── src/                          hra v prohlížeči (three.js, ES moduly, žádný framework)
│   ├── config.js, config/        CONFIG: jediný zdroj laditelných hodnot, po částech
│   ├── texts/                    texty cs/en položené přes CONFIG
│   ├── core/                     Game (stránka a smyčka), Simulation (zápas bez grafiky), vstup, události, feedback
│   ├── entities/, rules/, control/   jezdci a míče; pravidla, srážky, omezení; ovládání hráče a boti
│   ├── world/, render/, audio/   svět, arény a města (data i 3D); kamera, modely, efekty; zvuky
│   ├── ui/                       DOM rozhraní: menu a nastavení, HUD, panel arény, jmenovky, mapy, telefon (ui/phone/), panely obchodů a dialogů
│   ├── net/, online/, store/     síť (REST, realtime, zápas arény, mocky v net/mock/); online svět; stavy dat
│   └── test/                     unit testy (node --test) a E2E scénáře (test/e2e/, Playwright)
├── server/                       server světa, ekonomiky a arén (i pro LAN): Fastify, ws, SQLite (vlastní package.json, README)
├── shared/                       kontrakt hry a serveru: typy, endpointy, události, konstanty, fixtures
└── docs/                         CLAUDE.md (pravidla), REVIEW_CHECKLIST.md, contract-requests/, history/
```

Podrobně, který soubor co dělá, je v bodě 9 a pro server v [server/README.md](server/README.md).

## 5. Hra po místní síti (LAN)

LAN je tentýž sdílený svět jako online, jen server běží u vás. Každý hraje na svém počítači.

1. Na jednom počítači (server) spusť `npm run lan`. Vypíše adresy, třeba `http://192.168.1.20:8080`.
2. Každý hráč (i ten na serveru) otevře v prohlížeči jednu z vypsaných adres a přihlásí se přezdívkou. Ostatní vidí jen vygenerované jméno.
3. Všichni létají nad stejným městem a vidí se (chůzi, zaparkované skútry, skiny, jmenovky). Zápas se hraje v aréně města: kdo do ní přiletí, vybere roli (1, 2, 3) a přihlásí se (Enter). Týmy se vyrovnají samy, volná místa hrají boti.
4. První přihlášení spustí odpočet (`arena.startDelaySec` v `server/config.js`), když jsou všichni připravení (Enter), zkrátí se. Hrají ti, kdo jsou při startu v aréně.
5. Kdo přiletí během zápasu, přihlásí se a převezme bota. Kdo odejde (Esc → Opustit zápas, zavřené okno), toho převezme bot a sám létá dál po městě.
6. Po zápase přijde zdaněná prémie (v panelu arény a jako upozornění) a všichni jsou dál v aréně, kde skončili.

Poznámky:

- Port je 8080. Jiný nastavíš proměnnou `PORT`, třeba `PORT=9000 npm run lan` (Windows: `set PORT=9000 && npm run lan`).
- Když se ostatní nepřipojí, povol Node.js ve firewallu serveru (Windows se na to při prvním spuštění zeptá) a ověř, že jste ve stejné síti.
- Server je rozhodčí: skóre, míče, majáky a střely, boti, srážky i trestná střílení běží na něm. Svého jezdce řídí každý u sebe, takže vlastní ovládání nemá zpoždění.
- Server drží i denní dobu světa, takže všichni vidí stejnou oblohu (ve městě i v zápase).
- Zpomalení při psaní (`typing.slowMo`) funguje jen v tréninku, v zápase serveru čas běží všem stejně.
- Publikovaná verze hry (artefakt) a `dist/skyhoop.html` otevřený dvojklikem jsou jen pro jednoho hráče: město a trénink.

## 6. Mapa configu

Sekce `CONFIG` jsou podle tématu v souborech `src/config/`: `match.js` (zápas, pravidla, týmy, role), `flight.js` (let, drift, srážky, země, ovládání), `balls.js` (míče, majáky, střely, psaní, triky), `ai.js`, `pitch.js`, `scenery.js` (den a noc, kvalita grafiky a detail měst, společná scenérie), `arenas.js`, `look.js` (fanoušci, reklamy, grafika, skútr, efekty, kamera, barvy, zvuk, UI), `online.js` (online svět a server), `mock.js`.

| Sekce | Co ovládá |
| --- | --- |
| `match` | na kolik bodů se hraje (`targetScore`), zpomalení po gólu, volitelný časový limit (`maxMinutes`), raketový start (`rocketStart`) |
| `rules` | brankoviště s vodou (`creaseDepth`), odraz neplatné střely, jistý míč po chycení (`possession`), zpomalení nosiče míče (`carry`), faul na Wardena, lavička a trestné střílení (`penalty`) |
| `teams` | čtyři týmy: název, znak (`crest`), barvy dresu a barvy Wardena (`wardenKit`) |
| `roamer` | jezdec ve městě: nemá tým ani roli (`team`, `role`), jeho čísla (`profile`) a barvy (`kit`); skin přebarví skútr |
| `lineup` | kolik hráčů které role tým má |
| `roles` | rychlost, zatáčení, dosah chytání, hmotnost; u Wardena osy kláves (`axes`), rychlosti do stran, nahoru a dopředu, vznášení, zákroky, čas na rozehrání; u Gunnera střely (`missiles`) |
| `flight` | rychlosti, zrychlení, přilnavost, náklon, přemety a let hlavou dolů (`loop`), boost, omráčení, zatáčení při dojezdu |
| `drift` | kdy začne a skončí smyk, samovolné zatáčení, jiskry, mini-turbo |
| `physics` | srážky jezdců (i s rámy branek a lavičkami): odraz, odkud náraz přišel (`hit`), výpad počítá z kterékoli strany (`ram`), zpomalení, kdy vypadne míč, kdy omráčí, spoluhráči, změkčení při barrel rollu |
| `shove` | výpad na soupeře (dosah, kužel míření, síla, nejkratší a nejdelší trvání `time` / `maxTime`, cooldown) |
| `reach` | natažení pro Comet, kdy levé tlačítko sahá po míči, dojezd po minutí |
| `ground` | tlumení nad zemí, pád ze skútru, chůze (i pomalejší ve vodě), běh (`runFactor`), parkování (`park`: výška, rychlost, dosah zpátky na skútr), vzlet, ochrana po lavičce |
| `controls` | klávesy (i tempomat `cruise`, parkování a běh, klávesy arény), osy pohybu (`axes`), citlivost myši, rozhlížení, joystick bez zamčené myši, tip pro touchpad na Linuxu (`touchpadHint`), míření do brány (`goalAim`) a asistence přihrávek |
| `balls` | Comet (hod, přihrávky, dotahování ke spoluhráči) |
| `beacons`, `missiles` | majáky nad hřištěm, nabíjení psaním a naváděné střely Gunnera (zásah, zpomalení, navádění, vzhled) |
| `typing` | psané akce: slova, časy, přesnost, síla hodu, bublina, okno pro kliknutí na cíl |
| `tricks` | triky a zákroky Wardena (o kolik metrů uhnou) |
| `ai` | obtížnosti a chování botů (přesnost, jak dobře čte brankář střely, kam míří do brány, napadání nosiče z boku, uhýbání střelám, majáky a střelba Gunnerů, trestné střílení) |
| `pitch` | hřiště: rozměry, brána `<=>` (`goal`, `goalFollow`, `goalLook`), zóny bodů (`zones`), voda, čáry, textury, lavičky a jejich díly (`bench`), výkopové pozice, velikosti (`sizes`, vybírá je `arenas.*.match`) |
| `daylight` | den a noc: délka dne, režimy (v nastavení jen bez serveru), dráha slunce, barvy oblohy a světla podle výšky slunce, měsíc, hvězdy, světlomet a lampy, okna měst |
| `quality` | kvalita grafiky: úrovně low / medium / high / ultra a auto (rozlišení `renderScale` × hustota displeje, dosah detailů měst `cityDetail`, dohled a mlha `viewFar`, podíl fanoušků, částic, hvězd a pylu, dosah ostatních hráčů), co znamenaly staré uložené volby (`legacy`) |
| `detail` | jak se detaily měst stavějí (LOD): dlaždice, časový rozpočet, rozměry oken, dveří, říms, komínů, balkonů a cimbuří |
| `world` | co mají všechny arény společné: výchozí aréna, mraky, pyl |
| `arenas` | jednotlivé arény (každá s pevným zápasem `match`: týmy, velikost hřiště, obtížnost botů): Meadow (terén, stromy, hory, tribuna, obrazovky, stožáry), Colosseum (stavba, ohniště a celý Řím: město kolem `roam`, domy `city`, Tibera `rivers`, akvadukty `aqueducts`, dominanty `landmarks`) a Kraków (Tauron Arena a renesanční Krakov) |
| `crowd` | fanoušci na tribunách: velikost, kartičky, jak často zvedají cedule a mozaiky, texty na nich |
| `ads` | reklamy na obrazovkách a praporech: jak často se střídají a co na nich je |
| `feedback` | kosmetické reakce na události: částice (`bursts`), stopy a jiskry (`trails`), otřesy kamery, dosah zvuků |
| `graphics`, `scooter`, `camera`, `animation`, `palette` | vzhled (i výška stínů `shadowLift`), skútr (díly, plameny trysek, lišty na střely), kamera (i široký pohled Wardena, průhledné branky a pohled při trestném střílení), rychlost animací, barvy (i HUD a vody) |
| `audio`, `ui` | hlasitost motoru, větru a varování před střelou, fonty (pixelové pro nadpisy a čísla, čitelný `fontRead` pro vše, co se čte), velikosti písma `fontSize` a jejich násobky `fontScale`, motivy `themes`, rozsahy posuvníků nastavení (`settingsRanges`), mapa města (`cityMap`: velikost, poloměr, vlastní kontrastní barvy `colors`) |
| `locale` | jazyky hry (`cs` výchozí, `en`) ze sdíleného kontraktu; texty samotné jsou v `src/texts/` (bod 7) |
| `palette.light`, `palette.dark` | barvy čitelných panelů (telefon, dialogy, výsledky, obchody) ve světlém a tmavém motivu, kontrast WCAG AA |
| `scooter.skins` | skiny skútrů (`SKIN_IDS` ze `shared/`): barvy trupu a plamenů, případně dalších dílů |
| `worldPlayers`, `nameTags`, `emotes` | ostatní hráči ve sdíleném světě (kdy celý jezdec, kdy jen značka), jmenovky nad nimi (dosah, výška, kolik naráz, mizení), emoty nad hlavou a kolo emotů (klávesa G) |
| `poi`, `restrictions` | místa ve městě (paprsky a ikony podle druhu, dosah, kdy jde vstoupit klávesou Enter, zvýraznění dražených domů); omezení za nezaplacené daně (`slowed`) |
| `fullMap` | celá mapa města (klávesa M): přiblížení, ikony, písmo a rozestupy popisků (`font`, `labelPad`, `halo`), od kterého přiblížení dominanty, pásma cen (přepínač, výchozí vypnutý), značka místa z úkolu |
| `arenaPanel` | panel arény: jak dlouho zůstane výsledek zápasu, kolik lidí na tým ukáže |
| `phone`, `chat`, `toasts`, `economyUi`, `cryptoChart` | telefon (klávesa P: pořadí aplikací, mapa, deepfake video), psaní NPC, upozornění, peníze (animace coinů, půjčky, pronájem skútru), graf krypta |
| `challenges` | výzvy ve městě: vzhled oblouků, odpočet, dosah objevování, délka žebříčku |
| `server` | odkud jsou data: `mocks` (ve vývoji), `devOrigin`, `apiPath` (ze `shared/`), `wsPath`, časové limity, klíče úložiště |
| `mock`, `devPanel` | jen vývoj: zpoždění, zrychlený čas, scénáře, boti, aréna (odpočet, vymyšlení lidé), prémie a obloha mocku; DevPanel (klávesa F9) |

## 7. Nejčastější úpravy

**Týmy**

- Každý tým v `teams` má `name`, `crest` (znak z `src/ui/icons.js`: `supernova`, `eclipse`, `aurora`, `bocal`), barvy dresu `color`, `shade`, `light` a barvy Wardena `wardenKit`.
- Zápas hrají vždy dva týmy po šesti: tři Strikeři, Warden a dva Gunneři (`lineup`). Které dva týmy hrají v aréně, určuje `arenas.*.match.teams`; ve městě nemá nikdo tým (`roamer`).
- Nový tým: přidej záznam do `teams` a použij existující `crest`, nebo nakresli nový znak v `src/ui/icons.js` (objekt `ICONS`: barvy a 8 řádků po 8 pixelech, jméno pak dej do `crest`).

**Arény**

- Hřiště je ve všech arénách stejné (hraje se všude stejně). Aréna je všechno kolem: terén, stavby, fanoušci, reklamy, obloha a lampy, které v noci svítí.
- V menu se vybírá **město** (arény s `roam`). Výchozí je `world.defaultArena`. Meadow v menu není (nemá město), zůstává pro zápasy botů v testech.
- **Meadow**: kopce, jezero, lesy a hory. Na straně trestných laviček stojí tribuna (`arenas.meadow.grandstand`): `blocks` bloků po `rows` řadách a `seats` fanoušcích. Každý blok je jeden sektor mozaiky, bloky vlevo fandí týmu, který brání levou stranu. Naproti stojí obrazovky (`screens`) pro reklamy, v rozích stožáry se světly (`masts`).
- **Colosseum**: Koloseum jako nové v roce 80, kdy ho otevřeli. Podium kolem arény (`podium`) s ohništi (`braziers`), hlediště po patrech (`cavea.tiers`), tři patra oblouků se sochami a atika se stěžni (`facade`), plátěné velarium (`velarium`), císařská lóže (`pulvinar`), reklamní prapory na podiu (`banners`). Fanoušci sedí ve výsečích dolních pater (`crowd`). Kolem je celý antický Řím (níže).
- **Kraków** (`arenas.krakow`): Tauron Arena Kraków (2014) na polích východně od renesančního Krakova kolem roku 1600.
  - Aréna (`tauron`) má dvě patra sedadel s LED pásem mezi nimi (`tiers`, `ribbon`) a vyboulenou fasádu z tmavého skla a LED pásů v barvách týmů (`facade`, `led`). Střecha (`roof`) je prstenec s velkým otvorem nad hřištěm, kterým se do arény vlétá, pod ním visí světla (`lamp`). Kolem je dlážděné náměstí (`plaza`).
  - Dominanty: Sukiennice, radnice s věží, Mariánský kostel, Barbakán s Floriánskou bránou, Wawel s hradem a katedrálou, Kazimierz se synagogou a kostely a kopec Krakusa.
- **Antický Řím** (`arenas.colosseum`): Koloseum stojí uprostřed města. Místa jsou tam, kde v Římě stála, ale 1,5× dál od Kolosea, protože naše Koloseum je zhruba dvakrát větší než skutečné.
  - Sedm pahorků (Palatin, Kapitol, Aventin, Caelius, Esquilin, Viminal, Quirinal), Pincius a za Tiberou Janiculum jsou `terrain.bumps`. Tibera (`rivers`) teče kolem Tiberského ostrova.
  - Čtvrti (`city.districts`) mají uliční síť otočenou o `grid.yaw` stupňů: Subura, Carinae, Velabrum, Campus Martius, Trans Tiberim, Caput Africae a domy na pahorcích. `insula` jsou činžáky kolem dvora, `domus` nižší domy boháčů (`city.houses`, střecha `roofKind: 'hip'`). Fora a chrám Míru jsou volná náměstí (`city.squares`).
  - Akvadukt Aqua Claudia (`aqueducts`) jde po obloucích přes Caelius. Oblouky se dají proletět.
  - Dominanty (`landmarks`, modely v `src/world/city/landmarks/roman.js`): Forum Romanum s chrámy (Saturn, Castor a Pollux, Vesta, Divus Julius) a bazilikami (Aemilia, Julia), Tabularium, chrám Jupitera na Kapitolu, paláce na Palatinu, Circus Maximus, Titův oblouk, Meta Sudans, Neronův Kolos, Titovy lázně, chrám Claudia, divadla Marcellovo a Pompeiovo, Pantheon, Augustovo mauzoleum se slunečními hodinami, Cestiova pyramida, Tiberský ostrov a kamenné mosty.
  - Druhy modelů: `temple` (i kruhový `round`), `basilica`, `circus`, `theatre`, `baths`, `arch`, `fountain`, `colossus`, `palace`, `mausoleum`, `pyramid`, `obelisk`, `portico`, `stoneBridge`, `island`, `marker`. Krakovské jsou `church`, `hall`, `townHall`, `court`, `gate`, `barbican`, `castle`, `den`, `bridge`.
- **Města obecně** se staví sama z configu (`src/world/city/plan.js`, stejně na každé stránce i na LAN serveru).
  - Čtvrti jsou elipsy s pravidelnou sítí ulic (`grid`, volitelně otočenou `yaw`). Domy stojí po obvodu bloků. Hradby (`city.walls`) mají věže, brány v místech, kde je protínají ulice (`gates`), nízkou vnější zeď a příkop s mosty. Náměstí (`city.squares`) zůstávají volná.
  - Dominanty mají jméno, druh modelu (`kind`), polohu `at` v metrech od středu města (+x na východ, +z na jih), natočení `yaw` a hlavní rozměry. Dominanta, která by stála na náměstí arény, se posune ven na jeho okraj.
  - Kolem arény zůstává volné dlážděné náměstí (u Kolosea `plaza`, u Tauronu `tauron.plaza`) a kopce k němu klesají (`roam.plazaFade`). Tvar arény pro fyziku (`roam.shell`) je v `src/world/arenas/shells.js`.
  - Kde město leží vůči aréně, určuje `roam.origin` (aréna stojí v bodě 0, 0).
- **Město** (`arenas.*.roam`) je hlavní místo hry, aréna je jedno jeho místo na stejném hřišti (svět se při zápase nestaví znovu).
  - Vzlétnout (menu) postaví hráče nad hlavní náměstí (`roam.spawn`). Nahoře ukazuje šipka cestu k aréně i vzdálenost, pod ní jméno místa, nad kterým letíš (`roam.labelRadius`). Vpravo dole je mapa města (`ui.cityMap`).
  - Nad městem se létá rychleji (`roam.speed`) a mimo arénu je boost nekonečný (`roam.infiniteBoost`). Okraj mapy je elipsa `roam.bounds`, strop je `roam.ceiling`. Domy, věže, hradby i stěny arény jsou pevné, kamera se jim vyhýbá (`roam.clearRadius`). Nízko a pomalu jde zaparkovat a chodit (`ground.park`).
  - V aréně se ukáže její panel: role, přihlášení do zápasu, trénink s boty. Zápas arény je pevný (`match`), po něm (i po odchodu) letíš dál z místa, kde byl tvůj jezdec.
- Všechny rozměry arény jsou metry při velikosti hřiště 1 a rostou s ním. Výjimkou jsou města: jejich metry s hřištěm nerostou. `orbit` je kamera, která krouží za menu, `sky` přebarví denní oblohu a mlhu. Volitelně `view.far` posune hranici dohledu kamery a `clouds` změní mraky (třeba pro velkou mapu).
- **Nové město**: přidej do záznamu arény `roam` (i `shell`), `city`, `rivers`, `landmarks`, případně `aqueducts`, a `terrain` s `fixed: true` podle Říma nebo Krakova. Scenérie pak postaví zem přes `cityGround` a město přes `City` (`src/world/city/`), fyzika ho převezme sama (`src/world/Region.js`). Nové druhy dominant se přidávají do `src/world/city/landmarks/`.
- **Nová aréna**: záznam v `arenas` (`name`, `orbit`, `terrain` a co scenérie potřebuje), modul se scenérií v `src/world/arenas/` a jeden řádek v `src/world/arenas/index.js`. Scenérie postaví, co je kolem hřiště, a vrátí `stands` (sektory sedadel pro fanoušky, v řadách zleva doprava, jak je vidí hřiště), `adSlots` (plochy pro reklamy) a `lamps` (světla, která v noci svítí). Vzor je `Meadow.js`.

**Den a noc** (`daylight`)

- Ve sdíleném světě je obloha serverová (`server/config.js` `world.daytime`) a všichni vidí stejnou. Bez serveru je v nastavení volba **Denní doba**: Cycle, Morning, Noon, Evening, Night (`daylight.modes`, výchozí `default`). Cycle začíná v čase `start` a celý den trvá `cycle` sekund, ostatní režimy stojí na čase `at` (0 půlnoc, 0,25 východ slunce, 0,5 poledne, 0,75 západ).
- Slunce vychází ve směru `path.azimuth` a v poledne stojí `path.tilt` stupňů od zenitu. Měsíc jde po stejné dráze o půl dne pozadu, hvězdy (`stars`) se otáčejí s oblohou.
- Barvy oblohy, mlhy, mraků a světla jsou v `keys` podle výšky slunce a plynule se mezi nimi přechází. Denní klíč (`day: true`) bere barvy z `palette` a z `sky` arény. `night` určuje, kdy svítí okna, lampy a světlomet.
- V noci svítí nad hřištěm světlomet (`floodlight`), lampy arén (`lamps`) a okna ve městech (`windows`: barva, kolik oken svítí).

**Kvalita grafiky a detaily měst** (`quality`, `detail`)

- Volba **Kvalita grafiky** je v nastavení (menu i pauza): Auto, Low, Medium, High, Ultra (`quality.levels`). Úroveň mění rozlišení (`renderScale` × hustota displeje do `maxPixelRatio`), dosah detailů měst (`cityDetail`), dohled kamery a mlhy (`viewFar`), kolik fanoušků, částic, hvězd a pylu se kreslí a do jaké vzdálenosti jsou vidět ostatní hráči a jejich jmenovky (`players`). Auto začne na `auto.start` a podle FPS (`auto.up`, `auto.down`, průměr za `auto.sample` s) přidává nebo ubírá.
- Základní město je jednoduché. Blízko kamery (`cityDetail` metrů) dostanou domy okna s okenicemi, dveře nebo krámy, římsy, komíny a balkony, hradby cimbuří a stromy bohatší koruny.
- Svět je rozdělený na čtverce `detail.chunk` metrů. Detaily čtverce se postaví, když se k němu přiblížíš, nejvýš `budget` ms za snímek, a zahodí se za poloměr × `hysteresis`.
- Fyzika ani server detaily nevidí, jsou jen na pohled. Rozměry detailů jsou v `detail.house`, `detail.wall` a `detail.tree`.

**Fanoušci a cedule** (`crowd`)

- Každých `every` sekund zvedne jeden sektor kartičky, které dohromady tvoří velký nápis (`mosaics`), nebo pár fanoušků zvedne malé cedule (`signs`). Poměr určuje `mosaicChance`, kolik fanoušků zvedne cedule `singleShare`.
- `{team}` se nahradí jménem týmu. Písmena jsou A až Z, číslice, mezera a `! ? . , - ' : ♥` (pixelové písmo v `src/render/pixelFont.js`).
- Po gólu fanoušci střelců skáčou a zvednou `goalMosaic`, při trestném střílení `penaltyMosaics`.
- `tile` je kolik pixelů mozaiky připadá na jednu kartičku. Víc pixelů znamená jemnější písmo.

**Reklamy** (`ads`)

- `list` jsou reklamy, které se na obrazovkách (Meadow) a praporech (Colosseum) střídají po `rotate` sekundách.
- Reklama má `logo` (pixel art z `LOGOS` v `src/render/pixelFont.js`, teď `fortyTwo`), `text`, barvu `color` a pozadí `background`. Stačí text bez loga nebo logo bez textu. Nové logo nakresli do `LOGOS` stejně jako to v něm je (řádky, `#` je pixel).

**Konec zápasu**

- Hraje se, dokud jeden tým nemá aspoň `match.targetScore` bodů (70).
- `match.maxMinutes` je volitelný časový limit: 0 znamená hrát až do cíle, jinak po tolika minutách rozhodne skóre (hodiny pak odpočítávají).
- Jak dlouho to trvá: boti na Relaxed zhruba 8 až 15 minut, na Pro 8 až 18, na Legend 9 až 26, na všech velikostech hřiště podobně. Když chceš kratší zápasy, sniž `targetScore` nebo nastav `maxMinutes`.

**Brankoviště a platný gól**

- Před branou i za ní je mělká voda do vzdálenosti `rules.creaseDepth` metrů. Brána svítí červeně, když jsi v ní s Cometem.
- Gól platí jen ze střely zpoza vody. Střela z brankoviště se od brány odrazí (`deniedBounce` je kolik rychlosti jí zbyde, `deniedPush` kam se míč vrátí), proletět branou s míčem v ruce se nepočítá nikdy.
- Ve vodě se chodí pomaleji: `ground.waterWalk` násobí rychlost chůze, `ground.splash` je jak často to cáká. Jak vysoko je hladina, určuje `pitch.waterDepth`.
- Boti nosí míč na `ai.shotSpot` metrů za vodu a střílí odkudkoli do `ai.shotRange`.

**Brána `<=>` a body**

- Každý tým brání jednu velkou plovoucí bránu tvaru `<=>`: protáhlý šestiúhelník se špičkami vlevo a vpravo a rovnou horní a spodní hranou (`pitch.goal`).
  - `x` je vzdálenost od středové čáry, `height` výška středu, `width` šířka od špičky ke špičce, `span` výška od spodní k horní hraně, `tip` jak daleko špičky přesahují rovné hrany a `rim` polovina tloušťky rámu.
- Rám je pevný: jezdci od něj odskočí a zakolísají, míče se odrazí (`rimBounce`).
- Uvnitř rámu je terč, který vidí jen hráč, který drží Comet (na soupeřově bráně). Body určují zóny `pitch.zones` (menší kopie tvaru brány): střela skrz vnitřní část `within` dá `points`, `label` je nápis při gólu a `color` barva zóny.
- Vzhled (`pitch.goalLook`): pixely terče na metr, pruh v barvě týmu, záře pod branou (`glow.count` a velikost), jak rychle mizí červený záblesk.
- Míření: když držíš Comet a míříš zaměřovačem na soupeřovu bránu, hod letí tam, kam ukazuješ (`controls.goalAim`: i kousek vedle brány se počítá, `inside` je jak blízko k okraji). Jinde letí volně `controls.freeAim` metrů daleko.

**Faul na Wardena, lavička a trestné střílení**

- Warden ve svém brankovišti je chráněný.
- `rules.foul.minImpact` je od jaké síly je faul výpad (levé tlačítko), `bumpImpact` od jaké síly je faul obyčejný náraz.
- Po faulu zazní píšťalka, objeví se nápis FOUL! a hra se na `showTime` sekund zpomalí (`slowMo`). Faulující mezitím odletí po oblouku (`benchArc` metrů vysoko, za `benchTravel` sekund) na lavičku u středové čáry (`pitch.bench`) a sedí tam `benchTime` sekund. `ground.benchInvuln` je jak dlouho ho po návratu netrefí střela.
- Pak faulovaný tým střílí **trestné střílení** (`rules.penalty`). Během `setup` sekund všichni doklouzají na svá místa: střelec (člověk, jinak bot striker) `distance` metrů před soupeřovu vodu do výšky `height`, ostatní na výkopové pozice. Proti střelci je jen soupeřův Warden. Majáky zhasnou, střely ve vzduchu shoří a čas zápasu stojí.
- Když se objeví SHOOT!, střelec se může otáčet a házet, ale ne létat. Na střelu má `time` sekund (pak Comet dostane Warden). Letící střela je zpomalená (`shotSlowMo`) a po hodu se `after` sekund čeká, než se hraje dál. Boti míří `ai.penaltyAim` sekund.
- Kamera ukazuje trestné střílení přes rameno střelce (`camera.watch`), přechody jsou plynulé.
- Lavičky jsou pevné jako rámy branek: jezdci od nich odskočí, míče se odrazí. Díly lavičky (paluba, zábradlí, sloupky, vlaječky, opěradlo) jsou v `pitch.bench.parts`.

**Warden (brankář)**

- Pohybuje se hlavně v rovině brány: **W a S nahoru a dolů, A a D doleva a doprava, Shift dopředu od brány a C zpátky** (`roles.warden.axes` přemapuje osy z `controls.axes`). Myš otáčí pohled a míří výhozy.
- Rychlosti: do stran `strafe` × `flight.strafeSpeed`, nahoru a dolů `climb` × `flight.climbSpeed`, dopředu nejvýš `forwardSpeed`, dozadu `reverseSpeed`. `grip` je jak svižně se rozjede a zastaví, `drift: false` vypne smyk.
- Boost (mezerník) Wardenovi zrychlí pohyb do stran i nahoru a dolů (`boostAxes`), dobíjí se `boostRegen`. `idleSpeed: 0` znamená, že se bez kláves vznáší na místě.
- `holdTime` je kolik sekund má po chycení Cometu na klidné rozehrání. Nikdo ho nesmí napadnout (kolem něj je bublina). Hází myší nebo psanou přihrávkou (T). Když to nestihne, míč přihraje sám nejlepšímu spoluhráči.
- `ownHalfOnly` ho drží na vlastní polovině (u středové čáry se ukáže hláška).
- `tricks` přemapuje klávesy Q, E, R a F na zákroky `diveLeft`, `diveRight`, `diveUp` a `diveDown` v `tricks.list`.
- Brána je velká a brání se těžko. Bot Warden čte každou střelu o `ai.levels.*.saveError` metrů vedle a dosah má × `wardenReach`. Kde stojí, určuje `ai.warden` (`line` před branou, `follow` jak moc jde za míčem do strany, `margin` od okrajů).
- Kamera: `camera.warden` určuje, o kolik dál (`distance`, `height`) a o kolik širší (`fov`, stupně navíc) je pohled nad vodou vlastního brankoviště. Nad vodou platí naplno až k bráně (i za ní), za vodou se během `fade` metrů plynule vrací k normálu, `blend` přechod ještě časově vyhlazuje. Brána, která stojí mezi kamerou a tvým jezdcem, zprůhlední (`camera.seeThrough`). A kamera tě nikdy neztratí ze záběru: tvůj jezdec zůstane do `camera.keepInView` poloviny záběru od středu.

**Gunner: majáky a naváděné střely** (`beacons`, `missiles`)

- Nad hřištěm se objevují svítící majáky (`beacons.count` naráz, poprvé po `first` sekundách, znovu po `respawn`). Stojí mimo brankoviště (`creaseGap`), ve výšce `height` a daleko od sebe (`apart`).
- Gunner, který do majáku vletí první (do `radius` metrů), dostane slovo (`word` písmen). Když ho stihne napsat, nabije se mu jedna střela na lištu skútru. Když ne (nebo ho trefí střela), maják zmizí a objeví se jinde. Na skútru unese nejvýš `missiles.max` střel. Server čeká na psaní nejvýš `claimTimeout` sekund.
- Výstřel: soupeř pod zaměřovačem (do `homing.cone` stupňů a do `lockRange` metrů) a levé tlačítko. Pod zaměřovačem svítí „FIRE“ a kolem soupeře zaměřovací rámeček. Střely mezi sebou mají pauzu `cooldown`.
- Střela pronásleduje soupeře a míří tam, kde bude (nejvýš `maxLead` s dopředu). Zatáčí po kruhu o poloměru `homing.player.radius` od nejhoršího po nejlepší nabití (kvalita psaní), rychlost je `speed` podle rychlosti psaní. Barrel roll zámek zruší, ale dost dobrá střela (`grip`) se vrátí. Po `life` sekundách nebo o cokoli pevného vybuchne.
- Zásah (`missiles.hit`) soupeři vyrazí Comet (i když ho nemá, zpomalí ho), hned mu nechá jen `brake` rychlosti, odhodí ho do strany a nahoru (`push`, `lift`, nikdy dopředu) a na `slowTime` sekund ho zpomalí na `slow` rychlosti (HUD ukáže „Zpomalený“). Neomráčí. Chráněného Wardena při výhozu nezasáhne, bublinu při psaní prorazí.
- Boti: `ai.levels.*.loadTime`, `loadSuccess` a `loadQuality` (jak dlouho a jak dobře nabíjejí), `fireChance` (jak ochotně střílí), `ai.gunner` (kdy jedou na maják, na koho a odkud střílí) a `ai.dodge` (kdy uhnou barrel rollem).
- Vzhled střel a majáků je v `missiles.look` a `beacons.look`, barvy v `palette` (`missile`, `missileTip`, `missileFlame`, `smoke`, `beacon`, `beaconCore`).

**Nosič míče a boost**

- S Cometem se letí pomaleji: `rules.carry.speed` násobí nejvyšší rychlost, `boost` rychlost boostu a `turbo` mini-turbo a raketový start. Soupeři ho tak doženou a mohou ho srazit z boku nebo trefit střelou.
- Boost se v aréně dobíjí `flight.boostRegen` za sekundu (role mohou mít vlastní `boostRegen`). Nad městem je mimo arénu nekonečný (`roam.infiniteBoost`).

**Raketový start (jako v Mario Kart)**

Při odpočtu drž W. Rozhoduje, kolik sekund před startem jsi ho zmáčkl (a pak držel):

- `match.rocketStart.perfect: [1.05, 0.55]` znamená velké turbo, když zmáčkneš 1,05 až 0,55 s před startem (zhruba když se objeví „1“).
- `good` je širší okno pro malé turbo, `turboSpeed` a `turboTime` síla a délka turba (perfektní, dobré).
- Když držíš W dřív než `stallBefore` sekund před startem, trysky na `stallTime` sekund zakašlou.
- Boti mají šance na perfektní start, dobrý start a zakašlání v `ai.levels.*.rocketStart`.

**Přihrávky a střely**

- Levé tlačítko na spoluhráče (do `controls.passAssist` stupňů od zaměřovače) je snadná přihrávka: stačí kliknout, pod zaměřovačem se ukáže „PASS“ a jméno.
- `balls.comet.passHoming` a `homingRange` určují, jak moc se přihrávka na posledních metrech stáčí za spoluhráčem (0 vypne). `chaseMargin` je o kolik je přihrávka rychlejší než spoluhráč, který od ní ulétá, `passDrag` odpor vzduchu přihrávky.
- Přesnost: `typing.maxAimError` je chyba psané přihrávky nebo střely ve stupních (malá, psaní se vyplatí), `ai.maxAimError` chyba botů a obyčejných hodů.
- Boti míří na místa brány `ai.shotSpots` (podíly poloviční šířky a výšky). Vybírají to, které brankář hlídá nejméně a dá nejvíc bodů (`shotZoneWeight`), s trochou náhody (`shotPick`).

**Jak daleko uhne barrel roll (a další triky)**

```js
tricks: { list: {
  rollLeft:  { ..., duration: 0.5, cooldown: 0.1, boost: 0.07, dodge: true, shift: 5.5 },
  backflip:  { ..., duration: 0.9, rise: 3 },
  diveLeft:  { ..., duration: 0.4, shift: 6.5, reach: 1.8, recover: 0.1 },
```

- `shift` je přesně o kolik metrů se jezdec během triku posune do strany (`dir` určuje stranu), `rise` o kolik metrů nahoru (záporné číslo dolů).
- `duration` je délka triku. Po tu dobu tě s `dodge: true` netrefí střela a nárazy i výpady jsou slabší (`physics.dodgeFactor`).
- `cooldown` je pauza před dalším trikem, `boost` kolik boostu přidá, `reach` zvětšení dosahu chytání a `recover` dojezd bez kontroly, když zákrok mine.

**Velikost a tvar hřiště**

- Hřiště je kulatější elipsa v poměru zhruba 1,2 : 1 (jako Koloseum). Základní rozměry při `scale: 1` jsou v `pitch.surface` (trávník) a `pitch.bounds` (prostor letu i strop `top`). Kolem hřiště je neviditelná stěna na elipse `bounds`, míče se od ní odrážejí.
- `pitch.sizes` obsahuje velikosti hřiště; kterou hraje aréna, určuje `arenas.*.match.pitchSize` (města zůstávají na `pitch.defaultSize`, jejich domy a aukce jsou postavené na ní). `scale` násobí trávník, prostor pro let i celou arénu kolem. Přidat vlastní: `{ id: 'giant', name: 'Giant', scale: 2 }`.
- `pitch.defaultSize` je výchozí volba (a pozor na uloženou volbu, viz bod 2).
- Jak brána roste s hřištěm, určuje `pitch.goalFollow`: `height` (výška a strop), `distance` (vzdálenost od středu), `size` (šířka a výška brány). Hodnota 1 znamená stejně jako hřiště, 0 vůbec.
- Textury trávníku a vody (`pitch.texture`): metrů na dlaždici trávy, dlaždic vody na metr.

**Rychlost a pocit z létání**

- `flight.cruiseSpeed`, `maxSpeed` a `boostSpeed` jsou rychlosti letu.
- `flight.grip` je přilnavost: méně znamená víc klouzání.
- `flight.recoverTurn` je kolik zatáčení myší ti zbyde při dojezdu po minutí nebo po nárazu (0 = vůbec, 1 = všechno).
- Pro jednotlivou roli je násobič `roles.<role>.speed`.

**Drift (smyk jako v Mario Kart)**

Zatáčej myší (nebo šipkami) a podrž A nebo D na stranu zatáčky. Smyk pak zatáčí sám, dokud klávesu nepustíš. Po puštění přijde mini-turbo podle toho, jak dlouho smyk trval.

- `drift.minSpeed` a `minTurnRate` určují, kdy se smyk rozjede, `holdSpeed` pod jakou rychlostí skončí.
- `drift.carve` je jak rychle smyk zatáčí sám (stupně za sekundu), `grip` přilnavost během smyku, `sideYaw` jak moc se skútr stočí bokem.
- `drift.stages` jsou časy tří stupňů jisker, `turboSpeed` a `turboTime` síla a délka mini-turba.

**Levé tlačítko myši**

Dělá vždy jednu věc, která se právě hodí, a pod zaměřovačem je napsané jakou:

1. s Cometem v ruce: klik na spoluhráče = přihrávka, jinak podržet a pustit = hod,
2. volný Comet v dosahu = natažení; Gunner se střelou a soupeř pod zaměřovačem = výstřel,
3. soupeř pod zaměřovačem a blízko = výpad (nikdy ne na chráněného Wardena),
4. jinak nic, ať tě zbytečný klik nepotrestá dojezdem.

`reach.tryRange` určuje, jak blízko musí míč být, aby klik sáhl po něm. Popisky jsou v `ui.actions`.

**Srážky a výpad**

- Náraz se chová jako ve skutečnosti a záleží, odkud přijde. Jak tvrdě ho jezdec cítí, je změna rychlosti × váha směru (`physics.hit`):
  - z boku (`side`) ho vyhodí z kurzu, zpomalí (`sideSlow`, nejvýš `maxSideLoss`) a vyrazí mu Comet,
  - čelně (`front`) oba prudce zabrzdí nebo se od sebe odrazí, míč vypadne jen při tvrdé srážce,
  - zezadu (`rear`) ho obyčejný náraz jen postrčí dopředu.
- Výpad (levé tlačítko na soupeře) je mířený: počítá se z kterékoli strany s vahou `physics.ram.weight` a Comet vyrazí od `physics.ram.knockDv`, takže i nosiče, který ti ulétá, srazíš zezadu. Výpad trvá, dokud podle vzdálenosti a rychlosti soupeře nedoletí (`shove.time` až `shove.maxTime`).
- Z tvrdosti nárazu `bumpDv` je zakolísání, `knockDv` vyražený Comet a `stunDv` omráčení. `bumpRecover` a `knockRecover` jsou jak dlouho po nárazu jezdec dojíždí bez kontroly.
- Nárazy mezi spoluhráči jsou měkčí (`physics.teammate`), spoluhráč míč prakticky nevyrazí.
- Míč jistě v rukou: `rules.possession.secure` sekund po chycení Comet nevyrazí žádný náraz ani výpad (jen omráčení nebo střela). Kdo o míč přišel, nechytí ho zpátky `lostHands` sekund.
- `shove.speed` a `shove.cooldown` jsou síla a frekvence výpadu, `shove.range` a `shove.cone` odkud se dá mířit. Když by výpad šel z boku, pod zaměřovačem svítí „SIDE RAM“.
- Boti napadají nosiče jen po jednom (`ai.pressers`). Přiletí mu k boku (`flankOffset`), počkají, až míč přestane být jistý, a narazí ramenem, když je úhel dost boční (`ramSide`). Spoluhráči drží od svého nosiče odstup `carrierSpace`.
- Hmotnost rolí je v `roles.<role>.mass`.
- Boti se vyhýbají ostatním (`ai.personalSpace`, `swerveLead`) i rámům branek a lavičkám (`ai.rimSpace`).

**Skútr, pád a chůze**

- Každý jezdec letí na závodním skútru s tryskami (`scooter`): trup, sedlo, kapota, řídítka, lišty na střely a trysky jsou díly jako u laviček (`parts`: kvádr, profil vytažený do šířky nebo válec; barvy dresu `team`, `teamLight`, `teamShade` nebo z `scooter.colors`).
- Plameny zadních trysek rostou s rychlostí a nejdelší jsou při boostu (`jets.length`), spodní trysky hoří nejvíc při vznášení (`liftLength`). Kde leží střely Gunnera, určuje `scooter.rails`.
- Nad zemí skútr sám brzdí pád: `ground.cushionHeight` odkud a `ground.cushion` jak silně. Shodí tě jen strmý a rychlý let do země (`ground.crashSpeed`) nebo dopad v omráčení.
- `dazeTime` je jak dlouho ležíš, `walkSpeed` rychlost chůze, `waterWalk` zpomalení ve vodě a `scooterSlide` s `slideShare` jak daleko skútr odletí. Vstaneš čelem ke skútru, stačí držet W. Skútr na zemi označuje svítící kruh.

**Psaní**

- `typing.words` jsou slova, `typing.tiers` určuje, jak dlouhé slovo dostaneš podle délky přihrávky. Slovo na majáku má `beacons.word` písmen.
- `typing.aimWindow` je čas na kliknutí na cíl, `timingPenalty` ztráta přesnosti za pozdní klik, `minPower` síla hodu při nejpomalejším psaní.
- `typing.slowMo`: 1 znamená bez zpomalení, 0.3 zpomalí čas při psaní (jen ve hře jednoho hráče).
- `typing.bubble` zapíná ochrannou bublinu při psaní. Chrání před nárazy a výpady, střela ji prorazí.
- Psát jde i znaky přes AltGr (Windows) a Option (Mac).

**Obtížnost soupeřů**

- Kterou obtížnost hrají boti v aréně, určuje `arenas.*.match.difficulty`. `ai.levels.easy`, `normal` a `hard`: reakční doba, rychlost, přesnost přihrávek a střel, uhýbání, dosah a čtení střel brankářem (`wardenReach`, `saveError`), výpady, nabíjení a střelba Gunnerů a raketový start.
- `ai.personalSpace` a `swerveLead` určují, jak brzy boti uhýbají ostatním, `hoverRange` odkdy se Warden vznáší a jen uskakuje čelem ke hře.

**Ovládání**

- `controls.keys` obsahuje kódy kláves (`KeyW`, `Space`, `ShiftLeft`, …). Každá akce může mít víc kláves a tabulka v menu se podle toho přepíše sama.
- Stoupání je Shift, boost je mezerník (`keys.up`, `keys.boost`). Které klávesy hýbou kterou osou (plyn, úkrok, stoupání), určuje `controls.axes`. Role si je může přemapovat (`roles.warden.axes`).
- Myší nahoru nebo dolů se dá udělat přemet a letět hlavou dolů (`flight.loop`). Hlavou dolů myš zatáčí pořád tak, jak to vidíš na obrazovce, a kamera se s tebou otočí. `loop: false` vrátí dřívější omezení na `maxPitch`.
- Rozhlížení je jen klávesou V (`keys.freeLook`). Tlačítka myši pro něj přidáš do `controls.freeLookButtons` (0 levé, 1 prostřední, 2 pravé), `ctrlClickLook` zapne Ctrl + klik.
- `passAssist` je přichycení k spoluhráči pro snadnou přihrávku, `goalAim` míření do brány.
- Když prohlížeč nedovolí zamknout myš (třeba v rámu stránky), řídí se kurzorem jako joystickem: `joystickRate` je rychlost otáčení, `joystickLook` jak moc se při rozhlížení otočí pohled na celou šířku obrazovky.

**Vzhled**

- `palette` obsahuje barvy světa i HUD (i vodu brankoviště `shallows`, `shallowsLight`, zvýraznění v HUD `highlight`). Barvy Kolosea a Říma jsou v `arenas.colosseum.colors`, Krakova v `arenas.krakow.colors`.
- Ploché vrstvy hřiště (trávník, čáry, voda brankoviště, čára brankoviště, stíny) se kreslí přes sebe v pevném pořadí (`DRAW_ORDER` v `render/Renderer.js`), ne podle hloubky. Proto nic z nich neproblikává ani z dálky. Jen stíny se vznášejí `graphics.shadowLift` metru nad zemí, aby je schovali jezdci, kteří jsou před nimi. Díly laviček se nikdy nepotkávají stejnou plochou (buď na sobě stojí, nebo se o pár cm překrývají).
- `graphics.pixelSize` je velikost pixelu navíc ke kvalitě grafiky (`quality.levels[].renderScale`). V menu není, 1 znamená rozlišení podle kvality, 2 a víc hrubší pixely.
- `graphics.riderScale` je velikost jezdců, kamera je v `camera` (i `walkDistance` a `walkHeight` pro chůzi), rychlost animací v `animation`.
- Pózy jezdců (úhly kloubů) jsou v `src/render/riderPoses.js`, tvary postav v `src/render/riderModel.js`, skútr v `src/render/scooterModel.js`.
- Minimapa v pravém dolním rohu je kreslená v měřítku: prostor letu, trávník, voda, brány, lavičky, jezdci, majáky, střely a Comet (i v rukou nosiče). Hráč je šipka a vždy útočí doprava. Ve městě je místo ní mapa města (`ui.cityMap`: poloměr výřezu, měřítko, barvy), sever nahoře, šipka na okraji ukazuje k aréně.

**Texty, jazyky a zvuky**

- Všechny texty jsou v `src/texts/cs.js` (výchozí) a `src/texts/en.js`. Oba soubory mají stejný strom jako `CONFIG` (`roles.striker.name`, `arenas.krakow.roam.city`, `ui.texts.*`, `ui.phone.*`…) a `src/texts/apply.js` je položí přes config v jazyce hráče, takže kód dál čte `CONFIG.ui.texts` a server dostane config ve stejném tvaru. Klíče obou jazyků musí sedět (hlídá to `npm test`).
- Texty z `index.html` mají atribut `data-text="menu.solo"` (cesta pod `CONFIG.ui`), vyplní je `src/ui/i18n.js`.
- Nápisy davu a reklam kreslí pixelový font jen s A–Z, proto jsou česky bez háčků.
- Nový jazyk: zkopíruj `en.js`, přelož, přidej ho do `TEXTS` v `config.js` a do `LOCALES` ve `shared/` (přes contract-request).
- Jazyk se volí v uvítání a v pauze (pošle `PATCH /me` a stránku načte znovu). Zvuky jsou jako recepty v `RECIPES` v `src/audio/Sfx.js`.

## 8. Přidání nového triku

1. Do `tricks.list` přidej záznam, třeba `spinOut: { label: 'SPIN OUT', axis: 'yaw', dir: 1, duration: 0.6, cooldown: 0.3, boost: 0.1, shift: 2 }`.
2. Do `controls.keys` přidej klávesu se stejným jménem: `spinOut: ['KeyG']`.
3. Do `ui.controlHelp` v `src/texts/cs.js` i `en.js` přidej řádek, aby byl trik v nápovědě.

## 9. Kde je logika (když config nestačí)

| Soubor | Co dělá |
| --- | --- |
| `core/Simulation.js` | celý zápas bez grafiky: jezdci, míče, majáky a střely, pravidla, boti, fáze (i faul a trestné střílení); `setupRoam` je jízda městem na stejném hřišti. Běží v prohlížeči i na serveru |
| `core/Game.js` | stránka kolem simulace: menu, svět a zápas, kamera, denní doba, kvalita grafiky, herní smyčka |
| `core/game/` | další části `Game` podle odpovědnosti: svět a místa (`world.js`), aréna (`arena.js`: panel, přihlášení, trénink, zápas serveru, výsledek, návrat do města), panely (`panels.js`) |
| `core/feedback.js` | zvuky, částice a otřesy kamery jako reakce na události hry (čísla v `CONFIG.feedback`) |
| `core/DayClock.js` | denní doba v jednom z režimů (běží i na serveru a v mockách) |
| `core/Input.js` | klávesnice a myš: zamčení myši, joystick, AltGr při psaní |
| `entities/Rider.js`, `entities/rider/` | let (i osy a rychlosti Wardena, zpomalení nosiče a po zásahu), drift; v `rider/`: tlumení nad zemí, pád, chůze a lavička (`ground.js`), nárazy zvenku (`knocks.js`), výpad, natažení a raketový start (`moves.js`). Stejné pro hráče i boty |
| `entities/Comet.js`, `Beacon.js`, `Missile.js` | míč (dotahování přihrávky), majáky (kde se objeví, kdo je zabral) a naváděné střely |
| `rules/Collisions.js` | srážky jezdců podle směru nárazu a fauly |
| `rules/Contacts.js` | chytání Cometu, zabrání majáku, zásahy střelami |
| `rules/Match.js` | skóre, góly podle zón brány, brankoviště, konec zápasu |
| `control/PlayerController.js` | myš a klávesnice hráče (osy podle role), co dělá levé tlačítko, míření do brány, psané akce, nabíjení na majáku, trestné střílení |
| `control/commands.js` | akce hráče (hod, přihrávka, nabití, výstřel): v tréninku hned, v zápase serveru se posílají serveru |
| `control/Tricks.js` | triky a zákroky: otočka, posun o `shift` a `rise`, combo |
| `control/aiBrains.js`, `AIController.js` | rozhodování a řízení botů |
| `control/actions.js` | hod, přihrávka, kam mířit do brány, majáky, nabití, výstřel a zásah (sdílí hráč i boti) |
| `net/NetClient.js`, `Mirror.js`, `protocol.js` | zápas arény na straně prohlížeče: kanál zápasu, zobrazení zápasu ze serveru (jména a skiny podle sestavy), formát zpráv, místa v sestavě (`pickSeat`) |
| `server/` | server světa, ekonomiky a arén (vstup `lan.mjs`, aréna `realtime/ArenaHost.js`, zápas `realtime/MatchHost.js`), podrobně v [server/README.md](server/README.md) |
| `shared/src/challengeProof.js` | kontrola důkazu průletu kruhy, stejná na serveru i v mockách |
| `render/RiderView.js`, `riderModel.js`, `scooterModel.js`, `BallViews.js` | co je z jezdců, skútrů, míče, majáků a střel vidět |
| `render/Daylight.js`, `Quality.js` | obloha, slunce, měsíc, hvězdy a světla podle denní doby; úroveň kvality grafiky (i automaticky podle FPS) |
| `render/CameraRig.js` | kamera (i široký pohled Wardena a pohled přes rameno při trestném střílení) |
| `render/pixelFont.js` | pixelové písmo a loga pro cedule, reklamy a čísla na terčích |
| `world/Pitch.js`, `polygon.js` | hřiště jako data: rozměry, brány `<=>` a jejich pevné rámy, zóny, voda, pevné lavičky, výkopové pozice; počty s konvexními mnohoúhelníky |
| `world/World.js` | vše, co je vidět: obloha, trávník s čarami a vodou, lavičky, mraky, světlomet a lampy a aréna kolem |
| `world/Goals.js`, `Crowd.js`, `AdBoards.js` | brány (i terč jen pro střelce a průhlednost před kamerou), fanoušci s kartičkami a mozaikami, reklamní plochy |
| `world/Terrain.js`, `terrainShape.js`, `geometry.js` | terén arény jako mesh a jako čistá čísla (kopce, jezero, samostatné kopce, řeky, rovné náměstí arény), pomocné funkce pro stavby na elipsách (i fanoušci po sektorech, oblouky) |
| `world/solids.js` | pevná tělesa (otočené kvádry, válce), odrazy od nich a mřížka pro rychlé hledání |
| `world/Region.js` | město jako fyzika: terén a voda, okraj mapy, strop, pevné budovy, stěny arény, kdo je v aréně, start nad náměstím. Běží i na serveru |
| `world/city/` | města: plán ze configu (`plan.js`), modely dominant (`landmarks/renaissance.js`, `landmarks/roman.js`), zem (`ground.js`), vykreslení a okna v noci (`City.js`, `facades.js`), detaily podle vzdálenosti (`CityDetail.js`, `details.js`) |
| `world/arenas/` | scenérie arén (`Meadow.js`, `Colosseum.js`, `Krakow.js`), jejich seznam (`index.js`) a tvary pro fyziku (`shells.js`) |
| `ui/Hud.js`, `Menus.js`, `SettingsPanel.js`, `ArenaPanel.js`, `NameTags.js`, `Minimap.js`, `CityMap.js`, `mapDrawing.js`, `icons.js` | rozhraní (i munice, majáky, zaměření, výzva, omezení boostu, zpomalení, tempomat, telefon v rohu), minimální menu a nastavení, panel arény, jmenovky nad hráči, minimapa hřiště a mapy města (popisky bez překryvů), ikony (i místa, verdikty a emoty) |
| `texts/`, `ui/i18n.js`, `ui/theme.js` | texty v češtině a angličtině a jejich položení přes config; texty stránky; barvy, fonty, velikost písma a světlý/tmavý motiv |
| `net/source.js`, `api.js`, `realtime.js` | odkud jsou data (server, mocky, devOrigin, offline); REST podle `shared/src/api.js` s obálkou a tokenem; jedno websocket spojení pro svět i zápas |
| `net/mock/` | mock server nad `shared/fixtures` (jen vývoj): stav, trasy všech endpointů, scénáře NPC, daně, půjčky, trh, aukce, krypto, výzvy, svět s boty a oblohou, aréna (`routes/arena.js`) |
| `net/interp.js`, `render/WorldPlayers.js` | ostatní hráči ze snapshotů (interpolace jako v zápase), jezdci se skiny, chůze a zaparkované skútry, značky, emoty |
| `online/Online.js`, `ChallengeRun.js`, `store/` | přihlášení, svět, data telefonu a dialogů ve stores; let výzvy s důkazem pro server |
| `world/Pois.js`, `Rings.js`, `ringMath.js`, `rules/restrictions.js` | místa ve městě, oblouky výzev, průlet obloukem (čistá funkce), omezení letu za daně a nejvyšší možná rychlost (`maxRoamSpeed`, čte ji i server) |
| `ui/phone/`, `ChatThread.js`, `DialoguePanel.js`, `OutcomeModal.js`, `PlacePanel.js`, `ShopPlace.js`, `AuctionView.js`, `LoanTable.js`, `PriceBreakdown.js`, `CryptoChart.js`, `FullMap.js`, `EmoteWheel.js`, `Welcome.js`, `Toasts.js`, `DevPanel.js` | telefon a jeho aplikace, rozhovory s NPC, výsledek rozhodnutí, obchody, aukce, půjčky, rozpis ceny, graf krypta, celá mapa, kolo emotů, uvítání a přihlášení, upozornění, vývojářský panel |

## 10. Online svět, telefon a ekonomika

Ve sdíleném městě se létá s ostatními hráči, nakupuje, podniká, plní úkoly a učí se pracovat s penězi. Zápas je jedno místo města: aréna. Ekonomiku vždy počítá server: klient jen ukazuje, co přišlo (coiny, daně, ceny, výsledky).

**Odkud jsou data** (`src/net/source.js`, sekce `server`):

1. Stránku poslal server (meta tag, dnes `npm run lan`): REST `/api` a websocket `/ws` na stejné adrese.
2. Jinak ve vývojovém buildu s `?mocks` v adrese (nebo `server.mocks: true`): mock server v prohlížeči (`src/net/mock/`).
3. Jinak na http(s) stránce `server.devOrigin` (backend na `http://localhost:8080`).
4. Když nic neodpoví (dvojklik na `dist/skyhoop.html`, publikovaný artefakt), je hra offline: město bez ostatních a trénink v aréně, telefon vysvětlí proč.

Výchozí je `server.mocks: false` (vývojový build mluví se serverem). `npm run build` mocky vynechá (`__MOCKS__` je false a esbuild je zahodí jako mrtvý kód).

**Hraní:** uvítání při prvním spuštění (ovládání, telefon, aréna, bezpečnost) → přezdívka a jazyk → vzlet nad Rynkem. P je telefon (chat s NPC, zprávy, úkoly, peněženka, trh, krypto, mapa), M celá mapa, G kolo emotů, Enter vstup do obchodu, dílny, banky, aukce, k člověku s příběhem nebo na start výzvy. Esc je pauza (v panelu nejdřív zpět). Panely uvolní myš bez pauzy, svět běží dál a skútr se vznáší. V aréně se přihlásíš do zápasu (1/2/3 role, Enter) nebo trénuješ (4). Prémie za zápas (hrubá, daň, čistá) je v kartě výsledku panelu arény a v upozornění; pak letíš dál z arény.

**Bezpečnost:** hráči si nepíšou, jen posílají emoty. Volný text (otevřené otázky NPC, přezdívka, údaje v podvodech) se před odesláním kontroluje funkcí `detectRealData` ze `shared/` a hráče varuje; rozhoduje server (`REAL_DATA_BLOCKED`) a hra vysvětlí proč. Karta v telefonu (`SKY-…`) je jen herní.

**Mocky** pokrývají všechny endpointy a realtime zprávy kontraktu nad `shared/fixtures`: scénáře Boba a bankovního podvodu (stavový automat, volný text podle klíčových slov), inbox s výsledky akcí, DPH a daně s penále a omezeními (zrychlený čas `mock.timeScale`), půjčky se splátkovým kalendářem, trh, pronájmy, aukce s přihazujícími boty, podniky, crafting, krypto, výzvy s kontrolou důkazu, žebříčky, boty nad městem s emoty a oblohou a arénu (sestava, vymyšlení lidé, odpočet; zápas si stránka zahraje sama v místě a mocky zaplatí prémii). Stav si pamatují v localStorage (`skyhoop.mock.v1`). **DevPanel** (F9, jen ve vývoji): coiny, podvodný chat, celá pošta najednou (jinak chodí po jedné), daňový dluh (i po splatnosti), konec aukce, posun času, nová data. Z konzole navíc `skyhoop.online.dev.setDaytime('night')`.

**Odznaky na Solaně:** dobrá rozhodnutí (nahlášený podvod, rada Bobovi, zaplacené daně, výhra v aréně…) dávají
odznaky v aplikaci telefonu Odznaky. Server je mintuje jako nepřenosné tokeny (Token-2022 `NonTransferable`) na
Solana devnetu, hráč peněženku nepotřebuje a rodič nebo učitel si může nechat poslat kopie na svou adresu. Co odznak
získá, je v `shared/fixtures/badges.json`; nastavení blockchainu je v [server/README.md](server/README.md#odznaky-na-solaně).
Vyražený odznak v telefonu vypráví příběh své transakce (kdo platil, poplatek v lamportech, slot, kroky, podpis) a vede
na stránku `/verify` serveru, která odznaky adresy ověří přímo na Solaně, bez důvěry k serveru. V mocích odznaky zůstávají
`PENDING`; DevPanel (F9) je „vyrazí“ s ukázkovou transakcí (`shared/fixtures/solanaSample.json`). Celý tok na serveru bez
peněz na devnetu: `SOLANA_SAMPLE=1` (viz server/README). Explorer a lamporty jsou `badges` v `src/config/online.js`.

**Návrhy změn kontraktu** jsou v `docs/contract-requests/` (promítnuté v `done/`); dočasná místa v kódu, která na ně čekají, najde `grep -rn "CONTRACT-REQUEST" src server`.

## 11. Testy a kontroly

```bash
npm test                  # unit testy hry (node --test src/test/*.test.js)
npm --prefix server test  # testy serveru (unit, Fastify inject, realtime, aréna, zápas botů)
npm run lint              # ESLint celého repa (hra, server, shared, skripty)
npm run review            # nepoužívané soubory a exporty, opakované helpery, příliš dlouhé soubory
npm run build             # build musí projít; dist/ se commituje
npm run test:e2e          # scénáře v Chromiu proti mockům (uvítání, Bob, inbox, DPH, daně, mapa, emoty, aréna a trénink, parkování a chůze, skiny ostatních, klávesnice)
npm run test:e2e:server   # tytéž scénáře proti skutečnému serveru (produkční build)
npm run test:integration  # integrační checklist (docs/CLAUDE.md §8.5): dva prohlížeče proti serveru, zápas arény, offline build
npm run shots             # WebGL screenshoty Krakova a Říma ve dne i v noci (složka z E2E_OUT)
```

Typy kontraktu a serveru: `npm --prefix shared run check` a `npm --prefix server run check` (TypeScript je devDependency: jednou `npm --prefix shared install` a `npm --prefix server install`).

Scénáře, které měří let, čekají v čase hry (`ctx.time`), takže projdou i na pomalém počítači se softwarovým WebGL.

## 12. Jak přispívat

1. Větev z `main` (`feature/…`, `fix/…`, `chore/…`), malé commity s prefixem `feat(frontend):`, `feat(backend):`, `fix(…):`, `refactor(…):`, `test(…):`, `docs:`, `chore:`.
2. Každá nová laditelná hodnota patří do configu svého balíčku (`src/config/*`, `server/config.js`), hodnoty pro obě strany do `shared/src/constants.js`. Žádná magická čísla.
3. Texty pro hráče jen v `src/texts/cs.js` a `en.js` (stejné klíče, hlídá `npm test`), texty obsahu serveru v `server/content/`.
4. Změna kontraktu (`shared/`) jde přes návrh v `docs/contract-requests/<větev>-<název>.md`.
5. Před merge projdi [docs/REVIEW_CHECKLIST.md](docs/REVIEW_CHECKLIST.md) a zapiš do něj výsledek kontroly.
