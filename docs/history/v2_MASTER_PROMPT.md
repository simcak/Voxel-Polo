# Master prompt v2 – Voxel Polo

> Navazuješ na projekt Voxel Polo (three.js, ES moduly, jediný zdroj nastavení `src/config.js`, event bus, stejná pravidla pro hráče i AI). Zachovej architekturu, prostředí i HUD. **Každá nová hodnota patří do `config.js`, žádná magická čísla v kódu.**

**0. Vývoj:** `npm run dev` = server s esbuild watch a live reloadem, `npm run build` = `dist`. README popisuje jen úpravy přes kód: co který parametr dělá, typické úpravy (triky, úhyb, velikost hřiště, obtížnost) a jak změnu uvidět.

**1. Let**
- Rozhlížení: podržením pravého tlačítka myši (nebo V) se otáčí jen kamera, po puštění se plynule vrátí.
- Drift jako v Mario Kart: zatáčení myší + úkrok A/D na stejnou stranu nad prahovou rychlostí = smyk s nižší přilnavostí a jezdcem natočeným bokem. Jiskry mají 3 stupně, po vyrovnání přijde mini-turbo podle stupně.

**2. Střety**
- Každý jezdec má hmotnost podle role a kolizní kouli. Impuls se počítá z relativní rychlosti a úhlu.
- Slabý střet = odraz. Střední = rozhození a vyražení Cometu. Silný = omráčení.
- Výpad: levé tlačítko na blízkého soupeře, když nedržíš míč. Bránit tak může kdokoli.
- Tvrdý dopad na zem nebo omráčení u země = pád z koštěte, pak omráčení, chůze ke koštěti, zvednutí a vzlet. Totéž dělá AI.
- Každý střet má odezvu v částicích, otřesu kamery a zvuku.

**3. Pravidla**
- Postranní obruče jsou za 10 bodů. Prostřední je o 20 % větší a za 7. Body a poloměr se nastavují pro každou obruč zvlášť.
- Střelecká čára: gól platí jen při střele zpoza čáry. Za čarou se dá s míčem létat, ale obruče soupeře zčervenají a míč se od nich odrazí.
- Velikost hřiště určuje `pitch.scale` (v menu Small / Standard / Large / Huge). Obruče zůstávají stejně velké. Výška, vzdálenost od středu a rozestup se škálují každý vlastním koeficientem.
- Wardeni mají vlastní barvu dresu a měkkou hranici na vlastní polovině. Náraz do Wardena u jeho obručí je faul: faulující jde na 5 s na lavičku a faulovaný tým dostane Comet.

**4. Role**
- **Warden:** turbo se dobíjí časem, couvání klávesou S. Zákroky (výskok vlevo, vpravo, nahoru, dolů) zvětší dosah chytání, pak přijde krátký dojezd.
- **Swatter:** kamera sleduje odpálený Stinger. Psaný odpal: napíše slovo, pak má 2 s na kliknutí na cíl. Přesnost = psaní × úhel jezdec–Stinger–cíl × načasování kliku. Síla podle rychlosti psaní se ukáže na stupnici.
- **Striker:** přihrávka i střela stejně jako psaný odpal. Příjem míče natažením má větší dosah.
- **Tracker:** natažení (levé tlačítko) krátce zvětší dosah, po minutí přijde dojezd. Po chycení Glintu musí napsat řádek kódu ve stylu 42 (C, trochu C++ a Pythonu). Jakákoli chyba nebo vypršení času = Glint uteče.

**5. Grafika jezdců:** kloubový model (lokty, kolena), číslo na dresu, výbava podle role, odlišný dres Wardena, značka nad vlastním jezdcem. Animace: nápřah, hod, chytání, natažení, rozpažení, švih, výpad, pád, chůze, zvednutí koštěte, oslava.

**6. Psaní a čas (připraveno na multiplayer):** bez zpomalení, s ochrannou bublinou pro každého, kdo píše. Bublinu rozbije jen Stinger odpálený soupeřovým Swatterem. Společné momenty (gól, konec) zpomalí čas všem stejně.

**7. Hotovo znamená:** build projde, headless simulace celých zápasů na všech obtížnostech a velikostech proběhnou, všechny role projdou včetně pádu a chůze, v konzoli je 0 chyb, hra je znovu publikovaná a projekt zabalený.
