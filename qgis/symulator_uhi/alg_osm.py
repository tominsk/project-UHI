"""
Algorytm „Siatka z OpenStreetMap”: pobiera dane OSM dla obszaru i robi z nich
siatkę dla symulatora. Klasyfikacja: klasy_osm.py, pobieranie: osm.py.
"""

from qgis.core import (
    Qgis,
    QgsCategorizedSymbolRenderer,
    QgsProcessingException,
    QgsProcessingLayerPostProcessorInterface,
    QgsRendererCategory,
    QgsSymbol,
)
from qgis.PyQt.QtGui import QColor

from . import osm, siatka
from .alg_drogi import parametr_drog, zapisz_drogi
from .alg_siatka import BazaSiatki
from .typy import BOK_OCZKA_M, ID_TYPOW, KOLORY_TYPOW, NAZWY_TYPOW


class StylTerenu(QgsProcessingLayerPostProcessorInterface):
    """Kolory typów terenu jak na mapie symulatora i podpis źródła danych."""

    instancja = None

    def postProcessLayer(self, layer, context, feedback):
        kategorie = []

        for typ in ID_TYPOW:
            symbol = QgsSymbol.defaultSymbol(Qgis.GeometryType.Polygon)
            symbol.setColor(QColor(KOLORY_TYPOW[typ]))
            symbol.symbolLayer(0).setStrokeColor(QColor(255, 255, 255, 90))
            kategorie.append(QgsRendererCategory(typ, symbol, NAZWY_TYPOW[typ]))

        layer.setRenderer(QgsCategorizedSymbolRenderer("dominujacy", kategorie))

        metadane = layer.metadata()
        metadane.setRights([osm.ATRYBUCJA])
        layer.setMetadata(metadane)
        layer.triggerRepaint()

    @staticmethod
    def utworz():
        # Referencja musi żyć do końca przetwarzania (inaczej zbierze ją GC).
        StylTerenu.instancja = StylTerenu()
        return StylTerenu.instancja


class SiatkaZOsm(BazaSiatki):
    """Pokrycie terenu pobrane z OpenStreetMap."""

    DROGI = "DROGI"

    def name(self):
        return "siatka_z_osm"

    def displayName(self):
        return "Siatka z OpenStreetMap (pobiera dane)"

    def shortHelpString(self):
        return (
            "Pobiera dane OpenStreetMap dla wybranego obszaru i tworzy siatkę "
            "oczek po 100 m dla Symulatora UHI. Nie potrzebuje żadnych warstw, tylko "
            "internetu. Pobieranie trwa zwykle do minuty.\n\n"
            "1. Przy polu „Obszar badań” kliknij małą strzałkę obok przycisku, wybierz „Rysuj "
            "w widoku mapy” i zaznacz na mapie prostokąt "
            "(siatka stanie na jego środku), a potem rozmiar siatki.\n"
            "2. Wynik zapisz do pliku .geojson.\n"
            "3. Wczytaj plik w symulatorze przyciskiem „Import QGIS”.\n\n"
            "Drogi: druga, opcjonalna warstwa z ulicami i torami. Zapisz ją do osobnego pliku .geojson "
            "i wczytaj w symulatorze po siatce (przycisk „Drogi” nad mapą).\n\n"
            "Teren mieszkaniowy i usługowy dostaje w każdym oczku typ od stojących tam "
            "budynków. Kolumna bez_klasy_pc pokazuje, ile oczka OSM nie opisuje; ta część "
            "dostaje typ z parametru (domyślnie łąka).\n\n"
            "Wysokość oczka to średnia z budynków OSM, chyba że podasz raster.\n\n"
            "Wyniki podpisuj: " + osm.ATRYBUCJA + "."
        )

    def createInstance(self):
        return SiatkaZOsm()

    def initAlgorithm(self, config=None):
        self.dodaj_parametry_poczatkowe()
        self.dodaj_parametry_koncowe(linie=False, wypelnienie="meadow")
        self.addParameter(parametr_drog(
            self.DROGI, "Drogi do nałożenia na planszę (zapisz jako .geojson)", optional=True,
        ))

    def geometrie_zrodlowe(self, parameters, context, crs, zasieg, szerokosc, feedback):
        oczka = siatka.oczka_siatki(
            zasieg.xMinimum(), zasieg.yMaximum(), round(zasieg.width() / BOK_OCZKA_M),
        )

        try:
            sciezka = osm.pobierz(zasieg, crs, context, feedback)
            grupy, stat = osm.geometrie_osm(sciezka, crs, zasieg, oczka, context, feedback)
            self._drogi = crs, osm.drogi_osm(sciezka, crs, zasieg, context, feedback)
        except osm.BladOsm as blad:
            raise QgsProcessingException(str(blad)) from blad

        feedback.pushInfo(
            f"OSM: {stat['obiekty']} obiektów, w tym {stat['budynki']} budynków "
            f"({stat['budynki_z_wysokoscia']} z podaną wysokością lub liczbą pięter)."
        )

        if stat["morze"]:
            feedback.pushWarning(
                "W obszarze jest brzeg morza. OSM nie opisuje morza jako powierzchni, więc trafi ono "
                "do części bez klasy. Sprawdź te oczka i popraw je w symulatorze."
            )

        feedback.pushInfo(f"Dane: {osm.ATRYBUCJA}")
        self._wysokosci_osm = stat["wysokosci"]
        return grupy, {**stat, "punkty": 0}

    def wysokosci(self, parameters, context, crs, zasieg, feedback):
        """Z rastra, jeśli podany; inaczej z budynków OSM (geometrie_zrodlowe() działa wcześniej)."""
        z_rastra = super().wysokosci(parameters, context, crs, zasieg, feedback)

        if z_rastra is not None:
            return z_rastra

        feedback.pushInfo("Wysokość: średnia z budynków OSM w oczku (brak danych = szacunek z rodzaju budynku).")
        return self._wysokosci_osm

    def processAlgorithm(self, parameters, context, feedback):
        wynik = super().processAlgorithm(parameters, context, feedback)
        id_wyniku = wynik.get(self.WYNIK)           # brak po przerwaniu przez użytkownika

        if id_wyniku and context.willLoadLayerOnCompletion(id_wyniku):
            context.layerToLoadOnCompletionDetails(id_wyniku).setPostProcessor(StylTerenu.utworz())

        if id_wyniku:
            id_drog = zapisz_drogi(self, self.DROGI, parameters, context, *self._drogi, feedback)

            if id_drog:
                wynik[self.DROGI] = id_drog

        return wynik
