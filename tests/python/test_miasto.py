"""Dyfuzja, klasy LCZ, materiały, parametry, dzielnice i gotowe miasta."""

import json
import math
import unittest

from uhi import Model
from uhi.materialy import MATERIALY, POWIERZCHNIE_TERENU, standardowe_materialy
from uhi.miasta import GOTOWE_MIASTA, LEGENDA_PLANU, ULICA, dodaj_ulice, dzielnice_planu, plan_miasta, pola_planu, polozenie_planu, ulice_planu
from uhi.model import SKLADNIKI
from uhi.otoczenia import OTOCZENIA
from uhi.teren import KLASY_LCZ

from wspolne import TestModelu, dokladny_rozruch, model, odtworzony, przez_plik, srednia, temperatury, tury

N = 20
LIPIEC, STYCZEN = 198, 15
LATO = range(152, 244)                            # VI–VIII, dzień roku 1 = 1 stycznia
ZIMA = [*range(335, 366), *range(1, 60)]          # XII–II


def mat(dach="standard", nawierzchnia="standard", elewacja="standard"):
    return {"dach": dach, "nawierzchnia": nawierzchnia, "elewacja": elewacja}


class Dyfuzja(TestModelu):
    @staticmethod
    def jednolite(typ):
        """Miasto w 100% z jednego typu, bez cienia (zależy od losowej wysokości)."""
        m = Model()
        m.config["PROG_WYSOKOSCI_CIENIA"] = math.inf
        m.nowa_symulacja({typ: 100}, 1)
        m.ustaw_klimat("mediumClouds", "mediumWind")
        return m

    def test_schemat_jest_stabilny_dla_kazdego_terenu(self):
        m = Model()

        for teren in m.typy_terenu:
            b = teren["pojemnoscCieplna"] / (teren["pojemnoscCieplna"] + 2)
            self.assertLessEqual((1 - b) + 6 * m.wymiana["WSPOLCZYNNIK_DYFUZJI"], 1, teren["id"])

    def test_brak_artefaktu_krawedzi(self):
        m = self.jednolite("block")
        m.wymiana["MODYFIKATOR_BRZEGU"] = m.miasto[0].skladniki["teren"]      # brzeg = ten sam teren
        dokladny_rozruch(m)
        self.assertLess(max(temperatury(m)) - min(temperatury(m)), 1e-6)

    def test_rozklad_symetryczny_najcieplej_w_srodku(self):
        m = self.jednolite("block")
        dokladny_rozruch(m)
        t = temperatury(m)

        for w in range(N):
            for k in range(N):
                self.assertAlmostEqual(t[w * N + k], t[k * N + w], delta=1e-6)
                self.assertAlmostEqual(t[w * N + k], t[(N - 1 - w) * N + k], delta=1e-6)

        self.assertTrue(t[0] < t[10] < t[10 * N + 10], "narożnik < krawędź < środek")

    def test_stan_ustalony_miedzy_rownowaga_a_brzegiem(self):
        for ziarno in (1, 2, 3):
            m = model(ziarno)
            dokladny_rozruch(m)
            granice = [m.temperatura_odniesienia()]
            granice += [p.skladniki["docelowa"] - p.skladniki["sasiedzi"] for p in m.miasto]

            for pole in m.miasto:
                self.assertTrue(min(granice) - 1e-9 <= pole.temperatura <= max(granice) + 1e-9)
                self.assertAlmostEqual(pole.skladniki["docelowa"], pole.temperatura, delta=1e-6)

    def test_jezioro_nie_wychladza_sie_samo(self):
        m = self.jednolite("water")
        dokladny_rozruch(m)

        for pole in m.miasto:
            self.assertGreaterEqual(pole.temperatura, pole.skladniki["docelowa"] - pole.skladniki["sasiedzi"] - 1e-9)


class Lcz(TestModelu):
    def setUp(self):
        self.m = Model()

    def test_kazdy_teren_ma_klase_modyfikator_i_zrodlo(self):
        for teren in self.m.typy_terenu:
            self.assertIn(teren["lcz"], KLASY_LCZ)
            self.assertRegex(teren["zrodloModyfikatora"], r"^(pomiar|szacunek): .{20,}")

    def test_srednia_sezonowa_rowna_danym(self):
        for teren in self.m.typy_terenu:
            for dni, pora in ((LATO, "lato"), (ZIMA, "zima")):
                self.assertAlmostEqual(srednia(self.m.modyfikator_terenu(teren, d) for d in dni),
                                       teren["modyfikator"][pora], delta=0.02, msg=teren["id"])

    def test_kolejnosc_klas_i_woda(self):
        t = self.m.tereny

        for pora in ("lato", "zima"):
            self.assertTrue(t["block"]["modyfikator"][pora] > t["house"]["modyfikator"][pora] > 0)

        self.assertLess(self.m.modyfikator_terenu(t["water"], LIPIEC), 0)
        self.assertGreater(self.m.modyfikator_terenu(t["water"], STYCZEN), 0)

    def test_laka_jest_terenem_odniesienia(self):
        m = model(5, {"meadow": 50, "block": 50})
        laka = next(i for i, p in enumerate(m.miasto) if p.teren["id"] == "meadow")

        self.assertEqual([m.modyfikator_terenu(m.tereny["meadow"], d) for d in (LIPIEC, STYCZEN)], [0, 0])
        self.assertEqual((m.miasto[laka].pokrycie, m.miasto[laka].wysokosc), ({"meadow": 100}, 0))
        self.assertEqual(m.statystyki["udzial_terenu"]["meadow"], 50)
        # w statystykach liczy się jako zieleń, bez wpływu na średnią wysokość zabudowy
        self.assertEqual(m.statystyki_pol([laka])["powierzchnie"], {"zielen": 100, "woda": 0, "uszczelniona": 0})

    def test_wysokosci_w_zakresach_klas(self):
        zakres = {typ: (t["minWysokosc"], t["maxWysokosc"]) for typ, t in self.m.tereny.items()}
        self.assertEqual((zakres["house"], zakres["block"]), ((3, 10), (10, 25)))
        self.assertTrue(zakres["highrise"][0] > 25 and zakres["skyscraper"][0] > 25)

    def test_intensywnosc_uhi_rzedu_pomiarow(self):
        m = model(11, {"block": 35, "house": 35, "park": 15, "forest": 5, "water": 5, "industrial": 5})
        m.data_startowa = "2027-01-01"
        m.resetuj_do_tury_zero()
        delty = [m.statystyki["delta_srednia"]]

        for _ in range(364):
            m.nastepna_tura()
            delty.append(m.statystyki["delta_srednia"])

        self.assertTrue(0 < srednia(delty) < 1.5)
        self.assertGreater(srednia(delty[d - 1] for d in LATO), srednia(delty[d - 1] for d in ZIMA))


class Materialy(TestModelu):
    def test_standardowe_daja_dokladnie_zero(self):
        m = Model()

        for typ in m.tereny:
            for dzien in (STYCZEN, LIPIEC):
                self.assertEqual(m.modyfikator_materialow({typ: 100}, standardowe_materialy(), dzien), 0)

    def test_wzor(self):
        m = Model()
        lato, zima = m.wplyw_albedo["lato"], m.wplyw_albedo["zima"]
        kappa = (lato + zima) / 2 + (lato - zima) / 2 / 0.8989 * math.cos(2 * math.pi * (LIPIEC - 197.8) / 365.25)
        wynik = m.modyfikator_materialow({"block": 70, "road": 30}, mat("coolRoof"), LIPIEC)
        self.assertAlmostEqual(wynik, -0.7 * 0.55 * kappa * (0.65 - 0.20), delta=1e-3)

    def test_jasne_i_zielone_chlodza_ciemne_grzeja(self):
        m = Model()

        def efekt(materialy, dzien):
            return m.modyfikator_materialow({"block": 100}, materialy, dzien)

        for chlodny in (mat("coolRoof"), mat("greenRoof"), mat("tileRoof"), mat(nawierzchnia="concrete"),
                        mat(nawierzchnia="coolPavement"), mat(nawierzchnia="grassPaver"),
                        mat(elewacja="lightPlaster")):
            self.assertLess(efekt(chlodny, LIPIEC), efekt(chlodny, STYCZEN))
            self.assertLessEqual(efekt(chlodny, STYCZEN), 0)

        self.assertGreater(efekt(mat("darkRoof"), LIPIEC), 0)
        self.assertGreater(efekt(mat(nawierzchnia="asphalt"), LIPIEC), 0)

        for elewacja in ("darkFacade", "brickFacade", "glassFacade"):
            self.assertGreater(efekt(mat(elewacja=elewacja), LIPIEC), 0)

        # Zielona elewacja jest ciemniejsza od typowej: latem chłodzi
        # parowaniem, zimą (bez parowania) minimalnie grzeje.
        self.assertLess(efekt(mat(elewacja="greenFacade"), LIPIEC), 0)
        self.assertTrue(0 < efekt(mat(elewacja="greenFacade"), STYCZEN) < 0.05)

    def test_elewacje_wzor_i_porownanie_z_dachami(self):
        m = Model()
        tynk = mat(elewacja="lightPlaster")

        def efekt(typ, materialy, dzien):
            return m.modyfikator_materialow({typ: 100}, materialy, dzien)

        def sezonowo(lato, zima):
            return (lato + zima) / 2 + (lato - zima) / 2 / 0.8989 * math.cos(2 * math.pi * (LIPIEC - 197.8) / 365.25)

        # 2 · H/W · (1 − λB) · κ · nasłonecznienie · ucieczka · różnica albedo
        self.assertAlmostEqual(efekt("block", tynk, LIPIEC),
                               -2 * 1.4 * 0.45 * sezonowo(3, 0.5) * sezonowo(0.25, 0.5) * 0.5 * (0.60 - 0.30), delta=1e-4)

        def wobec_dachu(dzien):
            return efekt("block", tynk, dzien) / efekt("block", mat("coolRoof"), dzien)

        self.assertTrue(0.05 < wobec_dachu(LIPIEC) < 0.35)
        self.assertGreater(wobec_dachu(STYCZEN), wobec_dachu(LIPIEC))      # zimą Słońce jest nisko
        self.assertLess(efekt("skyscraper", tynk, LIPIEC), efekt("block", tynk, LIPIEC))
        self.assertLess(efekt("block", tynk, LIPIEC), efekt("house", tynk, LIPIEC))
        self.assertEqual(efekt("road", tynk, LIPIEC), 0)                   # droga nie ma ścian

    def test_parametry_elewacji(self):
        m = Model()
        przed = m.modyfikator_materialow({"block": 100}, mat(elewacja="lightPlaster"), LIPIEC)
        m.nowa_symulacja(None, 1)
        m.zastosuj_parametry({"materialy.ucieczkaOdbitego": 1})
        po = m.modyfikator_materialow({"block": 100}, mat(elewacja="lightPlaster"), LIPIEC)
        self.assertAlmostEqual(po, 2 * przed)

    def test_udzialy_w_zakresach_klasy_lcz(self):
        m = Model()

        def w_zakresie(udzial, zakres):
            od, do = (zakres[1:], 100) if zakres.startswith(">") else zakres.split("–")
            return float(od) <= udzial * 100 <= float(do)

        for typ, powierzchnie in POWIERZCHNIE_TERENU.items():
            klasa = KLASY_LCZ[m.tereny[typ]["lcz"]]
            dach = powierzchnie.get("dach", {}).get("udzial")
            nawierzchnia = powierzchnie["nawierzchnia"]["udzial"]
            self.assertTrue(dach is None or w_zakresie(dach, klasa["lambdaB"]), typ)
            self.assertTrue(w_zakresie(nawierzchnia, klasa["lambdaI"]), typ)
            self.assertLessEqual((dach or 0) + nawierzchnia, 1)

    def test_chlodne_dachy_obnizaja_temperature(self):
        a, b = model(7, {"block": 100}), model(7, {"block": 100})
        self.assertEqual(b.zmien_materialy(range(400), {"dach": "coolRoof"}), {"zmienione": 400, "pominiete": 0})
        a.resetuj_do_tury_zero()
        b.resetuj_do_tury_zero()
        self.assertTrue(0.05 < a.statystyki["srednia"] - b.statystyki["srednia"] < 1.5)

    def test_pomijanie_pol_i_bledne_dane(self):
        m = model(7, {"block": 100})
        m.zmien_teren([0], "water")
        m.zmien_teren([1], "park")      # 10% drogi: nawierzchnia tak, dach nie
        przed = m.serializuj_stan()

        self.assertBlad("brakPowierzchni", m.zmien_materialy, [0], {"dach": "coolRoof"})
        self.assertBlad("material", m.zmien_materialy, [2], {"dach": "asphalt"})
        self.assertBlad("material", m.zmien_materialy, [2], {"sciana": "coolRoof"})
        self.assertBlad("brakZmiany", m.zmien_materialy, [2], {})
        self.assertBlad("brakZaznaczenia", m.zmien_materialy, [], {"dach": "coolRoof"})
        self.assertBlad("poleSpozaSiatki", m.zmien_materialy, [-1], {"dach": "coolRoof"})
        self.assertBlad("poleSpozaSiatki", m.zmien_teren, [400], "park")
        self.assertEqual(m.serializuj_stan(), przed)

        wynik = m.zmien_materialy([0, 1, 2], {"dach": "coolRoof", "nawierzchnia": "concrete"})
        self.assertEqual(wynik, {"zmienione": 2, "pominiete": 1})
        self.assertEqual(m.miasto[1].materialy, mat("standard", "concrete"))
        self.assertEqual(m.miasto[2].materialy, mat("coolRoof", "concrete"))

    def test_cofnij_gdy_pole_podano_dwa_razy(self):
        a, b = model(1, {"block": 100}), model(1, {"block": 100})
        przed = a.serializuj_stan()["miasto"]

        a.zmien_teren([5, 7, 5], "park")
        b.zmien_teren([5, 7], "park")
        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

        a.cofnij()
        self.assertEqual(a.serializuj_stan()["miasto"], przed)
        a.ponow()
        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

        wynik = a.zmien_materialy([0, 0, 1], {"dach": "coolRoof"})
        self.assertEqual(wynik, {"zmienione": 2, "pominiete": 0})

    def test_nieznany_teren_w_pokryciu_jest_bledem(self):
        m = model(1)
        przed = m.serializuj_stan()
        self.assertBlad("teren", m.zastosuj_pokrycie, [0], {"park": 100, "parc": 50})
        self.assertBlad("wartosc", m.zastosuj_pokrycie, [0], {"park": 100, "road": "10"})
        self.assertEqual(m.serializuj_stan(), przed)

    def test_cofnij_ponow_i_zmiana_terenu(self):
        m = model(7, {"block": 100})

        def dach():
            return m.miasto[5].materialy["dach"]

        m.zmien_materialy([5], {"dach": "coolRoof"})
        m.cofnij()
        self.assertEqual(dach(), "standard")
        m.ponow()
        self.assertEqual(dach(), "coolRoof")
        m.zmien_teren([5], "house")
        self.assertEqual(dach(), "standard")
        m.cofnij()
        self.assertEqual(dach(), "coolRoof")

    def test_zapis_i_nieznany_material(self):
        a = model(7, {"block": 100})
        a.zmien_materialy([3], {"dach": "greenRoof", "nawierzchnia": "grassPaver", "elewacja": "brickFacade"})
        plik = przez_plik(a)
        self.assertEqual(plik["wersja"], 8)
        self.assertEqual(odtworzony(plik).miasto[3].materialy, mat("greenRoof", "grassPaver", "brickFacade"))

        # Wersja 7: jeszcze bez elewacji.
        plik["wersja"] = 7
        for pole in plik["miasto"]:
            del pole["materialy"]["elewacja"]
        self.assertEqual(odtworzony(plik).miasto[3].materialy, mat("greenRoof", "grassPaver"))

        plik["wersja"] = 6
        del plik["miasto"][3]["materialy"]
        plik["miasto"][4]["materialy"] = {"dach": "zloto", "nawierzchnia": 5}
        b = odtworzony(plik)
        self.assertEqual([b.miasto[3].materialy, b.miasto[4].materialy], [mat(), mat()])


class Parametry(TestModelu):
    def test_bez_zmian(self):
        m = model(7)
        self.assertEqual(m.wartosci_parametrow(), m.domyslne_parametry)
        self.assertEqual(m.zmienione_parametry, {})
        self.assertEqual(m.domyslne_parametry["teren.block.lato"], 1.1)
        self.assertEqual(m.domyslne_parametry["wymiana.wagaNaroznikow"], 0.5)

    def test_kazdy_parametr_da_sie_ustawic_i_nie_wplywa_na_inne_modele(self):
        m = Model()

        for p in m.parametry.values():
            nowa = min(p.max, p.odczytaj() + 1) if p.calkowita else (p.min + p.max) / 2
            p.ustaw(nowa)
            self.assertEqual(m.wartosci_parametrow()[p.id], nowa, p.id)

        self.assertEqual(Model().wartosci_parametrow(), m.domyslne_parametry)

    def test_cieplejsza_zabudowa_podnosi_delte(self):
        a, b = model(7), model(7)
        b.zastosuj_parametry({"teren.block.lato": 3})
        b.resetuj_do_tury_zero()

        self.assertEqual(b.zmienione_parametry, {"teren.block.lato": 3})
        self.assertGreater(b.statystyki["srednia"], a.statystyki["srednia"])
        self.assertGreater(b.statystyki["delta_srednia"], a.statystyki["delta_srednia"])

    def test_bledne_sa_odrzucane(self):
        m = model(7)
        m.zastosuj_parametry({"tlo.srednia": 12})
        przed = m.wartosci_parametrow()

        for nadpisania, klucz in [
            ({"nie.ma.takiego": 1}, "paramUnknown"),
            ({"teren.park.lato": 99}, "paramOutOfRange"),
            ({"teren.park.lato": "1"}, "paramOutOfRange"),
            ({"teren.park.lato": True}, "paramOutOfRange"),
            ({"teren.park.lato": math.nan}, "paramOutOfRange"),
            ({"teren.house.minWysokosc": 2.5}, "paramOutOfRangeInt"),
            ({"teren.house.minWysokosc": 50}, "paramHeights"),
            ({"anomalie.heatWave.dniMin": 12}, "paramAnomalyRange"),
            ({"pogoda.lowClouds.waga": 0, "pogoda.mediumClouds.waga": 0, "pogoda.highClouds.waga": 0}, "paramWeights"),
            ({"wymiana.dyfuzja": 0.2}, "paramUnstable"),
            ([1, 2], "paramBadFile"),
        ]:
            self.assertBlad(klucz, m.zastosuj_parametry, nadpisania)
            self.assertEqual(m.wartosci_parametrow(), przed)
            self.assertEqual(m.zmienione_parametry, {"tlo.srednia": 12})

    def test_granica_stabilnosci(self):
        m = Model()
        # lądy C = 1,2 -> b = 0,375; Σw = 4 + 4 · 0,5 = 6 -> k_maks = 0,0625
        m.sprawdz_parametry({"wymiana.dyfuzja": 0.0625})
        self.assertBlad("paramUnstable", m.sprawdz_parametry, {"wymiana.dyfuzja": 0.063})
        m.sprawdz_parametry({"wymiana.dyfuzja": 0.09, "wymiana.wagaNaroznikow": 0})

    def test_zmiany_sie_nie_kumuluja(self):
        a, b = model(11), model(11)
        b.zastosuj_parametry({"teren.road.lato": 2, "wymiana.dyfuzja": 0.05, "wymiana.wagaNaroznikow": 0.25})
        self.assertEqual([w for dy, dx, w in b.kierunki if dy and dx], [0.25] * 4)

        b.zastosuj_parametry({"teren.water.zima": 1})
        self.assertEqual(b.zmienione_parametry, {"teren.water.zima": 1})
        self.assertEqual(b.tereny["road"]["modyfikator"]["lato"], 0.6)

        b.zastosuj_parametry({})
        b.resetuj_do_tury_zero()
        tury(a, 20)
        tury(b, 20)
        self.assertEqual(temperatury(a), temperatury(b))

    def test_zapis_przenosi_parametry_a_bledne_nie_zmieniaja_stanu(self):
        a = model(5)
        a.zastosuj_parametry({"teren.block.lato": 2, "tlo.srednia": 10})
        a.resetuj_do_tury_zero()
        tury(a, 1)
        plik = przez_plik(a)
        self.assertEqual(plik["parametry"], {"teren.block.lato": 2, "tlo.srednia": 10})

        b = odtworzony(plik)
        self.assertEqual(b.zmienione_parametry, plik["parametry"])
        tury(a, 1)
        tury(b, 1)
        self.assertEqual(temperatury(a), temperatury(b))

        przed = b.serializuj_stan()
        plik["parametry"] = {"teren.block.lato": 50}
        self.assertBlad("loadBadParams", b.odtworz_stan, plik)
        self.assertEqual(b.serializuj_stan(), przed)


class Generator(TestModelu):
    def test_liczba_pol_zgodna_z_udzialami(self):
        udzialy = {"park": 7.25, "block": 50.1, "house": 42.65}
        m = model(3, udzialy)
        liczby = m.rozdziel_pola(udzialy)
        self.assertEqual(sum(liczby.values()), 400)
        self.assertEqual((liczby["park"], liczby["water"]), (29, 0))

        for typ, liczba in liczby.items():
            self.assertEqual(sum(p.teren["id"] == typ for p in m.miasto), liczba)

    def test_zle_udzialy(self):
        m = model(3)
        przed = m.serializuj_stan()
        self.assertBlad("suma", m.nowa_symulacja, {"park": 50})
        self.assertBlad("wartosc", m.nowa_symulacja, {"parking": 100})
        self.assertBlad("wartosc", m.nowa_symulacja, {"park": 150, "house": -50})
        self.assertEqual(m.serializuj_stan(), przed)

    def test_droga_tylko_jako_czesc_pokrycia(self):
        m = model(3)
        self.assertNotIn("road", {p.teren["id"] for p in m.miasto})
        self.assertGreater(m.statystyki["udzial_terenu"]["road"], 0)

        przed = m.serializuj_stan()
        self.assertBlad("tylkoPokrycie", m.nowa_symulacja, {"park": 50, "road": 50})
        self.assertBlad("tylkoPokrycie", m.zmien_teren, [0], "road")
        self.assertEqual(m.serializuj_stan(), przed)

        # duży parking: wpisany ręcznie, przechodzi też przez zapis
        m.zastosuj_pokrycie([0], {"road": 90, "park": 10})
        self.assertEqual(odtworzony(przez_plik(m)).miasto[0].teren["id"], "road")
        m.nowa_symulacja({"park": 100, "road": 0}, 1)

    def test_powierzchnia(self):
        self.assertEqual(model(1).statystyki["powierzchnia_ha"], 400)

    def test_wlasne_pokrycie(self):
        m = model(1)
        m.zastosuj_pokrycie([7], {"house": 40, "park": 60})
        self.assertEqual((m.miasto[7].teren["id"], m.miasto[7].wysokosc), ("park", 0))
        self.assertBlad("suma", m.zastosuj_pokrycie, [7], {"house": 40})

    def test_pokrycie_z_zachowana_wysokoscia(self):
        m = model(1)
        pole = next(i for i, p in enumerate(m.miasto) if p.wysokosc > 0)    # pierwsze pole z zabudową
        wysokosc = m.miasto[pole].wysokosc
        licznik = m.licznik_edycji

        m.zastosuj_pokrycie([pole], {"park": 100}, zachowaj_wysokosc=True)
        self.assertEqual((m.miasto[pole].teren["id"], m.miasto[pole].wysokosc), ("park", wysokosc))
        self.assertEqual(m.licznik_edycji, licznik)     # nic nie losowano

        m.cofnij()
        self.assertEqual(m.miasto[pole].wysokosc, wysokosc)


class Wysokosc(TestModelu):
    def test_wysokie_pole_zacienia_sasiada(self):
        m = model(1, {"park": 100})
        m.config["KARA_CIENIA"] = -1       # domyślnie 0: cień nie zmienia temperatury
        prog = m.config["PROG_WYSOKOSCI_CIENIA"]
        kierunek = m.config["KIERUNEK_CIENIA"]
        pole = 5 * m.n + 5
        sasiad = pole + kierunek["dy"] * m.n + kierunek["dx"]

        m.zmien_wysokosc([pole], prog - 1)
        self.assertFalse(m.miasto[sasiad].w_cieniu)
        bez_cienia = m.miasto[sasiad].skladniki["docelowa"]

        m.zmien_wysokosc([pole], prog)
        self.assertEqual(m.miasto[pole].wysokosc, prog)
        self.assertTrue(m.miasto[sasiad].w_cieniu)
        self.assertLess(m.miasto[sasiad].skladniki["docelowa"], bez_cienia)

    def test_zmienia_tylko_wysokosc_podanych_pol(self):
        m = model(1)
        przed = przez_plik(m)
        m.zmien_wysokosc([0, 7], 33.5)
        po = przez_plik(m)
        self.assertEqual(po["losowanie"], przed["losowanie"])      # niczego nie losuje

        for i in (0, 7):
            self.assertEqual(po["miasto"][i].pop("wysokosc"), 33.5)
            przed["miasto"][i].pop("wysokosc")

        self.assertEqual(po["miasto"], przed["miasto"])

    def test_cofnij_ponow_i_zapis(self):
        m = model(1)
        przed = m.miasto[3].wysokosc
        m.zmien_wysokosc([3], 120)
        self.assertEqual(odtworzony(przez_plik(m)).miasto[3].wysokosc, 120)
        m.cofnij()
        self.assertEqual(m.miasto[3].wysokosc, przed)
        m.ponow()
        self.assertEqual(m.miasto[3].wysokosc, 120)

    def test_bledna_wysokosc_niczego_nie_zmienia(self):
        m = model(1)
        przed = przez_plik(m)

        for zla in (-1, m.config["MAKS_WYSOKOSC"] + 1, None, "12", True, float("nan")):
            self.assertBlad("fieldHeight", m.zmien_wysokosc, [0], zla)

        self.assertBlad("brakZaznaczenia", m.zmien_wysokosc, [], 10)
        self.assertEqual(przez_plik(m), przed)
        self.assertFalse(m.mozna_cofnac)

        for dobra in (0, m.config["MAKS_WYSOKOSC"]):
            m.zmien_wysokosc([0], dobra)
            self.assertEqual(m.miasto[0].wysokosc, dobra)


class Wklejanie(TestModelu):
    def test_wklejone_pola_sa_jak_wzor(self):
        m = model(1)
        a = m.utworz_dzielnice("green", "", [3])
        m.zastosuj_pokrycie([0], {"park": 30, "block": 60, "road": 10})
        m.zmien_materialy([0], {"dach": "coolRoof"})
        m.zmien_wysokosc([0], 12.5)
        przed = przez_plik(m)
        w = m.miasto[0]

        m.wklej_pole([3, 4], w.pokrycie, w.materialy, w.wysokosc)

        for i in (3, 4):
            p = m.miasto[i]
            self.assertEqual((p.teren["id"], p.pokrycie, p.materialy, p.wysokosc),
                             ("block", w.pokrycie, w.materialy, 12.5))
            self.assertIsNot(p.pokrycie, w.pokrycie)

        self.assertEqual(m.miasto[3].dzielnica, a.id)     # dzielnica zostaje
        self.assertTrue(m.cofnij())                       # jedna operacja
        self.assertEqual(przez_plik(m), przed)

    def test_zly_wzor_niczego_nie_zmienia(self):
        m = model(1)
        p = m.miasto[0]
        przed = przez_plik(m)

        self.assertBlad("suma", m.wklej_pole, [1], {"park": 50}, p.materialy, 1)
        self.assertBlad("material", m.wklej_pole, [1], p.pokrycie, {"dach": "coolRoof"}, 1)
        self.assertBlad("material", m.wklej_pole, [1], p.pokrycie, {**p.materialy, "dach": "zloto"}, 1)
        self.assertBlad("fieldHeight", m.wklej_pole, [1], p.pokrycie, p.materialy, -1)
        self.assertBlad("brakZaznaczenia", m.wklej_pole, [], p.pokrycie, p.materialy, 1)
        self.assertEqual(przez_plik(m), przed)


class Dzielnice(TestModelu):
    def test_tworzenie_przypisanie_statystyki_i_usuwanie(self):
        m = model(1)
        a = m.utworz_dzielnice("residential", "  Osiedle   Nad Rzeką ")
        b = m.utworz_dzielnice("residential")
        self.assertEqual((a.nazwa, a.numer, b.numer), ("Osiedle Nad Rzeką", 1, 2))
        self.assertNotEqual(a.kolor, b.kolor)
        self.assertBlad("typDzielnicy", m.utworz_dzielnice, "zoo")

        m.przypisz_dzielnice(range(40), a.id)
        stat = m.statystyki_dzielnic["dzielnice"]
        self.assertEqual((stat[a.id]["liczba_pol"], stat[a.id]["udzial_miasta"]), (40, 10))
        self.assertIsNone(stat[b.id])
        self.assertAlmostEqual(sum(stat[a.id]["powierzchnie"].values()), 100)
        self.assertEqual(m.statystyki_dzielnic["bez_dzielnicy"]["liczba_pol"], 360)

        self.assertEqual(m.usun_dzielnice(a.id), 40)
        self.assertBlad("dzielnica", m.przypisz_dzielnice, [0], a.id)

    def test_cofniecie_usuniecia_dzielnicy(self):
        m = model(1)
        a, b, c = (m.utworz_dzielnice("residential", nazwa) for nazwa in "ABC")
        m.przypisz_dzielnice(range(40), a.id)
        m.przypisz_dzielnice(range(40, 50), b.id)
        przed = przez_plik(m)

        m.usun_dzielnice(b.id)
        po = przez_plik(m)
        self.assertTrue(m.cofnij())
        self.assertEqual(przez_plik(m), przed)            # też kolejność, nazwa, numer i kolor
        self.assertEqual(m.statystyki_dzielnic["dzielnice"][b.id]["liczba_pol"], 10)
        self.assertTrue(m.ponow())
        self.assertEqual(przez_plik(m), po)

        # Wcześniejsze edycje są cofalne dalej, bez pól wskazujących na nieistniejącą dzielnicę.
        for _ in range(3):
            self.assertTrue(m.cofnij())
        self.assertFalse(m.mozna_cofnac)
        self.assertEqual({p.dzielnica for p in m.miasto}, {None})
        self.assertEqual(m.dzielnice, [a, b, c])

    def test_dzielnica_od_razu_z_polami(self):
        m = model(1)
        a = m.utworz_dzielnice("green", "Stara")
        m.przypisz_dzielnice([0, 1], a.id)
        przed = przez_plik(m)

        b = m.utworz_dzielnice("residential", "Nowa", [1, 2, 2])
        self.assertEqual([m.miasto[i].dzielnica for i in range(4)], [a.id, b.id, b.id, None])
        self.assertEqual(m.statystyki_dzielnic["dzielnice"][b.id]["liczba_pol"], 2)
        po = przez_plik(m)

        self.assertTrue(m.cofnij())
        self.assertEqual(przez_plik(m), przed)
        self.assertTrue(m.ponow())
        self.assertEqual(przez_plik(m), po)

        self.assertBlad("poleSpozaSiatki", m.utworz_dzielnice, "green", "", [-1])
        self.assertEqual(przez_plik(m), po)               # błąd nie zostawia pustej dzielnicy

    def test_zmiana_nazwy_i_koloru(self):
        m = model(1)
        a = m.utworz_dzielnice("green", "Park", [5])
        m.zmien_dzielnice(a.id, "  Park   Miejski ", "#ABCDEF")
        self.assertEqual((a.nazwa, a.kolor, a.numer), ("Park Miejski", "#abcdef", 1))

        self.assertBlad("kolorDzielnicy", m.zmien_dzielnice, a.id, "X", "red")
        self.assertBlad("dzielnica", m.zmien_dzielnice, 99, "X", "#000000")
        self.assertEqual(a.nazwa, "Park Miejski")

    def test_cofniecie_usuniecia_pustej_dzielnicy(self):
        m = model(1)
        a = m.utworz_dzielnice("green")
        self.assertEqual(m.usun_dzielnice(a.id), 0)
        self.assertTrue(m.cofnij())
        self.assertEqual(m.dzielnice, [a])

    def test_przywrocona_dzielnica_nie_powtarza_numeru_i_koloru(self):
        m = model(1)
        a = m.utworz_dzielnice("residential")
        m.usun_dzielnice(a.id)
        b = m.utworz_dzielnice("residential")             # ten sam numer i kolor co usunięta
        m.cofnij()
        self.assertEqual({d.id for d in m.dzielnice}, {a.id, b.id})
        self.assertEqual(len({d.numer for d in m.dzielnice}), 2)
        self.assertEqual(len({d.kolor for d in m.dzielnice}), 2)

    def test_stary_zapis_z_typem_zamiast_id(self):
        plik = przez_plik(model(1))
        plik["wersja"] = 1
        plik["miasto"][0]["district"] = "industrial"
        plik["miasto"][1]["district"] = "cityCenter"
        m = odtworzony(plik)
        self.assertEqual([d.typ for d in m.dzielnice], ["cityCenter", "industrial"])
        self.assertEqual([p.dzielnica for p in m.miasto[:3]], [2, 1, None])


class StanModelu(TestModelu):
    """Zakładka „Panel ekspercki”: Model.stan_modelu()."""

    def miasto(self):
        m = model(3)
        m.config["KARA_CIENIA"] = -1       # domyślnie 0: cień nie byłby sprawdzony
        m.zmien_materialy([0, 1, 2], {"dach": "coolRoof"})
        tury(m, 5)
        return m

    def test_skladniki_sumuja_sie_do_docelowej(self):
        m = self.miasto()
        srednie = m.stan_modelu()["skladniki"]

        for s in (srednie, *(pole.skladniki for pole in m.miasto)):
            self.assertAlmostEqual(sum(s[k] for k in SKLADNIKI), s["docelowa"], 9)

        for k in (*SKLADNIKI, "docelowa"):
            self.assertAlmostEqual(srednie[k], srednia(pole.skladniki[k] for pole in m.miasto), 9)

    def test_wielkosci_z_rownan(self):
        m = self.miasto()
        stan = m.stan_modelu()
        odchylenia = [abs(pole.temperatura - pole.skladniki["docelowa"]) for pole in m.miasto]

        self.assertEqual(stan["dzien_roku"], 157)                    # tura 5 = 6 czerwca
        self.assertEqual(stan["natezenie_uhi"], m.wspolczynnik_uhi(m.klimat.zachmurzenie, m.klimat.wiatr))
        self.assertEqual(stan["podmiejska_docelowa"], m.rownowaga_podmiejska())
        self.assertEqual(odchylenia[stan["najdalsze_pole"]], max(odchylenia))
        self.assertAlmostEqual(stan["srednie_odchylenie"], srednia(odchylenia), 9)

        lad, woda = stan["bezwladnosc"]
        self.assertAlmostEqual(lad["b"], 0.375)
        self.assertEqual((len(lad["tereny"]), woda["tereny"]), (len(m.typy_terenu) - 1, ["water"]))

    def test_tylko_odczyt(self):
        m = self.miasto()
        przed = przez_plik(m)
        m.stan_modelu()
        self.assertEqual(przez_plik(m), przed)


class GotoweMiasta(TestModelu):
    @staticmethod
    def wczytaj(id_miasta, rozmiar=None):
        m = Model()
        m.wczytaj_gotowe_miasto(id_miasta, rozmiar=rozmiar)
        return m

    def test_plany_pokrycia_materialy_i_dzielnice(self):
        self.assertEqual(len({g["id"] for g in GOTOWE_MIASTA}), len(GOTOWE_MIASTA))

        for gotowe in GOTOWE_MIASTA:
            with self.subTest(gotowe["id"]):
                for teksty in (gotowe["nazwa"], gotowe["opis"], *(d["nazwa"] for d in gotowe["dzielnice"])):
                    self.assertTrue(teksty["pl"] and teksty["en"])

                self.assertEqual([len(wiersz) for wiersz in gotowe["plan"]], [N] * N)
                self.assertLessEqual(set("".join(gotowe["plan"])), {*LEGENDA_PLANU, ULICA})
                self.assertLessEqual(set("".join(plan_miasta(gotowe, 60))), set(LEGENDA_PLANU))

                m = self.wczytaj(gotowe["id"])
                typy = pola_planu(gotowe)

                for pole, typ in zip(m.miasto, typy):
                    self.assertEqual(sum(pole.pokrycie.values()), 100)
                    self.assertEqual((pole.teren["id"], max(pole.pokrycie, key=pole.pokrycie.get)), (typ, typ))
                    self.assertTrue(all(pole.materialy[r] in MATERIALY[r] for r in MATERIALY))
                    self.assertTrue(pole.dzielnica is not None or typ == "water")

                # Ustawienia podane dla typu, którego nie ma na planie, to literówka.
                for klucz in ("pokrycia", "wysokosci", "materialy"):
                    self.assertLessEqual(set(gotowe.get(klucz, {})), set(pola_planu(gotowe, 60)))

                # Żadna dzielnica nie jest pusta ani nie ma uciętej nazwy.
                self.assertTrue(all(m.statystyki_dzielnic["dzielnice"].values()))
                self.assertEqual([d.nazwa for d in m.dzielnice], [d["nazwa"]["pl"] for d in gotowe["dzielnice"]])

                kopia = Model()
                self.assertEqual(kopia.odtworz_stan(przez_plik(m)), 0)
                self.assertEqual(json.dumps(kopia.serializuj_stan()), json.dumps(m.serializuj_stan()))

    def test_duze_mapy_maja_ten_sam_srodek_i_kompletne_otoczenie(self):
        for gotowe in GOTOWE_MIASTA:
            plan60 = plan_miasta(gotowe, 60)

            for n in (40, 60):
                with self.subTest(gotowe["id"], n=n):
                    plan = plan_miasta(gotowe, n)
                    (od, od_k), duza_mapa = polozenie_planu(gotowe, n), polozenie_planu(gotowe, 60)
                    w, k = duza_mapa[0] - od, duza_mapa[1] - od_k
                    self.assertEqual([len(wiersz) for wiersz in plan], [n] * n)
                    self.assertEqual([wiersz[od_k:od_k + N] for wiersz in plan[od:od + N]], plan_miasta(gotowe))
                    self.assertEqual(plan, [wiersz[k:k + n] for wiersz in plan60[w:w + n]])

                    m = self.wczytaj(gotowe["id"], n)
                    self.assertEqual((m.n, len(m.miasto)), (n, n * n))
                    self.assertEqual([p.teren["id"] for p in m.miasto], pola_planu(gotowe, n))

                    for pole in m.miasto:
                        self.assertEqual(sum(pole.pokrycie.values()), 100)
                        self.assertEqual(max(pole.pokrycie, key=pole.pokrycie.get), pole.teren["id"])
                        self.assertTrue(pole.dzielnica is not None or pole.teren["id"] == "water")

                    # Dzielnice środka są te same co na małej mapie, nazwy się nie powtarzają.
                    self.assertTrue(all(m.statystyki_dzielnic["dzielnice"].values()))
                    nazwy = [d.nazwa for d in m.dzielnice]
                    self.assertEqual(len(set(nazwy)), len(nazwy))
                    self.assertEqual(nazwy, [opis["nazwa"]["pl"] for opis, _ in dzielnice_planu(gotowe, n)])
                    mala, duza = self.wczytaj(gotowe["id"]), {d.id: d.nazwa for d in m.dzielnice}
                    nazwy_malej = {d.id: d.nazwa for d in mala.dzielnice}

                    for i, pole in enumerate(mala.miasto):
                        j = (i // N + od) * n + i % N + od_k
                        self.assertEqual(duza.get(m.miasto[j].dzielnica), nazwy_malej.get(pole.dzielnica))

            # Na największej mapie widać wszystkie dzielnice otoczenia.
            self.assertEqual(len(dzielnice_planu(gotowe, 60)),
                             len(OTOCZENIA[gotowe["id"]]["dzielnice"]) + len(gotowe["dzielnice"]))

    def test_male_miasto_jest_niskie_a_morze_nie_dominuje(self):
        m = self.wczytaj("maleMiasto")
        wyzsze = [p for p in m.miasto if p.teren["zabudowa"] and p.wysokosc > 10]
        domy = [p for p in m.miasto if p.teren["id"] == "house"]
        self.assertTrue(5 <= len(wyzsze) <= 15 and len(domy) > 250)
        self.assertLessEqual(max(p.wysokosc for p in m.miasto), 16)

        nadmorskie = next(g for g in GOTOWE_MIASTA if g["id"] == "miastoNadmorskie")

        for n in (20, 40, 60):
            plan = plan_miasta(nadmorskie, n)
            self.assertTrue(0.19 < "".join(plan).count("W") / n ** 2 <= 0.25, n)

            # Prosty brzeg: morze to pełne wiersze od północy, zaraz pod nimi sam ląd.
            morze = plan.index(next(wiersz for wiersz in plan if wiersz != "W" * n))
            self.assertTrue(morze > 0 and "W" not in plan[morze])

    def test_laki_w_gotowych_miastach(self):
        for gotowe in GOTOWE_MIASTA:
            with self.subTest(gotowe["id"]):
                self.assertIn("L", "".join(plan_miasta(gotowe, 60)))
                # „Betonowe śródmieście” jest wariantem bez zieleni.
                self.assertEqual("L" in "".join(gotowe["plan"]), gotowe["id"] != "betonowe")

    def test_ulica_zabiera_czesc_pola_a_nie_cale(self):
        self.assertEqual(dodaj_ulice({"block": 70, "road": 20, "park": 10}, {"road": 100}),
                         {"block": 56, "road": 36, "park": 8})
        self.assertEqual(dodaj_ulice({"water": 100}, {"road": 80, "park": 20}),
                         {"water": 80, "road": 16, "park": 4})

        for gotowe in GOTOWE_MIASTA:
            with self.subTest(gotowe["id"]):
                m = self.wczytaj(gotowe["id"])
                ulice = ulice_planu(gotowe)
                self.assertEqual(ulice, [znak == ULICA for znak in "".join(gotowe["plan"])])

                for pole, z_ulica in zip(m.miasto, ulice):
                    self.assertNotEqual(pole.teren["id"], "road")
                    self.assertTrue(not z_ulica or 15 < pole.pokrycie["road"] < 50)

    def test_ta_sama_pogoda_i_fala_upalow_od_8_lipca(self):
        przebiegi = []

        for gotowe in GOTOWE_MIASTA:
            m = self.wczytaj(gotowe["id"])
            self.assertEqual(m.kalendarz().data, "2026-07-01")
            przebieg = []

            for _ in range(15):
                m.nastepna_tura()
                przebieg.append((m.klimat.zachmurzenie, m.klimat.wiatr, m.anomalia_dnia()))

            przebiegi.append(przebieg)

        self.assertTrue(all(p == przebiegi[0] for p in przebiegi))
        self.assertEqual(przebiegi[0][6], ("lowClouds", "noWind", 6))      # tura 7 = 8 lipca

    def test_zastepuje_poprzedni_stan_a_bledne_go_nie_zmienia(self):
        m = model(5)
        m.ustaw_klimat("highClouds", "strongWind")
        m.nastepna_tura()
        m.wczytaj_gotowe_miasto("stareMiasto")
        self.assertEqual(m.serializuj_stan(), self.wczytaj("stareMiasto").serializuj_stan())

        przed = m.serializuj_stan()
        self.assertBlad("miasto", m.wczytaj_gotowe_miasto, "atlantyda")
        self.assertBlad("ziarno", m.wczytaj_gotowe_miasto, "zielone", -1)
        self.assertEqual(m.serializuj_stan(), przed)

    def test_betonowe_i_zielone_te_same_budynki_zielone_chlodniejsze(self):
        for n in (20, 40, 60):
            with self.subTest(n=n):
                self.porownaj_betonowe_i_zielone(n)

    def porownaj_betonowe_i_zielone(self, n):
        a, b = self.wczytaj("betonowe", n), self.wczytaj("zielone", n)

        for przed, po in zip(a.miasto, b.miasto):
            if przed.teren["zabudowa"] or po.teren["zabudowa"]:
                typ = przed.teren["id"]
                self.assertEqual((po.teren["id"], po.wysokosc, po.pokrycie[typ]), (typ, przed.wysokosc, przed.pokrycie[typ]))

        for _ in range(14):
            a.nastepna_tura()
            b.nastepna_tura()
            self.assertLess(b.statystyki["srednia"], a.statystyki["srednia"])


class RozmiarSiatki(TestModelu):
    def test_generator_w_kazdym_rozmiarze(self):
        m = Model()

        for n in (60, 100, 20, 40):
            m.nowa_symulacja({"park": 25, "block": 75}, 3, n)
            self.assertEqual((m.n, m.statystyki["powierzchnia_ha"]), (n, n * n))
            self.assertEqual(sum(p.teren["id"] == "park" for p in m.miasto), n * n // 4)

        m.nowa_symulacja(None, 3)
        self.assertEqual(m.n, N)                # bez rozmiaru: domyślny

    def test_niedozwolony_rozmiar_nie_zmienia_stanu(self):
        m = model(4)
        przed = m.serializuj_stan()

        for zly in (0, 30, 20.5, "40", -20, True, [40]):
            self.assertBlad("rozmiar", m.nowa_symulacja, None, 1, zly)
            self.assertBlad("rozmiar", m.wczytaj_gotowe_miasto, "zielone", rozmiar=zly)

        # Plany gotowych miast są narysowane tylko do 60 x 60.
        self.assertBlad("rozmiar", m.wczytaj_gotowe_miasto, "zielone", rozmiar=100)
        self.assertEqual((m.n, m.serializuj_stan()), (N, przed))

    def test_najwieksza_mapa_przez_plik(self):
        m = Model()
        m.nowa_symulacja(None, 3, 100)
        m.nastepna_tura()
        kopia = odtworzony(przez_plik(m))
        self.assertEqual((kopia.n, kopia.serializuj_stan()), (100, m.serializuj_stan()))

    def test_zapis_duzej_mapy_i_zla_liczba_pol(self):
        m = Model()
        m.wczytaj_gotowe_miasto("stareMiasto", rozmiar=40)
        m.nastepna_tura()
        plik = przez_plik(m)
        kopia = model(1)                        # wcześniej inna siatka
        kopia.odtworz_stan(plik)
        self.assertEqual((kopia.n, kopia.serializuj_stan()), (40, m.serializuj_stan()))

        m.nastepna_tura()
        kopia.nastepna_tura()
        self.assertEqual(temperatury(kopia), temperatury(m))

        self.assertBlad("loadBadSize", kopia.odtworz_stan, {**plik, "miasto": plik["miasto"][:900]})
        self.assertEqual(kopia.n, 40)

    def test_jednolite_duze_miasto_jest_symetryczne(self):
        m = Model()
        m.config["PROG_WYSOKOSCI_CIENIA"] = float("inf")
        m.nowa_symulacja({"block": 100}, 1, 40)
        dokladny_rozruch(m)
        t = temperatury(m)

        for w in range(40):
            for k in range(40):
                self.assertAlmostEqual(t[w * 40 + k], t[(39 - w) * 40 + k], delta=1e-8)
                self.assertAlmostEqual(t[w * 40 + k], t[k * 40 + w], delta=1e-8)

        self.assertLess(t[0], t[20 * 40 + 20])


if __name__ == "__main__":
    unittest.main()
