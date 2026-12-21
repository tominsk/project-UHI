"""Drogi z QGIS do narysowania na planszy (javaScript/drogi.js).

Plik to GeoJSON z liniami w układzie siatki: warstwa „Drogi” z wtyczki albo dowolna
inna warstwa liniowa. Atrybut „klasa” ustala grubość linii; bez niego droga jest
lokalna. Drogi nie zmieniają pokrycia pól ani temperatur, więc model ich nie
przechowuje: trzyma je strona i dopisuje do zapisu miasta.

Siatka z OpenStreetMap ma drogi w sobie, w kolumnie „drogi” (drogi_z_siatki).
"""

import re

from .bledy import BladModelu
from .importer import _uklad_geojson
from .liczby import jest_liczba
from .zapis import wczytaj_json

KLASY = ("glowna", "zbiorcza", "lokalna", "kolej")      # jak KLASY_DROG we wtyczce


def _linie(geometria):
    """Listy współrzędnych z LineString i MultiLineString."""
    if not isinstance(geometria, dict) or not isinstance(geometria.get("coordinates"), list):
        return []

    wspolrzedne = geometria["coordinates"]
    return {"LineString": [wspolrzedne], "MultiLineString": wspolrzedne}.get(geometria.get("type"), [])


def _na_planszy(punkty, n):
    """Dzieli linię na części z odcinkami, które mogą przecinać planszę n × n."""
    czesc = []

    for a, b in zip(punkty, punkty[1:]):
        poza = any(max(a[os], b[os]) < 0 or min(a[os], b[os]) > n for os in (0, 1))

        if not poza:
            czesc = czesc or [a]
            czesc.append(b)
        elif czesc:
            yield czesc
            czesc = []

    if czesc:
        yield czesc


def _dodaj_linie(wynik, klasa, linia, georeferencja, n):
    """Linia [(x, y)] w układzie siatki -> wpisy w polach planszy."""
    x0, y0, bok = georeferencja["x0"], georeferencja["y0"], georeferencja["rozmiarPola"]
    punkty = []

    for x, y in linia:
        punkt = round((x - x0) / bok, 2), round((y0 - y) / bok, 2)

        if not punkty or punkt != punkty[-1]:
            punkty.append(punkt)

    for czesc in _na_planszy(punkty, n):
        wynik.append({
            "klasa": klasa if klasa in KLASY else "lokalna",
            "punkty": [wartosc for punkt in czesc for wartosc in punkt],
        })


def drogi_z_siatki(teksty, georeferencja, n):
    """Kolumna „drogi” siatki („klasa x y x y …|klasa …”) -> jak wczytaj_drogi().
    Drogi są dodatkiem do siatki, więc niepoprawne wpisy są pomijane."""
    wynik = []

    for wpis in "|".join(teksty).split("|") if georeferencja else []:
        klasa, *liczby = wpis.split() or [""]

        if len(liczby) >= 4 and len(liczby) % 2 == 0 and all(re.fullmatch(r"-?[0-9]{1,9}", w) for w in liczby):
            xy = [int(w) for w in liczby]
            _dodaj_linie(wynik, klasa, zip(xy[::2], xy[1::2]), georeferencja, n)

    return wynik


def wczytaj_drogi(tekst, georeferencja, n):
    """GeoJSON -> [{"klasa", "punkty": [x1, y1, x2, y2, ...]}].

    Współrzędne w polach od lewego górnego rogu planszy: (2.5, 0) to środek
    górnej krawędzi trzeciego pola. Zaokrąglone do 0,01 pola (1 m).
    """
    if not georeferencja:
        raise BladModelu("importRoadsNoGeoref")

    try:
        dane = wczytaj_json(tekst.lstrip("\ufeff"))
    except ValueError as e:
        raise BladModelu("importBadFile") from e

    if not isinstance(dane, dict) or not isinstance(dane.get("features"), list):
        raise BladModelu("importBadFile")

    uklad_pliku, uklad_mapy = _uklad_geojson(dane), georeferencja["uklad"]

    if uklad_pliku and uklad_mapy and uklad_pliku.upper() != uklad_mapy.upper():
        raise BladModelu("importRoadsCrs", plik=uklad_pliku, mapa=uklad_mapy)

    sa_linie = False
    wynik = []

    for obiekt in dane["features"]:
        obiekt = obiekt if isinstance(obiekt, dict) else {}
        atrybuty = obiekt.get("properties")
        klasa = atrybuty.get("klasa") if isinstance(atrybuty, dict) else None

        for linia in _linie(obiekt.get("geometry")):
            linia = linia if isinstance(linia, list) else []

            for p in linia:
                if not isinstance(p, list) or len(p) < 2 or not jest_liczba(p[0]) or not jest_liczba(p[1]):
                    raise BladModelu("importBadFile")

            sa_linie = sa_linie or len(linia) > 1
            _dodaj_linie(wynik, klasa, [p[:2] for p in linia], georeferencja, n)

    if not wynik:
        raise BladModelu("importRoadsOutside" if sa_linie else "importRoadsNoLines")

    return wynik
