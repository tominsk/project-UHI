"""Temperatura dnia i nocy: średnia dobowa ± połowa amplitudy (docs/model.md, p. 4.8)."""

import unittest
from calendar import monthrange

from uhi import Model
from wspolne import TestModelu, model, odtworzony, przez_plik, scenariusz, srednia, temperatury, tury
from uhi.aplikacja import wykonaj
from uhi.serie import symuluj

MIASTO = {"block": 35, "house": 35, "industrial": 5, "park": 15, "water": 10}


def dzien(data, zachmurzenie="mediumClouds", wiatr="weakWind", parametry=None):
    """Stan ustalony miasta w podanym dniu i pogodzie."""
    m = Model()
    m.zastosuj_parametry(parametry or {})
    m.nowa_symulacja(MIASTO, 11)
    m.data_startowa = data
    m.ustaw_klimat(zachmurzenie, wiatr)
    m.resetuj_do_tury_zero()
    return m


def kontrasty(m, typ):
    """Średnie ΔT (dzień, noc) pól danego typu."""
    pola = [p for p in m.miasto if p.teren["id"] == typ]
    s = m.statystyki
    return (srednia(p.temperatura_dnia for p in pola) - s["odniesienie_dnia"],
            srednia(p.temperatura_nocy for p in pola) - s["odniesienie_nocy"])


class DzienINoc(TestModelu):
    def test_srednia_z_dnia_i_nocy_to_srednia_dobowa(self):
        m = model(3)
        tury(m, 5)

        for pole in m.miasto:
            self.assertAlmostEqual((pole.temperatura_dnia + pole.temperatura_nocy) / 2, pole.temperatura, 9)
            self.assertGreaterEqual(pole.temperatura_dnia, pole.temperatura_nocy)

        s = m.statystyki
        self.assertAlmostEqual((s["srednia_dnia"] + s["srednia_nocy"]) / 2, s["srednia"], 9)
        self.assertAlmostEqual((s["delta_dnia"] + s["delta_nocy"]) / 2, s["delta_srednia"], 9)

    def test_amplituda_tla_zgodna_z_normami(self):
        m = Model()
        dzien_roku = 0

        for miesiac in range(12):
            dni = monthrange(2026, miesiac + 1)[1]
            wynik = srednia(m.amplituda_tla(dzien_roku + d) for d in range(1, dni + 1))
            norma = m.doba["normyMaksimum"][miesiac] - m.doba["normyMinimum"][miesiac]
            self.assertAlmostEqual(wynik, norma, delta=0.4, msg=f"miesiąc {miesiac + 1}")
            dzien_roku += dni

    def test_normy_dnia_i_nocy_pasuja_do_sredniej_dobowej(self):
        m = Model()

        for maks, minimum, norma in zip(m.doba["normyMaksimum"], m.doba["normyMinimum"], m.klimat_tla["normyMiesieczne"]):
            self.assertAlmostEqual((maks + minimum) / 2, norma, delta=0.4)

    def test_amplituda_najwieksza_w_pogodny_cichy_dzien(self):
        def amplituda(*pogoda):
            return dzien("2026-07-15", *pogoda).amplituda_podmiejska()

        self.assertGreater(amplituda("lowClouds", "noWind"), amplituda("mediumClouds", "noWind"))
        self.assertGreater(amplituda("mediumClouds", "noWind"), amplituda("highClouds", "noWind"))
        self.assertGreater(amplituda("lowClouds", "noWind"), amplituda("lowClouds", "strongWind"))

    def test_losowa_pogoda_nie_zmienia_sredniej_amplitudy(self):
        m = Model()
        wagi = [(z["waga"] * w["waga"], m._wzgledem_sredniej("amplitudaDobowa", kz, kw))
                for kz, z in m.zachmurzenie.items() for kw, w in m.wiatr.items()]
        self.assertAlmostEqual(sum(a * b for a, b in wagi) / sum(a for a, _ in wagi), 1, 9)

    def test_wyspa_ciepla_jest_noca(self):
        for data in ("2026-07-15", "2026-01-15"):
            s = dzien(data, "lowClouds", "noWind").statystyki
            self.assertGreater(s["delta_nocy"], 1)
            self.assertGreater(s["delta_nocy"], s["delta_dnia"] + 1)

        # Zabudowa zwarta: w dzień jak teren podmiejski, w nocy 2–5°C cieplej.
        w_dzien, w_nocy = kontrasty(dzien("2026-07-15", "lowClouds", "noWind"), "block")
        self.assertAlmostEqual(w_dzien, 0, delta=0.5)
        self.assertTrue(2 < w_nocy < 5, w_nocy)

    def test_woda_latem_chlodzi_w_dzien_a_grzeje_noca(self):
        w_dzien, w_nocy = kontrasty(dzien("2026-07-15"), "water")
        self.assertLess(w_dzien, -1.5)
        self.assertGreater(w_nocy, 0)

    def test_chlodne_dachy_dzialaja_glownie_w_dzien(self):
        a, b = dzien("2026-07-15"), dzien("2026-07-15")
        b.zmien_materialy(range(400), {"dach": "coolRoof"})
        b.resetuj_do_tury_zero()
        zmiana_dnia = b.statystyki["srednia_dnia"] - a.statystyki["srednia_dnia"]
        zmiana_nocy = b.statystyki["srednia_nocy"] - a.statystyki["srednia_nocy"]
        self.assertLess(zmiana_dnia, zmiana_nocy)
        self.assertLess(zmiana_dnia, -0.3)
        self.assertAlmostEqual(zmiana_nocy, 0, delta=0.1)

    def test_parametry_amplitudy_nie_zmieniaja_sredniej_dobowej(self):
        zmiany = {"tlo.mnoznikAmplitudyDobowej": 0.5, "teren.block.amplitudaLato": 3, "materialy.skutekNocny": 1,
                  "pogoda.noWind.amplitudaDobowa": 2}
        a, b = dzien("2026-07-15"), dzien("2026-07-15", parametry=zmiany)
        self.assertEqual(temperatury(a), temperatury(b))
        self.assertNotEqual(a.statystyki["srednia_nocy"], b.statystyki["srednia_nocy"])

    def test_amplituda_nie_schodzi_ponizej_zera(self):
        m = dzien("2026-07-15", parametry={"tlo.mnoznikAmplitudyDobowej": 0})
        self.assertGreaterEqual(min(p.amplituda for p in m.miasto), 0)

    def test_upaly_i_noce_tropikalne(self):
        m = dzien("2026-07-15", "lowClouds", "noWind")
        s = m.statystyki
        self.assertEqual(s["upalne"], sum(p.temperatura_dnia >= 30 for p in m.miasto))
        self.assertGreater(s["upalne"], 0)
        self.assertEqual(s["tropikalne"], sum(p.temperatura_nocy >= 20 for p in m.miasto))

    def test_plik_mapy_odtwarza_dzien_i_noc(self):
        m = model(5)
        tury(m, 4)
        b = odtworzony(przez_plik(m))
        self.assertEqual([p.amplituda for p in m.miasto], [p.amplituda for p in b.miasto])

    def test_wyniki_na_stronie_i_w_seriach(self):
        m = model(1)
        stan = wykonaj(m, "stan", {})["stan"]
        self.assertEqual(stan["miasto"][0]["temperaturaNocy"], m.miasto[0].temperatura_nocy)
        self.assertEqual(stan["statystyki"]["deltaNocy"], m.statystyki["delta_nocy"])

        wynik = symuluj(scenariusz("przyklad-A-bez-parku.json", tury=2), 1)

        for w in wynik["pola"][:20] + wynik["przebieg"]:
            self.assertAlmostEqual((w["deltaT_dzien_C"] + w["deltaT_noc_C"]) / 2, w["deltaT_C"], 9)


if __name__ == "__main__":
    unittest.main()
