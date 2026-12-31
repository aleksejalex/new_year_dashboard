"""Builds static/data/map.json and cities.json (already committed; only needed to regenerate).

usage: python build_map.py <folder with Natural Earth geojson> <output folder>
needs: pip install tzdata timezonefinder shapely
Every polygon gets the IANA zone found inside it, then the UTC offset valid on 1 Jan 2027.
"""
import json, sys
from datetime import datetime
from zoneinfo import ZoneInfo
from shapely.geometry import shape
from timezonefinder import TimezoneFinder

src, out = sys.argv[1], sys.argv[2]
tf = TimezoneFinder()
SPLIT = {"US", "CA", "AU", "BR", "RU", "ID"}   # countries drawn per state


def load(name):
    with open(f"{src}/{name}.geojson", encoding="utf8") as f:
        return json.load(f)["features"]


def offset(zone):
    return int(datetime(2027, 1, 1, tzinfo=ZoneInfo(zone)).utcoffset().total_seconds() // 60)


def polys(geom):
    g = shape(geom)
    return list(g.geoms) if g.geom_type == "MultiPolygon" else [g]


shapes = []
feats = [f for f in load("ne_50m_admin_0_countries")
         if f["properties"]["ISO_A2_EH"] not in SPLIT and f["properties"]["NAME"] != "Antarctica"]
feats += [f for f in load("ne_50m_admin_1_states_provinces") if f["properties"]["iso_a2"] in SPLIT]
for f in feats:
    for p in polys(f["geometry"]):
        pt = p.representative_point()
        zone = tf.timezone_at(lng=pt.x, lat=pt.y)
        # Simplify little: neighbours are simplified separately and must still meet.
        s = p.simplify(0.04)
        if s.is_empty or s.geom_type != "Polygon":
            s = p
        rings = [[round(v * 50) for xy in r.coords for v in xy] for r in [s.exterior, *s.interiors]]
        shapes.append({"o": offset(zone), "r": rings})

CURATED = """Washington|38.9|-77.04|US|America/New_York
Kiritimati|1.87|-157.4|KI|Pacific/Kiritimati
Apia|-13.83|-171.77|WS|Pacific/Apia
Nuku‘alofa|-21.14|-175.2|TO|Pacific/Tongatapu
Chatham Islands|-43.95|-176.55|NZ|Pacific/Chatham
Eucla|-31.68|128.88|AU|Australia/Eucla
Lord Howe Island|-31.55|159.08|AU|Australia/Lord_Howe
Norfolk Island|-29.04|167.95|NF|Pacific/Norfolk
Pago Pago|-14.28|-170.7|AS|Pacific/Pago_Pago
Marquesas Islands|-8.91|-140.1|PF|Pacific/Marquesas
Gambier Islands|-23.12|-134.97|PF|Pacific/Gambier
Papeete|-17.53|-149.57|PF|Pacific/Tahiti
Honolulu|21.31|-157.86|US|Pacific/Honolulu
Fernando de Noronha|-3.85|-32.42|BR|America/Noronha
Ponta Delgada|37.74|-25.67|PT|Atlantic/Azores
Praia|14.92|-23.51|CV|Atlantic/Cape_Verde
Nuuk|64.18|-51.74|GL|America/Nuuk
St. John's|47.56|-52.71|CA|America/St_Johns
Petropavlovsk|53.02|158.65|RU|Asia/Kamchatka
Suva|-18.14|178.44|FJ|Pacific/Fiji
Nouméa|-22.27|166.45|NC|Pacific/Noumea
Honiara|-9.43|159.95|SB|Pacific/Guadalcanal"""
WANT = """Auckland Wellington Sydney Melbourne Brisbane Perth Adelaide Darwin Tokyo Sapporo Seoul Vladivostok Yakutsk
Beijing Shanghai|Hong Kong|Taipei Singapore Manila Harbin Irkutsk Ulaanbaatar Bangkok Jakarta Hanoi Novosibirsk
Yangon|Dhaka Kathmandu|New Delhi|Mumbai Kolkata Colombo Almaty Tashkent Karachi Yekaterinburg Kabul Dubai Tbilisi
Samara Tehran Moscow|St. Petersburg|Istanbul Nairobi Riyadh Baghdad Kyiv Helsinki Athens Cairo Bucharest
Johannesburg|Cape Town|Jerusalem Riga Tallinn Vilnius Prague Paris Berlin Vienna Rome Madrid Warsaw Stockholm Oslo
Budapest Zürich Amsterdam Brussels København Lagos Tromsø Bratislava Brno London Lisbon Dublin Reykjavík Dakar Casablanca Accra
Rio de Janeiro|São Paulo|Buenos Aires|Montevideo Santiago Halifax Caracas|La Paz|Manaus Bogota Lima Havana
New York|Toronto Montréal|Miami Boston Chicago|Mexico City|Winnipeg Houston Denver Calgary
Phoenix|Los Angeles|Vancouver Seattle|San Francisco|Anchorage Fairbanks"""
places = [f["properties"] for f in load("ne_10m_populated_places_simple")]
places.sort(key=lambda p: -p["pop_max"])


def city(name, lat, lon, cc, zone):
    return {"n": name, "a": round(lat, 2), "g": round(lon, 2), "c": cc, "z": zone, "o": offset(zone)}


def zone_of(p):
    return tf.timezone_at(lng=p["longitude"], lat=p["latitude"])


major = []
for line in CURATED.splitlines():
    n, a, g, c, z = line.split("|")
    major.append(city(n, float(a), float(g), c, z))
names = []
known = {p["name"] for p in places}
for line in WANT.splitlines():
    for part in line.split("|"):
        part = part.strip()
        names += [part] if part in known else part.split()
missing = []
for n in names:
    p = next((p for p in places if p["name"] == n or p["nameascii"] == n), None)
    if p is None:
        missing.append(n)
    else:
        major.append(city({"København": "Copenhagen", "Bogota": "Bogotá"}.get(n, n), p["latitude"], p["longitude"], p["iso_a2"], zone_of(p)))
rest = [city(p["name"], p["latitude"], p["longitude"], p["iso_a2"], zone_of(p))
        for p in places if p["pop_max"] > 250000 or p["adm0cap"]]
dump = dict(ensure_ascii=False, separators=(",", ":"))
json.dump({"shapes": shapes}, open(f"{out}/map.json", "w", encoding="utf8"), **dump)
json.dump({"major": major, "all": rest}, open(f"{out}/cities.json", "w", encoding="utf8"), **dump)
offs = sorted({s["o"] for s in shapes})
print(len(shapes), "shapes;", len(major), "major;", len(rest), "all; missing", missing)
print("map offsets", offs)
print("offsets without a major city", sorted(set(offs) - {c["o"] for c in major}))
