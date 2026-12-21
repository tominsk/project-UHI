"""
Test wtyczki „Symulator UHI” w prawdziwym QGIS, bez okna programu.

Uruchom Pythonem z QGIS (Windows, QGIS 4):
    "C:\\Program Files\\QGIS 4.2.3\\bin\\python-qgis.bat" qgis/testy/test_wtyczki.py

Tworzy sztuczne warstwy i rastry w EPSG:2180, uruchamia algorytmy
wtyczki i sprawdza wyniki. Siatka trafia też do importera symulatora
(uhi/importer.py) i do serii symulacji (uhi/serie.py), a ich wynik wraca
algorytmem „Wyniki na mapę”.
"""

import json
import os
import sys
import tempfile

KATALOG_TESTU = os.path.dirname(os.path.abspath(__file__))
KATALOG_PROJEKTU = os.path.dirname(os.path.dirname(KATALOG_TESTU))
sys.path.insert(0, os.path.dirname(KATALOG_TESTU))           # qgis/ -> pakiet symulator_uhi
sys.path.insert(1, KATALOG_PROJEKTU)                         # pakiet uhi

from qgis.core import (  # noqa: E402
    QgsApplication, QgsCoordinateReferenceSystem, QgsFeature, QgsGeometry,
    QgsCoordinateTransform, QgsPointXY, QgsProcessingContext, QgsProcessingFeedback, QgsProject, QgsRasterLayer,
    QgsRectangle, QgsVectorLayer,
)

aplikacja = QgsApplication([], False)
aplikacja.initQgis()
sys.path.append(os.path.join(QgsApplication.prefixPath(), "python", "plugins"))

import processing  # noqa: E402
from processing.core.Processing import Processing  # noqa: E402

Processing.initialize()

from symulator_uhi import osm, siatka  # noqa: E402
from symulator_uhi.alg_wyniki import StylDeltaT, wczytaj_pola  # noqa: E402
from symulator_uhi.provider import DostawcaSymulatoraUhi  # noqa: E402
from symulator_uhi.typy import ID_TYPOW  # noqa: E402
from uhi import BladModelu, Model, serie  # noqa: E402

# Referencja musi żyć do końca (jak self.dostawca we wtyczce), inaczej Python
# zwolni obiekty algorytmów i createInstance() zawiedzie.
DOSTAWCA = DostawcaSymulatoraUhi()
QgsApplication.processingRegistry().addProvider(DOSTAWCA)

CRS = "EPSG:2180"
X0, Y0 = 636000.0, 488000.0           # lewy górny róg oczekiwanej siatki
TMP = tempfile.mkdtemp(prefix="uhi-qgis-")
wyniki_testow = []


def test(nazwa):
    def dekorator(funkcja):
        try:
            funkcja()
            wyniki_testow.append((nazwa, None))
            print(f"ok      {nazwa}")
        except Exception as blad:  # noqa: BLE001
            import traceback
            wyniki_testow.append((nazwa, blad))
            print(f"BŁĄD    {nazwa}\n{traceback.format_exc()}")
        return funkcja
    return dekorator


def warstwa(rodzaj, geometrie, pola="", atrybuty=None):
    w = QgsVectorLayer(f"{rodzaj}?crs={CRS}{pola}", "test", "memory")
    obiekty = []
    for i, wkt in enumerate(geometrie):
        f = QgsFeature(w.fields())
        f.setGeometry(QgsGeometry.fromWkt(wkt))
        if atrybuty:
            f.setAttributes(atrybuty[i])
        obiekty.append(f)
    w.dataProvider().addFeatures(obiekty)
    QgsProject.instance().addMapLayer(w)
    return w


def prostokat(x1, y1, x2, y2):
    return QgsGeometry.fromRect(QgsRectangle(x1, y1, x2, y2)).asWkt()


def raster(nazwa, funkcja, piksel=1.0):
    """GeoTIFF EPSG:2180 nad obszarem siatki: wartość = funkcja(x, y)."""
    import numpy as np
    from osgeo import gdal, osr

    n = int(2000 / piksel)
    xs = X0 + (np.arange(n) + 0.5) * piksel
    ys = Y0 - (np.arange(n) + 0.5) * piksel
    siatka_x, siatka_y = np.meshgrid(xs, ys)
    dane = funkcja(siatka_x, siatka_y).astype("float32")

    sciezka = os.path.join(TMP, f"{nazwa}.tif")
    ds = gdal.GetDriverByName("GTiff").Create(sciezka, n, n, 1, gdal.GDT_Float32)
    ds.SetGeoTransform((X0, piksel, 0, Y0, 0, -piksel))
    srs = osr.SpatialReference()
    srs.ImportFromEPSG(2180)
    ds.SetProjection(srs.ExportToWkt())
    ds.GetRasterBand(1).WriteArray(dane)
    ds.GetRasterBand(1).SetNoDataValue(-9999)
    ds = None
    w = QgsRasterLayer(sciezka, nazwa)
    assert w.isValid(), sciezka
    return w


def czytaj_csv(sciezka):
    import csv
    with open(sciezka, encoding="utf-8") as plik:
        return list(csv.DictReader(plik))


def uruchom(algorytm, parametry):
    kontekst = QgsProcessingContext()
    kontekst.setProject(QgsProject.instance())
    return processing.run(algorytm, parametry, context=kontekst, feedback=QgsProcessingFeedback())


# --- dane testowe ----------------------------------------------------------
# Oczko (w, k) ma left = X0 + 100k, top = Y0 - 100w.

def oczko(w, k):
    return X0 + 100 * k, Y0 - 100 * (w + 1), X0 + 100 * (k + 1), Y0 - 100 * w


park = warstwa("Polygon", [prostokat(X0, Y0 - 500, X0 + 500, Y0)])                        # wiersze 0–4, kolumny 0–4
blok = warstwa("Polygon", [prostokat(X0 + 300, Y0 - 1000, X0 + 1000, Y0 - 300)])           # nachodzi na park w (3–4, 3–4)
woda = warstwa("Polygon", [prostokat(X0 + 1500, Y0 - 2000, X0 + 1700, Y0)])                # kolumny 15–16
droga = warstwa("LineString", [f"LINESTRING({X0} {Y0 - 1350}, {X0 + 2000} {Y0 - 1350})"])  # środek wiersza 13
punkty = warstwa("Point", [f"POINT({X0 + 50} {Y0 - 1950})"])

ua = warstwa(
    "Polygon",
    [prostokat(X0, Y0 - 2000, X0 + 1000, Y0), prostokat(X0 + 1000, Y0 - 2000, X0 + 2000, Y0),
     prostokat(X0 + 1000, Y0 - 100, X0 + 1100, Y0)],
    "&field=code_2018:string(10)",
    [["11100"], ["31000"], ["13100"]],                     # 13100 (kopalnie) nie ma przypisania
)

zasieg = f"{X0 + 7},{X0 + 2007},{Y0 - 1993},{Y0 + 7} [{CRS}]"   # lekko przesunięty — siatka się wyrówna

ndsm = raster("ndsm", lambda x, y: ((x < X0 + 100) & (y > Y0 - 100)) * 30.0 + 1.0)   # oczko (0,0): 30 m
nmt = raster("nmt", lambda x, y: 100.0 + 0 * x)
nmpt = raster("nmpt", lambda x, y: 100.0 + ((x < X0 + 100) & (y > Y0 - 100)) * 30.0)


# --- testy -----------------------------------------------------------------

siatka_csv = os.path.join(TMP, "siatka.csv")


@test("siatka z warstw: 400 oczek wyrównanych do 100 m, wiersz 0 na północy")
def _():
    uruchom("symulatoruhi:siatka_z_warstw", {
        "ZASIEG": zasieg, "UKLAD": CRS,
        "WARSTWA_PARK": park, "WARSTWA_BLOCK": blok, "WARSTWA_WATER": woda,
        "WARSTWA_ROAD": droga, "WARSTWA_HOUSE": punkty,
        "SZEROKOSC_LINII": 10, "WYPELNIENIE": 0, "NDSM": ndsm, "PROG_WYSOKOSCI": 2.5,
        "WYNIK": siatka_csv,
    })
    wiersze = czytaj_csv(siatka_csv)
    assert len(wiersze) == 400, len(wiersze)
    pierwszy = wiersze[0]
    assert (float(pierwszy["left"]), float(pierwszy["top"])) == (X0, Y0), pierwszy
    assert (int(pierwszy["wiersz"]), int(pierwszy["kolumna"])) == (0, 0)


def oczko_csv(w, k):
    return next(r for r in czytaj_csv(siatka_csv) if int(r["wiersz"]) == w and int(r["kolumna"]) == k)


@test("pokrycie: pełne oczka, nakładanie bez podwójnego liczenia (zabudowa przed parkiem)")
def _():
    assert float(oczko_csv(0, 0)["park_pc"]) == 100
    nalozone = oczko_csv(4, 4)
    assert float(nalozone["block_pc"]) == 100 and float(nalozone["park_pc"]) == 0, nalozone
    for r in czytaj_csv(siatka_csv):
        suma = sum(float(r[f"{t}_pc"]) for t in ID_TYPOW)
        assert suma <= 100.01, (r["id"], suma)
        assert abs(suma + float(r["bez_klasy_pc"]) - 100) < 0.05, (r["id"], suma, r["bez_klasy_pc"])
    assert float(oczko_csv(5, 15)["water_pc"]) == 100


@test("linie dostają szerokość: droga 10 m = 10% oczka; punkty pominięte")
def _():
    r = oczko_csv(13, 0)
    assert abs(float(r["road_pc"]) - 10) < 0.2, r["road_pc"]
    assert float(oczko_csv(19, 0)["house_pc"]) == 0


@test("pokrycie kaflami = każde oczko liczone wprost, także przy prawie wspólnych krawędziach")
def _():
    import random

    from symulator_uhi.typy import KOLEJNOSC_NAKLADANIA

    los = random.Random(7)
    grupy = {t: [] for t in KOLEJNOSC_NAKLADANIA}

    for i in range(600):
        # Prostokąty co 50 m (wspólne krawędzie, także na brzegach kafli), część
        # obrócona o ułamek stopnia: krawędzie prawie się pokrywają, jak w OSM.
        x, y = X0 + 50 * los.randrange(-2, 40), Y0 - 50 * los.randrange(-2, 40)
        g = QgsGeometry.fromRect(QgsRectangle(x, y - 50 * los.randrange(1, 6), x + 50 * los.randrange(1, 6), y))
        if i % 2:
            g.rotate(los.choice([1e-7, 1e-4, 0.01, 3]), g.boundingBox().center())
        grupy[los.choice(KOLEJNOSC_NAKLADANIA)].append(g)

    oczka = siatka.oczka_siatki(X0, Y0)

    for oczko_i, udzialy in zip(oczka, siatka.pokrycie_oczek(oczka, grupy)):
        ramka = QgsGeometry.fromRect(oczko_i["prostokat"])
        razem, poprzednio = [], 0.0

        for typ in KOLEJNOSC_NAKLADANIA:       # przyrost sumy po dodaniu typu = jego udział
            razem += [g.intersection(ramka) for g in grupy[typ] if g.intersects(ramka)]
            pole_sumy = max(0.0, QgsGeometry.unaryUnion(razem, siatka.DOKLADNOSC).area()) if razem else 0.0
            assert abs(udzialy.get(typ, 0.0) - (pole_sumy - poprzednio) / 100) < 0.01, (oczko_i, typ, udzialy)
            poprzednio = pole_sumy


@test("rozmiary 4, 6 i 10 km: ten sam środek, pokrycie i wysokość we właściwych oczkach, import")
def _():
    for nr, n in [(1, 40), (2, 60), (3, 100)]:
        sciezka = os.path.join(TMP, f"siatka_{n}.csv")
        uruchom("symulatoruhi:siatka_z_warstw", {
            "ZASIEG": zasieg, "UKLAD": CRS, "ROZMIAR": nr, "WARSTWA_PARK": park, "WARSTWA_WATER": woda,
            "WYPELNIENIE": 1 + ID_TYPOW.index("house"), "NDSM": ndsm, "WYNIK": sciezka,
        })
        wiersze = czytaj_csv(sciezka)
        przesuniecie = (n - 20) // 2                        # oczko (0, 0) małej siatki
        assert len(wiersze) == n * n, len(wiersze)
        assert float(wiersze[0]["left"]) == X0 - 100 * przesuniecie, wiersze[0]

        def oczko_n(w, k):
            return wiersze[(w + przesuniecie) * n + k + przesuniecie]

        assert float(oczko_n(0, 0)["park_pc"]) == 100 and float(oczko_n(0, -1)["park_pc"]) == 0
        assert float(oczko_n(19, 16)["water_pc"]) == 100 and float(oczko_n(20, 16)["water_pc"]) == 0
        assert abs(float(oczko_n(0, 0)["wysokosc_mean"]) - 31) < 0.01, oczko_n(0, 0)
        assert oczko_n(0, 1)["wysokosc_mean"] == ""

        m = Model()
        with open(sciezka, encoding="utf-8") as plik:
            m.importuj_z_qgis(plik.read(), sciezka, ziarno=1)
        assert m.n == n, m.n


@test("wysokość: średnia z pikseli powyżej progu, puste oczko bez obiektów")
def _():
    assert abs(float(oczko_csv(0, 0)["wysokosc_mean"]) - 31) < 0.01
    assert oczko_csv(10, 10)["wysokosc_mean"] == ""


@test("wypełnienie części bez klasy wybranym typem")
def _():
    wynik = os.path.join(TMP, "wypelnione.csv")
    uruchom("symulatoruhi:siatka_z_warstw", {
        "ZASIEG": zasieg, "UKLAD": CRS, "WARSTWA_PARK": park,
        "WYPELNIENIE": 1 + ID_TYPOW.index("house"), "WYNIK": wynik,
    })
    r = next(x for x in czytaj_csv(wynik) if x["wiersz"] == "10" and x["kolumna"] == "10")
    assert float(r["house_pc"]) == 100 and float(r["bez_klasy_pc"]) == 100, r


@test("NMPT − NMT daje to samo co nDSM")
def _():
    wynik = os.path.join(TMP, "nmpt.csv")
    uruchom("symulatoruhi:siatka_z_warstw", {
        "ZASIEG": zasieg, "UKLAD": CRS, "WARSTWA_PARK": park,
        "NMPT": nmpt, "NMT": nmt, "PROG_WYSOKOSCI": 2.5, "WYNIK": wynik,
    })
    r = czytaj_csv(wynik)[0]
    assert abs(float(r["wysokosc_mean"]) - 30) < 0.01, r["wysokosc_mean"]


siatka_ua = os.path.join(TMP, "siatka_ua.geojson")


@test("Urban Atlas: kody przypisane do typów, kod bez przypisania = bez klasy")
def _():
    uruchom("symulatoruhi:siatka_z_klasyfikacji", {
        "ZASIEG": zasieg, "UKLAD": CRS, "WARSTWA": ua, "POLE_KLASY": "code_2018", "WYNIK": siatka_ua,
    })
    with open(siatka_ua, encoding="utf-8") as plik:
        dane = json.load(plik)
    assert len(dane["features"]) == 400
    atr = {(f["properties"]["wiersz"], f["properties"]["kolumna"]): f["properties"] for f in dane["features"]}
    assert atr[(5, 5)]["block_pc"] == 100
    assert atr[(5, 15)]["forest_pc"] == 100
    # oczko (0, 10): 13100 bez przypisania „przykrywa” las? Nie — obie klasy w jednej
    # warstwie: las 100% (geometria 31000), 13100 pominięte.
    assert atr[(0, 10)]["forest_pc"] == 100


@test("błędne przypisanie klas zatrzymuje algorytm z czytelnym komunikatem")
def _():
    try:
        uruchom("symulatoruhi:siatka_z_klasyfikacji", {
            "ZASIEG": zasieg, "UKLAD": CRS, "WARSTWA": ua, "POLE_KLASY": "code_2018",
            "PRZYPISANIE": "11100=blok", "WYNIK": os.path.join(TMP, "x.csv"),
        })
    except Exception as blad:  # noqa: BLE001
        assert "11100=blok" in str(blad), blad
    else:
        raise AssertionError("brak błędu")


@test("siatka w układzie geograficznym jest odrzucona")
def _():
    try:
        uruchom("symulatoruhi:siatka_z_warstw", {
            "ZASIEG": "20.9,21.0,52.2,52.3 [EPSG:4326]", "UKLAD": "EPSG:4326",
            "WARSTWA_PARK": park, "WYNIK": os.path.join(TMP, "y.csv"),
        })
    except Exception as blad:  # noqa: BLE001
        assert "metryczny" in str(blad), blad
    else:
        raise AssertionError("brak błędu")


@test("układ niepasujący do miejsca daje ostrzeżenie ze strefą UTM, a pasujący nie")
def _():
    kontekst = QgsProcessingContext()
    wgs84 = QgsCoordinateReferenceSystem("EPSG:4326")

    def ostrzezenie(uklad, dlugosc, szerokosc):
        crs = QgsCoordinateReferenceSystem(uklad)
        do_ukladu = QgsCoordinateTransform(wgs84, crs, kontekst.transformContext())
        return siatka.ostrzezenie_o_ukladzie(crs, do_ukladu.transform(QgsPointXY(dlugosc, szerokosc)), kontekst)

    warszawa, nowy_jork, sydney = (21.01, 52.23), (-74.01, 40.71), (151.21, -33.87)

    for uklad, miejsce in [(CRS, warszawa), (CRS, (14.55, 53.43)), ("EPSG:32618", nowy_jork),
                           ("EPSG:7856", sydney), ("EPSG:5514", (14.42, 50.08)), ("EPSG:2154", (2.35, 48.86))]:
        assert ostrzezenie(uklad, *miejsce) is None, (uklad, ostrzezenie(uklad, *miejsce))

    for uklad, miejsce, bok, utm in [
        (CRS, nowy_jork, "65.", "EPSG:32618"),
        (CRS, (2.35, 48.86), "98.", "EPSG:32631"),
        ("EPSG:3857", warszawa, "61.", "EPSG:32634"),
        ("EPSG:3857", sydney, "82.7", "EPSG:32756"),
        ("EPSG:2263", nowy_jork, "30.", "EPSG:32618"),          # stopy
    ]:
        tekst = ostrzezenie(uklad, *miejsce)
        assert tekst and f"w terenie {bok}" in tekst and utm in tekst, (uklad, tekst)

    assert siatka.strefa_utm(180, 0) == "EPSG:32660" and siatka.strefa_utm(0, 85) is None
    daleko = siatka.ostrzezenie_o_ukladzie(QgsCoordinateReferenceSystem(CRS), QgsPointXY(1e12, 1e12), kontekst)
    assert daleko and "nie pasuje" in daleko, daleko


def siatka_pelna():
    """Siatka z wszystkich warstw testowych, część bez klasy = zabudowa jednorodzinna."""
    sciezka = os.path.join(TMP, "siatka_pelna.csv")
    if not os.path.exists(sciezka):
        uruchom("symulatoruhi:siatka_z_warstw", {
            "ZASIEG": zasieg, "UKLAD": CRS,
            "WARSTWA_PARK": park, "WARSTWA_BLOCK": blok, "WARSTWA_WATER": woda, "WARSTWA_ROAD": droga,
            "SZEROKOSC_LINII": 10, "WYPELNIENIE": 1 + ID_TYPOW.index("house"), "NDSM": ndsm,
            "WYNIK": sciezka,
        })
    return sciezka


@test("importer symulatora wczytuje siatkę CSV i GeoJSON z wtyczki")
def _():
    def importuj(sciezka):
        m = Model()
        with open(sciezka, encoding="utf-8") as plik:
            m.importuj_z_qgis(plik.read(), sciezka, ziarno=1)
        return m

    # Siatka z pustymi oczkami jest odrzucana z numerem oczka (wtyczka o tym ostrzega).
    try:
        importuj(siatka_csv)
    except BladModelu as blad:
        assert blad.klucz == "importEmptyCell", blad.klucz
    else:
        raise AssertionError("brak błędu")

    for sciezka, typ00 in [(siatka_pelna(), "park"), (siatka_ua, "block")]:
        m = importuj(sciezka)
        assert m.miasto[0].teren["id"] == typ00, m.miasto[0].teren
        assert m.georeferencja["x0"] == X0, m.georeferencja


@test("bez danych o wysokości nie ma kolumny, a symulator losuje wysokości z zakresu typu")
def _():
    m = Model()
    with open(siatka_ua, encoding="utf-8") as plik:
        raport = m.importuj_z_qgis(plik.read(), siatka_ua, ziarno=1)
    assert raport["kolumna_wysokosci"] is None, raport
    assert all(10 <= p.wysokosc <= 25 for p in m.miasto if p.teren["id"] == "block")


@test("pętla: siatka -> seria symulacji -> wyniki na mapę z kolorami ΔT")
def _():
    scenariusz = os.path.join(TMP, "scenariusz.json")
    with open(scenariusz, "w", encoding="utf-8") as plik:
        json.dump({"nazwa": "test-wtyczki", "ziarna": [1, 2], "miasto": {"qgis": siatka_pelna()}, "tury": 3,
               "wyniki": {"katalog": TMP}}, plik)
    assert serie.main([scenariusz]) == 0
    pola_csv = os.path.join(TMP, "test-wtyczki", "pola_koncowe.csv")
    assert os.path.exists(pola_csv), pola_csv

    mapa = os.path.join(TMP, "wyniki.gpkg")
    uruchom("symulatoruhi:wyniki_na_mape", {"PLIK": pola_csv, "UKLAD": CRS, "WYNIK": mapa})
    w = QgsVectorLayer(mapa, "wyniki", "ogr")
    assert w.isValid() and w.featureCount() == 400, w.featureCount()
    f = next(w.getFeatures())
    assert f["liczba_ziaren"] == 2
    ramka = f.geometry().boundingBox()      # pole 0 = oczko (0, 0) w lewym górnym rogu
    assert (ramka.xMinimum(), ramka.yMaximum(), ramka.width()) == (X0, Y0, 100.0), f.geometry().asWkt()

    noc = os.path.join(TMP, "wyniki-noc.gpkg")
    uruchom("symulatoruhi:wyniki_na_mape", {"PLIK": pola_csv, "UKLAD": CRS, "PORA": 2, "WYNIK": noc})
    wiersze = [x for x in wczytaj_pola(pola_csv) if x["pole"] == "0"]
    f = next(QgsVectorLayer(noc, "noc", "ogr").getFeatures())
    assert abs(f["deltaT_C"] - sum(float(x["deltaT_noc_C"]) for x in wiersze) / 2) < 1e-3, f["deltaT_C"]

    StylDeltaT().postProcessLayer(w, None, None)
    assert w.renderer().type() == "graduatedSymbol"
    assert len(w.renderer().ranges()) == 9


# --- OpenStreetMap -----------------------------------------------------------

def plik_osm(nazwa, obiekty):
    """Plik .osm z obiektów [(tagi, [(x, y) w EPSG:2180 względem X0, Y0], czy poligon)]."""
    from qgis.core import QgsCoordinateTransform, QgsPointXY

    do_wgs84 = QgsCoordinateTransform(
        QgsCoordinateReferenceSystem(CRS), QgsCoordinateReferenceSystem("EPSG:4326"), QgsProject.instance(),
    )
    wezly, linie, numer = [], [], 0

    for i, (tagi, punkty_obiektu, zamknij) in enumerate(obiekty, 1):
        numery = []
        for x, y in punkty_obiektu:
            numer += 1
            p = do_wgs84.transform(QgsPointXY(X0 + x, Y0 + y))
            wezly.append(f'<node id="{numer}" lat="{p.y():.9f}" lon="{p.x():.9f}" version="1"/>')
            numery.append(numer)
        if zamknij:
            numery.append(numery[0])
        linie.append(
            f'<way id="{i}" version="1">' + "".join(f'<nd ref="{n}"/>' for n in numery)
            + "".join(f'<tag k="{k}" v="{w}"/>' for k, w in tagi.items()) + "</way>"
        )

    sciezka = os.path.join(TMP, f"{nazwa}.osm")
    with open(sciezka, "w", encoding="utf-8") as plik:
        plik.write('<?xml version="1.0" encoding="UTF-8"?><osm version="0.6">' + "".join(wezly + linie) + "</osm>")
    return sciezka


def ramka_osm(x1, y1, x2, y2):
    return [(x1, y1), (x2, y1), (x2, y2), (x1, y2)]


def pokrycie_osm(sciezka):
    crs = QgsCoordinateReferenceSystem(CRS)
    obszar, oczka = siatka.zasieg_siatki(X0, Y0), siatka.oczka_siatki(X0, Y0)
    grupy, stat = osm.geometrie_osm(sciezka, crs, obszar, oczka, QgsProcessingContext())
    pokrycia = siatka.pokrycie_oczek(oczka, grupy)
    return (lambda w, k: {t: round(p, 1) for t, p in pokrycia[w * 20 + k].items() if p > 0.05}), stat


@test("OSM: strefa dostaje typ od budynków w oczku, trawnik należy do osiedla, park nie")
def _():
    pole, stat = pokrycie_osm(plik_osm("probka", [
        # Osiedle w wierszu 0, kolumny 0–4: bloki, domy, puste oczko, park i trawnik.
        ({"landuse": "residential"}, ramka_osm(0, -100, 500, 0), True),
        ({"building": "apartments", "building:levels": "11"}, ramka_osm(20, -60, 80, -40), True),
        ({"building": "garage"}, ramka_osm(5, -95, 15, -85), True),
        ({"building": "house"}, ramka_osm(120, -60, 130, -50), True),
        ({"leisure": "park", "name": "Park „A”"}, ramka_osm(300, -100, 400, 0), True),
        ({"landuse": "grass"}, ramka_osm(0, -30, 100, 0), True),
        # Wiersz 2: budynek bez strefy (sam obrys), hala w przemyśle.
        ({"building": "yes", "building:levels": "5"}, ramka_osm(0, -250, 50, -200), True),
        ({"landuse": "industrial"}, ramka_osm(200, -300, 300, -200), True),
        ({"building": "office", "building:levels": "5"}, ramka_osm(220, -280, 280, -220), True),
        # Wiersz 4: ulica 10 m, tunel bez wpływu. Wiersz 6: plac z parkiem i deptak.
        ({"highway": "secondary", "width": "10"}, [(-50, -450), (2050, -450)], False),
        ({"highway": "motorway", "tunnel": "yes"}, [(-50, -420), (2050, -420)], False),
        ({"place": "square"}, ramka_osm(0, -700, 100, -600), True),
        ({"leisure": "park"}, ramka_osm(0, -650, 100, -600), True),
        ({"highway": "pedestrian", "area": "yes"}, ramka_osm(200, -700, 300, -600), True),
    ]))
    wysokosci = [None if h is None else round(h, 1) for h in stat["wysokosci"]]
    # 33 m z pięter; dom bez danych 6 m; oczko bez budynków; garaż się nie liczy.
    assert wysokosci[:3] == [33.0, 6.0, None] and wysokosci[2 * 20] == 15.0, wysokosci[:3]
    assert pole(0, 0) == {"highrise": 100.0}, pole(0, 0)
    assert pole(0, 1) == {"house": 100.0}, pole(0, 1)
    assert pole(0, 2) == {"house": 100.0}, pole(0, 2)         # bez budynków: typ najbliższego
    assert pole(0, 3) == {"park": 100.0}, pole(0, 3)
    assert pole(2, 0) == {"block": 25.0}, pole(2, 0)
    assert pole(2, 2) == {"industrial": 100.0}, pole(2, 2)
    assert pole(4, 10) == {"road": 10.0}, pole(4, 10)
    assert pole(6, 0) == {"plaza": 50.0, "park": 50.0}, pole(6, 0)
    assert pole(6, 2) == {"plaza": 100.0}, pole(6, 2)
    assert (stat["budynki"], stat["budynki_z_wysokoscia"], stat["morze"]) == (4, 3, False), stat


@test("OSM: linia brzegowa jest zgłaszana, pusty plik nie daje pokrycia")
def _():
    _, stat = pokrycie_osm(plik_osm("morze", [({"natural": "coastline"}, [(0, -900), (2000, -900)], False)]))
    assert stat["morze"] is True
    pole, stat = pokrycie_osm(plik_osm("pusty", []))
    assert pole(0, 0) == {} and stat["obiekty"] == 0


@test("OSM: algorytm robi GeoJSON, który wczytuje symulator; braki = łąka; kolory i podpis źródła")
def _():
    from unittest.mock import patch

    from symulator_uhi.alg_osm import StylTerenu

    probka = plik_osm("algorytm", [
        ({"landuse": "forest"}, ramka_osm(0, -1000, 1000, 0), True),
        ({"natural": "coastline"}, [(0, -1500), (2000, -1500)], False),
        # Oczko (12, 0): 1200 m² po 30 m i 400 m² po 10 m = średnio 25 m.
        ({"building": "yes", "height": "30"}, ramka_osm(0, -1240, 30, -1200), True),
        ({"building": "yes", "height": "10"}, ramka_osm(50, -1220, 70, -1200), True),
    ])
    sciezka = os.path.join(TMP, "siatka_osm.geojson")

    with patch.object(osm, "pobierz", return_value=probka):
        uruchom("symulatoruhi:siatka_z_osm", {"ZASIEG": zasieg, "UKLAD": CRS, "WYNIK": sciezka})

    m = Model()
    with open(sciezka, encoding="utf-8") as plik:
        m.importuj_z_qgis(plik.read(), sciezka, ziarno=1)
    assert (m.miasto[0].teren["id"], m.miasto[399].teren["id"]) == ("forest", "meadow")
    assert (m.miasto[12 * 20].wysokosc, m.miasto[399].wysokosc) == (25, 0), m.miasto[12 * 20].wysokosc
    assert m.georeferencja["x0"] == X0 and m.georeferencja["uklad"] == CRS, m.georeferencja

    w = QgsVectorLayer(sciezka, "osm", "ogr")
    StylTerenu().postProcessLayer(w, None, None)
    assert len(w.renderer().categories()) == len(ID_TYPOW)
    assert w.metadata().rights() == [osm.ATRYBUCJA]

    # Podany raster ma pierwszeństwo przed wysokościami z OSM.
    z_rastrem = os.path.join(TMP, "siatka_osm_raster.csv")
    with patch.object(osm, "pobierz", return_value=probka):
        uruchom("symulatoruhi:siatka_z_osm", {"ZASIEG": zasieg, "UKLAD": CRS, "NDSM": ndsm, "WYNIK": z_rastrem})
    wiersze = czytaj_csv(z_rastrem)
    assert (wiersze[0]["wysokosc_mean"], wiersze[12 * 20]["wysokosc_mean"]) == ("31", ""), wiersze[0]

    with patch.object(osm, "pobierz", side_effect=osm.BladOsm("serwer zajęty")):
        try:
            uruchom("symulatoruhi:siatka_z_osm", {"ZASIEG": zasieg, "UKLAD": CRS, "WYNIK": sciezka})
        except Exception as blad:  # noqa: BLE001
            assert "serwer zajęty" in str(blad), blad
        else:
            raise AssertionError("brak błędu")


@test("OSM: drogi — klasy, przycięcie do obszaru, wczytanie w symulatorze; także razem z siatką")
def _():
    from unittest.mock import patch

    from symulator_uhi.alg_drogi import StylDrog
    from uhi.aplikacja import wykonaj
    from uhi.drogi import KLASY, wczytaj_drogi

    probka = plik_osm("drogi", [
        ({"landuse": "forest"}, ramka_osm(0, -1000, 1000, 0), True),
        ({"highway": "primary", "name": "Główna"}, [(-500, -450), (2500, -450)], False),
        ({"highway": "residential"}, [(250, -100), (250, -900)], False),
        ({"railway": "rail"}, [(0, -1500), (2000, -1500)], False),
        ({"railway": "rail", "service": "siding"}, [(0, -1510), (2000, -1510)], False),
        ({"highway": "motorway", "tunnel": "yes"}, [(0, -420), (2000, -420)], False),
        ({"highway": "service"}, [(0, -300), (100, -300)], False),
        ({"highway": "footway"}, [(0, -310), (100, -310)], False),
        ({"highway": "residential"}, [(3000, -100), (3000, -900)], False),
    ])
    same = os.path.join(TMP, "drogi.geojson")
    pliki_siatki = [os.path.join(TMP, "siatka_do_drog" + k) for k in (".geojson", ".csv")]

    with open(probka, "rb") as plik:
        tresc = plik.read()

    with patch.object(osm, "_zapytaj", return_value=tresc) as zapytaj, \
            patch.object(osm.pobierz, "__defaults__", (None, os.path.join(TMP, "drogi"), osm.zapytanie_overpass)):
        uruchom("symulatoruhi:drogi_z_osm", {"ZASIEG": zasieg, "UKLAD": CRS, "WYNIK": same})
        assert "building" not in zapytaj.call_args[0][1], zapytaj.call_args
        for plik_siatki in pliki_siatki:
            uruchom("symulatoruhi:siatka_z_osm", {"ZASIEG": zasieg, "UKLAD": CRS, "WYNIK": plik_siatki})
        assert "building" in zapytaj.call_args[0][1], zapytaj.call_args

    m = Model()
    wyniki = []

    for plik_siatki in pliki_siatki:             # jeden plik: siatka i drogi
        with open(plik_siatki, encoding="utf-8") as plik:
            wyniki.append(wykonaj(m, "importuj", {"tekst": plik.read(), "nazwa": plik_siatki})["raport"]["drogi"])

    with open(same, encoding="utf-8") as plik:
        wyniki.append(wczytaj_drogi(plik.read(), m.georeferencja, m.n))

    for nr, wynik in enumerate(wyniki):
        assert len(wynik) == 3, wynik
        drogi = {d["klasa"]: d["punkty"] for d in wynik}
        assert set(drogi) == {"glowna", "lokalna", "kolej"}, drogi
        # Sam algorytm dróg bierze zapas poza planszą, siatka przycina do planszy.
        x = sorted(drogi["glowna"][::2])
        assert (x[0] < 0 and x[1] > 20) if nr == 2 else x == [0, 20], drogi
        assert drogi["glowna"][1::2] == [4.5, 4.5], drogi
        assert sorted([drogi["lokalna"][:2], drogi["lokalna"][2:]]) == [[2.5, 1], [2.5, 9]], drogi

    w = QgsVectorLayer(same, "drogi", "ogr")
    StylDrog().postProcessLayer(w, None, None)
    assert [k.value() for k in w.renderer().categories()] == list(KLASY)

    for parametry, fragment in [({"UKLAD": "EPSG:4326"}, "metryczny"),
                                ({"ZASIEG": f"{X0},{X0 + 50000},{Y0 - 100},{Y0} [{CRS}]"}, "najwyżej 12")]:
        try:
            uruchom("symulatoruhi:drogi_z_osm", {"ZASIEG": zasieg, "UKLAD": CRS, "WYNIK": same, **parametry})
        except Exception as blad:  # noqa: BLE001
            assert fragment in str(blad), blad
        else:
            raise AssertionError("brak błędu")


@test("ostrzeżenie o układzie trafia do dziennika siatki i dróg")
def _():
    from unittest.mock import patch

    class Dziennik(QgsProcessingFeedback):
        def __init__(self):
            super().__init__()
            self.ostrzezenia = []

        def pushWarning(self, tekst):
            self.ostrzezenia.append(tekst)

    las = plik_osm("uklad", [
        ({"landuse": "forest"}, ramka_osm(-3000, -5000, 5000, 3000), True),
        ({"highway": "primary"}, [(0, -900), (2000, -900)], False),
    ])

    for uklad, ile in [(CRS, 0), ("EPSG:3857", 1)]:
        for algorytm in ("siatka_z_osm", "drogi_z_osm"):
            kontekst, dziennik = QgsProcessingContext(), Dziennik()
            kontekst.setProject(QgsProject.instance())
            with patch.object(osm, "pobierz", return_value=las):
                processing.run(f"symulatoruhi:{algorytm}", {
                    "ZASIEG": zasieg, "UKLAD": uklad,
                    "WYNIK": os.path.join(TMP, f"{algorytm}_{uklad[5:]}.geojson"),
                }, context=kontekst, feedback=dziennik)
            trafione = [t for t in dziennik.ostrzezenia if "nie pasuje" in t]
            assert len(trafione) == ile, (algorytm, uklad, dziennik.ostrzezenia)


@test("zły wybór rastrów wysokości jest zgłaszany przed pobieraniem danych")
def _():
    from unittest.mock import patch

    kafle = QgsRasterLayer("type=xyz&url=http://localhost/{z}/{x}/{y}.png&zmax=19&zmin=0", "Podkład", "wms")
    assert kafle.isValid()
    inny_uklad = QgsRasterLayer(ndsm.source(), "inny układ")
    inny_uklad.setCrs(QgsCoordinateReferenceSystem("EPSG:32634"))
    QgsProject.instance().addMapLayers([kafle, inny_uklad])
    algorytm = QgsApplication.processingRegistry().createAlgorithmById("symulatoruhi:siatka_z_osm")
    kontekst = QgsProcessingContext()
    kontekst.setProject(QgsProject.instance())

    for rastry, fragment in [
        ({"NDSM": ndsm, "NMPT": nmpt, "NMT": nmt}, "nie oba"),
        ({"NMPT": nmpt}, "oba rastry"),
        ({"NDSM": kafle}, "podkład mapy"),
        ({"NDSM": inny_uklad}, "EPSG:32634"),
        ({}, None),
        ({"NDSM": ndsm}, None),
        ({"NMPT": nmpt, "NMT": nmt}, None),
    ]:
        parametry = {"ZASIEG": zasieg, "UKLAD": CRS, "WYNIK": os.path.join(TMP, "r.csv"), **rastry}
        poprawne, komunikat = algorytm.checkParameterValues(parametry, kontekst)
        assert poprawne == (fragment is None) and (fragment or "") in komunikat, (rastry, komunikat)

        if fragment:
            with patch.object(osm, "pobierz") as pobierz:
                try:
                    uruchom("symulatoruhi:siatka_z_osm", parametry)
                except Exception:  # noqa: BLE001
                    assert not pobierz.called
                else:
                    raise AssertionError("brak błędu")


@test("OSM: pobieranie — drugi serwer po błędzie, plik z pamięci, czytelny błąd")
def _():
    from unittest.mock import patch

    argumenty = (siatka.zasieg_siatki(X0, Y0), QgsCoordinateReferenceSystem(CRS), QgsProcessingContext())
    katalog = os.path.join(TMP, "pobrane")
    dobra = b'<?xml version="1.0"?><osm version="0.6"></osm>'

    with patch.object(osm, "_zapytaj", side_effect=[osm.BladOsm("429"), dobra]) as zapytaj:
        sciezka = osm.pobierz(*argumenty, katalog=katalog)
        assert osm.pobierz(*argumenty, katalog=katalog) == sciezka
        assert zapytaj.call_count == 2, zapytaj.call_count

    with patch.object(osm, "_zapytaj", side_effect=osm.BladOsm("429")) as zapytaj, patch.object(osm, "PRZERWA_S", 0):
        try:
            osm.pobierz(*argumenty, katalog=os.path.join(TMP, "inny"))
        except osm.BladOsm as blad:
            assert "overpass-api.de: 429" in str(blad), blad
            assert zapytaj.call_count == osm.RUNDY * len(osm.SERWERY), zapytaj.call_count
        else:
            raise AssertionError("brak błędu")

    for zla in (b"<html>Too many requests</html>", dobra[:-3],
                b"<osm><remark> runtime error: Query timed out </remark></osm>"):
        try:
            osm._sprawdz_odpowiedz(zla)
        except osm.BladOsm:
            continue
        raise AssertionError(zla)

    try:
        osm._sprawdz_odpowiedz(b'<html><p><strong>Error</strong>: runtime error: brak &quot;bazy&quot; </p></html>')
    except osm.BladOsm as blad:
        assert str(blad) == 'runtime error: brak "bazy"', blad


@test("wtyczka ładuje się jak w QGIS: classFactory -> initGui -> unload")
def _():
    from unittest.mock import MagicMock

    import symulator_uhi

    # Jak w świeżym QGIS: dostawca testów musi zniknąć, zanim wtyczka zarejestruje swojego.
    rejestr = QgsApplication.processingRegistry()
    rejestr.removeProvider(DOSTAWCA)
    assert rejestr.algorithmById("symulatoruhi:siatka_z_warstw") is None

    iface = MagicMock()
    iface.mainWindow.return_value = None
    wtyczka = symulator_uhi.classFactory(iface)
    wtyczka.initGui()

    assert rejestr.algorithmById("symulatoruhi:siatka_z_warstw") is not None
    assert iface.addPluginToMenu.call_count == 5

    wtyczka.unload()
    assert iface.removePluginMenu.call_count == 5
    assert rejestr.algorithmById("symulatoruhi:siatka_z_warstw") is None


bledy = [n for n, b in wyniki_testow if b is not None]
print(f"\n{len(wyniki_testow) - len(bledy)}/{len(wyniki_testow)} testów ok" + (f"; błędy: {bledy}" if bledy else ""))
aplikacja.exitQgis()
sys.exit(1 if bledy else 0)
