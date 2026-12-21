"""Kalendarz, pogoda, anomalie i teren podmiejski.

Wzory i źródła liczb: komentarze w config.py oraz docs/model.md.
"""

import math
import re
from dataclasses import dataclass
from datetime import date
from typing import NamedTuple, Optional

from . import losowanie
from .bledy import BladModelu
from .config import CONFIG, FAZY_PORY, KOLEJNOSC_POR, LIMITY_ANOMALII, POCZATEK_PORY
from .liczby import jest_calkowita, jest_liczba, zaokraglij
from .losowanie import Strumien, losowa_z
from .teren import cos_roczny


# --- Daty --------------------------------------------------------------------

def poprawna_data(tekst):
    """"2026-06-01" -> True; "2026-02-30", "1.06.2026" -> False."""
    if not isinstance(tekst, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", tekst):
        return False

    try:
        date.fromisoformat(tekst)
        return True
    except ValueError:
        return False


def numer_dnia(tekst):
    """Data jako liczba dni, do odejmowania i porównań."""
    return date.fromisoformat(tekst).toordinal()


def data_dnia(numer):
    return date.fromordinal(numer).isoformat()


def w_kalendarzu(tekst, dni=0):
    """Czy poprawna data tekst i dzień o dni późniejszy mieszczą się w latach
    MIN_ROK–MAKS_ROK. Poza nimi moduł datetime (lata 1–9999) zgłasza wyjątek
    w środku obliczeń, np. przy szukaniu zimy zaczętej rok wcześniej."""
    start = numer_dnia(tekst)
    return date(CONFIG["MIN_ROK"], 1, 1).toordinal() <= start \
        and start + dni < date(CONFIG["MAKS_ROK"], 1, 1).toordinal()


class Dzien(NamedTuple):
    data: str            # "RRRR-MM-DD"
    rok: int
    miesiac: int         # 1–12
    dzien: int
    dzien_roku: int      # 1–366
    pora: str            # spring | summer | autumn | winter
    faza: str            # early | mid | late


@dataclass
class Klimat:
    """Same klucze; modyfikatory biorą się z tabel ZACHMURZENIE i WIATR."""
    zachmurzenie: str = "mediumClouds"
    wiatr: str = "mediumWind"
    reczny: bool = False       # True = pogoda ustawiona ręcznie, nie losuje się w kolejnych turach


# --- Anomalie ------------------------------------------------------------------

@dataclass
class Anomalia:
    """Fala upałów / mrozów: od dnia start przez dni dni (start + dni − 1 włącznie)."""
    start: str
    dni: int
    wartosc: float                     # °C
    pogoda: Optional[dict] = None      # None albo {"zachmurzenie", "wiatr"}
    id: int = 0                        # 0 = fala losowa (spoza listy self.anomalie)
    typ: Optional[str] = None          # tylko fale losowe: heatWave | coldWave

    @property
    def koniec(self):
        """Ostatni dzień anomalii ("RRRR-MM-DD")."""
        return data_dnia(numer_dnia(self.start) + self.dni - 1)

    def trwa(self, numer):
        od = numer_dnia(self.start)
        return od <= numer < od + self.dni

    def do_zapisu(self):
        return {
            "start": self.start,
            "dni": self.dni,
            "wartosc": self.wartosc,
            "pogoda": self.pogoda and dict(self.pogoda),
        }


def _sezon_anomalii(pora, rok):
    """Numer pierwszego dnia i długość sezonu, który zaczyna się w roku rok."""
    if pora == "winter":
        start, koniec = date(rok, 12, 1), date(rok + 1, 3, 1)
    else:
        start, koniec = date(rok, 6, 1), date(rok, 9, 1)

    return start.toordinal(), (koniec - start).days


def _srednia_wazona(tabela, pole):
    """Średnia wartości pola tabeli pogody ważona wagami losowania."""
    suma = 0
    wagi = 0

    for wpis in tabela.values():
        suma += wpis["waga"] * wpis[pole]
        wagi += wpis["waga"]

    return suma / wagi if wagi > 0 and suma > 0 else 1


class KlimatMixin:
    # ---------------------------------------------------------------------
    # Kalendarz: jedna tura = jeden dzień prawdziwego kalendarza. Data, pora
    # roku i jej część wynikają z numeru tury, więc nie mogą się z nim rozjechać.
    # ---------------------------------------------------------------------

    def kalendarz(self, tura=None):
        tura = self.tura if tura is None else tura
        d = date.fromordinal(numer_dnia(self.data_startowa) + tura)
        pora = next(p for p in KOLEJNOSC_POR if (d.month - POCZATEK_PORY[p]) % 12 < 3)

        return Dzien(
            data=d.isoformat(),
            rok=d.year,
            miesiac=d.month,
            dzien=d.day,
            dzien_roku=d.timetuple().tm_yday,
            pora=pora,
            faza=FAZY_PORY[(d.month - POCZATEK_PORY[pora]) % 12],
        )

    def zmien_pore_roku(self):
        """Przechodzi do pierwszego dnia następnej pory, symulując KAŻDY dzień
        po drodze — wynik jest identyczny z wielokrotnym nastepna_tura()."""
        dzis = self.kalendarz()
        nastepna = KOLEJNOSC_POR[(KOLEJNOSC_POR.index(dzis.pora) + 1) % len(KOLEJNOSC_POR)]
        miesiac = POCZATEK_PORY[nastepna]

        # Zima obejmuje przełom roku: z grudnia na wiosnę przechodzimy do
        # następnego roku; ze stycznia i lutego — w tym samym roku.
        rok = dzis.rok if miesiac > dzis.miesiac else dzis.rok + 1
        cel = date(rok, miesiac, 1).toordinal() - numer_dnia(self.data_startowa)

        while self.tura < cel:
            self.nastepna_tura()

    # ---------------------------------------------------------------------
    # Klimat dnia
    # ---------------------------------------------------------------------

    def modyfikatory_klimatu(self):
        dzien_roku = self.kalendarz().dzien_roku
        zachmurzenie, wiatr = self.klimat.zachmurzenie, self.klimat.wiatr

        # Siła fali, która wymusza pogodę, to całe odchylenie od normy i zawiera
        # już wpływ tej pogody na temperaturę — nie doliczamy go drugi raz.
        pogoda_w_sile_fali = self.wymuszona_pogoda() is not None

        return {
            "dzien_roku": dzien_roku,          # do modyfikatorów terenu zależnych od pory roku
            "tlo": self.tlo_klimatyczne(),
            "zachmurzenie": 0 if pogoda_w_sile_fali else self.modyfikator_zachmurzenia(zachmurzenie, dzien_roku),
            "wiatr": 0 if pogoda_w_sile_fali else self.modyfikator_wiatru(wiatr, dzien_roku),
            "anomalia": self.anomalia_dnia(),
            "natezenie_uhi": self.wspolczynnik_uhi(zachmurzenie, wiatr),
        }

    def _cos_roczny(self, dzien_roku):
        return cos_roczny(dzien_roku, self.klimat_tla["dzienMaksimum"])

    def tlo_klimatyczne(self, tura=None):
        """Temperatura tła (°C) w dniu tury: sinusoida z poprawką, której średnie
        miesięczne są równe normom 1991–2020."""
        k = self.klimat_tla
        dzien_roku = self.kalendarz(tura).dzien_roku
        return k["srednia"] + k["amplituda"] * self._cos_roczny(dzien_roku) + self.poprawka_tla(dzien_roku)

    def poprawka_tla(self, dzien_roku):
        """Poprawka sinusoidy tła (°C): interpolacja liniowa między środkami miesięcy."""
        return self._miedzy_miesiacami(self.klimat_tla["poprawki"], dzien_roku)

    def _miedzy_miesiacami(self, wartosci, dzien_roku):
        """Interpolacja liniowa 12 wartości ze środków miesięcy."""
        srodki = self.klimat_tla["srodkiMiesiecy"]

        # Początek stycznia leży między środkiem grudnia a środkiem stycznia,
        # więc liczymy go jako dalszy ciąg poprzedniego roku.
        dzien = dzien_roku if dzien_roku >= srodki[0] else dzien_roku + 365

        # Ostatni miesiąc, którego środek już minął
        i = max(i for i, srodek in enumerate(srodki) if srodek <= dzien)
        nastepny = (i + 1) % 12
        koniec = srodki[nastepny] + (365 if nastepny == 0 else 0)
        udzial = (dzien - srodki[i]) / (koniec - srodki[i])

        return wartosci[i] + (wartosci[nastepny] - wartosci[i]) * udzial

    def modyfikator_zachmurzenia(self, klucz, dzien_roku):
        """Wpływ zachmurzenia na temperaturę obszaru (°C). Wartość z tabeli jest
        letnia; zimą ma przeciwny znak: pogodne niebo zimą = mroźna noc."""
        return self.zachmurzenie[klucz]["modyfikator"] * self._cos_roczny(dzien_roku)

    def modyfikator_wiatru(self, klucz, dzien_roku):
        """Wpływ wiatru na temperaturę obszaru (°C). Jak zachmurzenie: latem cisza
        ogrzewa, zimą ochładza (wyż z inwersją zamiast napływu znad Atlantyku)."""
        return self.wiatr[klucz]["modyfikator"] * self._cos_roczny(dzien_roku)

    def wspolczynnik_uhi(self, zachmurzenie, wiatr):
        """Mnożnik modyfikatorów terenu: > 1 przy ciszy i bez chmur, < 1 przy
        wietrze i zachmurzeniu. Znormalizowany: średnia przy losowej pogodzie = 1,
        więc średnie roczne modyfikatory LCZ pozostają równe zmierzonym."""
        return self._wzgledem_sredniej("natezenieUHI", zachmurzenie, wiatr)

    def _wzgledem_sredniej(self, pole, zachmurzenie, wiatr):
        return (self.zachmurzenie[zachmurzenie][pole] / _srednia_wazona(self.zachmurzenie, pole)
                * self.wiatr[wiatr][pole] / _srednia_wazona(self.wiatr, pole))

    # --- Dzień i noc (config.py, DOBA) -----------------------------------------

    def amplituda_tla(self, dzien_roku):
        """Różnica między średnią temperaturą maksymalną a minimalną (°C) z norm."""
        roznice = [maks - minimum for maks, minimum in zip(self.doba["normyMaksimum"], self.doba["normyMinimum"])]
        return self.doba["MNOZNIK"] * self._miedzy_miesiacami(roznice, dzien_roku)

    def amplituda_podmiejska(self):
        """Dzisiejsza amplituda dobowa terenu podmiejskiego (°C): duża w pogodny,
        bezwietrzny dzień, mała przy chmurach i wietrze."""
        return (self.amplituda_tla(self.kalendarz().dzien_roku)
                * self._wzgledem_sredniej("amplitudaDobowa", self.klimat.zachmurzenie, self.klimat.wiatr))

    # --- Teren podmiejski: brzeg siatki i odniesienie ΔT -----------------------

    def rownowaga_podmiejska(self, klimat=None):
        """Temperatura równowagowa terenu podmiejskiego (°C)."""
        k = klimat or self.modyfikatory_klimatu()
        return (k["tlo"] + k["anomalia"] + k["zachmurzenie"] + k["wiatr"]
                + self.wymiana["MODYFIKATOR_BRZEGU"])

    def temperatura_odniesienia(self):
        """Obecna temperatura terenu podmiejskiego (°C) — brzeg siatki i punkt
        odniesienia ΔT, czyli kontrastu miasto–teren podmiejski."""
        if self.temperatura_podmiejska is None:
            return self.rownowaga_podmiejska()

        return self.temperatura_podmiejska

    # ---------------------------------------------------------------------
    # Pogoda losowa i ręczna
    # ---------------------------------------------------------------------

    def pogoda_dnia(self, tura):
        """Pogoda zależy tylko od ziarna i numeru tury, więc dwa scenariusze
        z tym samym ziarnem mają identyczną pogodę.

        Trwałość: dzień t z prawdopodobieństwem TRWALOSC powtarza pogodę dnia
        t − 1. Cofamy się do ostatniego dnia, w którym wypadło nowe losowanie.
        Liczby losowe dnia s: s·N + 0 i s·N + 1 — zachmurzenie i wiatr,
        s·N + 2 — czy pogoda się zmienia.
        """
        n = self.config["LOSOWANIA_POGODY_NA_DZIEN"]
        s = tura

        while s > 0 and losowa_z(self.ziarno, losowanie.POGODA, s * n + 2) < self.pogoda["TRWALOSC"]:
            s -= 1

        strumien = Strumien(self.ziarno, losowanie.POGODA, s * n)
        zachmurzenie = strumien.klucz(self.zachmurzenie)

        return {"zachmurzenie": zachmurzenie, "wiatr": strumien.klucz(self.wiatr)}

    def wymuszona_pogoda(self):
        """Pogoda wymuszona dziś przez anomalię (np. wyż w czasie fali upałów)
        albo None. Obowiązuje pogoda ostatnio dodanej anomalii, ręczne przed
        losowymi. Pogoda ustawiona ręcznie ma pierwszeństwo przed anomaliami."""
        if self.klimat.reczny:
            return None

        for anomalie in (self.aktywne_anomalie(), self.losowe_anomalie_dnia()):
            wymuszone = [a.pogoda for a in anomalie if a.pogoda]

            if wymuszone:
                return wymuszone[-1]

        return None

    def _losuj_klimat(self):
        # Pogoda ustawiona ręcznie obowiązuje, dopóki nie zostanie odblokowana.
        if self.klimat.reczny:
            return

        pogoda = self.wymuszona_pogoda() or self.pogoda_dnia(self.tura)

        self.klimat.zachmurzenie = pogoda["zachmurzenie"]
        self.klimat.wiatr = pogoda["wiatr"]

    def ustaw_klimat(self, zachmurzenie, wiatr):
        """Pogoda ręczna: obowiązuje w kolejnych turach aż do odblokuj_klimat().
        Nie przesuwa temperatur — zmienia tylko temperatury docelowe."""
        if not self._znana_pogoda(zachmurzenie, wiatr):
            raise BladModelu("pogoda", zachmurzenie=zachmurzenie, wiatr=wiatr)

        self.klimat.zachmurzenie = zachmurzenie
        self.klimat.wiatr = wiatr
        self.klimat.reczny = True
        self.odswiez()

    def odblokuj_klimat(self):
        """Przywraca losową pogodę: od razu pogoda bieżącego dnia z ziarna."""
        self.klimat.reczny = False
        self._losuj_klimat()
        self.odswiez()

    def _znana_pogoda(self, zachmurzenie, wiatr):
        return (isinstance(zachmurzenie, str) and zachmurzenie in self.zachmurzenie
                and isinstance(wiatr, str) and wiatr in self.wiatr)

    # ---------------------------------------------------------------------
    # Anomalia dnia. Kolejność: ręczne > losowe fale > proces AR(1)
    # ---------------------------------------------------------------------

    def aktywne_anomalie(self, tura=None):
        dzis = numer_dnia(self.kalendarz(tura).data)
        return [a for a in self.anomalie if a.trwa(dzis)]

    def anomalia_dnia(self, tura=None):
        aktywne = self.aktywne_anomalie(tura)

        if not aktywne:
            if self.klimat.reczny:
                return 0

            aktywne = self.losowe_anomalie_dnia(tura)

        if not aktywne:
            return self.anomalia_temperatury(tura) + self.korekta_normy(tura)

        wynik = 0

        for a in aktywne:
            wynik += a.wartosc

        return wynik

    def _szum_normalny(self, s):
        """Szum dnia s, N(0, 1), metodą Boxa–Mullera z liczb s·N + 3 i s·N + 4."""
        n = self.config["LOSOWANIA_POGODY_NA_DZIEN"]
        u1 = losowa_z(self.ziarno, losowanie.POGODA, s * n + 3)
        u2 = losowa_z(self.ziarno, losowanie.POGODA, s * n + 4)
        return math.sqrt(-2 * math.log(1 - u1)) * math.cos(2 * math.pi * u2)

    def anomalia_temperatury(self, tura=None):
        """Anomalia synoptyczna (°C): proces AR(1) z config.py (ANOMALIA).
        Zależy tylko od ziarna i numeru dnia; sumujemy wstecz OKNO_DNI dni,
        a najstarszy dzień okna startuje z rozkładu stacjonarnego."""
        tura = self.tura if tura is None else tura
        phi, okno = self.anomalia_ar1["AUTOKORELACJA"], self.anomalia_ar1["OKNO_DNI"]
        klucz = (self.ziarno, tura, phi, okno)
        z = self._pamiec_anomalii.get(klucz)

        if z is None:
            start = max(0, tura - okno)
            c = math.sqrt(1 - phi * phi)
            z = self._szum_normalny(start)

            for s in range(start + 1, tura + 1):
                z = phi * z + c * self._szum_normalny(s)

            self._pamiec_anomalii[klucz] = z

        lato, zima = self.anomalia_ar1["SD_LATO"], self.anomalia_ar1["SD_ZIMA"]
        odchylenie = (lato + zima) / 2 + (lato - zima) / 2 * self._cos_roczny(self.kalendarz(tura).dzien_roku)

        return z * odchylenie

    # --- Losowe fale upałów i mrozów (config.py, LOSOWE_ANOMALIE) --------------

    def losowa_fala(self, typ, rok):
        """Fala typu typ w sezonie zaczynającym się w roku rok albo None.

        Cztery liczby strumienia ANOMALIE: czy fala jest, czas trwania,
        początek, siła. Nie zależy od numeru tury ani edycji.
        """
        w = self.losowe_anomalie[typ]
        baza = rok * 16 + list(self.losowe_anomalie).index(typ) * 4

        def u(i):
            return losowa_z(self.ziarno, losowanie.ANOMALIE, baza + i)

        if u(0) >= w["szansa"] / 100:
            return None

        poczatek, dlugosc = _sezon_anomalii(w["pora"], rok)
        dni = min(dlugosc, w["dniMin"] + math.floor(u(1) * (w["dniMax"] - w["dniMin"] + 1)))
        przesuniecie = math.floor(u(2) * (dlugosc - dni + 1))

        return Anomalia(
            typ=typ,
            start=data_dnia(poczatek + przesuniecie),
            dni=dni,
            wartosc=zaokraglij(w["silaMin"] + u(3) * (w["silaMax"] - w["silaMin"]), 1),
            pogoda=w["pogoda"] and dict(w["pogoda"]),
        )

    def losowe_fale_roku(self, rok):
        """Fale, których sezon obejmuje dany rok kalendarzowy (zima z przełomu
        lat — obie), posortowane według daty."""
        fale = []

        for typ, w in self.losowe_anomalie.items():
            for r in ([rok - 1, rok] if w["pora"] == "winter" else [rok]):
                fala = self.losowa_fala(typ, r)

                if fala:
                    fale.append(fala)

        return sorted(fale, key=lambda a: a.start)

    def losowe_anomalie_dnia(self, tura=None):
        dzis = self.kalendarz(tura)
        return [a for a in self.losowe_fale_roku(dzis.rok) if a.trwa(numer_dnia(dzis.data))]

    def korekta_normy(self, tura=None):
        """Poprawka (°C) do anomalii w dniach bez losowej fali.

        Norma to średnia ze wszystkich dni, także z fal. Jeśli fale zajmują
        średnio część q dni sezonu i mają średnią siłę S, to pozostałe dni
        muszą być cieplejsze o c, żeby średnia sezonu dała zero:
            q · S + (1 − q) · c = 0   =>   c = −q · S / (1 − q)
        """
        dzis = self.kalendarz(tura)
        korekta = 0

        for w in self.losowe_anomalie.values():
            if w["pora"] != dzis.pora:
                continue

            # Styczeń i luty należą do zimy, która zaczęła się rok wcześniej.
            rok = dzis.rok - 1 if dzis.miesiac < POCZATEK_PORY[dzis.pora] else dzis.rok
            dlugosc = _sezon_anomalii(w["pora"], rok)[1]
            q = w["szansa"] / 100 * (w["dniMin"] + w["dniMax"]) / 2 / dlugosc

            if q < 1:
                korekta -= q * (w["silaMin"] + w["silaMax"]) / 2 / (1 - q)

        return korekta

    # --- Anomalie wywołane ręcznie ---------------------------------------------

    def _sprawdz_anomalie(self, opis, id_anomalii=0):
        """Słownik {start, dni, wartosc, pogoda} -> Anomalia albo BladModelu."""
        if not isinstance(opis, dict):
            raise BladModelu("anomalyBad")

        start, dni, wartosc = opis.get("start"), opis.get("dni"), opis.get("wartosc")
        pogoda = opis.get("pogoda")

        if not poprawna_data(start):
            raise BladModelu("anomalyBadDate")

        if not jest_calkowita(dni) or not 1 <= dni <= LIMITY_ANOMALII["MAKS_DNI"]:
            raise BladModelu("anomalyBadDays")

        if not w_kalendarzu(start, dni):
            raise BladModelu("anomalyBadDate")

        if not jest_liczba(wartosc) or abs(wartosc) > LIMITY_ANOMALII["MAKS_WARTOSC"]:
            raise BladModelu("anomalyBadValue")

        if pogoda is not None:
            if not isinstance(pogoda, dict) or not self._znana_pogoda(pogoda.get("zachmurzenie"), pogoda.get("wiatr")):
                raise BladModelu("anomalyBadWeather")

            pogoda = {"zachmurzenie": pogoda["zachmurzenie"], "wiatr": pogoda["wiatr"]}

        return Anomalia(start=start, dni=int(dni), wartosc=wartosc, pogoda=pogoda, id=id_anomalii)

    def po_zmianie_anomalii(self):
        """Po zmianie listy anomalii: pogoda i temperatury docelowe dnia od nowa.
        Temperatury nie skaczą — dochodzą do nowych celów w kolejnych turach."""
        self._losuj_klimat()
        self.odswiez()

    def _anomalia_po_id(self, id_anomalii):
        for a in self.anomalie:
            if a.id == id_anomalii:
                return a

        raise BladModelu("anomalyBad")

    def dodaj_anomalie(self, dni, wartosc, start=None, pogoda=None):
        """Dodaje anomalię; bez start — od dziś. Zwraca jej id."""
        if len(self.anomalie) >= LIMITY_ANOMALII["MAKS_LICZBA"]:
            raise BladModelu("anomalyTooMany", maks=LIMITY_ANOMALII["MAKS_LICZBA"])

        opis = {"start": self.kalendarz().data if start is None else start,
                "dni": dni, "wartosc": wartosc, "pogoda": pogoda}
        nowa = self._sprawdz_anomalie(opis, self._nastepny_id_anomalii)

        self._nastepny_id_anomalii += 1
        self.anomalie.append(nowa)
        self.po_zmianie_anomalii()

        return nowa.id

    def zmien_anomalie(self, id_anomalii, **zmiany):
        """Zmienia wybrane pola anomalii, np. zmien_anomalie(1, dni=10)."""
        stara = self._anomalia_po_id(id_anomalii)
        nowa = self._sprawdz_anomalie({**stara.do_zapisu(), **zmiany}, id_anomalii)

        self.anomalie[self.anomalie.index(stara)] = nowa
        self.po_zmianie_anomalii()

    def zakoncz_anomalie_dzis(self, id_anomalii):
        """Anomalia trwa do bieżącego dnia włącznie (przyszła — znika)."""
        anomalia = self._anomalia_po_id(id_anomalii)
        dni = numer_dnia(self.kalendarz().data) - numer_dnia(anomalia.start) + 1

        if dni >= 1:
            self.zmien_anomalie(id_anomalii, dni=dni)
        else:
            self.usun_anomalie(id_anomalii)

    def usun_anomalie(self, id_anomalii):
        self.anomalie.remove(self._anomalia_po_id(id_anomalii))
        self.po_zmianie_anomalii()

    def ustaw_anomalie(self, lista):
        """Zastępuje całą listę słownikami {start, dni, wartosc, pogoda}. Nie
        przelicza pogody ani temperatur — to robi wywołujący."""
        if not isinstance(lista, (list, tuple)) or len(lista) > LIMITY_ANOMALII["MAKS_LICZBA"]:
            raise BladModelu("anomalyBad")

        self.anomalie = [self._sprawdz_anomalie(opis, i) for i, opis in enumerate(lista, 1)]
        self._nastepny_id_anomalii = len(self.anomalie) + 1
