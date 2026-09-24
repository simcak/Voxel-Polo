# SKYHOOP

Pixel-art 3D sport na košťatech do prohlížeče. Sedm na sedm, tři obruče na každé straně, skórovací Comet, dva útočné Stingery a zlatý Glint. Hraješ jednu roli, zbytek hřiště řídí AI.

Všechny názvy, míče, role i vzhled jsou originální (žádné chráněné pojmy z knih).

## Spuštění

| Co | Jak |
| --- | --- |
| Hrát | Otevři `dist/skyhoop.html` dvojklikem. Nepotřebuje server ani internet (jen pixelové fonty se stahují z Google Fonts, bez nich naskočí náhradní). |
| Vyvíjet | `npm install`, pak `npm run dev` a otevři http://localhost:5173. Zdrojáky se načítají přímo jako ES moduly, three.js jde z CDN (import map v `index.html`). Místo `npm run dev` funguje i `python3 -m http.server 5173`. |
| Sestavit | `npm run build` → `dist/skyhoop.html` (celá hra v jednom souboru) a `dist/artifact.html` (totéž bez `<html>/<head>` obalu, pro hostingy, které si ho dodají samy). |

## Ovládání

| Klávesa | Akce |
| --- | --- |
| Myš | Směr letu (klikni do hry, myš se uzamkne) |
| W / S | Zrychlit / brzdit a vznášet se |
| A / D | Úkrok do strany s náklonem |
| Space / C | Stoupat / klesat |
| Shift | Boost (spotřebovává modrý metr) |
| Levé tlačítko (J) | Držet a pustit = mířený hod · Swatter: švih pálkou · Tracker: chytit Glint |
| Pravé tlačítko (T) | Psaná přihrávka / střela / odpal: čas se zpomalí, napiš slovo |
| Q / E | Barrel roll (na chvíli nezranitelný vůči Stingerům) |
| R / F | Backflip / vývrtka |
| Esc / P | Pauza a nastavení |

Triky plní boost metr. Když je navážeš do 1,6 s, roste násobič.

## Struktura

```
index.html              HUD a menu (markup), import map pro vývoj
styles/game.css         vzhled HUD a menu (barvy a fonty bere z configu)
build.mjs               sestavení do jednoho HTML (esbuild)
src/
  config.js             ★ VŠECHNA NASTAVENÍ HRY
  main.js               start, téma, chybová obrazovka
  core/
    Game.js             propojuje systémy, fáze zápasu, herní smyčka
    Input.js            klávesnice a myš → pojmenované akce z configu
    events.js           malý event bus (systémy spolu mluví jen přes něj)
    math.js             pomocné funkce (úhly, tlumení, náhoda)
    settings.js         hráčovo nastavení (citlivost, pixel, hlasitost) v localStorage
  render/
    Renderer.js         WebGL, scéna, světla, pixelové zvětšení
    CameraRig.js        kamera za hráčem a průlet v menu
    materials.js        toon materiály a pixelové textury z canvasu
    models.js           modely: jezdec, míče, obruče, stíny
    Effects.js          pixelové částice a čáry rychlosti
  world/
    Pitch.js            hřiště jako data: obruče, hranice, rozestavení
    World.js            krajina: obloha, terén, tribuny, stromy, hory, mraky
  entities/
    Rider.js            fyzika letu a animace jezdce (stejná pro hráče i AI)
    Ball.js             společný základ míčů
    Comet.js, Stinger.js, Glint.js
  control/
    PlayerController.js klávesnice a myš → záměr jezdce + akce role
    AIController.js     reakční doba, řízení, uhýbání
    aiBrains.js         rozhodování pro každou roli zvlášť
    actions.js          hod, přihrávka, odpal, chycení (sdílí hráč i AI)
    Tricks.js           triky, komba, boost
    TypingChallenge.js  psací minihra a výpočet kvality
  rules/
    Contacts.js         chytání, zásahy Stingerem, krádeže
    Match.js            skóre, čas, detekce gólu, konec zápasu
  ui/
    Hud.js, Minimap.js, Menus.js, icons.js, text.js, theme.js
  audio/
    Sfx.js              syntetizované zvuky (bez audio souborů)
```

Tok dat v jednom snímku: `Input` → `PlayerController` / `AIController` vyplní `rider.intent` → `Rider` z něj spočítá pohyb → míče → `Contacts` → `Match`. Co se stalo, oznámí `events`, na ně reaguje HUD, zvuk a částice. Žádný modul nesahá do DOM ani do zvuku jiného modulu.

## Jak co upravit

Skoro vždy stačí `src/config.js`, uložit a obnovit stránku.

- **Grafika:** `palette` (všechny barvy světa i HUD), `graphics.pixelSize` (velikost pixelu, 1 = ostré), `graphics.riderScale`, `graphics.fogNear/fogFar`, `camera.*`. Tvary modelů jsou v `render/models.js`, pixelové ikony v menu v `ui/icons.js`.
- **Prostředí:** `world.*` (počet stromů, poloha jezera, hory, mraky, tribuny), `pitch.*` (velikost hřiště, výška a poloha obručí).
- **Ovládání:** `controls.keys` (kódy kláves, víc kláves na akci), `controls.mouseSensitivity`, `controls.aimAssist`. Nápověda v menu se z configu generuje sama.
- **Létání:** `flight.*` (rychlosti, zrychlení, drift `grip`, náklon, boost).
- **Pravidla a tempo:** `match.*` (délka, body, kdy se objeví Glint), `balls.*` (chování míčů), `lineup` (kolik hráčů které role).
- **Obtížnost AI:** `ai.levels` (reakce, rychlost, přesnost, uhýbání).
- **Psací přihrávka:** `typing.words`, `typing.tiers` (delší přihrávka = delší slovo), `typing.idealCharsPerSecond`, `typing.slowMo`.
- **Nový trik:** přidej záznam do `tricks.list` a klávesu stejného jména do `controls.keys`.
- **Texty:** `ui.texts`, `ui.hints`, `ui.controlHelp`.
- **Zvuky:** recepty v `RECIPES` v `audio/Sfx.js`.
- **Nová role:** záznam v `roles` a `lineup`, rozhodovací funkce v `control/aiBrains.js`, případně výbava v `render/models.js`.

V konzoli prohlížeče je hra dostupná jako `skyhoop`, např. `skyhoop.ctx.player.boost = 1`.
