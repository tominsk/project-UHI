"""Drogi z QGIS nakładane na planszę (uhi/drogi.py)."""

import json
import unittest

from uhi.aplikacja import wykonaj
from uhi.drogi import drogi_z_siatki, wczytaj_drogi

from wspolne import PROJEKT, TestModelu, model

GEOREFERENCJA = {"uklad": "EPSG:2180", "x0": 636000, "y0": 488000, "rozmiarPola": 100}


def geojson(*obiekty, uklad="urn:ogc:def:crs:EPSG::2180"):
    """obiekty: (atrybuty, rodzaj geometrii, współrzędne)."""
    return json.dumps({
        "type": "FeatureCollection",
        **({"crs": {"type": "name", "properties": {"name": uklad}}} if uklad else {}),
        "features": [{"type": "Feature", "properties": a, "geometry": {"type": r, "coordinates": w}}
                     for a, r, w in obiekty],
    })


def linia(*punkty):
    """Punkty w metrach od lewego górnego rogu planszy, y w dół."""
    return [[636000 + x, 488000 - y] for x, y in punkty]


class Drogi(TestModelu):
    def test_wspolrzedne_w_polach_i_klasy(self):
        drogi = wczytaj_drogi(geojson(
            ({"klasa": "glowna"}, "LineString", linia((0, 0), (250, 100))),
            ({"klasa": "inna"}, "MultiLineString", [linia((0, 50), (100, 50)), linia((0, 60), (100, 60))]),
            (None, "Point", [636000, 488000]),
        ), GEOREFERENCJA, 20)
        self.assertEqual(drogi, [
            {"klasa": "glowna", "punkty": [0, 0, 2.5, 1]},
            {"klasa": "lokalna", "punkty": [0, 0.5, 1, 0.5]},
            {"klasa": "lokalna", "punkty": [0, 0.6, 1, 0.6]},
        ])

    def test_czesci_poza_plansza_sa_pomijane(self):
        # Droga wychodzi na wschód poza planszę 2 km i wraca: zostają dwie części.
        tekst = geojson(({}, "LineString", linia(
            (1900, 100), (2100, 100), (2200, 100), (2200, 300), (2100, 300), (1900, 300))))
        self.assertEqual([d["punkty"] for d in wczytaj_drogi(tekst, GEOREFERENCJA, 20)],
                         [[19, 1, 21, 1], [21, 3, 19, 3]])
        self.assertEqual(len(wczytaj_drogi(tekst, GEOREFERENCJA, 40)), 1)

    def test_bledne_pliki(self):
        droga = ({}, "LineString", linia((0, 0), (100, 100)))
        stopnie = ({}, "LineString", [[21.0, 52.2], [21.1, 52.3]])

        for tekst, georeferencja, klucz in [
            (geojson(droga), None, "importRoadsNoGeoref"),
            ("wiersz,kolumna", GEOREFERENCJA, "importBadFile"),
            ("[]", GEOREFERENCJA, "importBadFile"),
            (geojson(({}, "LineString", [[1, "2"], [3, 4]])), GEOREFERENCJA, "importBadFile"),
            (geojson(({}, "Polygon", [linia((0, 0), (100, 0), (0, 0))])), GEOREFERENCJA, "importRoadsNoLines"),
            (geojson(droga, uklad="EPSG:32634"), GEOREFERENCJA, "importRoadsCrs"),
            (geojson(stopnie, uklad=None), GEOREFERENCJA, "importRoadsOutside"),
        ]:
            self.assertBlad(klucz, wczytaj_drogi, tekst, georeferencja, 20)

    def test_nieznany_uklad_siatki_z_csv_nie_blokuje(self):
        droga = geojson(({}, "LineString", linia((0, 0), (100, 100))))
        self.assertEqual(len(wczytaj_drogi(droga, {**GEOREFERENCJA, "uklad": None}, 20)), 1)

    def test_drogi_w_kolumnie_siatki(self):
        teksty = ["glowna 636000 488000 636250 487900|kolej 636000 487950 636100 487950",
                  "", "lokalna 1 2 3", "lokalna 1 2 x 4", "inna 636000 488000 636100 488000"]
        self.assertEqual(drogi_z_siatki(teksty, GEOREFERENCJA, 20), [
            {"klasa": "glowna", "punkty": [0, 0, 2.5, 1]},
            {"klasa": "kolej", "punkty": [0, 0.5, 1, 0.5]},
            {"klasa": "lokalna", "punkty": [0, 0, 1, 0]},
        ])
        self.assertEqual(drogi_z_siatki(teksty, None, 20), [])

    def test_import_siatki_bez_drog(self):
        tekst = (PROJEKT / "dane" / "przyklad-qgis" / "siatka.csv").read_text(encoding="utf-8")
        self.assertEqual(wykonaj(model(), "importuj", {"tekst": tekst, "nazwa": "s.csv"})["raport"]["drogi"], [])

    def test_operacja_strony_nie_zmienia_modelu(self):
        m = model()
        m.georeferencja = GEOREFERENCJA
        przed = m.serializuj_stan()
        wynik = wykonaj(m, "drogi", {"tekst": geojson(({}, "LineString", linia((0, 0), (100, 100))))})
        self.assertEqual(wynik, {"ok": True, "drogi": [{"klasa": "lokalna", "punkty": [0, 0, 1, 1]}]})
        self.assertEqual(m.serializuj_stan(), przed)

        # Zapis miasta z drogami dopisanymi przez stronę nadal się wczytuje.
        self.assertTrue(wykonaj(m, "wczytaj", {"dane": {**przed, "drogi": wynik["drogi"]}})["ok"])


if __name__ == "__main__":
    unittest.main()
