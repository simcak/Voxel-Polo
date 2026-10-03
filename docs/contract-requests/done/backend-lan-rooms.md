# Contract request (backend): víc LAN místností na jednom serveru

> **Nahrazeno (2026-10-03, větev `fix/open-world-arena`).** LAN místnosti zmizely: LAN je sdílený svět serveru a
> každé město má jednu arénu pro všechny (`server/realtime/ArenaHost.js`, `arena:*` v `shared/src/events.js`).

**Stav.** LAN místnost je dnešní lobby přesunuté do `server/realtime/rooms.js`. Kdo pošle první zprávu lobby
(`hello` bez tokenu, `name`, `claim`, `options`, `start`), stane se hostitelem. Ostatní se připojí ke stejné
místnosti. Dnešní klient tak funguje beze změny. Na jednom serveru je proto právě jedna místnost.

**Návrh (jen pokud bude potřeba víc místností, např. na veřejném serveru):** do `shared/src/events.js`
přidat `lan:create` {arenaId} → `lan:created` {roomId} a `lan:join` {roomId}. Zprávy lobby a zápasu
(`claim`, `options`, `start`, `begin`, `state`, `cmd`) by pak platily pro místnost spojení. Server je na to
připravený (`LanRoom` je třída, hub drží `conn.room`).
