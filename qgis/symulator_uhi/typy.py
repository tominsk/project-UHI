"""
Typy terenu symulatora i ich kolejność, przypisanie kodów Urban Atlas,
skala kolorów ΔT. Identyfikatory MUSZĄ być takie jak w uhi/teren.py
(pilnuje tego testy tests/python/test_import.py i test_aplikacja.py).
"""

# (id, nazwa, klasa LCZ) — kolejność jak w uhi/teren.py
TYPY_TERENU = [
    ("park", "Park, zieleń urządzona", "B"),
    ("forest", "Las", "A"),
    ("meadow", "Łąka, teren otwarty", "D"),
    ("water", "Woda", "G"),
    ("road", "Droga, parking", "E"),
    ("house", "Zabudowa jednorodzinna", "6"),
    ("block", "Zwarta zabudowa średnia", "2"),
    ("highrise", "Otwarta zabudowa wysoka", "4"),
    ("skyscraper", "Zwarta zabudowa wysoka", "1"),
    ("industrial", "Przemysł, hale", "8"),
    ("plaza", "Plac utwardzony", "E"),
]

ID_TYPOW = [t[0] for t in TYPY_TERENU]
NAZWY_TYPOW = {t[0]: t[1] for t in TYPY_TERENU}
LCZ_TYPOW = {t[0]: t[2] for t in TYPY_TERENU}

# Kolory jak w uhi/teren.py.
KOLORY_TYPOW = {
    "park": "lightgreen", "forest": "darkgreen", "meadow": "#b5cc3a", "water": "deepskyblue",
    "road": "gray", "house": "#d9c2a3", "block": "#b0b0b0", "highrise": "#8e8e8e",
    "skyscraper": "#606060", "industrial": "dimgray", "plaza": "#c9b28a",
}

# Gdy obiekty różnych typów nakładają się, obszar wspólny dostaje typ
# wcześniejszy na tej liście. Wąskie, wyraźne obiekty (woda, drogi, place)
# idą przed szerokimi poligonami zagospodarowania, zabudowa przed zielenią.
KOLEJNOSC_NAKLADANIA = [
    "water", "road", "plaza", "skyscraper", "highrise",
    "block", "industrial", "house", "forest", "park", "meadow",
]

# Siatka symulatora: ROZMIAR_MIASTA i ROZMIAR_POLA_M w uhi/config.py.
LICZBA_OCZEK = 20                  # domyślny bok siatki
ROZMIARY_SIATKI = [20, 40, 60, 100]     # ROZMIARY_MIASTA: 2, 4, 6 i 10 km
BOK_OCZKA_M = 100.0

# Urban Atlas 2018 (Copernicus), pole code_2018 -> typ terenu.
# Pola, łąki i inne tereny z niską roślinnością -> meadow (LCZ D); sady,
# uprawy trwałe i mieszane oraz mokradła -> park (LCZ B). Oba typy mają ten sam
# modyfikator (0°C względem LCZ D).
# Kody bez przypisania trafiają do „bez klasy”.
URBAN_ATLAS_2018 = {
    "11100": "block",       # zabudowa ciągła (>80% uszczelnienia)
    "11210": "block",       # zabudowa nieciągła gęsta (50–80%)
    "11220": "house",       # zabudowa nieciągła średnia (30–50%)
    "11230": "house",       # zabudowa nieciągła luźna (10–30%)
    "11240": "house",       # zabudowa nieciągła bardzo luźna (<10%)
    "11300": "house",       # zabudowa rozproszona
    "12100": "industrial",  # przemysł, handel, usługi publiczne
    "12210": "road",        # drogi szybkiego ruchu
    "12220": "road",        # inne drogi
    "12230": "road",        # koleje
    "12300": "industrial",  # porty
    "12400": "plaza",       # lotniska
    "13300": "plaza",       # place budowy
    "13400": "park",        # tereny nieużytkowane
    "14100": "park",        # zieleń miejska
    "14200": "park",        # tereny sportowe i rekreacyjne
    "21000": "meadow",      # grunty orne
    "22000": "park",        # uprawy trwałe
    "23000": "meadow",      # łąki i pastwiska
    "24000": "park",        # uprawy mieszane
    "25000": "park",        # sady
    "31000": "forest",      # lasy
    "32000": "meadow",      # roślinność zielna
    "33000": "meadow",      # tereny otwarte z małą roślinnością
    "40000": "park",        # mokradła
    "50000": "water",       # wody
}


def tekst_przypisania(przypisanie):
    """{'11100': 'block'} -> '11100=block, ...' (do pola tekstowego algorytmu)."""
    return ", ".join(f"{kod}={typ}" for kod, typ in przypisanie.items())


def parsuj_przypisanie(tekst):
    """'11100=block, 50000=water' -> ({'11100': 'block', ...}, [błędy])."""
    wynik = {}
    bledy = []

    for czesc in tekst.replace(";", ",").replace("\n", ",").split(","):
        czesc = czesc.strip()

        if not czesc:
            continue

        kod, znak, typ = czesc.partition("=")
        kod, typ = kod.strip(), typ.strip()

        if not znak or not kod or typ not in ID_TYPOW:
            bledy.append(czesc)
        else:
            wynik[kod] = typ

    return wynik, bledy


# Skala ΔT jak SKALA_DELTA_T w javaScript/config.js: (górna granica °C, kolor).
SKALA_DELTA_T = [
    (-1.5, "#1e3a8a"),
    (-1.0, "#2563eb"),
    (-0.5, "#60a5fa"),
    (-0.1, "#bfdbfe"),
    (0.1, "#e2e8f0"),
    (0.5, "#fecaca"),
    (1.0, "#f87171"),
    (1.5, "#dc2626"),
    (None, "#7f1d1d"),
]

# Dzień i noc: te same kolory, dwa razy szersze przedziały (SKALA_DELTA_T_DOBA na stronie).
SKALA_DELTA_T_DOBA = [(None if gorna is None else gorna * 2, kolor) for gorna, kolor in SKALA_DELTA_T]
