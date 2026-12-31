"""Run with: python -m unittest discover tests"""
import json, os, socket, struct, sys, tempfile, threading, time, unittest, urllib.error, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import server as s

RSS = """<rss><channel><item><title>{}</title><pubDate>Thu, 31 Dec 2026 08:00:00 GMT</pubDate></item></channel></rss>"""


def item(title, kind="good", source="x", age=0):
    return {"title": title, "kind": kind, "source": source, "time": 1000000 - age * 86400, "link": "https://www.bbc.com/x", "home": "www.bbc.com"}


class News(unittest.TestCase):
    def titles(self, *items):
        return [i["title"] for i in s.pick_news(list(items), 1000000)]

    def test_grim_news_is_dropped(self):
        for t in ("Three killed as celebrations turn violent in city", "Police outline safety plan for New Year fireworks",
                  "War overshadows New Year celebrations this winter", "Storms cancel the fireworks show downtown tonight"):
            self.assertEqual(self.titles(item(t), item(t, "newyear")), [], t)

    def test_happy_news_stays(self):
        for t in ("Sydney welcomes 2027 with record fireworks show", "Volunteers restore a coral reef in just two years",
                  "Warm welcome for the first baby penguin at the zoo"):
            self.assertEqual(self.titles(item(t)), [t])

    def test_new_year_search_needs_topic_and_joy(self):
        self.assertEqual(self.titles(item("Council meets to celebrate the new library", "newyear")), [])
        self.assertEqual(self.titles(item("New Year brings changes to parking rules", "newyear")), [])

    def test_no_illness_and_no_sport(self):
        for t in ("New pill doubles survival in pancreatic cancer trial", "Spain won the World Cup after a beautiful final match",
                  "Discarded strawberry leaves could help fight Parkinson's", "Kane Williamson celebrates with cricket fans in Auckland"):
            self.assertEqual(self.titles(item(t), item(t, "science"), item(t, "newyear")), [], t)

    def test_science_words_are_not_grim(self):
        for t in ("Spacecraft explores the closest planet to the Sun", "A new collider could reveal hidden particles soon"):
            self.assertEqual(self.titles(item(t, "science")), [t])

    def test_science_leads_the_mix(self):
        world = [item(f"g{i}") for i in range(9)] + [{**item(f"s{i}", "science"), "topic": "math" if i % 2 else "nature"} for i in range(9)]
        got = [i["title"][0] for i in s.merge_news(world, [])]
        self.assertGreater(got[:6].count("s"), got[:6].count("g"))
        self.assertEqual(len(got), 18)

    def test_repeats_and_old_news(self):
        a = "Sydney welcomes 2027 with record fireworks show"
        self.assertEqual(len(self.titles(item(a), item(a + " tonight", source="y"))), 1)
        self.assertEqual(self.titles(item(a, age=30)), [])

    def test_feed_parsing(self):
        got = s.parse_feed(RSS.format("Tom &amp;amp; Ann  plant trees").encode(), "Src", "good")
        self.assertEqual(got[0]["title"], "Tom & Ann plant trees")
        with self.assertRaises(Exception):
            s.parse_feed(b"<html>not a feed", "Src", "good")
        with self.assertRaises(ValueError):
            s.parse_feed(b'<!DOCTYPE r [<!ENTITY a "b">]><rss/>', "Src", "good")


class Regions(unittest.TestCase):
    REG = json.load(open(os.path.join(s.STATIC, "data", "regions.json"), encoding="utf8"))["en"]

    def region(self, rid):
        return next(r for r in self.REG if r["id"] == rid)

    def pick(self, title, rid="jp", home="www.bbc.com", after=600, **k):
        r = self.region(rid)
        now = s.midnight(r) + after
        it = {"title": title, "kind": "newyear", "source": "BBC", "time": now - 60, "link": "https://www.bbc.com/x", "home": home, **k}
        return s.pick_region([it], r, now)

    def test_only_trusted_newsrooms(self):
        t = "Tokyo rings in the New Year with temple bells"
        self.assertEqual(len(self.pick(t)), 1)
        self.assertEqual(self.pick(t, home="aroundprague.example"), [])
        self.assertEqual(self.pick(t, home="notbbc.com"), [])
        self.assertEqual(self.pick(t, link=""), [])

    def test_place_topic_and_tone(self):
        self.assertEqual(self.pick("London rings in the New Year with a big show"), [])          # not about Japan
        self.assertEqual(self.pick("Japan opens a new museum of modern art in Tokyo"), [])       # not about New Year
        self.assertEqual(self.pick("Ukraine hit by missile attack before New Year", "ua"), [])
        self.assertEqual(len(self.pick("Kyiv families light candles to welcome the New Year in Ukraine", "ua")), 1)
        self.assertEqual(len(self.pick("Moscow welcomes the New Year with lights on Red Square", "ru")), 1)

    def test_reports_from_after_midnight_come_first(self):
        r = self.region("jp"); at = s.midnight(r)
        base = {"kind": "newyear", "source": "BBC", "link": "https://www.bbc.com/x", "home": "bbc.com"}
        got = s.pick_region([{**base, "title": "Japan gets ready for happy joyful New Year celebration party", "time": at - 7200},
                             {**base, "title": "Tokyo has crossed into 2027 under clear skies", "time": at + 300}], r, at + 900)
        self.assertEqual([g["title"][:5] for g in got], ["Tokyo", "Japan"])

    def test_news_follows_midnight(self):
        ids = lambda t: [r["id"] for r in s.near_regions(self.REG, t)]
        jp, cz, hi = (s.midnight(self.region(x)) for x in ("jp", "cz", "hi"))
        self.assertEqual(ids(jp - 86400)[0], "pacific")
        self.assertIn(ids(jp + 60)[0], ("jp", "kr"))
        self.assertIn("cn", ids(jp + 60))
        self.assertIn("cz", ids(cz + 60)); self.assertIn("ua", ids(cz + 60)); self.assertIn("uk", ids(cz + 60))
        self.assertEqual(ids(hi + 60)[0], "hi")
        self.assertTrue(ids(hi + 5 * 86400))

    def test_bing_links_are_unpacked(self):
        raw = ("<rss><channel><item><title>Tokyo welcomes 2027</title><link>http://www.bing.com/news/apiclick.aspx?a=1&amp;url=https%3a%2f%2fjapantoday.com%2fx</link>"
               "</item><item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>").encode()
        a, b = s.parse_feed(raw, "Bing", "newyear")
        self.assertEqual((a["link"], a["home"]), ("https://japantoday.com/x", "japantoday.com"))
        self.assertEqual(b["link"], "")


class Languages(unittest.TestCase):
    """Every language must be complete: a gap would show up in the middle of the party."""
    LANGS = tuple(s.FEEDS)

    def data(self, name):
        return json.load(open(os.path.join(s.STATIC, "data", name), encoding="utf8"))

    def test_data_is_complete(self):
        stories, regions, moments = self.data("achievements.json"), self.data("regions.json"), self.data("moments.json")
        cities = {c["n"] for c in self.data("cities.json")["major"]}
        self.assertGreaterEqual(len(stories["en"]), 30)
        for lang in self.LANGS:
            self.assertIn(lang, s.RULES), self.assertIn(lang, s.REGION_FEEDS)
            self.assertEqual([x["url"] for x in stories[lang]], [x["url"] for x in stories["en"]])
            self.assertTrue(all(x[k] for x in stories[lang] for k in ("big", "title", "text", "when", "src", "url")))
            self.assertEqual([r["id"] for r in regions[lang]], [r["id"] for r in regions["en"]])
            self.assertEqual(len(self.data("messages.json")[lang]), len(self.data("messages.json")["en"]))
            clips = {f[:-4] for f in os.listdir(os.path.join(s.STATIC, "voice", lang))}
            self.assertEqual(clips, {"z" + o for o in moments} | {f"n{i}" for i in range(1, 11)} | {"hour", "ten", "minute", "happy"})
        self.assertEqual(set(self.data("places.json")["ru"]), cities)

    def test_filters(self):
        now = 1000000
        for lang, good, bad in (("cs", "Vědci poprvé objevili nový druh motýla v Beskydech", ("Nová léčba rakoviny pomáhá pacientům v Brně", "Hokejisté oslavili krásné vítězství v Pardubicích", "Policie vyšetřuje tragickou nehodu u Olomouce")),
                                ("ru", "Физики впервые увидели редкий распад частицы", ("Новое лекарство помогло пациентам с раком лёгких", "Хоккеисты отпраздновали красивую победу", "При взрыве в доме погибли три человека"))):
            pick = lambda t: s.pick_news([{**item(t, "science"), "topic": "science"}], now, lang)
            self.assertEqual(len(pick(good)), 1, good)
            for t in bad:
                self.assertEqual(pick(t), [], t)


class Settings(unittest.TestCase):
    def test_garbage_gives_defaults(self):
        for bad in (None, [], "x", {"interval": "30"}, {"interval": True}, {"interval": -1}, {"city": {"n": "X"}}, {"mode": 5}, {"lang": "zz"}, {"screens": 1}):
            self.assertEqual(s.clean_settings(bad), s.DEFAULTS, bad)

    def test_never_all_screens_off(self):
        self.assertTrue(s.clean_settings({"screens": {k: False for k in s.DEFAULTS["screens"]}})["screens"]["countdown"])

    def test_good_values_kept(self):
        self.assertEqual(s.clean_settings({"interval": 60, "mode": "detailed"})["interval"], 60)


class Clock(unittest.TestCase):
    def tearDown(self):
        s.ntp_time, s.http_time = self.real

    def setUp(self):
        self.real = s.ntp_time, s.http_time

    def test_lying_server_is_ignored(self):
        true = time.time() - s.steady()
        rep = dict(zip(s.NTP_SERVERS, [(true, .05), (true + .01, .02), (true + 3600, .001), (true - .01, .2), (true, .1)]))
        s.ntp_time = lambda h: rep[h]
        c = s.Clock()
        self.assertTrue(c.sync())
        self.assertAlmostEqual(c.now(), time.time(), delta=.1)
        self.assertEqual(c.source, "ntp")

    def test_fallbacks(self):
        def broken(h):
            raise OSError
        s.ntp_time = broken
        true = time.time() - s.steady()
        s.http_time = lambda h: (true, .1)
        c = s.Clock()
        self.assertTrue(c.sync())
        self.assertEqual(c.source, "http")
        s.http_time = broken
        self.assertFalse(c.sync())                      # connection lost: keeps running on the last good time
        self.assertAlmostEqual(c.now(), time.time(), delta=.1)
        c = s.Clock()
        self.assertFalse(c.sync())
        self.assertEqual(c.info()["source"], "local")

    def test_ntp_packet(self):
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as srv:
            srv.bind(("127.0.0.1", 0))
            port = srv.getsockname()[1]

            def answer():
                _, who = srv.recvfrom(100)
                t = time.time() + 100 + 2208988800
                stamp = struct.pack("!II", int(t), int(t % 1 * 2**32))
                srv.sendto(bytes([0x24, 1]) + 30 * b"\0" + stamp + stamp, who)
            threading.Thread(target=answer, daemon=True).start()
            sock = socket.socket
            class Redirect(sock):
                def connect(self, addr):
                    super().connect(("127.0.0.1", port))
            s.socket.socket = Redirect
            try:
                off, _ = s.ntp_time("x")
            finally:
                s.socket.socket = sock
            self.assertAlmostEqual(off + s.steady(), time.time() + 100, delta=.1)


class Offline(unittest.TestCase):
    """The whole server with no internet and damaged saved files."""
    @classmethod
    def setUpClass(cls):
        cls.old = s.OFFLINE, s.CACHE
        s.OFFLINE, s.CACHE = True, tempfile.mkdtemp()
        for n in ("news", "cities", "local", "settings"):
            with open(os.path.join(s.CACHE, n + ".json"), "w") as f:
                f.write('{"items": [')
        s.Handler.hub = s.Hub()
        cls.srv = s.ThreadingHTTPServer(("127.0.0.1", 0), s.Handler)
        cls.url = f"http://127.0.0.1:{cls.srv.server_port}"
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        s.OFFLINE, s.CACHE = cls.old

    def call(self, path, data=None, **headers):
        req = urllib.request.Request(self.url + path, data, headers)
        with urllib.request.urlopen(req, timeout=5) as r:
            return json.loads(r.read())

    def test_everything_answers(self):
        st = self.call("/api/state")
        self.assertGreaterEqual(len(st["news"]), 5)
        self.assertIsNone(st["local"])
        self.assertAlmostEqual(self.call("/api/time")["now"] / 1000, time.time(), delta=1)
        self.assertEqual(self.call("/api/city?q=prag")[0]["n"], "Prague")

    def test_settings_survive_restart(self):
        self.call("/api/settings", json.dumps({"interval": 60}).encode())
        self.assertEqual(s.Hub().settings["interval"], 60)

    def test_guests_may_only_look(self):
        here = s.Handler.here
        s.Handler.here = lambda self: False                    # as if the request came from a phone
        try:
            host = {"Host": "192.168.1.5:2027"}
            before = s.Handler.hub.settings
            self.assertEqual(self.call("/api/state?lang=cs", **host)["news"][0]["kind"], "fact")
            self.assertNotEqual(self.call("/api/state?lang=cs", **host)["news"], self.call("/api/state?lang=ru", **host)["news"])
            for path, data in (("/api/settings", b'{"interval": 10}'), ("/api/city?q=prag", None)):
                with self.assertRaises(urllib.error.HTTPError) as e:
                    self.call(path, data, **host)
                self.assertEqual(e.exception.code, 403)
            self.assertIs(s.Handler.hub.settings, before)
        finally:
            s.Handler.here = here

    def test_nothing_outside_the_page_is_served(self):
        for path in ("/data/", "/../server.py", "/..%2fserver.py", "/../cache/settings.json"):
            with self.assertRaises(urllib.error.HTTPError) as e:
                self.call(path)
            self.assertEqual(e.exception.code, 404, path)
        try:                                                   # Windows ends at the start page, Linux at "not found"
            with urllib.request.urlopen(self.url + "/..%5cserver.py", timeout=5) as r:
                self.assertNotIn(b"argparse", r.read())
        except urllib.error.HTTPError as e:
            self.assertEqual(e.code, 404)

    def test_qr_code(self):
        import qr
        m = qr.matrix("http://192.168.1.5:2027")
        self.assertEqual(len(m), 25)
        self.assertTrue(all(isinstance(x, bool) for r in m for x in r))

    def test_other_sites_are_refused(self):
        for h in ({"Host": "evil.example"}, {"Origin": "https://evil.example"}):
            with self.assertRaises(urllib.error.HTTPError) as e:
                self.call("/api/settings", b"{}", **h)
            self.assertEqual(e.exception.code, 403)
        for bad in (b"nope", b"x" * 20000):
            with self.assertRaises(urllib.error.HTTPError):
                self.call("/api/settings", bad)


if __name__ == "__main__":
    unittest.main()
