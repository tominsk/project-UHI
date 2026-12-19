"""Serie symulacji ze scenariuszy JSON."""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from uhi.serie import BladScenariusza, do_csv, main, symuluj, wczytaj_scenariusz

from wspolne import PROJEKT, TestModelu, model, przez_plik, scenariusz, tury


class Serie(TestModelu):
    def assertBladScenariusza(self, tekst, s):
        with self.assertRaisesRegex(BladScenariusza, tekst):
            symuluj(s, 1)

    def test_powtarzalnosc(self):
        s = scenariusz("przyklad-B-park.json", tury=10)
        a, b = symuluj(s, 3), symuluj(s, 3)
        self.assertEqual((do_csv(a["przebieg"]), do_csv(a["pola"])), (do_csv(b["przebieg"]), do_csv(b["pola"])))

    def test_a_i_b_ta_sama_pogoda_park_chlodzi(self):
        a = symuluj(scenariusz("przyklad-A-bez-parku.json", tury=15), 2)["przebieg"]
        b = symuluj(scenariusz("przyklad-B-park.json", tury=15), 2)["przebieg"]

        for x, y in zip(a, b):
            self.assertEqual((x["zachmurzenie"], x["wiatr"]), (y["zachmurzenie"], y["wiatr"]))
            self.assertLess(y["srednia_C"], x["srednia_C"])
            self.assertAlmostEqual(x["deltaT_C"], x["srednia_C"] - x["odniesienie_C"], delta=1e-9)

    def test_tura_0_to_stan_ustalony_po_edycjach(self):
        for p in symuluj(scenariusz("przyklad-B-park.json", tury=0), 1)["pola"]:
            self.assertAlmostEqual(p["temperatura_C"], p["docelowa_C"], delta=0.001)

    def test_csv(self):
        self.assertEqual(do_csv([{"a": 1.5, "b": "x"}], True), "a;b\r\n1,5000;x\r\n")
        self.assertEqual(do_csv([{"a": 2.0, "b": 'x,"y"'}]), 'a,b\r\n2,"x,""y"""\r\n')
        self.assertEqual(do_csv([]), "")

    def test_srodki_pol_w_metrach(self):
        pola = symuluj(scenariusz("przyklad-A-bez-parku.json", tury=0), 1)["pola"]
        self.assertEqual([(pola[i]["x_m"], pola[i]["y_m"]) for i in (0, 19, 399)], [(50, 1950), (1950, 1950), (1950, 50)])

    def test_siatka_qgis(self):
        wynik = symuluj(scenariusz("przyklad-C-qgis.json", tury=5), 1)
        self.assertEqual((len(wynik["przebieg"]), len(wynik["pola"])), (6, 400))
        self.assertEqual((wynik["pola"][0]["x_uklad"], wynik["pola"][0]["y_uklad"]), (636050, 487950))

    def test_materialy(self):
        s = scenariusz("przyklad-D-chlodne-dachy.json", tury=2)
        bez, d = symuluj({**s, "edycje": []}, 1), symuluj(s, 1)
        self.assertLess(d["przebieg"][-1]["srednia_C"], bez["przebieg"][-1]["srednia_C"])
        self.assertTrue(any(p["dach"] == "coolRoof" and p["wplyw_materialow_C"] < 0 for p in d["pola"]))
        self.assertBladScenariusza("coolRoof", {**s, "edycje": [{"pola": [0], "materialy": {"dach": "zloto"}}]})

    def test_parametry(self):
        s = scenariusz("przyklad-A-bez-parku.json", tury=3)
        a, b = symuluj(s, 1), symuluj({**s, "parametry": {"teren.block.lato": 2.5}}, 1)
        self.assertEqual((a["parametry"], b["parametry"]), ({}, {"teren.block.lato": 2.5}))
        self.assertGreater(b["przebieg"][-1]["deltaT_C"], a["przebieg"][-1]["deltaT_C"])
        self.assertBladScenariusza("paramUnstable", {**s, "parametry": {"wymiana.dyfuzja": 0.5}})

    def test_gotowe_miasto_data_i_anomalie_scenariusza(self):
        s = scenariusz("przyklad-E-betonowe.json", tury=8)
        z_fala = symuluj(s, 1)["przebieg"]
        self.assertEqual((z_fala[0]["data"], z_fala[7]["anomalia_C"]), ("2026-07-01", 6))

        bez_fali = symuluj({**s, "anomalie": [], "dataStartowa": "2026-01-10"}, 1)["przebieg"]
        self.assertEqual(bez_fali[0]["data"], "2026-01-10")
        self.assertTrue(all(w["anomalia_C"] != 6 for w in bez_fali))
        self.assertBladScenariusza("atlantyda.*zielone", {**s, "miasto": {"gotowe": "atlantyda"}})

    def test_bledy_maja_czytelny_komunikat(self):
        s = scenariusz("przyklad-A-bez-parku.json", tury=1)

        for zmiana, tekst in [
            ({"edycje": [{"pola": [400], "teren": "park"}]}, "edycja 1: pole 400"),
            ({"edycje": [{"prostokat": {"wiersze": [5, 2], "kolumny": [0, 1]}, "teren": "park"}]}, "edycja 1: prostokąt"),
            ({"edycje": [{"teren": "park"}]}, '"pola", "prostokat", "dzielnica"'),
            ({"edycje": [{"pola": [1]}]}, '"teren", "pokrycie" albo "materialy"'),
            ({"edycje": [{"pola": [1], "teren": "zoo"}]}, "zoo"),
            ({"edycje": [{"pola": [1], "pokrycie": {"park": 10}}]}, "jest 10"),
            ({"pogoda": {"zachmurzenie": "burza"}}, "burza.*lowClouds"),
            ({"dataStartowa": "2026-13-01"}, "dataStartowa"),
            ({"miasto": {"udzialy": {"park": 10}}}, "suma"),
            ({"miasto": {"plik": "nie-ma.json"}}, "nie-ma.json"),
        ]:
            self.assertBladScenariusza(tekst, {**s, **zmiana})


class Pliki(TestModelu):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def uruchom(self, *argumenty):
        wyjscie, bledy = io.StringIO(), io.StringIO()

        with contextlib.redirect_stdout(wyjscie), contextlib.redirect_stderr(bledy):
            kod = main([*map(str, argumenty), "--wyniki", str(self.folder / "wyniki")])

        return kod, wyjscie.getvalue(), bledy.getvalue()

    def zapisz_scenariusz(self, **dane):
        plik = self.folder / "test.json"
        plik.write_text(json.dumps(dane), encoding="utf-8")
        return plik

    def test_zapisuje_wyniki_takze_z_mapy_z_pliku(self):
        m = model(5)
        m.zmien_teren([0], "water")
        tury(m, 3)
        m.zapisz(self.folder / "mapa.json")
        kod, wyjscie, _ = self.uruchom(self.zapisz_scenariusz(ziarna=[1, 2], tury=2, miasto={"plik": "mapa.json"}))
        folder = self.folder / "wyniki" / "test"

        self.assertEqual(kod, 0)
        self.assertIn("2 ziaren × 2 tur", wyjscie)
        self.assertEqual(len((folder / "przebieg.csv").read_text(encoding="utf-8").splitlines()), 1 + 2 * 3)
        self.assertEqual(len((folder / "pola_koncowe.csv").read_text(encoding="utf-8").splitlines()), 1 + 2 * 400)
        self.assertEqual(json.loads((folder / "metadane.json").read_text(encoding="utf-8"))["scenariusz"]["ziarna"], [1, 2])

    def test_stara_mapa_bez_ziarna_daje_powtarzalny_wynik(self):
        mapa = przez_plik(model(5))
        mapa["wersja"] = 2
        del mapa["losowanie"]

        for pole in mapa["miasto"]:
            del pole["temperatura"], pole["wysokosc"]

        (self.folder / "mapa.json").write_text(json.dumps(mapa), encoding="utf-8")
        s = wczytaj_scenariusz(self.zapisz_scenariusz(tury=3, miasto={"plik": "mapa.json"}))
        self.assertEqual(symuluj(s, 2), symuluj(s, 2))

    def test_bledny_scenariusz_konczy_sie_kodem_1(self):
        for dane in ({}, {"tury": -1}, {"tury": 1, "ziarna": []}, {"tury": 1, "nazwa": "../x"}, {"tury": 1, "nazwa": ".."},
                     {"tury": 1, "miasto": {"gotowe": "zielone", "plik": "x"}}, {"tury": 1, "ziarno": -5}):
            kod, _, bledy = self.uruchom(self.zapisz_scenariusz(**dane))
            self.assertEqual(kod, 1, dane)
            self.assertTrue(bledy.startswith("✘"), bledy)

        self.assertFalse((self.folder / "wyniki").exists())

    def test_przykladowe_scenariusze_sa_poprawne(self):
        for plik in (PROJEKT / "scenariusze").glob("*.json"):
            self.assertGreater(wczytaj_scenariusz(plik)["tury"], 0)


class RozmiarMapy(unittest.TestCase):
    def test_rozmiar_gotowego_miasta_i_generatora(self):
        for miasto in ({"gotowe": "betonowe", "rozmiar": 40}, {"udzialy": {"park": 100}, "rozmiar": 40}):
            wynik = symuluj(scenariusz("przyklad-E-betonowe.json", tury=1, miasto=miasto), 1)
            self.assertEqual((wynik["rozmiar"], len(wynik["pola"])), (40, 1600))
            self.assertEqual((wynik["pola"][0]["x_m"], wynik["pola"][0]["y_m"]), (50, 3950))

        with self.assertRaisesRegex(BladScenariusza, "30"):
            symuluj(scenariusz("przyklad-E-betonowe.json", miasto={"gotowe": "betonowe", "rozmiar": 30}), 1)


if __name__ == "__main__":
    unittest.main()
