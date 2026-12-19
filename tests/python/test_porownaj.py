"""Edycje po dzielnicy, dzielnice.csv i porównanie scenariuszy."""

import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from uhi import porownaj
from uhi.serie import BladScenariusza, do_csv, symuluj, uruchom_scenariusz

from wspolne import PROJEKT, scenariusz

ODNIESIENIE = "dzielnice/0-odniesienie.json"
ZIELONE = "dzielnice/1-zielone-srodmiescie.json"


class EdycjePoDzielnicy(unittest.TestCase):
    def test_zmienia_tylko_wybrane_pola(self):
        przed = symuluj(scenariusz(ODNIESIENIE, tury=0), 1)
        po = symuluj(scenariusz(ZIELONE, tury=0), 1)
        srodmiescie = next(w["dzielnica_id"] for w in przed["dzielnice"] if w["dzielnica"] == "Śródmieście")

        for a, b in zip(przed["pola"], po["pola"]):
            wybrane = a["dzielnica"] == srodmiescie and a["teren"] in ("plaza", "block")
            self.assertEqual(a["pokrycie"] != b["pokrycie"], wybrane, a["pole"])

    def test_nazwa_i_id_wskazuja_te_sama_dzielnice(self):
        s = scenariusz(ODNIESIENIE, tury=0)
        wyniki = [symuluj({**s, "edycje": [{"dzielnica": d, "teren": "park"}]}, 1)["pola"] for d in ("Śródmieście", 4)]
        self.assertEqual(*wyniki)

    def test_bledy(self):
        s = scenariusz(ODNIESIENIE, tury=0)

        for edycja, tekst in [
            ({"dzielnica": "Atlantyda"}, "edycja 1: nie ma dzielnicy.*Śródmieście"),
            ({"dzielnica": ""}, "nie ma dzielnicy"),
            ({"dzielnica": "Śródmieście", "pola": [0]}, "jedno z"),
            ({"dzielnica": "Śródmieście", "zTerenu": "water"}, "żadne z wybranych pól"),
            ({"dzielnica": "Śródmieście", "zTerenu": "zoo"}, "zoo"),
        ]:
            with self.assertRaisesRegex(BladScenariusza, tekst):
                symuluj({**s, "edycje": [{**edycja, "teren": "park"}]}, 1)

        with self.assertRaisesRegex(BladScenariusza, "nie ma dzielnic"):
            symuluj(scenariusz("przyklad-A-bez-parku.json", tury=0, edycje=[{"dzielnica": 1, "teren": "park"}]), 1)

    def test_pliki_scenariuszy_dzialaja(self):
        for plik in (PROJEKT / "scenariusze" / "dzielnice").glob("*.json"):
            self.assertEqual(len(symuluj(scenariusz(f"dzielnice/{plik.name}", tury=1), 1)["dzielnice"]), 2 * 6)


class Porownanie(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)

    def zapisz(self, nazwa, plik, format_pl=False, **zmiany):
        s = scenariusz(plik, **{"tury": 3, **zmiany})
        wiersze = [w for ziarno in (1, 2) for w in symuluj(s, ziarno)["dzielnice"]]
        (self.folder / nazwa).mkdir()
        (self.folder / nazwa / "dzielnice.csv").write_bytes(do_csv(wiersze, format_pl).encode("utf-8"))
        return str(self.folder / nazwa)

    def uruchom(self, *foldery):
        wyjscie, bledy = io.StringIO(), io.StringIO()

        with contextlib.redirect_stdout(wyjscie), contextlib.redirect_stderr(bledy):
            kod = porownaj.main(list(foldery))

        return kod, wyjscie.getvalue(), bledy.getvalue()

    def test_zmiana_w_przebudowanej_dzielnicy(self):
        a, b = self.zapisz("a", ODNIESIENIE), self.zapisz("b", ZIELONE)
        wynik = porownaj.porownaj(porownaj.wczytaj_wariant(a), [porownaj.wczytaj_wariant(b)])
        zmiany = {(w["wariant"], w["dzielnica"]): w["zmiana_C"] for w in wynik}

        self.assertEqual({z for (wariant, _), z in zmiany.items() if wariant == "a"}, {0})
        self.assertLess(zmiany["b", "Śródmieście"], -0.1)
        self.assertTrue(all(abs(z) < 0.02 for (_, d), z in zmiany.items() if d != "Śródmieście"))

        kod, wyjscie, _ = self.uruchom(a, b)
        self.assertEqual(kod, 0)
        self.assertIn("Śródmieście", wyjscie)
        self.assertEqual(len((self.folder / "porownanie.csv").read_text(encoding="utf-8").splitlines()), 1 + 2 * 6)

    def test_format_polski_daje_te_same_liczby(self):
        a, b = self.zapisz("a", ODNIESIENIE), self.zapisz("b", ODNIESIENIE, format_pl=True)
        self.assertEqual(porownaj.wczytaj_wariant(a)[1], porownaj.wczytaj_wariant(b)[1])

    def test_nie_porownuje_roznych_serii(self):
        a = self.zapisz("a", ODNIESIENIE)

        for nazwa, zmiany in [("tury", {"tury": 4}), ("data", {"dataStartowa": "2026-01-10"}),
                              ("miasto", {"miasto": {"gotowe": "stareMiasto"}})]:
            kod, _, bledy = self.uruchom(a, self.zapisz(nazwa, ODNIESIENIE, **zmiany))
            self.assertEqual(kod, 1, nazwa)
            self.assertIn("te same ziarna", bledy)

        kod, _, bledy = self.uruchom(a, str(self.folder / "nie-ma"))
        self.assertEqual(kod, 1)
        self.assertIn("dzielnice.csv", bledy)

    def test_dzielnice_csv_tylko_gdy_sa_dzielnice(self):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            z = uruchom_scenariusz(PROJEKT / "scenariusze" / ODNIESIENIE, self.folder)
            bez = uruchom_scenariusz(PROJEKT / "scenariusze" / "przyklad-A-bez-parku.json", self.folder)

        self.assertTrue((z / "dzielnice.csv").exists())
        self.assertFalse((bez / "dzielnice.csv").exists())


if __name__ == "__main__":
    unittest.main()
