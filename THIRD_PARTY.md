# Licences, sources and terms

Checked on 31 December 2026. This is a careful summary, not legal advice. The terms of the services themselves always apply, and they can change.

## This project
Copyright (C) 2026 aleksejalex. The program code, the texts and the winter scenes made for this project are free software under the
[GNU General Public License, version 3](LICENSE), without any warranty. Everything listed below belongs to others and keeps its own terms.
The GPL of this project does not cover it.

Most of the code, texts and scenes were created with the AI Claude Code (Claude Opus 5.6, Anthropic) under the direction of the author, see the [README](README.md#made-with-ai).
In some countries material made by an AI has no copyright of its own. The GPL applies as far as copyright exists.

This is a private hobby project. It is not connected with, sponsored by or endorsed by any company, newsroom, agency or service named here.
All names and trademarks belong to their owners.

## Included in this repository
| What | From | Terms |
|---|---|---|
| Fonts Jost and IBM Plex Mono | The Jost Project Authors; IBM Corp. | SIL Open Font License 1.1, texts in `static/fonts/` |
| Map pictures in `static/earth/` | NASA Earth Observatory: Black Marble 2016, Blue Marble December 2004. Changed: colours, projection, tiles | NASA material is generally not under copyright in the United States. NASA does not endorse this project |
| Borders, coastlines and city positions | [Natural Earth](https://www.naturalearthdata.com) | Public domain |
| Time zone of each region | Worked out with [timezonefinder](https://github.com/jannikmi/timezonefinder) (MIT), which uses [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder), based on data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Open Database License (ODbL) |
| English phrases in `static/voice/en/` | Computer voice [LJSpeech](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ljspeech/high), trained on the [LJ Speech Dataset](https://keithito.com/LJ-Speech-Dataset/) by Keith Ito and Linda Johnson | Public domain |
| Czech phrases in `static/voice/cs/` | Computer voice [Kasandra](https://huggingface.co/rhasspy/piper-voices/tree/main/cs/cs_CZ/kasandra/medium) by Ondřej Šimek | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Russian phrases in `static/voice/ru/` | Computer voice [Natasha](https://huggingface.co/rhasspy/piper-voices/tree/main/ru/ru_RU/natasha/medium), trained on the [SOVA Dataset](https://github.com/sovaai/sova-dataset) by Virtual Assistant, LLC, and on Hi-Fi TTS (LibriVox) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Fir twigs and forest trees in `winter-kittens/3d/assets.js` | This project, the same pictures as in `static/tree/`. Everything else on that page is made by its own code; text uses fonts of the computer | GPL, like the code |
| Screenshots in `docs/` | This project. They show NASA map pictures and weather data from [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0) | As listed above and below |
| Stories of the year in `static/data/achievements.json` | Own short summaries of public facts, each with a link to its source | GPL, like the code. The linked articles belong to their publishers |

## Fetched while the program runs
Nothing of this is in the repository. The program runs on your own computer and asks these services directly, so **you** use them under their terms.

| Service | Used for | Terms |
|---|---|---|
| [Open-Meteo](https://open-meteo.com) | Weather, city search (search data: [GeoNames](https://www.geonames.org)) | Data CC BY 4.0. The free service is for non-commercial use only, with fewer than 10,000 calls a day |
| [MET Norway](https://api.met.no) | Weather, if Open-Meteo does not answer | Data CC BY 4.0. Data from MET Norway |
| Google News and Bing News search feeds | New Year headlines and some science headlines | Both allow their feeds only in a **personal feed reader, for personal, non-commercial use** |
| Feeds of the newsrooms listed in `server.py` | Headlines | Each publisher's own terms. Some, for example Phys.org, also allow commercial use; do not assume it of others |
| Public time servers (NTP), and the clock of a few large websites | Exact time | Used a few times an hour |

**What this means**
- Use the dashboard privately and non-commercially, for example at home or at a party. Do not put it on the internet as a public website and do not use it for a business, unless you replace or license the services above.
- The program shows the headline, the name of the newsroom and a link. It does not copy articles or pictures. Headlines stay the property of their publishers.
- Headlines are chosen by simple word filters. They are not checked by a person, and the author is not responsible for their content.
- Weather and times are shown without guarantee. Do not rely on them for anything important.

## Tools used to make the files
Blender (as the Python package `bpy`) for the pictures. Its licence does not extend to pictures made with it.
[Piper](https://github.com/OHF-Voice/piper1-gpl) for the spoken phrases: made with the voices above, slowed down a little, trimmed and evened out in loudness. The phrases are spoken by a computer, not by a person.
