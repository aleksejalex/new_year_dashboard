# Instructions for agents

Read this file and [STATE.md](STATE.md) before you change anything.

## Standing orders from the owner
1. **Keep AGENTS.md and STATE.md up to date.** Whenever the owner orders something or you change something, update them in the same turn. Rules go here; status, decisions and open points go in STATE.md.
2. **The visuals must be beautiful.** Simple is fine, dull or cheap is not. Rejected: a first version with drawn gradients, blurry dots as snow, a clip-art tree and a condensed font.
3. It hangs in a room full of people who are not all geeks. Festive and clear, no terminal jokes.
4. Everything must be tested well before midnight, including without internet.
5. The interface is in English, Czech and Russian. Every new text, story, place or spoken phrase must be added in all three (the tests check this). French must stay easy to add.
6. The countdown is a flat digital clock on pure black with slowly falling snow, like a Linux terminal clock or the launch clock in Houston. Not realistic, no glass, no glow.
7. The map keeps its zooms to cities. Its interface follows the look of spy-film screens: thin lines, target rings, name tags, data panel. Every number shown must be real.
8. The tree is a sharp, realistic 3D scene with the camera slowly circling it. It must stay the same tree the owner liked.
9. New spoken phrases must be agreed with the owner first. The approved ones are in STATE.md. Midnight moments and sound must stay switchable.
10. News must be real: every headline and story needs a visible link to its source. Search results only from the `TRUSTED` list. Check facts before adding a story.
11. News and stories: mostly nature and science (mathematics, AI, physics, space), little sport, nothing about illness.

## The project in short
A full-screen New Year dashboard for a ThinkPad X220: 1366×768 TN screen, weak HD 3000 graphics, Linux Mint, Python from pyenv.

| Path | What it is |
|---|---|
| `server.py` | Backend, standard library only, Python 3.9+. Time, news, weather, settings, each with fallbacks |
| `start.sh` | Launcher for Mint: keeps the server alive and prints the link. `--fullscreen` also opens a browser full screen |
| `qr.py` | QR code with the network address for the terminal, own encoder, no packages |
| `static/js/app.js` | Screens, rotation, midnight phases, settings |
| `static/js/clock.js` | Page clock, corrected from the server, never jumps on one odd reading |
| `static/js/countdown.js` | The digital clock made of square cells |
| `static/js/scenes.js` | Plays the rendered pictures as a base plus added light layers |
| `static/js/tree3d.js` | The live 3D tree in plain WebGL: twigs, lamps, baubles, snow, forest |
| `static/tree/` | Its textures and positions, made by `art/live.py` |
| `static/data/regions.json` | Regions for the news that follows midnight: search words, main time zone, countries |
| `static/js/mappaint.js` | Paints the map in a background worker; `map.js` runs the same code itself if workers fail |
| `static/js/sound.js`, `static/voice/` | The ping and the recorded phrases, made by `tools/make_voice.py` |
| `static/data/moments.json` | City and greeting for each time zone's midnight moment |
| `static/js/map.js` | World map: camera flights, regions, and the interface drawn on top |
| `static/js/draw.js` | Snow, fireworks, weather icons |
| `static/scenes/`, `static/earth/` | Finished pictures. Generated, do not edit by hand |
| `static/i18n/` | All interface text, one file per language |
| `static/data/places.json` | Czech and Russian names of the cities. Data files use the English names |
| `art/` | 3D scenes (Blender as a Python package) and the satellite map. Only needed to remake pictures |
| `tools/build_snow_grid.py` | Makes `static/data/snowgrid.json`, the points where the server asks for snowfall |
| `tools/build_map.py` | Makes `static/data/map.json` and `cities.json` |
| `docs/` | Screenshots for the README. Take them without news headlines, QR code or a home network address |
| `winter-kittens/` | A separate page that runs all day by double click, without the server. Own [README](winter-kittens/README.md) |
| `tests/` | Backend tests |
| `.github/workflows/tests.yml` | GitHub runs the tests on Linux and Windows after every push and starts the launcher once |

## Rules for the code
- The page must run without internet and without the server once it is loaded.
- No pip or npm packages at run time. Fonts and pictures are local files.
- Draw at about 30 frames a second. Prefer copying prepared pictures over drawing effects live. WebGL only for the tree, always with the still picture as fallback.
- Heavy painting belongs in a worker. Hand big pictures to the graphics chip in pieces, one per frame, before they are needed (see `map.js`).
- The network may only look: never add a request that changes something without the `here()` check. The tests cover this.
- Sizes in CSS use `calc(n * var(--u))`, not `vh`. Check every new screen upright as well (375×812) and on a tablet (768×1024).
- Test Firefox as well as Chromium after a change to the 3D scene. They differ in what they allow.
- Heat matters on the X220. Do not move page elements (HTML, SVG) every frame; draw moving things on the canvas. In the 3D scene draw near things first and skip what is hidden.
- `ease` in `app.js` is the cool mode of the tree: 0 = full, 1 = light edges, 2 = also 20 pictures a second. Test all: `dash.ease(0)`, `(1)`, `(2)`, with Effects on Auto.
- Light layers hold only *added* light and are drawn with `lighter`. Never bake lamps into a base picture.
- Every place's midnight comes from `cities.json`. Do not replace this with the browser's time zones: they can be outdated (Cuba, 2026).
- Text goes through `t()` and `en.js`. Text from feeds is set with `textContent`, never as HTML.
- Shell scripts need LF line endings.

## Winter kittens (`winter-kittens/`)
- Independent of the dashboard and of midnight. It shares no code with it; do not link the two together.
- It must start by double click: no server, no `fetch`, no ES modules, no files loaded by address. Pictures are stored as text in `3d/assets.js`.
- The owner wants realistic 3D: real light with shadows, a slowly moving camera, simple real physics for everything. `index.html` is the older flat version.
- The kittens build exactly three figures: snowcat, snowman with three balls, snowmouse. Keep the shapes slightly imperfect.
- `HD graphics` (key H) off is the cool mode. Check both settings, and the lowest detail level, after a change.
- For tests: `?build=cat|snowman|mouse`, `?end=leap|all|snowballs`, `?mood=night|dusk|morning`, `?diag`. Run `simulate(1/60)` in a loop in the console to skip ahead.

## Look
- Fonts: Jost, mostly weights 300 to 500. IBM Plex Mono for the countdown and for measured data on the map. Countdown colour `#ffb000`.
- Text colour warm white `#fff6e8`, accent amber `#ffbe73`, blue only for what is still waiting for midnight.
- Pictures carry the mood; text stays large, short and off the bright parts.

## How to test
```bash
python -m unittest discover tests
python server.py            # then http://localhost:2027
python server.py --offline  # no internet
```
On a PC where an antivirus re-signs HTTPS traffic, add `--antivirus-tls`.
In the browser console: `dash.show('map')`, `dash.clock.simulate(dash.target() - 15000)`, `dash.clock.simulate(null)`, `dash.stats`.
Look at every screen at 1366×768 after a visual change. Measure smoothness only while the browser pane is visible: a hidden page is slowed down and looks broken.
`dash.zones()` lists every time zone. `D` shows a speed readout, `dash.orbit = 40` turns the tree. Pause with Space before stepping through them, or the screen rotates away.

## Remake the pictures
Needs Python 3.13 with `pip install bpy==5.3.1 pillow numpy`. The full set takes roughly half an hour or more on 8 cores.
```bash
for j in empty flash year mask; do python art/clearing.py work/clear $j; done
python art/cabin.py work/cabin
python art/compose.py work static/scenes
python art/earth.py night.jpg day.jpg static        # add wait, done or day to remake one layer
# NASA Black Marble 2016 (3 km) and Blue Marble December 2004
```
The live tree: `python art/tree.py work/orbit export && python art/live.py work/orbit static/tree` (a few minutes).
`python art/tree.py work/orbit look 40` renders one reference picture; the live tree should look like it.
The still picture of the tree (fallback): `python art/tree_picture.py work/tree work/out`, before `compose.py`.

## Public repository
- The README says openly that the project was made with AI, and which one. Keep that up to date.
- Nothing personal in files, notes or commit messages: no names, addresses, e-mail, user folders, installed software or habits.
- New sources, fonts, pictures, sounds or services go into THIRD_PARTY.md with their terms. Check the terms first.

## Git
Commit or push only when the owner asks. Do not switch branches without asking.
