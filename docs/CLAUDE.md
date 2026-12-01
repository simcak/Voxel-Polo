jakekoliv mozne upravy chceme mit moznost upravovat pres `config.js`. velikosti, pravidla, rychlosti, obtiznost, ovladani, barvy, texty. vsechno co je v configu je jenom jedna hodnota a neni to magicke cislo v kodu.

zadne spaghetti, zadne magicke cisla, zadne hardkodovane hodnoty.

strucnost, spravnost a efektivita je priorita.

pred kazdym merge a po vetsi zmene kontroluj podle `docs/REVIEW_CHECKLIST.md` a vysledek zapis do jeho historie.

detailni informace o projektu jsou v `docs/history/vX_MASTER_PROMPT.md`, kde nejvetsi X je cislo verze promptu.

# CLAUDE.md — MASTER PROMPT v9: hra na prvním místě

> **Fáze 9:** SKYHOOP je zase hra a nic jiného. Otevřený svět fáze 8 (ekonomika, telefon, podvody, daně, obchod,
> výzvy, odznaky, sdílené město) je pryč. Zůstává ve stavu tagu `v8-open-world` a v `docs/history/v8_*`.
> Cíl: dotažená, zábavná arkádová létací hra ve stylu Mario Kartu na skútrech s tryskami. Jádrem je sport
> SKYHOOP 6 na 6. Hraje se SOLO (v prohlížeči s boty), v LAN a ONLINE na různých mapách, se skiny a vybavením.
> Let nad starým Římem a Krakovem je jen easter egg po zápase, bez herní logiky.

_(Plný popis hry, režimů, garáže a protokolu doplní konec fáze 9.)_

## Pravidla projektu

1. **Config.** Každá laditelná hodnota je v configu svého balíčku: `src/config.js` (skládá `CONFIG` z `src/config/*`)
   pro hru a `server/config.js` pro server. Žádná magická čísla v kódu. Server smí číst `src/config.js`.
2. **Texty.** Texty pro hráče jsou v `src/texts/cs.js` a `src/texts/en.js` se stejnými klíči. Žádný český text
   mimo `src/texts/` (hlídá `src/test/texts.test.js`).
3. **Komentáře** jsou krátké, anglicky a vysvětlují *proč*, ne *co*.
4. **Struktura.** Jeden modul = jedna odpovědnost. Velká třída se dělí na části v podsložce s malým písmenem
   (`src/core/game/`, `src/entities/rider/`). Soubory do 600 řádků.
5. **Simulace** (`src/core/Simulation.js` a co importuje) běží v prohlížeči i v Node bez DOM. Stejná pravidla pro
   hráče i boty.
6. **Commity** jsou malé, s prefixem `feat(...)`, `fix(...)`, `refactor(...)`, `test(...)`, `docs`, `chore`,
   `build`. `dist/` se builduje a commituje.
7. **Hotovo** znamená, že projdou `npm run build`, `npm test`, `npm run lint` a `npm run review`.
