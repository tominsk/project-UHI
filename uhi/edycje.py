"""Pola, edycja z historią Cofnij / Ponów oraz dzielnice.

Operacja na stosie przechowuje pełną migawkę każdego pola przed i po zmianie.
Edycja nie zmienia temperatur, tylko temperatury docelowe; pola dochodzą do nich
w kolejnych turach. W stosie Cofnij są też: przypisanie pól do dzielnicy, jej
usunięcie i utworzenie od razu z polami. NIE ma w nim utworzenia pustej
dzielnicy ani zmiany nazwy i koloru.
"""

import re
from dataclasses import dataclass, field
from typing import Optional

from . import losowanie
from .bledy import BladModelu
from .config import PALETA_DZIELNIC
from .liczby import bez_ulamka, jest_liczba, zaokraglij
from .losowanie import Strumien
from .materialy import standardowe_materialy, udzial_powierzchni, znany_material
from .teren import TYPY_DZIELNIC, dominujacy_typ, generuj_pokrycie, losuj_wysokosc, moze_byc_polem


@dataclass
class Pole:
    teren: dict                          # wpis z TYPY_TERENU (dominujący typ pokrycia)
    pokrycie: dict                       # {id terenu: %}, suma 100
    materialy: dict                      # {"dach", "nawierzchnia", "elewacja"}
    wysokosc: float                      # m
    temperatura: Optional[float]         # °C, średnia dobowa
    dzielnica: Optional[int] = None      # id z Model.dzielnice
    w_cieniu: bool = False
    skladniki: Optional[dict] = None     # rozbicie temperatury docelowej
    historia: list = field(default_factory=list)      # [{"tura", "temperatura"}]
    amplituda: float = 0                 # °C, różnica między dniem a nocą; liczona, nie zapisywana

    @property
    def temperatura_dnia(self):
        """Maksimum dobowe (°C)."""
        return self.temperatura + self.amplituda / 2

    @property
    def temperatura_nocy(self):
        """Minimum dobowe (°C)."""
        return self.temperatura - self.amplituda / 2


@dataclass
class Dzielnica:
    id: int
    typ: str       # jeden z TYPY_DZIELNIC
    numer: int     # kolejny numer w obrębie typu
    nazwa: str     # nazwa własna albo ""
    kolor: str     # "#rrggbb"


@dataclass
class Edycja:
    """Jedna operacja na stosie Cofnij / Ponów."""

    zmiany: list                             # [(numer pola, migawka przed, migawka po)]
    usunieta: Optional[Dzielnica] = None     # dzielnica usunięta w tej operacji
    utworzona: Optional[Dzielnica] = None    # albo utworzona razem z polami
    miejsce: int = 0                         # jej miejsce na liście Model.dzielnice


def wybierz_kolor(uzyte, id_dzielnicy):
    """Pierwszy kolor z palety, którego nie ma wśród użytych; potem od początku."""
    uzyte = {kolor.lower() for kolor in uzyte}
    wolny = next((kolor for kolor in PALETA_DZIELNIC if kolor not in uzyte), None)

    return wolny or PALETA_DZIELNIC[(id_dzielnicy - 1) % len(PALETA_DZIELNIC)]


def kolejny_numer(dzielnice, typ):
    """Największy numer w obrębie typu + 1."""
    return max((d.numer for d in dzielnice if d.typ == typ), default=0) + 1


class EdycjeMixin:
    # ---------------------------------------------------------------------
    # Cofnij / Ponów
    # ---------------------------------------------------------------------

    @staticmethod
    def _migawka(pole):
        return {
            "teren": pole.teren,
            "pokrycie": dict(pole.pokrycie),
            "materialy": dict(pole.materialy),
            "wysokosc": pole.wysokosc,
            "dzielnica": pole.dzielnica,
        }

    @staticmethod
    def _przywroc(pole, migawka):
        pole.teren = migawka["teren"]
        pole.pokrycie = dict(migawka["pokrycie"])
        pole.materialy = dict(migawka["materialy"])
        pole.wysokosc = migawka["wysokosc"]
        pole.dzielnica = migawka["dzielnica"]

    def _wykonaj_edycje(self, indeksy, zmien):
        """zmien(pole, strumien) dla każdego pola. Losowe elementy edycji biorą
        liczby ze strumienia EDYCJE, więc pogoda kolejnych dni się nie zmienia."""
        strumien = Strumien(self.ziarno, losowanie.EDYCJE, self.licznik_edycji)
        zmiany = []

        for i in indeksy:
            pole = self.miasto[i]
            przed = self._migawka(pole)
            zmien(pole, strumien)
            zmiany.append((i, przed, self._migawka(pole)))

        self.licznik_edycji = strumien.licznik
        self._zapamietaj(Edycja(zmiany))
        self.odswiez()

    def _zapamietaj(self, edycja):
        self._stos_cofnij.append(edycja)
        del self._stos_cofnij[:-self.config["MAKS_UNDO"]]
        self._stos_ponow = []

    def _przywroc_dzielnice(self, dzielnica, miejsce):
        """Dzielnica wraca na swoje miejsce. Nowa dzielnica mogła
        w międzyczasie dostać jej numer albo kolor; wtedy wracająca ma nowe."""

        if any(d.typ == dzielnica.typ and d.numer == dzielnica.numer for d in self.dzielnice):
            dzielnica.numer = kolejny_numer(self.dzielnice, dzielnica.typ)

        if any(d.kolor == dzielnica.kolor for d in self.dzielnice):
            dzielnica.kolor = wybierz_kolor([d.kolor for d in self.dzielnice], dzielnica.id)

        self.dzielnice.insert(miejsce, dzielnica)

    @property
    def mozna_cofnac(self):
        return bool(self._stos_cofnij)

    @property
    def mozna_ponowic(self):
        return bool(self._stos_ponow)

    def cofnij(self):
        """Cofa ostatnią edycję. Zwraca False, gdy nie ma czego cofnąć."""
        if not self._stos_cofnij:
            return False

        edycja = self._stos_cofnij.pop()

        if edycja.usunieta:
            self._przywroc_dzielnice(edycja.usunieta, edycja.miejsce)

        for i, przed, _ in edycja.zmiany:
            self._przywroc(self.miasto[i], przed)

        if edycja.utworzona:
            self.dzielnice.remove(edycja.utworzona)

        self._stos_ponow.append(edycja)
        self.odswiez()
        return True

    def ponow(self):
        """Ponawia ostatnio cofniętą edycję. Zwraca False, gdy takiej nie ma."""
        if not self._stos_ponow:
            return False

        edycja = self._stos_ponow.pop()

        if edycja.utworzona:
            self._przywroc_dzielnice(edycja.utworzona, edycja.miejsce)

        for i, _, po in edycja.zmiany:
            self._przywroc(self.miasto[i], po)

        if edycja.usunieta:
            self.dzielnice.remove(edycja.usunieta)

        self._stos_cofnij.append(edycja)
        self.odswiez()
        return True

    # ---------------------------------------------------------------------
    # Teren, pokrycie, materiały, wysokość
    # ---------------------------------------------------------------------

    def _sprawdz_pola(self, indeksy):
        """Lista numerów pól bez powtórzeń: pole podane dwa razy zmienia się raz
        (inaczej „Cofnij” przywracałby stan sprzed drugiej zmiany)."""
        indeksy = list(dict.fromkeys(indeksy))

        if not indeksy:
            raise BladModelu("brakZaznaczenia")

        for i in indeksy:
            # ujemny indeks w Pythonie po cichu wskazałby pole od końca
            if not isinstance(i, int) or not 0 <= i < len(self.miasto):
                raise BladModelu("poleSpozaSiatki", pole=i)

        return indeksy

    def _ustaw_pokrycie(self, pole, pokrycie, strumien, zachowaj_wysokosc=False):
        """Teren dominujący wynika z pokrycia; wysokość też (losowana na nowo),
        chyba że zachowaj_wysokosc — wtedy pole ma dotychczasową wysokość."""
        pole.pokrycie = dict(pokrycie)
        pole.teren = self.tereny[dominujacy_typ(pokrycie)]

        if not zachowaj_wysokosc:
            pole.wysokosc = losuj_wysokosc(pole.teren, strumien)

    def zmien_teren(self, indeksy, typ):
        """Nowy teren = nowa zabudowa: domyślne pokrycie typu, wysokość losowana
        na nowo, materiały standardowe."""
        if not isinstance(typ, str) or typ not in self.tereny:
            raise BladModelu("teren", id=typ)

        if not moze_byc_polem(self.tereny[typ]):
            raise BladModelu("tylkoPokrycie", teren=typ)

        def zmien(pole, strumien):
            self._ustaw_pokrycie(pole, generuj_pokrycie(typ, strumien), strumien)
            pole.materialy = standardowe_materialy()

        self._wykonaj_edycje(self._sprawdz_pola(indeksy), zmien)

    def _czyste_pokrycie(self, pokrycie):
        """Sprawdzone pokrycie {id terenu: %} bez zer."""
        if not isinstance(pokrycie, dict):
            raise BladModelu("suma", suma=0)

        for typ, procent in pokrycie.items():
            if typ not in self.tereny:
                raise BladModelu("teren", id=typ)

            if not jest_liczba(procent):
                raise BladModelu("wartosc", id=typ, wartosc=procent)

        czyste = {}
        suma = 0

        for typ in self.tereny:
            procent = pokrycie.get(typ, 0)

            if procent < 0:
                raise BladModelu("suma", suma=zaokraglij(suma, 2))

            if procent > 0:
                czyste[typ] = procent
                suma += procent

        if abs(suma - 100) > 1e-6:
            raise BladModelu("suma", suma=zaokraglij(suma, 2))

        return czyste

    def zastosuj_pokrycie(self, indeksy, pokrycie, zachowaj_wysokosc=False):
        """Własne pokrycie {id terenu: %}, suma 100. Z zachowaj_wysokosc pola
        zostają tak wysokie jak przed edycją (warianty jednego obszaru różnią
        się wtedy tylko pokryciem, a nie cieniem)."""
        czyste = self._czyste_pokrycie(pokrycie)

        self._wykonaj_edycje(
            self._sprawdz_pola(indeksy),
            lambda pole, strumien: self._ustaw_pokrycie(pole, czyste, strumien, zachowaj_wysokosc))

    def zmien_materialy(self, indeksy, zmiana):
        """zmiana = {"dach": id, "nawierzchnia": id, "elewacja": id}; brak klucza
        = bez zmian.

        Pola, które nie mają danej powierzchni (np. dachów w parku), są
        pomijane. Zwraca {"zmienione", "pominiete"} — liczby pól.
        """
        if not isinstance(zmiana, dict) or not all(znany_material(r, m) for r, m in zmiana.items()):
            raise BladModelu("material")

        if not zmiana:
            raise BladModelu("brakZmiany")

        indeksy = self._sprawdz_pola(indeksy)

        def dotyczy(pole, rodzaj):
            return udzial_powierzchni(pole.pokrycie, rodzaj) > 0

        do_zmiany = [i for i in indeksy if any(dotyczy(self.miasto[i], r) for r in zmiana)]

        if not do_zmiany:
            raise BladModelu("brakPowierzchni")

        def zmien(pole, _):
            for rodzaj, material in zmiana.items():
                if dotyczy(pole, rodzaj):
                    pole.materialy[rodzaj] = material

        self._wykonaj_edycje(do_zmiany, zmien)

        return {"zmienione": len(do_zmiany), "pominiete": len(indeksy) - len(do_zmiany)}

    def zmien_wysokosc(self, indeksy, wysokosc):
        """Wysokość w metrach. Obowiązuje do następnej zmiany terenu albo
        pokrycia pola, które losują wysokość na nowo."""
        self._sprawdz_wysokosc(wysokosc)

        def zmien(pole, _):
            pole.wysokosc = bez_ulamka(wysokosc)

        self._wykonaj_edycje(self._sprawdz_pola(indeksy), zmien)

    def _sprawdz_wysokosc(self, wysokosc):
        maks = self.config["MAKS_WYSOKOSC"]

        if not jest_liczba(wysokosc) or not 0 <= wysokosc <= maks:
            raise BladModelu("fieldHeight", maks=maks)

    def wklej_pole(self, indeksy, pokrycie, materialy, wysokosc):
        """Właściwości skopiowane z innego pola: pokrycie, wszystkie trzy materiały
        i wysokość, w jednej operacji Cofnij. Dzielnica pól się nie zmienia."""
        czyste = self._czyste_pokrycie(pokrycie)
        self._sprawdz_wysokosc(wysokosc)

        if not isinstance(materialy, dict) or set(materialy) != set(standardowe_materialy()) \
                or not all(znany_material(r, m) for r, m in materialy.items()):
            raise BladModelu("material")

        def zmien(pole, strumien):
            self._ustaw_pokrycie(pole, czyste, strumien, zachowaj_wysokosc=True)
            pole.materialy = dict(materialy)
            pole.wysokosc = bez_ulamka(wysokosc)

        self._wykonaj_edycje(self._sprawdz_pola(indeksy), zmien)

    # ---------------------------------------------------------------------
    # Dzielnice
    # ---------------------------------------------------------------------

    def dzielnica_po_id(self, id_dzielnicy):
        return next((d for d in self.dzielnice if d.id == id_dzielnicy), None)

    def _czysta_nazwa(self, nazwa):
        """Pojedyncze spacje, bez białych znaków na brzegach, ucięta do limitu."""
        if not isinstance(nazwa, str):
            return ""

        return " ".join(nazwa.split())[:self.config["MAKS_DLUGOSC_NAZWY_DZIELNICY"]].strip()

    def utworz_dzielnice(self, typ, nazwa="", indeksy=()):
        """Nowa dzielnica, pusta albo od razu z polami. Z polami „Cofnij” usuwa
        ją i przywraca im poprzednie dzielnice."""
        if typ not in TYPY_DZIELNIC:
            raise BladModelu("typDzielnicy", typ=typ)

        if indeksy:
            indeksy = self._sprawdz_pola(indeksy)

        dzielnica = Dzielnica(
            id=self._nastepny_id_dzielnicy,
            typ=typ,
            numer=kolejny_numer(self.dzielnice, typ),
            nazwa=self._czysta_nazwa(nazwa),
            kolor=wybierz_kolor([d.kolor for d in self.dzielnice], self._nastepny_id_dzielnicy),
        )

        self._nastepny_id_dzielnicy += 1
        self.dzielnice.append(dzielnica)

        if indeksy:
            self.przypisz_dzielnice(indeksy, dzielnica.id)
            self._stos_cofnij[-1].utworzona = dzielnica
            self._stos_cofnij[-1].miejsce = len(self.dzielnice) - 1
        else:
            self._policz_statystyki_dzielnic()

        return dzielnica

    def zmien_dzielnice(self, id_dzielnicy, nazwa, kolor):
        """Nowa nazwa ("" = domyślna z typu i numeru) i kolor "#rrggbb"."""
        dzielnica = self.dzielnica_po_id(id_dzielnicy)

        if not dzielnica:
            raise BladModelu("dzielnica", id=id_dzielnicy)

        if not isinstance(kolor, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", kolor):
            raise BladModelu("kolorDzielnicy")

        dzielnica.nazwa = self._czysta_nazwa(nazwa)
        dzielnica.kolor = kolor.lower()

    def usun_dzielnice(self, id_dzielnicy):
        """Pola usuniętej dzielnicy zostają bez dzielnicy. Zwraca ich liczbę.
        „Cofnij” przywraca dzielnicę razem z polami."""
        dzielnica = self.dzielnica_po_id(id_dzielnicy)

        if not dzielnica:
            raise BladModelu("dzielnica", id=id_dzielnicy)

        zmiany = []

        for i, pole in enumerate(self.miasto):
            if pole.dzielnica == id_dzielnicy:
                przed = self._migawka(pole)
                pole.dzielnica = None
                zmiany.append((i, przed, self._migawka(pole)))

        miejsce = self.dzielnice.index(dzielnica)
        self.dzielnice.remove(dzielnica)
        self._zapamietaj(Edycja(zmiany, usunieta=dzielnica, miejsce=miejsce))
        self._policz_statystyki_dzielnic()

        return len(zmiany)

    def przypisz_dzielnice(self, indeksy, id_dzielnicy):
        """id_dzielnicy = None odpina pola od dzielnic."""
        if id_dzielnicy is not None and not self.dzielnica_po_id(id_dzielnicy):
            raise BladModelu("dzielnica", id=id_dzielnicy)

        def zmien(pole, _):
            pole.dzielnica = id_dzielnicy

        self._wykonaj_edycje(self._sprawdz_pola(indeksy), zmien)
