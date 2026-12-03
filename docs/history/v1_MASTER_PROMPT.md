# Master prompt – Voxel Polo (3D závod na košťatech)

> Jsi senior herní vývojář (three.js, čistá architektura, game feel). Napiš kompletní, hratelnou 3D prohlížečovou hru inspirovanou „sportem na košťatech z kouzelnických knih“, ale **plně originální**: žádná chráněná jména, termíny, loga ani postavy. Hra musí jít spustit okamžitě v prohlížeči (jako fly.pieter.com), ale být hezčí, přehlednější a zábavnější.

## 1. Originální svět (copyright)
- Název hry: **Voxel Polo**. Týmy: **Sunfinch** (oranžová) × **Tidewing** (modrá).
- Míče: **Comet** (skórovací míč, 10 bodů průletem obručí), 2× **Stinger** (útočné míče, které pronásledují hráče a omračují je), **Glint** (malá zlatá jiskra s křidélky, chycení = +150 bodů a konec zápasu).
- Role: **Striker** (útočník s Cometem), **Warden** (brankář), **Swatter** (odráží Stingery pálkou), **Tracker** (loví Glint). Sestava 3 Striker, 1 Warden, 2 Swatter, 1 Tracker = 7 na tým, 14 hráčů. Hráč si volí roli a tým, zbytek hraje AI.

## 2. Létání (musí být intuitivní a zábavné)
- Myš = směr (pointer lock; když není k dispozici, myš funguje jako joystick od středu obrazovky). W/S plyn a brzda (hover), A/D úkrok s náklonem, Space/C stoupání a klesání, Shift boost (spotřebovává boost metr).
- Arkádová fyzika: plynulé zrychlení, náklon do zatáček, drift, jemné houpání při vznášení, FOV a „rychlostní čáry“ rostou s rychlostí, chase kamera s tlumením.
- Měkké hranice hřiště (žádné neviditelné zdi, jen tlak zpět a varování), minimální výška nad zemí.

## 3. Akce
- **Přihrávka / střela mířením:** drž levé tlačítko = nabíjení síly, pusť = hod ve směru zaměřovače.
- **Auto-pass psaním:** klávesa T (nebo pravé tlačítko). Čas se zpomalí, zobrazí se slovo, hráč ho píše. Kvalita `q = přesnost^1.5 × (0,4 + 0,6 × rychlost)`; rychlost = znaky za sekundu vůči ideálu z configu. Podle `q` se určí přesnost směru a síla přihrávky na nejlepšího volného spoluhráče (v dosahu obručí je to automaticky střela na nejméně krytou obruč). Vypršení času = fumble. Esc = zrušit.
- Stejná mechanika platí pro Swattera (psaný odpal Stingeru na soupeře) a Wardena (psané odkopnutí na spoluhráče).
- **Swatter:** levé tlačítko = švih pálkou; Stinger v dosahu letí směrem mířidla (s asistencí na nejbližšího soupeře v kuželu).
- **Tracker:** Glint se objeví po čase z configu, letí nevyzpytatelně a uhýbá; chytá se přiblížením + klikem (dosah a úspěšnost podle vzdálenosti).
- **Triky:** Q/E barrel roll (krátká nezranitelnost vůči Stingerům = úhyb), R looping, F vývrtka. Triky plní boost metr, řetězení do 1,5 s zvyšuje násobič.
- Stinger zasáhne hráče → odhození, omráčení, pustí Comet. Náraz do nosiče Cometu vysokou rychlostí = krádež.

## 4. AI
Každá role má vlastní „mozek“: Strikeři vozí míč k obručím, nahrávají s předstihem na volné spoluhráče, střílejí na nejméně krytou obruč, bez míče napadají nosiče nebo nabíhají do prostoru; Warden se staví mezi míč a obruče a zachytává střely; Swatteři odpalují Stingery na nosiče a Trackery soupeře; Tracker krouží nad hřištěm a po objevení Glintu ho pronásleduje s reakčním zpožděním. Obtížnost (reakce, přesnost, rychlost) je v configu.

## 5. Zápas
Menu → výběr týmu a role → odpočet → zápas (časový limit z configu; po limitu Glint zpomalí) → gól = krátká oslava a restart od Wardena bránícího týmu → konec chycením Glintu → výsledková obrazovka se statistikami (góly, přihrávky, triky, průměrná kvalita psaní) → hrát znovu / změnit roli. Esc = pauza s nastavením (citlivost myši, invertovat Y, velikost pixelu, hlasitost).

## 6. Vizuál: pixel art, světlý design
- 3D scéna renderovaná v nízkém rozlišení a zvětšená bez vyhlazení (ostré pixely), flat shading, textury generované v kódu na 16×16 s NearestFilter, omezená pastelová paleta.
- Světlá obloha, krémový horizont a mlha, trávník s posečenými pruhy, bílé tribuny s vlajkami týmů, 3 obruče na každé straně, kopce, jezero, stromy (instancované), kostičkové mraky, ptáci/jiskry.
- HUD v pixel-art stylu: pixelové fonty, krémové panely s pixelovým okrajem, skóre a čas nahoře, boost metr, minimapa, šipky mimo obrazovku ke Cometu/Glintu, varování před Stingerem, vyskakovací texty triků a gólů.
- Zvuky syntetizované ve WebAudio (vítr podle rychlosti, chycení, hod, gól, bzučení Stingeru, zásah, psaní).

## 7. Kód
- ES moduly, three.js; **všechna nastavení v jednom souboru `src/config.js`** (grafika, paleta, svět, fyzika, ovládání/klávesy, role, míče, AI, pravidla, slova pro psaní, zvuk, texty UI). Žádná magická čísla jinde.
- Jeden modul = jedna odpovědnost (core / render / world / entities / control / rules / ui / audio). Žádný spaghetti kód, žádné globální proměnné, komunikace přes malý event bus.
- Jen to, co je potřeba; čitelné názvy; krátké komentáře „proč“, ne „co“.
- Build jedním příkazem do jednoho HTML souboru, který jde otevřít bez serveru; README s popisem struktury a „jak upravit grafiku / svět / ovládání“.
- Bez chyb v konzoli, 60 FPS na běžném notebooku.
