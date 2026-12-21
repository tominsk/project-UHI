"""Typy terenu i dzielnic oraz operacje na pokryciu.

Każdy typ terenu opisuje się wyłącznie danymi:

  lcz               — klasa Local Climate Zone (Stewart i Oke 2012), KLASY_LCZ
  modyfikator       — {lato, zima}: o ile średnia dobowa temperatura powietrza
                      w tej klasie jest wyższa niż w LCZ D (teren otwarty, niska
                      roślinność), °C, średnio dla VI–VIII i XII–II
  zrodloModyfikatora — "pomiar: ..." albo "szacunek: ..." ze źródłem
  amplituda         — {lato, zima}: o ile różnica między dniem (maksimum) a nocą
                      (minimum) jest większa niż w LCZ D, °C; w dzień kontrast
                      względem LCZ D = modyfikator + amplituda/2, w nocy
                      modyfikator − amplituda/2
  zrodloAmplitudy   — jak zrodloModyfikatora
  tylkoPokrycie     — (opcjonalne) True = typ występuje jako część pokrycia pola,
                      ale nie da się go wybrać jako typu całego pola
  zabudowa          — czy pole liczy się do „średniej wysokości zabudowy”
  pojemnoscCieplna  — bezwładność pola, umowna, bez jednostek; jednakowa dla
                      terenów lądowych (1,2 — jak teren podmiejski), większa
                      tylko dla wody (2,5)
  przepuszczalnoscWiatru, albedo — zarezerwowane na v0.3 (dziś nieużywane);
                      albedo dachów, nawierzchni i elewacji: materialy.py
"""

import math

TYPY_TERENU = [
    {
        "id": "park",
        "ikona": "🌳",
        "nazwa": { "pl": "Park", "en": "Park" },
        "kolor": "lightgreen",
        "lcz": "B",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": 0, "zima": 0 },
        "zrodloModyfikatora": "szacunek: klasa naturalna jak LCZ D; ochłodzenie względem zabudowy wynika z różnicy wartości (park ok. 0,94°C chłodniejszy od zabudowy w dzień: Bowler i in. 2010)",
        "amplituda": { "lato": -0.6, "zima": 0 },
        "zrodloAmplitudy": "szacunek: korony drzew zacieniają w dzień i osłaniają w nocy, słabiej niż w lesie",
        "zabudowa": False,
        "minWysokosc": 0,
        "maxWysokosc": 0,
        "przepuszczalnoscWiatru": 1.0,
        "albedo": 0.25,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "forest",
        "ikona": "🌲",
        "nazwa": { "pl": "Las", "en": "Forest" },
        "kolor": "darkgreen",
        "lcz": "A",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": -0.5, "zima": 0 },
        "zrodloModyfikatora": "szacunek: pod drzewami ok. 0,8°C chłodniej w dzień, nocą cieplej (Knight i in. 2021) — średnia dobowa lekko poniżej LCZ D latem",
        "amplituda": { "lato": -0.6, "zima": 0 },
        "zrodloAmplitudy": "szacunek: pod drzewami ok. 0,8°C chłodniej w dzień (Knight i in. 2021); przy średniej −0,5°C daje to noc −0,2°C",
        "zabudowa": False,
        "minWysokosc": 8,
        "maxWysokosc": 20,
        "przepuszczalnoscWiatru": 0.6,
        "albedo": 0.15,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "meadow",
        "ikona": "🌼",
        "nazwa": { "pl": "Łąka", "en": "Meadow" },
        "kolor": "#b5cc3a",
        "lcz": "D",
        # °C względem LCZ D; łąka to sama klasa odniesienia, więc z definicji 0
        "modyfikator": { "lato": 0, "zima": 0 },
        "zrodloModyfikatora": "szacunek: niska roślinność to klasa odniesienia LCZ D (Stewart i Oke 2012), więc różnica wynosi z definicji 0",
        "amplituda": { "lato": 0, "zima": 0 },
        "zrodloAmplitudy": "definicja: klasa odniesienia LCZ D",
        "zabudowa": False,
        "minWysokosc": 0,
        "maxWysokosc": 0,
        "przepuszczalnoscWiatru": 1.0,
        "albedo": 0.25,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "water",
        "ikona": "🌊",
        "nazwa": { "pl": "Woda", "en": "Water" },
        "kolor": "deepskyblue",
        "lcz": "G",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": -1.0, "zima": 0.5 },
        "zrodloModyfikatora": "szacunek: woda chłodzi w ciepłych miesiącach (ok. 2,5 K w dzień: Völker i in. 2013), nocą i jesienią ogrzewa (Theeuwes i in. 2013) — średnia dobowa: chłodniej latem, cieplej zimą",
        "amplituda": { "lato": -3.0, "zima": -0.5 },
        "zrodloAmplitudy": "szacunek: w dzień ok. 2,5 K chłodniej (Völker i in. 2013), nocą cieplej (Theeuwes i in. 2013)",
        "zabudowa": False,
        "minWysokosc": 0,
        "maxWysokosc": 0,
        "przepuszczalnoscWiatru": 1.0,
        "albedo": 0.08,
        "pojemnoscCieplna": 2.5    # woda magazynuje ciepło przez wiele dni (umowne, do kalibracji)
    },
    {
        "id": "road",
        # Pole ma 100 x 100 m, a ulica zwykle 10–30 m szerokości. Całe pole drogi
        # może przyjść tylko z QGIS (duży parking, węzeł), ze starego zapisu
        # albo z ręcznie wpisanego pokrycia.
        "tylkoPokrycie": True,
        "ikona": "🛣️",
        "nazwa": { "pl": "Droga", "en": "Road" },
        "kolor": "gray",
        "lcz": "E",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": 0.6, "zima": 0.3 },
        "zrodloModyfikatora": "szacunek: brak pomiarów temperatury powietrza dla LCZ E; powierzchnia nieprzepuszczalna bez zabudowy — przyjęto jak LCZ 6",
        "amplituda": { "lato": -0.6, "zima": -0.3 },
        "zrodloAmplitudy": "szacunek: utwardzona, odkryta powierzchnia — nocą cieplej, w dzień też trochę cieplej",
        "zabudowa": False,
        "minWysokosc": 0,
        "maxWysokosc": 0,
        "przepuszczalnoscWiatru": 1.0,
        "albedo": 0.08,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "house",
        "ikona": "🏠",
        "nazwa": { "pl": "Dom jednorodzinny", "en": "House" },
        "kolor": "#d9c2a3",
        "lcz": "6",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; pomiar
        "modyfikator": { "lato": 0.6, "zima": 0.3 },
        "zrodloModyfikatora": "pomiar: LCZ 6 (zabudowa otwarta niska): Skarbit i in. 2017, Szeged, średnie lata i zimy 2014–2015",
        "amplituda": { "lato": -1.2, "zima": -0.6 },
        "zrodloAmplitudy": "szacunek: −2 · modyfikator, czyli cały kontrast w nocy, a w dzień 0 (Szeged: maksima bez wyraźnych różnic między klasami, Skarbit i in. 2017)",
        "zabudowa": True,
        "minWysokosc": 3,
        "maxWysokosc": 10,
        "przepuszczalnoscWiatru": 0.8,
        "albedo": 0.25,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "block",
        "ikona": "🏢",
        "nazwa": { "pl": "Zabudowa średnia", "en": "Mid-rise building" },
        "kolor": "#b0b0b0",
        "lcz": "2",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; pomiar
        "modyfikator": { "lato": 1.1, "zima": 0.7 },
        "zrodloModyfikatora": "pomiar: LCZ 2 (zabudowa zwarta średniej wysokości): Skarbit i in. 2017, Szeged",
        "amplituda": { "lato": -2.2, "zima": -1.4 },
        "zrodloAmplitudy": "szacunek: −2 · modyfikator, czyli cały kontrast w nocy, a w dzień 0 (Szeged: maksima bez wyraźnych różnic między klasami, Skarbit i in. 2017)",
        "zabudowa": True,
        "minWysokosc": 10,
        "maxWysokosc": 25,
        "przepuszczalnoscWiatru": 0.6,
        "albedo": 0.18,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "highrise",
        "ikona": "🏙️",
        "nazwa": { "pl": "Zabudowa wysoka", "en": "High-rise" },
        "kolor": "#8e8e8e",
        "lcz": "4",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": 0.8, "zima": 0.7 },
        "zrodloModyfikatora": "szacunek: brak pomiarów dla LCZ 4; podobny udział zieleni jak LCZ 5 — przyjęto LCZ 5 (Skarbit i in. 2017)",
        "amplituda": { "lato": -1.6, "zima": -1.4 },
        "zrodloAmplitudy": "szacunek: −2 · modyfikator, czyli cały kontrast w nocy, a w dzień 0 (Szeged: maksima bez wyraźnych różnic między klasami, Skarbit i in. 2017)",
        "zabudowa": True,
        "minWysokosc": 40,
        "maxWysokosc": 100,
        "przepuszczalnoscWiatru": 0.4,
        "albedo": 0.15,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "skyscraper",
        "ikona": "🌆",
        "nazwa": { "pl": "Wieżowiec", "en": "Skyscraper" },
        "kolor": "#606060",
        "lcz": "1",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": 1.1, "zima": 0.7 },
        "zrodloModyfikatora": "szacunek: brak pomiarów dla LCZ 1; LCZ 1 i 2 należą do najcieplejszych (Stewart i Oke 2012) — przyjęto LCZ 2 (Skarbit i in. 2017)",
        "amplituda": { "lato": -2.2, "zima": -1.4 },
        "zrodloAmplitudy": "szacunek: −2 · modyfikator, czyli cały kontrast w nocy, a w dzień 0 (Szeged: maksima bez wyraźnych różnic między klasami, Skarbit i in. 2017)",
        "zabudowa": True,
        "minWysokosc": 100,
        "maxWysokosc": 200,
        "przepuszczalnoscWiatru": 0.25,
        "albedo": 0.12,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "industrial",
        "ikona": "🏭",
        "nazwa": { "pl": "Obszar przemysłowy", "en": "Industrial Area" },
        "kolor": "dimgray",
        "lcz": "8",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; pomiar
        "modyfikator": { "lato": 0.4, "zima": 0.3 },
        "zrodloModyfikatora": "pomiar: LCZ 8 (duże budynki niskie, hale): Skarbit i in. 2017, Szeged",
        "amplituda": { "lato": -0.8, "zima": -0.6 },
        "zrodloAmplitudy": "szacunek: −2 · modyfikator, czyli cały kontrast w nocy, a w dzień 0 (Szeged: maksima bez wyraźnych różnic między klasami, Skarbit i in. 2017)",
        "zabudowa": True,
        "minWysokosc": 5,
        "maxWysokosc": 15,
        "przepuszczalnoscWiatru": 0.7,
        "albedo": 0.10,
        "pojemnoscCieplna": 1.2
    },
    {
        "id": "plaza",
        "ikona": "🏛️",
        "nazwa": { "pl": "Plac miejski", "en": "City Plaza" },
        "kolor": "#c9b28a",
        "lcz": "E",
        # °C względem LCZ D, średnia dobowa temperatura powietrza; szacunek
        "modyfikator": { "lato": 0.6, "zima": 0.3 },
        "zrodloModyfikatora": "szacunek: brak pomiarów temperatury powietrza dla LCZ E; utwardzony plac bez zabudowy — przyjęto jak drogę (LCZ 6)",
        "amplituda": { "lato": -0.6, "zima": -0.3 },
        "zrodloAmplitudy": "szacunek: jak droga",
        "zabudowa": False,
        "minWysokosc": 0,
        "maxWysokosc": 0,
        "przepuszczalnoscWiatru": 1.0,
        "albedo": 0.15,
        "pojemnoscCieplna": 1.2
    }
]

# --- Klasy Local Climate Zones używane w modelu --------------------------------
# Zakresy parametrów wg Stewart i Oke (2012), za tabelą 1 w Demuzere i in.
# (2019, PLoS ONE 14: e0214474): udział powierzchni zabudowanej (λB),
# nieprzepuszczalnej (λI) i przepuszczalnej (λV) w %, wysokość elementów
# szorstkości H w m, wskaźnik widoku nieba SVF. Służą do opisu i do
# klasyfikacji pól z danych GIS (v0.2); temperatura zależy od "modyfikator".

KLASY_LCZ = {
    "1": { "nazwa": "Zwarta zabudowa wysoka",   "lambdaB": "40–60", "lambdaI": "40–60", "lambdaV": "<10",   "H": ">25",   "SVF": "0,2–0,4" },
    "2": { "nazwa": "Zwarta zabudowa średnia",  "lambdaB": "40–70", "lambdaI": "30–50", "lambdaV": "<20",   "H": "10–25", "SVF": "0,3–0,6" },
    "4": { "nazwa": "Otwarta zabudowa wysoka",  "lambdaB": "20–40", "lambdaI": "30–40", "lambdaV": "30–40", "H": ">25",   "SVF": "0,5–0,7" },
    "6": { "nazwa": "Otwarta zabudowa niska",   "lambdaB": "20–40", "lambdaI": "20–50", "lambdaV": "30–60", "H": "3–10",  "SVF": "0,6–0,9" },
    "8": { "nazwa": "Duże budynki niskie",      "lambdaB": "30–50", "lambdaI": "40–50", "lambdaV": "<20",   "H": "3–10",  "SVF": ">0,7" },
    "A": { "nazwa": "Gęste drzewa",             "lambdaB": "<10",   "lambdaI": "<10",   "lambdaV": ">90",   "H": "3–30",  "SVF": "<0,4" },
    "B": { "nazwa": "Rozproszone drzewa",       "lambdaB": "<10",   "lambdaI": "<10",   "lambdaV": ">90",   "H": "3–15",  "SVF": "0,5–0,8" },
    "D": { "nazwa": "Niska roślinność",         "lambdaB": "<10",   "lambdaI": "<10",   "lambdaV": ">90",   "H": "<1",    "SVF": ">0,9" },
    "E": { "nazwa": "Skała / powierzchnia utwardzona", "lambdaB": "<10", "lambdaI": ">90", "lambdaV": "<10", "H": "<0,25", "SVF": ">0,9" },
    "G": { "nazwa": "Woda",                     "lambdaB": "<10",   "lambdaI": "<10",   "lambdaV": ">90",   "H": "—",     "SVF": ">0,9" }
}

# Dzielnice — na razie etykieta pola (bez wpływu na temperaturę).
TYPY_DZIELNIC = ["cityCenter", "residential", "industrial", "green", "business"]

# Rodzaj powierzchni każdego typu terenu — do struktury powierzchni w statystykach
# dzielnic (zieleń / woda / powierzchnie uszczelnione, razem 100%).
# Uproszczenie: dom jednorodzinny liczy się jako uszczelniony (zieleń przy domu
# trzeba oddać pokryciem, np. park 20%).
# Nowy typ terenu: dopisz tu wpis (bez wpisu liczy się jako uszczelniony).
RODZAJE_POWIERZCHNI = ["zielen", "woda", "uszczelniona"]

POWIERZCHNIA_TERENU = {
    "park": "zielen",
    "forest": "zielen",
    "meadow": "zielen",
    "water": "woda",
    "road": "uszczelniona",
    "house": "uszczelniona",
    "block": "uszczelniona",
    "highrise": "uszczelniona",
    "skyscraper": "uszczelniona",
    "industrial": "uszczelniona",
    "plaza": "uszczelniona"
}

TERENY_PO_ID = {teren["id"]: teren for teren in TYPY_TERENU}


def moze_byc_polem(teren):
    """Czy typ da się wybrać jako typ całego pola (generator, zmiana terenu)."""
    return not teren.get("tylkoPokrycie", False)


# Domyślne pokrycie nowo utworzonego pola danego typu (mieszane pokrycie).
# Typ bez szablonu (droga, plac, łąka) dostaje 100% samego siebie, a dom — losowy
# udział zabudowy (generuj_pokrycie).
SZABLONY_POKRYCIA = {
    "block": {"block": 70, "road": 20, "park": 10},
    "highrise": {"highrise": 70, "road": 15, "park": 10, "plaza": 5},
    "skyscraper": {"skyscraper": 70, "road": 15, "plaza": 15},
    "industrial": {"industrial": 80, "road": 20},
    "park": {"park": 90, "road": 10},
    "forest": {"forest": 95, "road": 5},
    "water": {"water": 100},
}


def generuj_pokrycie(typ, strumien):
    if typ == "house":
        dom = strumien.calkowita(70, 90)
        return {"house": dom, "road": 100 - dom}

    return dict(SZABLONY_POKRYCIA.get(typ) or {typ: 100})


def losuj_wysokosc(teren, strumien):
    return strumien.calkowita(teren["minWysokosc"], teren["maxWysokosc"])


def dominujacy_typ(pokrycie):
    """Id typu o największym udziale w pokryciu (przy remisie — pierwszy)."""
    return max(pokrycie, key=pokrycie.get)


# Modyfikator typu terenu w dniu roku d (°C względem LCZ D). Przebieg roczny
# jak tło klimatyczne (maksimum ok. 17 lipca):
#
#   M(d) = (lato + zima)/2 + A · cos(2π · (d − dzienMaksimum) / 365,25)
#   A    = (lato − zima)/2 / CZYNNIK_SREDNIEJ_PORY
#
# CZYNNIK_SREDNIEJ_PORY = średnia cosinusa w 92-dniowej porze wokół maksimum
# (≈ 0,90) — dzięki niemu średnia M z VI–VIII wynosi dokładnie "lato",
# a z XII–II dokładnie "zima", jak w danych pomiarowych.
CZYNNIK_SREDNIEJ_PORY = math.sin(math.pi * 92 / 365.25) / (math.pi * 92 / 365.25)


def cos_roczny(dzien_roku, dzien_maksimum):
    """Przebieg roczny: 1 w dniu maksimum tła, −1 pół roku później."""
    return math.cos(2 * math.pi * (dzien_roku - dzien_maksimum) / 365.25)


def wartosc_sezonowa(lato, zima, dzien_roku, dzien_maksimum):
    amplituda = (lato - zima) / 2 / CZYNNIK_SREDNIEJ_PORY
    return (lato + zima) / 2 + amplituda * cos_roczny(dzien_roku, dzien_maksimum)
