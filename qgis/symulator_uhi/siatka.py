"""
Rdzeń wtyczki (bez parametrów Processing): oczka siatki, pokrycie terenu
w oczkach i średnia wysokość obiektów. Wynik ma kolumny, które czyta
importer symulatora (javaScript/import.js, docs/import-qgis.md).
"""

import math

from qgis.core import (
    Qgis,
    QgsCoordinateTransform,
    QgsFeatureRequest,
    QgsGeometry,
    QgsRectangle,
)

from .typy import BOK_OCZKA_M, ID_TYPOW, KOLEJNOSC_NAKLADANIA, LICZBA_OCZEK

try:
    import numpy as np
except ImportError:          # bez numpy wysokość liczy się wolniej
    np = None


# ---------------------------------------------------------------------
# Oczka
# ---------------------------------------------------------------------

def narozniki_siatki(zasieg):
    """
    Lewy górny róg siatki 20 × 20 oczek po 100 m, której środek jest
    najbliżej środka zasięgu, wyrównany do pełnych 100 m.
    """
    bok = LICZBA_OCZEK * BOK_OCZKA_M
    x0 = round((zasieg.center().x() - bok / 2) / BOK_OCZKA_M) * BOK_OCZKA_M
    y0 = round((zasieg.center().y() + bok / 2) / BOK_OCZKA_M) * BOK_OCZKA_M
    return x0, y0


def oczka_siatki(x0, y0):
    """Lista oczek {wiersz, kolumna, prostokat}; wiersz 0 = północ."""
    oczka = []

    for w in range(LICZBA_OCZEK):
        for k in range(LICZBA_OCZEK):
            left = x0 + k * BOK_OCZKA_M
            top = y0 - w * BOK_OCZKA_M
            oczka.append({
                "wiersz": w,
                "kolumna": k,
                "prostokat": QgsRectangle(left, top - BOK_OCZKA_M, left + BOK_OCZKA_M, top),
            })

    return oczka


def zasieg_siatki(x0, y0):
    bok = LICZBA_OCZEK * BOK_OCZKA_M
    return QgsRectangle(x0, y0 - bok, x0 + bok, y0)


# ---------------------------------------------------------------------
# Geometrie źródłowe
# ---------------------------------------------------------------------

def geometria_powierzchniowa(geometria, szerokosc_linii):
    """
    Poligon -> poprawiony poligon; linia -> bufor o połowie szerokości;
    punkt -> None (punkt nie ma powierzchni).
    """
    if geometria is None or geometria.isEmpty():
        return None

    rodzaj = geometria.type()

    if rodzaj == Qgis.GeometryType.Polygon:
        return geometria if geometria.isGeosValid() else geometria.makeValid()

    if rodzaj == Qgis.GeometryType.Line and szerokosc_linii > 0:
        return geometria.buffer(szerokosc_linii / 2, 4)

    return None


def zbierz_geometrie(zrodlo, crs_siatki, zasieg, kontekst, przypisz, szerokosc_linii, feedback=None):
    """
    Czyta obiekty źródła w zasięgu siatki (w jej układzie) i grupuje je
    według typu terenu: przypisz(obiekt) -> id typu albo None.
    Zwraca ({typ: [QgsGeometry]}, statystyki).
    """
    transformacja = QgsCoordinateTransform(zrodlo.sourceCrs(), crs_siatki, kontekst.transformContext())
    zasieg_zrodla = transformacja.transformBoundingBox(zasieg, Qgis.TransformDirection.Reverse)

    zapytanie = QgsFeatureRequest().setFilterRect(zasieg_zrodla)
    zapytanie.setDestinationCrs(crs_siatki, kontekst.transformContext())

    grupy = {}
    stat = {"obiekty": 0, "punkty": 0, "bez_typu": {}}

    for obiekt in zrodlo.getFeatures(zapytanie):
        if feedback is not None and feedback.isCanceled():
            break

        typ = przypisz(obiekt)
        geometria = geometria_powierzchniowa(obiekt.geometry(), szerokosc_linii)

        if geometria is None:
            if obiekt.hasGeometry() and obiekt.geometry().type() == Qgis.GeometryType.Point:
                stat["punkty"] += 1
            continue

        if typ is None:
            klucz = str(getattr(przypisz, "ostatni_kod", "?"))
            stat["bez_typu"][klucz] = stat["bez_typu"].get(klucz, 0) + geometria.area()
            continue

        grupy.setdefault(typ, []).append(geometria)
        stat["obiekty"] += 1

    return grupy, stat


def scal_typy(grupy, zasieg):
    """
    {typ: [geometrie]} -> {typ: jedna geometria w zasięgu siatki}, bez
    nakładania się typów: obszar wspólny dostaje typ wcześniejszy
    w KOLEJNOSC_NAKLADANIA.
    """
    ramka = QgsGeometry.fromRect(zasieg)
    zajete = None
    wynik = {}

    for typ in KOLEJNOSC_NAKLADANIA:
        if not grupy.get(typ):
            continue

        geometria = QgsGeometry.unaryUnion(grupy[typ]).intersection(ramka)

        if zajete is not None and not geometria.isEmpty():
            geometria = geometria.difference(zajete)

        if geometria.isEmpty():
            continue

        wynik[typ] = geometria
        zajete = geometria if zajete is None else QgsGeometry.unaryUnion([zajete, geometria])

    return wynik


def pokrycie_oczek(oczka, geometrie_typow, feedback=None):
    """Udział [%] każdego typu w każdym oczku: lista {typ: procent}."""
    pole_oczka = BOK_OCZKA_M * BOK_OCZKA_M
    silniki = {}

    for typ, geometria in geometrie_typow.items():
        silnik = QgsGeometry.createGeometryEngine(geometria.constGet())
        silnik.prepareGeometry()
        silniki[typ] = (geometria, silnik)

    wynik = []

    for i, oczko in enumerate(oczka):
        if feedback is not None:
            if feedback.isCanceled():
                break
            feedback.setProgress(40 + 40 * i / len(oczka))

        prostokat = QgsGeometry.fromRect(oczko["prostokat"])
        udzialy = {}

        for typ, (geometria, silnik) in silniki.items():
            if not silnik.intersects(prostokat.constGet()):
                continue

            procent = geometria.intersection(prostokat).area() / pole_oczka * 100

            if procent > 1e-6:
                udzialy[typ] = procent

        wynik.append(udzialy)

    return wynik


# ---------------------------------------------------------------------
# Wysokość obiektów z rastra (nDSM = NMPT − NMT)
# ---------------------------------------------------------------------

def _blok_jako_tablica(blok):
    """QgsRasterBlock -> numpy.ndarray float z NaN zamiast NoData."""
    if hasattr(blok, "as_numpy"):
        tablica = blok.as_numpy(use_masking=True)
        if hasattr(tablica, "filled"):
            return tablica.astype(float).filled(np.nan)
        return tablica.astype(float)

    typy = {
        Qgis.DataType.Byte: np.uint8, Qgis.DataType.UInt16: np.uint16, Qgis.DataType.Int16: np.int16,
        Qgis.DataType.UInt32: np.uint32, Qgis.DataType.Int32: np.int32,
        Qgis.DataType.Float32: np.float32, Qgis.DataType.Float64: np.float64,
    }
    tablica = np.frombuffer(bytes(blok.data()), dtype=typy[blok.dataType()])
    tablica = tablica.reshape(blok.height(), blok.width()).astype(float)

    if blok.hasNoDataValue():
        tablica[tablica == blok.noDataValue()] = np.nan

    return tablica


def wczytaj_raster(warstwa, zasieg, liczba=None, maks_pikseli=8000):
    """
    Wartości pasma 1 w zasięgu siatki: (tablica, rozdzielczość_m). Raster
    musi być w układzie siatki (sprawdza wywołujący). Bez `liczba`
    (pikseli na bok) rozdzielczość jest jak w rastrze, najwyżej
    maks_pikseli na bok.
    """
    dostawca = warstwa.dataProvider()

    if liczba is None:
        piksel = max(warstwa.rasterUnitsPerPixelX(), zasieg.width() / maks_pikseli)
        # Wielokrotność liczby oczek, żeby każde oczko miało tyle samo pikseli.
        liczba = max(LICZBA_OCZEK, int(round(zasieg.width() / piksel / LICZBA_OCZEK)) * LICZBA_OCZEK)

    blok = dostawca.block(1, zasieg, liczba, liczba)

    if np is not None:
        return _blok_jako_tablica(blok), zasieg.width() / liczba

    # Bez numpy: lista list (wolniej).
    wiersze = []
    for r in range(liczba):
        wiersze.append([
            math.nan if blok.isNoData(r, c) else blok.value(r, c) for c in range(liczba)
        ])
    return wiersze, zasieg.width() / liczba


def srednie_wysokosci(nmpt, nmt, prog):
    """
    Średnia wysokość obiektów w każdym oczku: z pikseli, w których
    nDSM = NMPT − NMT (albo sam nDSM, gdy nmt is None) przekracza próg.
    Zwraca listę 400 wartości (None = brak obiektów wyższych od progu).
    """
    n = LICZBA_OCZEK

    if np is not None:
        ndsm = nmpt if nmt is None else nmpt - nmt
        na_oczko = ndsm.shape[0] // n
        wynik = []

        for w in range(n):
            for k in range(n):
                wycinek = ndsm[w * na_oczko:(w + 1) * na_oczko, k * na_oczko:(k + 1) * na_oczko]
                wysokie = wycinek[np.isfinite(wycinek) & (wycinek > prog)]
                wynik.append(float(wysokie.mean()) if wysokie.size else None)

        return wynik

    na_oczko = len(nmpt) // n
    wynik = []

    for w in range(n):
        for k in range(n):
            wartosci = []
            for r in range(w * na_oczko, (w + 1) * na_oczko):
                for c in range(k * na_oczko, (k + 1) * na_oczko):
                    h = nmpt[r][c] - (nmt[r][c] if nmt is not None else 0)
                    if not math.isnan(h) and h > prog:
                        wartosci.append(h)
            wynik.append(sum(wartosci) / len(wartosci) if wartosci else None)

    return wynik


def zaokraglone_pokrycie(udzialy):
    """Pełna lista kolumn <typ>_pc (0 dla brakujących), 2 miejsca po przecinku."""
    return {typ: round(udzialy.get(typ, 0.0), 2) for typ in ID_TYPOW}
