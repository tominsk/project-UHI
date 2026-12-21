"""Warianty jednego obszaru z tymi samymi ziarnami."""

import unittest

from uhi.warianty import NAZWA_ODNIESIENIA, otoczenie, uruchom_warianty

from wspolne import TestModelu, model

# Środek miasta 20 × 20: wiersze i kolumny 9–10.
OBSZAR = [189, 190, 209, 210]
PARK = {"nazwa": "Park", "edycje": [{"pokrycie": {"park": 100}}]}


class Warianty(TestModelu):
    @classmethod
    def setUpClass(cls):
        cls.stan = model(1).serializuj_stan()
        cls.wynik = uruchom_warianty(cls.stan, OBSZAR, [PARK], ziarna=[1, 2], tury=3)

    def wiersze(self, nazwa):
        return [w for w in self.wynik["przebieg"] if w["wariant"] == nazwa]

    def podsumowanie(self, nazwa):
        return next(w for w in self.wynik["podsumowanie"] if w["wariant"] == nazwa)

    def test_odniesienie_jest_pierwsze_i_ma_zerowa_zmiane(self):
        self.assertEqual([w["wariant"] for w in self.wynik["podsumowanie"]], [NAZWA_ODNIESIENIA, "Park"])
        self.assertEqual(self.podsumowanie(NAZWA_ODNIESIENIA)["zmiana_obszaru_C"], 0)

    def test_wiersz_na_wariant_ziarno_i_ture(self):
        self.assertEqual(len(self.wynik["przebieg"]), 2 * 2 * 4)     # warianty × ziarna × tury 0–3

    def test_ta_sama_pogoda_i_daty_w_parach(self):
        for a, b in zip(self.wiersze(NAZWA_ODNIESIENIA), self.wiersze("Park")):
            self.assertEqual((a["ziarno"], a["tura"], a["data"]), (b["ziarno"], b["tura"], b["data"]))
            self.assertAlmostEqual(a["odniesienie_C"], b["odniesienie_C"], delta=0.05)

    def test_park_chlodzi_obszar(self):
        park = self.podsumowanie("Park")
        self.assertLess(park["zmiana_obszaru_C"], 0)
        self.assertLess(park["zmiana_obszaru_max_C"], 0)       # w każdym ziarnie
        self.assertLess(park["zmiana_obszaru_noc_C"], park["zmiana_obszaru_dzien_C"])     # zabudowa grzeje nocą
        self.assertGreater(park["zielen_procent"], self.podsumowanie(NAZWA_ODNIESIENIA)["zielen_procent"])

    def test_wysokosc_zostaje(self):
        wysokosc = self.podsumowanie(NAZWA_ODNIESIENIA)["srednia_wysokosc_m"]
        self.assertGreater(wysokosc, 0)
        self.assertEqual(self.podsumowanie("Park")["srednia_wysokosc_m"], wysokosc)

    def test_powtarzalnosc_i_nietkniete_odniesienie(self):
        przed = model(1).serializuj_stan()
        self.assertEqual(uruchom_warianty(self.stan, OBSZAR, [PARK], ziarna=[1, 2], tury=3), self.wynik)
        self.assertEqual(self.stan, przed)

    def test_postep(self):
        kroki = []
        uruchom_warianty(self.stan, OBSZAR, [PARK], ziarna=[5], tury=0, postep=lambda a, b: kroki.append((a, b)))
        self.assertEqual(kroki, [(1, 2), (2, 2)])

    def test_bledy_przed_liczeniem(self):
        kroki = []

        def uruchom(warianty, ziarna=(1,), tury=1, obszar=OBSZAR):
            uruchom_warianty(self.stan, obszar, warianty, list(ziarna), tury, postep=lambda a, b: kroki.append(a))

        self.assertBlad("wariantPoza", uruchom, [{"nazwa": "A", "edycje": [{"pola": [0], "pokrycie": {"park": 100}}]}])
        self.assertBlad("suma", uruchom, [{"nazwa": "A", "edycje": [{"pokrycie": {"park": 50}}]}])
        self.assertBlad("wariantEdycja", uruchom, [{"nazwa": "A", "edycje": [{"teren": "park"}]}])
        self.assertBlad("wariantNazwa", uruchom, [PARK, PARK])
        self.assertBlad("wariantNazwa", uruchom, [{**PARK, "nazwa": NAZWA_ODNIESIENIA}])
        self.assertBlad("wariantBezEdycji", uruchom, [{"nazwa": "A", "edycje": []}])
        self.assertBlad("wariantBrak", uruchom, [])
        self.assertBlad("wariantZiarna", uruchom, [PARK], ziarna=())
        self.assertBlad("ziarno", uruchom, [PARK], ziarna=(-1,))
        self.assertBlad("wariantTury", uruchom, [PARK], tury=-1)
        self.assertBlad("brakZaznaczenia", uruchom, [PARK], obszar=[])
        self.assertEqual(kroki, [])


class Otoczenie(unittest.TestCase):
    def test_rog_i_srodek(self):
        self.assertEqual(otoczenie([0], 20), [1, 20, 21])
        self.assertEqual(len(otoczenie(OBSZAR, 20)), 12)
        self.assertEqual(otoczenie(list(range(16)), 4), [])


if __name__ == "__main__":
    unittest.main()
