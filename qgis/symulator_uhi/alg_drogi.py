"""
Algorytm „Drogi z OpenStreetMap”: linie ulic i torów, które symulator rysuje
na planszy (uhi/drogi.py). Drogi są tylko tłem do czytania mapy, nie zmieniają
pokrycia oczek. „Siatka z OpenStreetMap” ma je już w sobie (kolumna drogi).
"""

from qgis.core import (
    Qgis,
    QgsCategorizedSymbolRenderer,
    QgsFeature,
    QgsFields,
    QgsProcessingAlgorithm,
    QgsProcessingException,
    QgsProcessingLayerPostProcessorInterface,
    QgsProcessingParameterCrs,
    QgsProcessingParameterExtent,
    QgsProcessingParameterFeatureSink,
    QgsRendererCategory,
    QgsSymbol,
)
from qgis.PyQt.QtGui import QColor

from . import osm, siatka
from .alg_siatka import GRUPA, GRUPA_ID
from .klasy_osm import KLASY_DROG
from .typy import BOK_OCZKA_M
from .zgodnosc import pole

MAKS_BOK_M = 12_000         # większy obszar przeciążyłby serwer; siatka ma najwyżej 10 km,
                            # a jej zasięg przeliczony z innego układu jest trochę większy


class StylDrog(QgsProcessingLayerPostProcessorInterface):
    """Grubość linii według klasy drogi i podpis źródła danych."""

    instancja = None

    def postProcessLayer(self, layer, context, feedback):
        kategorie = []

        for klasa, (nazwa, kolor, grubosc) in KLASY_DROG.items():
            symbol = QgsSymbol.defaultSymbol(Qgis.GeometryType.Line)
            symbol.setColor(QColor(kolor))
            symbol.setWidth(grubosc)
            kategorie.append(QgsRendererCategory(klasa, symbol, nazwa))

        layer.setRenderer(QgsCategorizedSymbolRenderer("klasa", kategorie))

        metadane = layer.metadata()
        metadane.setRights([osm.ATRYBUCJA])
        layer.setMetadata(metadane)
        layer.triggerRepaint()

    @staticmethod
    def utworz():
        # Referencja musi żyć do końca przetwarzania (inaczej zbierze ją GC).
        StylDrog.instancja = StylDrog()
        return StylDrog.instancja


def zapisz_drogi(algorytm, nazwa, parameters, context, crs, drogi, feedback):
    """Zapisuje [(klasa, nazwa ulicy, geometria)] do ujścia; None, gdy użytkownik go nie chce."""
    pola = QgsFields()
    for nazwa_pola in ("klasa", "nazwa"):
        pola.append(pole(nazwa_pola, "string"))

    ujscie, id_wyniku = algorytm.parameterAsSink(
        parameters, nazwa, context, pola, Qgis.WkbType.MultiLineString, crs,
    )

    if ujscie is None:
        return None

    for klasa, ulica, geometria in drogi:
        obiekt = QgsFeature(pola)
        obiekt.setGeometry(geometria)
        obiekt.setAttributes([klasa, ulica])
        ujscie.addFeature(obiekt)

    feedback.pushInfo(f"Drogi: {len(drogi)} odcinków.")

    if context.willLoadLayerOnCompletion(id_wyniku):
        context.layerToLoadOnCompletionDetails(id_wyniku).setPostProcessor(StylDrog.utworz())

    return id_wyniku


class DrogiZOsm(QgsProcessingAlgorithm):
    """Same drogi, np. dla siatki, która już istnieje."""

    ZASIEG = "ZASIEG"
    UKLAD = "UKLAD"
    WYNIK = "WYNIK"

    def name(self):
        return "drogi_z_osm"

    def displayName(self):
        return "Drogi z OpenStreetMap (nakładka na planszę)"

    def group(self):
        return GRUPA

    def groupId(self):
        return GRUPA_ID

    def shortHelpString(self):
        return (
            "Dla siatki, która powstała bez dróg. "
            "Pobiera z OpenStreetMap ulice i tory, które symulator narysuje na planszy. "
            "Siatka i temperatury się nie zmieniają.\n\n"
            "1. Przy polu „Obszar” kliknij małą strzałkę obok przycisku, wybierz „Oblicz z warstwy” "
            "i wskaż warstwę siatki. Możesz też narysować prostokąt większy niż siatka: symulator "
            "pokaże tylko drogi na planszy.\n"
            "2. Wybierz ten sam układ, w którym powstała siatka.\n"
            "3. Wynik zapisz do pliku .geojson.\n"
            "4. W symulatorze wczytaj miasto, a potem kliknij „Drogi” nad mapą i „Wczytaj z pliku”.\n\n"
            "Pomijane są drogi wewnętrzne, ścieżki i tunele.\n\n"
            "Mapy podpisuj: " + osm.ATRYBUCJA + "."
        )

    def createInstance(self):
        return DrogiZOsm()

    def initAlgorithm(self, config=None):
        self.addParameter(QgsProcessingParameterExtent(self.ZASIEG, "Obszar (najlepiej: oblicz z warstwy siatki)"))
        self.addParameter(QgsProcessingParameterCrs(
            self.UKLAD, "Układ siatki (metryczny)", defaultValue="EPSG:2180",
        ))
        self.addParameter(QgsProcessingParameterFeatureSink(
            self.WYNIK, "Drogi dla symulatora (zapisz jako .geojson)",
        ))

    def processAlgorithm(self, parameters, context, feedback):
        crs = self.parameterAsCrs(parameters, self.UKLAD, context)

        if not crs.isValid() or crs.isGeographic():
            raise QgsProcessingException("Układ musi być metryczny (np. EPSG:2180), taki jak układ siatki.")

        zasieg = self.parameterAsExtent(parameters, self.ZASIEG, context, crs)

        if zasieg.isNull() or zasieg.isEmpty():
            raise QgsProcessingException("Podaj obszar.")

        if max(zasieg.width(), zasieg.height()) > MAKS_BOK_M:
            raise QgsProcessingException(
                f"Obszar ma {zasieg.width() / 1000:.1f} × {zasieg.height() / 1000:.1f} km, "
                f"a może mieć najwyżej {MAKS_BOK_M // 1000} × {MAKS_BOK_M // 1000} km."
            )

        ostrzezenie = siatka.ostrzezenie_o_ukladzie(crs, zasieg.center(), context)

        if ostrzezenie:
            feedback.pushWarning(ostrzezenie + " Drogi muszą być w tym samym układzie co siatka.")

        # Siatka jest wyrównana do pełnych 100 m, a narysowany zasięg nie: zapas jednego oczka.
        zasieg = zasieg.buffered(BOK_OCZKA_M)

        try:
            sciezka = osm.pobierz(zasieg, crs, context, feedback, zapytanie=osm.zapytanie_o_drogi)
            drogi = osm.drogi_osm(sciezka, crs, zasieg, context, feedback)
        except osm.BladOsm as blad:
            raise QgsProcessingException(str(blad)) from blad

        if feedback.isCanceled():
            return {}

        if not drogi:
            raise QgsProcessingException("W tym obszarze OpenStreetMap nie ma żadnych dróg.")

        id_wyniku = zapisz_drogi(self, self.WYNIK, parameters, context, crs, drogi, feedback)

        if id_wyniku is None:
            raise QgsProcessingException("Nie można utworzyć warstwy wynikowej.")

        feedback.pushInfo(f"Dane: {osm.ATRYBUCJA}")
        return {self.WYNIK: id_wyniku}
