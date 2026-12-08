# Voxel Polo · příručka pro vývoj

Podrobný návod k projektu česky: spuštění, ovládání, mapa configu, nejčastější úpravy a kde je logika. Krátké představení hry pro návštěvníky je v [README](../README.md).

Arkádová létací hra v prohlížeči ve stylu Mario Kartu. Létá se na závodních skútrech s tryskami a hraje se sport Voxel Polo 6 na 6: Comet do soupeřovy brány `<=>`, majáky a naváděné střely, výpady, drift s mini-turbem, triky a raketový start. Hraje se SOLO proti botům, v LAN s kamarády v jedné síti a ONLINE v rychlých zápasech. Na výběr jsou tři arény (Louka, Koloseum, Tauron Arena Kraków), skiny skútrů a díly, které mění, jak skútr létá. Kdo zná tajný kód, proletí se po zápase v Koloseu nebo v Krakově nad starým Římem nebo renesančním Krakovem. Je to jen skrytý easter egg bez úkolů (bod 7, Arény).

SOLO se hraje rovnou na webu: <https://simcak.github.io/Voxel-Polo/> (nasazuje se z `main`, viz bod 12). `dist/voxel-polo.html` hraje dvojklikem i bez internetu (SOLO a garáž). LAN a ONLINE potřebují server (`npm run lan`, viz [server/README.md](../server/README.md)).

Skoro vše, co jde ve hře měnit, je v configu: **`src/config.js`** (skládá `CONFIG` z částí v `src/config/`). Texty jsou v `src/texts/`. Pravidla projektu, architektura a popis hry pro vývoj jsou v [CLAUDE.md](CLAUDE.md), kontrola před každým merge v [docs/REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md).

## 1. Požadavky

- **Node.js 20 nebo novější**, npm.
- Prohlížeč s WebGL (Chrome, Firefox, Safari, Edge).
- Pro E2E testy Chromium pro Playwright: jednou `npx playwright install chromium`.

## 2. Instalace a spuštění

```bash
npm install        # jen poprvé (three.js, esbuild, ws; nástroje testů a lintu)
npm run build      # hotová hra do dist/voxel-polo.html (hraje se dvojklikem, bez internetu: SOLO a garáž)
npm run lan        # build + server na http://localhost:8080 (hra, LAN a ONLINE na /ws)
npm run dev        # vývoj na http://localhost:5173: přebuildí se při uložení; LAN a ONLINE mluví se serverem z `npm run lan`
                   # http://localhost:5173/viewer.html: prohlížeč modelů (jezdci, skútry, díly garáže, míče)
npm run perf       # snímky/s, čas CPU, volání a trojúhelníky každé arény na nejnižší a nejvyšší kvalitě
```

**Výkon na slabém počítači:** přidej k adrese hry `?perf` (např. `dist/voxel-polo.html?perf`). V rohu se ukážou snímky za
sekundu, průměrný a p95 čas snímku, čas CPU, volání kreslení, trojúhelníky a kvalita (`ui/PerfMeter.js`, `ui.perf`).

Jak hra vypadá a jak to jednoduše měnit (modely z kostiček, efekty, záře, stíny): [CLAUDE.md](CLAUDE.md).

- Po uložení čehokoli v `src/` se hra v `npm run dev` sama přebuildí a stránka obnoví. U změn v `styles/game.css` nebo `index.html` dej F5.
- **`dist/voxel-polo.html` a LAN server dostanou změny z configu až po buildu.** `npm run lan` builduje sám, `npm run build` spusť ručně, když hraješ z `dist/`.
- `index.html` dvojklikem nefunguje. Prohlížeč z disku nenačte moduly, použij `npm run dev`.
- **Pozor na uložené volby.** Volby menu (tým, soupeř, role, boti, aréna, hřiště, denní doba), garáž (skin a díly), přezdívku a nastavení (citlivost, invert, hlasitost, kvalita grafiky, denní doba, velikost písma, barvy, jazyk) si prohlížeč pamatuje (localStorage, klíč `voxel-polo.settings.v1`). Mají přednost před výchozími hodnotami v configu. Když změníš třeba `world.defaultArena`, `daylight.default` nebo `quality.default` a nic se neděje, přepni to v menu nebo tu položku smaž (DevTools → Application → Local Storage).

## 3. Ovládání

Klávesy se mění v `controls.keys` (`src/config/flight.js`), nápověda ve hře je v `ui.controlHelp` (`src/texts/*.js`).

| Klávesa | Co dělá |
| --- | --- |
| myš | řízení (klikni do hry a zamkni myš); levé tlačítko přihrávka, hod, výstřel, natažení, výpad; pravé drž a rozhlížej se |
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
| Esc | pauza: pokračovat, nastavení, průvodce rolí, do menu (v LAN a ONLINE jezdce převezme bot) |

Celé menu jde ovládat jen klávesnicí (Tab, Enter, Esc zpět na výběr režimu).

**Linux a touchpad:** Linux při držení kláves vypíná touchpad („disable while typing“), takže s drženým W přestane fungovat řízení. Použij tempomat (H), nebo touchpad při psaní povol: `gsettings set org.gnome.desktop.peripherals.touchpad disable-while-typing false` (GNOME; v KDE Nastavení → Touchpad). Hra to pozná (myš se hýbala a s drženými klávesami ztichne na `controls.touchpadHint.quietSec`) a jednou to sama připomene.

## 4. Struktura projektu

```
/
├── index.html, styles/game.css   stránka hry a její styly
├── favicon.svg                   ikona v záložce (16×16 pixelů, mřížka v komentáři; build ji vloží do stránky)
├── viewer.html                   prohlížeč modelů (npm run dev → /viewer.html)
├── build.mjs, dev.mjs            build do dist/ a vývojový server (esbuild)
├── balance.mjs                   zápasy botů: díl garáže proti sériovému skútru (npm run balance)
├── review.mjs, eslint.config.js  automatické kontroly (npm run review, npm run lint)
├── dist/                         hotová hra v jednom souboru (commituje se)
├── .github/workflows/pages.yml   SOLO na GitHub Pages: při pushi do main testy, build a nasazení
├── src/                          hra v prohlížeči (three.js, ES moduly, žádný framework)
│   ├── config.js, config/        CONFIG: jediný zdroj laditelných hodnot, po částech
│   ├── texts/                    texty cs/en položené přes CONFIG
│   ├── core/                     Game (stránka a smyčka, části v core/game/), Simulation (zápas bez grafiky), vstup, nastavení
│   ├── entities/, rules/, control/   jezdci a míče; pravidla, srážky, díly garáže; ovládání hráče a boti
│   ├── world/, render/, audio/   arény a města (data i 3D); kamera, voxelové modely, efekty, stíny a záře; zvuky
│   ├── tools/                    prohlížeč modelů (viewer.js)
│   ├── ui/                       DOM rozhraní: menu po stránkách (ui/menu/), nastavení, HUD, jmenovky, mapy
│   ├── net/                      spojení se serverem, protokol, zápas serveru na stránce (Mirror)
│   └── test/                     unit testy (node --test) a E2E scénáře (test/e2e/, Playwright)
├── server/                       server LAN a ONLINE: node:http a ws na jednom portu, bez databáze (README)
└── docs/                         GUIDE.md (tahle příručka), REVIEW_CHECKLIST.md, CLAUDE.md (pravidla projektu, příkazy, architektura, hra, modely jako data a recepty) images/ (obrázky README)
```

Podrobně, který soubor co dělá, je v bodě 9 a pro server v [server/README.md](../server/README.md).

## 5. Režimy: SOLO, LAN a ONLINE

**SOLO** hraje celý zápas ve tvém prohlížeči proti botům. Vybereš svůj tým, soupeře, roli, obtížnost botů, arénu a velikost hřiště. Za menu mezitím hrají boti zápas, který sis vybral.

**LAN** je zápas v jedné síti. Každý hraje na svém počítači.

1. Na jednom počítači (server) spusť `npm run lan`. Vypíše adresy, třeba `http://192.168.1.20:8080`.
2. Každý hráč (i ten na serveru) otevře jednu z vypsaných adres, v menu zvolí LAN a napíše přezdívku.
3. Kdo přijde první, je hostitel. Vybírá týmy, boty, arénu, hřiště a denní dobu. Ostatní vidí, co nastavil.
4. Každý si klikne na volné místo v týmu (místo bota). Hostitel spustí zápas, volná místa hrají boti.
5. Kdo přijde během zápasu, převezme bota. Kdo odejde (Esc → Do menu, zavřené okno), toho převezme bot.
6. Po zápase jsou všichni zpět v lobby (`lan.returnToLobbySec` v `server/config.js`) a hostitel může spustit další.

**ONLINE** jsou rychlé zápasy. Vybereš arénu a roli a dáš Najít zápas. Každá aréna má pevný zápas (`arenas.*.match`: týmy, hřiště, obtížnost botů), takže všichni hrají totéž. První hráč spustí odpočet (`quick.startDelaySec`). Když jsou všichni připravení nebo je plno, zkrátí se (`quick.readyDelaySec`). Pozdější hráč převezme bota, kdo odejde, toho nahradí bot. Na veřejném serveru stačí v `server/config.js` vypnout LAN (`lan.enabled: false`).

Poznámky:

- Port je 8080. Jiný nastavíš proměnnou `PORT`, třeba `PORT=9000 npm run lan` (Windows: `set PORT=9000 && npm run lan`).
- Když se ostatní nepřipojí, povol Node.js ve firewallu serveru (Windows se na to při prvním spuštění zeptá) a ověř, že jste ve stejné síti.
- Server je rozhodčí: skóre, míče, majáky a střely, boti, srážky i trestná střílení běží na něm. Svého jezdce řídí každý u sebe, takže vlastní ovládání nemá zpoždění.
- Server drží i denní dobu zápasu, takže všichni vidí stejnou oblohu.
- Ostatní vidí tvou přezdívku (jmenovka nad jezdcem), skin a díly skútru. Přezdívku, která vypadá jako osobní údaj (telefon, e-mail, adresa…) nebo je sprostá, server nahradí jménem `Pilot` s číslem.
- Zpomalení při psaní (`typing.slowMo`) funguje jen v SOLO, v zápase serveru čas běží všem stejně.
- `dist/voxel-polo.html` otevřený dvojklikem a publikovaný artefakt nemají server: LAN a ONLINE jsou v menu zašedlé.
- Stránka na webu (GitHub Pages) se připojí na `server.publicOrigin`. Dokud je `null`, hraje jen SOLO a u LAN a ONLINE píše „Brzy“. Až poběží veřejný server (`server/` na hostingu s WebSockety, `lan.enabled: false`), stačí sem dát jeho adresu.

## 6. Mapa configu

Sekce `CONFIG` jsou podle tématu v souborech `src/config/`: `match.js` (zápas, pravidla, týmy, role), `flight.js` (let, drift, srážky, země, ovládání), `balls.js` (míče, majáky, střely, psaní, triky), `ai.js`, `pitch.js`, `scenery.js` (den a noc, kvalita grafiky a detail měst, společná scenérie), `arenas.js`, `look.js` (fanoušci, reklamy, grafika, reakce na události, kamera, barvy, zvuk, UI), `models.js` (voxelové modely jezdců, skútrů a míčů), `effects.js` (částice, kostičky, rázové vlny, ohňostroj, světelné stopy), `garage.js` (díly skútru), `net.js` (jmenovky, přezdívky, upozornění, server).

| Sekce | Co ovládá |
| --- | --- |
| `match` | na kolik bodů se hraje (`targetScore`), zpomalení po gólu, volitelný časový limit (`maxMinutes`), raketový start (`rocketStart`) |
| `rules` | brankoviště s vodou (`creaseDepth`), střela na cestě k bráně (`shot`: čtou ji brankáři, hráč v bráně ji vidí jako kruh), odraz neplatné střely, jistý míč po chycení (`possession`), zpomalení nosiče míče (`carry`), faul na Wardena, lavička a trestné střílení (`penalty`) |
| `teams` | čtyři týmy: název, znak (`crest`), barvy dresu a barvy Wardena (`wardenKit`) |
| `roamer` | jezdec při volném letu nad městem: nemá tým ani roli (`team`, `role`), jeho čísla (`profile`) a barvy (`kit`); skin a díly z garáže má svoje |
| `lineup` | kolik hráčů které role tým má |
| `roles` | rychlost, zatáčení, dosah chytání, hmotnost, kolik z roztočení po výpadu a ze šplhání do sedla po zásahu role snese (`spinShare`); u Wardena osy kláves (`axes`), úkrok a zákroky podél brány (`goalFrame`), rychlosti do stran, nahoru a dopředu, vznášení, zákroky, čas na rozehrání; u Gunnera střely (`missiles`) |
| `flight` | rychlosti, zrychlení, přilnavost, náklon, přemety a let hlavou dolů (`loop`), boost, omráčení, zatáčení při dojezdu |
| `drift` | kdy začne a skončí smyk, samovolné zatáčení, jiskry, mini-turbo |
| `physics` | srážky jezdců (i s rámy branek a lavičkami): odraz, odkud náraz přišel (`hit`), výpad počítá z kterékoli strany a soupeře roztočí (`ram`), zpomalení, kdy vypadne míč, kdy omráčí, spoluhráči, změkčení v okně úhybu barrel rollu |
| `shove` | výpad na soupeře (dosah, kužel míření, síla, nejkratší a nejdelší trvání `time` / `maxTime`, cooldown) |
| `reach` | natažení pro Comet, kdy levé tlačítko sahá po míči, dojezd po minutí |
| `ground` | tlumení nad zemí, pád ze skútru, běh ke skútru (`runSpeed`, `runGrip`, pomalejší ve vodě), nasednutí a vzlet (`mountTime`), varování před zemí, ochrana po lavičce |
| `controls` | klávesy (i tempomat `cruise`), osy pohybu (`axes`), citlivost myši, rozhlížení, joystick bez zamčené myši, tip pro touchpad na Linuxu (`touchpadHint`), míření do brány (`goalAim`), asistence přihrávek, kolik předem zmáčknutý trik počká (`trickBuffer`) |
| `balls` | Comet (hod, přihrávky, dotahování ke spoluhráči) |
| `beacons`, `missiles` | majáky nad hřištěm, nabíjení psaním a naváděné střely Gunnera (zásah `hit`, napůl shozený a šplhání zpět psaním `stagger`, shození se skútrem `knock`, zpomalení, navádění, vzhled) |
| `typing` | psané akce: slova, časy, přesnost, síla hodu, bublina, okno pro kliknutí na cíl |
| `tricks` | triky a zákroky Wardena (o kolik metrů uhnou, okno úhybu `dodge`, dojezd zákroku `carry`), kolik boostu dají a jak únava (`fatigue`) a nejnižší rychlost (`minSpeed`) brání nekonečnému boostu ze sudů |
| `ai` | obtížnosti a chování botů (díly jejich skútrů `levels.*.gear`, přesnost, jak dobře čte brankář střely, kam míří do brány, napadání nosiče z boku, uhýbání střelám, majáky a střelba Gunnerů, trestné střílení) |
| `pitch` | hřiště: rozměry, brána `<=>` (`goal`, `goalFollow`, `goalLook` i neon a běžící LED), zóny bodů (`zones`), voda (`water`: vlny a třpyt), čáry, tráva (`grass`), lavičky a jejich díly (`bench`), výkopové pozice, velikosti (`sizes`) |
| `daylight` | den a noc: délka dne, režimy (v nastavení; v zápase serveru rozhoduje server), dráha slunce, barvy oblohy a světla podle výšky slunce, měsíc, hvězdy, světlomet a lampy, okna měst |
| `quality` | kvalita grafiky: úrovně low / medium / high / ultra a auto (rozlišení `renderScale` × hustota displeje, dosah detailů měst `cityDetail`, dohled a mlha `viewFar`, podíl fanoušků `crowd` a jejich ruce a vlasy `crowdDetail`, částic, hvězd a pylu, dosah jmenovek `players`, kdy ostatní jezdci přejdou na hrubší kostičky `riderLod`, stíny `shadows`, záře `bloom`, vyhlazování hran `msaa`, od jaké hustoty displeje se vyhlazování vynechá `msaaUntil`), auto (`start`, slabé grafiky `weak` začínají na `weakStart`, `up`, `down`, `sample`), co znamenaly staré uložené volby (`legacy`) |
| `detail` | jak se detaily měst stavějí (LOD, jen při volném letu): dlaždice, časový rozpočet, rozměry oken, dveří, říms, komínů, balkonů a cimbuří; lehčí zem pro zápas (`ground`) a rezerva výpočtu, co je vidět přes zdi arény (`sightMargin`) |
| `world` | co mají všechny arény společné: výchozí aréna, mraky, pyl |
| `arenas` | jednotlivé arény (každá s pevným ONLINE zápasem `match`: týmy, velikost hřiště, obtížnost botů): Meadow (terén, stromy, hory, tribuna, obrazovky, stožáry), Colosseum (stavba, ohniště a celý Řím: město kolem `roam`, domy `city`, Tibera `rivers`, akvadukty `aqueducts`, dominanty `landmarks`) a Kraków (Tauron Arena a renesanční Krakov) |
| `crowd` | fanoušci na tribunách: postava (`fan`: tělo, hlava, ruce, vlasy, pohupování, vstávání), mexická vlna (`wave`), kdy je šance zvedne (`excite`), kartičky, jak často zvedají cedule a mozaiky, texty na nich |
| `ads` | reklamy na obrazovkách a praporech: jak často se střídají a co na nich je |
| `feedback` | kosmetické reakce na události: částice (`bursts`, `glow` svítí), rázové vlny (`rings`), záblesk (`flash`), stopy a jiskry (`trails`), otřesy kamery (i potvrzení zásahu `hitConfirm`), cuknutí zorného pole při zásahu (`punch`), dosah zvuků |
| `voxels`, `rider`, `scooter`, `ballModels` | modely z kostiček (`src/config/models.js`, popis tvarů v [CLAUDE.md](CLAUDE.md)): velikost kostičky a stínování rohů, kdy se vzdálený jezdec kreslí z větších kostiček (`far`); jezdec (kostra, části těla, čísla dresu, co nosí každá role); skútr (tvary, svítidla, řídítka a kormidlo, plameny trysek, lišty na střely, skiny); Kometa se svítícími švy a střela |
| `effects`, `lightTrails` | efekty (`src/config/effects.js`): částice, kostičky (trosky, konfety), rázové vlny, ohňostroj, záblesk; světelné stopy za tryskami a za Kometou |
| `graphics`, `camera`, `animation`, `palette` | vzhled (i výška stínů `shadowLift`, kruh střely pro hráče v bráně `shotMarker`, jas všeho svítícího `glow`, stíny od slunce `shadows`, záře `bloom`, barevné ladění `grade`), kamera (i široký pohled Wardena, průhledné branky a pohled při trestném střílení), rychlost animací (i roztočení `spin`, let chyceného míče do ruky `catchPull`, běh `run`, visení ze skútru `hang`, pád se skútrem `tumble`, lehnutí a vstávání `fall`, `getUp`, ležící skútr `lying`, nasedání `mount`), barvy (i HUD, vody a světlý a tmavý motiv menu `light`, `dark`) |
| `audio`, `ui` | hlasitost motoru, větru a varování před střelou, fonty (pixelové pro nadpisy a čísla, čitelný `fontRead` pro vše, co se čte), velikosti písma `fontSize` a jejich násobky `fontScale`, motivy `themes`, rozsahy posuvníků nastavení (`settingsRanges`), mapa města (`cityMap`: velikost, poloměr, vlastní kontrastní barvy `colors`, sever), tajný kód letu nad městem (`flyCode`), měřič výkonu (`perf`) |
| `locale` | jazyky hry (`en` výchozí, `cs`: co je v `src/texts/`); texty samotné jsou tam (bod 7). Přepnutí v nastavení přepíše texty na místě, zápas běží dál |
| `palette.light`, `palette.dark` | barvy čitelných panelů (menu, nastavení, upozornění) ve světlém a tmavém motivu, kontrast WCAG AA |
| `scooter.skins` | skiny skútrů v garáži (v `src/config/models.js`, `SKIN_IDS` v `src/rules/kits.js`, `DEFAULT` jsou barvy týmu): barvy trupu a plamenů, případně dalších dílů |
| `garage` | díly garáže po slotech (`engine`, `body`, `wings`): co mění (`pips` ve statech `speed`, `accel`, `handling`, `boost`, `weight`, jeden pip × `perPip`), jak vypadají (`look`: skrýt a přidat díly modelu), sady pro boty (`presets`), otáčející se skútr v garáži a obrázky dlaždic (`preview`: `thumb`, `target`, pohled každého kroku `views`) |
| `nameTags`, `names`, `toasts` | jmenovky nad ostatními lidmi v zápase serveru (dosah, výška, kolik naráz, mizení), délka přezdívky, upozornění (jak dlouho, kolik naráz) |
| `server` | kde je server při vývoji (`devOrigin` pro stránky z `devHosts`), veřejný server pro stránku na webu (`publicOrigin`, `null` = jen SOLO), cesta websocketu (`wsPath`), opětovné připojení (`reconnect`) |

## 7. Nejčastější úpravy

**Týmy**

- Každý tým v `teams` má `name`, `crest` (znak z `src/ui/icons.js`: `supernova`, `eclipse`, `aurora`, `bocal`), barvy dresu `color`, `shade`, `light` a barvy Wardena `wardenKit`.
- Zápas hrají vždy dva týmy po šesti: tři Strikeři, Warden a dva Gunneři (`lineup`). Které dva týmy hrají, vybírá hráč v SOLO a hostitel v LAN. ONLINE hraje `arenas.*.match.teams` a při volném letu nad městem nemá nikdo tým (`roamer`).
- Nový tým: přidej záznam do `teams` a použij existující `crest`, nebo nakresli nový znak v `src/ui/icons.js` (objekt `ICONS`: barvy a 8 řádků po 8 pixelech, jméno pak dej do `crest`).

**Arény**

- Hřiště je ve všech arénách stejné (hraje se všude stejně). Aréna je všechno kolem: terén, stavby, fanoušci, reklamy, obloha a lampy, které v noci svítí.
- V menu se vybírá ze všech arén. Výchozí je `world.defaultArena`. Louka (`meadow`) nemá město, takže po zápase na ní volný let není.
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
- **Volný let nad městem** (`arenas.*.roam`) je skrytý easter egg: na obrazovce konce zápasu, na stránce SOLO nebo v pauze SOLO zápasu v aréně s městem napiš `ui.flyCode` (`iddqd`, `ui/secretCode.js`). Hra ho nikde neukazuje ani nezmiňuje, na Louce (bez města) kód nic neudělá. Aréna i město stojí na stejném hřišti, takže se svět nestaví znovu.
  - Let začne nad hlavním náměstím (`roam.spawn`). Nahoře je jméno místa, nad kterým letíš (`roam.labelRadius`), vpravo dole mapa města (`ui.cityMap`). Nejsou tu úkoly, kompas ani značky zápasu.
  - Nad městem se létá rychleji (`roam.speed`) a boost je nekonečný (`roam.infiniteBoost`). Okraj mapy je elipsa `roam.bounds`, strop je `roam.ceiling`. Domy, věže, hradby i stěny arény jsou pevné, kamera se jim vyhýbá (`roam.clearRadius`).
  - Let je jen ve tvém prohlížeči. Esc otevře pauzu s tlačítkem Do menu. V LAN ti zůstane místo v lobby, takže další zápas hostitele tě vrátí do hry.
- Všechny rozměry arény jsou metry při velikosti hřiště 1 a rostou s ním. Výjimkou jsou města: jejich metry s hřištěm nerostou. `orbit` je kamera, která krouží za menu, `sky` přebarví denní oblohu a mlhu. Volitelně `view.far` posune hranici dohledu kamery a `clouds` změní mraky (třeba pro velkou mapu).
- **Nové město**: přidej do záznamu arény `roam` (i `shell`), `city`, `rivers`, `landmarks`, případně `aqueducts`, a `terrain` s `fixed: true` podle Říma nebo Krakova. Scenérie pak postaví zem přes `cityGround` a město přes `City` (`src/world/city/`), fyzika ho převezme sama (`src/world/Region.js`). Nové druhy dominant se přidávají do `src/world/city/landmarks/`.
- **Nová aréna**: záznam v `arenas` (`name`, `orbit`, `terrain` a co scenérie potřebuje), modul se scenérií v `src/world/arenas/` a jeden řádek v `src/world/arenas/index.js`. Scenérie postaví, co je kolem hřiště, a vrátí `stands` (sektory sedadel pro fanoušky, v řadách zleva doprava, jak je vidí hřiště), `adSlots` (plochy pro reklamy) a `lamps` (světla, která v noci svítí). Vzor je `Meadow.js`.

**Den a noc** (`daylight`)

- V zápase serveru je obloha serverová (LAN: volba hostitele, ONLINE: `quick.daytime` v `server/config.js`) a všichni vidí stejnou. Jinak platí volba **Denní doba** v nastavení: Cycle, Morning, Noon, Evening, Night (`daylight.modes`, výchozí `default`). Cycle začíná v čase `start` a celý den trvá `cycle` sekund, ostatní režimy stojí na čase `at` (0 půlnoc, 0,25 východ slunce, 0,5 poledne, 0,75 západ).
- Slunce vychází ve směru `path.azimuth` a v poledne stojí `path.tilt` stupňů od zenitu. Měsíc jde po stejné dráze o půl dne pozadu, hvězdy (`stars`) se otáčejí s oblohou.
- Barvy oblohy, mlhy, mraků a světla jsou v `keys` podle výšky slunce a plynule se mezi nimi přechází. Denní klíč (`day: true`) bere barvy z `palette` a z `sky` arény. `night` určuje, kdy svítí okna, lampy a světlomet.
- V noci svítí nad hřištěm světlomet (`floodlight`), lampy arén (`lamps`) a okna ve městech (`windows`: barva, kolik oken svítí).

**Kvalita grafiky a detaily měst** (`quality`, `detail`)

- Volba **Kvalita grafiky** je v nastavení (vlastní stránka menu i pauza): Auto, Low, Medium, High, Ultra (`quality.levels`). Dlaždice řekne, pro koho úroveň je (texty `quality.levels[].about`), a štítky pod ní, co dělá: počítají se z čísel úrovně (`ui.settings.chips`). Úroveň mění rozlišení (`renderScale` × hustota displeje do `maxPixelRatio`), dosah detailů měst (`cityDetail`), dohled kamery a mlhy (`viewFar`), kolik fanoušků (`crowd`, s rukama a vlasy `crowdDetail`), částic, hvězd a pylu se kreslí, do jaké vzdálenosti jsou vidět ostatní hráči a jejich jmenovky (`players`) a kdy ostatní jezdci přejdou na hrubší kostičky (`riderLod`).
- Auto začne na `auto.start`, na grafice zabudované v procesoru (název čipu obsahuje něco z `auto.weak`, např. Intel UHD) na `auto.weakStart`. Podle FPS (`auto.up`, `auto.down`, průměr za `auto.sample` s) přidává nebo ubírá; na úroveň, ze které musela slézt, se už nevrátí, takže obraz neskáče sem a tam.
- Nejnižší úroveň (bez záře a vyhlazování) kreslí rovnou na obrazovku bez PostFX: ušetří buffer a dva průchody přes všechny pixely. Vinětu tam nahradí CSS (`.stage.is-direct`).
- Základní město je jednoduché. Při volném letu dostanou domy blízko kamery (`cityDetail` metrů) okna s okenicemi, dveře nebo krámy, římsy, komíny a balkony, hradby cimbuří a stromy bohatší koruny.
- Svět je rozdělený na čtverce `detail.chunk` metrů. Detaily čtverce se postaví, když se k němu přiblížíš, nejvýš `budget` ms za snímek, a zahodí se za poloměr × `hysteresis`.
- Fyzika ani server detaily nevidí, jsou jen na pohled. Rozměry detailů jsou v `detail.house`, `detail.wall` a `detail.tree`.
- Zápas a menu kreslí krajinu kolem arény lehčí: bez detailů a se zemí, která je do `detail.ground.near` metrů od arény stejně jemná jako při volném letu a dál má každou řadu `grow` × širší. Domy a stromy se kreslí jen do dosahu mlhy od kamery (seřazené od arény, `City.thin`): co je dál, má stejně barvu mlhy.
- Zevnitř arény je město vidět jen přes okraj jejích zdí. Dokud je kamera pod nejnižší přímkou, která by přes okraj ještě na něco ve městě dosáhla, krajina se vůbec nekreslí (`world/city/Sight.js`, přesný výpočet z výšek domů, stromů a země, rezerva `sightMargin`). V Koloseu to platí skoro celý zápas. Při volném letu se krajina kreslí vždy celá (komíny a cimbuří detailů jsou vyšší než domy, se kterými výpočet počítá).
- Na hustém displeji (od `quality.msaaUntil` pixelů na CSS pixel, Retina) se vyhlazování hran vynechá: hrany jsou hladké samy.
- Shadery všeho ve scéně, i schovaných efektů a průhledných bran, se zkompilují hned po změně světa (`Renderer.warm`), ne až uprostřed zápasu: pro kreslení přes PostFX i rovnou na obrazovku, se stíny i bez nich, takže změna úrovně žádné nové shadery nepotřebuje.
- Jezdec tak daleko od kamery, že by kostička skútru zvětšená `voxels.far.scale`× měřila na obrazovce jen `far.pixels` pixelu, se kreslí z takových větších kostiček: vypadá stejně a má asi čtvrtinu trojúhelníků. Svítící kostičky zůstávají malé.

**Fanoušci a cedule** (`crowd`)

- Každých `every` sekund zvedne jeden sektor kartičky, které dohromady tvoří velký nápis (`mosaics`), nebo pár fanoušků zvedne malé cedule (`signs`). Poměr určuje `mosaicChance`, kolik fanoušků zvedne cedule `singleShare`.
- `{team}` se nahradí jménem týmu. Písmena jsou A až Z, číslice, mezera a `! ? . , - ' : ♥` (pixelové písmo v `src/render/pixelFont.js`).
- Po gólu fanoušci střelců skáčou s rukama nahoře a zvednou `goalMosaic`, druzí svěsí hlavy; při trestném střílení `penaltyMosaics`.
- Hlavy sledují Kometu. Když se Kometa přiblíží (do `excite` metrů) k bráně, na kterou tým útočí, jeho fanoušci vstanou a zvednou ruce. Občas obíhá ochozy mexická vlna (`wave`: jak často, rychlost, šířka, kolik kol).
- Na kvalitě high a ultra mají fanoušci ruce a vlasy (`quality.levels[].crowdDetail`). Všechno se hýbe ve vertex shaderu (`render/crowdMaterial.js`): za snímek se mění jen pár uniform, cedule se zapíšou, jen když je někdo zvedne.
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
- Vzhled (`pitch.goalLook`): pixely terče na metr, rám, pruh, podložky a záře v barvách týmu, který bránu brání (`glow.count` a velikost), na horních rozích vlajky týmu s erbem (`flags`), barva rámu, když by gól neplatil (`blocked`). V barvě týmu je i čára jeho brankoviště.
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

- Pohybuje se hlavně v rovině brány: **W a S nahoru a dolů, A a D podél brány, Shift dopředu (kam se dívá) a C zpátky** (`roles.warden.axes` přemapuje osy z `controls.axes`). S `goalFrame` jezdí A a D (i zákroky do stran) po čáře brány na stranu obrazovky, i když se Warden dívá šikmo. Myš otáčí pohled a míří výhozy.
- Rychlosti: do stran `strafe` × `flight.strafeSpeed`, nahoru a dolů `climb` × `flight.climbSpeed`, dopředu nejvýš `forwardSpeed`, dozadu `reverseSpeed`. `grip` je jak svižně se rozjede a zastaví, `drift: false` vypne smyk.
- Boost (mezerník) Wardenovi zrychlí pohyb do stran i nahoru a dolů (`boostAxes`), dobíjí se `boostRegen`. `idleSpeed: 0` znamená, že se bez kláves vznáší na místě.
- `holdTime` je kolik sekund má po chycení Cometu na klidné rozehrání. Nikdo ho nesmí napadnout (kolem něj je bublina). Hází myší nebo psanou přihrávkou (T). Když to nestihne, míč přihraje sám nejlepšímu spoluhráči.
- `ownHalfOnly` ho drží na vlastní polovině (u středové čáry se ukáže hláška).
- `tricks` přemapuje klávesy Q, E, R a F na zákroky `diveLeft`, `diveRight`, `diveUp` a `diveDown` v `tricks.list`. Zákrok skočí `shift` (nebo `rise`) metrů, dosah chytání je při něm × `reach` a po skoku Warden ještě dojede rychlostí `carry`. Zákrok zmáčknutý chvíli předem počká `controls.trickBuffer` sekund, takže jdou řetězit.
- Letí-li střela na tvou bránu (`rules.shot`), uvidíš v rovině brány kruh velikosti svého dosahu (`graphics.shotMarker`): žlutý, když ho máš na dosah, červený, když ne. Kam střela přiletí, počítá `src/rules/shots.js` i s odporem vzduchu a pádem.
- Warden se po zásahu střelou vyšplhá zpátky do sedla za `spinShare` z `missiles.stagger.time`: ztratí pozici, ale brána nezůstane dlouho prázdná.
- Brána je velká a brání se těžko. Bot Warden čte každou střelu o `ai.levels.*.saveError` metrů vedle (jednou za střelu) a chytá stejným dosahem jako hráč (`catchRadius`, asi dosah paží), takže když se splete hodně, je to gól. Chycený míč do ruky viditelně doletí (`animation.catchPull`). Kde stojí, určuje `ai.warden` (`line` před branou, `follow` jak moc jde za míčem do strany, `margin` od okrajů).
- Kamera: `camera.warden` určuje, o kolik dál (`distance`, `height`) a o kolik širší (`fov`, stupně navíc) je pohled nad vodou vlastního brankoviště. Nad vodou platí naplno až k bráně (i za ní), za vodou se během `fade` metrů plynule vrací k normálu, `blend` přechod ještě časově vyhlazuje. Brána, která stojí mezi kamerou a tvým jezdcem, zprůhlední (`camera.seeThrough`). A kamera tě nikdy neztratí ze záběru: tvůj jezdec zůstane do `camera.keepInView` poloviny záběru od středu.

**Gunner: majáky a naváděné střely** (`beacons`, `missiles`)

- Nad hřištěm se objevují svítící majáky (`beacons.count` naráz, poprvé po `first` sekundách, znovu po `respawn`). Stojí mimo brankoviště (`creaseGap`), ve výšce `height` a daleko od sebe (`apart`).
- Gunner, který do majáku vletí první (do `radius` metrů), dostane slovo (`word` písmen). Když ho stihne napsat, nabije se mu jedna střela na lištu skútru. Když ne (nebo ho trefí střela, spadne, fauluje, začne trest), maják zmizí a objeví se jinde. Gól psaní nepřeruší. Na skútru unese nejvýš `missiles.max` střel. Server čeká na psaní nejvýš `claimTimeout` sekund.
- Výstřel: soupeř pod zaměřovačem (do `homing.cone` stupňů a do `lockRange` metrů) a levé tlačítko. Pod zaměřovačem svítí „FIRE“ a kolem soupeře zaměřovací rámeček. Střely mezi sebou mají pauzu `cooldown`.
- Střela pronásleduje soupeře a míří tam, kde bude (nejvýš `maxLead` s dopředu). Zatáčí po kruhu o poloměru `homing.player.radius` od nejhoršího po nejlepší nabití (kvalita psaní), rychlost je `speed` podle rychlosti psaní. Barrel roll zámek zruší, ale dost dobrá střela (`grip`) se vrátí. Po `life` sekundách nebo o cokoli pevného vybuchne.
- Zásah (`missiles.hit`) soupeři vždy vyrazí Comet, hned mu nechá jen `brake` rychlosti, odhodí ho do strany a nahoru (`push`, `lift`, nikdy dopředu) a na `slowTime` sekund ho zpomalí na `slow` rychlosti (HUD ukáže „Zpomalený“). Neomráčí. Chráněného Wardena při výhozu nezasáhne (střelec uvidí ZABLOKOVÁNO), bublinu při psaní prorazí. Jezdcem v okně úhybu barrel rollu proletí (oba uvidí UHNUTO).
- **Napůl shozený** (`missiles.stagger`): zasažený visí z boku skútru (skútr se nakloní o `roll` stupňů) a šplhá zpátky do sedla; sám to zvládne za `time` sekund. Hráč napíše slovo (`word` písmen): každé písmeno ho vytáhne o kus, celé slovo do sedla. Boti šplhají `ai.levels.*.climbTime`. Dokud visí, neřídí, nechytí Comet, nestřílí ani nebere maják, ale další střela ho trefí. Server přijme od stránky šplhání nejvýš tak rychlé jako `minTime`.
- **Shozený se skútrem** (`missiles.knock`): druhý zásah, když visí, nebo zásah nosiče Komety střelou nabitou rychlým psaním (síla aspoň `strongPower`: drží se jen jednou rukou). Jezdec i skútr padají k zemi (`gravity`, skútr se točí `spin`), skútr dopadne `slide` metrů od něj. Pak vstane, doběhne ke skútru a nasedne jako po každém pádu.
- Zásah a výpad je cítit: kdo zasáhl, uvidí značku na zaměřovači a jméno (ZÁSAH, SHOZEN ZE SKÚTRU, a když soupeř zrovna nabíjel, NABÍJENÍ PŘERUŠENO), uslyší zásah odkudkoli a kamera cukne (`feedback.shake.hitConfirm`, `feedback.punch`). Kdo byl zasažen, uvidí červený záblesk a od koho, kamera se otřese.
- Boti: `ai.levels.*.loadTime`, `loadSuccess` a `loadQuality` (jak dlouho a jak dobře nabíjejí), `fireChance` (jak ochotně střílí), `ai.gunner` (kdy jedou na maják, na koho a odkud střílí) a `ai.dodge` (kdy uhnou barrel rollem).
- Vzhled střel a majáků je v `missiles.look` a `beacons.look`, barvy v `palette` (`missile`, `missileTip`, `missileFlame`, `smoke`, `beacon`, `beaconCore`).

**Nosič míče a boost**

- S Cometem se letí pomaleji: `rules.carry.speed` násobí nejvyšší rychlost, `boost` rychlost boostu a `turbo` mini-turbo a raketový start. Soupeři ho tak doženou a mohou ho srazit z boku nebo trefit střelou.
- Boost se v aréně dobíjí `flight.boostRegen` za sekundu (role mohou mít vlastní `boostRegen`). Nad městem je mimo arénu nekonečný (`roam.infiniteBoost`).
- Triky boost doplní jen v rychlosti aspoň `tricks.minSpeed` a každý další trik po sobě dá méně: čerstvost (`tricks.fatigue`) klesne o `cost` za trik a vrací se `recover` za sekundu. Sudy pořád dokola tak boost nedobijí, občasný trik zaplatí celý.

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
  rollLeft:  { ..., duration: 0.5, cooldown: 0.5, boost: 0.07, dodge: 0.25, shift: 5.5 },
  backflip:  { ..., duration: 0.9, rise: 3 },
  diveLeft:  { ..., duration: 0.32, cooldown: 0.15, shift: 9, carry: 10, reach: 1.7, recover: 0.15 },
```

- `shift` je přesně o kolik metrů se jezdec během triku posune do strany (`dir` určuje stranu), `rise` o kolik metrů nahoru (záporné číslo dolů).
- `duration` je délka triku. Prvních `dodge` sekund tě netrefí střela a nárazy i výpady jsou slabší (`physics.dodgeFactor`), úhyb tedy chce načasovat.
- `cooldown` je pauza před dalším trikem, `boost` kolik boostu přidá (× combo × čerstvost, viz Nosič míče a boost), `reach` zvětšení dosahu chytání, `carry` jakou rychlostí jezdec po triku ještě dojede a `recover` dojezd bez kontroly, když zákrok mine.

**Velikost a tvar hřiště**

- Hřiště je kulatější elipsa v poměru zhruba 1,2 : 1 (jako Koloseum). Základní rozměry při `scale: 1` jsou v `pitch.surface` (trávník) a `pitch.bounds` (prostor letu i strop `top`). Kolem hřiště je neviditelná stěna na elipse `bounds`, míče se od ní odrážejí.
- `pitch.sizes` obsahuje velikosti hřiště. Vybírá se v SOLO a v LAN, ONLINE hraje `arenas.*.match.pitchSize`. `scale` násobí trávník, prostor pro let i celou arénu kolem (metry měst s hřištěm nerostou). Přidat vlastní: `{ id: 'giant', name: 'Giant', scale: 2 }`.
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
- Výpad (levé tlačítko na soupeře) je mířený: počítá se z kterékoli strany s vahou `physics.ram.weight`. Od `physics.ram.knockDv` soupeře roztočí na `ram.spin` sekund a vyrazí mu Comet, takže i nosiče, který ti ulétá, srazíš zezadu. Výpad trvá, dokud podle vzdálenosti a rychlosti soupeře nedoletí (`shove.time` až `shove.maxTime`).
- Z tvrdosti nárazu `bumpDv` je zakolísání, `knockDv` vyražený Comet (jen opravdová srážka, lehké ťuknutí míč nevyrazí) a `stunDv` omráčení. `bumpRecover` a `knockRecover` jsou jak dlouho po nárazu jezdec dojíždí bez kontroly.
- Nárazy mezi spoluhráči jsou měkčí (`physics.teammate`), spoluhráč míč prakticky nevyrazí.
- Míč jistě v rukou: `rules.possession.secure` sekund po chycení Comet nevyrazí žádný náraz ani výpad (jen omráčení nebo střela), výpad je pak jen tvrdý náraz bez roztočení. Kdo o míč přišel, nechytí ho zpátky `lostHands` sekund.
- `shove.speed` a `shove.cooldown` jsou síla a frekvence výpadu, `shove.range` a `shove.cone` odkud se dá mířit. Když by výpad šel z boku, pod zaměřovačem svítí „SIDE RAM“.
- Boti napadají nosiče jen po jednom (`ai.pressers`). Přiletí mu k boku (`flankOffset`), počkají, až míč přestane být jistý, a narazí ramenem, když je úhel dost boční (`ramSide`). Spoluhráči drží od svého nosiče odstup `carrierSpace`.
- Hmotnost rolí je v `roles.<role>.mass`.
- Boti se vyhýbají ostatním (`ai.personalSpace`, `swerveLead`) i rámům branek a lavičkám (`ai.rimSpace`).

**Skútr, pád a chůze**

- Každý jezdec letí na závodním skútru s tryskami (`scooter`): trup, sedlo, kapota, řídítka, lišty na střely a trysky jsou díly jako u laviček (`parts`: kvádr, profil vytažený do šířky nebo válec; barvy dresu `team`, `teamLight`, `teamShade` nebo z `scooter.colors`).
- Plameny zadních trysek rostou s rychlostí a nejdelší jsou při boostu (`jets.length`), spodní trysky hoří nejvíc při vznášení (`liftLength`). Kde leží střely Gunnera, určuje `scooter.rails`.
- Nad zemí skútr sám brzdí pád: `ground.cushionHeight` odkud a `ground.cushion` jak silně. Shodí tě jen strmý a rychlý let do země (`ground.crashSpeed`) nebo dopad v omráčení.
- `dazeTime` je jak dlouho ležíš (posledních `animation.getUp` sekund vstáváš přes klek), `runSpeed` rychlost běhu a `runGrip` jak rychle se rozběhneš a zastavíš, `waterWalk` zpomalení ve vodě a `scooterSlide` s `slideShare` jak daleko skútr odletí. Vstaneš čelem ke skútru, stačí držet W. Skútr leží na boku a označuje ho svítící kruh.
- Nasedání trvá `mountTime`: jezdec přejde k boku skútru, postaví ho, přehodí nohu a trysky ho zvednou do výšky vzletu (`animation.mount`).

**Psaní**

- `typing.words` jsou slova, `typing.tiers` určuje, jak dlouhé slovo dostaneš podle délky přihrávky. Slovo na majáku má `beacons.word` písmen.
- `typing.aimWindow` je čas na kliknutí na cíl, `timingPenalty` ztráta přesnosti za pozdní klik, `minPower` síla hodu při nejpomalejším psaní.
- `typing.slowMo`: 1 znamená bez zpomalení, 0.3 zpomalí čas při psaní (jen ve hře jednoho hráče).
- `typing.bubble` zapíná ochrannou bublinu při psaní. Chrání před nárazy a výpady, střela ji prorazí.
- Psát jde i znaky přes AltGr (Windows) a Option (Mac).

**Obtížnost soupeřů**

- Obtížnost botů se vybírá v SOLO a v LAN, ONLINE hraje `arenas.*.match.difficulty`. `ai.levels.easy`, `normal` a `hard`: díly skútrů (`gear`: `stock` sériové, `random` náhodné, `preset` sada role z `garage.presets`), reakční doba, rychlost, přesnost přihrávek a střel, uhýbání, dosah a čtení střel brankářem (`saveError`), výpady, nabíjení a střelba Gunnerů a raketový start.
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

- Všechny texty jsou v `src/texts/cs.js` (výchozí) a `src/texts/en.js`. Oba soubory mají stejný strom jako `CONFIG` (`roles.striker.name`, `arenas.krakow.roam.city`, `ui.texts.*`, `garage.parts.*`…) a `src/texts/apply.js` je položí přes config v jazyce hráče, takže kód dál čte `CONFIG.ui.texts` a server dostane config ve stejném tvaru. Klíče obou jazyků musí sedět (hlídá to `npm test`).
- Texty z `index.html` mají atribut `data-text="menu.solo"` (cesta pod `CONFIG.ui`), vyplní je `src/ui/i18n.js`.
- Nápisy davu a reklam kreslí pixelový font jen s A–Z, proto jsou česky bez háčků.
- Nový jazyk: zkopíruj `en.js`, přelož a přidej ho do `TEXTS` v `config.js` (`locale.available` se z něj vezme sám).
- Jazyk se volí v nastavení (menu i pauza) a stránka se načte znovu. Zvuky jsou jako recepty v `RECIPES` v `src/audio/Sfx.js`.

## 8. Přidání nového triku

1. Do `tricks.list` přidej záznam, třeba `flatSpin: { label: 'FLAT SPIN', axis: 'yaw', dir: 1, duration: 0.6, cooldown: 0.3, boost: 0.1, shift: 2 }`.
2. Do `controls.keys` přidej klávesu se stejným jménem: `flatSpin: ['KeyG']`.
3. Do `ui.controlHelp` v `src/texts/cs.js` i `en.js` přidej řádek, aby byl trik v nápovědě.

## 9. Kde je logika (když config nestačí)

| Soubor | Co dělá |
| --- | --- |
| `core/Simulation.js` | celý zápas bez grafiky: jezdci, míče, majáky a střely, pravidla, boti a jejich díly, fáze (i faul a trestné střílení); `setupRoam` je volný let nad městem na stejném hřišti. Běží v prohlížeči i na serveru |
| `core/Game.js` | stránka kolem simulace: menu, zápas (SOLO, nebo zrcadlo zápasu serveru), kamera, denní doba, kvalita grafiky, pauza, herní smyčka |
| `core/game/` | další části `Game` podle odpovědnosti: zápas a co po něm (`match.js`: SOLO, zápas serveru, konec, hrát znovu, let nad městem), spojení se serverem (`net.js`: LAN lobby, ONLINE sestava, přezdívka, skin a díly pro server) |
| `core/settings.js` | uložené volby menu, garáže a nastavení (localStorage) a jejich kontrola při čtení |
| `core/feedback.js` | zvuky, částice a otřesy kamery jako reakce na události hry (čísla v `CONFIG.feedback`) |
| `core/DayClock.js` | denní doba v jednom z režimů (běží i na serveru) |
| `core/Input.js` | klávesnice a myš: zamčení myši, joystick, AltGr při psaní |
| `entities/Rider.js`, `entities/rider/` | let (i osy a rychlosti Wardena, úkrok podél brány `side`, zpomalení nosiče a po zásahu, visení ze skútru `stagger` a pád se skútrem `tumbling`), drift; v `rider/`: tlumení nad zemí, pád, běh a lavička (`ground.js`), nárazy zvenku, roztočení, napůl shození a šplhání zpět (`knocks.js`), výpad, natažení a raketový start (`moves.js`). Díly garáže (`setLoadout`, násobiče `perf`). Stejné pro hráče i boty |
| `entities/Comet.js`, `Beacon.js`, `Missile.js` | míč (dotahování přihrávky), majáky (kde se objeví, kdo je zabral) a naváděné střely |
| `rules/Collisions.js` | srážky jezdců podle směru nárazu a fauly |
| `rules/Contacts.js` | chytání Cometu, zabrání majáku, zásahy střelami (i úhyb a blok) |
| `rules/shots.js` | kde střela protne rovinu brány (i s odporem vzduchu a pádem): čtou ji boti v bráně i kruh pro hráče |
| `rules/Match.js` | skóre, góly podle zón brány, brankoviště, konec zápasu |
| `rules/gear.js`, `kits.js` | díly garáže (součet pipů, násobiče statů, díly botů podle obtížnosti); dresy a skiny (`SKIN_IDS`, `skinOf`) |
| `control/PlayerController.js` | myš a klávesnice hráče (osy podle role), co dělá levé tlačítko, míření do brány, psané akce, nabíjení na majáku, trestné střílení |
| `control/commands.js` | akce hráče (hod, přihrávka, nabití, výstřel): v SOLO hned, v zápase serveru se posílají serveru |
| `control/Tricks.js` | triky a zákroky: otočka, posun o `shift` a `rise`, dojezd `carry`, combo, únava a boost |
| `control/aiBrains.js`, `AIController.js` | rozhodování a řízení botů |
| `control/actions.js` | hod, přihrávka, kam mířit do brány, majáky, nabití, výstřel a zásah (sdílí hráč i boti) |
| `net/realtime.js`, `NetClient.js`, `Mirror.js`, `protocol.js`, `source.js` | jedno websocket spojení (samo se znovu připojí a pošle `hello`), zprávy zápasu, zápas serveru na stránce (jména, skiny a díly podle `roster`, ostatní jezdci v rytmu hodin serveru), formát a jména zpráv (`MSG`), místa v sestavě (`pickSeat`), odkud je server |
| `server/` | server LAN a ONLINE (vstup `lan.mjs`, lobby `realtime/LanRoom.js`, rychlé zápasy `realtime/QuickMatch.js`, zápas `realtime/MatchHost.js`), podrobně v [server/README.md](../server/README.md) |
| `render/voxels.js` | voxelový engine: tvary z configu → kostičky → jeden mesh se stínováním rohů a svítícími kostičkami, k tomu hrubší dvojče z větších kostiček pro vzdálené jezdce |
| `render/RiderView.js`, `riderModel.js`, `scooterModel.js`, `models.js`, `BallViews.js` | co je z jezdců, skútrů (skin a díly garáže), míče, majáků a střel vidět, a jak se hýbou (pózy, plameny, řídítka, kormidlo, dýchání, švy Komety) |
| `render/Effects.js`, `Trails.js` | částice, kostičky, rázové vlny, ohňostroj a záblesk; světelné stopy za tryskami a Kometou |
| `render/Renderer.js`, `PostFX.js`, `water.js` | vykreslení: stíny od slunce kolem kamery, vyhlazení hran, záře (bloom) a barevné ladění, shadery zkompilované předem (`warm`); shader vody v brankovišti |
| `tools/viewer.js` | prohlížeč modelů (`viewer.html`) |
| `render/ScooterPreview.js` | otáčející se skútr v garáži a obrázky jejích dlaždic (jeden vlastní malý WebGL, uvolní se při zavření garáže) |
| `render/ShotMarker.js` | kruh v rovině brány, kam letí střela (jen pro hráče v bráně) |
| `render/Daylight.js`, `Quality.js` | obloha, slunce (i směr stínů), měsíc, hvězdy a světla podle denní doby; úroveň kvality grafiky (i automaticky podle FPS) |
| `render/CameraRig.js` | kamera (i široký pohled Wardena a pohled přes rameno při trestném střílení) |
| `render/pixelFont.js` | pixelové písmo a loga pro cedule, reklamy a čísla na terčích |
| `world/Pitch.js`, `polygon.js` | hřiště jako data: rozměry, brány `<=>` a jejich pevné rámy, zóny, voda, pevné lavičky, výkopové pozice; počty s konvexními mnohoúhelníky |
| `world/World.js` | vše, co je vidět: obloha, trávník s čarami a vodou (shader z `render/water.js`), lavičky, mraky, světlomet a svítící lampy a aréna kolem |
| `world/Goals.js`, `Crowd.js`, `AdBoards.js` | brány (neon, běžící LED, které po gólu slaví, terč jen pro střelce a průhlednost před kamerou), fanoušci s kartičkami a mozaikami, reklamní plochy |
| `world/Terrain.js`, `terrainShape.js`, `geometry.js` | terén arény jako mesh a jako čistá čísla (kopce, jezero, samostatné kopce, řeky, rovné náměstí arény), pomocné funkce pro stavby na elipsách (i fanoušci po sektorech, oblouky) |
| `world/solids.js` | pevná tělesa (otočené kvádry, válce), odrazy od nich a mřížka pro rychlé hledání |
| `world/Region.js` | město jako fyzika: terén a voda, okraj mapy, strop, pevné budovy, stěny arény, kdo je v aréně, start nad náměstím. Běží i na serveru |
| `world/city/` | města: plán ze configu (`plan.js`), modely dominant (`landmarks/renaissance.js`, `landmarks/roman.js`), zem plná a lehká (`ground.js`), vykreslení a okna v noci (`City.js`, `facades.js`), detaily podle vzdálenosti (`CityDetail.js`, `details.js`), kdy zdi arény schovají celé město (`Sight.js`) |
| `world/arenas/` | scenérie arén (`Meadow.js`, `Colosseum.js`, `Krakow.js`), jejich seznam (`index.js`) a tvary pro fyziku (`shells.js`) |
| `ui/Hud.js`, `Menus.js`, `menu/`, `SettingsPanel.js`, `NameTags.js`, `Minimap.js`, `CityMap.js`, `Toasts.js`, `icons.js`, `secretCode.js`, `PerfMeter.js` | HUD (munice, majáky, zaměření, potvrzení zásahu a červený záblesk, zpomalení, tempomat, jméno místa při volném letu), menu po stránkách (`menu/solo.js`, `lan.js`, `online.js`, garáž po krocích `garage.js`, konec zápasu `end.js`), nastavení v kartách (vlastní stránka menu i pauza), jmenovky nad lidmi, minimapa hřiště a mapa města, upozornění, ikony a vlajky jazyků, tajný kód, měřič výkonu (`?perf`) |
| `texts/`, `ui/i18n.js`, `ui/theme.js` | texty v češtině a angličtině a jejich položení přes config; texty stránky; barvy, fonty, velikost písma a světlý/tmavý motiv |

## 10. Garáž: skiny a díly

V menu → **Garáž** je všechno hned k dispozici, bez měny a odemykání. Jde se po krocích jako v Mario Kartu: **lak** (skin, `DEFAULT` jsou barvy týmu), **motor** (`engine`), **trup** (`body`), **křídla** (`wings`) a **souhrn**. Každý krok je mřížka dlaždic s obrázkem tvého skútru, jaký by s tou volbou byl (z pohledu, kde je díl vidět, `garage.preview.views`). Najetí myší nebo fokus ukáže volbu na velkém otáčejícím se skútru a pruhy staty dopředu (co by přibylo, co ubylo, blikají). Kliknutí nebo Enter volbu uloží a jde dál, Zpět nebo Esc o krok zpět (z prvního kroku domů), šipky přecházejí mezi dlaždicemi. Volba se uloží v prohlížeči a v LAN a ONLINE ji server dostane v `hello`, takže ji vidí i ostatní a platí i pro jejich zápas.

**Staty a pipy** (`src/config/garage.js`): díl mění staty o celé pipy (`pips`). Jeden pip násobí stat × (1 + `perPip`), mínus pip × (1 − `perPip`). Součet přes všechny díly se ořízne na ±`maxPips`.

| Stat | Kde působí |
| --- | --- |
| `speed` | nejvyšší rychlost (volnoběh, plyn, boost) |
| `accel` | jak rychle se na ni dostaneš (brzda zůstává) |
| `handling` | přilnavost, úkrok a stoupání, jak ostře zatáčí smyk, jak rychle se otáčí bot (myš hráče limit otáčení nemá) |
| `boost` | jak dlouho vydrží a jak rychle se dobíjí boost, délka mini-turba a raketového startu |
| `weight` | hmotnost při srážkách a o kolik méně tě odhodí náraz |

Násobí se hodnota, kterou už určila role, takže Warden si drží vlastní pohyb.

**Pravidlo rovnováhy:** pipy každého dílu dávají součet 0 a jeden díl posune jeden stat nejvýš o `partPips`. Něco lepšího vždycky něco stojí. Hlídá to `src/test/gear.test.js`, který taky ověří, že turbo je nahoře rychlejší a sprint se na rychlost dostane dřív.

**Boti** dostávají díly podle obtížnosti (`ai.levels.*.gear`): `stock`, `random`, nebo `preset` (sada své role v `garage.presets`).

**Nový díl:** záznam do `garage.parts.<slot>` s `pips` (součet 0) a `look` (`hide` skryje díly modelu z `scooter.parts` podle `id`, `add` přidá díly ve stejném tvaru jako `scooter.parts`). Jméno a popis patří do `garage.parts.<slot>.<id>` v `src/texts/cs.js` i `en.js`. Pak spusť `npm run balance`: odehraje zápasy botů, kde jeden tým letí s tím dílem a druhý sériově. Vypíše výhry, remízy a rozdíl gólů pro každý díl a žádný by neměl vyhrávat výrazně častěji než sériový skútr (`BALANCE_MATCHES` zápasů na díl, `BALANCE_MINUTES` minut každý).

## 11. Testy a kontroly

```bash
npm test                  # unit testy hry i serveru: simulace, díly a rovnováha, protokol, LAN lobby, rychlé zápasy, přezdívky
npm run lint              # ESLint celého repa (hra, server, skripty)
npm run review            # nepoužívané soubory a exporty, opakované helpery, příliš dlouhé soubory
npm run build             # build musí projít; dist/ se commituje
npm run test:e2e          # produkční build z disku v Chromiu: menu bez serveru, SOLO zápas, řízení, jen klávesnice, garáž po krocích a po F5, maják přes gól, tajný let nad Římem a Krakovem
npm run test:e2e:server   # dvě stránky proti skutečnému serveru: LAN lobby a zápas, ONLINE rychlý zápas (jméno, skin a díly druhého, odchod k botovi, konec)
npm run balance           # zápasy botů: každý díl garáže proti sériovému skútru
npm run shots             # WebGL screenshoty všech arén ve dne i v noci a letu nad městy (složka z E2E_OUT)
```

`E2E_ONLY=soloMatch,garagePersists npm run test:e2e` spustí jen vybrané scénáře. Scénáře, které měří let, čekají v čase hry (`ctx.time`), takže projdou i na pomalém počítači se softwarovým WebGL.

## 12. Jak přispívat

1. Větev z `main` (`feature/…`, `fix/…`, `chore/…`), malé commity s prefixem `feat(…):`, `fix(…):`, `refactor(…):`, `test:`, `docs:`, `chore:`; nový `dist/` jako `build:`.
2. Každá nová laditelná hodnota patří do configu (`src/config/*`, pro server `server/config.js`). Žádná magická čísla.
3. Texty pro hráče jen v `src/texts/cs.js` a `en.js` (stejné klíče a žádná čeština mimo ně, hlídá `npm test`).
4. Před merge projdi [docs/REVIEW_CHECKLIST.md](REVIEW_CHECKLIST.md) a zapiš do něj výsledek kontroly.
5. Push do `main` spustí `.github/workflows/pages.yml`: testy, build a nasazení SOLO na <https://simcak.github.io/Voxel-Polo/>. Když testy neprojdou, web zůstane na minulé verzi. Jednorázově musí být v nastavení repa Settings → Pages → Source: **GitHub Actions**.

## 13. Historie

| Tag | Co je v něm |
| --- | --- |
| `v7-sport` | sport Voxel Polo se SOLO a LAN před otevřeným světem |
| `v8-open-world` | vzdělávací otevřený svět o finanční gramotnosti: ekonomika, telefon, podvody, daně, obchody, výzvy, odznaky na Solaně, server na Fastify a SQLite |

Dnešní verze (v9) se vrátila ke hře: otevřený svět je pryč, z novější doby zůstaly herní opravy, nastavení, texty cs/en, jmenovky, skiny a nástroje. Starší stav otevřeš třeba `git checkout v8-open-world`.

Grafika v11: jezdci, skútry a míče jsou detailní modely z kostiček popsané daty (`src/config/models.js`, prohlížeč `viewer.html`), stíny od slunce, záře (bloom), vyhlazování hran, voda se shaderem, neonové brány s LED, světelné stopy, trosky, konfety a ohňostroj. Jak to měnit: [CLAUDE.md](CLAUDE.md).

Hra se vyvíjí na `main` a odtud se SOLO nasazuje na web.
