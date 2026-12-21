"""
Rdzeń wtyczki (bez parametrów Processing): oczka siatki, pokrycie terenu
w oczkach i średnia wysokość obiektów. Wynik ma kolumny, które czyta
importer symulatora (uhi/importer.py, docs/import-qgis.md).
"""

import math

from qgis.core import (
    Qgis,
    QgsCoordinateReferenceSystem,
    QgsCoordinateTransform,
    QgsCsException,
    QgsDistanceArea,
    QgsFeature,
    QgsFeatureRequest,
    QgsGeometry,
    QgsGeometryParameters,
    QgsPointXY,
    QgsRectangle,
    QgsSpatialIndex,
)

from .typy import BOK_OCZKA_M, ID_TYPOW, KOLEJNOSC_NAKLADANIA, LICZBA_OCZEK

OCZEK_W_KAFLU = 4
TOLERANCJA_BOKU = 0.01       # dopuszczalny błąd prawdziwej długości boku oczka (1%)

# Współrzędne w działaniach na geometriach zaokrąglane do 1 mm. Bez tego GEOS
# przy prawie pokrywających się krawędziach (częste w OSM) potrafi po cichu
# zgubić kawałek sumy i policzyć ten sam obszar dwa razy.
DOKLADNOSC = QgsGeometryParameters()
DOKLADNOSC.setGridSize(0.001)

try:
    import numpy as np
except ImportError:          # bez numpy wysokość liczy się wolniej
    np = None


# ---------------------------------------------------------------------
# Oczka
# ---------------------------------------------------------------------

def narozniki_siatki(zasieg, n=LICZBA_OCZEK):
    """
    Lewy górny róg siatki n × n oczek po 100 m, której środek jest
    najbliżej środka zasięgu, wyrównany do pełnych 100 m.
    """
    bok = n * BOK_OCZKA_M
    x0 = round((zasieg.center().x() - bok / 2) / BOK_OCZKA_M) * BOK_OCZKA_M
    y0 = round((zasieg.center().y() + bok / 2) / BOK_OCZKA_M) * BOK_OCZKA_M
    return x0, y0


def oczka_siatki(x0, y0, n=LICZBA_OCZEK):
    """Lista oczek {wiersz, kolumna, prostokat}; wiersz 0 = północ."""
    oczka = []

    for w in range(n):
        for k in range(n):
            left = x0 + k * BOK_OCZKA_M
            top = y0 - w * BOK_OCZKA_M
            oczka.append({
                "wiersz": w,
                "kolumna": k,
                "prostokat": QgsRectangle(left, top - BOK_OCZKA_M, left + BOK_OCZKA_M, top),
            })

    return oczka


def zasieg_siatki(x0, y0, n=LICZBA_OCZEK):
    bok = n * BOK_OCZKA_M
    return QgsRectangle(x0, y0 - bok, x0 + bok, y0)


# ---------------------------------------------------------------------
# Czy układ pasuje do miejsca
# ---------------------------------------------------------------------

def strefa_utm(dlugosc, szerokosc):
    """Kod strefy UTM (WGS 84) dla punktu w stopniach; None poza zasięgiem UTM."""
    if not -80 <= szerokosc <= 84:
        return None

    strefa = min(60, math.floor((dlugosc + 180) / 6) + 1)
    return f"EPSG:{(32600 if szerokosc >= 0 else 32700) + strefa}"


def ostrzezenie_o_ukladzie(crs, srodek, kontekst):
    """
    Mierzy na elipsoidzie bok oczka w środku obszaru. Zwraca tekst ostrzeżenia,
    gdy różni się od 100 m o więcej niż TOLERANCJA_BOKU, a None, gdy układ pasuje.
    Wyłapuje m.in. EPSG:2180 poza Polską, EPSG:3857 i układy w stopach.
    """
    wgs84 = QgsCoordinateReferenceSystem("EPSG:4326")
    na_stopnie = QgsCoordinateTransform(crs, wgs84, kontekst.transformContext())
    miara = QgsDistanceArea()
    miara.setSourceCrs(wgs84, kontekst.transformContext())
    miara.setEllipsoid("EPSG:7030")       # elipsoida WGS 84
    pol = BOK_OCZKA_M / 2
    x, y = srodek.x(), srodek.y()

    try:
        punkt = na_stopnie.transform(srodek)
        boki = [
            miara.measureLine(na_stopnie.transform(QgsPointXY(x - dx, y - dy)),
                              na_stopnie.transform(QgsPointXY(x + dx, y + dy)))
            for dx, dy in ((pol, 0), (0, pol))
        ]
    except QgsCsException:
        boki = [math.nan]

    if not all(math.isfinite(bok) for bok in boki):
        return f"Układ {crs.authid()} nie pasuje do tego miejsca: nie da się w nim zmierzyć oczka."

    bok = max(boki, key=lambda b: abs(b - BOK_OCZKA_M))

    if abs(bok - BOK_OCZKA_M) <= TOLERANCJA_BOKU * BOK_OCZKA_M:
        return None

    utm = strefa_utm(punkt.x(), punkt.y())
    return (
        f"Układ {crs.authid()} nie pasuje do tego miejsca: bok oczka ma w terenie {bok:.1f} m "
        f"zamiast {BOK_OCZKA_M:g} m."
        + (f" Wybierz układ dla tego miejsca, np. {utm}." if utm else "")
    )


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


def tylko_powierzchnie(geometria):
    """
    Same poligony z wyniku przecięcia albo sumy. Kształty stykające się
    krawędzią zostawiają w nim linie i punkty, a działania z DOKLADNOSC
    na takiej mieszance dają błędne powierzchnie.
    """
    if geometria.isEmpty() or geometria.type() == Qgis.GeometryType.Polygon:
        return geometria

    poligony = [g for g in geometria.asGeometryCollection() if g.type() == Qgis.GeometryType.Polygon]
    return QgsGeometry.unaryUnion(poligony) if poligony else QgsGeometry()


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

        geometria = tylko_powierzchnie(QgsGeometry.unaryUnion(grupy[typ], DOKLADNOSC).intersection(ramka, DOKLADNOSC))

        if zajete is not None and not geometria.isEmpty():
            geometria = tylko_powierzchnie(geometria.difference(zajete, DOKLADNOSC))

        if geometria.isEmpty():
            continue

        wynik[typ] = geometria
        zajete = geometria if zajete is None else QgsGeometry.unaryUnion([zajete, geometria], DOKLADNOSC)

    return wynik


def _pokrycie_kafla(oczka, geometrie_typow):
    """Udział [%] każdego typu w każdym z podanych oczek: lista {typ: procent}."""
    pole_oczka = BOK_OCZKA_M * BOK_OCZKA_M
    wynik = []

    for oczko in oczka:
        prostokat = QgsGeometry.fromRect(oczko["prostokat"])
        udzialy = {}

        for typ, geometria in geometrie_typow.items():
            if not geometria.boundingBoxIntersects(oczko["prostokat"]):
                continue

            procent = geometria.intersection(prostokat).area() / pole_oczka * 100

            if procent > 1e-6:
                udzialy[typ] = procent

        wynik.append(udzialy)

    return wynik


def pokrycie_oczek(oczka, grupy, feedback=None):
    """
    {typ: [geometrie]} -> udział [%] każdego typu w każdym oczku: lista
    {typ: procent}, bez podwójnego liczenia nakładających się typów.

    Liczone kaflami po OCZEK_W_KAFLU × OCZEK_W_KAFLU oczek: scalanie geometrii
    całego miasta naraz trwa przy siatce 60 × 60 kilka minut.
    """
    indeks = QgsSpatialIndex()
    czesci = []             # [(typ, geometria)]; wieloczęściowe rozbite, żeby kafel brał tylko bliskie

    for typ, geometrie in grupy.items():
        for geometria in geometrie:
            for czesc in geometria.asGeometryCollection():
                obiekt = QgsFeature(len(czesci))
                obiekt.setGeometry(czesc)
                indeks.addFeature(obiekt)
                czesci.append((typ, czesc))

    kafle = {}
    for i, oczko in enumerate(oczka):
        kafle.setdefault((oczko["wiersz"] // OCZEK_W_KAFLU, oczko["kolumna"] // OCZEK_W_KAFLU), []).append(i)

    wynik = [{} for _ in oczka]

    for nr, numery in enumerate(kafle.values()):
        if feedback is not None:
            if feedback.isCanceled():
                break
            feedback.setProgress(30 + 50 * nr / len(kafle))

        oczka_kafla = [oczka[i] for i in numery]
        zasieg = QgsRectangle(oczka_kafla[0]["prostokat"])
        for oczko in oczka_kafla[1:]:
            zasieg.combineExtentWith(oczko["prostokat"])

        ramka = QgsGeometry.fromRect(zasieg)
        lokalne = {}
        for j in indeks.intersects(zasieg):
            typ, czesc = czesci[j]
            przycieta = tylko_powierzchnie(czesc.intersection(ramka))

            if not przycieta.isEmpty():
                lokalne.setdefault(typ, []).append(przycieta)

        for i, udzialy in zip(numery, _pokrycie_kafla(oczka_kafla, scal_typy(lokalne, zasieg))):
            wynik[i] = udzialy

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


def wczytaj_raster(warstwa, zasieg, n=LICZBA_OCZEK, liczba=None, maks_pikseli=8000):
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
        liczba = max(n, int(round(zasieg.width() / piksel / n)) * n)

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


def srednie_wysokosci(nmpt, nmt, prog, n=LICZBA_OCZEK):
    """
    Średnia wysokość obiektów w każdym oczku: z pikseli, w których
    nDSM = NMPT − NMT (albo sam nDSM, gdy nmt is None) przekracza próg.
    Zwraca listę n × n wartości (None = brak obiektów wyższych od progu).
    """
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
