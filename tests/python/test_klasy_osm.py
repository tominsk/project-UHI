"""Klasyfikacja tagów OpenStreetMap we wtyczce QGIS (qgis/symulator_uhi/klasy_osm.py)."""

import importlib.util
import unittest

from wspolne import PROJEKT
from uhi.drogi import KLASY
from uhi.teren import TYPY_TERENU

_spec = importlib.util.spec_from_file_location("klasy_osm", PROJEKT / "qgis" / "symulator_uhi" / "klasy_osm.py")
klasy = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(klasy)


class KlasyOsm(unittest.TestCase):
    def test_tylko_typy_symulatora(self):
        typy = {t["id"] for t in TYPY_TERENU}
        uzyte = {t for _, wartosci in klasy.POLIGONY for t in wartosci.values()} - {klasy.STREFA}
        uzyte |= {typ for typ, _ in klasy.LINIE.values()} | {typ for _, typ in klasy.PROGI_ZABUDOWY}
        self.assertLessEqual(uzyte, typy)

        # Literówka w SLABE nie dałaby żadnego błędu, tylko inny wynik.
        znane = {(klucz, w) for klucz, wartosci in klasy.POLIGONY for w in wartosci}
        self.assertLessEqual(klasy.SLABE, znane)

    def test_poligony(self):
        for tagi, oczekiwane in [
            ({"natural": "water"}, ("water", False)),
            ({"landuse": "forest"}, ("forest", False)),
            ({"landuse": "residential"}, (klasy.STREFA, False)),
            ({"landuse": "grass"}, ("meadow", True)),
            ({"amenity": "school", "building": "school"}, (klasy.BUDYNEK, False)),
            ({"building": "no", "leisure": "park"}, ("park", False)),
            ({"amenity": "parking"}, ("road", False)),
            ({"amenity": "parking", "parking": "underground"}, (None, False)),
            ({"boundary": "administrative"}, (None, False)),
            ({}, (None, False)),
        ]:
            with self.subTest(tagi=tagi):
                self.assertEqual(klasy.klasa_poligonu(tagi), oczekiwane)

    def test_linie(self):
        for tagi, oczekiwane in [
            ({"highway": "residential"}, ("road", 6.0)),
            ({"highway": "primary", "lanes": "4"}, ("road", 14.0)),
            ({"highway": "primary", "lanes": "4", "width": "12 m"}, ("road", 12.0)),
            ({"highway": "primary", "width": "wąska"}, ("road", 9.0)),
            ({"highway": "primary", "tunnel": "yes"}, (None, 0.0)),
            ({"highway": "footway"}, (None, 0.0)),
            ({"waterway": "river", "width": "5000"}, ("water", 10.0)),
        ]:
            with self.subTest(tagi=tagi):
                self.assertEqual(klasy.klasa_linii(tagi), oczekiwane)

    def test_liczby(self):
        for tekst, oczekiwana in [("12", 12.0), ("12,5 m", 12.5), (" 3.0 ", 3.0),
                                  ("40'", None), ("12;14", None), ("", None), (None, None)]:
            with self.subTest(tekst=tekst):
                self.assertEqual(klasy.liczba_z_tagu(tekst), oczekiwana)

    def test_budynki(self):
        for tagi, powierzchnia, typ, z_danych in [
            ({"building": "yes"}, 120, "house", False),
            ({"building": "yes"}, 900, "block", False),
            ({"building": "apartments", "building:levels": "3"}, 500, "house", True),
            ({"building": "apartments", "building:levels": "4"}, 500, "block", True),
            ({"building": "apartments", "building:levels": "11"}, 500, "highrise", True),
            ({"building": "office", "height": "155", "building:levels": "2"}, 900, "skyscraper", True),
            ({"building": "warehouse"}, 5000, "industrial", False),
            ({"building": "garage"}, 20, None, False),
        ]:
            with self.subTest(tagi=tagi):
                wysokosc, dane = klasy.wysokosc_budynku(tagi, powierzchnia)
                self.assertEqual((klasy.typ_budynku(tagi, wysokosc), dane), (typ, z_danych))


class Drogi(unittest.TestCase):
    def test_klasa_drogi_na_planszy(self):
        for tagi, klasa in [
            ({"highway": "motorway_link"}, "glowna"),
            ({"highway": "tertiary"}, "zbiorcza"),
            ({"highway": "residential"}, "lokalna"),
            ({"railway": "rail"}, "kolej"),
            ({"railway": "rail", "service": "yard"}, None),
            ({"highway": "primary", "tunnel": "yes"}, None),
            ({"highway": "service"}, None),
            ({"highway": "footway"}, None),
            ({"building": "yes"}, None),
        ]:
            self.assertEqual(klasy.klasa_drogi(tagi), klasa, tagi)

    def test_symulator_zna_klasy_wtyczki(self):
        self.assertEqual(tuple(klasy.KLASY_DROG), KLASY)
        self.assertEqual(set(klasy.DROGI.values()), set(KLASY))


if __name__ == "__main__":
    unittest.main()
