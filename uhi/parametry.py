"""Ręczna zmiana parametrów modelu.

Każdy parametr wpływający na obliczenia ma jeden wpis: tabelę i klucz, które
zmienia, oraz dozwolony zakres. Format zmian {id: wartość} jest ten sam co w polu
"parametry" scenariuszy i w pliku zapisu mapy.

Model.zmienione_parametry zawiera tylko wartości RÓŻNE od domyślnych.
zastosuj_parametry() zawsze zaczyna od domyślnych, więc kolejność zmian nie ma
znaczenia, a powrót do domyślnych to zastosuj_parametry({}).

UWAGA: parametry zmienione ręcznie nie mają źródła w literaturze. Wyniki z nimi
nadają się do analizy wrażliwości, a w pracy trzeba je podawać z listą zmian
(zapis mapy i metadane.json ją zawierają).
"""

import math
from dataclasses import dataclass

from .bledy import BladModelu
from .liczby import bez_ulamka, jest_calkowita, jest_liczba
from .materialy import MATERIAL_STANDARDOWY


@dataclass
class Parametr:
    id: str
    tabela: dict           # tabela modelu, którą parametr zmienia
    klucz: str
    min: float
    max: float
    jednostka: str = ""
    calkowita: bool = False

    def odczytaj(self):
        return self.tabela[self.klucz]

    def ustaw(self, wartosc):
        self.tabela[self.klucz] = wartosc


class WagaNaroznikow(Parametr):
    """Jedna wartość dla czterech kierunków po przekątnej (tabela = KIERUNKI_SASIADOW)."""

    def _narozne(self):
        return [kierunek for kierunek in self.tabela if kierunek[0] and kierunek[1]]

    def odczytaj(self):
        return self._narozne()[0][2]

    def ustaw(self, wartosc):
        for kierunek in self._narozne():
            kierunek[2] = wartosc


def _lista_parametrow(m):
    P = Parametr
    lista = [
        # tło klimatyczne
        P("tlo.srednia", m.klimat_tla, "srednia", -30, 40, "°C"),
        P("tlo.amplituda", m.klimat_tla, "amplituda", 0, 30, "°C"),
        P("tlo.dzienMaksimum", m.klimat_tla, "dzienMaksimum", 1, 366, "d"),

        P("tlo.mnoznikAmplitudyDobowej", m.doba, "MNOZNIK", 0, 3),

        # wymiana ciepła z sąsiadami i teren podmiejski
        P("wymiana.dyfuzja", m.wymiana, "WSPOLCZYNNIK_DYFUZJI", 0, 1, "1/d"),
        WagaNaroznikow("wymiana.wagaNaroznikow", m.kierunki, "", 0, 1),
        P("wymiana.pojemnoscBrzegu", m.wymiana, "POJEMNOSC_BRZEGU", 0, 100),
        P("wymiana.modyfikatorBrzegu", m.wymiana, "MODYFIKATOR_BRZEGU", -10, 10, "°C"),

        # pogoda i anomalia synoptyczna AR(1)
        P("pogoda.trwalosc", m.pogoda, "TRWALOSC", 0, 0.99),
        P("pogoda.anomaliaLato", m.anomalia_ar1, "SD_LATO", 0, 15, "°C"),
        P("pogoda.anomaliaZima", m.anomalia_ar1, "SD_ZIMA", 0, 15, "°C"),
        P("pogoda.anomaliaAutokorelacja", m.anomalia_ar1, "AUTOKORELACJA", 0, 0.99),
    ]

    for tabela in (m.zachmurzenie, m.wiatr):
        for klucz, wpis in tabela.items():
            lista += [
                P(f"pogoda.{klucz}.modyfikator", wpis, "modyfikator", -20, 20, "°C"),
                P(f"pogoda.{klucz}.natezenieUHI", wpis, "natezenieUHI", 0, 10),
                P(f"pogoda.{klucz}.amplitudaDobowa", wpis, "amplitudaDobowa", 0, 10),
                P(f"pogoda.{klucz}.waga", wpis, "waga", 0, 100),
            ]

    # losowe fale upałów i mrozów
    for typ, wpis in m.losowe_anomalie.items():
        lista += [
            P(f"anomalie.{typ}.szansa", wpis, "szansa", 0, 100, "%"),
            P(f"anomalie.{typ}.silaMin", wpis, "silaMin", -20, 20, "°C"),
            P(f"anomalie.{typ}.silaMax", wpis, "silaMax", -20, 20, "°C"),
            P(f"anomalie.{typ}.dniMin", wpis, "dniMin", 1, 90, "d", True),
            P(f"anomalie.{typ}.dniMax", wpis, "dniMax", 1, 90, "d", True),
        ]

    lista += [
        # progi i cień
        P("progi.przegrzanie", m.config, "PROG_PRZEGRZANIA", -50, 60, "°C"),
        P("progi.upal", m.config, "PROG_UPALU", -50, 60, "°C"),
        P("progi.nocTropikalna", m.config, "PROG_NOCY_TROPIKALNEJ", -50, 60, "°C"),
        P("progi.wysokoscCienia", m.config, "PROG_WYSOKOSCI_CIENIA", 0, 1000, "m"),
        P("progi.karaCienia", m.config, "KARA_CIENIA", -10, 10, "°C"),

        # materiały dachów, nawierzchni i elewacji
        P("materialy.wplywAlbedoLato", m.wplyw_albedo, "lato", 0, 20, "°C"),
        P("materialy.wplywAlbedoZima", m.wplyw_albedo, "zima", 0, 20, "°C"),
        P("materialy.skutekNocny", m.skutek_dobowy, "NOC", 0, 2),
        P("materialy.naslonecznienieElewacjiLato", m.elewacja, "naslonecznienieLato", 0, 2),
        P("materialy.naslonecznienieElewacjiZima", m.elewacja, "naslonecznienieZima", 0, 2),
        P("materialy.ucieczkaOdbitego", m.elewacja, "ucieczkaOdbitego", 0, 1),
    ]

    for materialy in m.materialy.values():
        for id_materialu, wpis in materialy.items():
            if id_materialu != MATERIAL_STANDARDOWY:
                lista += [
                    P(f"materialy.{id_materialu}.albedo", wpis, "albedo", 0, 1),
                    P(f"materialy.{id_materialu}.chlodzenie", wpis, "chlodzenie", 0, 10, "°C"),
                ]

    for teren in m.typy_terenu:
        przedrostek = f"teren.{teren['id']}"
        lista += [
            P(f"{przedrostek}.lato", teren["modyfikator"], "lato", -10, 10, "°C"),
            P(f"{przedrostek}.zima", teren["modyfikator"], "zima", -10, 10, "°C"),
            P(f"{przedrostek}.amplitudaLato", teren["amplituda"], "lato", -10, 10, "°C"),
            P(f"{przedrostek}.amplitudaZima", teren["amplituda"], "zima", -10, 10, "°C"),
            P(f"{przedrostek}.pojemnosc", teren, "pojemnoscCieplna", 0, 100),
            P(f"{przedrostek}.minWysokosc", teren, "minWysokosc", 0, 1000, "m", True),
            P(f"{przedrostek}.maxWysokosc", teren, "maxWysokosc", 0, 1000, "m", True),
        ]

    return lista


class ParametryMixin:
    def _przygotuj_parametry(self):
        self.parametry = {p.id: p for p in _lista_parametrow(self)}
        self.domyslne_parametry = self.wartosci_parametrow()
        self.zmienione_parametry = {}

    def wartosci_parametrow(self):
        """{id: obecna wartość} wszystkich parametrów."""
        return {p.id: p.odczytaj() for p in self.parametry.values()}

    def sprawdz_parametry(self, nadpisania):
        """Zestaw zmian nałożony na wartości domyślne; BladModelu, gdy jest
        niepoprawny. Niczego nie zmienia."""
        if not isinstance(nadpisania, dict):
            raise BladModelu("paramBadFile")

        wartosci = dict(self.domyslne_parametry)

        for id_parametru, wartosc in nadpisania.items():
            p = self.parametry.get(id_parametru)

            if p is None:
                raise BladModelu("paramUnknown", id=id_parametru)

            poprawna = (jest_liczba(wartosc) and p.min <= wartosc <= p.max
                        and (not p.calkowita or jest_calkowita(wartosc)))

            if not poprawna:
                raise BladModelu("paramOutOfRangeInt" if p.calkowita else "paramOutOfRange",
                                 id=p.id, wartosc=wartosc, min=p.min, max=p.max)

            wartosci[p.id] = bez_ulamka(wartosc)

        for typ in self.tereny:
            od, do = wartosci[f"teren.{typ}.minWysokosc"], wartosci[f"teren.{typ}.maxWysokosc"]

            if od > do:
                raise BladModelu("paramHeights", teren=typ, min=od, max=do)

        for typ in self.losowe_anomalie:
            for pole in ("sila", "dni"):
                od, do = wartosci[f"anomalie.{typ}.{pole}Min"], wartosci[f"anomalie.{typ}.{pole}Max"]

                if od > do:
                    raise BladModelu("paramAnomalyRange", typ=typ, min=od, max=do)

        for grupa, tabela in (("zachmurzenie", self.zachmurzenie), ("wiatr", self.wiatr)):
            if not any(wartosci[f"pogoda.{klucz}.waga"] > 0 for klucz in tabela):
                raise BladModelu("paramWeights", grupa=grupa)

        # Stabilność schematu jawnego (config.py, WYMIANA_CIEPLA): dla każdego
        # pola k · Σw ≤ b_min, gdzie Σw = 4 + 4 · waga narożnych.
        suma_wag = 4 + 4 * wartosci["wymiana.wagaNaroznikow"]
        pojemnosci = [wartosci[f"teren.{typ}.pojemnosc"] for typ in self.tereny]
        b_min = min(c / (c + 2) for c in pojemnosci)
        k = wartosci["wymiana.dyfuzja"]

        if k * suma_wag > b_min + 1e-12:
            raise BladModelu("paramUnstable", k=k, maks=math.floor(b_min / suma_wag * 10000) / 10000)

        return wartosci

    def zastosuj_parametry(self, nadpisania):
        """Ustawia domyślne + nadpisania. Nie liczy temperatur — po zmianie
        wywołaj np. resetuj_do_tury_zero()."""
        wartosci = self.sprawdz_parametry(nadpisania)

        for p in self.parametry.values():
            p.ustaw(wartosci[p.id])

        self.zmienione_parametry = {
            id_parametru: wartosc for id_parametru, wartosc in wartosci.items()
            if wartosc != self.domyslne_parametry[id_parametru]
        }
