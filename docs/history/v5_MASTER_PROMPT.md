# Master prompt v5 – Voxel Polo

> Navazuješ na projekt Voxel Polo (three.js, ES moduly, jediný zdroj nastavení `src/config.js`, event bus, stejná pravidla pro hráče i boty, LAN s autoritativním serverem). Zachovej architekturu. **Každá nová hodnota patří do `config.js`, žádná magická čísla v kódu.** Žádné názvy chráněné autorským právem.

**0. Oproti v4**
- Hraje se do `match.targetScore` (242), Glint zápas neukončí. Tracker po Glintu hraje dál v jiné roli.
- Srážky jsou směrové, míč je po chycení chvíli jistý. Terče jsou 4 kosočtverce do kosočtverce, lavičky jsou pevné.
- Faul a trestné střílení jsou animované (zpomalení, let na lavičku, klouzání na místa). Přemety a let hlavou dolů. Space je boost, Shift stoupání.

**1. Zápas a Glint**
- `Match`: konec, když tým dosáhne `targetScore` (po gólu i po Glintu), `reason` je 'target' nebo 'time'. `maxMinutes: 0` znamená bez limitu. Hodiny běží nahoru (s limitem odpočítávají).
- Glint (`entities/Glint.js`): světle fialová poletující kostička. `fatigue` roste během honičky (`tireTime`), po úprku je `winded` (`windedSpeed`, dokud nenabere `recoverAt`). Po zapečetění (`seal`) se na `respawnAfter` schová a vrátí se, dokud je na hřišti Tracker, pak zmizí.
- Role: `Rider.setRole` mění roli, `slot` (role a index v sestavě) zůstává pro LAN místa. `Simulation.afterGlint`/`changeRole`/`pickRole`: bot hned `ai.afterGlintRole`, člověk dostane `afterGlint.default` a během `choiceTime` přepne klávesou 1/2 (příkaz `role`). Událost `rider:role` přestaví `RiderView` a kartu role. V LAN je role na konci zabaleného jezdce, `Mirror` změnu pozná sám.

**2. Srážky a míč**
- `rules/Collisions.js`: tvrdost = dv × váha podle směru (`physics.hit` side/front/rear) × `teammate` × barrel roll. Rychlost po nárazu `Rider.hitSpeed(dv·along, 1 − boční ztráta)`.
- `Comet.secure`: `rules.possession.secure` sekund po chycení míč nevyrazí nic kromě omráčení. `lostHands` je blokace chycení pro toho, kdo míč ztratil.
- Boti: nosiče napadá `ai.pressers` strikerů, z boku (`flankOffset`, `ramSide`, náraz ramenem bez `ramFacing`). Spoluhráči drží `carrierSpace`. Hráč vidí „SIDE RAM“, když by výpad šel z boku (`actions.hitSide`).

**3. Hřiště**
- Terče jsou kosočtverce: `Pitch.faceOffset` (L1, 0 střed, 1 kraj) pro gól a zóny, `rimOffset` je vzdálenost od středové čáry rámu (`frameSize`: inner/centre/outer poloviční úhlopříčky). `Hoops.js` staví rám a pás z `ExtrudeGeometry`, plochu s kosočtvercovými zónami.
- Lavičky: díly v `pitch.bench.parts`, `Pitch.benchSolids` vrací otočené kvádry (i tyč dolů), `World` z nich jen staví meshe. `Pitch.pushOffSolids` (rámy i lavičky, jezdci i míče) a `solidGap` (vyhýbání botů). Událost `solid:bump`.

**4. Faul a trestné střílení**
- Fáze `foul`: `rules.foul.slowMo` po `showTime`, kontakty vypnuté, hodiny stojí, banner FOUL!. Faulující letí na lavičku (`sendToBench(spot, seconds, travel)`, oblouk `benchArc`).
- `startPenalty` používá `Rider.glideTo` (zahlášené efektem pro LAN): všichni plynule doklouzají během `setup`, zmražení jezdci klouzají v `Simulation.physics` i v `Mirror.step`. Konec přípravy vyšle `penalty:go` (SHOOT!). Letící střela je zpomalená `shotSlowMo` (v LAN příznak v `pen[4]`). Kamera se nepřeskakuje.

**5. Kamera a let**
- `flight.loop`: sklon se přetáčí (`wrapAngle`), `Rider.orient()` počítá forward/right/up. `upsideDown` obrací zatáčení myší a vypíná drift. Kamera: `followPitch(p) = p − (1 − pitchFollow)·sin p`, vektor nahoru kamery podle jezdce.
- Warden: široký pohled naplno nad celou vodou (i před terči a za nimi), `fade` metrů za ní. Kamera se smí dívat skrz terče, terč mezi kamerou a hráčem zprůhlední (`camera.seeThrough`, `Hoops.update`). `CameraRig.keepInView` drží hráče vždy v záběru.

**6. Vzhled a UI**
- Ploché vrstvy (terén, trávník, čáry, voda, čára brankoviště, stíny) se kreslí v pevném pořadí `DRAW_ORDER` (`render/Renderer.js`): trávník a čáry bez hloubkového testu, voda, čára a stíny jen s testem. Nic z nich neproblikává. Slunce má pořadí na meších, ne na skupině (jinak ho přemalovala obloha). Hlava jezdce ani lavičky nemají dvě různobarevné plochy ve stejné rovině.
- `palette.highlight` pro zvýraznění v HUD, `palette.glint` je fialová. Návody k rolím `ui.guides` (pauza: vlastní role, menu: všechny), Swatter vidí značky volných Stingerů.
- Hozený Stinger (`stingerCatch.homing`, `actions.stingerHoming`): míří na místo setkání, zatáčí po kruhu o poloměru podle kvality hodu (`clicked`/`picked`/`bot`), dost dobrý hod (`grip`) drží zámek i přes barrel roll. Příkaz `stingerThrow` nese `quality` a `clicked`, homing spočítá server.

**7. Dodávka**
- `npm run build`. README popisuje nová pravidla a config.
- Hotovo znamená: build projde a headless kontroly projdou (zápasy botů ve všech arénách, velikostech a obtížnostech do cíle, faul → trestné střílení, góly do kosočtverce, lavičky, směrové srážky, přemety, Glint a role, LAN s rolí).
