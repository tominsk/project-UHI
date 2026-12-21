"""Losowanie z ziarnem, odświeżanie a krok czasu, rozruch, ręczna pogoda, reset."""

import math
import unittest

from uhi import Model, losowanie
from uhi.liczby import na_stale, zaokraglij

from wspolne import TestModelu, dokladny_rozruch, model, odtworzony, przez_plik, temperatury, tury


def docelowe(m):
    return [pole.skladniki["docelowa"] for pole in m.miasto]


def maks_roznica(a, b):
    return max(abs(x - y) for x, y in zip(a, b))


def pogoda_przez(m, dni):
    wynik = []

    for _ in range(dni):
        m.nastepna_tura()
        wynik.append((m.klimat.zachmurzenie, m.klimat.wiatr))

    return wynik


class Ziarno(TestModelu):
    def test_to_samo_ziarno_daje_to_samo_miasto_pogode_i_temperatury(self):
        for udzialy in (None, {"park": 20, "block": 80}):
            a, b = model(12345, udzialy), model(12345, udzialy)
            self.assertEqual(a.serializuj_stan(), b.serializuj_stan())
            self.assertEqual(pogoda_przez(a, 50), pogoda_przez(b, 50))
            self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

    def test_rozne_ziarna_daja_rozne_miasta(self):
        self.assertNotEqual(model(1).serializuj_stan()["miasto"], model(2).serializuj_stan()["miasto"])

    def test_bez_ziarna_losowane_jest_poprawne(self):
        m = Model()
        self.assertTrue(losowanie.poprawne_ziarno(m.nowa_symulacja()))

    def test_edycja_nie_zmienia_pogody_kolejnych_dni(self):
        a, b = model(99), model(99)
        b.zmien_teren([0, 1, 2, 21, 22], "house")
        self.assertEqual(pogoda_przez(a, 30), pogoda_przez(b, 30))

    def test_zapis_zachowuje_ziarno_i_dalszy_przebieg(self):
        a = model(2026)
        tury(a, 10)
        a.zmien_teren([5], "house")
        b = odtworzony(przez_plik(a))

        self.assertEqual((b.ziarno, b.licznik_edycji), (2026, a.licznik_edycji))
        self.assertEqual(pogoda_przez(a, 20), pogoda_przez(b, 20))

    def test_niepoprawne_ziarno_nie_zmienia_stanu(self):
        m = model(5)
        przed = m.serializuj_stan()

        for zle in (-1, 1.5, 2 ** 32, math.nan, "12", True):
            self.assertBlad("ziarno", m.nowa_symulacja, None, zle)

        self.assertEqual(m.serializuj_stan(), przed)

    def test_generator_daje_liczby_z_0_1_o_sredniej_pol(self):
        n = 100000
        liczby = [losowanie.losowa_z(42, losowanie.POGODA, i) for i in range(n)]
        self.assertTrue(all(0 <= x < 1 for x in liczby))
        self.assertAlmostEqual(sum(liczby) / n, 0.5, delta=0.01)


class Zaokraglanie(TestModelu):
    """Jak Math.round i toFixed w JS, a nie jak round() w Pythonie."""

    def test_polowki_w_gore(self):
        self.assertEqual([zaokraglij(x, 0) for x in (0.5, 1.5, 2.5, -0.5, -1.5)], [1, 2, 3, 0, -1])
        self.assertEqual(zaokraglij(27.200000000000003, 2), 27.2)

    def test_tekst_o_stalej_liczbie_miejsc(self):
        self.assertEqual(na_stale(0.03125, 4), "0.0313")
        self.assertEqual(na_stale(-0.03125, 4), "-0.0313")
        self.assertEqual(na_stale(18.27, 4), "18.2700")


class Czas(TestModelu):
    def test_edycja_zmienia_tylko_temperatury_docelowe(self):
        m = model(314)
        przed, cel = temperatury(m), docelowe(m)[0]
        m.zmien_teren([0], "skyscraper" if m.miasto[0].teren["id"] == "water" else "water")

        self.assertEqual(temperatury(m), przed)
        self.assertNotEqual(docelowe(m)[0], cel)

    def test_wynik_nie_zalezy_od_liczby_odswiezen(self):
        a, b = model(314), model(314)
        a.zmien_teren([10, 11, 12], "park")
        b.zmien_teren([10, 11, 12], "park")

        for _ in range(5):
            self.assertTrue(b.cofnij())
            self.assertTrue(b.ponow())
            b.odswiez()

        tury(a, 5)
        tury(b, 5)
        self.assertEqual(temperatury(a), temperatury(b))

    def test_edycja_dziala_stopniowo(self):
        m = model(314)
        m.ustaw_klimat("mediumClouds", "mediumWind")
        m.zmien_teren([50], "house")
        dokladny_rozruch(m)
        m.zmien_teren([50], "water")      # obniża temperaturę równowagową pola

        kopia = odtworzony(przez_plik(m))
        dokladny_rozruch(kopia)
        cel = temperatury(kopia)
        poprzednie = temperatury(m)

        for _ in range(10):
            m.krok_czasu()
            teraz = temperatury(m)

            for t, p, c in zip(teraz, poprzednie, cel):
                self.assertLessEqual(t, p + 1e-9, "pole nie powinno się ogrzewać")
                self.assertGreaterEqual(t, c - 1e-9, "pole nie powinno przeskoczyć stanu ustalonego")

            self.assertLess(teraz[50], poprzednie[50])
            poprzednie = teraz

    def test_rozruch_daje_stan_ustalony_bez_wzgledu_na_poczatek(self):
        a, b = model(314), model(314)
        self.assertLess(a.iteracje_rozruchu, a.config["MAKS_ITERACJI_ROZRUCHU"])
        self.assertLess(maks_roznica(temperatury(a), docelowe(a)), 0.001)

        for pole in a.miasto:
            pole.temperatura = -20
        for pole in b.miasto:
            pole.temperatura = 60

        a.rozruch()
        b.rozruch()
        self.assertLess(maks_roznica(temperatury(a), temperatury(b)), 0.001)

    def test_historia_ma_jeden_wpis_na_ture_i_limit(self):
        m = model(314)
        self.assertEqual([w["tura"] for w in m.historia_miasta], [0])
        self.assertEqual(len(m.miasto[0].historia), 1)

        m.config["MAKS_HISTORIA_MIASTA"] = 50
        tury(m, 60)
        self.assertEqual([w["tura"] for w in m.historia_miasta], list(range(11, 61)))
        self.assertEqual([w["tura"] for w in m.miasto[0].historia], list(range(41, 61)))
        self.assertEqual([w[0] for w in m.historia_pol.pole(0)], list(range(11, 61)))

    def test_dluga_historia_pola(self):
        m = model(314)
        oczekiwane = []

        for _ in range(30):
            m.nastepna_tura()
            p = m.miasto[7]
            oczekiwane.append([m.tura, zaokraglij(p.temperatura, 2), zaokraglij(p.amplituda, 2)])

        self.assertEqual(m.historia_pol.pole(7)[1:], oczekiwane)
        m.resetuj_do_tury_zero()
        self.assertEqual([w[0] for w in m.historia_pol.pole(7)], [0])

    def test_dluga_historia_w_pliku_tylko_wybranych_pol(self):
        m = model(314)
        tury(m, 30)
        plik = przez_plik(m)
        plik["historiaPol"] = {"7": m.historia_pol.pole(7), "9999": [[1, 2, 3]], "x": 5, "8": [[1], "a", [-1, 2, 3]]}
        b = odtworzony(plik)

        self.assertEqual(b.historia_pol.pole(7), m.historia_pol.pole(7))
        # Pozostałe pola: ostatnie tury z pliku, amplituda znana tylko dla bieżącej.
        self.assertEqual([w[0] for w in b.historia_pol.pole(8)], list(range(11, 31)))
        self.assertEqual([w[2] is None for w in b.historia_pol.pole(8)], [True] * 19 + [False])
        self.assertEqual(przez_plik(b), przez_plik(m))

        tury(m, 2)
        tury(b, 2)
        self.assertEqual(b.historia_pol.pole(7), m.historia_pol.pole(7))

    def test_historia_miasta_ma_min_srednia_max_i_tlo(self):
        m = model(314)
        tury(m, 3)
        s, wpis = m.statystyki, m.historia_miasta[-1]

        oczekiwane = {"temperatura": s["srednia"], "min": s["min"], "max": s["max"], "tlo": s["odniesienie"]}
        dni, noce = ([getattr(p, pole) for p in m.miasto] for pole in ("temperatura_dnia", "temperatura_nocy"))
        oczekiwane.update({"dzien": s["srednia_dnia"], "dzienMin": min(dni), "dzienMax": max(dni),
                           "dzienTlo": s["odniesienie_dnia"], "noc": s["srednia_nocy"], "nocMin": min(noce),
                           "nocMax": max(noce), "nocTlo": s["odniesienie_nocy"]})

        self.assertEqual(wpis, {"tura": 3, **{k: zaokraglij(v, 2) for k, v in oczekiwane.items()}})
        self.assertEqual(odtworzony(przez_plik(m)).historia_miasta, m.historia_miasta)

        # Starszy zapis: tylko tura i temperatura — wczytuje się bez min/max/tła.
        plik = przez_plik(m)
        plik["historiaMiasta"] = [{"tura": w["tura"], "temperatura": w["temperatura"]} for w in plik["historiaMiasta"]]
        self.assertEqual(odtworzony(plik).historia_miasta, plik["historiaMiasta"])

    def test_reczna_pogoda_zostaje_do_odblokowania(self):
        m, wzorzec = model(77), model(77)
        m.ustaw_klimat("lowClouds", "noWind")
        self.assertEqual(pogoda_przez(m, 10), [("lowClouds", "noWind")] * 10)

        tury(wzorzec, 10)
        m.odblokuj_klimat()
        self.assertEqual(m.klimat, wzorzec.klimat)

    def test_zmiana_recznej_pogody_nie_przesuwa_temperatur(self):
        m = model(314)
        przed = temperatury(m)
        m.ustaw_klimat("highClouds", "strongWind")
        m.ustaw_klimat("lowClouds", "noWind")

        self.assertEqual(temperatury(m), przed)
        self.assertBlad("pogoda", m.ustaw_klimat, "burza", "noWind")

    def test_zapis_zachowuje_temperatury_i_reczna_pogode(self):
        a = model(1001)
        a.zmien_teren([3, 4], "highrise")
        tury(a, 2)
        a.ustaw_klimat("lowClouds", "weakWind")
        b = odtworzony(przez_plik(a))

        self.assertEqual(temperatury(b), temperatury(a))
        self.assertTrue(b.klimat.reczny)

        tury(a, 10)
        tury(b, 10)
        self.assertEqual(temperatury(b), temperatury(a))

    def test_plik_bez_temperatur_przechodzi_rozruch(self):
        plik = przez_plik(model(5))
        plik["wersja"] = 2
        del plik["losowanie"]

        for pole in plik["miasto"]:
            del pole["temperatura"]

        b = odtworzony(plik)
        self.assertLess(maks_roznica(temperatury(b), docelowe(b)), 0.02)

    def test_tura_spoza_kalendarza_jest_odrzucana_i_nie_zmienia_stanu(self):
        m = model(5)
        przed = przez_plik(m)

        for zmiana in [{"tura": 1e12}, {"tura": 1e300}, {"tura": 10, "dataStartowa": "9999-12-31"},
                       {"tura": 0, "dataStartowa": "0001-01-01"}]:
            self.assertBlad("loadBadTurn", m.odtworz_stan, {**przed, **zmiana})
            self.assertEqual(przez_plik(m), przed)

    def test_nieznana_pogoda_z_pliku_daje_domyslna(self):
        plik = przez_plik(model(5))
        plik["klimat"] = {"zachmurzenie": "toString", "wiatr": "constructor", "reczny": True}
        m = odtworzony(plik)
        self.assertEqual((m.klimat.zachmurzenie, m.klimat.wiatr), ("mediumClouds", "mediumWind"))

    def test_reset_rowna_sie_swiezemu_miastu(self):
        a, b = model(2468), model(2468)
        tury(a, 120)
        a.zmien_pore_roku()
        a.resetuj_do_tury_zero()
        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

        tury(a, 30)
        tury(b, 30)
        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

    def test_reset_zachowuje_edycje_stos_cofnij_i_reczna_pogode(self):
        m = model(13579)
        m.zmien_teren([0, 1, 2], "park")
        m.ustaw_klimat("lowClouds", "noWind")
        miasto = [(p.teren["id"], dict(p.pokrycie), p.wysokosc) for p in m.miasto]
        tury(m, 40)
        m.resetuj_do_tury_zero()

        self.assertEqual([(p.teren["id"], p.pokrycie, p.wysokosc) for p in m.miasto], miasto)
        self.assertEqual((m.klimat.reczny, m.klimat.zachmurzenie), (True, "lowClouds"))
        self.assertTrue(m.cofnij())
        self.assertFalse(m.cofnij())


if __name__ == "__main__":
    unittest.main()
