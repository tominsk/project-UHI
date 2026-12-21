import os

from qgis.core import QgsProcessingProvider
from qgis.PyQt.QtGui import QIcon

from .alg_drogi import DrogiZOsm
from .alg_osm import SiatkaZOsm
from .alg_siatka import SiatkaZKlasyfikacji, SiatkaZWarstw
from .alg_wyniki import WynikiNaMape


class DostawcaSymulatoraUhi(QgsProcessingProvider):

    def id(self):
        return "symulatoruhi"

    def name(self):
        return "Symulator UHI"

    def icon(self):
        return QIcon(os.path.join(os.path.dirname(__file__), "icon.svg"))

    def loadAlgorithms(self):
        for algorytm in (SiatkaZOsm(), DrogiZOsm(), SiatkaZWarstw(), SiatkaZKlasyfikacji(), WynikiNaMape()):
            self.addAlgorithm(algorytm)
