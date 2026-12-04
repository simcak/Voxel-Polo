<p align="center">
  <a href="https://simcak.github.io/Voxel-Polo/"><img src="docs/images/hero.jpg" alt="A red Supernova striker on a jet scooter in front of the hexagonal goal on the Meadow arena" width="100%"></a>
</p>

<h1 align="center">Voxel Polo</h1>

<p align="center">
  <b>An arcade jet-scooter sport in your browser. Six against six, built from little voxel cubes.</b>
</p>

<p align="center">
  <a href="https://simcak.github.io/Voxel-Polo/"><img src="https://img.shields.io/badge/%E2%96%B6%20PLAY%20NOW-in%20your%20browser-f2b33d?style=for-the-badge&labelColor=262b3d" alt="Play now in your browser" height="40"></a>
</p>

<p align="center">
  <a href="https://github.com/simcak/Voxel-Polo/actions/workflows/pages.yml"><img src="https://github.com/simcak/Voxel-Polo/actions/workflows/pages.yml/badge.svg" alt="Deploy to GitHub Pages"></a>
  <img src="https://img.shields.io/badge/three.js-r186-000000?logo=threedotjs&logoColor=white" alt="three.js r186">
  <img src="https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20 or newer">
  <img src="https://img.shields.io/badge/no%20install-just%20click-262b3d" alt="No install: just click">
</p>

<p align="center">
  <a href="#-what-is-it">What is it</a> ·
  <a href="#-gallery">Gallery</a> ·
  <a href="#-roles">Roles</a> ·
  <a href="#-controls">Controls</a> ·
  <a href="#-play-solo-lan-or-online">Modes</a> ·
  <a href="#-run-it-yourself">Run it yourself</a> ·
  <a href="#-how-its-built">How it's built</a>
</p>

---

## 🏁 What is it

Two teams of six riders fly racing scooters with jet engines over a grass pitch. Catch the red **Comet**, fly it to
the rival side and throw it through their big hexagonal goal `<=>` from outside the shallow water in front of it.
The closer to the middle you hit, the more points you get. The first team to **70 points** wins.

It plays like a kart racer turned into a team sport: drift into turns, chain tricks for boost, ram rivals to knock
the Comet loose, or type a word on a beacon to load a homing missile. A hit leaves the rider hanging off his scooter
until he types his way back into the saddle; a second hit throws him to the ground, scooter and all.

|  |  |
| --- | --- |
| ⚽ **6 vs 6 team sport** | 3 Strikers, a Warden in goal and 2 Gunners per team, against smart bots |
| 🚀 **Arcade flight** | drift with mini-turbo, barrel rolls and flips, a rocket start, rams from any side |
| ⌨️ **Typing in the action** | type a word to pass, shoot, load a missile or climb back on; the faster and cleaner, the better |
| 🛠️ **Garage** | 6 paint jobs, plus engine, body and wing parts that change how your scooter flies |
| 🏟️ **3 arenas, day and night** | the Meadow, the Colosseum and the Tauron Arena Kraków, with a real sun, moon and stars |
| 🤫 **A secret** | type the right code and fly free over ancient Rome or Renaissance Kraków |
| 🌍 **Two languages** | English and Czech, switch any time in the settings, even mid-match |
| 💻 **Runs on laptops** | auto quality starts low on built-in graphics; add `?perf` to the address to see the numbers |

## 📸 Gallery

| | |
| :---: | :---: |
| <img src="docs/images/menu.jpg" alt="The main menu over the Kraków arena"> | <img src="docs/images/garage.jpg" alt="The garage with paint jobs for the scooter"> |
| **The menu** · bots play a match behind it | **The garage** · paint, engine, body, wings |
| <img src="docs/images/colosseum-night.jpg" alt="A night match in the Colosseum with a glowing goal"> | <img src="docs/images/krakow-night.jpg" alt="A night match in the Kraków arena under floodlights"> |
| **The Colosseum** at night | **Tauron Arena Kraków** under floodlights |
| <img src="docs/images/rome.jpg" alt="Flying over the Forum Romanum towards the Colosseum"> | <img src="docs/images/krakow-city.jpg" alt="Flying over the old town of Kraków at night"> |
| **Secret flight** over ancient Rome | **Secret flight** over Kraków at night |

## 🎭 Roles

| Role | Per team | What you do |
| --- | :---: | --- |
| **Striker** | 3 | Carry the Comet, pass and score from outside the shallow water. Ram the rival carrier to steal it. |
| **Warden** | 1 | Guard the big goal: slide along it, up and down, and dive to save. Nobody may ram you over your water. |
| **Gunner** | 2 | Race to the glowing beacons, type the word to load a missile and fire it at rivals to knock the Comet loose. |

Pick any role and team in the menu; the bots take the other eleven places.

## 🎮 Controls

| Key | Action |
| --- | --- |
| <kbd>Mouse</kbd> | steer (click the game to lock the mouse) |
| <kbd>Left click</kbd> or <kbd>J</kbd> | pass, throw, shoot, reach for the Comet, ram |
| <kbd>W</kbd> / <kbd>S</kbd> | speed up / brake and hover |
| <kbd>A</kbd> / <kbd>D</kbd> | sidestep, drift in a turn |
| <kbd>Shift</kbd> / <kbd>C</kbd> or <kbd>X</kbd> | climb / dive |
| <kbd>Space</kbd> | boost |
| <kbd>Q</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>F</kbd> | tricks: barrel roll left / right, backflip, corkscrew |
| <kbd>T</kbd> | typed pass or shot |
| <kbd>V</kbd> or <kbd>Right click</kbd> | hold to look around |
| <kbd>H</kbd> | cruise control |
| <kbd>Esc</kbd> | pause, settings, role guide |

The whole menu works from the keyboard too. Voxel Polo is made for a keyboard and a mouse.

## 🌐 Play SOLO, LAN or ONLINE

| Mode | Where | How |
| --- | --- | --- |
| **SOLO** | [in your browser](https://simcak.github.io/Voxel-Polo/) | Click and play against bots. Nothing to install, nothing to sign up for. |
| **SOLO offline** | `dist/voxel-polo.html` | Download the file and open it with a double-click. Works without internet. |
| **LAN** | your own network | One computer runs `npm run lan`, everyone opens the address it prints. The first one in hosts the match. |
| **ONLINE** | your own server | Quick matches with anyone on the same server (`npm run lan`). On the web page: coming soon. |

## 🛠️ Run it yourself

You need [Node.js](https://nodejs.org) 20 or newer and a browser with WebGL.

```bash
npm install     # once
npm run dev     # http://localhost:5173 · reloads on every save
                # http://localhost:5173/viewer.html · every rider, scooter and ball to look at
npm run build   # the whole game in one file: dist/voxel-polo.html
npm run lan     # build + the LAN and ONLINE server on http://localhost:8080
npm test        # unit tests of the game and the server
```

Almost everything in the game is a value in [`src/config/`](src/config): speeds, rules, colours, the voxel models
of riders and scooters, effects, arenas. Change a number, save, and the page reloads with it.

## 🧱 How it's built

Plain JavaScript modules, [three.js](https://threejs.org) for 3D and [esbuild](https://esbuild.github.io) for the build.
No framework, no database, no accounts.

```mermaid
flowchart LR
  config["src/config/<br/>every tunable value"] --> sim["Simulation<br/>rules, physics, bots"]
  sim --> page["Browser<br/>voxel renderer, menus, HUD"]
  sim --> server["server/<br/>LAN and ONLINE referee"]
  server <-->|websocket| page
  push["push to main"] --> actions["GitHub Actions<br/>test and build"] --> pages["GitHub Pages<br/>SOLO for everyone"]
```

- **One simulation, two places.** The same `Simulation` plays SOLO in your browser and referees LAN and ONLINE
  matches on the server, so the rules never drift apart.
- **Models are data.** Every rider, scooter and ball is a list of boxes, balls and tubes in the config, turned into
  voxels with ambient occlusion and glowing parts at load time.
- **One file.** The build packs the game into a single HTML file that runs from a disk, from GitHub Pages or behind
  the LAN server.

## 📚 Docs

The developer docs are in Czech.

| Document | What is in it |
| --- | --- |
| [docs/GUIDE.md](docs/GUIDE.md) | the full guide: the config map, common changes, where the logic lives, the garage, tests |
| [docs/CLAUDE.md](docs/CLAUDE.md) | the project rules, the architecture, the game rules and the voxel models as data |
| [server/README.md](server/README.md) | the LAN and ONLINE server and its protocol |
| [docs/REVIEW_CHECKLIST.md](docs/REVIEW_CHECKLIST.md) | the checklist before every merge |

## 🗺️ Roadmap

- [x] SOLO against bots, in the browser and offline
- [x] LAN and ONLINE on your own server
- [x] SOLO on GitHub Pages: one click from this page
- [ ] ONLINE straight from the web page, on a hosted server
- [ ] more arenas and garage parts

## 📜 History

Voxel Polo started as a 3D race on brooms, turned into a team sport on jet scooters, took a detour into an
educational open world and came back to being just a game. Today's voxel graphics arrived in version 11.
