"""
Test wtyczki „Symulator UHI” w prawdziwym QGIS, bez okna programu.

Uruchom Pythonem z QGIS (Windows, QGIS 4):
    "C:\\Program Files\\QGIS 4.2.3\\bin\\python-qgis.bat" qgis/testy/test_wtyczki.py [ścieżka do node]

Tworzy sztuczne warstwy i rastry w EPSG:2180, uruchamia trzy algorytmy
wtyczki i sprawdza wyniki. Jeśli podasz ścieżkę do node, siatka trafia też
do importera symulatora (javaScript/import.js) i do serii symulacji
(narzedzia/uruchom.js), a ich wynik wraca algorytmem „Wyniki na mapę”.
"""

import json
import os
import subprocess
import sys
import tempfile

KATALOG_TESTU = os.path.dirname(os.path.abspath(__file__))
KATALOG_PROJEKTU = os.path.dirname(os.path.dirname(KATALOG_TESTU))
sys.path.insert(0, os.path.dirname(KATALOG_TESTU))           # qgis/ -> pakiet symulator_uhi

from qgis.core import (  # noqa: E402
    QgsApplication, QgsCoordinateReferenceSystem, QgsFeature, QgsGeometry,
    QgsProcessingContext, QgsProcessingFeedback, QgsProject, QgsRasterLayer,
    QgsRectangle, QgsVectorLayer,
)

aplikacja = QgsApplication([], False)
aplikacja.initQgis()
sys.path.append(os.path.join(QgsApplication.prefixPath(), "python", "plugins"))

import processing  # noqa: E402
from processing.core.Processing import Processing  # noqa: E402

Processing.initialize()

from symulator_uhi.alg_wyniki import StylDeltaT  # noqa: E402
from symulator_uhi.provider import DostawcaSymulatoraUhi  # noqa: E402
from symulator_uhi.typy import ID_TYPOW  # noqa: E402

# Referencja musi żyć do końca (jak self.dostawca we wtyczce), inaczej Python
# zwolni obiekty algorytmów i createInstance() zawiedzie.
DOSTAWCA = DostawcaSymulatoraUhi()
QgsApplication.processingRegistry().addProvider(DOSTAWCA)

NODE = sys.argv[1] if len(sys.argv) > 1 else None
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


def node(kod, *argumenty):
    return subprocess.run([NODE, "-e", kod, *argumenty], cwd=KATALOG_PROJEKTU,
                          capture_output=True, text=True, encoding="utf-8")


IMPORT_JS = """
const fs = require("fs");
const m = require("./narzedzia/model").wczytajModel();
const w = m.importujZQgis(fs.readFileSync(process.argv[1], "utf8"), process.argv[1], { ziarno: 1 });
console.log(JSON.stringify({ ok: w.ok, klucz: w.klucz, parametry: w.parametry, raport: w.raport,
  typ00: w.ok ? m.stan.miasto[0].teren.id : null, wys00: w.ok ? m.stan.miasto[0].wysokosc : null }));
"""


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
    if not NODE:
        print("        (pominięty: brak ścieżki do node)")
        return

    # Siatka z pustymi oczkami jest odrzucana z numerem oczka (wtyczka o tym ostrzega).
    odrzucona = json.loads(node(IMPORT_JS, siatka_csv).stdout)
    assert not odrzucona["ok"] and odrzucona["klucz"] == "importEmptyCell", odrzucona

    for sciezka, typ00 in [(siatka_pelna(), "park"), (siatka_ua, "block")]:
        wynik = node(IMPORT_JS, sciezka)
        assert wynik.returncode == 0, wynik.stderr
        dane = json.loads(wynik.stdout)
        assert dane["ok"], dane
        assert dane["typ00"] == typ00, dane
    assert dane["raport"]["georeferencja"]["x0"] == X0


@test("pętla: siatka -> seria symulacji -> wyniki na mapę z kolorami ΔT")
def _():
    if not NODE:
        print("        (pominięty: brak ścieżki do node)")
        return
    scenariusz = os.path.join(TMP, "scenariusz.json")
    with open(scenariusz, "w", encoding="utf-8") as plik:
        json.dump({"nazwa": "test-wtyczki", "ziarna": [1, 2], "miasto": {"qgis": siatka_pelna()}, "tury": 3,
               "wyniki": {"katalog": TMP}}, plik)
    wynik = subprocess.run([NODE, "narzedzia/uruchom.js", scenariusz], cwd=KATALOG_PROJEKTU,
                           capture_output=True, text=True, encoding="utf-8")
    assert wynik.returncode == 0, wynik.stdout + wynik.stderr
    pola_csv = os.path.join(TMP, "test-wtyczki", "pola_koncowe.csv")
    assert os.path.exists(pola_csv), wynik.stdout

    mapa = os.path.join(TMP, "wyniki.gpkg")
    uruchom("symulatoruhi:wyniki_na_mape", {"PLIK": pola_csv, "UKLAD": CRS, "WYNIK": mapa})
    w = QgsVectorLayer(mapa, "wyniki", "ogr")
    assert w.isValid() and w.featureCount() == 400, w.featureCount()
    f = next(w.getFeatures())
    assert f["liczba_ziaren"] == 2
    ramka = f.geometry().boundingBox()      # pole 0 = oczko (0, 0) w lewym górnym rogu
    assert (ramka.xMinimum(), ramka.yMaximum(), ramka.width()) == (X0, Y0, 100.0), f.geometry().asWkt()

    StylDeltaT().postProcessLayer(w, None, None)
    assert w.renderer().type() == "graduatedSymbol"
    assert len(w.renderer().ranges()) == 9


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
    assert iface.addPluginToMenu.call_count == 3

    wtyczka.unload()
    assert iface.removePluginMenu.call_count == 3
    assert rejestr.algorithmById("symulatoruhi:siatka_z_warstw") is None


bledy = [n for n, b in wyniki_testow if b is not None]
print(f"\n{len(wyniki_testow) - len(bledy)}/{len(wyniki_testow)} testów ok" + (f"; błędy: {bledy}" if bledy else ""))
aplikacja.exitQgis()
sys.exit(1 if bledy else 0)
