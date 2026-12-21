"""
Tagi OpenStreetMap -> typ terenu symulatora. Czysty Python, bez QGIS
(testy: tests/python/test_klasy_osm.py). Tagi to słownik {klucz: wartość}.

Zabudowa: typy symulatora (LCZ) opisują całą okolicę budynków razem
z podwórkami, a nie same dachy. Dlatego teren mieszkaniowy czy usługowy to
STREFA bez typu; typ dostaje dopiero w osm.py, od budynków, które na niej stoją.
"""

import re

STREFA = "strefa"           # teren zabudowany, typ ustalają budynki
BUDYNEK = "budynek"         # obrys budynku, typ: typ_budynku()

# Klucz -> {wartość: typ}. Sprawdzane po kolei; wygrywa pierwszy pasujący klucz.
POLIGONY = [
    ("natural", {
        "water": "water", "wood": "forest", "scrub": "park", "wetland": "park",
        "heath": "meadow", "grassland": "meadow", "beach": "meadow", "sand": "meadow",
    }),
    ("waterway", {"riverbank": "water", "dock": "water"}),
    ("landuse", {
        "reservoir": "water", "basin": "water",
        "forest": "forest",
        "cemetery": "park", "allotments": "park", "recreation_ground": "park",
        "village_green": "park", "orchard": "park", "vineyard": "park", "plant_nursery": "park",
        "meadow": "meadow", "farmland": "meadow", "grass": "meadow",
        "greenfield": "meadow", "brownfield": "meadow",
        "industrial": "industrial", "port": "industrial", "depot": "industrial", "garages": "industrial",
        "railway": "road", "construction": "plaza",
        "residential": STREFA, "commercial": STREFA, "retail": STREFA, "education": STREFA,
        "institutional": STREFA, "religious": STREFA, "farmyard": STREFA,
    }),
    ("leisure", {
        "park": "park", "golf_course": "park", "sports_centre": "park", "stadium": "park",
        "garden": "park", "pitch": "park", "playground": "park",
    }),
    ("amenity", {
        "parking": "road", "marketplace": "plaza", "grave_yard": "park",
        "school": STREFA, "kindergarten": STREFA, "college": STREFA, "university": STREFA, "hospital": STREFA,
    }),
    ("aeroway", {"apron": "plaza", "runway": "plaza", "taxiway": "plaza", "aerodrome": "meadow"}),
    ("place", {"square": "plaza"}),
    ("highway", {"pedestrian": "plaza", "footway": "plaza", "service": "road", "rest_area": "road"}),
]

# Obiekty ogólne albo drobne: ustępują wyraźnej zieleni i nie wycinają dziur
# w zabudowie (trawnik między blokami należy do osiedla).
SLABE = {
    ("landuse", "grass"), ("natural", "grassland"), ("leisure", "garden"), ("leisure", "pitch"),
    ("leisure", "playground"), ("aeroway", "aerodrome"), ("place", "square"),
}

# Linie: (klucz, wartość) -> (typ, szerokość w metrach). Autostrady i inne
# drogi dwujezdniowe mają w OSM osobną linię na każdą jezdnię.
LINIE = {
    ("highway", "motorway"): ("road", 12.0),
    ("highway", "trunk"): ("road", 10.0),
    ("highway", "primary"): ("road", 9.0),
    ("highway", "secondary"): ("road", 8.0),
    ("highway", "tertiary"): ("road", 7.0),
    ("highway", "motorway_link"): ("road", 6.0),
    ("highway", "trunk_link"): ("road", 6.0),
    ("highway", "primary_link"): ("road", 6.0),
    ("highway", "secondary_link"): ("road", 6.0),
    ("highway", "tertiary_link"): ("road", 6.0),
    ("highway", "unclassified"): ("road", 6.0),
    ("highway", "residential"): ("road", 6.0),
    ("highway", "living_street"): ("road", 5.0),
    ("highway", "pedestrian"): ("road", 5.0),
    ("highway", "service"): ("road", 4.0),
    ("railway", "rail"): ("road", 4.0),
    ("waterway", "river"): ("water", 10.0),
    ("waterway", "canal"): ("water", 8.0),
    ("waterway", "stream"): ("water", 2.0),
    ("aeroway", "runway"): ("plaza", 45.0),
    ("aeroway", "taxiway"): ("plaza", 15.0),
}
SZEROKOSC_PASA_M = 3.5

# Drogi rysowane na planszy symulatora: klasa -> (nazwa, kolor i grubość [mm] linii w QGIS).
# Klasy zna też symulator (uhi/drogi.py).
KLASY_DROG = {
    "glowna": ("Droga główna", "#7c2d12", 1.0),
    "zbiorcza": ("Droga zbiorcza", "#9a3412", 0.7),
    "lokalna": ("Ulica lokalna", "#1f2937", 0.35),
    "kolej": ("Tory kolejowe", "#6d28d9", 0.35),
}
# (klucz, wartość) -> klasa. Drogi wewnętrzne (service) i ścieżki zasłoniłyby pola, więc ich nie ma.
DROGI = {
    ("highway", "motorway"): "glowna", ("highway", "motorway_link"): "glowna",
    ("highway", "trunk"): "glowna", ("highway", "trunk_link"): "glowna",
    ("highway", "primary"): "glowna", ("highway", "primary_link"): "glowna",
    ("highway", "secondary"): "zbiorcza", ("highway", "secondary_link"): "zbiorcza",
    ("highway", "tertiary"): "zbiorcza", ("highway", "tertiary_link"): "zbiorcza",
    ("highway", "unclassified"): "lokalna", ("highway", "residential"): "lokalna",
    ("highway", "living_street"): "lokalna", ("highway", "pedestrian"): "lokalna",
    ("railway", "rail"): "kolej",
}
MAKS_SZEROKOSC_M = 100.0        # większe wartości width to błędy w danych

# Budynki
WYSOKOSC_PIETRA_M = 3.0
# (wysokość od [m], typ); progi dobrane do zakresów wysokości w uhi/teren.py
PROGI_ZABUDOWY = [(100.0, "skyscraper"), (30.0, "highrise"), (10.0, "block"), (0.0, "house")]
HALE = {"industrial", "warehouse", "hangar", "retail", "supermarket", "factory", "manufacture"}
BUDYNKI_POMOCNICZE = {
    "no", "garage", "garages", "carport", "shed", "roof", "hut", "greenhouse", "kiosk", "ruins", "service",
}
DOMY = {
    "house", "detached", "semidetached_house", "terrace", "bungalow", "cabin", "farm", "farm_auxiliary",
    "barn", "residential_house", "static_caravan",
}
WYSOKOSC_DOMU_M = 6.0
WYSOKOSC_HALI_M = 8.0
WYSOKOSC_INNA_M = 12.0
MALY_BUDYNEK_M2 = 250.0         # building=yes bez wysokości: mniejszy to dom, większy — zabudowa średnia


def liczba_z_tagu(tekst):
    """'12', '12.5 m', '12,5' -> float; brak, jednostki inne niż metry i śmieci -> None."""
    dopasowanie = re.fullmatch(r"\s*(\d+(?:[.,]\d+)?)\s*(?:m|metr\w*|meters?)?\s*", str(tekst or ""))
    return float(dopasowanie[1].replace(",", ".")) if dopasowanie else None


def pod_ziemia(tagi):
    return (
        tagi.get("tunnel", "no") != "no"
        or tagi.get("location") == "underground"
        or tagi.get("parking") == "underground"
    )


def klasa_poligonu(tagi):
    """(typ | STREFA | BUDYNEK | None, czy słaba klasa)."""
    if pod_ziemia(tagi):
        return None, False

    if tagi.get("building", "no") != "no":
        return BUDYNEK, False

    for klucz, wartosci in POLIGONY:
        wartosc = tagi.get(klucz)

        if wartosc in wartosci:
            return wartosci[wartosc], (klucz, wartosc) in SLABE

    return None, False


def klasa_linii(tagi):
    """(typ, szerokość [m]) albo (None, 0). Szerokość: width, potem liczba pasów, potem klasa."""
    if pod_ziemia(tagi):
        return None, 0.0

    for klucz in ("highway", "railway", "waterway", "aeroway"):
        wpis = LINIE.get((klucz, tagi.get(klucz)))

        if wpis is None:
            continue

        typ, szerokosc = wpis
        podana = liczba_z_tagu(tagi.get("width"))
        pasy = liczba_z_tagu(tagi.get("lanes")) if klucz == "highway" else None

        if podana and podana <= MAKS_SZEROKOSC_M:
            szerokosc = podana
        elif pasy and pasy <= 10:
            szerokosc = pasy * SZEROKOSC_PASA_M

        return typ, szerokosc

    return None, 0.0


def klasa_drogi(tagi):
    """Klasa drogi na planszy (KLASY_DROG) albo None. Tunele i bocznice kolejowe są pomijane."""
    if pod_ziemia(tagi) or (tagi.get("railway") == "rail" and tagi.get("service")):
        return None

    return next((DROGI[klucz, tagi[klucz]] for klucz in ("highway", "railway")
                 if (klucz, tagi.get(klucz)) in DROGI), None)


def wysokosc_budynku(tagi, powierzchnia):
    """(wysokość [m], czy z danych): height, potem building:levels × 3 m, potem szacunek z rodzaju."""
    wysokosc = liczba_z_tagu(tagi.get("height"))

    if wysokosc:
        return wysokosc, True

    pietra = liczba_z_tagu(tagi.get("building:levels"))

    if pietra:
        return pietra * WYSOKOSC_PIETRA_M, True

    rodzaj = tagi.get("building")

    if rodzaj in HALE:
        return WYSOKOSC_HALI_M, False

    if rodzaj in DOMY or (rodzaj == "yes" and powierzchnia < MALY_BUDYNEK_M2):
        return WYSOKOSC_DOMU_M, False

    return WYSOKOSC_INNA_M, False


def typ_budynku(tagi, wysokosc):
    """Typ zabudowy albo None dla garaży, wiat itp. (nie decydują o typie okolicy)."""
    rodzaj = tagi.get("building")

    if rodzaj in BUDYNKI_POMOCNICZE:
        return None

    if rodzaj in HALE and wysokosc < 30:
        return "industrial"

    return next(typ for prog, typ in PROGI_ZABUDOWY if wysokosc >= prog)
