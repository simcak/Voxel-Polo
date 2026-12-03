Tady je prompt, co jsme dali:

there are multiple problems we want to fix:
- kdyz jsem na zemi a chodim, ostatni me online vidi, ze stale letam. udelej chozeni, behani a at vidim, kde jsem nechal scooter.
- kdyz vstoupim do areny a pak odejdu, tak zacnu uplne odznovu. navic je tam tezke nastavit multiplayer - dal jsem, ze budeme hrat 4 a pak nas to pripojilo jen dva a dalsi dva meli vlastni session. obecne to je ted prilis komplikovane hrat hru v arene. chce to prekopat nastaveni a ovladani. Obecne pravidlo je, ze hra uz neni to hlavni z pohledu nastavení a architektury aplikace, ale jen soucasti otevreneho sveta, kam se hraci dostanou, hraji, odejdou,... funguji ve svete, kde si TAKY muzou zahrat tuto hru
- v anglickem moodu obcas vidim behem hry cesky text.
- svuj skin chci, aby videli ostatni
- mys stale zlobi, kdyz zmacknu na linuxu W, tak mi nefunguje ovladani mysi. na macu je to fajn
- ted je text bily na svetlem pozadi
- nechceme tam mit hints jako je fake-advisor,...
- kdyz ve hre jsem zasazeny raketou a nemam mic, tak by me to taky melo zpomalit, ted to nema zadny efekt
- vrazel jsem do utocniku, ale nevyrazil jsem mic
- Choice of night/day mode doesnt make sence in online mode
- Choice of quality should impact the game more
- Positions (strelec, brankar, utocnik) in the arena only. outside it does not make sence at all.
- Text for nickname is almost invisible
- Cannot leave the arena to the online world
- When you get a message on phone, there should not be hints for
- In the mobile menu I cannot use arrows
- Optimize the map, it is hard to read


Tady je Plan, ktery nam dal Claude:

# Voxel Polo: open world first, the arena as one place in it, plus 17 player-reported fixes

## Context

Players report two kinds of problem.

**The open world and the arena**
- Others see a walking player as still flying.
- Skins are not visible to others.
- Leaving the arena restarts you from scratch, and you can't get back from the arena into the online world.
- Four friends ended up in 2+2 separate sessions.
- Arena setup is too complicated.
- Roles exist outside the arena.
- The day/night picker means nothing online.

**Smaller bugs**
- Mouse stops on a Linux touchpad while W is held.
- Czech text appears in English mode.
- White text on light backgrounds, and the nickname field is unreadable.
- Scam giveaways: sender `fake-advisor`, Report highlighted, "Report the scam" labels.
- No arrow keys in the phone.
- The map is hard to read.
- A missile hit without the ball has no effect, and ramming a carrier doesn't knock the ball loose.
- The quality setting barely changes anything.

**Root causes found**
- **Main-menu architecture.** Every exit from a LAN or ONLINE match goes through `Game.quitToMenu` (`src/core/Game.js:307`) and leaves the world.
- **Matchmaking key.** The ONLINE queue key needs an exact `arena|pitch|difficulty|humansPerTeam` match (`server/modules/matchmaking/service.js:32`).
- **Matchmaking timeout.** The 30 s timeout counts from the oldest player in the queue. With 4 players and 8 seats it splits them.
- **LAN for signed-in players.** It is broken: `server/realtime/hub.js:68` routes a `hello` with a token away from the room, and `welcome` is only sent when the socket connects.
- **What the world sends about each player.** `player:move` and `world:snapshot` carry only position and rotation, so others always see you flying. Remote players use the `bocal` team and the striker role.
- **No name tags.** Nothing in 3D draws `rider.name`.
- **Missile hits.** `missileHit` pushes the rider forward from behind, which cancels the slow-down.
- **Rams.** Ram impact from behind is weighted 0.15 (`src/rules/Collisions.js:79`), so a chase never knocks the ball loose.

**Agreed with the user**
- One shared arena per city.
- Pitch, difficulty and teams are fixed per arena in config.
- The Linux problem is the touchpad (the OS turns it off while typing).
- "No phone hints" means no hints about whether something is a scam.

**Project rules (docs/CLAUDE.md)**
- No magic numbers: values live in `src/config/*`, `server/config.js` or `shared/src/constants.js`.
- Player texts go in both `src/texts/cs.js` and `en.js`, with the same keys.
- Short English comments explain *why*.
- Large classes are split into parts in a lowercase subfolder.
- Everything is merged on `main` now, so the work goes on one branch `fix/open-world-arena` touching `src/`, `server/` and `shared/`, with small commits, one per phase. Contract changes go straight into `shared/` and §6 of docs/CLAUDE.md.

---

## Part A: standalone fixes (no contract changes, can land first)

### A1. Missile slow-down and rams: `fix(game)`

**Missile hit**: `missileHit` in `src/control/actions.js:269`
- Remove the push component along `rider.forward`, so a hit from behind no longer speeds the rider up. Keep the sideways and upward push.
- Add an immediate speed cut through a new knock method `brakeBy(keep)` in `src/entities/rider/knocks.js`. It goes through `report()` and is added to the `allowed` list so the server forwards it to the owner.
- End an active ram (`endShove`) when hit.
- Config `missiles.hit.brake` (`src/config/balls.js:67`).

**Feedback**
- HUD "slowed" chip while `slow.time > 0`.
- Fix the feed line in `src/ui/Hud.js:205`, which checks `rider.hasComet` after the ball has already been dropped. The `missile:hit` event should carry `hadComet` instead.
- Sync `slow.factor` in `src/net/protocol.js` pack/unpack and in `Mirror`.

**Ram**: `resolveCollisions` and `hit` in `src/rules/Collisions.js`
- Pass whether the *other* rider was ramming (`ramA`/`ramB` are captured before `endShove`).
- A deliberate ram counts with the `physics.ram.weight` weighting from any direction, and against `physics.ram.knockDv`.
- The 1 s `comet.secure` window after a catch is kept.

**Ram duration**: where the ram starts (`actions.js` ~L173)
- The ram lasts until contact or until `shove.maxTime`, computed from the distance to the target and the closing speed. Today a 0.3 s ram ends ~4 m short of a fleeing carrier.

Bots use the same rules. Check balance with headless bot matches (steals and hits per match before and after).

### A2. Linux touchpad: `feat(frontend)`

**Cruise toggle**
- New key `controls.keys.cruise` (`src/config/flight.js:138` area). It holds the throttle without holding W; S or a second press cancels it.
- Applied in `PlayerController.update` (~L195), with a HUD indicator.

**Touchpad hint**
- `src/core/Input.js` watches for this: platform is Linux, the pointer is locked, keys are held, and mouse movement suddenly stops for `controls.touchpadHint.quietSec`.
- It then shows a one-time HUD tip (texts): use cruise, or turn off "disable touchpad while typing" (`gsettings … disable-while-typing false`).
- Also documented in the README controls section.

**Hardening**
- `Game.resume()` asks for the pointer lock from a keypress, so the browser refuses it. Those refusals must not count toward `lockRefused()`.
- The permanent switch to joystick mode needs refusals of real clicks only.

### A3. Czech text in English mode: `fix`
- **Locale sync.** `Online.signedIn` (`src/online/Online.js:92`): if `profile.locale !== settings.locale`, PATCH `/me` before loading content. `switchLocale` (`src/core/game/world.js:45`) reloads only after the PATCH succeeds.
- **Session-expired notification.** `server/realtime/world.js:27` uses the player's locale (`hello` gets an optional `locale`; fall back to the player row) instead of `DEFAULT_LOCALE`.
- **Mocks.** The mock locale follows the client. Bot, leaderboard and card-holder names are made in the current language when read (`src/net/mock/server.js:101`, `routes/profile.js`, `routes/world.js`).
- **Server ledger and dialogue.** Ledger rows store `reasonCode` plus params and are translated when read, in the locale of the player reading them (`server/services.js:40` `describe`). Scripted dialogue lines store the node id and are rendered per locale (`server/dialogue/engine.js`). SLM lines stay in the language they were generated in. Old rows keep their text.
- **Bot names in matches** are handled in B2 (they are built on the client).
- **Regression test** `src/test/texts.test.js`: no Czech diacritics in `src/**/*.js` outside `src/texts/`.

### A4. Contrast and the nickname field: `fix(frontend)` in `styles/game.css`
- **Login form.** `.online__login .login` (L882) also sets `--ui-text`, `--ui-text-soft` and `--ui-border` to ink. This is the near-invisible nickname field: near-white text on cream.
- **Emotes and badge.** `.wheel__item.is-picked` gets `color: var(--ui-on-accent)`. `.badge` gets dark text on `--ui-bad`.
- **Deepfake video.** The caption (`.video::after`) gets a dark strip behind it.
- **Text over the sky.** `.grade`, `.popup` and `.challenge__count` get the ink outline that `.banner` uses.
- **Removed in B4/B5.** The LAN team headers and the end-screen title go away there. Their replacement in the arena panel uses ink text with a team swatch.
- **New `src/test/palette.test.js`.** WCAG contrast ≥ 4.5 for text/background pairs of `CONFIG.palette` in both themes.

### A5. Phone: no scam giveaways, arrow keys: `fix`

**Sender name**
- `Online.npcName` (`src/online/Online.js:194`) never falls back to the raw id.
- `DialogueSession` gets `npcName`, the localized NPC name from the server, mock and content. The fallback is the neutral `chat.unknownSender` text.
- In `addThread`, store the session before resolving the name.

**Actions look the same for every message**
- `src/ui/phone/InboxApp.js:84`: no `ubtn--primary` on Report.
- Actions in one fixed order, the order of `INBOX_ACTIONS` in shared.
- One action set per message kind, so scam and legit messages offer the same buttons: `inbox.actionsByKind` in `server/config.js`, with matching mock config. This includes the chat opening in `src/net/mock/routes/talk.js:103` and `server/modules/inbox/service.js:31`.

**Neutral content**
- Choice labels "Report the scam" / "This is a scam, I'm reporting it" become "Report" (in `server/content/scenarios.json` and `shared/fixtures/scenarios.json`).
- No quotation marks around advisor names.
- Neutral quest summaries.
- Remove the inbox `shareHint` and the warning sentence in the wallet `cardNote`; the lesson comes after the decision, in `DecisionOutcome`.
- The real-data warning (`chat.freeTextHint`, `detectRealData`) stays, for safety.

**Content guard (server test)**
- Player-visible content fields (sender, NPC name, POI label, choice label, quest summary) must not contain words from the `content.giveawayWords` blocklist, e.g. fake, scam, podvod.

**Arrow keys**
- A shared `arrowNav(container)` in `src/ui/dom.js`, bound on `Phone.sheet`. It skips inputs, takes the grid columns from the computed style, and calls `preventDefault`.
- `Phone.home()` calls `focusFirst` only when the phone is opened explicitly. `changed()` (L119) keeps the focused element by key, so focus stops jumping back to the first tile.

### A6. Readable map: `feat(frontend)`
- **Map palette.** A dedicated high-contrast palette in `CONFIG.cityMap.colors` (`src/config/look.js:276`): darker ground and town, houses with a clear edge, landmarks outlined in ink, filled water, a strong arena colour.
- **Base picture.** No 6 px block sampling. Smoothing on when the picture is shrunk.
- **Canvases.** FullMap, MapApp and the HUD CityMap respect `devicePixelRatio`, resize with the window, and drop `image-rendering: pixelated` for maps.
- **Labels** (`src/ui/mapDrawing.js`):
  - district names at zoom 1 (from `cityPlan` districts), landmarks from `map.landmarkZoom`;
  - larger font from config;
  - greedy collision culling by priority (arena, then districts, then POIs, then landmarks);
  - icons above the labels; me, players and my scooter drawn last.
- **Legend and price bands.** A legend for the base colours. The price-band rings become a filter toggle that is off by default.
- **HUD minimap.** Larger size, smaller radius (houses readable), a north marker.
- **Phone map.** POI labels only, culled. Checks it is showing the current world.

---

## Part B: the open world first, the arena as a place in it

### Decisions
- **One `ArenaHost` per city world on the server.**
  - Anyone in the arena presses Join (role 1/2/3). Teams are balanced automatically and bots fill empty seats.
  - A countdown `arena.startDelaySec` starts after the first join, and is shortened to `readyDelaySec` once everyone is ready.
  - A late arrival takes over a bot mid-match (`MatchHost.join`). Leaving hands the rider to a bot (`MatchHost.leave`).
  - LAN is the same thing on a local server, with guests signing in. The `LanRoom`, the tokenless lobby and the ONLINE matchmaking queue are removed.
- **Players stay in the world roster during a match.** They are marked `busy`, left out of `world:snapshot`, and their `player:move` is ignored. After the match or on leave, `WorldHost.place()` puts them back at the rider's final position. That means no re-join, no `loadWorld` refetch, no respawn at the square, and no teleport hole (`WorldHost.join` with `placed:false`).
- **Fixed match per arena.** `arenas.*.match { teams, pitchSize, difficulty }`. The city pitch must stay `'standard'`, because auction `buildingId`s point into `cityPlan(..., scale).houses`. The roam and match pitch is then one object, so the World and city are never rebuilt.
- **The roam rider is neutral.** `CONFIG.roamer` (`team:'world'`, `role:'rider'`, profile and kit) plus the player's skin, for the player and for others. `CONFIG.teams` and `CONFIG.roles` are arena-only. All lookups go through a pure `src/rules/kits.js`.
- **Non-modal arena panel.** It does not take the mouse or freeze the rider. Keys come from config:
  - 1/2/3 choose the role
  - Enter (`interact`) joins, then toggles ready
  - 4 starts practice
  - 0 leaves the line-up
  - Leaving a running match: Esc → "Leave match"
- **No end screen.** A result card appears in the panel (score, your stats, the prize). The prize toast comes from the server's existing `NOTIFICATION` of kind `MATCH`.
- **Minimal main menu.**
  - Play (shared world when signed in, otherwise the offline world where the arena offers only practice), plus a city choice.
  - Settings: sensitivity, invert, volume, quality, font, theme, language. Day/night appears only offline.
  - Team, rival, role, difficulty, pitch and day/night pickers go away.
  - **Meadow leaves the menus.** Its config and scenery stay for the headless bot tests.
- **Name.** Everyone, LAN included, shows only the generated nickname (§3.3 gets stricter).

### Contract (`shared/src`, then docs/CLAUDE.md §6)

**`constants.js`**
- Add `RIDER_MODES = ['fly','down','walk','mount','bench']`, moved from `src/net/protocol.js`, which now imports it.
- Add `ARENA_PHASES = ['IDLE','GATHERING','RUNNING']`.
- Remove `MATCH_MODES` and `HUMANS_PER_TEAM`.

**`types.js`**
- Add `ArenaSeat { playerId, nickname, skinId, team, role, index, ready, riderId? }`.
- Add `ArenaState { worldId, phase, seats, startsIn?, matchId?, score? }`.
- Add `npcName` to `DialogueSession`.
- Remove `MatchSettings`.

**`events.js`**
- Add `arena:join {role}`, `arena:ready {ready}`, `arena:leave {}` and `arena:state` (`ArenaState`, sent on change and after `world:join`).
- `hello {token, locale?}`.
- `player:move` adds `m` (index into `RIDER_MODES`) and `s` (`[x,y,z,yaw]` of the parked scooter, only while off it).
- `world:snapshot {at, dt, players}`. `dt` is the server's time of day. Each tuple is `[id,x,y,z,yaw,pitch,mode(,sx,sy,sz,syaw)]`, and busy players are left out.
- Remove `match:found`. Keep `match:prize`.

**`api.js`**
- Remove `/matchmaking/join` and `/matchmaking/leave`.

**Match protocol (`src/net/protocol.js`, owned by the game)**
- `start {setup, you, matchId}`.
- `setup.riders[]` gets `skinId`. `name` is null for bots, and the client builds a localized `slotName`.
- Remove `welcome`, `lobby`, `claim`, `options`, `begin`, `name` and `leave`, and the snapshot field `ar`.

### B1. `feat(shared): the arena in the world`
- The contract edits above. Removals of names that still have users wait for B3 and B5.
- `MODES` in `protocol.js` comes from `RIDER_MODES`.
- Check: `npm --prefix shared run check`.

### B2. `refactor(game)`: a fixed match per arena, one pitch, a neutral roam rider, roles only in the arena

**Config and pitch**
- `src/config/arenas.js`: `match {...}` per arena.
- `src/config/match.js`: `roamer`.
- `src/config/online.js`: remove `worldPlayers.team`.
- `src/world/Pitch.js`: add `arenaMatch(id)`, and `pitchFor(current, {arena, pitchSize, teams})`. `pitchFor` replaces the duplicate comparisons at `Simulation.js:85` and `Mirror.js:80`.

**Kits**
- New `src/rules/kits.js`: `teamKit`, `kitOf` (moved from `riderModel`) and `roleConfig`.
- Route these through it:
  - `Rider.setRole`
  - `riderModel.createRiderModel`
  - `RiderView` constructor
  - the trails in `Game.syncVisuals`
  - `core/feedback.js:77`
  - `Hud.roleCard`, which is hidden without a role
  - `CityMap` / `FullMap` / `MapApp` / `Minimap` colours
- `rules/restrictions.js` `maxRoamSpeed` includes `roamer.profile.speed`.

**Simulation** (`src/core/Simulation.js`)
- `setup({teams, pitchSize, arena, difficulty, humans, demo})` sets `ctx.difficulty`, and `AIController.level()` reads it.
- Remove the `roam` option, `startRoam`, `arrived`, `updateArrivals` and `gathered`.
- New `setupRoam({arena, at})`: a single local roamer and no 12 frozen bots. It places the rider at the `at` pose (`placeAt`, then pitch and velocity), otherwise at `region.spawn(0)`.

**Mirror** (`src/net/Mirror.js`)
- Uses `pitchFor`.
- Bot names come from `slotName(role, index)`.
- Applies other riders' `skinId` with `skinOf`.
- Removes the roam and arrival branch.

**Server match host** (`server/realtime/MatchHost.js`)
- Takes `difficulty`.
- Drops `roam`, `gathered` and `ar`.
- `join(..., skinId)`.
- `setupMessage` sends `skinId` and `name:null` for bots.

**Other changes**
- `server/realtime/rooms.js`: drop `begin`, temporarily.
- `server/lib/worldGeometry.js` uses `arenaMatch`.
- `Game`:
  - remove the `teams` and `roams` getters;
  - `startDemo` and `setupLocal` use `arenaMatch(settings.arena)`;
  - `startRoam` calls `setupRoam`;
  - `wardenView` no longer depends on settings.
- `WorldPlayers.add` uses `roamer`.
- `PlayerController.roamHints` returns just the roam hint.

**Tests**
- New `src/test/simulation.test.js`:
  - going roam → practice → roam keeps the same `ctx.pitch` object;
  - the `at` pose is kept;
  - city arenas use `pitch.defaultSize`.
- Adjust `restrictions.test.js` and `server/test/lan.test.js`.

### B3. `feat(backend): one arena per city`

**`server/realtime/WorldHost.js`**
- A `DayClock` (`world.daytime`) and `tick(elapsed)`, which also ticks `this.arena`.
- Members get `mode`, `scooter` and `busy`.
- `setBusy` and `place(id,pos,yaw,pitch)`.
- The snapshot adds `dt` and the 7th field, and skips busy members.
- `join` sends `arena:state`. `leave` calls `arena.leave` first.

**New `server/realtime/ArenaHost.js`**
- State: `phase`, `seats`, `startsIn`, `match`, `matchId`.
- Pure `pickSeat(seats, teams, role)` balances the teams; the role is honoured if free, otherwise the first free slot.
- `join(conn, role)`:
  - IDLE → GATHERING.
  - While RUNNING: `match.join`, then `start` to that connection, `conn.match`, `setBusy`.
- `ready`.
- `leave`:
  - Removes the seat.
  - While RUNNING: `match.leave`, then `world.place` from the rider and un-busy.
  - With no humans left, back to IDLE.
- `start()`:
  - Only seats still inside the arena.
  - `new MatchHost({...arenaMatch(worldId), humans})`.
  - `start` to every seat.
- `tick` runs the countdown, then `tickMatch(match, elapsed, recipients, dayTime)`. At `over` it pays prizes once. After `arena.returnAfterSec` it calls `finish()`: `end`, `place` back into the world, IDLE.
- `handle` takes `state` and `cmd`.

**`server/realtime/world.js`**
- `ARENA_*` handlers (signed in, on `conn.world.arena`).
- `hello` without `name`, with `locale`.
- `onTick` ticks every world.

**`server/realtime/hub.js`**
- Remove `LanRoom`, `LAN_MESSAGES`, `welcome`, `lanName` and `room`.
- `dispatch`: `conn.match` handles `state` and `cmd`, everything else goes to the handlers.

**Other server changes**
- `server/realtime/matchLoop.js`: shared `dayStamp`.
- Move `prizes.js` to `server/economy/prizes.js`.
- Delete:
  - `server/realtime/rooms.js`
  - `server/modules/matchmaking/` (service, routes, `OnlineMatch`, test)
  - `server/test/lan.test.js`
  - `lanName`
- `server/services.js` and `server/app.js`: drop matchmaking; the interval uses `server.tickHz`.
- `server/config.js`:
  - add `server.tickHz`, `world {daytime, dayDigits}`, `arena {startDelaySec, readyDelaySec, returnAfterSec, prize}`;
  - remove `lan` and `matchmaking`.
- `server/lan.mjs`: console text.

**Tests**
- New `server/realtime/arena.test.js`:
  - 4 guests (2 strikers, a warden, a gunner) → seats 2/2 → everyone gets `start` with the same `matchId`, 4 remote riders;
  - late join onto the other team;
  - leave → bot, and back in the snapshot at the rider's spot (not at spawn);
  - end → `match:prize` for each, `end`, IDLE, position kept;
  - disconnect removes the seat;
  - a table of `pickSeat` cases;
  - the headless bot match moved over from `lan.test.js`.
- `realtime.test.js`: 7-field tuple, `dt` ∈ [0,1).
- `server/test/shapes.js`: `ArenaState` and `ArenaSeat`.

### B4. `feat(frontend)`: the arena panel, joining and leaving without leaving the world

**New `src/core/game/arena.js` (`arenaPart`)** replaces `arrival.js` and `lan.js`:
- `inArenaMatch` and `inPractice`.
- `startPractice(role)`.
- `joinArena(role)`, `arenaReady()` and `arenaLeave()`.
- `startArenaMatch(setup, you, matchId)`.
- `leaveMatch()`.
- `matchOver()`: the result card; for the mocks, `online.dev.reportMatch`; a practice match returns to roam.
- `backToRoam()`: captures the pose, `useSim(localSim)` and `setupRoam({at})`. It doesn't touch `ui`, the pointer lock or the camera.

**`Game.js`**
- `ui` no longer has `'arrival'` or `'over'`.
- `mode` becomes `shared` (boolean).
- Remove `finish`, `playAgain`, `watchArrival` and `updateArrival`.
- `onPhase('over')` calls `matchOver`.
- `quitToMenu` leaves the line-up or the match first.
- Create the NetClient once, after `online.ready`. On `end`, or when the connection is lost during a match, call `backToRoam`.

**`core/game/world.js`**
- `startWorld()`: signed in → shared world; offline → the offline world; status `login` → focus the form.
- `updateWorld`: `here` doesn't depend on the simulation, so others stay visible during a match. Rings, challenges and places only while roaming.

**Networking and store**
- `src/net/NetClient.js` becomes only a channel for `start`, `snap`, `end`, `sendState` and `command`.
- `src/net/realtime.js`: `MATCH_MESSAGES` = start, snap, end.
- `src/online/Online.js`:
  - `wantedWorld()` = `shared && online && region`, regardless of the simulation.
  - `player:move` only from the local simulation.
  - `ARENA_STATE` goes to `stores.world.arena`; the snapshot sets `dayTime`.
  - Add `arenaJoin`, `arenaReady` and `arenaLeave`; remove matchmaking.
- `src/store/index.js`: `matchmaking` becomes `arena`.

**New `src/ui/ArenaPanel.js`**
- `[data-arena]` inside `#hud`; only its buttons take clicks.
- Shown in the arena or while seated: phase and local countdown, seats by team (role, nickname, ready), the number of bots, key hints.
- Offline: practice only.
- Leaving the arena during GATHERING sends `arenaLeave` automatically.
- `showResult` and `setPrize`.

**DOM, texts, mocks and tests**
- `index.html`: remove `#arrival` and `#end`, add `[data-arena]`, and add `[data-leave-match]` to the pause menu.
- `src/ui/Menus.js`: remove `buildArrival`, `showArrival`, `updateArrival`, `modeAvailable`, `buildLan`, `renderLan`, `showEnd` and `showPrize`.
- Texts: new `ui.arena.*` and `ui.pause.leaveMatch`; remove the arrival, LAN and end-screen texts (cs and en).
- Mocks: new `src/net/mock/routes/arena.js` (the state machine, mock people, `arenaState(peer)` on WORLD_JOIN, `reportMatch` → prize + NOTIFICATION + IDLE). Matchmaking leaves `routes/world.js`; `arena` is added to `state.js` and `config/mock.js`.
- Tests: `src/test/mock.test.js` gets the arena flow in place of matchmaking.

### B5. `feat(frontend)`: minimal main menu and settings
- `index.html #menu`: logo, status, login form, city choice (arenas with `roam`), Play, Settings, How to play.
- `Menus.js` is rewritten to about 200 lines.
- New `src/ui/SettingsPanel.js`: one node mounted in the menu and in pause.
- `src/core/settings.js` keeps only known keys, so stale `team`, `rival`, `role`, `pitchSize`, `difficulty`, `matchMode` and `humansPerTeam` disappear.
- Remove `MATCH_MODES`, `HUMANS_PER_TEAM`, `server.lanRetry` and the mode/LAN texts.

### B6. `feat`: walking, running and a parked scooter that others see
- **Rider** (`src/entities/rider/ground.js`):
  - `canPark` (low, slow, not stunned).
  - `park()`: scooter on the ground below, mode `walk`, `parked`.
  - `unpark()` within `ground.park.mountRadius`.
  - `updateWalk` multiplies by `ground.runFactor` while `intent.run`. Auto-mount only when not parked. `fall()` clears `parked`.
- **Controls** (`PlayerController`, roam only): `keys.park` (`KeyB`) and `keys.run` (Shift); hints for park, walk and mount; `controlHelp` rows.
- **Wire**:
  - `Online.update` sends `m` and `s`.
  - `WorldHost.move` validates a walker standing on the ground (`footTolerance`), checks reach by `walkSpeed·runFactor`, and keeps the scooter inside the bounds and above the terrain.
  - `src/net/interp.js` carries `mode` and `scooter`.
  - `WorldPlayers.update` sets `mode`, `scooterPos` and `scooterYaw`. `RiderView` already draws walking and the parked scooter.
- **Maps**: "my scooter" marker on CityMap, FullMap and MapApp, next to the existing HUD indicator. Mock `PLAYER_MOVE` echoes `m` and `s`.
- **Tests**: `realtime.test.js` (walking on the ground accepted, walking in the air rejected, scooter in the tuple) and `interp.test.js`.

### B7. `feat`: name tags, skins in matches, one sky
- **Name tags.** New `src/ui/NameTags.js`: a DOM pool projected like `Hud.updateIndicators` (`src/ui/Hud.js:443`), so Czech diacritics display correctly. Dark plate, light text; `CONFIG.nameTags {radius, lift, max, fade}`; fed from `WorldPlayers.tags()`.
- **Far marker.** `WorldPlayers.farMarker` gets `fog:false`.
- **Names and skins in matches.** `Mirror.applySeats` on RUNNING takes names and skins from `arena:state` by `riderId`. A changed skin goes through `Game.buildView`.
- **Time of day.** `Game.dayTime()`, in order: the match `mirror.dayTime`, then `online.dayTime` (shared world), then the local `DayClock` (offline only). The mocks get a `DayClock` and `dt`, plus a dev `setDaytime`.

### B8. `test(e2e)`: the arena flow
- **`run.mjs`** gets three new scenarios:
  - `arenaPractice`: the panel is visible, `ui` stays `playing`, the lock is kept, practice → over → roam in the arena, and `voxelPolo.world` is the same object.
  - `parkAndWalk`.
  - `skinSeenByOthers`: two pages; equip a skin on A, and B's `WorldPlayers` rider has it.
- **`integration.mjs`**: two players in Kraków → join → same `matchId` → prize → both back in the arena (not at the square). Plus a late join and a leave. The LAN step is removed; the offline dist goes to practice.
- **Daytime in tests.** `harness.mjs` and `screenshots.mjs` set the time of day through the mock or the server.

### B9. `docs`
- `docs/CLAUDE.md` §0, §1, §2.1, §3.3, §6 and §8.5.
- `README.md`: menu, controls (B, Shift, cruise, arena keys), LAN = guests on `npm run lan`, the config map (`arenas.*.match`, `roamer`, `nameTags`, `ground.park`, `quality`).
- `server/README.md`.
- `docs/contract-requests/backend-lan-rooms.md` moves to `done/` (superseded).

---

## Part C. `feat(frontend)`: a quality setting that actually matters (after B5)
- **Presets.** `CONFIG.detail` becomes `CONFIG.quality.levels` = low / medium / high / ultra, plus `auto`. Each level has:
  - `renderScale` (low draws at reduced resolution; high/ultra use up to `devicePixelRatio`)
  - `cityDetail` (today's radius)
  - `viewFar` (camera far plus fog)
  - `crowd` (share via `InstancedMesh.count` in `src/world/Crowd.js:138`)
  - `particles` (cap in `src/render/Effects.js`)
  - `stars` and `pollen` (draw range)
  - `players` (draw and name-tag radius)
- **Applying it.**
  - `src/render/Quality.js` returns the level object; `Game.tick` applies it.
  - `Renderer.setScale` (the unused `setPixelSize` revived).
  - `World.applyQuality`, `Effects.setLimit`.
  - `auto` steps over all levels.
  - Old saved values (base/high/ultra) map to medium/high/ultra.
- **Texts.** "Kvalita grafiky" / "Graphics quality" with level descriptions.

---

## Order of work
Run A1–A6 first: they are independent and quick. Then B1 → B9 (**B3 and B4 must land together** before any integration run), then C. Commit `dist/` after the final `npm run build`.

## Verification
**Automated (`docs/REVIEW_CHECKLIST.md` §1).** These must all pass:
- `npm run build`
- `npm test`
- `npm --prefix server test`
- `npm run lint`
- `npm run review` (it will catch orphaned exports after the deletions)
- `npm --prefix shared run check`
- `npm --prefix server run check`
- `npm run test:e2e`
- `npm run test:e2e:server`
- `npm run test:integration`

The new tests are listed in each phase: arena.test, simulation.test, palette.test, the diacritics guard, the content giveaway guard, walking in realtime.test, interp, and the e2e arenaPractice / parkAndWalk / skinSeenByOthers.

**Headless.** Bot matches in 3 arenas, compared before and after A1: steals, hits and goals stay reasonable.

**Manually, with 2–4 browsers against `npm run lan`:**
- Walking, running and the parked scooter are visible to others.
- Skins and name tags are visible.
- 4 players in the arena make one match.
- Leaving mid-match puts you back in the city at the arena.
- After a match you are at the arena without a menu, and the city is not reloaded.
- English mode has no Czech.
- Day/night is the same for everyone.
- The phone works with arrow keys and has no giveaways.
- The map is readable.
- Quality visibly changes resolution and draw distance.
- `dist/voxel-polo.html` by double-click: offline city plus practice.
- On Linux with a touchpad: cruise plus the tip.

**WebGL screenshots** of both cities, day and night (`npm run shots`).

**History.** Add an entry to the history in `docs/REVIEW_CHECKLIST.md`.
