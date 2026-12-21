"""
Algorytm „Wyniki symulacji na mapę”: pola_koncowe.csv (python -m uhi)
-> oczka z ΔT, uśrednione po ziarnach, pokolorowane skalą symulatora.
"""

import csv

from qgis.core import (
    Qgis,
    QgsFeature,
    QgsFields,
    QgsGeometry,
    QgsGraduatedSymbolRenderer,
    QgsProcessingAlgorithm,
    QgsProcessingException,
    QgsProcessingLayerPostProcessorInterface,
    QgsProcessingParameterCrs,
    QgsProcessingParameterEnum,
    QgsProcessingParameterFeatureSink,
    QgsProcessingParameterFile,
    QgsProcessingParameterNumber,
    QgsRectangle,
    QgsRendererRange,
    QgsSymbol,
)
from qgis.PyQt.QtGui import QColor

from .alg_siatka import GRUPA, GRUPA_ID
from .typy import BOK_OCZKA_M, SKALA_DELTA_T, SKALA_DELTA_T_DOBA
from .zgodnosc import pole


def liczba(tekst):
    tekst = (tekst or "").strip().replace(",", ".")
    return float(tekst) if tekst else None


def wczytaj_pola(sciezka):
    """Wiersze pola_koncowe.csv (separator , albo ; z przecinkiem dziesiętnym)."""
    with open(sciezka, encoding="utf-8-sig", newline="") as plik:
        naglowek = plik.readline()
        plik.seek(0)
        separator = ";" if naglowek.count(";") > naglowek.count(",") else ","
        return list(csv.DictReader(plik, delimiter=separator))


# Pora doby: (opis, kolumna ΔT, kolumna temperatury, skala kolorów)
PORY = [
    ("Średnia dobowa", "deltaT_C", "temperatura_C", SKALA_DELTA_T),
    ("Dzień (maksimum)", "deltaT_dzien_C", "dzien_C", SKALA_DELTA_T_DOBA),
    ("Noc (minimum)", "deltaT_noc_C", "noc_C", SKALA_DELTA_T_DOBA),
]


class StylDeltaT(QgsProcessingLayerPostProcessorInterface):
    """Kolory ΔT jak w widoku temperatury symulatora (SKALA_DELTA_T)."""

    instancja = None
    skala = SKALA_DELTA_T

    def postProcessLayer(self, layer, context, feedback):
        zakresy = []
        dolna = -100.0

        for gorna, kolor in self.skala:
            gorna_wart = 100.0 if gorna is None else gorna
            symbol = QgsSymbol.defaultSymbol(Qgis.GeometryType.Polygon)
            symbol.setColor(QColor(kolor))
            symbol.symbolLayer(0).setStrokeColor(QColor(255, 255, 255, 90))
            etykieta = (f"< {gorna:+.1f} °C" if dolna == -100.0
                        else f"≥ {dolna:+.1f} °C" if gorna is None
                        else f"{dolna:+.1f} … {gorna:+.1f} °C")
            zakresy.append(QgsRendererRange(dolna, gorna_wart, symbol, etykieta))
            dolna = gorna_wart

        layer.setRenderer(QgsGraduatedSymbolRenderer("deltaT_C", zakresy))
        layer.triggerRepaint()

    @staticmethod
    def utworz(skala=SKALA_DELTA_T):
        # Referencja musi żyć do końca przetwarzania (inaczej zbierze ją GC).
        StylDeltaT.instancja = StylDeltaT()
        StylDeltaT.instancja.skala = skala
        return StylDeltaT.instancja


class WynikiNaMape(QgsProcessingAlgorithm):
    PLIK = "PLIK"
    ZIARNO = "ZIARNO"
    UKLAD = "UKLAD"
    PORA = "PORA"
    WYNIK = "WYNIK"

    def name(self):
        return "wyniki_na_mape"

    def displayName(self):
        return "Wyniki symulacji na mapę (pola_koncowe.csv)"

    def group(self):
        return GRUPA

    def groupId(self):
        return GRUPA_ID

    def shortHelpString(self):
        return (
            "Wczytuje pola_koncowe.csv z serii symulacji (python -m uhi) dla mapy "
            "zaimportowanej z QGIS i tworzy oczka 100 m z wynikami: ΔT względem terenu "
            "podmiejskiego, temperatura, typ terenu. Przy kilku ziarnach — średnia, "
            "minimum i maksimum ΔT.\n\n"
            "Pora doby: średnia, dzień (maksimum) albo noc (minimum); warstwa ma zawsze "
            "te same nazwy kolumn, a wartości z wybranej pory.\n\n"
            "Warstwa dostaje kolory ΔT takie jak w symulatorze."
        )

    def createInstance(self):
        return WynikiNaMape()

    def initAlgorithm(self, config=None):
        self.addParameter(QgsProcessingParameterFile(
            self.PLIK, "Plik pola_koncowe.csv", extension="csv",
        ))
        self.addParameter(QgsProcessingParameterNumber(
            self.ZIARNO, "Tylko ziarno (puste = średnia ze wszystkich)", optional=True, minValue=0,
        ))
        self.addParameter(QgsProcessingParameterEnum(
            self.PORA, "Pora doby", options=[p[0] for p in PORY], defaultValue=0,
        ))
        self.addParameter(QgsProcessingParameterCrs(
            self.UKLAD, "Układ współrzędnych x_uklad, y_uklad", defaultValue="EPSG:2180",
        ))
        self.addParameter(QgsProcessingParameterFeatureSink(self.WYNIK, "Wyniki symulacji"))

    def processAlgorithm(self, parameters, context, feedback):
        wiersze = wczytaj_pola(self.parameterAsFile(parameters, self.PLIK, context))

        if not wiersze or "deltaT_C" not in wiersze[0]:
            raise QgsProcessingException("To nie jest pola_koncowe.csv z symulatora (brak kolumny deltaT_C).")

        opis_pory, kolumna_delta, kolumna_temp, skala = PORY[self.parameterAsEnum(parameters, self.PORA, context)]

        if kolumna_delta not in wiersze[0]:
            raise QgsProcessingException(
                f"Plik nie ma kolumny {kolumna_delta} ({opis_pory}): policz symulację od nowa w aktualnej wersji."
            )

        if "x_uklad" not in wiersze[0] or not (wiersze[0].get("x_uklad") or "").strip():
            raise QgsProcessingException(
                "Plik nie ma współrzędnych (x_uklad, y_uklad). Mapa musi pochodzić z importu QGIS "
                "(\"miasto\": {\"qgis\": ...} w scenariuszu)."
            )

        ziarno = parameters.get(self.ZIARNO)
        if ziarno not in (None, ""):
            ziarno = str(int(self.parameterAsDouble(parameters, self.ZIARNO, context)))
            wiersze = [w for w in wiersze if w["ziarno"] == ziarno]
            if not wiersze:
                raise QgsProcessingException(f"W pliku nie ma ziarna {ziarno}.")

        oczka = {}
        for w in wiersze:
            o = oczka.setdefault(int(w["pole"]), {"w": w, "delta": [], "temp": []})
            o["delta"].append(liczba(w[kolumna_delta]))
            o["temp"].append(liczba(w[kolumna_temp]))

        pola = QgsFields()
        for nazwa, rodzaj in [("pole", "int"), ("wiersz", "int"), ("kolumna", "int"), ("teren", "string"),
                              ("deltaT_C", "double"), ("deltaT_min", "double"), ("deltaT_max", "double"),
                              ("temperatura_C", "double"), ("liczba_ziaren", "int")]:
            pola.append(pole(nazwa, rodzaj))

        crs = self.parameterAsCrs(parameters, self.UKLAD, context)
        (ujscie, id_wyniku) = self.parameterAsSink(parameters, self.WYNIK, context, pola, Qgis.WkbType.Polygon, crs)

        if ujscie is None:
            raise QgsProcessingException("Nie można utworzyć warstwy wynikowej.")

        pol = BOK_OCZKA_M / 2
        for numer, o in sorted(oczka.items()):
            w = o["w"]
            x, y = liczba(w["x_uklad"]), liczba(w["y_uklad"])
            obiekt = QgsFeature(pola)
            obiekt.setGeometry(QgsGeometry.fromRect(QgsRectangle(x - pol, y - pol, x + pol, y + pol)))
            obiekt.setAttributes([
                numer, int(w["wiersz"]), int(w["kolumna"]), w["teren"],
                round(sum(o["delta"]) / len(o["delta"]), 4), round(min(o["delta"]), 4), round(max(o["delta"]), 4),
                round(sum(o["temp"]) / len(o["temp"]), 4), len(o["delta"]),
            ])
            ujscie.addFeature(obiekt)

        feedback.pushInfo(f"{len(oczka)} oczek, ziaren na oczko: {len(next(iter(oczka.values()))['delta'])}.")

        if context.willLoadLayerOnCompletion(id_wyniku):
            context.layerToLoadOnCompletionDetails(id_wyniku).setPostProcessor(StylDeltaT.utworz(skala))

        return {self.WYNIK: id_wyniku}
