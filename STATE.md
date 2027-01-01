# State of the project

Last update: 1 January 2027.

## Now
- All five screens, midnight moments, voices, three languages and the phone view are finished.
- Tested on a Windows PC in Chromium and Firefox at 1366×768 and in phone and tablet sizes: every screen, all 37 time zone changes, midnight, offline mode.
- **ThinkPad X220** (i5, 8 GB dual channel, SSD, Linux Mint): the live tree runs at a steady 30 pictures a second with 12% processor load, but warms the laptop above 80 °C at full quality. Picture mode runs cool.
- The page times ten pictures itself, because some browsers hide the graphics chip's clock. Above 13 ms per picture it uses light edge smoothing, above 14 ms with light smoothing also 20 pictures a second.
- Firefox on Windows could not copy the fully smoothed picture to the page, so it uses light smoothing there.
- If a laptop gets too hot: Christmas tree Picture is the cool choice. Effects High switches the savings off. Press D for the readout.

## Orders from the owner
| When | Order | Status |
|---|---|---|
| 31 Dec | Countdown with glowing segments, exact time from the internet | done |
| 31 Dec | Christmas tree with the achievements of 2026 | done |
| 31 Dec | World map: who is in 2027, zoom like in spy films, real snow | done |
| 31 Dec | Cheerful news, fetched regularly, no local LLM needed | done |
| 31 Dec | 4 to 5 screens, 30 s each, adjustable, manual switching | done |
| 31 Dec | Clickable settings, midnight preview, works without internet | done |
| 31 Dec | Better visuals: font looks cheap, snow and tree look dull | done |
| 31 Dec | Countdown more digital, black background, slow snow | done, replaces the glass digits |
| 31 Dec | Map: keep the city zooms, detailed interface like in a spy film | done |
| 31 Dec | Tree was not visible on localhost | cause: its pictures were still rendering |
| 31 Dec | AGENTS.md and STATE.md, always up to date | done, ongoing |
| 31 Dec | News must be real, with a small link | done: every headline and tree story links to its source. The 18 good-news headlines and all 10 stories were checked |
| 31 Dec | News follows the New Year: Japan, China, Russia, Ukraine, Europe and so on | done, 19 regions, refreshed every 8 minutes. Before the first midnight few regions have usable headlines |
| 31 Dec | Same tree as a sharp 3D model, camera turning around it | done, runs on the X220 |
| 31 Dec | X220: less heat on the tree, no stutter on text change and map zoom | done on the PC, X220 retest open |
| 31 Dec | Launcher: not forced to full screen, print a link instead | done, `--fullscreen` brings the old way back |
| 31 Dec | Map: continue in the spy-film direction | news wire added to the map |
| 31 Dec | Background trees on the tree screen jump sometimes | done: the choice of visible trees is worked out once at start, nothing is sent to the chip while it draws. X220 retest open |
| 31 Dec | Map: more details, falling snow, day and night, scroll, zoom, click cities | done |
| 31 Dec | Midnight moments: map takes over when a place reaches 2027, ping 30 s before, can be switched off | done, X220 test open |
| 31 Dec | City screen after midnight: age of 2027 and time zones still waiting | done |
| 31 Dec | Spoken phrases approved | done: 51 clips per language, freely licensed women's voices LJSpeech, Kasandra (Czech) and Natasha (Russian) |
| 31 Dec | News: more nature and science (math, AI, physics), less sport, no illness | done, also on the tree: two illness stories and one sport story replaced |
| 31 Dec | Czech and Russian: whole app, voices, native news | done: `cs`, `ru`. Switch in the settings |
| 31 Dec | At least 30 stories, in all languages | done: 32, each with a source link checked on 31 December |
| 31 Dec | QR code in the terminal, dashboard on phones and iPads in the same network | done, real phone test open |
| 31 Dec | Public repository: no personal data, clear licences | done, public since 31 December 2026 |
| 31 Dec | GitHub Action | done: tests on every push. No website is published, the services do not allow it |
| 31 Dec | Screenshots in the README | done, in `docs/` |
| 1 Jan | Separate page for the whole day: kittens, falling snow with real physics, realistic 3D | done, in `winter-kittens/`. X220 test open |
| 1 Jan | Kittens: detailed house, warm light, air blur, chimney smoke, natural run, three figures, HD graphics button | done |
| 1 Jan | Winter kittens moved into this repository as its own folder | done |
| later | French | not started |
| later | Music or sounds at midnight | not started |

## Winter kittens
- Tested on a Windows PC in Chrome and Firefox, at 1366×768, with simulated runs of up to 8 minutes each. Not yet tested on the X220 or for a whole day.
- At full detail it needs about twice the graphics time of the dashboard's tree, at the lowest detail about the same. It lowers the detail by itself.
- English only. Czech and Russian are open.
- Open: in tall, narrow windows a very faint dotted line can show in the snow near the lower edge.

## Decisions
- Web page plus a small Python server, not a terminal program: needed for smooth zoom, fireworks and big text.
- Default city: Prague. Everybody can change it in the settings.
- News: good-news feeds, plus searches for the regions near their midnight. Search results are shown only from the newsrooms in `TRUSTED` in `server.py`.
- Settings live in `cache/settings.json`. Do not reset a user's settings.
- Word filters keep the tone cheerful. A local LLM would be slow and hot on the X220.
- Midnight: no "kernel panic" gag. The countdown takes over at 23:55, fireworks last 5 minutes.
- Rendered glass digits were tried and dropped. Glass remains only in the year sign at midnight.
- Cabin, clearing and midnight are rendered in advance. The tree is live 3D: light is worked out once per twig at start, so each frame is cheap.
- Map weather: 136 cities every hour and 153 grid points every 2.5 hours. The free Open-Meteo limit is 10,000 points a day for one internet address: about 4,700 for one dashboard running all day, so two at most. Do not raise this.
- Daylight on the map is painted by the background worker and moves every 4 minutes.

## Phones and tablets
- `start.sh` opens the server to the local network (`--lan`) and prints a QR code. `--no-phones` keeps it closed. The server alone stays closed unless it gets `--lan`.
- Guests can only watch. Settings and the city search answer only to the computer itself. Guests pick language, layout and sound for themselves; their sound is off at first.
- News exists in one language at a time, the one set on the host. Guests with another language see the traditions instead.
- Without HTTPS a browser cannot keep a phone awake, so phones dim as usual.
- Upright screens (`body.tall`) have their own layout. All sizes in `style.css` use `--u` and `--h`, set in `size()`.

## News in each language
News is fetched from newsrooms of that language, never machine translated. The year's stories are translated by hand and are the same in all languages.
Czech and Russian sentences keep place names in their basic form ("Praha: do roku 2027 zbývá"), so no declension is needed.
Nobody but the assistant has proofread the Czech and Russian yet.

## Spoken phrases (approved by the owner on 31 December)
The Czech and Russian wording is in `tools/make_voice.py` and follows these phrases.
{city} and {country} change by themselves.

| Moment | Phrase |
|---|---|
| Another place reaches midnight | "It is now 2027 in {city}, {country}." |
| 1 hour before our midnight | "One hour to go." |
| 10 minutes before | "Ten minutes to midnight. Time to fill the glasses." |
| 1 minute before | "One minute." |
| Last 10 seconds | "Ten, nine, eight, seven, six, five, four, three, two, one." |
| Midnight | "Happy New Year!" |

The clips are made with `tools/make_voice.py`. Only samples were checked by ear. Unusual names are spelled by sound: English in `static/data/moments.json` (`say`), Czech in `tools/make_voice.py`.
Ideas for later: photo screen of the year, party quiz, own voices instead of the computer voice.
