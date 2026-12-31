"""Records the spoken phrases with Piper (https://github.com/OHF-Voice/piper1-gpl) and saves them as small Opus files in static/voice/<language>/.
The dashboard only plays these files, so the laptop needs no speech program. New phrases must be agreed first, see STATE.md.

usage: python make_voice.py <folder with the voices> [en] [cs] [ru]        needs: pip install piper-tts av numpy
Voices, each a .onnx and a .onnx.json file from https://huggingface.co/rhasspy/piper-voices (licences: THIRD_PARTY.md):
en_US-ljspeech-high, cs_CZ-kasandra-medium, ru_RU-natasha-medium
To use your own voice instead, replace the files in static/voice/ and keep their names."""
import io, json, os, sys, wave
import av, numpy as np
try:
    from piper_tts import PiperVoice, SynthesisConfig
except ImportError:                       # older versions
    from piper import PiperVoice, SynthesisConfig

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "static")
VOICES = {"en": "en_US-ljspeech-high", "cs": "cs_CZ-kasandra-medium", "ru": "ru_RU-natasha-medium"}
COUNTRY = {"en": dict(KI="Kirribass", NZ="New Zealand", FJ="Fiji", AU="Australia", JP="Japan", CN="China", TH="Thailand", MM="Myanmar", BD="Bangladesh", NP="Nepal", IN="India",
               PK="Pakistan", AF="Afghanistan", AE="United Arab Emirates", IR="Iran", RU="Russia", UA="Ukraine", CZ="Check-ia", GB="United Kingdom", PT="Portugal", GL="Greenland",
               BR="Brazil", CA="Canada", US="United States", MX="Mexico", PF="French Polynesia", AS="American Samoa"),
    "cs": dict(KI="Kiribati", NZ="Nový Zéland", FJ="Fidži", AU="Austrálie", JP="Japonsko", CN="Čína", TH="Thajsko", MM="Myanmar", BD="Bangladéš", NP="Nepál", IN="Indie",
               PK="Pákistán", AF="Afghánistán", AE="Spojené arabské emiráty", IR="Írán", RU="Rusko", UA="Ukrajina", CZ="Česko", GB="Velká Británie", PT="Portugalsko", GL="Grónsko",
               BR="Brazílie", CA="Kanada", US="Spojené státy", MX="Mexiko", PF="Francouzská Polynésie", AS="Americká Samoa"),
    "ru": dict(KI="Кирибати", NZ="Новая Зеландия", FJ="Фиджи", AU="Австралия", JP="Япония", CN="Китай", TH="Таиланд", MM="Мьянма", BD="Бангладеш", NP="Непал", IN="Индия",
               PK="Пакистан", AF="Афганистан", AE="Объединённые Арабские Эмираты", IR="Иран", RU="Россия", UA="Украина", CZ="Чехия", GB="Великобритания", PT="Португалия", GL="Гренландия",
               BR="Бразилия", CA="Канада", US="Соединённые Штаты", MX="Мексика", PF="Французская Полинезия", AS="Американское Самоа")}
# Names a Czech voice would read letter by letter, spelled by sound.
CZECH = {"Kiritimati": "Kirisimas", "Chatham Islands": "Čatemské ostrovy", "Auckland": "Oklend", "Sydney": "Sidnej", "Adelaide": "Edelejd", "Brisbane": "Brizbejn", "Darwin": "Dárvin", "Eucla": "Jukla",
         "Nuuk": "Núk", "Rio de Janeiro": "Rio de Žanejro", "St. John's": "Sejnt Džons", "New York": "Ňú Jork", "Los Angeles": "Los Endželes", "Anchorage": "Enkridž", "Mexico City": "Mexiko siti"}
SENTENCE = {"en": "It is now twenty twenty-seven in {p}, {c}.", "cs": "Rok dva tisíce dvacet sedm právě začal. {p}, {c}.", "ru": "Наступил две тысячи двадцать седьмой год. {p}, {c}."}
FIXED = {"en": {"hour": "One hour to go.", "ten": "Ten minutes to midnight. Time to fill the glasses.", "minute": "One minute.", "happy": "Happy New Year!"},
         "cs": {"hour": "Zbývá jedna hodina.", "ten": "Deset minut do půlnoci. Čas naplnit skleničky.", "minute": "Jedna minuta.", "happy": "Šťastný nový rok!"},
         "ru": {"hour": "Остался один час.", "ten": "Десять минут до полуночи. Пора наполнить бокалы.", "minute": "Одна минута.", "happy": "С Новым годом!"}}
NUMBERS = {"en": "One Two Three Four Five Six Seven Eight Nine Ten", "cs": "jedna dva tři čtyři pět šest sedm osm devět deset", "ru": "один два три четыре пять шесть семь восемь девять десять"}
moments = json.load(open(f"{root}/data/moments.json", encoding="utf8"))
places = json.load(open(f"{root}/data/places.json", encoding="utf8"))


def phrases(lang):
    def name(m):
        return m.get("say", m["n"]) if lang == "en" else lang == "cs" and CZECH.get(m["n"]) or places[lang].get(m["n"], m["n"])
    return {**{f"z{o}": SENTENCE[lang].format(p=name(m), c=COUNTRY[lang][m["c"]]) for o, m in moments.items()}, **FIXED[lang],
            **{f"n{i}": w for i, w in enumerate(NUMBERS[lang].split(), 1)}}


RATE = 24000


def speak(voice, text):
    """One phrase as numbers between -1 and 1, without silence before the first sound: the countdown must be exact."""
    box = io.BytesIO()
    with wave.open(box, "wb") as w:
        voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=1.08))      # a little slower, for a noisy room
    box.seek(0)
    with av.open(box) as f:
        rs = av.AudioResampler(format="s16", layout="mono", rate=RATE)
        a = np.concatenate([x.to_ndarray()[0] for p in [*f.decode(audio=0), None] for x in rs.resample(p)]).astype(np.float32) / 32768
    loud = np.where(np.abs(a) > .012 * np.abs(a).max() / .8)[0]
    a = a[max(0, loud[0] - 240):loud[-1] + 2400].copy()
    a *= .8 / np.abs(a).max()
    a[-480:] *= np.linspace(1, 0, 480)
    return a


def save(path, a):
    with av.open(path, "w") as box:
        st = box.add_stream("libopus", rate=RATE, layout="mono", options={"b": "40000"})
        fr = av.AudioFrame.from_ndarray((a * 32767).astype(np.int16)[None], format="s16", layout="mono")
        fr.sample_rate = RATE
        for p in [*st.encode(fr), *st.encode(None)]:
            box.mux(p)


for lang in sys.argv[2:] or VOICES:
    voice, clips, out = PiperVoice.load(f"{sys.argv[1]}/{VOICES[lang]}.onnx"), phrases(lang), f"{root}/voice/{lang}"
    os.makedirs(out, exist_ok=True)
    longest = 0
    for k, text in clips.items():
        a = speak(voice, text + ("!" if k[0] == "n" else ""))
        if k[0] == "n":
            longest = max(longest, len(a) / RATE)
        save(f"{out}/{k}.ogg", a)
    print(lang, len(clips), "clips, longest number", round(longest, 2), "s,", sum(os.path.getsize(f"{out}/{f}") for f in os.listdir(out)) // 1024, "KB")
