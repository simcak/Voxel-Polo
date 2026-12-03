# SKYHOOP · grafika jednoduše

Tenhle soubor je o tom, jak hra **vypadá** a jak to snadno měnit: jezdci, skútry, míče, efekty, aréna.
Pravidla hry, architektura a Definition of Done jsou v [docs/CLAUDE.md](docs/CLAUDE.md) (čti ho taky),
spuštění a ovládání v [README.md](README.md).

## 1. Jak se díváš na to, co měníš

```bash
npm run dev     # http://localhost:5173              hra
                # http://localhost:5173/viewer.html  všichni jezdci, skútry, díly garáže a míče (myší otáčíš)
```

Po uložení souboru v `src/` se obě stránky samy obnoví. **Model měň v prohlížeči modelů**, ne ve hře.

## 2. Kde co je

| Chceš změnit | Soubor |
|---|---|
| jak vypadá jezdec (hlava, dres, rukavice, helma každé role) | `src/config/models.js` → `rider` |
| skútr, jeho světla, plameny, skiny | `src/config/models.js` → `scooter` |
| díly garáže (jak vypadají) | `src/config/garage.js` → `parts.*.look` |
| Kometa a střela | `src/config/models.js` → `ballModels` |
| částice, kostičky, rázové vlny, ohňostroj, záblesk, světelné stopy | `src/config/effects.js` |
| co se stane při gólu, zásahu, chycení… | `src/core/feedback.js` (+ čísla `feedback` v `src/config/look.js`) |
| záře (bloom), stíny, barvy obrazu, jas všeho, co svítí | `src/config/look.js` → `graphics` |
| kvalita grafiky (rozlišení, stíny, bloom, vyhlazování) | `src/config/scenery.js` → `quality.levels` |
| brány (neon, běžící LED), voda, tráva | `src/config/pitch.js` → `goalLook`, `water`, `grass` |
| pózy jezdce a rychlost animací | `src/render/riderPoses.js`, `src/config/look.js` → `animation` |

Kód grafiky (`src/render/`), každý soubor dělá jednu věc:

| Soubor | Co dělá |
|---|---|
| `voxels.js` | **voxelový engine**: seznam tvarů → mřížka kostiček → jeden mesh se stínováním rohů (AO) |
| `riderModel.js` | kostra jezdce (klouby) a voxely každé části těla |
| `scooterModel.js` | voxelový skútr s díly garáže, plameny z kostiček |
| `models.js` | Kometa, střela, maják, stín pod letcem |
| `RiderView.js` | animace jezdce: pózy, plameny, řídítka a kormidlo podle zatáčení, dýchání |
| `Effects.js`, `Trails.js` | efekty a světelné stopy |
| `water.js` | shader vody v brankovišti |
| `Renderer.js`, `PostFX.js` | vykreslení: stíny od slunce, vyhlazení hran, bloom, barevné ladění |
| `../tools/viewer.js` | prohlížeč modelů |

## 3. Modely jsou data: tvary z kostiček

Každý model je seznam tvarů v metrech (+x je levá ruka jezdce, +y nahoru, +z dopředu):

```js
{ box: [šířka, výška, hloubka], at: [x, y, z], color: 'kit' }        // kvádr
{ ball: [rx, ry, rz], at: [x, y, z], color: 'skin' }                 // koule / elipsoid
{ tube: poloměr, length: 0.4, axis: 'z', at: [...], color: 'metal' } // válec (tip: r2 = kužel)
{ profile: [[z, y], ...], width: 0.6, at: [x], color: 'team' }       // obrys z boku, vytažený do šířky
```

K tomu volitelně: `mirror: true` (kopie na druhé straně), `paint: true` (jen přebarví, co tam je: pruhy,
čísla, oči), `cut: true` (vyřízne díru), `id` (role nebo díl garáže ho může schovat), `part` (pohyblivý kus).
Pozdější tvar maluje přes dřívější. Barva je jméno z barev modelu, `{ color, glow }` svítí.

**Recepty**

- *Jiná helma útočníka:* `rider.roles.striker.add.head`, přidej nebo uprav tvary. Hotovo.
- *Nový díl garáže:* zkopíruj díl v `garage.js`, změň `pips` (součet 0!) a `look: { hide: [id], add: [tvary] }`.
- *Nový skin:* záznam do `scooter.skins` a jméno do `src/texts/cs.js` a `en.js`.
- *Nová svítící věc:* barva `{ color: '#ff3b3b', glow: 2 }` v `colors` modelu, tvar s tou barvou.
- *Pohyblivý kus skútru:* tvarům dej `part: 'jmeno'`, bod otáčení do `scooter.pivots`, pohyb do
  `RiderView.updateJets` (viz `bars` a `rudder`).
- *Efekt k události:* v `core/feedback.js` u události zavolej `effects.burst / debris / confetti / ring /
  fireworks / flash`, čísla dej do `config/effects.js` nebo `feedback` v `look.js`.

## 4. Pravidla jednoduchého kódu

Platí pro lidi i pro Clauda. Kolegové musí kód přečíst a změnit bez vysvětlování.

1. **Vzhled je data.** Tvary, barvy, velikosti, časy a jasy jsou v `src/config/`. Kód je jen čte.
   Nový model = nová data, ne nový kód.
2. **Jeden soubor = jedna věc**, krátké funkce s jasným jménem. Žádné chytré abstrakce, továrny továren ani
   dědičnost, kde stačí funkce. Kdo čte soubor shora dolů, má pochopit, co dělá.
3. **Na začátku souboru** je pár řádků, co dělá a kde se ladí. Komentáře anglicky a říkají *proč*.
4. **Nové API je malé.** Efekty mají pár sloves (`burst`, `ring`, `debris`…), modely jednu funkci
   (`createRiderModel`, `createScooter`). Než přidáš novou funkci, zkus, jestli nestačí nová data.
5. **Nic se netvoří během hry.** Meshe, materiály a částice se postaví při startu zápasu (cache, pooly),
   ve smyčce se jen posouvají a barví.
6. **Výkon hlídej čísly:** velikost kostičky (`voxels.size`) je kompromis detail/výkon. Skútr se staví
   ~15 ms a má ~17 tisíc trojúhelníků; menší kostička = víc obojího. Novou věc zkontroluj na kvalitě
   `low` i `ultra` (`quality.levels`).
7. **Co svítí, má `glow` nad 1**, jinak nesvítí přes bloom. Jas všeho najednou: `graphics.glow`, síla záře:
   `graphics.bloom`.

## 5. Kontrola

`npm test`, `npm run lint`, `npm run review`, `npm run build` a po změně menu nebo HUD `npm run test:e2e`.
Screenshoty všech arén ve dne i v noci: `npm run shots`. Před merge `docs/REVIEW_CHECKLIST.md`.

**Větve:** hra (i tahle grafika) se vyvíjí na větvi `game-only`; nové věci na ni nebo na krátké větve z ní.
`main` zůstává stará verze, do `main` nemerguj, dokud se tým nedohodne jinak.
