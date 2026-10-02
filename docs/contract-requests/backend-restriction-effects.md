# Contract request (backend): co přesně dělají omezení NO_BOOST a SLOWED

**Problém.** Omezení za nezaplacené daně musí hra (let v prohlížeči) a server (kontrola `player:move`
a důkazů výzev) počítat stejně. Kontrakt má jen názvy (`RESTRICTIONS`), ne účinek. Hodnota, kterou potřebují
obě strany, patří do `shared/src/constants.js` (CLAUDE.md §5, pravidlo 6).

**Návrh do `shared/src/constants.js`:**
```js
/** Effects of the restrictions in free flight (the arena is the same for everybody). */
export const RESTRICTION_EFFECTS = Object.freeze({
  NO_BOOST: Object.freeze({ boost: false }),        // no boost, roam.infiniteBoost ignored
  SLOWED: Object.freeze({ speedFactor: 0.6 }),       // multiplies the free-flight speed (roam.speed)
});
```

**Dočasně na serveru:** `SERVER_CONFIG.restrictions.slowedFactor = 0.6` (`server/config.js`, značka
`CONTRACT-REQUEST`). Server bere jako nejvyšší rychlost s `NO_BOOST` `flight.maxSpeed` místo `flight.boostSpeed`
(`server/lib/worldGeometry.js`, `maxRoamSpeed`). Po schválení server přejde na konstantu ze `shared/`.
