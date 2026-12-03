# Master prompt v3 – Voxel Polo

> Navazuješ na projekt Voxel Polo (three.js, ES moduly, jediný zdroj nastavení `src/config.js`, event bus, stejná pravidla pro hráče i boty). Zachovej architekturu. **Každá nová hodnota patří do `config.js`, žádná magická čísla v kódu.** Žádné názvy chráněné autorským právem (hra má vlastní názvy: Comet, Stinger, Glint, Striker, Warden, Swatter, Tracker).

**0. Architektura**
- `core/Simulation.js` je celý zápas bez grafiky a DOM (běží v prohlížeči i v Node). `core/Game.js` je stránka kolem něj.
- Jezdec má `controller`: `ai`, `local` (hráč na této stránce), `remote` (hráč v LAN, na serveru), `net` (cizí jezdec zobrazený v LAN).
- Míče nemají meshe, kreslí je `render/BallViews.js`. Akce s míči jdou přes `ctx.command` (`control/commands.js`).
- Zásahy do jezdce zvenku (náraz, omráčení, lavička) jsou metody `Rider` (`stunBy`, `push`, `sendToBench`, …). Na serveru se zapisují do `outbox` a stránka majitele je přehraje (`applyEffect`).

**1. LAN (`npm run lan`)**
- `server/lan.mjs`: posílá `dist/voxel-polo.html` s meta tagem `voxel-polo-lan`, lobby přes WebSocket (`/ws`), první hráč je hostitel (volí týmy, obtížnost, hřiště a startuje).
- `server/MatchHost.js`: autoritativní Simulation 60 Hz, snímky 30 Hz, události a efekty pro každou stránku zvlášť.
- Stránka (`net/Mirror.js`): vlastního jezdce řídí sama a posílá jeho stav, ostatní ukazuje 100 ms v minulosti, míče predikuje.
- Volná místa hrají boti, do běžícího zápasu jde naskočit, odchod předá jezdce botovi, po konci návrat do lobby s místem.

**2. Pravidla a hřiště**
- Brankoviště (`rules.creaseDepth`, písek, pomalejší chůze): gól platí jen zpoza něj, s míčem v ruce nikdy. Warden v něm je chráněný (faul → lavička).
- Warden: `holdTime` 7 s klidného rozehrání (nikdo ho nenapadne), pak automatická přihrávka. Před svými obručemi má širší kameru (`camera.warden`).
- Díry (`pitch.holes`): brány mezi tribunami na okruh kolem stadionu a jámy s tunely pod tribunami a šachtou na okruh. Míče hřiště neopustí.
- Raketový start (`match.rocketStart`): turbo podle toho, kdy před startem hráč zmáčkl W.
- Týmy: Supernova, Eclipse, Aurora, Bocal (znaky v `ui/icons.js`), zápas vždy dvou z nich.

**3. Ovládání**
- Rozhlížení jen klávesou V. LMB na spoluhráče = snadná přihrávka (`controls.passAssist`).
- Psané přihrávky a střely jsou přesné (`typing.maxAimError` vs `ai.maxAimError`).
- Odpálený Stinger pronásleduje cíl (`bat.homing`): obyčejný odpal slabě, psaný víc, psaný s kliknutím na soupeře jako řízená střela. Setřást se dá zatáčkou, barrel roll zámek zruší.
- Tracker nevidí šipku ke Glintu. Psaní přijímá AltGr/Option.
- `graphics.pixelSize` je jen v configu (1).

**4. Dodávka**
- `npm run build` → `dist/voxel-polo.html` (hra) a `dist/artifact.html` (verze pro artefakt, jen pro jednoho hráče).
- README je česky a popisuje jen úpravy přes config a spuštění (i LAN).
