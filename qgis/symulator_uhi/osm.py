"""
Dane OpenStreetMap dla siatki: pobranie (Overpass API), odczyt pliku .osm
i podział na typy terenu. Wynik geometrie_osm() ma tę samą postać co
zbierz_geometrie() w siatka.py, więc dalej idzie do pokrycie_oczek().

Dane © autorzy OpenStreetMap, licencja ODbL (openstreetmap.org/copyright).
"""

import hashlib
import html
import os
import re
import tempfile
import time

from qgis.core import (
    Qgis,
    QgsBlockingNetworkRequest,
    QgsCoordinateReferenceSystem,
    QgsCoordinateTransform,
    QgsFeature,
    QgsFeatureRequest,
    QgsGeometry,
    QgsHstoreUtils,
    QgsSpatialIndex,
    QgsVectorLayer,
)
from qgis.PyQt.QtCore import QByteArray, QUrl
from qgis.PyQt.QtNetwork import QNetworkRequest

from . import klasy_osm
from .siatka import DOKLADNOSC, geometria_powierzchniowa, tylko_powierzchnie
from .typy import BOK_OCZKA_M

ATRYBUCJA = "© autorzy OpenStreetMap (ODbL)"

SERWERY = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
LIMIT_CZASU_S = 50              # QGIS domyślnie zrywa połączenie po 60 s bez danych
RUNDY = 2                       # ile razy próbować wszystkich serwerów (błędy 502/504 bywają chwilowe)
PRZERWA_S = 10                  # przerwa między rundami
WAZNOSC_PLIKU_S = 24 * 3600     # tyle godzin ten sam obszar nie jest pobierany ponownie
KATALOG_PLIKOW = os.path.join(tempfile.gettempdir(), "symulator_uhi_osm")

ZIELEN = ("park", "forest", "meadow")


class BladOsm(Exception):
    """Komunikat dla użytkownika."""


# ---------------------------------------------------------------------
# Pobieranie
# ---------------------------------------------------------------------

def _wzorzec(wartosci):
    return "^(" + "|".join(sorted(wartosci)) + ")$"


def zapytanie_overpass(ramka):
    """Zapytanie o obiekty, które rozpoznaje klasy_osm. ramka: QgsRectangle w WGS 84."""
    warunki = ['["building"]']

    for klucz, wartosci in klasy_osm.POLIGONY:
        warunki.append(f'["{klucz}"~"{_wzorzec(wartosci)}"]')

    linie = {}
    for klucz, wartosc in klasy_osm.LINIE:
        linie.setdefault(klucz, set()).add(wartosc)

    bbox = f"({ramka.yMinimum():.6f},{ramka.xMinimum():.6f},{ramka.yMaximum():.6f},{ramka.xMaximum():.6f})"
    srodek = ramka.center()
    czesci = []

    for warunek in warunki:
        czesci.append(f"way{warunek}{bbox};")
        czesci.append(f'relation["type"="multipolygon"]{warunek}{bbox};')

    for klucz, wartosci in linie.items():
        czesci.append(f'way["{klucz}"~"{_wzorzec(wartosci)}"]{bbox};')

    czesci.append(f'way["natural"="coastline"]{bbox};')

    # Poligon otaczający całą ramkę nie ma w niej żadnej krawędzi, więc filtr
    # ramki go nie znajdzie. Zawiera jednak jej środek.
    for warunek in warunki[1:]:
        czesci.append(f"way(pivot.wokol){warunek};")
        czesci.append(f'relation(pivot.wokol)["type"="multipolygon"]{warunek};')

    return (
        f"[out:xml][timeout:{LIMIT_CZASU_S}];"
        f"is_in({srodek.y():.6f},{srodek.x():.6f})->.wokol;"
        f"({''.join(czesci)});(._;>;);out body;"
    )


def zapytanie_o_drogi(ramka):
    """Zapytanie o same drogi i tory (klasy_osm.DROGI). ramka: QgsRectangle w WGS 84."""
    bbox = f"({ramka.yMinimum():.6f},{ramka.xMinimum():.6f},{ramka.yMaximum():.6f},{ramka.xMaximum():.6f})"
    linie = {}
    for klucz, wartosc in klasy_osm.DROGI:
        linie.setdefault(klucz, set()).add(wartosc)

    czesci = [f'way["{klucz}"~"{_wzorzec(wartosci)}"]{bbox};' for klucz, wartosci in linie.items()]
    return f"[out:xml][timeout:{LIMIT_CZASU_S}];({''.join(czesci)});(._;>;);out body;"


def _sprawdz_odpowiedz(tresc):
    """Overpass zgłasza przekroczenie czasu lub pamięci w treści, z kodem 200."""
    if b"<html" in tresc[:500]:
        tekst = re.sub(r"<[^>]+>", "", tresc.decode("utf-8", "replace"))
        komunikat = re.search(r"Error\s*:\s*(.+)", tekst)
        raise BladOsm(html.unescape(komunikat[1]).strip()[:200] if komunikat else "serwer zwrócił stronę z błędem")

    if b"<osm" not in tresc[:500] or not tresc.rstrip().endswith(b"</osm>"):
        raise BladOsm("odpowiedź nie jest kompletnym plikiem OSM")

    if b"<remark>" in tresc[-2000:] and b"error" in tresc[-2000:]:
        raise BladOsm("serwer przerwał zapytanie (za duży obszar albo przeciążenie)")


def _zapytaj(serwer, zapytanie, feedback):
    zadanie = QNetworkRequest(QUrl(serwer))
    zadanie.setRawHeader(b"Content-Type", b"application/x-www-form-urlencoded")
    tresc = QByteArray(b"data=" + bytes(QUrl.toPercentEncoding(zapytanie)))

    polaczenie = QgsBlockingNetworkRequest()
    wynik = polaczenie.post(zadanie, tresc, True, feedback)

    if wynik != QgsBlockingNetworkRequest.ErrorCode.NoError:
        raise BladOsm(polaczenie.errorMessage() or "brak połączenia")

    odpowiedz = bytes(polaczenie.reply().content())
    _sprawdz_odpowiedz(odpowiedz)
    return odpowiedz


def _odczekaj(sekundy, feedback):
    koniec = time.monotonic() + sekundy

    while time.monotonic() < koniec and not (feedback is not None and feedback.isCanceled()):
        time.sleep(0.2)


def pobierz(zasieg, crs_siatki, kontekst, feedback=None, katalog=KATALOG_PLIKOW, zapytanie=zapytanie_overpass):
    """
    Pobiera dane dla zasięgu siatki i zwraca ścieżkę pliku .osm (świeży plik jest używany
    ponownie). zapytanie: funkcja ramka WGS 84 -> tekst zapytania.
    """
    do_wgs84 = QgsCoordinateTransform(
        crs_siatki, QgsCoordinateReferenceSystem("EPSG:4326"), kontekst.transformContext(),
    )
    tekst = zapytanie(do_wgs84.transformBoundingBox(zasieg))
    skrot = hashlib.sha256(tekst.encode()).hexdigest()[:16]
    sciezka = os.path.join(katalog, f"{skrot}.osm")

    if os.path.exists(sciezka) and time.time() - os.path.getmtime(sciezka) < WAZNOSC_PLIKU_S:
        if feedback is not None:
            feedback.pushInfo("Dane OSM dla tego obszaru są już pobrane (z ostatnich 24 godzin).")
        return sciezka

    bledy = {}              # serwer -> ostatni błąd

    for nr, serwer in enumerate(SERWERY * RUNDY):
        if nr and nr % len(SERWERY) == 0:
            _odczekaj(PRZERWA_S, feedback)

        if feedback is not None:
            if feedback.isCanceled():
                raise BladOsm("Przerwano pobieranie.")
            feedback.pushInfo(f"Pobieranie danych OSM: {QUrl(serwer).host()}…")

        try:
            tresc = _zapytaj(serwer, tekst, feedback)
        except BladOsm as blad:
            bledy[QUrl(serwer).host()] = str(blad)
            continue

        os.makedirs(katalog, exist_ok=True)
        tymczasowa = f"{sciezka}.{os.getpid()}.tmp"
        with open(tymczasowa, "wb") as plik:
            plik.write(tresc)
        os.replace(tymczasowa, sciezka)
        return sciezka

    raise BladOsm(
        "Nie udało się pobrać danych OpenStreetMap. Spróbuj za kilka minut albo wybierz "
        "mniejszy obszar. " + "; ".join(f"{host}: {blad}" for host, blad in bledy.items())
    )


# ---------------------------------------------------------------------
# Odczyt pliku .osm
# ---------------------------------------------------------------------

def _tagi(obiekt, nazwy_pol):
    """Atrybuty warstwy OGR i pole other_tags (hstore) jako jeden słownik."""
    tagi = {}

    for nazwa, wartosc in zip(nazwy_pol, obiekt.attributes()):
        if isinstance(wartosc, str) and wartosc:
            if nazwa == "other_tags":
                tagi.update(QgsHstoreUtils.parse(wartosc))
            else:
                tagi[nazwa] = wartosc

    return tagi


def _obiekty(sciezka, nazwa_warstwy, crs_siatki, kontekst, feedback):
    """(tagi, geometria w układzie siatki) wszystkich obiektów warstwy."""
    warstwa = QgsVectorLayer(f"{sciezka}|layername={nazwa_warstwy}", nazwa_warstwy, "ogr")

    if not warstwa.isValid():
        raise BladOsm(f"Nie można odczytać pliku OSM: {sciezka}")

    nazwy_pol = warstwa.fields().names()
    zapytanie = QgsFeatureRequest().setDestinationCrs(crs_siatki, kontekst.transformContext())

    for obiekt in warstwa.getFeatures(zapytanie):
        if feedback is not None and feedback.isCanceled():
            return
        yield _tagi(obiekt, nazwy_pol), obiekt.geometry()


# ---------------------------------------------------------------------
# Drogi na planszę
# ---------------------------------------------------------------------

UPROSZCZENIE_DROG_M = 1.0       # na planszy 1 m to 1% boku pola


def drogi_osm(sciezka, crs_siatki, zasieg, kontekst, feedback=None):
    """Plik .osm -> [(klasa, nazwa ulicy albo None, wieloczęściowa linia)] przycięte do zasięgu."""
    ramka = QgsGeometry.fromRect(zasieg)
    wynik = []

    for tagi, geometria in _obiekty(sciezka, "lines", crs_siatki, kontekst, feedback):
        klasa = klasy_osm.klasa_drogi(tagi)

        if klasa is None or not geometria.boundingBoxIntersects(zasieg):
            continue

        # Droga, która tylko dotyka brzegu, daje punkt.
        linia = geometria.intersection(ramka).simplify(UPROSZCZENIE_DROG_M)

        if not linia.isEmpty() and linia.type() == Qgis.GeometryType.Line and linia.convertToMultiType():
            wynik.append((klasa, tagi.get("name"), linia))

    return wynik


def drogi_w_oczkach(drogi, oczka):
    """
    Wynik drogi_osm() jako kolumna siatki: lista tekstów „klasa x y x y …|klasa …” (współrzędne
    w metrach, w układzie siatki), None dla oczka bez dróg. Każda linia jest zapisana w całości
    w oczku, w którym się zaczyna. Czyta to uhi/drogi.py.
    """
    n = round(len(oczka) ** 0.5)
    x0, y0 = oczka[0]["prostokat"].xMinimum(), oczka[0]["prostokat"].yMaximum()
    teksty = [[] for _ in oczka]

    for klasa, _, geometria in drogi:
        for linia in geometria.asMultiPolyline():
            kolumna = min(n - 1, max(0, int((linia[0].x() - x0) // BOK_OCZKA_M)))
            wiersz = min(n - 1, max(0, int((y0 - linia[0].y()) // BOK_OCZKA_M)))
            punkty = " ".join(f"{p.x():.0f} {p.y():.0f}" for p in linia)
            teksty[wiersz * n + kolumna].append(f"{klasa} {punkty}")

    return ["|".join(t) or None for t in teksty]


# ---------------------------------------------------------------------
# Zabudowa: typ strefy od budynków
# ---------------------------------------------------------------------

class _Budynki:
    """Obrysy budynków z typem i indeksem przestrzennym."""

    def __init__(self, lista):
        self.lista = lista          # [(geometria, typ, wysokość)]
        self.indeks = QgsSpatialIndex()

        for i, (geometria, _, _) in enumerate(lista):
            obiekt = QgsFeature(i)
            obiekt.setGeometry(geometria)
            self.indeks.addFeature(obiekt)

    def typ_okolicy(self, prostokat, czesc):
        """Typ o największej powierzchni zabudowy w oczku; bez budynków — typ najbliższego."""
        ramka = QgsGeometry.fromRect(prostokat)
        powierzchnie = {}

        for i in self.indeks.intersects(prostokat):
            geometria, typ, _ = self.lista[i]
            powierzchnia = geometria.intersection(ramka).area()

            if powierzchnia > 0:
                powierzchnie[typ] = powierzchnie.get(typ, 0.0) + powierzchnia

        if powierzchnie:
            return max(powierzchnie, key=powierzchnie.get)

        najblizsze = self.indeks.nearestNeighbor(czesc.boundingBox().center(), 1)
        return self.lista[najblizsze[0]][1] if najblizsze else "house"

    def srednia_wysokosc(self, prostokat):
        """Średnia wysokość budynków w oczku ważona powierzchnią obrysów; None bez budynków."""
        ramka = QgsGeometry.fromRect(prostokat)
        razem = suma = 0.0

        for i in self.indeks.intersects(prostokat):
            geometria, _, wysokosc = self.lista[i]
            powierzchnia = geometria.intersection(ramka).area()
            razem += powierzchnia
            suma += powierzchnia * wysokosc

        return suma / razem if razem > 0 else None


def podziel_strefy(strefa, budynki, oczka):
    """Strefa zabudowy (jedna geometria) -> {typ: [części]}, typ osobno w każdym oczku."""
    wynik = {}
    silnik = QgsGeometry.createGeometryEngine(strefa.constGet())
    silnik.prepareGeometry()

    for oczko in oczka:
        ramka = QgsGeometry.fromRect(oczko["prostokat"])

        if not silnik.intersects(ramka.constGet()):
            continue

        czesc = strefa.intersection(ramka)

        if czesc.area() > 0:
            typ = budynki.typ_okolicy(oczko["prostokat"], czesc)
            wynik.setdefault(typ, []).append(czesc)

    return wynik


# ---------------------------------------------------------------------
# Całość
# ---------------------------------------------------------------------

def geometrie_osm(sciezka, crs_siatki, zasieg, oczka, kontekst, feedback=None):
    """
    Plik .osm -> ({typ: [QgsGeometry]}, statystyki), w układzie siatki.

    Statystyki: obiekty, budynki, budynki_z_wysokoscia (z tagów, nie z szacunku),
    wysokosci (średnia wysokość budynków w każdym oczku, None bez budynków)
    i morze (czy w obszarze jest linia brzegowa; OSM nie ma poligonu morza).
    """
    grupy = {}              # typ -> geometrie
    slabe_place = []
    zielen = []             # wyraźna zieleń: wycina się ze stref, przemysłu i placów
    strefy = []
    budynki = []
    stat = {"obiekty": 0, "budynki": 0, "budynki_z_wysokoscia": 0, "morze": False}

    for tagi, surowa in _obiekty(sciezka, "multipolygons", crs_siatki, kontekst, feedback):
        klasa, slaba = klasy_osm.klasa_poligonu(tagi)

        if klasa is None or not surowa.boundingBoxIntersects(zasieg):
            continue

        geometria = geometria_powierzchniowa(surowa, 0)

        if geometria is None:
            continue

        stat["obiekty"] += 1

        if klasa == klasy_osm.BUDYNEK:
            wysokosc, z_danych = klasy_osm.wysokosc_budynku(tagi, geometria.area())
            typ = klasy_osm.typ_budynku(tagi, wysokosc)

            if typ is not None:
                budynki.append((geometria, typ, wysokosc))
                stat["budynki"] += 1
                stat["budynki_z_wysokoscia"] += z_danych
        elif klasa == klasy_osm.STREFA:
            strefy.append(geometria)
        elif klasa == "plaza" and slaba:
            slabe_place.append(geometria)
        else:
            grupy.setdefault(klasa, []).append(geometria)

            if klasa in ZIELEN and not slaba:
                zielen.append(geometria)

    for tagi, surowa in _obiekty(sciezka, "lines", crs_siatki, kontekst, feedback):
        if not surowa.boundingBoxIntersects(zasieg):
            continue

        if tagi.get("natural") == "coastline":
            stat["morze"] = True

        typ, szerokosc = klasy_osm.klasa_linii(tagi)
        geometria = geometria_powierzchniowa(surowa, szerokosc) if typ else None

        if geometria is not None:
            grupy.setdefault(typ, []).append(geometria)
            stat["obiekty"] += 1

    indeks_budynkow = _Budynki(budynki)
    stat["wysokosci"] = [indeks_budynkow.srednia_wysokosc(o["prostokat"]) for o in oczka]
    ramka = QgsGeometry.fromRect(zasieg)

    def polacz(geometrie, bez=None):
        """Suma geometrii w zasięgu siatki, bez obszaru `bez`."""
        if not geometrie:
            return QgsGeometry()
        wynik = tylko_powierzchnie(QgsGeometry.unaryUnion(geometrie, DOKLADNOSC).intersection(ramka, DOKLADNOSC))
        if not wynik.isEmpty() and bez is not None and not bez.isEmpty():
            wynik = tylko_powierzchnie(wynik.difference(bez, DOKLADNOSC))
        return wynik

    obszar_zieleni = polacz(zielen)
    place = polacz(slabe_place, obszar_zieleni)
    przemysl = polacz(grupy.pop("industrial", []), obszar_zieleni)
    strefa = polacz(strefy, obszar_zieleni)
    zabudowane = [g for g in (przemysl, strefa) if not g.isEmpty()]

    if not place.isEmpty():
        grupy.setdefault("plaza", []).append(place)

    if not przemysl.isEmpty():
        grupy["industrial"] = [przemysl]

    if not strefa.isEmpty():
        for typ, czesci in podziel_strefy(strefa, indeks_budynkow, oczka).items():
            grupy.setdefault(typ, []).extend(czesci)

    # Budynki poza strefami i przemysłem: sam obrys.
    obszar_zabudowany = QgsGeometry.unaryUnion(zabudowane, DOKLADNOSC) if zabudowane else None
    obrysy = {}
    for geometria, typ, _ in budynki:
        obrysy.setdefault(typ, []).append(geometria)
    for typ, geometrie in obrysy.items():
        reszta = polacz(geometrie, obszar_zabudowany)
        if not reszta.isEmpty():
            grupy.setdefault(typ, []).append(reszta)

    return grupy, stat
