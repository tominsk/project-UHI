"""
Zgodność z QGIS 3.30+ (Qt5) i QGIS 4 (Qt6): nazwy typów, które w QGIS 4
istnieją już tylko w nowej postaci (Qgis.*), a w starszych 3.x — w starej.
"""

from qgis.core import Qgis, QgsField, QgsProcessing, QgsProcessingParameterNumber
from qgis.PyQt.QtCore import QMetaType

try:
    from qgis.PyQt.QtCore import QVariant
except ImportError:          # Qt6 bez QVariant w PyQt
    QVariant = None


def _typ_zrodla(nowa, stara):
    typy = getattr(Qgis, "ProcessingSourceType", None)
    return getattr(typy, nowa) if typy else getattr(QgsProcessing, stara)


WEKTOR_DOWOLNY = _typ_zrodla("VectorAnyGeometry", "TypeVectorAnyGeometry")
WEKTOR_POLIGONY = _typ_zrodla("VectorPolygon", "TypeVectorPolygon")

_typy_liczb = getattr(Qgis, "ProcessingNumberParameterType", None)
LICZBA_DZIESIETNA = _typy_liczb.Double if _typy_liczb else QgsProcessingParameterNumber.Double

# QgsField z typem QMetaType od QGIS 3.38; wcześniej QVariant.
_NOWE_POLA = Qgis.QGIS_VERSION_INT >= 33800
_TYPY_META = getattr(QMetaType, "Type", QMetaType)


def pole(nazwa, rodzaj):
    """rodzaj: 'int' | 'double' | 'string'."""
    if _NOWE_POLA or QVariant is None:
        typ = {"int": _TYPY_META.Int, "double": _TYPY_META.Double, "string": _TYPY_META.QString}[rodzaj]
    else:
        typ = {"int": QVariant.Int, "double": QVariant.Double, "string": QVariant.String}[rodzaj]

    return QgsField(nazwa, typ)
