#!/usr/bin/env python3
"""New Year dashboard backend. Standard library only, Python 3.9+.

Serves the page on localhost and keeps time, news and weather fresh.
Every source has a fallback, and the last good copy is saved in ./cache.
"""
# Copyright (C) 2026 aleksejalex. GPL-3.0-only, no warranty: see LICENSE. Services and their terms: see THIRD_PARTY.md
import argparse, calendar, email.utils, html, ipaddress, json, os, re, socket, ssl, statistics, struct, sys
import threading, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(ROOT, "static")
CACHE = os.path.join(ROOT, "cache")
UA = "new-year-dashboard/1.0"
OFFLINE = False          # --offline: pretend there is no internet
TLS = ssl.create_default_context()

NTP_SERVERS = ["time.cloudflare.com", "time.google.com", "pool.ntp.org", "ntp.nic.cz", "time.nist.gov"]
HTTP_TIME = ["https://www.cloudflare.com", "https://www.google.com", "https://www.wikipedia.org"]

# Feeds that only publish good news, plus a search for New Year stories.
FEEDS = {"en": [
    ("Good News Network", "https://www.goodnewsnetwork.org/feed/", "good"),
    ("Good Good Good", "https://www.goodgoodgood.co/articles/rss.xml", "good"),
    ("Optimist Daily", "https://www.optimistdaily.com/feed/", "good"),
    ("Reasons to be Cheerful", "https://reasonstobecheerful.world/feed/", "good"),
    # Nature and science. The fourth value is the topic shown above the headline.
    ("Quanta Magazine", "https://www.quantamagazine.org/feed/", "science", "math"),
    ("Phys.org", "https://phys.org/rss-feed/science-news/mathematics/", "science", "math"),
    ("Phys.org", "https://phys.org/rss-feed/physics-news/", "science", "physics"),
    ("Physics World", "https://physicsworld.com/feed/", "science", "physics"),
    ("Phys.org", "https://phys.org/rss-feed/biology-news/plants-animals/", "science", "nature"),
    ("Mongabay", "https://news.mongabay.com/feed/", "science", "nature"),
    ("ScienceDaily", "https://www.sciencedaily.com/rss/top/science.xml", "science", "science"),
    ("The Guardian", "https://www.theguardian.com/science/rss", "science", "science"),
    ("Phys.org", "https://phys.org/rss-feed/space-news/", "science", "space"),
    ("ESA", "https://www.esa.int/rssfeed/Our_Activities/Space_Science", "science", "space"),
    ("TechXplore", "https://techxplore.com/rss-feed/machine-learning-ai-news/", "science", "ai"),
    ("MIT News", "https://news.mit.edu/rss/topic/artificial-intelligence2", "science", "ai"),
    ("Google News", "https://news.google.com/rss/search?q=%22new+year%22+(world+OR+Sydney+OR+Tokyo+OR+London+OR+Paris"
                    "+OR+Dubai+OR+Rio+OR+Edinburgh+OR+Berlin)+(celebrations+OR+fireworks)+when:2d&hl=en-GB&gl=GB&ceid=GB:en", "newyear"),
], "cs": [
    ("iROZHLAS", "https://www.irozhlas.cz/rss/irozhlas/section/veda-technologie", "science", "science"),
    ("OSEL", "https://www.osel.cz/rss/rss.php", "science", "science"),
    ("Vesmír", "https://vesmir.cz/cz/rss.html", "science", "science"),
    ("Kosmonautix", "https://kosmonautix.cz/feed/", "science", "space"),
    ("Příroda.cz", "https://www.priroda.cz/rss.php", "science", "nature"),
    ("Matfyz", "https://www.matfyz.cz/rss", "science", "math"),
    ("Pozitivní zprávy", "https://pozitivni-zpravy.cz/feed/", "good"),
    ("Google News", "https://news.google.com/rss/search?q=zoo+ml%C3%A1%C4%8Fata+when%3A7d&hl=cs&gl=CZ&ceid=CZ:cs", "science", "nature"),
    ("Google News", "https://news.google.com/rss/search?q=p%C5%99%C3%ADroda+v%C4%9Bdci+zv%C3%AD%C5%99ata+when%3A7d&hl=cs&gl=CZ&ceid=CZ:cs", "science", "nature"),
    ("Google News", "https://news.google.com/rss/search?q=fyzici+objevili+OR+fyzika+when%3A14d&hl=cs&gl=CZ&ceid=CZ:cs", "science", "physics"),
    ("Google News", "https://news.google.com/rss/search?q=matematika+matematici+when%3A14d&hl=cs&gl=CZ&ceid=CZ:cs", "science", "math"),
    ("Google News", "https://news.google.com/rss/search?q=um%C4%9Bl%C3%A1+inteligence+v%C4%9Bdci+when%3A7d&hl=cs&gl=CZ&ceid=CZ:cs", "science", "ai"),
    ("Google News", "https://news.google.com/rss/search?q=astronomov%C3%A9+OR+vesm%C3%ADr+when%3A7d&hl=cs&gl=CZ&ceid=CZ:cs", "science", "space"),
    ("Google News", "https://news.google.com/rss/search?q=silvestr+OR+%22nov%C3%BD+rok%22+%28sv%C4%9Bt+OR+oslavy+OR+oh%C5%88ostroj%29+when%3A2d&hl=cs&gl=CZ&ceid=CZ:cs", "newyear"),
], "ru": [
    ("N+1", "https://nplus1.ru/rss", "science", "science"),
    ("Элементы", "https://elementy.ru/rss/news", "science", "science"),
    ("Naked Science", "https://naked-science.ru/feed", "science", "science"),
    ("Google News", "https://news.google.com/rss/search?q=%D0%B7%D0%BE%D0%BE%D0%BF%D0%B0%D1%80%D0%BA+%D0%B4%D0%B5%D1%82%D1%91%D0%BD%D1%8B%D1%88+OR+%D0%BC%D0%B0%D0%BB%D1%8B%D1%88+when%3A7d&hl=ru&gl=RU&ceid=RU:ru", "science", "nature"),
    ("Google News", "https://news.google.com/rss/search?q=%D0%B1%D0%B8%D0%BE%D0%BB%D0%BE%D0%B3%D0%B8+%D0%B6%D0%B8%D0%B2%D0%BE%D1%82%D0%BD%D1%8B%D0%B5+%D0%BE%D1%82%D0%BA%D1%80%D1%8B%D0%BB%D0%B8+when%3A7d&hl=ru&gl=RU&ceid=RU:ru", "science", "nature"),
    ("Google News", "https://news.google.com/rss/search?q=%D1%84%D0%B8%D0%B7%D0%B8%D0%BA%D0%B8+when%3A7d&hl=ru&gl=RU&ceid=RU:ru", "science", "physics"),
    ("Google News", "https://news.google.com/rss/search?q=%D0%BC%D0%B0%D1%82%D0%B5%D0%BC%D0%B0%D1%82%D0%B8%D0%BA%D0%B8+OR+%D0%BC%D0%B0%D1%82%D0%B5%D0%BC%D0%B0%D1%82%D0%B8%D0%BA%D0%B0+when%3A14d&hl=ru&gl=RU&ceid=RU:ru", "science", "math"),
    ("Google News", "https://news.google.com/rss/search?q=%D0%B8%D1%81%D0%BA%D1%83%D1%81%D1%81%D1%82%D0%B2%D0%B5%D0%BD%D0%BD%D1%8B%D0%B9+%D0%B8%D0%BD%D1%82%D0%B5%D0%BB%D0%BB%D0%B5%D0%BA%D1%82+%D1%83%D1%87%D1%91%D0%BD%D1%8B%D0%B5+when%3A7d&hl=ru&gl=RU&ceid=RU:ru", "science", "ai"),
    ("Google News", "https://news.google.com/rss/search?q=%D0%B0%D1%81%D1%82%D1%80%D0%BE%D0%BD%D0%BE%D0%BC%D1%8B+OR+%D0%BA%D0%BE%D1%81%D0%BC%D0%BE%D1%81+when%3A7d&hl=ru&gl=RU&ceid=RU:ru", "science", "space"),
    ("Google News", "https://news.google.com/rss/search?q=%22%D0%BD%D0%BE%D0%B2%D1%8B%D0%B9+%D0%B3%D0%BE%D0%B4%22+%28%D0%BC%D0%B8%D1%80+OR+%D0%BF%D1%80%D0%B0%D0%B7%D0%B4%D0%BD%D0%BE%D0%B2%D0%B0%D0%BD%D0%B8%D0%B5+OR+%D1%81%D0%B0%D0%BB%D1%8E%D1%82+OR+%D1%84%D0%B5%D0%B9%D0%B5%D1%80%D0%B2%D0%B5%D1%80%D0%BA%29+when%3A2d&hl=ru&gl=RU&ceid=RU:ru", "newyear"),
]}
# News that follows midnight. Both searches are asked for every region of static/data/regions.json whose midnight is near.
REGION_FEEDS = {"en": (
    ("Google News", "https://news.google.com/rss/search?q=(%22new+year%22+OR+%22new+year%27s%22)+({q})+when:12h&hl=en-GB&gl=GB&ceid=GB:en"),
    ("Bing News", "https://www.bing.com/news/search?q=%22new+year%22+({q})&format=rss&setlang=en-GB&cc=GB&qft=interval%3d%227%22"),
), "cs": (
    ("Google News", "https://news.google.com/rss/search?q=(silvestr+OR+%22nov%C3%BD+rok%22+OR+novoro%C4%8Dn%C3%AD+OR+oslavy)+({q})+when:12h&hl=cs&gl=CZ&ceid=CZ:cs"),
    ("Bing News", "https://www.bing.com/news/search?q=%22nov%C3%BD+rok%22+({q})&format=rss&setlang=cs&cc=CZ&qft=interval%3d%227%22"),
), "ru": (
    ("Google News", "https://news.google.com/rss/search?q=(%22%D0%BD%D0%BE%D0%B2%D1%8B%D0%B9+%D0%B3%D0%BE%D0%B4%22+OR+%D0%BD%D0%BE%D0%B2%D0%BE%D0%B3%D0%BE%D0%B4%D0%BD%D0%B8%D0%B9)+({q})+when:12h&hl=ru&gl=RU&ceid=RU:ru"),
    ("Google News", "https://news.google.com/rss/search?q=%22%D0%BD%D0%BE%D0%B2%D1%8B%D0%B9+%D0%B3%D0%BE%D0%B4%22+({q})+when:12h&hl=ru&gl=UA&ceid=UA:ru"),
)}
NEW_YEAR = calendar.timegm((2027, 1, 1, 0, 0, 0))
# Search results are only shown from newsrooms on this list, never from unknown sites that rewrite other people's stories.
TRUSTED = set("""bbc.co.uk bbc.com theguardian.com reuters.com apnews.com afp.com euronews.com dw.com france24.com rfi.fr cnn.com
npr.org nytimes.com washingtonpost.com cbsnews.com nbcnews.com abcnews.go.com abcnews.com usatoday.com time.com latimes.com sfgate.com
sfchronicle.com seattletimes.com chicagotribune.com reviewjournal.com hawaiinewsnow.com staradvertiser.com nbcnewyork.com abc7ny.com ny1.com
cbc.ca ctvnews.ca globalnews.ca thestar.com theglobeandmail.com abc.net.au smh.com.au theage.com.au sbs.com.au 9news.com.au nine.com.au
7news.com.au news.com.au brisbanetimes.com.au nzherald.co.nz rnz.co.nz stuff.co.nz 1news.co.nz fijitimes.com.fj fijitimes.com fbcnews.com.fj
samoaobserver.ws nhk.or.jp japantimes.co.jp japantoday.com mainichi.jp asahi.com kyodonews.net jiji.com japannews.yomiuri.co.jp yna.co.kr
koreatimes.co.kr koreaherald.com scmp.com hongkongfp.com rthk.hk thestandard.com.hk taipeitimes.com focustaiwan.tw channelnewsasia.com
straitstimes.com bangkokpost.com nationthailand.com inquirer.net rappler.com philstar.com gmanetwork.com thejakartapost.com vnexpress.net
thestar.com.my thehindu.com indianexpress.com hindustantimes.com ndtv.com timesofindia.indiatimes.com gulfnews.com khaleejtimes.com
thenationalnews.com aljazeera.com arabnews.com themoscowtimes.com meduza.io kyivindependent.com kyivpost.com ukrinform.net pravda.com.ua
hurriyetdailynews.com ekathimerini.com radio.cz english.radio.cz expats.cz spectator.sme.sk thelocal.fr thelocal.de thelocal.it thelocal.es
thelocal.at thelocal.se thelocal.no thelocal.dk sky.com news.sky.com independent.co.uk standard.co.uk itv.com scotsman.com heraldscotland.com
edinburghnews.scotsman.com irishtimes.com rte.ie agenciabrasil.ebc.com.br batimes.com.ar timeout.com voanews.com
irozhlas.cz rozhlas.cz ceskatelevize.cz novinky.cz idnes.cz seznamzpravy.cz aktualne.cz denik.cz lidovky.cz hn.cz ihned.cz respekt.cz denikn.cz ceskenoviny.cz e15.cz
reflex.cz nova.cz iprima.cz ekolist.cz osel.cz zive.cz 21stoleti.cz national-geographic.cz stoplusjednicka.cz metro.cz zoopraha.cz vesmir.cz matfyz.cz avcr.cz vedavyzkum.cz
universitas.cz sme.sk aktuality.sk dennikn.sk
nplus1.ru elementy.ru naked-science.ru meduza.io svoboda.org currenttime.tv holod.media novayagazeta.eu theins.ru rbc.ru forbes.ru kommersant.ru vedomosti.ru fontanka.ru
interfax.ru the-village.ru vokrugsveta.ru rtvi.com indicator.ru habr.com hightech.fm hightech.plus nauka.tass.ru scientificrussia.ru unian.net 24tv.ua liga.net delfi.lv delfi.ee delfi.lt
tengrinews.kz rus.err.ee rus.lsm.lv lrt.lt afisha.ru snob.ru thepost.co.nz soranews24.com elpais.com repubblica.it news.err.ee yle.fi lrt.lt lsm.lv""".split())
# Matched at the start of a word, so "kill" also covers "killed" and "killing".
GRIM = re.compile(r"\b(kill|dead|death|die[sd]?\b|dying|murder|shoot|shot\b|gun|bomb|blast|explo|terror|attack|war\b|wars\b"
    r"|strike|missile|troop|invasion|militar|hostage|crash|collid|injur|wound|victim|tragi|disaster|earthquake|flood|storm"
    r"|hurricane|wildfire|evacuat|cancel|postpone|arrest|police|nypd|jail|prison|court|lawsuit|sue[sd]?\b|charged|guilty"
    r"|abus|assault|rape|sexual|drug\b|drugs\b|overdose|suicid|cancer|disease|outbreak|virus|pandemic|epidemic|fear|threat"
    r"|warn|danger|crisis|crises|recession|layoff|inflation|bankrupt|protest|riot|scandal|fraud|scam|hate|racis"
    r"|trump|biden|putin|election|republican|democrat|congress|senat|tariff|israel|gaza|hamas|iran|ukrain|russia|cuba"
    r"|security|safety|unsafe|ban\b|bans\b|banned|worst|fail|loss|lost\b|grief|mourn|funeral|sad\b|drunk|dui\b|hospital"
    r"|traffic|road closure|closed|weather|horoscope|coupon|deal[s]?\b|sponsor|podcast|newsletter|quiz|shop\b|gift guide"
    r"|songs?\b|images|wallpaper|whatsapp|wishes|quotes|youtube|where to|to know|legal|things to do|guide\b|viewing spots|weekend|closure|sinking|swarm|fine\b|avoid|pressure|freebie|live ?stream|struggl|disorder|ocd\b|anxiety|depress|how to watch|tickets?\b|hotel|resort|sales?\b)", re.I)
# The owner wants no illness at all and no sport.
UNWANTED = re.compile(r"\b(cancer|tumou?r|diseas|illness|disorder|syndrome|infect|virus|viral|bacteri|pathogen|parasit|epidemi|pandemi|outbreak|vaccin"
    r"|parkinson|alzheimer|dementia|diabet|obes|weight.loss|malaria|mosquito|hiv\b|aids\b|covid|flu\b|measles|trachoma|stroke\b|cardi|heart (attack|failure)"
    r"|patient|symptom|diagnos|medical|medicine|clinic|therap|surg(ery|eon)|hospital|doctor|nicu\b|drugs?\b|pills?\b|toxi|autis|ivf\b|hearts? (can|heal|damage)|your heart|depress|aging|ageing|pain\b"
    r"|football|soccer|cricket|rugby|tennis|hockey|baseball|basketball|golf|nfl\b|nba\b|nhl\b|ufc\b|olymp|paralymp|league|championship|world cup|world juniors"
    r"|athlet|marathon|coach|playoff|quarterback|skier|cyclist|boxing|boxer|wrestl|grand prix|formula 1|sports?\b|team canada)", re.I)
# Words that sound grim but are normal in science, and science items that are not really news.
HARMLESS = re.compile(r"\b(explor\w*|collid\w*|collision\w*|exploding stars?|weather|storms?|closed|loss\w*|fails?|free[- ]fall\w*|gun\w*|shot\w*|dying stars?|dead stars?|songs?|deals? with|quiz)\b", re.I)
DULL = re.compile(r"\b(awards?|honou?rs?|elected|named|appoint|podcast|webinar|ask me anything|newscast|editor|obituary|remember|briefing|media|invit|register|funding|budget|startup"
    r"|musk|altman|zuckerberg|openai|hollywood|lawmaker|regulat|oversight|hearing|investor|billion|abuse|gender|court|rules\b|quirkiest|highlights|weapon|nuclear war|risk|concern|oppos|violen|disturb|zombie|mining|looms?\b|right-wing|left-wing|misbehav|carcass|harm|less likely|congress|cop\d+|flagship hypothesis|replace workers|workplace|controvers|accus|decline|extinct|lawsuit|lng\b)", re.I)
# Lifts headlines that sound happy; also the entry ticket for the general news search.
HAPPY = re.compile(r"\b(celebrat|firework|welcom|ring[s]? in|joy|happy|happi|festiv|sparkl|dazzl|light[s]?\b|countdown|traditio"
    r"|party|parties|cheer|smil|love|kind|hope|heal|cure|save[sd]?\b|rescu|recover|protect|restor|thriv|record|breakthrough"
    r"|first\b|discover|success|win[s]?\b|won\b|new life|free\b|clean|solar|renewable|birth|born|baby|reunit|communit"
    r"|generous|donat|volunteer|inspir|amaz|beautiful|wonder|return|grow|celebrity|music|dance)", re.I)

REGION_SKIP = r"lunar|chinese new year|honours?\b|prices?\b|legal|curfew|resolutions?\b|market|stocks?\b|forecast|cops\b|alert|vigilan|power cut|heatwave|heat wave|scorch|cold wave|\brain|darkness|\d+ places|best to see|how to|may not|get(ting)? around|restrict|resign|reserves|crackdown|curbs|officers"
# The same rules for headlines in Czech and Russian. Word beginnings only, so that they match every ending.
CS_GRIM = r"""zabi|mrtv|smrt|zemř|úmrt|vražd|střel|bomb|výbuch|exploz|teror|útok|útoč|válk|válečn|dron|voják|vojensk|armád|rukojm|havár|nehod|zran|obět|tragéd|katastrof
|zemětřes|povod|požár|hoř[eí]|evaku|zruš|zatč|polic|hasič|vězen|věznic|soud|žalob|obvin|znásil|sebevra|krize|krizi|inflac|protest|skandál|podvod|trump|putin|zelensk|babiš|voleb|volby|prezident|premiér
|ministr|vlád[aey]|poslan|izrael|gaz[aeyu]\b|írán|hamás|sankc|hroz|varuj|varov|nebezpeč|rizik|zákaz|zakáz|zakazu|pokut|strach|krade|ukrad|hacker|kyber|sucho|kůrov|špion|doprav[aěnu]|uzavír|slev|soutěž|kvíz|horoskop|kam na
|kde |jak se |recept|pyrotechni|petard|popálen|alkohol|opil|příměří|zajat|noční můr|epstein|sex|kriti[kz]|mizer|pravidla|tipy|ceny|cenu|zdraž"""
CS_UNWANTED = r"""rakovin|nádor|nemoc|onemocn|chorob|infek|vir(u|us|y|ů|em)\b|bakteri|parazit|epidemi|pandemi|očkov|vakcín|hiv|aids|covid|chřip|alzheimer|parkinson|demenc|diabet|cukrovk|obezit
|hubnut|mrtvic|infarkt|pacient|diagn|léčb|léčiv|léčen|léky|léků|lékař|klinik|terap|operac|chirurg|drog|jed\b|jedem|toxi|depres|úzkost|stárnut|bolest|autis|zdrav|veterin
|fotbal|hokej|tenis|lig[ay]\b|mistrovstv|olymp|sport|trenér|zápas|gól|lyžař|biatlon|atlet|maraton|formule|nhl|extralig|závod"""
CS_DULL = r"""ocenění|jmenov|podcast|rozhovor|webinář|připomeňte|pozvánk|přednášk|konferenc|nejčtenějš|stáž|kariér|studijn|grant|dotac|smažák|gta|zákon|úřad|ministerstv|zpochyb|kauz|zbran|hospod|ondřej|náboj|návštěva stud
|holky|dezinformac|elektřin|akci[ei]|investor|miliard|musk|altman|openai|regulac|práci přijd|tržb|firm[ay]|důchod|kartář|nesmysl|otevírací dob|obchod|podezřel|spolehlivé zprávy|filmov"""
CS_HAPPY = r"oslav|ohňostroj|vít[aá]|rados|štěst|šťast|úsměv|lásk|pomoh|pomáh|zachrán|rekord|poprvé|objev|úspěch|naděj|obnov|vrát|naroz|mlád|dobrovoln|hudb|tan[ec]|tradic|krás|světl"
CS_NEW_YEAR = r"nov(ý|ého|ém|ému|ým) ro[kc]|novoro|silvest|2027|půlno|ohňostroj|odpočítáv"
RU_GRIM = r"""уби[тйвл]|погиб|смерт|умер|мертв|мёртв|труп|стрел|взрыв|бомб|теракт|террор|атак|войн|воен|ракетн|удар|обстрел|беспилотник|дрон|арми|солдат|мобилиз|заложник|авари|катастроф|столкнов
|ранен|пострада|жертв|трагед|землетряс|наводнен|пожар|шторм|ураган|эваку|отмен|арест|задерж|полици|тюрьм|тюрем|суд[ау]?\b|судь|обвин|изнасил|насил|самоуб|кризис|инфляц|протест|скандал|мошенн|хакер|путин|трамп
|зеленск|лукашенк|выбор|президент|министр|депутат|госдум|правительств|израил|газ[аеы]\b|иран|хамас|сво\b|санкци|угроз|угрожа|предупре|опасн|риск|запре|штраф|страх|краж|украл|пробк|скидк|гороскоп
|рецепт|салат|оливье|где |куда |что приготов|петард|алкогол|похмел|пьян|обезглав|перемири|пленн|спецслужб|чиновник|закон|цен[аы]\b|подорож|конфликт|вред|ограничен|дефицит"""
RU_UNWANTED = r"""рак[аеу]?\b|онколог|опухол|болезн|болеет|болеют|заболев|инфекц|вирус|бактери|паразит|эндопаразит|пиявк|эпидем|пандем|вакцин|вич\b|спид\b|ковид|грипп|альцгеймер|паркинсон|деменц|диабет|ожирен|похуд
|инсульт|инфаркт|воспален|сердц|скан|пациент|симптом|диагно|лечен|лекарств|врач|медици|больниц|клиник|терап|хирург|наркот|яд[ауо]?\b|токси|депресс|тревожн|старен|бол[ьи]\b|аутизм|здоровь|одиночеств
|футбол|хокке|теннис|лиг[аеиу]\b|чемпион|олимп|спорт|тренер|матч|лыж|биатлон|атлет|марафон|бокс|нхл|кхл|скейтборд"""
RU_DULL = r"""преми[яюи]|награ|назнач|подкаст|интервью|вебинар|конференц|обзор|рынк|рынок|мониторинг|дорожной карт|грант|вакан|професси|курс\b|казино|лотере|магазин|подар|измен[аыу]|навоз|секс|маск[аеу]?\b|openai|meta\b
|регулир|инвест|миллиард|суперинтеллект|оруж|импортозамещ|ростех|росатом|роскосмос|бойкот|непрофессион|кибер|мероприятие:|пропуск"""
RU_HAPPY = r"праздн|салют|фейерверк|встреч|встрет|радост|счаст|улыб|любов|помог|спас|рекорд|впервые|откры|успех|надежд|восстанов|верну|родил|детёныш|детеныш|волонт|музык|тан[це]|традиц|красив|огн"
RU_NEW_YEAR = r"нов(ый|ого|ому|ым|ом) год|новогод|2027|полноч|салют|фейерверк|куранты|обратн\w+ отсч"
words = lambda x: re.compile(r"\b(%s)" % x.replace("\n", ""), re.I)
NEVER = re.compile(r"(?!)")
RULES = {
    "en": {"grim": GRIM, "unwanted": UNWANTED, "dull": DULL, "harmless": HARMLESS, "happy": HAPPY, "topic": re.compile(r"new year|2027", re.I),
           "night": re.compile(r"new year|2027|midnight|firework|countdown|hogmanay|ball drop", re.I),
           "skip": re.compile(REGION_SKIP, re.I)},
    "cs": {"grim": words(CS_GRIM), "unwanted": words(CS_UNWANTED), "dull": words(CS_DULL), "harmless": NEVER, "happy": words(CS_HAPPY), "topic": words(CS_NEW_YEAR), "night": words(CS_NEW_YEAR), "skip": words(CS_DULL)},
    "ru": {"grim": words(RU_GRIM), "unwanted": words(RU_UNWANTED), "dull": words(RU_DULL), "harmless": NEVER, "happy": words(RU_HAPPY), "topic": words(RU_NEW_YEAR), "night": words(RU_NEW_YEAR), "skip": words(RU_DULL)},
}

log_lock = threading.Lock()


def log(*a):
    with log_lock:
        print(time.strftime("%H:%M:%S"), *a, flush=True)


def fetch(url, timeout=12, limit=4_000_000):
    if OFFLINE:
        raise OSError("offline mode")
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout, context=TLS) as r:
        return r.read(limit)


def load_json(name, default):
    try:
        with open(os.path.join(CACHE, name), encoding="utf8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(name, data):
    """Write to a temp file first, so a power cut cannot leave half a file."""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    tmp = f"{path}.{threading.get_ident()}.tmp"
    with open(tmp, "w", encoding="utf8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, path)


# ---------------------------------------------------------------- time
def steady():
    """A clock nobody can adjust. On Linux it also counts time spent suspended."""
    if hasattr(time, "CLOCK_BOOTTIME"):
        return time.clock_gettime(time.CLOCK_BOOTTIME)
    return time.monotonic()


def ntp_time(host):
    """Returns (epoch minus steady clock, round trip) from one NTP server."""
    if OFFLINE:
        raise OSError("offline mode")
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(2.5)
        s.connect((host, 123))
        t0 = steady()
        s.send(b"\x23" + 47 * b"\0")
        d = s.recv(512)
        t1 = steady()
    if len(d) < 48 or d[0] & 7 != 4 or not 1 <= d[1] <= 15 or d[0] >> 6 == 3:
        raise ValueError("bad NTP reply")
    recv, sent = (struct.unpack("!II", d[i:i + 8]) for i in (32, 40))
    recv, sent = (a - 2208988800 + b / 2**32 for a, b in (recv, sent))
    return (recv + sent) / 2 - (t0 + t1) / 2, t1 - t0


def http_time(url):
    if OFFLINE:
        raise OSError("offline mode")
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": UA})
    t0 = steady()
    with urllib.request.urlopen(req, timeout=6, context=TLS) as r:
        t1 = steady()
        stamp = calendar.timegm(email.utils.parsedate(r.headers["Date"]))
    return stamp + 0.5 - (t0 + t1) / 2, t1 - t0    # Date is cut to whole seconds


class Clock:
    def __init__(self):
        self.base = time.time() - steady()
        self.source, self.synced = "local", None

    def now(self):
        # Never synced: follow the system clock, which the OS may still correct.
        return steady() + self.base if self.synced is not None else time.time()

    def sync(self):
        for kind, fn, hosts, spread in (("ntp", ntp_time, NTP_SERVERS, 0.5), ("http", http_time, HTTP_TIME, 2)):
            with ThreadPoolExecutor(len(hosts)) as ex:
                got = [r for r in ex.map(lambda h: attempt(fn, h), hosts) if r]
            if not got:
                continue
            mid = statistics.median_low([g[0] for g in got])
            good = [g for g in got if abs(g[0] - mid) <= spread]    # drop liars
            self.base = min(good, key=lambda g: g[1])[0]            # fastest reply is the most exact
            self.source, self.synced = kind, steady()
            return True
        return False

    def info(self):
        age = None if self.synced is None else round(steady() - self.synced)
        return {"now": self.now() * 1000, "source": self.source, "age": age,
                "pcError": round((time.time() - self.now()) * 1000)}


def attempt(fn, *a):
    try:
        return fn(*a)
    except Exception:
        return None


# ---------------------------------------------------------------- news
def parse_feed(raw, source, kind, topic=None):
    if b"<!ENTITY" in raw[:5000]:
        raise ValueError("feed with entities refused")
    items = []
    for it in ET.fromstring(raw).iter("item"):
        title = " ".join(html.unescape(it.findtext("title") or "").split())
        link, src, home = (it.findtext("link") or "").strip(), source, ""
        if source in ("Google News", "Bing News") or kind == "newyear":
            tag = it.find("source")
            if tag is not None:                                   # Google: the publisher and its address
                src, home = (tag.text or source).strip(), tag.get("url") or ""
            else:                                                 # Bing: the real address is inside the link
                src = next((e.text.strip() for e in it if e.tag.endswith("Source") and e.text), source)
                link = home = urllib.parse.parse_qs(urllib.parse.urlsplit(link).query).get("url", [""])[0]
            if title.endswith(" - " + src):
                title = title[:-len(src) - 3]
            if not re.search(r"[A-Za-z]", src):                   # a name most guests could not read: show the address
                src = re.sub(r"^www\.", "", urllib.parse.urlsplit(home).hostname or source)
        if not re.match(r"https?://[^\s\"'<>]+$", link):
            link = ""
        when = email.utils.parsedate_tz(it.findtext("pubDate") or "")
        items.append({"title": title, "source": src, "kind": kind, "time": email.utils.mktime_tz(when) if when else 0,
                      "link": link, "home": urllib.parse.urlsplit(home).hostname or "", **({"topic": topic} if topic else {})})
    return items


def trusted(host):
    """True for a newsroom on the list, also for its subdomains such as www."""
    parts = host.lower().split(".")
    return any(".".join(parts[i:]) in TRUSTED for i in range(len(parts) - 1))


def midnight(region):
    return NEW_YEAR - region["o"] * 60


def near_regions(regions, now, most=5):
    """The places people talk about now: midnight was at most 7 hours ago, or comes next."""
    past = [r for r in regions if 0 <= now - midnight(r) <= 7 * 3600]
    ahead = sorted((r for r in regions if midnight(r) > now), key=midnight)
    past.sort(key=lambda r: -midnight(r))
    return (past[:most - 1] + ahead)[:most] if past else ahead[:most] if ahead else sorted(regions, key=midnight)[:most]


def pick_region(items, region, now, lang="en"):
    """New Year headlines about one region, from trusted newsrooms, none older than a day. After its midnight the newest reports win."""
    rule = RULES[lang]
    place, at, keep, seen = re.compile(r"\b(%s)" % region["m"], re.I), midnight(region), [], []
    for it in items:
        t = it["title"]
        bare = place.sub("", t)                                    # the name of a country alone is not grim
        if (not 25 <= len(t) <= 130 or not it["link"] or not trusted(it["home"]) or not place.search(t) or rule["grim"].search(bare) or rule["unwanted"].search(t)
                or not rule["night"].search(t)
                or rule["skip"].search(t) or not -900 < now - it["time"] < 86400):
            continue
        words = set(re.findall(r"\w{4,}", t.lower()))
        if any(len(words & w) > 0.6 * min(len(words), len(w)) for w in seen if w and words):
            continue
        seen.append(words)
        live = now >= at and it["time"] >= at - 1800               # written while or after it happened
        joy = len(set(m.lower() for m in rule["happy"].findall(t)))
        keep.append((live, joy - (now - it["time"]) / 14400, {**it, "region": region["id"], "place": region["name"], "at": at if region.get("one") else None, "in": region["c"]}))
    keep.sort(key=lambda k: (-k[0], -k[1]))
    return [k[2] for k in keep[:4]]


def merge_news(world, groups):
    """One headline from each region in turn, nearest midnight first. Between them mostly nature and science, and some good news."""
    party, groups = [], [list(g) for g in groups if g]
    while any(groups):
        party += [g.pop(0) for g in groups if g]
    known = {i["title"] for i in party}
    party += [i for i in world if i["kind"] == "newyear" and i["title"] not in known]
    good, science, out = [i for i in world if i["kind"] == "good"], by_topic([i for i in world if i["kind"] == "science"]), []
    while good or party or science:
        out += party[:1] + science[:1] + party[1:2] + science[1:2] + good[:1]
        party, science, good = party[2:], science[2:], good[1:]
    return out


def pick_news(items, now, lang="en"):
    """Keep cheerful, recent, readable headlines; best first, no repeats, sources mixed."""
    rule, keep, seen = RULES[lang], [], []
    for it in items:
        t = it["title"]
        science = it["kind"] == "science"
        if not 25 <= len(t) <= 130 or rule["grim"].search(rule["harmless"].sub("", t) if science else t) or rule["unwanted"].search(t) or science and rule["dull"].search(t):
            continue
        joy = len(set(m.lower() for m in rule["happy"].findall(t)))
        if it["kind"] == "newyear" and (not joy or not rule["topic"].search(t) or not trusted(it["home"])):
            continue
        if science and it.get("home") and not trusted(it["home"]):
            continue
        days = max(0, now - it["time"]) / 86400
        if days > 21:
            continue
        words = set(re.findall(r"\w{4,}", t.lower()))
        if any(len(words & w) > 0.6 * min(len(words), len(w)) for w in seen if w and words):
            continue
        seen.append(words)
        keep.append((joy - days / 4, it))
    keep.sort(key=lambda k: -k[0])
    out, per = [], {}
    for _, it in keep:
        if per.get(k := it["source"] + it.get("topic", ""), 0) < 6 and sum(o["kind"] == it["kind"] and o.get("topic") == it.get("topic") for o in out) < (7 if it["kind"] == "science" else 12):
            per[k] = per.get(k, 0) + 1
            out.append(it)
    return out


def by_topic(items):
    """Science headlines in turn: nature, physics, mathematics, space, AI and so on."""
    piles = {}
    for i in items:
        piles.setdefault(i.get("topic"), []).append(i)
    piles = [piles[k] for k in ("nature", "physics", "math", "space", "ai", "science") if k in piles]
    return [p[n] for n in range(max(map(len, piles), default=0)) for p in piles if n < len(p)]


# ---------------------------------------------------------------- weather

SNOW_CODES = {71, 73, 75, 77, 85, 86}
MET_CODES = (("thunder", 95), ("heavysnow", 75), ("lightsnow", 71), ("snow", 73), ("sleet", 77), ("heavyrain", 65),
             ("lightrain", 61), ("rain", 63), ("fog", 45), ("partlycloudy", 2), ("fair", 1), ("clearsky", 0), ("cloudy", 3))


def weather_main(lat, lon):
    q = (f"latitude={lat}&longitude={lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m"
         "&hourly=temperature_2m,weather_code&timeformat=unixtime&forecast_days=3&timezone=GMT")
    d = json.loads(fetch("https://api.open-meteo.com/v1/forecast?" + q))
    c, h = d["current"], d["hourly"]
    return {"temp": c["temperature_2m"], "feels": c["apparent_temperature"], "code": c["weather_code"],
            "wind": c["wind_speed_10m"], "source": "Open-Meteo",
            "hours": [list(x) for x in zip(h["time"], h["temperature_2m"], h["weather_code"])]}


def weather_backup(lat, lon):
    d = json.loads(fetch(f"https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={lat}&lon={lon}"))
    hours, wind = [], None
    for p in d["properties"]["timeseries"][:60]:
        det = p["data"]["instant"]["details"]
        sym = (p["data"].get("next_1_hours") or p["data"].get("next_6_hours") or {}).get("summary", {}).get("symbol_code", "")
        t = calendar.timegm(time.strptime(p["time"], "%Y-%m-%dT%H:%M:%SZ"))
        hours.append([t, det["air_temperature"], next((c for k, c in MET_CODES if k in sym), 3)])
        wind = det["wind_speed"] * 3.6 if wind is None else wind
    return {"temp": hours[0][1], "feels": None, "code": hours[0][2], "wind": round(wind, 1), "source": "MET Norway",
            "hours": hours}


# ---------------------------------------------------------------- state
DEFAULTS = {"city": {"n": "Prague", "c": "CZ", "a": 50.08, "g": 14.43, "z": "Europe/Prague", "o": 60},
            "interval": 30, "mode": "party", "effects": "auto", "snow": 60, "lang": "en", "tree": "auto", "moments": True, "sound": "voice",
            "screens": {"countdown": True, "tree": True, "map": True, "news": True, "city": True}}


def clean_settings(s):
    """Accept only known, sane values, whatever the page or a hand-edited file says."""
    out = json.loads(json.dumps(DEFAULTS))
    if not isinstance(s, dict):
        return out
    num = lambda v, lo, hi: isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi
    if num(s.get("interval"), 5, 600):
        out["interval"] = int(s["interval"])
    if num(s.get("snow"), 0, 100):
        out["snow"] = int(s["snow"])
    for key, allowed in (("mode", ("party", "detailed")), ("effects", ("auto", "low", "high")), ("tree", ("auto", "3d", "picture")), ("sound", ("off", "ping", "voice")), ("lang", tuple(FEEDS))):
        if s.get(key) in allowed:
            out[key] = s[key]
    if isinstance(s.get("moments"), bool):
        out["moments"] = s["moments"]
    if isinstance(s.get("screens"), dict):
        for k in out["screens"]:
            out["screens"][k] = bool(s["screens"].get(k, True))
        if not any(out["screens"].values()):
            out["screens"]["countdown"] = True
    c = s.get("city")
    if (isinstance(c, dict) and num(c.get("a"), -90, 90) and num(c.get("g"), -180, 180) and num(c.get("o"), -720, 840)
            and all(isinstance(c.get(k), str) and len(c[k]) < 80 for k in ("n", "c", "z"))):
        out["city"] = {k: c[k] for k in ("n", "c", "a", "g", "z", "o")}
    return out


class Hub:
    def __init__(self):
        self.clock = Clock()
        self.settings = clean_settings(load_json("settings.json", None))
        self.news = load_json("news.json", {"items": [], "at": 0})
        self.cities = load_json("cities.json", {"w": {}, "at": 0})
        self.local = load_json("local.json", {"at": 0})
        self.snow = load_json("snow.json", {"p": [], "at": 0})
        self.online = None
        self.wake = {"local": threading.Event(), "news": threading.Event()}
        with open(os.path.join(STATIC, "data", "cities.json"), encoding="utf8") as f:
            self.city_list = json.load(f)
        self.offsets = {c["z"]: c["o"] for c in self.city_list["all"] + self.city_list["major"]}
        with open(os.path.join(STATIC, "data", "messages.json"), encoding="utf8") as f:
            self.messages = json.load(f)
        with open(os.path.join(STATIC, "data", "regions.json"), encoding="utf8") as f:
            self.regions = json.load(f)
        with open(os.path.join(STATIC, "data", "snowgrid.json"), encoding="utf8") as f:
            self.snow_grid = json.load(f)

    # Each job returns True on success; the loop decides when to try again.
    def job_time(self):
        self.online = self.clock.sync()
        return self.online

    def job_news(self):
        def one(feed):
            return parse_feed(fetch(feed[1]), feed[0], *feed[2:])
        feeds = FEEDS[self.settings["lang"]]
        with ThreadPoolExecutor(6) as ex:
            got = [r for r in ex.map(lambda f: attempt(one, f), feeds) if r]
        now, lang = self.clock.now(), self.settings["lang"]
        items = pick_news([i for g in got for i in g], now, lang)
        near = near_regions(self.regions[lang], now)
        jobs = [(n, u.replace("{q}", urllib.parse.quote_plus(r["q"])), "newyear", r) for r in near for n, u in REGION_FEEDS[lang]]
        with ThreadPoolExecutor(5) as ex:
            found = list(ex.map(lambda j: (j[3]["id"], attempt(one, j[:3]) or []), jobs))
        groups = [pick_region([i for rid, g in found if rid == r["id"] for i in g], r, now, lang) for r in near]
        items = merge_news(items, groups)
        if len(items) < 5:
            return False
        if lang != self.settings["lang"]:                      # language changed while we were asking
            return False
        self.news = {"items": items, "at": now, "lang": lang}
        save_json("news.json", self.news)
        log(f"news: {len(items)} headlines from {len(got)}/{len(feeds)} feeds; " + ", ".join(f"{r['name']} {len(g)}" for r, g in zip(near, groups)))
        return True

    def job_cities(self):
        m = self.city_list["major"]
        q = "latitude=" + ",".join(str(c["a"]) for c in m) + "&longitude=" + ",".join(str(c["g"]) for c in m)
        d = json.loads(fetch(f"https://api.open-meteo.com/v1/forecast?{q}&current=temperature_2m,weather_code,wind_speed_10m", 25))
        if len(d) != len(m):
            return False
        self.cities = {"at": self.clock.now(), "w": {c["n"]: [x["current"]["temperature_2m"], x["current"]["weather_code"], x["current"].get("wind_speed_10m")]
                                                       for c, x in zip(m, d)}}
        save_json("cities.json", self.cities)
        return True

    def job_snow(self):
        """Asks a grid of points over the northern land where it is snowing right now."""
        g = self.snow_grid
        q = "latitude=" + ",".join(str(p[0]) for p in g) + "&longitude=" + ",".join(str(p[1]) for p in g)
        d = json.loads(fetch(f"https://api.open-meteo.com/v1/forecast?{q}&current=weather_code", 25))
        if len(d) != len(g):
            return False
        self.snow = {"at": self.clock.now(), "p": [p for p, x in zip(g, d) if x["current"]["weather_code"] in SNOW_CODES]}
        save_json("snow.json", self.snow)
        return True

    def job_local(self):
        c = self.settings["city"]
        for fn in (weather_main, weather_backup):
            w = attempt(fn, c["a"], c["g"])
            if w:
                if c is not self.settings["city"]:      # city changed while we were asking
                    return False
                self.local = {**w, "at": self.clock.now(), "a": c["a"], "g": c["g"]}
                save_json("local.json", self.local)
                return True
        return False

    def loop(self, name, every, retry):
        job, wake = getattr(self, "job_" + name), self.wake.get(name) or threading.Event()
        wait, failed = retry, False
        while True:
            try:
                ok = job()
            except Exception as e:
                ok = False
                if not failed:
                    log(f"{name}: {type(e).__name__}: {e}")
            if ok == failed:        # log changes only, not every retry
                log(f"{name}: {'back' if ok else 'unavailable, using fallback'}")
            failed = not ok
            wait = every if ok else retry
            wake.wait(wait)
            wake.clear()

    def start(self):
        for args in (("time", 300, 20), ("news", 480, 60), ("cities", 3600, 300), ("snow", 9000, 600), ("local", 900, 60)):
            threading.Thread(target=self.loop, args=args, daemon=True).start()

    def state(self, lang=None):
        now, c, lang = self.clock.now(), self.settings["city"], lang if lang in FEEDS else self.settings["lang"]
        news = self.news if self.news["items"] and self.news.get("lang", "en") == lang and now - self.news["at"] < 5 * 86400 else None
        loc = self.local
        fresh = loc.get("a") == c["a"] and loc.get("g") == c["g"] and now - loc["at"] < 36 * 3600
        return {"news": news["items"] if news else self.messages[lang],
                "newsAt": news["at"] if news else None,
                "cities": self.cities["w"] if now - self.cities["at"] < 6 * 3600 else {},
                "snow": self.snow["p"] if now - self.snow["at"] < 5 * 3600 else [],
                "local": loc if fresh else None, "online": self.online, "settings": self.settings}

    def find_city(self, q):
        q = q.strip()[:60]
        if len(q) < 2:
            return []
        plain = q.lower()
        offline = [c for c in self.city_list["all"] if c["n"].lower().startswith(plain)][:8]
        try:
            d = json.loads(fetch("https://geocoding-api.open-meteo.com/v1/search?count=8&language=" + self.settings["lang"] + "&name=" + urllib.parse.quote(q), 5))
            # Known zones use the bundled 2027 offset; for the rest the browser's time zone data decides.
            return [{"n": r["name"], "c": r.get("country_code", ""), "a": round(r["latitude"], 2), "g": round(r["longitude"], 2),
                     "z": r["timezone"], "o": self.offsets.get(r["timezone"]), "r": r.get("admin1", "")} for r in d.get("results", []) if r.get("timezone")] or offline
        except Exception:
            return offline


class Handler(SimpleHTTPRequestHandler):
    hub = None
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".json": "application/json",
                      ".ttf": "font/ttf", ".ogg": "audio/ogg"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=STATIC, **k)

    def reply(self, data, code=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    timeout = 30                 # a phone that falls asleep must not hold a connection forever

    def here(self):
        """True if the request comes from this computer, not from a phone in the network."""
        return self.client_address[0].startswith("127.")

    def local_only(self):
        """Other websites must not reach this server through somebody's browser. They can only come with a name, never with a bare address."""
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        origin = self.headers.get("Origin")
        try:
            known = host == "localhost" or bool(ipaddress.IPv4Address(host))
        except ValueError:
            known = False
        if known and (not origin or urllib.parse.urlsplit(origin).netloc == self.headers["Host"]):
            return True
        self.reply({"error": "forbidden"}, 403)
        return False

    def do_GET(self):
        if not self.local_only():
            return
        url = urllib.parse.urlsplit(self.path)
        if url.path == "/api/time":
            self.reply(self.hub.clock.info())
        elif url.path == "/api/state":
            self.reply(self.hub.state(urllib.parse.parse_qs(url.query).get("lang", [None])[0]))
        elif url.path == "/api/city" and not self.here():
            self.reply([], 403)
        elif url.path == "/api/city":
            self.reply(self.hub.find_city(urllib.parse.parse_qs(url.query).get("q", [""])[0]))
        else:
            super().do_GET()

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            size = 0
        # Read the body even if it will be refused; otherwise the connection breaks before the answer arrives.
        body = self.rfile.read(max(0, min(size, 1_000_000)))
        if not self.local_only():
            return
        if not self.here():                                    # guests may look, only this computer may change things
            return self.reply({"error": "view only"}, 403)
        try:
            if self.path != "/api/settings" or not 0 < size < 10_000:
                raise ValueError
            new = clean_settings(json.loads(body))
        except ValueError:
            return self.reply({"error": "bad request"}, 400)
        old, self.hub.settings = self.hub.settings, new
        save_json("settings.json", new)
        if old["city"] != new["city"]:
            self.hub.wake["local"].set()
        if old["lang"] != new["lang"]:
            self.hub.wake["news"].set()
        self.reply(new)

    def list_directory(self, path):
        self.send_error(404)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


def main():
    global OFFLINE, CACHE
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--port", type=int, default=2027)
    ap.add_argument("--offline", action="store_true", help="test mode: pretend there is no internet")
    ap.add_argument("--cache", default=CACHE, help="folder for saved data and settings")
    ap.add_argument("--antivirus-tls", action="store_true",
                    help="accept certificates re-signed by an antivirus (still verified, less strictly)")
    ap.add_argument("--lan", action="store_true", help="let phones and tablets in the local network watch (view only)")
    a = ap.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")                 # a terminal without Czech or Russian letters must not stop the news
    if a.antivirus_tls:
        TLS.verify_flags &= ~ssl.VERIFY_X509_STRICT
    OFFLINE, CACHE = a.offline, a.cache
    Handler.hub = Hub()
    server = ThreadingHTTPServer(("0.0.0.0" if a.lan else "127.0.0.1", a.port), Handler)
    Handler.hub.start()
    log(f"dashboard on http://localhost:{a.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
