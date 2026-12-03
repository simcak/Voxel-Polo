# Master prompt v4 – Voxel Polo

> Navazuješ na projekt Voxel Polo (three.js, ES moduly, jediný zdroj nastavení `src/config.js`, event bus, stejná pravidla pro hráče i boty, LAN s autoritativním serverem). Zachovej architekturu. **Každá nová hodnota patří do `config.js`, žádná magická čísla v kódu.** Žádné názvy chráněné autorským právem.

**0. Oproti v3**
- Díry v hřišti jsou pryč celé: tunely, jámy, brány i okruh kolem stadionu. Kolem hřiště je neviditelná stěna na elipse `pitch.bounds`, podlaha je všude rovná (`Pitch.groundAt`).
- Věže kolem stadionu jsou pryč, správa arén je nová (bod 1).

**1. Arény**
- Hřiště (`world/Pitch.js`: rozměry, terče, brankoviště, lavičky, výkopové pozice, fyzika) je ve všech arénách stejné. Aréna je všechno kolem: `CONFIG.arenas.<id>` a scenérie v `src/world/arenas/<Name>.js`, zapsaná v `arenas/index.js` (`SCENERY`).
- `World.js` staví sdílené části (obloha podle `arena.sky`, trávník s čarami a vodou, terče, lavičky, mraky, pyl) a scenérii arény, která vrátí `stands` (sektory sedadel v mřížce řad × sloupců, zleva doprava z pohledu hřiště) a `adSlots` (plochy pro reklamy).
- Volba arény: menu (solo i LAN host), `settings.arena`, `Simulation.setup({ arena })`, lobby a `setupMessage` v LAN.
- **Meadow**: dnešní krajina (kopce, jezero, stromy, hory), skromná tribuna na straně trestných laviček a naproti obrazovky pro reklamy.
- **Colosseum**: Koloseum jako nové (podium, hlediště po patrech s ochozy a vomitorii, tři arkádová patra s polosloupy a sochami, atika se štíty a stěžni, velarium, císařská lóže, prapory s reklamou), okolo Řím (domy, cypřiše, pinie, akvadukt, Kolos). Všechny kruhy rostou od hranice letu.
- Fanoušci (`world/Crowd.js`, `CONFIG.crowd`): instancovaní fanoušci, kartičky jako jeden InstancedMesh s dlaždicí atlasu na instanci. Občas celý sektor zvedne mozaiku s nápisem pro tým (čitelná z hřiště), jindy pár fanoušků malé cedule. Po gólu skáčou a zvednou `goalMosaic`.
- Reklamy (`world/AdBoards.js`, `CONFIG.ads`): střídají se na obrazovkách a praporech. Teď logo 42 a PRAGUE. Písmo a loga jsou pixelové v `render/pixelFont.js`.

**2. Hřiště**
- Brankoviště je mělká voda (`Pitch.inWater`, `ground.waterWalk`, cákání). Gól platí jen zpoza ní.
- Místo obručí jsou na každé straně 3 plovoucí terče do trojúhelníku (v kódu `hoops`). Rám je pevný (`Pitch.pushOffRims`: jezdci odskočí a zakolísají, míče se odrazí, boti se mu vyhýbají). Body podle zóny terče (`pitch.zones`, `Pitch.zoneAt`). Terčovou plochu vidí jen stránka, jejíž hráč drží Comet (`world/Hoops.js`).

**3. Stingery**
- Pálka je pryč. Stingery honí všechny. Swatter je chytá: levé tlačítko zvedne ruce na `stingerCatch.window` a Stinger, který v té době doletí zepředu, je chycený (`Contacts`, `actions.catchStinger`). Kvalita podle načasování (`ideal`, `tolerance`, `floor`), v HUD zmenšující se kruh.
- Pak se automaticky krotí psaním (druh `tame`, nestihne = vytrhne se a zasáhne), pak klik na soupeře a hod (`stingerThrow`). Síla podle rychlosti psaní, přesnost = chycení × psaní × klik, kliknutý soupeř = řízená střela.
- Boti chytají s chybou `catchError`, krotí `tameTime` s úspěšností `tameSuccess`.

**4. Trestné střílení**
- Faul na chráněného Wardena: viník na lavičku (zůstává) a faulovaný tým střílí trestné střílení (`Simulation.startPenalty`, fáze `penalty`, `rules.penalty`).
- Střelec (člověk, jinak bot) na spotu s Cometem je `pinned` (otáčí se a hází, nelétá). Soupeřův Warden chytá, ostatní stojí `frozen` na výkopových pozicích, Stingery odpočívají, čas stojí. Konec: gól, zákrok, mimo, nebo vypršení času (Comet dostane Warden).
- Kamera ostatních ukazuje střelu přes rameno střelce (`CameraRig.watch`). V LAN nese snímek `pen`, efekt `placeAt` přesune hráče.

**5. Minimapa**
- Kreslená v měřítku, jedno měřítko pro obě osy: prostor letu, trávník s čarami, voda, terče, lavičky. Comet je vidět i v rukou nosiče, hráč je šipka. Hráč útočí doprava.

**6. Dodávka**
- `npm run build` → `dist/voxel-polo.html` a `dist/artifact.html`. README je česky a popisuje úpravy přes config (i jak přidat arénu) a spuštění (i LAN).
- Hotovo znamená: build projde, headless zápasy botů ve všech arénách, velikostech a obtížnostech projdou, vynucený faul projde trestným střílením, v konzoli prohlížeče nejsou chyby, hra je znovu publikovaná.
