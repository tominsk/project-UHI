"""Import siatki z QGIS, CSV albo GeoJSON.

Jedno oczko siatki QGIS = jedno pole symulatora. Z każdego oczka importer bierze:
  położenie — z atrybutów left/top/right/bottom (QGIS: „Utwórz siatkę”),
              z geometrii GeoJSON albo z kolumn wiersz/kolumna (od 0),
  pokrycie  — kolumny nazwane jak typy terenu (park, block, ...) albo
              z końcówką _pc (QGIS: „Oblicz nakładanie się wektorów”), w %,
  wysokość  — kolumna wysokosc / wysokosc_mean / height / height_mean / h_mean;
              bez tej kolumny wysokość jest losowana z ziarna,
  drogi     — kolumna drogi (opcjonalna): linie do narysowania na planszy (drogi.py).

Importer buduje zwykły zapis mapy i wczytuje go przez odtworz_stan() (zapis.py),
więc błędny plik nie zmienia mapy. Instrukcja: docs/import-qgis.md.
"""

import csv
import io
import math
import re

from .bledy import BladModelu
from .liczby import jest_calkowita, jest_liczba, suma, zaokraglij
from .losowanie import nowe_ziarno, poprawne_ziarno
from .teren import dominujacy_typ
from .zapis import wczytaj_json

KOLUMNY_WYSOKOSCI = ["wysokosc", "wysokosc_mean", "height", "height_mean", "h_mean"]
KOLUMNY_WIERSZA = ["wiersz", "row"]
KOLUMNY_KOLUMNY = ["kolumna", "col"]
BOKI = ["left", "top", "right", "bottom"]

# Suma pokrycia oczka może odbiegać od 100%. Pokrycie jest zawsze przeskalowane
# do 100%; oczka z odchyleniem większym niż ta tolerancja (punkty procentowe)
# są liczone w raporcie jako „przeskalowane”.
TOLERANCJA_SUMY_POKRYCIA = 0.5

# Co najmniej tyle % oczka musi mieć znaną klasę. Przeskalowanie przypisuje
# nieznanej części skład części znanej, więc przy małej sumie tworzy dane
# z niczego (5% zabudowy i 95% bez klasy dałoby 100% zabudowy). Próg umowny:
# znana ma być większość oczka.
MIN_SUMA_POKRYCIA = 50

# Bok oczka może się różnić od ROZMIAR_POLA_M o tyle (ułamek boku),
# a położenie oczka od węzła siatki — o tyle samo.
TOLERANCJA_GEOMETRII = 0.01


# ---------------------------------------------------------------------
# Odczyt pliku: rekordy = [(atrybuty, prostokąt albo None)]
# ---------------------------------------------------------------------

def parsuj_csv(tekst):
    """Zwraca (nagłówki, wiersze jako słowniki, czy przecinek dziesiętny).

    Separator (; , albo tabulator) to ten, który występuje w nagłówku najczęściej;
    średnik oznacza zapis „polski” z przecinkiem dziesiętnym.
    """
    naglowek = re.sub(r'"[^"]*"', "", tekst.split("\n", 1)[0])      # bez tekstu w cudzysłowach
    separator = max(",;\t", key=naglowek.count)
    rekordy = [r for r in csv.reader(io.StringIO(tekst, newline=""), delimiter=separator)
               if any(komorka.strip() for komorka in r)]

    if not rekordy:
        return [], [], False

    naglowki = [n.strip() for n in rekordy[0]]
    wiersze = [dict(zip(naglowki, r + [""] * (len(naglowki) - len(r)))) for r in rekordy[1:]]

    return naglowki, wiersze, separator == ";"


def _prostokat_geometrii(geometria):
    """(left, top, right, bottom) otaczający geometrię, dowolnie zagnieżdżoną."""
    punkty = []

    def odwiedz(wspolrzedne):
        if not isinstance(wspolrzedne, list) or not wspolrzedne:
            return

        if jest_liczba(wspolrzedne[0]):
            if len(wspolrzedne) >= 2 and jest_liczba(wspolrzedne[1]):
                punkty.append(wspolrzedne)
        else:
            for element in wspolrzedne:
                odwiedz(element)

    if isinstance(geometria, dict):
        odwiedz(geometria.get("coordinates"))

    if not punkty:
        return None

    x = [p[0] for p in punkty]
    y = [p[1] for p in punkty]

    return min(x), max(y), max(x), min(y)


def _uklad_geojson(dane):
    """Układ z pola "crs" (np. "urn:ogc:def:crs:EPSG::2180") jako "EPSG:2180"."""
    try:
        nazwa = dane["crs"]["properties"]["name"]
    except (KeyError, TypeError):
        return None

    if not isinstance(nazwa, str):
        return None

    epsg = re.search(r"EPSG:+([0-9]+)", nazwa, re.IGNORECASE)
    return f"EPSG:{epsg[1]}" if epsg else nazwa


def _male_litery(atrybuty):
    return {klucz.strip().lower(): wartosc for klucz, wartosc in atrybuty.items()}


def _odczytaj_plik(tekst, nazwa_pliku):
    """Zwraca (rekordy, czy przecinek dziesiętny, układ współrzędnych)."""
    tekst = tekst.lstrip("﻿")

    if re.search(r"\.(geo)?json$", nazwa_pliku, re.IGNORECASE) or tekst.lstrip().startswith("{"):
        try:
            dane = wczytaj_json(tekst)
        except ValueError as e:
            raise BladModelu("importBadFile") from e

        if not isinstance(dane, dict) or dane.get("type") != "FeatureCollection" \
                or not isinstance(dane.get("features"), list):
            raise BladModelu("importBadFile")

        obiekty = [f if isinstance(f, dict) else {} for f in dane["features"]]
        rekordy = [(_male_litery(f.get("properties") or {}), _prostokat_geometrii(f.get("geometry")))
                   for f in obiekty]

        return rekordy, False, _uklad_geojson(dane)

    try:
        naglowki, wiersze, przecinek = parsuj_csv(tekst)
    except csv.Error as e:
        raise BladModelu("importBadFile") from e

    if len(naglowki) < 2:
        raise BladModelu("importBadFile")

    return [(_male_litery(w), None) for w in wiersze], przecinek, None


def _liczba(wartosc, przecinek_dziesietny):
    """Wartość atrybutu: None dla pustej / NULL, NaN dla nie-liczby."""
    if wartosc is None or jest_liczba(wartosc):
        return wartosc

    tekst = str(wartosc).strip()

    if tekst == "" or tekst.lower() == "null":
        return None

    if przecinek_dziesietny:
        tekst = re.sub(r"\s", "", tekst).replace(",", ".", 1)

    # float() przyjmuje też "nan", "inf" i "1_000"
    if not re.fullmatch(r"[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?", tekst):
        return math.nan

    return float(tekst)


def _znajdz_kolumne(atrybuty, nazwy):
    return next((nazwa for nazwa in nazwy if nazwa in atrybuty), None)


# ---------------------------------------------------------------------
# Import
# ---------------------------------------------------------------------

class ImportMixin:
    def importuj_z_qgis(self, tekst, nazwa_pliku="", ziarno=None, uklad=None):
        """Wczytuje siatkę z tekstu CSV / GeoJSON jako nową symulację (tura 0).

        ziarno — pogoda i brakujące wysokości; bez niego losowane. Zwraca raport
        (słownik) albo zgłasza BladModelu — wtedy stan zostaje nietknięty.
        """
        if ziarno is not None and not poprawne_ziarno(ziarno):
            raise BladModelu("ziarno", ziarno=ziarno)

        rekordy, przecinek, uklad_pliku = _odczytaj_plik(tekst, nazwa_pliku)

        liczba_pol = len(rekordy)
        n = self._rozmiar_z_liczby_pol(liczba_pol)

        if n is None:
            raise BladModelu("importBadCount", n=self._dozwolone_rozmiary(potega=2), jest=liczba_pol)

        # Nazwy ze WSZYSTKICH oczek: w GeoJSON obiekt może nie mieć atrybutu,
        # który mają inne, np. pierwsze oczko bez parku nie ma "park_pc".
        nazwy = {nazwa for atrybuty, _ in rekordy for nazwa in atrybuty}

        # Kolumny pokrycia {id terenu: kolumna}; nazwa typu przed nazwą z _pc.
        kolumny = {typ: _znajdz_kolumne(nazwy, [typ, f"{typ}_pc"]) for typ in self.tereny}
        kolumny = {typ: kolumna for typ, kolumna in kolumny.items() if kolumna}

        if not kolumny:
            raise BladModelu("importNoCoverage", typy=", ".join(self.tereny))

        pozycje, georeferencja = self._ustal_polozenie(rekordy, nazwy, przecinek, n)

        # Udziały jako ułamki 0–1 (każde oczko sumuje się do ok. 1) -> procenty.
        sumy = []

        for atrybuty, _ in rekordy:
            wartosci = [_liczba(atrybuty.get(kolumna), przecinek) for kolumna in kolumny.values()]
            sumy.append(suma(w for w in wartosci if jest_liczba(w)))

        ulamki = all(s <= 1 + 1e-6 for s in sumy) and any(s > 0 for s in sumy)

        kolumna_wysokosci = _znajdz_kolumne(nazwy, KOLUMNY_WYSOKOSCI)
        pola = [None] * liczba_pol
        przeskalowane = 0
        maks_odchylenie = 0

        for nr, ((atrybuty, _), (wiersz, kolumna)) in enumerate(zip(rekordy, pozycje), 1):
            if pola[wiersz * n + kolumna]:
                raise BladModelu("importDuplicate", wiersz=wiersz, kolumna=kolumna)

            pokrycie, suma_oczka = self._pokrycie_oczka(atrybuty, kolumny, 100 if ulamki else 1, przecinek, nr)
            odchylenie = abs(suma_oczka - 100)
            maks_odchylenie = max(maks_odchylenie, odchylenie)

            if odchylenie > TOLERANCJA_SUMY_POKRYCIA:
                przeskalowane += 1

            pole = {"teren": dominujacy_typ(pokrycie), "pokrycie": pokrycie}

            # Wysokość: brak wartości (NULL — np. oczko bez budynków) = 0 m;
            # wartości ujemne (szum NMPT − NMT) też 0 m.
            if kolumna_wysokosci:
                h = _liczba(atrybuty.get(kolumna_wysokosci), przecinek)

                if h is not None and not jest_liczba(h):
                    raise BladModelu("importBadValue", nr=nr, kolumna=kolumna_wysokosci,
                                     wartosc=atrybuty.get(kolumna_wysokosci))

                pole["wysokosc"] = max(0, h or 0)

            pola[wiersz * n + kolumna] = pole

        ziarno = nowe_ziarno() if ziarno is None else int(ziarno)

        if georeferencja:
            georeferencja = {"uklad": uklad_pliku or uklad, **georeferencja}

        self.odtworz_stan({
            "format": self.config["FORMAT_ZAPISU"],
            "wersja": self.config["WERSJA_ZAPISU"],
            "tura": 0,
            "losowanie": {"ziarno": ziarno, "licznikEdycji": 0},
            "dzielnice": [],
            "georeferencja": georeferencja,
            "miasto": pola,
        })

        # Tura 0 z pogodą tego dnia z ziarna (jak nowa symulacja).
        self.klimat.reczny = False
        self.resetuj_do_tury_zero()

        return {
            "liczba_pol": liczba_pol,
            "ziarno": ziarno,
            "kolumny_pokrycia": kolumny,
            "kolumna_wysokosci": kolumna_wysokosci,
            "ulamki": ulamki,
            "przeskalowane": przeskalowane,
            "maks_odchylenie": zaokraglij(maks_odchylenie, 2),
            "georeferencja": georeferencja,
            "drogi": [a["drogi"] for a, _ in rekordy if isinstance(a.get("drogi"), str)],
        }

    def _ustal_polozenie(self, rekordy, nazwy, przecinek, n):
        """Zwraca ([(wiersz, kolumna)], georeferencja albo None)."""
        bok = self.config["ROZMIAR_POLA_M"]
        kol_w = _znajdz_kolumne(nazwy, KOLUMNY_WIERSZA)
        kol_k = _znajdz_kolumne(nazwy, KOLUMNY_KOLUMNY)
        pozycje = []

        # Geometria (prostokąty oczek) ma pierwszeństwo, bo daje też
        # georeferencję; jawne wiersz / kolumna tylko, gdy geometrii brak.
        ma_geometrie = all(prostokat or all(b in atrybuty for b in BOKI) for atrybuty, prostokat in rekordy)

        if kol_w and kol_k and not ma_geometrie:
            for nr, (atrybuty, _) in enumerate(rekordy, 1):
                w = _liczba(atrybuty.get(kol_w), przecinek)
                k = _liczba(atrybuty.get(kol_k), przecinek)

                if not jest_calkowita(w) or not jest_calkowita(k) or not (0 <= w < n and 0 <= k < n):
                    raise BladModelu("importOffGrid", nr=nr, n=n)

                pozycje.append((int(w), int(k)))

            return pozycje, None

        prostokaty = []

        for nr, (atrybuty, prostokat) in enumerate(rekordy, 1):
            if not prostokat:
                prostokat = [_liczba(atrybuty.get(b), przecinek) for b in BOKI]

                if not all(map(jest_liczba, prostokat)):
                    raise BladModelu("importNoPosition", nr=nr)

            left, top, right, bottom = prostokat
            bok_x, bok_y = right - left, top - bottom

            if abs(bok_x - bok) > bok * TOLERANCJA_GEOMETRII or abs(bok_y - bok) > bok * TOLERANCJA_GEOMETRII:
                raise BladModelu("importBadCellSize", nr=nr, oczekiwany=bok,
                                 bok=zaokraglij(max(abs(bok_x), abs(bok_y)), 4))

            prostokaty.append((left, top))

        x0 = min(left for left, _ in prostokaty)
        y0 = max(top for _, top in prostokaty)

        for nr, (left, top) in enumerate(prostokaty, 1):
            kolumna, wiersz = (left - x0) / bok, (y0 - top) / bok
            k, w = int(zaokraglij(kolumna, 0)), int(zaokraglij(wiersz, 0))

            if abs(kolumna - k) > TOLERANCJA_GEOMETRII or abs(wiersz - w) > TOLERANCJA_GEOMETRII \
                    or w >= n or k >= n:
                raise BladModelu("importOffGrid", nr=nr, n=n)

            pozycje.append((w, k))

        return pozycje, {"x0": x0, "y0": y0, "rozmiarPola": bok}

    @staticmethod
    def _pokrycie_oczka(atrybuty, kolumny, mnoznik, przecinek, nr):
        """Pokrycie przeskalowane do 100%, zaokrąglone do 0,01 pp (reszta
        zaokrągleń trafia do największego udziału), i suma przed skalowaniem."""
        surowe = {}

        for typ, kolumna in kolumny.items():
            wartosc = _liczba(atrybuty.get(kolumna), przecinek)

            if wartosc is None or wartosc == 0:
                continue

            if not jest_liczba(wartosc) or wartosc < 0:
                raise BladModelu("importBadValue", nr=nr, kolumna=kolumna, wartosc=atrybuty.get(kolumna))

            surowe[typ] = wartosc * mnoznik

        razem = suma(surowe.values())

        if razem <= 0:
            raise BladModelu("importEmptyCell", nr=nr)

        if razem < MIN_SUMA_POKRYCIA:
            raise BladModelu("importLowCoverage", nr=nr, suma=zaokraglij(razem, 1), min=MIN_SUMA_POKRYCIA)

        pokrycie = {typ: zaokraglij(wartosc * 100 / razem, 2) for typ, wartosc in surowe.items()}
        pokrycie = {typ: procent for typ, procent in pokrycie.items() if procent > 0}
        najwiekszy = dominujacy_typ(pokrycie)
        pokrycie[najwiekszy] = zaokraglij(pokrycie[najwiekszy] + 100 - suma(pokrycie.values()), 2)

        return pokrycie, razem
