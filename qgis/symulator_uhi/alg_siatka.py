"""
Algorytmy „Siatka dla symulatora”: wspólna baza i dwa warianty źródła
pokrycia terenu (osobne warstwy na typ / jedna warstwa z polem klasy).
"""

from qgis.core import (
    Qgis,
    QgsCoordinateReferenceSystem,
    QgsFeature,
    QgsFields,
    QgsGeometry,
    QgsProcessingAlgorithm,
    QgsProcessingException,
    QgsProcessingParameterCrs,
    QgsProcessingParameterEnum,
    QgsProcessingParameterExtent,
    QgsProcessingParameterFeatureSink,
    QgsProcessingParameterFeatureSource,
    QgsProcessingParameterField,
    QgsProcessingParameterNumber,
    QgsProcessingParameterRasterLayer,
    QgsProcessingParameterString,
)

from . import siatka
from .typy import (
    BOK_OCZKA_M, ID_TYPOW, LCZ_TYPOW, NAZWY_TYPOW, ROZMIARY_SIATKI, URBAN_ATLAS_2018,
    parsuj_przypisanie, tekst_przypisania,
)
from .zgodnosc import LICZBA_DZIESIETNA, WEKTOR_DOWOLNY, pole

GRUPA = "Symulator UHI"
GRUPA_ID = "symulatoruhi"


class BazaSiatki(QgsProcessingAlgorithm):
    """Parametry wspólne: zasięg, układ, wypełnienie, wysokość, wynik."""

    ZASIEG = "ZASIEG"
    ROZMIAR = "ROZMIAR"
    UKLAD = "UKLAD"
    SZEROKOSC_LINII = "SZEROKOSC_LINII"
    WYPELNIENIE = "WYPELNIENIE"
    NDSM = "NDSM"
    NMPT = "NMPT"
    NMT = "NMT"
    PROG = "PROG_WYSOKOSCI"
    WYNIK = "WYNIK"

    OPCJE_WYPELNIENIA = ["zostaw puste (symulator przeskaluje, gdy znane jest co najmniej 50% oczka)"] + \
        [f"{NAZWY_TYPOW[t]} ({t})" for t in ID_TYPOW]

    def group(self):
        return GRUPA

    def groupId(self):
        return GRUPA_ID

    def dodaj_parametry_poczatkowe(self):
        self.addParameter(QgsProcessingParameterExtent(
            self.ZASIEG,
            "Obszar badań (środek siatki = środek tego zasięgu)",
        ))
        self.addParameter(QgsProcessingParameterEnum(
            self.ROZMIAR, "Rozmiar siatki",
            options=[f"{n * BOK_OCZKA_M / 1000:g} × {n * BOK_OCZKA_M / 1000:g} km ({n} × {n} oczek)"
                     for n in ROZMIARY_SIATKI],
            defaultValue=0,
        ))
        self.addParameter(QgsProcessingParameterCrs(
            self.UKLAD, "Układ siatki (metryczny)", defaultValue="EPSG:2180",
        ))

    def dodaj_parametry_koncowe(self, linie=True, wypelnienie=None):
        """linie — czy pytać o szerokość linii; wypelnienie — domyślny typ części bez klasy."""
        if linie:
            self.addParameter(QgsProcessingParameterNumber(
                self.SZEROKOSC_LINII,
                "Szerokość obiektów liniowych, np. osi dróg [m] (0 = pomiń linie)",
                type=LICZBA_DZIESIETNA, minValue=0, defaultValue=8.0,
            ))
        self.addParameter(QgsProcessingParameterEnum(
            self.WYPELNIENIE,
            "Część oczka bez żadnej klasy",
            options=self.OPCJE_WYPELNIENIA,
            defaultValue=1 + ID_TYPOW.index(wypelnienie) if wypelnienie else 0,
        ))
        self.addParameter(QgsProcessingParameterRasterLayer(
            self.NDSM, "Wysokość obiektów nad gruntem, nDSM [m] (opcjonalnie)", optional=True,
        ))
        self.addParameter(QgsProcessingParameterRasterLayer(
            self.NMPT, "… albo NMPT (model pokrycia terenu) [m]", optional=True,
        ))
        self.addParameter(QgsProcessingParameterRasterLayer(
            self.NMT, "… i NMT (model terenu) [m]", optional=True,
        ))
        self.addParameter(QgsProcessingParameterNumber(
            self.PROG,
            "Próg wysokości: średnia tylko z pikseli wyższych niż [m]",
            type=LICZBA_DZIESIETNA, minValue=0, defaultValue=2.5,
        ))
        self.addParameter(QgsProcessingParameterFeatureSink(
            self.WYNIK, "Siatka dla symulatora (zapisz jako .csv albo .geojson)",
        ))

    # --- do nadpisania: {typ: [geometrie]} i statystyki -------------------

    def geometrie_zrodlowe(self, parameters, context, crs, zasieg, szerokosc, feedback):
        raise NotImplementedError

    # --- sprawdzenie przed startem -----------------------------------------

    def checkParameterValues(self, parameters, context):
        """Formularz pokazuje ten błąd od razu, zanim zacznie się pobieranie i liczenie."""
        poprawne, komunikat = super().checkParameterValues(parameters, context)

        if not poprawne:
            return poprawne, komunikat

        blad = self.blad_rastrow(parameters, context)
        return blad is None, blad or ""

    def blad_rastrow(self, parameters, context):
        """Komunikat o złym wyborze rastrów wysokości albo None."""
        crs = self.parameterAsCrs(parameters, self.UKLAD, context)
        ndsm = self.parameterAsRasterLayer(parameters, self.NDSM, context)
        nmpt = self.parameterAsRasterLayer(parameters, self.NMPT, context)
        nmt = self.parameterAsRasterLayer(parameters, self.NMT, context)

        # Podkład (np. kafle OpenStreetMap) też jest w QGIS rastrem i jest na liście.
        for raster in [r for r in (ndsm, nmpt, nmt) if r is not None]:
            if raster.providerType() == "wms":
                return (
                    f"„{raster.name()}” to podkład mapy, a nie raster z wysokościami. "
                    "Jeśli nie masz takiego rastra, zostaw pola nDSM, NMPT i NMT puste."
                )

        if ndsm is not None and (nmpt is not None or nmt is not None):
            return (
                "Podaj nDSM albo parę NMPT + NMT, nie oba. Jeśli nie masz rastrów wysokości, "
                "zostaw wszystkie trzy pola puste."
            )

        if ndsm is None and (nmpt is None) != (nmt is None):
            return "Do różnicy NMPT − NMT potrzebne są oba rastry."

        for raster in [r for r in (ndsm, nmpt, nmt) if r is not None]:
            if raster.crs() != crs:
                return (
                    f"Raster „{raster.name()}” jest w układzie {raster.crs().authid()}, a siatka w {crs.authid()}. "
                    "Przeprojektuj go (Raster → Projekcje → Zmień układ)."
                )

        return None

    # --- wspólne obliczenia ------------------------------------------------

    def processAlgorithm(self, parameters, context, feedback):
        blad = self.blad_rastrow(parameters, context)

        if blad:
            raise QgsProcessingException(blad)

        crs = self.parameterAsCrs(parameters, self.UKLAD, context)

        if not crs.isValid() or crs.isGeographic():
            raise QgsProcessingException(
                "Układ siatki musi być metryczny (np. EPSG:2180), nie w stopniach."
            )

        zasieg_wejsciowy = self.parameterAsExtent(parameters, self.ZASIEG, context, crs)

        if zasieg_wejsciowy.isNull() or zasieg_wejsciowy.isEmpty():
            raise QgsProcessingException("Podaj obszar badań (zasięg).")

        n = ROZMIARY_SIATKI[self.parameterAsEnum(parameters, self.ROZMIAR, context)]
        x0, y0 = siatka.narozniki_siatki(zasieg_wejsciowy, n)
        zasieg = siatka.zasieg_siatki(x0, y0, n)
        oczka = siatka.oczka_siatki(x0, y0, n)
        feedback.pushInfo(
            f"Siatka {n} × {n} oczek po {BOK_OCZKA_M:g} m, "
            f"lewy górny róg ({x0:.0f}, {y0:.0f}), {crs.authid()}"
        )
        ostrzezenie = siatka.ostrzezenie_o_ukladzie(crs, zasieg.center(), context)

        if ostrzezenie:
            feedback.pushWarning(ostrzezenie)

        szerokosc = 0.0
        if self.parameterDefinition(self.SZEROKOSC_LINII) is not None:
            szerokosc = self.parameterAsDouble(parameters, self.SZEROKOSC_LINII, context)
        grupy, stat = self.geometrie_zrodlowe(parameters, context, crs, zasieg, szerokosc, feedback)
        feedback.setProgress(30)

        if stat["punkty"]:
            feedback.pushWarning(f"Pominięto {stat['punkty']} obiektów punktowych (nie mają powierzchni).")

        if not grupy:
            raise QgsProcessingException("W obszarze siatki nie ma żadnych obiektów pokrycia terenu.")

        pokrycia = siatka.pokrycie_oczek(oczka, grupy, feedback)

        if feedback.isCanceled():
            return {}

        wysokosci = self.wysokosci(parameters, context, crs, zasieg, feedback)
        feedback.setProgress(90)

        wypelnienie = self.parameterAsEnum(parameters, self.WYPELNIENIE, context)
        typ_wypelnienia = ID_TYPOW[wypelnienie - 1] if wypelnienie > 0 else None

        pola = QgsFields()
        for nazwa, rodzaj in [("id", "int"), ("wiersz", "int"), ("kolumna", "int"),
                              ("left", "double"), ("top", "double"), ("right", "double"), ("bottom", "double")]:
            pola.append(pole(nazwa, rodzaj))
        for typ in ID_TYPOW:
            pola.append(pole(f"{typ}_pc", "double"))
        pola.append(pole("bez_klasy_pc", "double"))
        # Bez danych o wysokości kolumny nie ma wcale: pustą importer czyta jako
        # 0 m, a przy jej braku symulator losuje wysokości z zakresu typu.
        if wysokosci is not None:
            pola.append(pole("wysokosc_mean", "double"))
        else:
            feedback.pushInfo("Bez danych o wysokości — symulator wylosuje wysokości z ziarna.")
        pola.append(pole("dominujacy", "string"))
        drogi = self.drogi_w_oczkach(oczka)
        if drogi is not None:
            pola.append(pole("drogi", "string"))

        (ujscie, id_wyniku) = self.parameterAsSink(
            parameters, self.WYNIK, context, pola, Qgis.WkbType.Polygon, crs,
        )

        if ujscie is None:
            raise QgsProcessingException("Nie można utworzyć warstwy wynikowej.")

        puste = 0

        for i, (oczko, udzialy) in enumerate(zip(oczka, pokrycia)):
            suma = sum(udzialy.values())
            bez_klasy = max(0.0, 100.0 - suma)

            if typ_wypelnienia and bez_klasy > 0:
                udzialy = dict(udzialy)
                udzialy[typ_wypelnienia] = udzialy.get(typ_wypelnienia, 0.0) + bez_klasy

            if not udzialy:
                puste += 1

            p = oczko["prostokat"]
            obiekt = QgsFeature(pola)
            obiekt.setGeometry(QgsGeometry.fromRect(p))
            obiekt.setAttributes(
                [i + 1, oczko["wiersz"], oczko["kolumna"],
                 p.xMinimum(), p.yMaximum(), p.xMaximum(), p.yMinimum()]
                + list(siatka.zaokraglone_pokrycie(udzialy).values())
                + [round(bez_klasy, 2)]
                + ([] if wysokosci is None else [None if wysokosci[i] is None else round(wysokosci[i], 2)])
                + [max(udzialy, key=udzialy.get) if udzialy else None]
                + ([] if drogi is None else [drogi[i]])
            )
            ujscie.addFeature(obiekt)

        if puste:
            feedback.pushWarning(
                f"{puste} oczek nie ma żadnego pokrycia — symulator odrzuci taki plik. "
                "Dodaj warstwy albo wybierz typ dla części bez klasy."
            )

        sredni_bez_klasy = sum(max(0.0, 100 - sum(u.values())) for u in pokrycia) / len(pokrycia)
        feedback.pushInfo(f"Średnio bez klasy: {sredni_bez_klasy:.1f}% oczka.")
        feedback.setProgress(100)

        return {self.WYNIK: id_wyniku}

    def drogi_w_oczkach(self, oczka):
        """Teksty kolumny „drogi” (osm.drogi_w_oczkach) albo None, gdy źródło nie ma dróg."""
        return None

    def wysokosci(self, parameters, context, crs, zasieg, feedback):
        ndsm = self.parameterAsRasterLayer(parameters, self.NDSM, context)
        nmpt = self.parameterAsRasterLayer(parameters, self.NMPT, context)
        nmt = self.parameterAsRasterLayer(parameters, self.NMT, context)

        if ndsm is None and nmpt is None and nmt is None:
            return None

        prog = self.parameterAsDouble(parameters, self.PROG, context)
        n = round(zasieg.width() / BOK_OCZKA_M)

        if ndsm is not None:
            wartosci, piksel = siatka.wczytaj_raster(ndsm, zasieg, n)
            roznica = None
        else:
            wartosci, piksel = siatka.wczytaj_raster(nmpt, zasieg, n)
            roznica, _ = siatka.wczytaj_raster(nmt, zasieg, n, liczba=len(wartosci))

            if len(roznica) != len(wartosci):
                raise QgsProcessingException("NMPT i NMT mają różną rozdzielczość w obszarze siatki.")

        feedback.pushInfo(f"Wysokość z rastra, piksel {piksel:.2f} m, próg {prog:g} m.")
        return siatka.srednie_wysokosci(wartosci, roznica, prog, n)


class SiatkaZWarstw(BazaSiatki):
    """Osobna warstwa na każdy typ terenu."""

    def name(self):
        return "siatka_z_warstw"

    def displayName(self):
        return "Siatka z warstw pokrycia (warstwa na typ terenu)"

    def shortHelpString(self):
        return (
            "Tworzy siatkę oczek po 100 m (2, 4, 6 albo 10 km) dla Symulatora UHI i liczy udział "
            "każdego typu terenu w oczkach.\n\n"
            "Podaj dla każdego typu warstwę poligonów (albo linii — dostaną szerokość "
            "z parametru). Warstwy mogą się nakładać: obszar wspólny dostaje jeden typ "
            "(kolejność: woda, drogi, place, zabudowa, las, park).\n\n"
            "Wynik zapisz jako CSV albo GeoJSON i wczytaj przyciskiem „Import QGIS” "
            "w symulatorze. Kolumna bez_klasy_pc pokazuje, ile oczka nie ma klasy."
        )

    def createInstance(self):
        return SiatkaZWarstw()

    def initAlgorithm(self, config=None):
        self.dodaj_parametry_poczatkowe()

        for typ in ID_TYPOW:
            self.addParameter(QgsProcessingParameterFeatureSource(
                f"WARSTWA_{typ.upper()}",
                f"{NAZWY_TYPOW[typ]} — {typ} (LCZ {LCZ_TYPOW[typ]})",
                [WEKTOR_DOWOLNY], optional=True,
            ))

        self.dodaj_parametry_koncowe()

    def geometrie_zrodlowe(self, parameters, context, crs, zasieg, szerokosc, feedback):
        grupy = {}
        stat = {"obiekty": 0, "punkty": 0}

        for typ in ID_TYPOW:
            zrodlo = self.parameterAsSource(parameters, f"WARSTWA_{typ.upper()}", context)

            if zrodlo is None:
                continue

            g, s = siatka.zbierz_geometrie(zrodlo, crs, zasieg, context, lambda _o, t=typ: t, szerokosc, feedback)
            grupy.setdefault(typ, []).extend(g.get(typ, []))
            stat["obiekty"] += s["obiekty"]
            stat["punkty"] += s["punkty"]
            feedback.pushInfo(f"{typ}: {s['obiekty']} obiektów w obszarze siatki")

        return grupy, stat


class SiatkaZKlasyfikacji(BazaSiatki):
    """Jedna warstwa z polem klasy (domyślnie Urban Atlas 2018)."""

    WARSTWA = "WARSTWA"
    POLE_KLASY = "POLE_KLASY"
    PRZYPISANIE = "PRZYPISANIE"

    def name(self):
        return "siatka_z_klasyfikacji"

    def displayName(self):
        return "Siatka z jednej warstwy z klasą (np. Urban Atlas)"

    def shortHelpString(self):
        return (
            "Jak „Siatka z warstw pokrycia”, ale typ terenu pochodzi z pola jednej "
            "warstwy (np. code_2018 w Urban Atlas 2018).\n\n"
            "Przypisanie wpisz jako kod=typ, oddzielone przecinkami. Domyślnie jest "
            "przypisanie kodów Urban Atlas 2018; pola i łąki dostają typ meadow "
            "(teren otwarty, LCZ D), a sady i uprawy mieszane typ park.\n\n"
            "Typy: " + ", ".join(ID_TYPOW) + ".\n\n"
            "Kody bez przypisania są wypisywane w dzienniku z powierzchnią."
        )

    def createInstance(self):
        return SiatkaZKlasyfikacji()

    def initAlgorithm(self, config=None):
        self.dodaj_parametry_poczatkowe()
        self.addParameter(QgsProcessingParameterFeatureSource(
            self.WARSTWA, "Warstwa pokrycia terenu", [WEKTOR_DOWOLNY],
        ))
        self.addParameter(QgsProcessingParameterField(
            self.POLE_KLASY, "Pole z klasą", parentLayerParameterName=self.WARSTWA, defaultValue="code_2018",
        ))
        self.addParameter(QgsProcessingParameterString(
            self.PRZYPISANIE, "Przypisanie klas: kod=typ, …",
            defaultValue=tekst_przypisania(URBAN_ATLAS_2018), multiLine=True,
        ))
        self.dodaj_parametry_koncowe()

    def geometrie_zrodlowe(self, parameters, context, crs, zasieg, szerokosc, feedback):
        zrodlo = self.parameterAsSource(parameters, self.WARSTWA, context)
        nazwa_pola = self.parameterAsString(parameters, self.POLE_KLASY, context)
        przypisanie, bledy = parsuj_przypisanie(self.parameterAsString(parameters, self.PRZYPISANIE, context))

        if bledy:
            raise QgsProcessingException(
                "Niepoprawne wpisy przypisania: " + "; ".join(bledy) +
                ". Format: kod=typ, typy: " + ", ".join(ID_TYPOW)
            )

        if zrodlo.fields().indexOf(nazwa_pola) < 0:
            raise QgsProcessingException(f"Warstwa nie ma pola „{nazwa_pola}”.")

        def przypisz(obiekt):
            wartosc = obiekt[nazwa_pola]
            kod = "" if wartosc is None else str(wartosc).strip()
            if kod.endswith(".0"):
                kod = kod[:-2]
            przypisz.ostatni_kod = kod
            return przypisanie.get(kod)

        grupy, stat = siatka.zbierz_geometrie(zrodlo, crs, zasieg, context, przypisz, szerokosc, feedback)

        for kod, powierzchnia in sorted(stat["bez_typu"].items(), key=lambda p: -p[1]):
            feedback.pushWarning(f"Klasa „{kod}” bez przypisania: {powierzchnia / 10000:.2f} ha — liczona jako bez klasy.")

        return grupy, stat
