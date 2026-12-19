"""Import siatki z QGIS i zgodność z wtyczką."""

import importlib.util
import json
import re
import unittest

from uhi import BladModelu, Model
from uhi.teren import TYPY_TERENU

from wspolne import PROJEKT, TestModelu, model, odtworzony, przez_plik, temperatury

KATALOG = PROJEKT / "dane" / "przyklad-qgis"
CSV = (KATALOG / "siatka.csv").read_text(encoding="utf-8")
GEOJSON = (KATALOG / "siatka.geojson").read_text(encoding="utf-8")
NAGLOWEK, *OCZKA = CSV.strip().splitlines()


def importuj(tekst, nazwa="siatka.csv", ziarno=7):
    m = Model()
    return m, m.importuj_z_qgis(tekst, nazwa, ziarno=ziarno)


def z_linii(linie):
    return "\n".join(linie) + "\n"


def pola(m):
    return [(p.teren["id"], p.pokrycie, p.wysokosc) for p in m.miasto]


class Import(TestModelu):
    def test_przykladowa_siatka(self):
        m, raport = importuj(CSV)
        self.assertEqual((len(m.miasto), m.tura), (400, 0))

        for pole in m.miasto:
            self.assertAlmostEqual(sum(pole.pokrycie.values()), 100, delta=1e-6)

        # Wiersz 0 = północ (największe y), kolumna 0 = zachód (najmniejsze x).
        for w, k, typ in ((0, 15, "water"), (4, 5, "park"), (13, 0, "road"), (19, 0, "forest"), (9, 8, "skyscraper")):
            self.assertEqual(m.miasto[w * 20 + k].teren["id"], typ)

        self.assertGreaterEqual(m.miasto[9 * 20 + 8].wysokosc, 120)
        self.assertEqual(m.miasto[15].wysokosc, 0, "pusta wysokość (NULL) = 0 m")
        self.assertEqual(m.georeferencja, {"uklad": None, "x0": 636000, "y0": 488000, "rozmiarPola": 100})
        self.assertEqual(raport["kolumna_wysokosci"], "wysokosc_mean")

        # Przemysł w przykładzie sumuje się do 96% (76 + 20).
        self.assertEqual((raport["przeskalowane"], raport["maks_odchylenie"]), (25, 4))
        self.assertAlmostEqual(m.miasto[15 * 20 + 9].pokrycie["industrial"], 76 / 96 * 100, delta=0.01)

    def test_geojson_daje_to_samo_co_csv(self):
        a, _ = importuj(CSV)
        b, _ = importuj(GEOJSON, "siatka.geojson")
        self.assertEqual((pola(b), temperatury(b)), (pola(a), temperatury(a)))
        self.assertEqual(b.georeferencja["uklad"], "EPSG:2180")

    def test_kolejnosc_oczek_bom_i_crlf_nie_maja_znaczenia(self):
        wzorzec = pola(importuj(CSV)[0])
        self.assertEqual(pola(importuj(z_linii([NAGLOWEK, *reversed(OCZKA)]))[0]), wzorzec)
        self.assertEqual(pola(importuj("﻿" + CSV.replace("\n", "\r\n"))[0]), wzorzec)

    def test_srednik_i_przecinek_dziesietny(self):
        linie = [NAGLOWEK.replace(",", ";")]
        linie += [re.sub(r";(\d+);", r";\1,0;", oczko.replace(",", ";"), count=1) for oczko in OCZKA]
        self.assertEqual(pola(importuj(z_linii(linie))[0]), pola(importuj(CSV)[0]))

    def test_jawne_kolumny_wiersz_i_kolumna(self):
        linie = ["wiersz,kolumna,park,road"]
        linie += [f"{w},{k},90,10" if w < 10 else f"{w},{k},0,100" for w in range(20) for k in range(20)]
        m, raport = importuj(z_linii(linie))
        self.assertEqual((m.miasto[0].teren["id"], m.miasto[399].teren["id"]), ("park", "road"))
        self.assertIsNone(m.georeferencja)
        self.assertIsNone(raport["kolumna_wysokosci"])

    def test_wiersz_i_kolumna_razem_z_geometria(self):
        linie = [f"wiersz,kolumna,{NAGLOWEK}"]

        for oczko in OCZKA:
            _, left, top = map(float, oczko.split(",")[:3])
            linie.append(f"{(488000 - top) / 100:g},{(left - 636000) / 100:g},{oczko}")

        m, _ = importuj(z_linii(linie))
        self.assertEqual(m.georeferencja["x0"], 636000)
        self.assertEqual(pola(m), pola(importuj(CSV)[0]))

    def test_siatka_40_na_40(self):
        linie = ["wiersz,kolumna,park,road", *(f"{w},{k},{100 * (w < 10)},{100 * (w >= 10)}" for w in range(40) for k in range(40))]
        m, _ = importuj(z_linii(linie))
        self.assertEqual((m.n, sum(p.teren["id"] == "park" for p in m.miasto)), (40, 400))

    def test_ulamki_sa_zamieniane_na_procenty(self):
        m, raport = importuj(z_linii(["wiersz,kolumna,block,road", *(f"{i // 20},{i % 20},0.7,0.3" for i in range(400))]))
        self.assertTrue(raport["ulamki"])
        self.assertEqual(raport["przeskalowane"], 0)
        self.assertEqual(m.miasto[0].pokrycie, {"block": 70, "road": 30})

    def test_geojson_z_atrybutami_tylko_w_czesci_oczek(self):
        wzorzec, raport_wzorca = importuj(GEOJSON, "siatka.geojson")
        dane = json.loads(GEOJSON)

        # Bez pustych atrybutów, jak w plikach z części programów. Pierwsze oczko
        # w pliku nie ma większości typów, które mają inne.
        for f in dane["features"]:
            f["properties"] = {k: v for k, v in f["properties"].items() if v not in (None, 0)}

        self.assertLess(len(dane["features"][0]["properties"]), len(raport_wzorca["kolumny_pokrycia"]))
        m, raport = importuj(json.dumps(dane), "siatka.geojson")
        self.assertEqual((pola(m), raport), (pola(wzorzec), raport_wzorca))

    def test_za_mala_znana_czesc_oczka_jest_bledem(self):
        def siatka(block, road):
            return z_linii(["wiersz,kolumna,block,road",
                            *(f"{i // 20},{i % 20},{block if i == 7 else 70},{road if i == 7 else 30}" for i in range(400))])

        m, raport = importuj(siatka(30, 20))
        self.assertEqual((m.miasto[7].pokrycie, raport["przeskalowane"]), ({"block": 60, "road": 40}, 1))

        with self.assertRaisesRegex(BladModelu, "oczko #8 ma znane tylko 5.0% pokrycia"):
            importuj(siatka(5, 0))

        self.assertBlad("importLowCoverage", importuj, siatka(30, 19))

    def test_bez_wysokosci_losowana_z_ziarna(self):
        tekst = z_linii(linia.rsplit(",", 1)[0] for linia in (NAGLOWEK, *OCZKA))
        a, raport = importuj(tekst, ziarno=99)
        b, _ = importuj(tekst, ziarno=99)
        self.assertIsNone(raport["kolumna_wysokosci"])
        self.assertEqual((pola(a), temperatury(a)), (pola(b), temperatury(b)))

    def test_bledny_plik_nie_zmienia_mapy(self):
        kolumny = [linia.split(",") for linia in (NAGLOWEK, *OCZKA)]
        pierwsze = OCZKA[0].split(",")

        def z_pierwszym(oczko):
            return z_linii([NAGLOWEK, ",".join(oczko), *OCZKA[1:]])

        przypadki = [
            (z_linii([NAGLOWEK, *OCZKA[1:]]), "importBadCount"),
            (z_linii([NAGLOWEK, OCZKA[0], *OCZKA[:-1]]), "importDuplicate"),
            (z_linii(",".join(k[:5]) for k in kolumny), "importNoCoverage"),
            (z_linii(",".join(k[5:]) for k in kolumny), "importNoPosition"),
            (z_pierwszym(pierwsze[:5] + ["0"] * 10 + pierwsze[15:]), "importEmptyCell"),
            (z_pierwszym(pierwsze[:5] + ["-5"] + pierwsze[6:]), "importBadValue"),
            (z_pierwszym(pierwsze[:5] + ["abc"] + pierwsze[6:]), "importBadValue"),
            (z_pierwszym(pierwsze[:5] + ["nan"] + pierwsze[6:]), "importBadValue"),
            ('{"type": "Feature"}', "importBadFile"),
            ("{ nie json", "importBadFile"),
            ("", "importBadFile"),
        ]
        m = model(5)
        przed = m.serializuj_stan()

        for tekst, klucz in przypadki:
            self.assertBlad(klucz, m.importuj_z_qgis, tekst, "plik.csv")
            self.assertEqual(m.serializuj_stan(), przed, klucz)

    def test_siatka_w_stopniach_jest_odrzucona(self):
        dane = json.loads(GEOJSON)

        for f in dane["features"]:
            f["geometry"]["coordinates"] = [[[x / 1e5, y / 1e5] for x, y in p] for p in f["geometry"]["coordinates"]]

        self.assertBlad("importBadCellSize", Model().importuj_z_qgis, json.dumps(dane), "siatka.geojson")

    def test_georeferencja_w_zapisie(self):
        m, _ = importuj(GEOJSON, "siatka.geojson")
        b = odtworzony(przez_plik(m))
        self.assertEqual((b.georeferencja, temperatury(b)), (m.georeferencja, temperatury(m)))
        b.nowa_symulacja(None, 1)
        self.assertIsNone(b.georeferencja)


class WtyczkaQgis(TestModelu):
    """Wtyczka (qgis/symulator_uhi) musi znać te same typy terenu i siatkę."""

    def test_zgodnosc_danych(self):
        spec = importlib.util.spec_from_file_location("typy", PROJEKT / "qgis" / "symulator_uhi" / "typy.py")
        typy = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(typy)
        m = Model()

        self.assertEqual([(t[0], t[2]) for t in typy.TYPY_TERENU], [(t["id"], t["lcz"]) for t in TYPY_TERENU])
        self.assertEqual(typy.KOLORY_TYPOW, {t["id"]: t["kolor"] for t in TYPY_TERENU})
        self.assertEqual(sorted(typy.KOLEJNOSC_NAKLADANIA), sorted(m.tereny))
        self.assertLessEqual(set(typy.URBAN_ATLAS_2018.values()), set(m.tereny))
        self.assertEqual(typy.ROZMIARY_SIATKI, m.config["ROZMIARY_MIASTA"])
        self.assertEqual((typy.LICZBA_OCZEK, typy.BOK_OCZKA_M), (m.n, m.config["ROZMIAR_POLA_M"]))


if __name__ == "__main__":
    unittest.main()
