"""
Wtyczka QGIS „Symulator UHI”: algorytmy w Przyborniku Processing
i menu Wtyczki → Symulator UHI z tymi samymi algorytmami.
"""

import os

from qgis.core import QgsApplication
from qgis.PyQt.QtGui import QIcon
from qgis.PyQt.QtWidgets import QAction

from .provider import DostawcaSymulatoraUhi

MENU = "&Symulator UHI"

ALGORYTMY = [
    ("symulatoruhi:siatka_z_osm", "Siatka z OpenStreetMap…"),
    ("symulatoruhi:drogi_z_osm", "Drogi z OpenStreetMap (nakładka na planszę)…"),
    ("symulatoruhi:siatka_z_warstw", "Siatka z warstw pokrycia…"),
    ("symulatoruhi:siatka_z_klasyfikacji", "Siatka z jednej warstwy z klasą (Urban Atlas)…"),
    ("symulatoruhi:wyniki_na_mape", "Wyniki symulacji na mapę…"),
]


class WtyczkaSymulatorUhi:

    def __init__(self, iface):
        self.iface = iface
        self.dostawca = None
        self.akcje = []

    def initProcessing(self):
        self.dostawca = DostawcaSymulatoraUhi()

        # Gdy dostawca o tym id już jest (np. druga kopia wtyczki), rejestr
        # odrzuca nowego i usuwa go — wtedy nie wolno go potem wyrejestrować.
        if not QgsApplication.processingRegistry().addProvider(self.dostawca):
            self.dostawca = None

    def initGui(self):
        self.initProcessing()
        ikona = QIcon(os.path.join(os.path.dirname(__file__), "icon.svg"))

        for id_algorytmu, nazwa in ALGORYTMY:
            akcja = QAction(ikona, nazwa, self.iface.mainWindow())
            akcja.triggered.connect(lambda _zaznaczone=False, a=id_algorytmu: self.otworz(a))
            self.iface.addPluginToMenu(MENU, akcja)
            self.akcje.append(akcja)

    def unload(self):
        for akcja in self.akcje:
            self.iface.removePluginMenu(MENU, akcja)
        self.akcje = []

        if self.dostawca is not None:
            QgsApplication.processingRegistry().removeProvider(self.dostawca)
            self.dostawca = None

    def otworz(self, id_algorytmu):
        import processing
        processing.execAlgorithmDialog(id_algorytmu)
