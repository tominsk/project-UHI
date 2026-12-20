"""Tło klimatyczne, kalendarz, pogoda i anomalie."""

import math
import unittest
from collections import Counter
from datetime import date

from uhi import Model
from uhi.klimat import _sezon_anomalii, poprawna_data, w_kalendarzu

from wspolne import (TestModelu, dokladny_rozruch, model, odtworzony, przez_plik, srednia, temperatury, tury)


def dni(od, do):
    return (date.fromisoformat(do) - date.fromisoformat(od)).days


class Kalendarz(TestModelu):
    def test_daty_pory_i_ich_czesci(self):
        m = model(data="2026-06-01")

        for data, pora, faza in [
            ("2026-06-01", "summer", "early"), ("2026-07-15", "summer", "mid"),
            ("2026-12-24", "winter", "early"), ("2027-01-10", "winter", "mid"),
            ("2027-02-28", "winter", "late"), ("2027-03-01", "spring", "early"),
        ]:
            d = m.kalendarz(dni("2026-06-01", data))
            self.assertEqual((d.data, d.pora, d.faza), (data, pora, faza))

    def test_lata_przestepne(self):
        m = model(data="2028-02-28")
        self.assertEqual((m.kalendarz(1).data, m.kalendarz(1).dzien_roku), ("2028-02-29", 60))
        self.assertEqual(m.kalendarz(2).data, "2028-03-01")
        self.assertEqual(model(data="2028-12-31").kalendarz(0).dzien_roku, 366)

    def test_nastepna_pora_przeskakuje_na_jej_pierwszy_dzien(self):
        m = model(data="2026-06-10")
        daty = []

        for _ in range(5):
            m.zmien_pore_roku()
            daty.append(m.kalendarz().data)

        self.assertEqual(daty, ["2026-09-01", "2026-12-01", "2027-03-01", "2027-06-01", "2027-09-01"])

        zima = model(data="2027-01-20")
        zima.zmien_pore_roku()
        self.assertEqual(zima.kalendarz().data, "2027-03-01")

    def test_nastepna_pora_to_symulacja_kazdego_dnia(self):
        a, b = model(data="2026-06-15"), model(data="2026-06-15")
        a.zmien_pore_roku()

        while b.kalendarz().data != "2026-09-01":
            b.nastepna_tura()

        self.assertEqual(a.serializuj_stan(), b.serializuj_stan())

    def test_po_przeskoku_do_zimy_miasto_nie_niesie_ciepla_lata(self):
        m = model(data="2026-06-01")
        m.zmien_pore_roku()
        m.zmien_pore_roku()
        self.assertEqual(m.kalendarz().data, "2026-12-01")
        self.assertLess(m.statystyki["delta_srednia"], 4)

    def test_poprawna_data(self):
        self.assertTrue(poprawna_data("2026-06-01"))

        for zla in ("2026-02-30", "1.06.2026", "2026-6-1", "20260601", "2026-06-01\n", "", None, 20260601):
            self.assertFalse(poprawna_data(zla), zla)

    def test_zapis_zachowuje_date_startowa(self):
        a = model(data="2026-03-15")
        a.nastepna_tura()
        plik = przez_plik(a)
        self.assertEqual(odtworzony(plik).kalendarz().data, "2026-03-16")

        del plik["dataStartowa"]      # starszy plik
        self.assertEqual(odtworzony(plik).data_startowa, a.config["DATA_STARTOWA"])


class Tlo(TestModelu):
    def test_krzywa_odtwarza_normy_miesieczne(self):
        m = model(data="2025-01-01")      # rok nieprzestępny
        srodki = [16, 45.5, 75, 105.5, 136, 166.5, 197, 228, 258.5, 289, 319.5, 350]
        bledy = []

        for srodek, norma in zip(srodki, m.klimat_tla["normyMiesieczne"]):
            t = (m.tlo_klimatyczne(math.floor(srodek) - 1) + m.tlo_klimatyczne(math.ceil(srodek) - 1)) / 2
            bledy.append(t - norma)
            self.assertLess(abs(t - norma), 1)

        self.assertLess(math.sqrt(srednia(b * b for b in bledy)), 0.5)

    def test_srednie_miesieczne_tla_rowne_normom(self):
        # W roku przestępnym od 29 lutego numer dnia roku jest o 1 większy, więc
        # tło wyprzedza kalendarz o dzień (wiosną i jesienią ok. 0,2°C).
        for rok, dni, tolerancja in ((2026, 365, 0.01), (2028, 366, 0.2)):
            m = model(data=f"{rok}-01-01")
            tla = {miesiac: [] for miesiac in range(1, 13)}

            for t in range(dni):
                tla[m.kalendarz(t).miesiac].append(m.tlo_klimatyczne(t))

            for miesiac, norma in enumerate(m.klimat_tla["normyMiesieczne"], 1):
                with self.subTest(rok=rok, miesiac=miesiac):
                    self.assertLess(abs(srednia(tla[miesiac]) - norma), tolerancja)

    def test_tlo_bez_skokow_takze_na_przelomie_roku(self):
        m = model(data="2027-07-01")       # obejmuje przełom roku i 29 lutego 2028
        tla = [m.tlo_klimatyczne(t) for t in range(800)]
        self.assertLess(max(abs(b - a) for a, b in zip(tla, tla[1:])), 0.25)

    def test_najcieplej_w_lipcu_najzimniej_w_styczniu(self):
        m = model(data="2026-01-01")
        tla = [m.tlo_klimatyczne(t) for t in range(365)]
        self.assertEqual(m.kalendarz(tla.index(max(tla))).miesiac, 7)
        self.assertEqual(m.kalendarz(tla.index(min(tla))).miesiac, 1)
        self.assertLess(min(tla), 0)
        self.assertTrue(19 < max(tla) < 21)

    def test_temperatura_docelowa_to_suma_skladnikow(self):
        m = model(data="2026-07-17")
        m.odswiez()

        for pole in m.miasto:
            s = pole.skladniki
            self.assertEqual(s["baza"], m.tlo_klimatyczne())
            suma = sum(s[k] for k in ("baza", "anomalia", "teren", "materialy", "zachmurzenie", "wiatr", "sasiedzi", "cien"))
            self.assertAlmostEqual(s["docelowa"], suma, delta=1e-9)

    def test_teren_podmiejski_w_stanie_ustalonym(self):
        m = model(data="2026-12-03")
        m.ustaw_klimat("mediumClouds", "strongWind")
        dokladny_rozruch(m)
        dzien_roku = m.kalendarz().dzien_roku
        oczekiwane = (m.tlo_klimatyczne() + m.modyfikator_zachmurzenia("mediumClouds", dzien_roku)
                      + m.modyfikator_wiatru("strongWind", dzien_roku))

        self.assertAlmostEqual(m.statystyki["odniesienie"], oczekiwane, delta=1e-6)
        self.assertAlmostEqual(m.statystyki["delta_srednia"],
                               m.statystyki["srednia"] - m.statystyki["odniesienie"], delta=1e-9)

    def test_teren_podmiejski_ma_bezwladnosc(self):
        m = model(data="2026-07-17")
        m.ustaw_klimat("mediumClouds", "noWind")
        dokladny_rozruch(m)
        przed = m.temperatura_odniesienia()

        m.ustaw_klimat("mediumClouds", "strongWind")      # równowaga spada o 4°C
        self.assertEqual(m.temperatura_odniesienia(), przed)
        spadek = przed - m.rownowaga_podmiejska()
        self.assertAlmostEqual(spadek, 4, delta=0.01)

        m.krok_czasu()
        b = m.wymiana["POJEMNOSC_BRZEGU"] / (m.wymiana["POJEMNOSC_BRZEGU"] + 2)
        self.assertAlmostEqual(przed - m.temperatura_odniesienia(), spadek * (1 - b), delta=1e-9)
        self.assertEqual(odtworzony(przez_plik(m)).temperatura_podmiejska, m.temperatura_podmiejska)


class Pogoda(TestModelu):
    def test_trwalosc_i_czestosci_zgodne_z_wagami(self):
        m = model(4242)
        ile = 4000
        pogoda = [m.pogoda_dnia(t) for t in range(ile)]
        powtorzone = sum(a == b for a, b in zip(pogoda, pogoda[1:])) / ile

        # Powtórzenie = trwałość albo nowe losowanie, które trafiło w to samo (1/12).
        trwalosc = m.pogoda["TRWALOSC"]
        self.assertAlmostEqual(powtorzone, trwalosc + (1 - trwalosc) / 12, delta=0.04)

        wiatry = Counter(p["wiatr"] for p in pogoda)
        self.assertEqual(set(wiatry), set(m.wiatr))
        for liczba in wiatry.values():
            self.assertAlmostEqual(liczba / ile, 0.25, delta=0.05)

    def test_zalezy_tylko_od_ziarna_i_dnia(self):
        m = model(99)
        self.assertEqual([m.pogoda_dnia(t) for t in range(50)],
                         [m.pogoda_dnia(t) for t in reversed(range(50))][::-1])

    def test_bezchmurnie_latem_cieplej_zima_zimniej(self):
        m = Model()
        self.assertGreater(m.modyfikator_zachmurzenia("lowClouds", 198), 1.9)
        self.assertLess(m.modyfikator_zachmurzenia("lowClouds", 15), -1.8)
        self.assertGreater(m.modyfikator_zachmurzenia("highClouds", 15), 1.8)

    def test_cisza_latem_grzeje_a_zimowy_wyz_daje_mroz(self):
        m = Model()
        self.assertGreater(m.modyfikator_wiatru("noWind", 198), 1.9)
        self.assertLess(m.modyfikator_wiatru("noWind", 15), -1.8)
        self.assertGreater(m.modyfikator_wiatru("strongWind", 15), 1.8)

        # Wyż (bezchmurnie i cicho) to najzimniejsza pogoda stycznia i najcieplejsza lipca.
        def wplyw(dzien_roku):
            return {(c, w): m.modyfikator_zachmurzenia(c, dzien_roku) + m.modyfikator_wiatru(w, dzien_roku)
                    for c in m.zachmurzenie for w in m.wiatr}

        zima, lato = wplyw(15), wplyw(198)
        self.assertEqual(min(zima, key=zima.get), ("lowClouds", "noWind"))
        self.assertEqual(max(lato, key=lato.get), ("lowClouds", "noWind"))

    def test_losowa_pogoda_nie_przesuwa_normy(self):
        m = Model()

        for tabela in (m.zachmurzenie, m.wiatr):
            self.assertAlmostEqual(sum(w["waga"] * w["modyfikator"] for w in tabela.values()), 0, delta=1e-12)

    def test_mnoznik_uhi(self):
        m = Model()
        self.assertAlmostEqual(srednia(m.wspolczynnik_uhi(c, w) for c in m.zachmurzenie for w in m.wiatr), 1, delta=1e-12)
        self.assertGreater(m.wspolczynnik_uhi("lowClouds", "noWind"), 1.5)
        self.assertLess(m.wspolczynnik_uhi("highClouds", "strongWind"), 0.5)

    def test_wyspa_ciepla_najsilniejsza_przy_ciszy_i_bez_chmur(self):
        m = model(data="2026-07-17")
        delty = []

        for pogoda in (("lowClouds", "noWind"), ("highClouds", "strongWind")):
            m.ustaw_klimat(*pogoda)
            m.temperatura_podmiejska = None
            dokladny_rozruch(m, 1e-9)
            delty.append(m.statystyki["delta_srednia"])

        silna, slaba = delty
        self.assertGreater(slaba, 0)
        self.assertGreater(silna, 3 * slaba)


class AnomaliaSynoptyczna(TestModelu):
    def test_odchylenie_autokorelacja_i_powtarzalnosc(self):
        m = model(777, data="2026-01-01")
        a = [m.anomalia_temperatury(t) for t in range(3650)]

        def sd(miesiace):
            x = [v for t, v in enumerate(a) if m.kalendarz(t).miesiac in miesiace]
            mu = srednia(x)
            return math.sqrt(srednia((v - mu) ** 2 for v in x))

        self.assertAlmostEqual(sd((6, 7, 8)), m.anomalia_ar1["SD_LATO"], delta=0.4)
        self.assertAlmostEqual(sd((12, 1, 2)), m.anomalia_ar1["SD_ZIMA"], delta=0.6)

        phi = sum(x * y for x, y in zip(a, a[1:])) / sum(x * x for x in a)
        self.assertAlmostEqual(phi, m.anomalia_ar1["AUTOKORELACJA"], delta=0.05)
        self.assertEqual(model(777, data="2026-01-01").anomalia_temperatury(500), a[500])

    def test_nie_zmienia_delty_i_jest_wylaczona_przy_recznej_pogodzie(self):
        a, b = model(5, data="2026-01-10"), model(5, data="2026-01-10")
        b.anomalia_ar1["SD_LATO"] = b.anomalia_ar1["SD_ZIMA"] = 0
        dokladny_rozruch(a)
        dokladny_rozruch(b)
        self.assertAlmostEqual(a.statystyki["delta_srednia"], b.statystyki["delta_srednia"], delta=1e-6)

        a.ustaw_klimat("mediumClouds", "mediumWind")
        self.assertEqual(a.miasto[0].skladniki["anomalia"], 0)


class AnomalieReczne(TestModelu):
    def test_dziala_dokladnie_w_swoich_dniach(self):
        m = model(3)
        m.dodaj_anomalie(start="2026-06-05", dni=3, wartosc=6)

        self.assertEqual([m.anomalia_dnia(t) == 6 for t in range(3, 8)], [False, True, True, True, False])
        self.assertEqual(m.anomalie[0].koniec, "2026-06-07")

    def test_podnosi_temperature_miasta_i_podmiejska_nie_delte(self):
        a, b = model(3), model(3)
        b.dodaj_anomalie(dni=10, wartosc=6)      # od dziś
        tury(a, 8)
        tury(b, 8)
        self.assertGreater(b.statystyki["srednia"] - a.statystyki["srednia"], 3)
        self.assertAlmostEqual(b.statystyki["delta_srednia"], a.statystyki["delta_srednia"], delta=0.05)

    def test_wymuszona_pogoda(self):
        m = model(3)
        m.dodaj_anomalie(dni=5, wartosc=6, pogoda={"zachmurzenie": "lowClouds", "wiatr": "noWind"})

        for _ in range(4):
            self.assertEqual((m.klimat.zachmurzenie, m.klimat.wiatr), ("lowClouds", "noWind"))
            m.nastepna_tura()

    def test_sila_z_wymuszona_pogoda_to_cale_odchylenie_od_normy(self):
        m = model(3)
        m.dodaj_anomalie(dni=5, wartosc=6, pogoda={"zachmurzenie": "lowClouds", "wiatr": "noWind"})

        def odchylenie():
            return m.rownowaga_podmiejska() - m.tlo_klimatyczne()

        self.assertAlmostEqual(odchylenie(), 6, delta=1e-9)
        self.assertGreater(m.modyfikatory_klimatu()["natezenie_uhi"], 2)      # wyspa ciepła nadal silna

        # Pogoda ustawiona ręcznie nie jest częścią fali, więc jej wpływ się dolicza.
        m.ustaw_klimat("lowClouds", "noWind")
        d = m.kalendarz().dzien_roku
        self.assertAlmostEqual(odchylenie(), 6 + m.modyfikator_zachmurzenia("lowClouds", d)
                               + m.modyfikator_wiatru("noWind", d), delta=1e-9)

        # Anomalia bez własnej pogody: zachmurzenie i wiatr działają jak zwykle.
        b = model(3)
        b.dodaj_anomalie(dni=5, wartosc=3)
        k = b.modyfikatory_klimatu()
        d = b.kalendarz().dzien_roku
        self.assertEqual(k["wiatr"], b.modyfikator_wiatru(b.klimat.wiatr, d))
        self.assertEqual(k["zachmurzenie"], b.modyfikator_zachmurzenia(b.klimat.zachmurzenie, d))

    def test_zmiana_zakonczenie_i_usuniecie(self):
        m = model(3)
        nr = m.dodaj_anomalie(dni=3, wartosc=-8)
        m.zmien_anomalie(nr, dni=10)
        self.assertEqual(m.anomalia_dnia(9), -8)
        self.assertBlad("anomalyBadDays", m.zmien_anomalie, nr, dni=0)
        self.assertEqual(m.anomalie[0].dni, 10, "błędna zmiana nie psuje anomalii")

        tury(m, 2)
        m.zakoncz_anomalie_dzis(nr)
        self.assertEqual(m.anomalie[0].dni, 3)
        self.assertNotEqual(m.anomalia_dnia(3), -8)

        m.usun_anomalie(nr)
        self.assertEqual(m.anomalie, [])
        self.assertBlad("anomalyBad", m.usun_anomalie, nr)

    def test_bledne_sa_odrzucane(self):
        m = model(3)

        for klucz, zla in [
            ("anomalyBadDays", {"dni": 0, "wartosc": 5}), ("anomalyBadDays", {"dni": 2.5, "wartosc": 5}),
            ("anomalyBadValue", {"dni": 3, "wartosc": 99}), ("anomalyBadValue", {"dni": 3, "wartosc": math.nan}),
            ("anomalyBadDate", {"dni": 3, "wartosc": 5, "start": "2026-02-30"}),
            ("anomalyBadDate", {"dni": 3, "wartosc": 5, "start": "9999-12-31"}),
            ("anomalyBadDate", {"dni": 3, "wartosc": 5, "start": "0001-01-01"}),
            ("anomalyBadWeather", {"dni": 3, "wartosc": 5, "pogoda": {"zachmurzenie": "x", "wiatr": "noWind"}}),
            ("anomalyBadWeather", {"dni": 3, "wartosc": 5, "pogoda": "wyż"}),
        ]:
            self.assertBlad(klucz, m.dodaj_anomalie, **zla)

        self.assertEqual(m.anomalie, [])

    def test_zapis_reset_i_nowe_miasto(self):
        a = model(3)
        a.dodaj_anomalie(start="2026-06-03", dni=4, wartosc=7, pogoda={"zachmurzenie": "lowClouds", "wiatr": "noWind"})
        tury(a, 2)
        plik = przez_plik(a)
        b = odtworzony(plik)
        self.assertEqual([x.do_zapisu() for x in b.anomalie], plik["anomalie"])

        tury(a, 1)
        tury(b, 1)
        self.assertEqual(temperatury(a), temperatury(b))

        a.resetuj_do_tury_zero()
        self.assertEqual(len(a.anomalie), 1)
        a.nowa_symulacja(None, 9)
        self.assertEqual(a.anomalie, [])

        plik["anomalie"] = [{"start": "2026-06-03", "dni": -1, "wartosc": 7}]
        self.assertBlad("loadBadAnomalies", Model().odtworz_stan, plik)


class LosoweFale(TestModelu):
    def test_czestosc_zakresy_i_sezon(self):
        m = model(11)
        w = m.losowe_anomalie["heatWave"]
        lat = 2000
        liczba = 0

        for rok in range(2000, 2000 + lat):
            fala = m.losowa_fala("heatWave", rok)

            if fala:
                liczba += 1
                self.assertTrue(w["dniMin"] <= fala.dni <= w["dniMax"])
                self.assertTrue(w["silaMin"] <= fala.wartosc <= w["silaMax"])
                self.assertTrue(f"{rok}-06-01" <= fala.start and fala.koniec <= f"{rok}-08-31")

        self.assertAlmostEqual(liczba / lat, w["szansa"] / 100, delta=0.04)

        for rok in range(2000, 2200):
            fala = m.losowa_fala("coldWave", rok)

            if fala:
                self.assertTrue(f"{rok}-12-01" <= fala.start and fala.koniec < f"{rok + 1}-03-01")

    def test_zastepuje_ar1_wymusza_pogode_a_szansa_0_ja_wylacza(self):
        m = next(m for m in map(model, range(1, 100)) if m.losowa_fala("heatWave", 2026))
        fala = m.losowa_fala("heatWave", 2026)
        tura = dni("2026-06-01", fala.start)
        self.assertEqual(m.anomalia_dnia(tura), fala.wartosc)

        tury(m, tura)
        self.assertEqual(m.klimat.wiatr, fala.pogoda["wiatr"])

        # ręczna anomalia ma pierwszeństwo
        nr = m.dodaj_anomalie(dni=1, wartosc=-2)
        self.assertEqual(m.anomalia_dnia(tura), -2)

        m.zastosuj_parametry({"anomalie.heatWave.szansa": 0})
        m.usun_anomalie(nr)
        self.assertNotEqual(m.anomalia_dnia(tura), fala.wartosc)

    def test_srednia_sezonu_z_falami_rowna_normie(self):
        m = model(11)
        lat = 3000

        for typ, miesiac in (("heatWave", 7), ("coldWave", 1)):
            suma = ile = 0

            for rok in range(2000, 2000 + lat):
                fala = m.losowa_fala(typ, rok)
                dlugosc = _sezon_anomalii(m.losowe_anomalie[typ]["pora"], rok)[1]
                dni_fali = fala.dni if fala else 0
                tura = dni(m.data_startowa, f"{rok + (miesiac == 1)}-{miesiac:02}-15")
                suma += dni_fali * (fala.wartosc if fala else 0) + (dlugosc - dni_fali) * m.korekta_normy(tura)
                ile += dlugosc

            with self.subTest(typ):
                self.assertAlmostEqual(suma / ile, 0, delta=0.03)

    def test_pogoda_na_krancach_kalendarza(self):
        for rok in (Model().config["MIN_ROK"], Model().config["MAKS_ROK"] - 1):
            for dzien in ("01-01", "07-15", "12-31"):
                data = f"{rok}-{dzien}"
                self.assertTrue(w_kalendarzu(data))
                m = model(1, data=data)
                m.resetuj_do_tury_zero()
                self.assertTrue(math.isfinite(m.statystyki["srednia"]))

        self.assertFalse(w_kalendarzu("9000-01-01"))
        self.assertFalse(w_kalendarzu("8999-12-31", 1))
        self.assertFalse(w_kalendarzu("0999-12-31"))

    def test_korekta_normy_tylko_w_sezonie_fal(self):
        m = model(1)
        self.assertLess(m.korekta_normy(dni(m.data_startowa, "2026-07-15")), 0)          # chłodniej: były upały
        self.assertGreater(m.korekta_normy(dni(m.data_startowa, "2027-01-15")), 0)       # cieplej: były mrozy
        self.assertEqual(m.korekta_normy(dni(m.data_startowa, "2026-10-15")), 0)

        m.zastosuj_parametry({"anomalie.heatWave.szansa": 0})
        self.assertEqual(m.korekta_normy(dni(m.data_startowa, "2026-07-15")), 0)

        # Fale przez całą zimę: nie ma dni, które mogłyby je wyrównać.
        m.zastosuj_parametry({"anomalie.coldWave.szansa": 100, "anomalie.coldWave.dniMin": 90,
                              "anomalie.coldWave.dniMax": 90})
        self.assertEqual(m.korekta_normy(dni(m.data_startowa, "2027-01-15")), 0)


if __name__ == "__main__":
    unittest.main()
