# Contract request: LAN a ONLINE zápas na jednom spojení

**Od:** feature/frontend · **Týká se:** §6.4 (Zápas), §2.1 (LAN, ONLINE)

## Jak to frontend dělá
- Stránka má jedno websocket spojení (`src/net/realtime.js`). První zpráva je `hello { token?, name? }`:
  `token` z `POST /auth/guest`, `name` jen pro LAN (zobrazované jméno, dnešní `hello`). Server má na `hello`
  poslat dnešní `welcome { you }`, když hráč vstoupí do LAN místnosti.
- Zprávy protokolu zápasu (`welcome`, `lobby`, `start`, `snap`, `end`) jdou do `NetClient` (`src/net/protocol.js`),
  ostatní jsou `EVENTS` světa. `NetClient` posílá `claim`, `options`, `start`, `begin`, `state`, `cmd`, `leave`.
- LAN: hráč zvolí v aréně LAN → otevře se lobby (dnešní). S dnešním `lan.mjs` se spojení otevře až v lobby,
  takže se nikdo nestane hostitelem jen tím, že otevře stránku.
- ONLINE: po `match:found` server pošle `start { setup, you }` a zápas jede jako v LAN; po konci `end` a pak
  `match:prize { matchId, transaction }` (hrubá, daň, čistá).

## Prosby
1. Hostitel LAN místnosti = první, kdo zvolí LAN (ne první, kdo se připojí). Odchod z místnosti bez zavření
   spojení: `leave`, nebo nová zpráva `lan:leave`, pokud má `leave` dál znamenat „místo převezme bot“.
2. `match:found.players[].team`: id týmu z `src/config.js`, aby klient předem věděl, za koho hraje.
3. Skin hráčů v zápase: `skinId` v záznamu jezdce ve `start.setup` (kosmetika, `NO_SKINS` → `DEFAULT`).
