# New Year dashboard 2026 → 2027
[![Tests](https://github.com/aleksejalex/new_year_dashboard/actions/workflows/tests.yml/badge.svg)](https://github.com/aleksejalex/new_year_dashboard/actions/workflows/tests.yml)

A full-screen countdown for a small laptop in a big room. Built for a ThinkPad X220 (1366×768) with Linux Mint.

![Midnight: fireworks over a snowy forest and the year 2027 in lights](docs/midnight.jpg)

| | |
|---|---|
| ![Countdown in amber squares on black](docs/countdown.jpg) | ![Christmas tree in 3D with a good story of 2026](docs/tree.jpg) |
| **Countdown** | **Christmas tree** with 32 good stories of 2026 |
| ![World map with day, night and the time zones already in 2027](docs/map.jpg) | ![The map at the moment Japan reaches 2027](docs/japan.jpg) |
| **World map** with real daylight, night and snow | **Midnight moments:** Japan has just reached 2027 |

<img src="docs/phone.jpg" width="240" alt="The Christmas tree on a phone">

On phones and tablets in the same network it has its own upright layout.

## Start
```bash
bash start.sh
```
You need Python 3.9 or newer and Chromium, Chrome, Brave or Firefox. There is nothing to install with pip.
It prints a link. Open it in any browser and window you like; F switches full screen on and off. Ctrl+C in the terminal stops everything.
`bash start.sh --fullscreen` also opens a browser full screen for you (Alt+F4 closes it).
It also prints a QR code. Phones and tablets in the same Wi-Fi can scan it and watch along, each in its own language. They cannot change your screen.
Start with `bash start.sh --no-phones` if you do not want that.
If a phone cannot connect: guest Wi-Fi networks often keep devices apart, and an active firewall needs `sudo ufw allow proto tcp from 192.168.0.0/16 to any port 2027`.
Keep the dashboard's tab in front: browsers pause pages in hidden tabs. Keep the charger plugged in.

## Screens
Countdown, Christmas tree with the good things of 2026, world map of the New Year, good news, and your city with its weather.
They change every 30 seconds. From 23:55 the countdown stays on, midnight brings fireworks for 5 minutes, then the screens continue.

The tree is a live 3D scene. On weak graphics it runs at a calmer 20 pictures a second. If that is still too slow, a still picture replaces it (Settings, Christmas tree).
On the map, scroll to zoom, drag to move, click a city or a time zone in the bar below to fly there. The tour goes on after 30 seconds. Daylight, night and falling snow are real.
When a place reaches 2027, the map takes over for about 15 seconds, with a ping half a minute before and a spoken line. Switch this and the sound in the settings. Browsers need one click or key press before they play sound.
Headlines follow midnight around the world. The small ↗ opens the original story in a new window; close that window (Ctrl+W) to come back.

| Key | Action |
|---|---|
| ← → or 1–5 | change screen |
| Space | pause |
| S | settings |
| F | full screen |
| T | preview midnight (Esc stops it) |
| M | preview a country's midnight |
| D | speed readout |
| + − | zoom the map |

Move the mouse to see the same controls as buttons. Arrow keys do nothing in the last and first minute of the year.

## Winter kittens
A second, independent page in [winter-kittens](winter-kittens/README.md): three kittens build a snowcat, a snowman or a snowmouse in live 3D, all day long.
Open `winter-kittens/kittens3d.html` by double click. It needs no server and no internet.

## If something fails
| Part | Order |
|---|---|
| Time | 5 NTP servers → web servers → laptop clock |
| News | 5 feeds and 2 searches per region → last saved (up to 5 days) → built-in messages |
| Weather | Open-Meteo → MET Norway (your city only) → last saved → hidden |
| Server stops | it restarts; the open page keeps counting without it |

Rehearse without internet: `bash start.sh --offline`

## Change it
- Stories on the tree: `static/data/achievements.json`
- Offline messages: `static/data/messages.json`
- News feeds, trusted newsrooms and the words that block or lift a headline: top of `server.py`
- Regions for the New Year news: `static/data/regions.json`
- Language: Settings, English, Čeština or Русский. To add another one, see the first lines of `static/i18n/en.js`
- On Windows, if an antivirus re-signs web traffic: `python server.py --antivirus-tls`

Tests: `python -m unittest discover tests`

## Privacy and safety
- No account, no tracking, no cookies. Settings and the last news and weather stay in the `cache` folder on your computer, which git ignores.
- The services in [THIRD_PARTY.md](THIRD_PARTY.md) see your IP address, as with any website. The weather services also get the position of your chosen city, rounded to about a kilometre.
- `start.sh` lets everybody in your local network watch, without a password. Use `--no-phones` to prevent that. Do not make the port reachable from the internet.
- `--antivirus-tls` checks certificates a little less strictly. Use it only if your antivirus needs it.

## Made with AI
This project was built together with an AI: **[Claude Code](https://claude.com/claude-code) with the model Claude Opus 5.6** by Anthropic.
- **Claude** wrote the program code, the 3D scenes, the tests and these documents, researched and summarised the stories of the year, and made the Czech and Russian translations.
- **[aleksejalex](https://github.com/aleksejalex)** had the idea, set the direction, decided on design and content, and tested it on the ThinkPad X220.
- The spoken phrases come from computer voices, see [THIRD_PARTY.md](THIRD_PARTY.md). The headlines are chosen by simple word filters, not by an AI.

AI makes mistakes. If you find one in a story, a translation or the code, please open an issue.

## Licence and sources
Code, texts and winter scenes: [GPL 3](LICENSE), without any warranty. Fonts, map pictures, voices, weather and news belong to others and have their own terms: see [THIRD_PARTY.md](THIRD_PARTY.md).
**For private, non-commercial use:** the weather and news services do not allow more.
Weather data by [Open-Meteo.com](https://open-meteo.com) and MET Norway (CC BY 4.0). Satellite pictures: NASA Earth Observatory. Borders: Natural Earth. Time zones: © OpenStreetMap contributors (ODbL).
