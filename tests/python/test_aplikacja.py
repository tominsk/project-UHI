"""Operacje strony (uhi/aplikacja.py), serwer (uhi/serwer.py) i zgodność plików strony z modelem."""

import base64
import contextlib
import http.client
import io
import json
import re
import threading
import unittest
import zipfile
from xml.etree import ElementTree

from uhi import Model
from uhi.aplikacja import OPERACJE, OPERACJE_BEZ_STANU, ZleZapytanie, dane_stale, udzialy_po_rowno, wykonaj
from uhi.bledy import KOMUNIKATY
from uhi.config import HISTORIA_MIASTA
from uhi.serwer import Serwer, Sesje, utworz_serwer
from wspolne import PROJEKT, TestModelu, model, przez_plik, tury


def skrypt(nazwa):
    return (PROJEKT / "javaScript" / nazwa).read_text(encoding="utf-8")


class Operacje(TestModelu):
    def test_odpowiedz_to_json_ze_stanem_modelu(self):
        m = Model()
        wynik = wykonaj(m, "nowaSymulacja", {"udzialy": {"block": 60, "park": 40}, "ziarno": 5})
        self.assertTrue(wynik["ok"])
        self.assertEqual(m.serializuj_stan(), model(5, {"block": 60, "park": 40}).serializuj_stan())

        stan = json.loads(json.dumps(wynik["stan"], allow_nan=False))
        self.assertEqual(len(stan["miasto"]), 400)
        self.assertEqual(stan["ziarno"], 5)
        self.assertEqual(stan["miasto"][0]["temperatura"], m.miasto[0].temperatura)
        self.assertEqual(stan["statystyki"]["deltaSrednia"], m.statystyki["delta_srednia"])
        self.assertEqual(stan["stanModelu"]["natezenieUhi"], m.stan_modelu()["natezenie_uhi"])
        self.assertEqual(stan["statystykiDzielnic"]["bezDzielnicy"]["liczbaPol"], 400)

    def test_bledna_operacja_nie_zmienia_modelu(self):
        m = model(1)
        przed = przez_plik(m)

        for nazwa, argumenty, klucz in [
            ("teren", {"pola": [0], "typ": "zoo"}, "teren"),
            ("teren", {"pola": [], "typ": "park"}, "brakZaznaczenia"),
            ("teren", {"pola": [400], "typ": "park"}, "poleSpozaSiatki"),
            ("pokrycie", {"pola": [0], "pokrycie": {"park": 50}}, "suma"),
            ("parametry", {"zmiany": {"nieMaTakiego": 1}}, "paramUnknown"),
            ("zmienAnomalie", {"id": 1, "zmiany": {"kolor": 1}}, "anomalyBad"),
            ("dodajAnomalie", {"dni": 3, "wartosc": None}, "anomalyBadValue"),
            ("wysokosc", {"pola": [0], "wysokosc": None}, "fieldHeight"),
            ("wczytaj", {"dane": {"format": "inny"}}, "loadBadFormat"),
            ("ziarno", {"ziarno": -1}, "ziarno"),
        ]:
            wynik = wykonaj(m, nazwa, argumenty)
            self.assertEqual((wynik["ok"], wynik["klucz"]), (False, klucz), nazwa)
            self.assertNotIn("stan", wynik)

        self.assertEqual(przez_plik(m), przed)
        self.assertRaises(ZleZapytanie, wykonaj, m, "__init__", {})
        self.assertRaises(ZleZapytanie, wykonaj, m, "turyDoRaportu", {"ile": 10 ** 9})

    def test_warianty_nie_zmieniaja_modelu_strony(self):
        m = model(1)
        przed = przez_plik(m)
        park = {"nazwa": "Park", "edycje": [{"pokrycie": {"park": 100}}]}
        wynik = wykonaj(m, "warianty", {"obszar": [189, 190], "warianty": [park], "ziarna": [1, 2], "tury": 2})

        self.assertTrue(wynik["ok"])
        self.assertNotIn("stan", wynik)
        self.assertEqual(przez_plik(m), przed)
        self.assertEqual(json.loads(json.dumps(wynik, allow_nan=False))["srednie"].keys(), {"odniesienie", "Park"})
        self.assertEqual(len(wynik["srednie"]["Park"]), 3)          # tury 0–2
        self.assertLess(wynik["podsumowanie"][1]["zmiana_obszaru_C"], 0)

        blad = wykonaj(m, "warianty", {"obszar": [189], "warianty": [park], "ziarna": [1], "tury": 10 ** 6})
        self.assertEqual((blad["ok"], blad["klucz"]), (False, "wariantTury"))

    def test_blad_parametrow_w_pliku_podaje_przyczyne(self):
        m = model(1)
        plik = przez_plik(m)
        plik["parametry"] = {"nieMaTakiego": 1}
        wynik = wykonaj(m, "wczytaj", {"dane": plik})
        self.assertEqual((wynik["klucz"], wynik["przyczyna"]["klucz"]), ("loadBadParams", "paramUnknown"))

    def test_raport_liczy_te_same_tury_co_nastepna_tura(self):
        a, b = model(3), model(3)
        wiersze = wykonaj(a, "turyDoRaportu", {"ile": 5, "odObecnej": True})["wiersze"]
        wiersze += wykonaj(a, "turyDoRaportu", {"ile": 5})["wiersze"]
        tury(b, 9)

        self.assertEqual([w["tura"] for w in wiersze], list(range(10)))
        self.assertEqual(wiersze[-1]["srednia"], b.statystyki["srednia"])
        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

    def test_ziarno_zmienia_pogode_a_nie_mape_z_qgis(self):
        siatka = (PROJEKT / "dane" / "przyklad-qgis" / "siatka.geojson").read_text(encoding="utf-8")
        a, b = Model(), Model()
        a.importuj_z_qgis(siatka, "siatka.geojson", ziarno=3041764025)
        b.importuj_z_qgis(siatka, "siatka.geojson", ziarno=7)
        tury(b, 3)
        mapa = [(p.teren["id"], dict(p.pokrycie), p.wysokosc) for p in b.miasto]

        self.assertTrue(wykonaj(b, "ziarno", {"ziarno": 3041764025})["ok"])
        self.assertEqual([(p.teren["id"], p.pokrycie, p.wysokosc) for p in b.miasto], mapa)
        self.assertIsNotNone(b.georeferencja)

        raporty = [wykonaj(m, "turyDoRaportu", {"ile": 20, "odObecnej": True})["wiersze"] for m in (a, b)]
        self.assertEqual(raporty[0], raporty[1])

    def test_przebieg_ziarna_jak_zwykla_symulacja_i_bez_zmiany_modelu(self):
        m = model(1, data="2026-07-01")
        tury(m, 3)
        m.ustaw_klimat("lowClouds", "noWind")                   # ręczna pogoda nie obowiązuje w serii
        przed = przez_plik(m)
        wiersze = wykonaj(m, "przebiegZiarna", {"ziarno": 7, "dni": 5})["wiersze"]
        self.assertEqual(przez_plik(m), przed)

        wzor = model(1, data="2026-07-01")
        wzor.ustaw_ziarno(7)
        wzor.resetuj_do_tury_zero()
        self.assertEqual(wiersze, wykonaj(wzor, "turyDoRaportu", {"ile": 5, "odObecnej": True})["wiersze"])
        self.assertEqual((wiersze[0]["tura"], wiersze[0]["data"], wiersze[4]["data"]), (0, "2026-07-01", "2026-07-05"))

        losowe = [wykonaj(m, "przebiegZiarna", {"dni": 1})["wiersze"][0]["ziarno"] for _ in range(3)]
        self.assertEqual(len(set(losowe)), 3)

        for dni in (0, 367, 2.5, None):
            self.assertEqual(wykonaj(m, "przebiegZiarna", {"ziarno": 1, "dni": dni})["klucz"], "seriaDni")

        self.assertEqual(wykonaj(m, "przebiegZiarna", {"ziarno": -1, "dni": 1})["klucz"], "ziarno")

    def test_srednia_dzienna_z_ziaren(self):
        m = model(1)
        przebiegi = [wykonaj(m, "przebiegZiarna", {"ziarno": z, "dni": 4})["wiersze"] for z in (1, 2, 3)]
        srednia = wykonaj(m, "sredniaDzienna", {"przebiegi": przebiegi})["wiersze"]

        self.assertEqual([w["tura"] for w in srednia], [0, 1, 2, 3])
        self.assertFalse({"ziarno", "zachmurzenie", "wiatr"} & set(srednia[0]))

        for nr, wiersz in enumerate(srednia):
            self.assertEqual(wiersz["data"], przebiegi[0][nr]["data"])

            for klucz in ("srednia", "deltaSrednia", "przegrzane", "sredniaNocy"):
                self.assertAlmostEqual(wiersz[klucz], sum(p[nr][klucz] for p in przebiegi) / 3, 9)

        self.assertRaises(ZleZapytanie, wykonaj, m, "sredniaDzienna", {"przebiegi": [przebiegi[0], przebiegi[1][:2]]})
        self.assertRaises(ZleZapytanie, wykonaj, m, "sredniaDzienna", {"przebiegi": []})

    def test_skoroszyt_excela(self):
        kolumny = [{"nazwa": n, "format": f} for n, f in
                   [("data", "data"), ("T", "liczba"), ("pola", "calkowita"), ("opis", "tekst")]]
        arkusze = [{"nazwa": "Średnia", "kolumny": kolumny, "wiersze": [["2026-07-01", 21.5, 3, "a < b & \x01c"]]},
                   {"nazwa": "a/b" + "x" * 40, "kolumny": kolumny, "wiersze": [["1850-01-01", -1, None, ""]]},
                   {"nazwa": "a/b" + "x" * 40, "kolumny": kolumny, "wiersze": []}]
        plik = zipfile.ZipFile(io.BytesIO(base64.b64decode(wykonaj(Model(), "skoroszyt", {"arkusze": arkusze})["plik"])))
        drzewa = {n: ElementTree.fromstring(plik.read(n)) for n in plik.namelist()}      # każdy plik to poprawny XML
        ns = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}

        nazwy = [a.get("name") for a in drzewa["xl/workbook.xml"].iterfind(".//x:sheet", ns)]
        self.assertEqual(nazwy[0], "Średnia")
        self.assertEqual(len(set(nazwy)), 3)
        self.assertTrue(all(len(n) <= 31 and "/" not in n for n in nazwy))

        def wiersz(nr_arkusza, nr):
            komorki = drzewa[f"xl/worksheets/sheet{nr_arkusza}.xml"].iterfind(f".//x:row[@r='{nr}']/x:c", ns)
            return {k.get("r"): "".join(k.itertext()) for k in komorki}

        self.assertEqual(wiersz(1, 1), {"A1": "data", "B1": "T", "C1": "pola", "D1": "opis"})
        self.assertEqual(wiersz(1, 2), {"A2": "46204", "B2": "21.5", "C2": "3", "D2": "a < b & c"})     # 46204 = 2026-07-01
        self.assertEqual(wiersz(2, 2), {"A2": "1850-01-01", "B2": "-1", "D2": ""})
        self.assertRaises(ZleZapytanie, wykonaj, Model(), "skoroszyt", {"arkusze": []})

    def test_zapis_i_odczyt(self):
        a, b = model(8), Model()
        tury(a, 3)
        dane = json.loads(json.dumps(wykonaj(a, "zapisz", {})["dane"]))
        self.assertEqual(wykonaj(b, "wczytaj", {"dane": dane})["naprawione"], 0)
        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

    def test_po_wczytaniu_temperatur_nie_ma_rozruchu(self):
        m = model(8)
        plik = przez_plik(m)
        rozruch = m.iteracje_rozruchu
        self.assertGreater(rozruch, 0)

        self.assertFalse(wykonaj(m, "wczytaj", {"dane": {"format": "inny"}})["ok"])
        self.assertEqual(m.iteracje_rozruchu, rozruch)               # błędny plik niczego nie zmienia

        stan = wykonaj(m, "wczytaj", {"dane": plik})["stan"]
        self.assertEqual(stan["stanModelu"]["iteracjeRozruchu"], 0)

        for pole in plik["miasto"]:                                  # bez temperatur: rozruch
            pole["temperatura"] = None

        stan = wykonaj(m, "wczytaj", {"dane": plik})["stan"]
        self.assertEqual(stan["stanModelu"]["iteracjeRozruchu"], rozruch)

    def test_nazwy_dzielnic_gotowego_miasta_w_jezyku_strony(self):
        pl, en = Model(), Model()
        wykonaj(pl, "gotoweMiasto", {"id": "stareMiasto", "jezyk": "pl"})
        wykonaj(en, "gotoweMiasto", {"id": "stareMiasto", "jezyk": "en"})
        self.assertNotEqual([d.nazwa for d in pl.dzielnice], [d.nazwa for d in en.dzielnice])

    def test_udzialy_po_rowno_sumuja_sie_do_100(self):
        for n in range(1, 30):
            self.assertAlmostEqual(sum(udzialy_po_rowno([str(i) for i in range(n)]).values()), 100, 9)

        self.assertTrue(wykonaj(Model(), "podgladUdzialow", {"udzialy": dane_stale()["udzialyPoRowno"]})["ok"])


class SerwerHttp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.serwer = Serwer(0)
        threading.Thread(target=cls.serwer.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.serwer.shutdown()
        cls.serwer.server_close()

    def zapytaj(self, metoda, sciezka, dane=None, sesja="test-sesja", **naglowki):
        polaczenie = http.client.HTTPConnection("127.0.0.1", self.serwer.server_address[1], timeout=20)
        naglowki = {klucz.replace("_", "-"): v for klucz, v in naglowki.items()}

        if sesja:
            naglowki["X-Sesja"] = sesja

        try:
            polaczenie.request(metoda, sciezka, None if dane is None else json.dumps(dane), naglowki)
            odpowiedz = polaczenie.getresponse()
            return odpowiedz.status, odpowiedz.read().decode("utf-8")
        finally:
            polaczenie.close()

    def api(self, operacja, sesja="test-sesja", **argumenty):
        kod, tresc = self.zapytaj("POST", "/api/" + operacja, argumenty, sesja)
        return kod, json.loads(tresc)

    def test_wysyla_wszystkie_pliki_strony(self):
        kod, strona = self.zapytaj("GET", "/")
        self.assertEqual(kod, 200)
        pliki = re.findall(r'<script src="([^"]+)"', strona) + re.findall(r'href="([^"]+\.css)"', strona)
        self.assertIn("dane.js", pliki)

        for plik in pliki:
            self.assertEqual(self.zapytaj("GET", "/" + plik)[0], 200, plik)

    def test_nie_wysyla_innych_plikow(self):
        for sciezka in ["/miasto.json", "/uhi/model.py", "/.git/config", "/javaScript/../uhi/model.py",
                        "/javaScript/..%2f..%2fmiasto.json", "/javaScript/", "//etc/passwd"]:
            self.assertEqual(self.zapytaj("GET", sciezka)[0], 404, sciezka)

    def test_karty_maja_osobne_modele(self):
        self.api("nowaSymulacja", "karta-aaaa", ziarno=1)
        self.api("nowaSymulacja", "karta-bbbb", ziarno=2)
        self.api("nastepnaTura", "karta-aaaa")
        a, b = self.api("stan", "karta-aaaa")[1]["stan"], self.api("stan", "karta-bbbb")[1]["stan"]
        self.assertEqual([(s["ziarno"], s["tura"]) for s in (a, b)], [(1, 1), (2, 0)])

    def test_nieznana_sesja_i_bledne_zapytania(self):
        self.assertEqual(self.api("nastepnaTura", "nie-ma-takiej")[1]["klucz"], "serwerSesja")
        self.api("nowaSymulacja")

        with contextlib.redirect_stderr(io.StringIO()):      # serwer opisuje błędy w konsoli
            for operacja, argumenty in [("cos", {}), ("teren", {}), ("teren", {"pola": 5, "typ": "park"})]:
                self.assertEqual(self.api(operacja, **argumenty)[0], 400, operacja)

        self.assertEqual(self.zapytaj("POST", "/api/stan", {}, sesja=None)[0], 400)
        self.assertEqual(self.api("stan")[0], 200)

    def test_odrzuca_zapytania_innych_stron(self):
        self.assertEqual(self.zapytaj("POST", "/api/nowaSymulacja", {}, Origin="http://example.com")[0], 403)
        self.assertEqual(self.zapytaj("GET", "/", Host="example.com")[0], 403)

    def test_zajety_port_daje_nastepny(self):
        with utworz_serwer() as a, utworz_serwer() as b:
            self.assertNotEqual(a.server_address, b.server_address)

    def test_najdawniej_uzywana_sesja_jest_zapominana(self):
        sesje = Sesje(maks=2)
        sesje.daj("a", utworz=True)
        sesje.daj("b", utworz=True)
        sesje.daj("a")
        sesje.daj("c", utworz=True)
        self.assertIsNone(sesje.daj("b"))
        self.assertIsNotNone(sesje.daj("a"))


class PlikiStrony(unittest.TestCase):
    """Strona zna operacje, błędy, parametry i teksty, których potrzebuje."""

    def tlumaczenia(self, klucz):
        """Teksty pl i en pod kluczem pierwszego poziomu."""
        return re.findall(rf'^ {{8}}{re.escape(klucz)}: "((?:[^"\\]|\\.)*)"', skrypt("translations.js"), re.M)

    def test_strona_wywoluje_tylko_istniejace_operacje(self):
        uzyte = set()

        for plik in (PROJEKT / "javaScript").glob("*.js"):
            uzyte |= set(re.findall(r'zapytaj\("(\w+)"', plik.read_text(encoding="utf-8")))

        self.assertGreater(len(uzyte), 15)
        self.assertEqual(uzyte - set(OPERACJE) - set(OPERACJE_BEZ_STANU), set())

    def test_bledy_pokazywane_na_stronie_maja_tlumaczenia(self):
        for klucz, wzor in KOMUNIKATY.items():
            if re.match(r"(param|load|import|anomaly|field|wariant|seria)[A-Z]", klucz):
                teksty = self.tlumaczenia(klucz)
                self.assertEqual(len(teksty), 2, klucz)
                pola = set(re.findall(r"(?<!\{)\{(\w+)\}", wzor))

                for tekst in teksty:
                    self.assertEqual(set(re.findall(r"\{(\w+)\}", tekst)), pola, klucz)

    def test_wykresy_miasta_korzystaja_z_kluczy_historii(self):
        klucze = re.findall(r'(?:mean|day|night): "(\w+)"', skrypt("charts.js"))
        self.assertEqual(sorted(klucze), sorted(HISTORIA_MIASTA))

    def test_napisy_z_html_maja_tlumaczenia(self):
        html = (PROJEKT / "index.html").read_text(encoding="utf-8")

        for klucz in set(re.findall(r'data-i18n(?:-title)?="([^"]+)"', html)):
            self.assertEqual(len(self.tlumaczenia(klucz)), 2, klucz)

    def test_napisy_zakladki_eksperckiej_maja_tlumaczenia(self):
        klucze = set(re.findall(r'"((?:expert|tip)[A-Z]\w+)"', skrypt("ekspercki.js")))
        self.assertGreater(len(klucze), 25)

        for klucz in klucze:
            self.assertEqual(len(self.tlumaczenia(klucz)), 2, klucz)

    def test_skala_kolorow_taka_jak_we_wtyczce_qgis(self):
        """Wtyczka (qgis/symulator_uhi/typy.py) ma własną kopię skali, bo działa bez reszty projektu."""
        typy = {}
        exec((PROJEKT / "qgis" / "symulator_uhi" / "typy.py").read_text(encoding="utf-8"), typy)
        skala = [(float(do.replace("Infinity", "inf")), kolor) for do, kolor in
                 re.findall(r'do: (-?[\d.]+|Infinity),\s*kolor: "(#\w+)"', skrypt("config.js"))]

        self.assertEqual(len(skala), 9)
        self.assertEqual(skala, [(float("inf") if do is None else do, kolor) for do, kolor in typy["SKALA_DELTA_T"]])


if __name__ == "__main__":
    unittest.main()
