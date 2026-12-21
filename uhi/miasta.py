"""Gotowe scenariusze miast.

Każdy scenariusz to schematyczny plan typowego układu miejskiego: środek
20 x 20 pól (2 x 2 km, "plan" niżej) i otoczenie do 100 x 100 pól (otoczenia.py).
Mniejsza mapa to wycinek największej, więc wszystkie rozmiary zawierają to
samo miasto (zwykle w środku; polozenie_planu niżej). To NIE są mapy konkretnych miast: rzeczywisty fragment
miasta wczytuje się z QGIS (importer.py, docs/import-qgis.md).

Nowy scenariusz = jeden wpis w GOTOWE_MIASTA (poprawność pilnuje
tests/python/test_miasto.py):

  id         — używane w scenariuszach: "miasto": { "gotowe": id }
  nazwa, opis — { pl, en }
  plan       — 20 napisów po 20 znaków, wiersz 0 = północ; LEGENDA_PLANU
               albo "R" = pole, przez które biegnie ulica (niżej)
  pokrycia   — (opcjonalne) { typ: { id: % } } zamiast domyślnego pokrycia typu;
               typ musi w nim zostać dominujący
  ulica      — (opcjonalne) pokrycie pasa ulicy, domyślnie sama droga
  wysokosci  — (opcjonalne) { typ: [min, max] } w metrach zamiast zakresu typu
  materialy  — (opcjonalne) { typ: { dach, nawierzchnia, elewacja } } (materialy.py)
  dzielnice  — [{ typ, nazwa: { pl, en }, obszary: [[w0, w1, k0, k1], ...] }]:
               prostokąty (włącznie); przy nakładaniu wygrywa późniejsza dzielnica;
               bez dzielnicy może zostać tylko woda (np. morze)

Ulica nie jest osobnym polem: pole ma 100 m, a główna ulica ok. 20 m. Pole "R"
dostaje typ najczęstszy wśród sąsiadów, a pas ulicy zabiera mu SZEROKOSC_ULICY
procent powierzchni. Ulica przecinająca rzekę to po prostu most.

Wszystkie scenariusze mają to samo domyślne ziarno, datę startową i falę
upałów, więc mają identyczną pogodę — wyniki różnych miast można
porównywać wprost.
"""

from .bledy import BladModelu
from .config import WZORCE_ANOMALII
from .losowanie import MIASTO, Strumien
from .otoczenia import BOK_OTOCZENIA, BOK_RYSUNKU, OTOCZENIA, narysuj

LEGENDA_PLANU = {
    "P": "park",
    "F": "forest",
    "L": "meadow",
    "W": "water",
    "D": "house",
    "B": "block",
    "H": "highrise",
    "S": "skyscraper",
    "I": "industrial",
    "Z": "plaza"
}

ULICA = "R"             # znak w planie, który nie jest typem terenu
SZEROKOSC_ULICY = 20    # % pola (pole ma 100 m, więc tyle samo metrów)

START_GOTOWYCH_MIAST = {
    "ziarno": 2026,
    "dataStartowa": "2026-07-01",
    # Wzorzec „Fala upałów” (config.py) po tygodniu zwykłej pogody.
    "anomalie": [{ "start": "2026-07-08", **WZORCE_ANOMALII["heatWave"] }]
}

GOTOWE_MIASTA = [
    {
        "id": "stareMiasto",
        "ikona": "🏰",
        "nazwa": { "pl": "Stare miasto nad rzeką", "en": "Old town by a river" },
        "opis": {
            "pl": "Zwarte śródmieście z rynkiem, otoczone pierścieniem plant, rzeka z łąkami na brzegach i domy na obrzeżach. Dachy z dachówki. Pokazuje, jak zieleń i woda chłodzą gęste centrum.",
            "en": "A compact centre with a market square, surrounded by a ring of parks, a river with meadows on its banks and houses on the outskirts. Tiled roofs. Shows how greenery and water cool a dense centre."
        },
        "plan": [
            "DDDRDDDDDDDDLWWWLLDD",
            "DPDRDDDDDDDDLWWWLDDD",
            "DDDRDDBBBBBBPWWWLDDD",
            "DDDRBBBBBBBBBPWWWLDD",
            "DDBRBPPPPPPPBPWWWLDD",
            "DDBRPPBBBBBPPPWWWLDD",
            "DBBRPBBBBBBBPPWWWLDD",
            "BBBRPBBBBBBBPPWWWPBB",
            "BBBRPBBBZZBBPPWWWPBB",
            "RRRRRRRRZZRRRRRRRRRR",
            "BBBRPBBBZZBBPPWWWPBB",
            "BBBRPBBBBBBBPPWWWPBD",
            "DBBRPBBBBBBBPPWWWLDD",
            "DDBRPPBBBBBPPPWWWLDD",
            "DDBRBPPPPPPPBPWWWLDD",
            "DDDRBBBBBBBBBPWWWLDD",
            "DDDRDDBBBBBBPWWWLDDD",
            "DPDRDDDDDDDDLWWWLDDD",
            "DDDRDDDDDDDLWWWLLFFF",
            "DDDRDDDDDDLWWWLLFFFF"
        ],
        "materialy": { "block": { "dach": "tileRoof" }, "house": { "dach": "tileRoof" } },
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Przedmieście zachodnie", "en": "Western suburb" }, "obszary": [[0, 19, 0, 11]] },
            { "typ": "green", "nazwa": { "pl": "Dolina rzeki", "en": "River valley" }, "obszary": [[0, 19, 12, 17]] },
            { "typ": "residential", "nazwa": { "pl": "Zarzecze", "en": "Across the river" }, "obszary": [[0, 19, 18, 19]] },
            { "typ": "green", "nazwa": { "pl": "Planty", "en": "Park ring" }, "obszary": [[4, 14, 4, 12]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Stare Miasto", "en": "Old Town" }, "obszary": [[6, 12, 5, 11]] }
        ]
    },
    {
        "id": "blokowisko",
        "ikona": "🏢",
        "nazwa": { "pl": "Osiedle z wielkiej płyty", "en": "Panel-block housing estate" },
        "opis": {
            "pl": "Bloki 11-piętrowe rozstawione wśród zieleni, niższe bloki przy centrum handlowym, park ze stawem i pas domów na północy. Przykład wysokiej, ale luźnej zabudowy.",
            "en": "Eleven-storey blocks spread among greenery, lower blocks near a shopping centre, a park with a pond and a strip of houses in the north. An example of tall but open development."
        },
        "plan": [
            "DDDDDDDDDRDDDDDDDDDD",
            "DDPDDDDDDRDDDDDPDDDD",
            "HPHPHPHPHRPHPHPHPHPH",
            "PHPHPHPHPRHPHPHPHPHP",
            "HPHPBBPHPRPHPBBPHPHP",
            "PHPHBBHPHRHPHBBHPHPH",
            "HPHPPPPHPRPHPPPPHPHP",
            "PHPHPHPHPRHPHPHPHPHP",
            "RRRRRRRRRRRRRRRRRRRR",
            "BPBPBPBPBRZZIIPBPBPB",
            "PBPBPBPBPRZZIIPPBPBP",
            "BPBPBPBPBRZZZZPBPBPB",
            "PBPBPBPBPRPBPBPBPBPB",
            "HPHPHPHPHRPPPPPPPHPH",
            "PHPHPHPHPRPFFFFFLLHP",
            "HPHPBBPHPRPFWWWFPHPH",
            "PHPHBBHPHRPFWWWFLLHP",
            "HPHPPPPHPRPFFFFFPHPH",
            "PHPHPHPHPRLLLLLLLLHP",
            "HPHPHPHPHRPHPHPHPHPH"
        ],
        # 11 kondygnacji ok. 33 m, 5 kondygnacji ok. 15 m
        "wysokosci": { "highrise": [32, 36], "block": [14, 16] },
        "materialy": { "highrise": { "dach": "darkRoof" }, "block": { "dach": "darkRoof" } },
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Domy północne", "en": "Northern houses" }, "obszary": [[0, 1, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Osiedle Północ", "en": "North Estate" }, "obszary": [[2, 7, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Osiedle Środkowe", "en": "Middle Estate" }, "obszary": [[8, 12, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Osiedle Południe", "en": "South Estate" }, "obszary": [[13, 19, 0, 19]] },
            { "typ": "business", "nazwa": { "pl": "Centrum handlowe", "en": "Shopping centre" }, "obszary": [[9, 11, 10, 13]] },
            { "typ": "green", "nazwa": { "pl": "Park ze stawem", "en": "Pond park" }, "obszary": [[13, 18, 10, 16]] }
        ]
    },
    {
        "id": "centrumBiznesowe",
        "ikona": "🌆",
        "nazwa": { "pl": "Centrum biznesowe", "en": "Business district" },
        "opis": {
            "pl": "Wieżowce i zabudowa wysoka wokół placu ze skwerem, dalej zwarte kamienice i pojedyncze parki. Najwyższa zabudowa ze wszystkich scenariuszy.",
            "en": "Skyscrapers and high-rises around a plaza with a small green, then compact mid-rise blocks and a few parks. The tallest development of all scenarios."
        },
        "plan": [
            "BBBBBBRBBBBBBRBBBPLL",
            "BBBBBBRBBBBBBRBBBPPL",
            "BBBBBBRBBBBBBRBBBBPP",
            "BBHHBHRHSSSHBRHBHBBB",
            "BBHSSHRSSSSSHRSSHHBB",
            "RRRRRRRRRRRRRRRRRRRR",
            "BHHSSSRSSSSSSRSSSHBB",
            "BHSSSSRZZZZZSRSSSHHB",
            "BHSSSSRZPPPZSRSSSHHB",
            "BHSSSSRZPPPZSRSSSHHB",
            "BHHSSSRZZZZZSRSSSHBB",
            "BBHSSHRSSSSSHRSSHHBB",
            "BBHHBHRHSSSHBRHBHBBB",
            "RRRRRRRRRRRRRRRRRRRR",
            "BBBBBBRBBBBBBRBBBBBB",
            "PPBBBBRBBBBBBRBBBBBD",
            "PPPBBBRBBBBBBRBBBBDD",
            "LLLBBBRBBDDBBRBBDDDD",
            "LLBBDDRDDDDDDRDDDDDD",
            "BBDDDDRDDDDDDRDDDDDD"
        ],
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Śródmieście Północ", "en": "Downtown North" }, "obszary": [[0, 12, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Śródmieście Południe", "en": "Downtown South" }, "obszary": [[13, 19, 0, 19]] },
            { "typ": "green", "nazwa": { "pl": "Park Zachodni", "en": "West Park" }, "obszary": [[15, 18, 0, 2]] },
            { "typ": "green", "nazwa": { "pl": "Park Wschodni", "en": "East Park" }, "obszary": [[0, 2, 17, 19]] },
            { "typ": "business", "nazwa": { "pl": "City", "en": "The City" }, "obszary": [[3, 12, 1, 18]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Plac Centralny", "en": "Central Plaza" }, "obszary": [[7, 10, 7, 11]] }
        ]
    },
    {
        "id": "miastoPrzemyslowe",
        "ikona": "🏭",
        "nazwa": { "pl": "Miasto przemysłowe", "en": "Industrial city" },
        "opis": {
            "pl": "Duża strefa hal z ciemnymi dachami i asfaltem, oddzielona od mieszkań kanałem, pasem lasu i łąkami. Do sprawdzania, jak działa zieleń izolacyjna i jasne dachy hal.",
            "en": "A large zone of halls with dark roofs and asphalt, separated from housing by a canal, a forest belt and meadows. Use it to test buffer greenery and bright hall roofs."
        },
        "plan": [
            "FFFFIIIIIIIRIIIIIIII",
            "DFFFIIIIIIIRIIIIIIII",
            "DDFFIIIIIIIRIIIIIIII",
            "DDFFIIIIIIIRIIIIIIII",
            "DDDFFIIIIIIRIIIIIIII",
            "DDDFFIIIIIIRIIIIIIII",
            "RRRRRRRRRRRRRRRRRRRR",
            "DDDLFFIIIIIRIIIIIIII",
            "DDDLLFFIIIIRIIIIIIII",
            "DDDDLLFFIIIRIIIIIIII",
            "WWWWWWWWWWWRWWWWWWWW",
            "BBBBLLLFFLLRLFFIIIII",
            "BBBBBBPPPBBRBLFFIIII",
            "BBBBBBBBBBBRBBLFFIII",
            "BBBZZBBBBBBRBBBLFFII",
            "BBBZZBBBBBBRBBBBLFFI",
            "RRRRRRRRRRRRRRRRRRRR",
            "DDBBBBBBBDDRDDBBBLFF",
            "DDDDBBBDDDDRDDDDDLLF",
            "DDDDDDDDDDDRDDDDDDLL"
        ],
        "materialy": { "industrial": { "dach": "darkRoof", "nawierzchnia": "asphalt" } },
        "dzielnice": [
            { "typ": "industrial", "nazwa": { "pl": "Strefa Północna", "en": "Northern Zone" }, "obszary": [[0, 9, 4, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Kolonia robotnicza", "en": "Workers' colony" }, "obszary": [[0, 9, 0, 3]] },
            { "typ": "green", "nazwa": { "pl": "Kanał i pas zieleni", "en": "Canal and green belt" }, "obszary": [[10, 11, 0, 19]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Śródmieście", "en": "Downtown" }, "obszary": [[12, 16, 0, 14]] },
            { "typ": "industrial", "nazwa": { "pl": "Strefa Wschodnia", "en": "Eastern Zone" }, "obszary": [[12, 16, 15, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Osiedle Południowe", "en": "Southern Estate" }, "obszary": [[17, 19, 0, 19]] }
        ]
    },
    {
        "id": "miastoOgrod",
        "ikona": "🏡",
        "nazwa": { "pl": "Miasto-ogród", "en": "Garden city" },
        "opis": {
            "pl": "Domy z dużymi ogrodami, małe centrum z rynkiem, skwery, staw i otulina lasu. Najmniej uszczelnione miasto — dobry punkt odniesienia dla gęstej zabudowy.",
            "en": "Houses with large gardens, a small centre with a square, pocket parks, a pond and a surrounding forest. The least sealed city: a good reference for dense development."
        },
        "plan": [
            "FFFFFFFFFFRFFFFFFFFF",
            "FFDDDDDDDDRDDDDDDDFF",
            "FDDDDPDDDDRDDDPDDDDF",
            "FDDDDPDDDDRDDDPDDDDF",
            "FDDPPPPDDDRDDPPPPDDF",
            "FDDDDPDDDDRDDDPDDDDF",
            "FDDDDPDDDDRDDDPDDDDF",
            "FDDDDDDDPPRPPDDDDDDF",
            "FDDDDDDPBBRBBPDDDDDF",
            "RRRRRRRRBZZZBRRRRRRR",
            "FDDDDDDPBZZZBPDDDDDF",
            "FDDDDDDPBBRBBPDDDDDF",
            "FDDDDDDDPPRPPDDDDDDF",
            "FDDDDPDDDDRDDDDDDDDF",
            "FDDDDPDDDDRDDLWWLDDF",
            "FDDPPPPDDDRDDWWWWDDF",
            "FDDDDPDDDDRDDWWWLDDF",
            "FDDDDPDDDDRDDDLLDDDF",
            "FFDDDDDDDDRDDDDDDDFF",
            "FFFFFFFFFFRFFFFFFFFF"
        ],
        # Duże działki: połowa pola to dom z podjazdem, reszta to ogród i ulica.
        "pokrycia": { "house": { "house": 50, "park": 40, "road": 10 } },
        "materialy": { "block": { "dach": "tileRoof" }, "house": { "dach": "tileRoof" } },
        "dzielnice": [
            { "typ": "green", "nazwa": { "pl": "Otulina leśna", "en": "Forest belt" }, "obszary": [[0, 19, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Ogrody Północno-Zachodnie", "en": "North-West Gardens" }, "obszary": [[1, 8, 1, 10]] },
            { "typ": "residential", "nazwa": { "pl": "Ogrody Północno-Wschodnie", "en": "North-East Gardens" }, "obszary": [[1, 8, 11, 18]] },
            { "typ": "residential", "nazwa": { "pl": "Ogrody Południowo-Zachodnie", "en": "South-West Gardens" }, "obszary": [[9, 18, 1, 10]] },
            { "typ": "residential", "nazwa": { "pl": "Ogrody nad Stawem", "en": "Pond Gardens" }, "obszary": [[9, 18, 11, 18]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Rynek", "en": "Market Square" }, "obszary": [[7, 12, 7, 13]] }
        ]
    },
    {
        "id": "miastoNadmorskie",
        "ikona": "🌊",
        "nazwa": { "pl": "Miasto nadmorskie", "en": "Seaside city" },
        "opis": {
            "pl": "Morze na północy z prostą linią brzegową, promenada, zwarte centrum z hotelami, las i łąki nadmorskie, domy w głębi lądu. Pokazuje zasięg chłodzenia dużej wody latem i ocieplenia zimą.",
            "en": "The sea to the north with a straight coastline, a promenade, a compact centre with hotels, coastal forest and meadows, houses inland. Shows how far a large water body cools in summer and warms in winter."
        },
        "plan": [
            "WWWWWWWWWWWWWWWWWWWW",
            "WWWWWWWWWWWWWWWWWWWW",
            "WWWWWWWWWWWWWWWWWWWW",
            "WWWWWWWWWWWWWWWWWWWW",
            "WWWWWWWWWWWWWWWWWWWW",
            "FFFLZZZZZZZZZLLFFFFF",
            "FFFLPHBBZZBBHPLLFFFF",
            "DFFPBBBBZZBBBBBPLFFF",
            "DDPBBBBBRBBBBBBPPDDF",
            "DDPBBBBBRBBBBBBBPDDD",
            "DDDBBBBBRBBBBBBBDDDD",
            "RRRRRRRRRRRRRRRRRRRR",
            "DDDDBBBBRBBBBBDDDDDD",
            "DDDDDBBBRBBBBDDDPDDD",
            "DLLDDDDDRDDDDDDPPPDD",
            "DLLDDDDDRDDDDDDDPDDD",
            "DDDDDDDDRDDDDDDDDIII",
            "FFLDDDDDRDDDDDDDIIII",
            "FFFLDDDDRDDDDDDIIIII",
            "FFFFFLDDRDDDDFFFIIII"
        ],
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Osiedle w głębi lądu", "en": "Inland Estate" }, "obszary": [[11, 19, 0, 19]] },
            { "typ": "green", "nazwa": { "pl": "Las nadmorski", "en": "Coastal Forest" }, "obszary": [[5, 10, 13, 19], [5, 10, 0, 2]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Centrum i promenada", "en": "Centre and promenade" }, "obszary": [[5, 10, 3, 14]] },
            { "typ": "industrial", "nazwa": { "pl": "Strefa składowa", "en": "Warehouse Zone" }, "obszary": [[16, 19, 16, 19]] }
        ]
    },
    {
        "id": "maleMiasto",
        "ikona": "🏘️",
        "nazwa": { "pl": "Małe miasto", "en": "Small town" },
        "opis": {
            "pl": "Prawie same domy z ogrodami, rynek z kilkoma kamienicami, trzy bloki i mały zakład. Wokół łąki, lasy i wsie. Pokazuje, jak słaba jest wyspa ciepła w niskiej, luźnej zabudowie.",
            "en": "Almost only houses with gardens, a market square with a few taller townhouses, three apartment blocks and a small factory. Meadows, forests and villages around. Shows how weak the heat island is in low, open development."
        },
        "plan": [
            "LLLLDDDDDRDDDDDLLLLL",
            "LLDDDDDDDRDDDDDDDLLL",
            "LDDDDDDDDRDDDDDDDDLL",
            "LDDDPDDDDRDDDDDDDDDL",
            "DDDDDDDDDRDDDDPPDDDD",
            "DDDDDDDDDRDDDDPPDDDD",
            "DDDDDDDDDRDDDDDDDDDD",
            "DDDDDDDDBRBDDDDDDDDD",
            "DDPDDDDBZZBDDDDDDDDD",
            "DDDDDDDDZZBDDDDDDDDD",
            "RRRRRRRRRRRRRRRRRRRR",
            "DDDDDDDDBRDDDDDDDIID",
            "DDDPPDDDDRDDDDDDDIID",
            "DDDPPDDDDRDDDDDDDDDD",
            "DDDDDDDDDRDDDDDBBDDD",
            "LDDDDDDDDRDDDDDBDDDL",
            "LDDDDDDDDRDDDDDDDDLL",
            "LLDDDDDDDRDDDDDDDLLL",
            "LLLDDDDDDRDDDDDDLLLL",
            "LLLLLDDDDRDDDDLLLLLF"
        ],
        "pokrycia": { "house": { "house": 55, "park": 35, "road": 10 } },
        "wysokosci": { "house": [4, 9], "block": [11, 16] },
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Domy północne", "en": "Northern houses" }, "obszary": [[0, 9, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Domy południowe", "en": "Southern houses" }, "obszary": [[10, 19, 0, 19]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Rynek", "en": "Market Square" }, "obszary": [[7, 11, 7, 10]] },
            { "typ": "residential", "nazwa": { "pl": "Małe osiedle", "en": "Small estate" }, "obszary": [[14, 15, 15, 16]] },
            { "typ": "industrial", "nazwa": { "pl": "Zakład", "en": "Factory" }, "obszary": [[11, 12, 17, 18]] }
        ]
    },
    {
        "id": "betonowe",
        "ikona": "🧱",
        "nazwa": { "pl": "Betonowe śródmieście", "en": "Concrete downtown" },
        "opis": {
            "pl": "Zwarta zabudowa bez zieleni: wybetonowany plac, place parkingowe, ciemne dachy i asfalt. Wariant A pary — porównaj z „Zielone śródmieście”.",
            "en": "Dense development with no greenery: a paved square, parking lots, dark roofs and asphalt. Variant A of a pair: compare it with “Green downtown”."
        },
        "plan": [
            "DDBBBBRBBBBBBBRBBBDD",
            "DDBBBBRBBBBBBBRBBBBD",
            "DBBBBBRBBBBBBBRBBBBB",
            "BBBBZZRBBBZBBBRBBBBB",
            "BBBBZZRBBBZBBBRBBBBB",
            "RRRRRRRRRRRRRRRRRRRR",
            "BBBBBBRBBBBBBBRBBIIB",
            "BBBBBBRBZZZZZBRBBIIB",
            "BBBBBBRBZZZZZBRBBZZB",
            "BBZBBBRBZZZZZBRBBZZB",
            "BBZBBBRBZZZZZBRBBBBB",
            "BBBBBBRBZZZZZBRBBBBB",
            "BBBBBBRBBBBBBBRBBBBB",
            "RRRRRRRRRRRRRRRRRRRR",
            "BBBBBBRBBBBBBBRBZZBB",
            "BIIZBBRBBBBBBBRBZZBB",
            "BIIZBBRBBBZBBBRBBBBB",
            "BBBBBBRBBBZBBBRBBBBB",
            "DBBBBBRBBBBBBBRBBBBD",
            "DDBBBBRBBBBBBBRBBBDD"
        ],
        "pokrycia": {
            "block": { "block": 75, "road": 25 },
            "highrise": { "highrise": 75, "road": 25 },
            "house": { "house": 80, "road": 20 }
        },
        "materialy": {
            "house":      { "dach": "darkRoof", "nawierzchnia": "asphalt" },
            "block":      { "dach": "darkRoof", "nawierzchnia": "asphalt" },
            "highrise":   { "dach": "darkRoof", "nawierzchnia": "asphalt" },
            "industrial": { "dach": "darkRoof", "nawierzchnia": "asphalt" }
        },
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Kwartały północne", "en": "Northern blocks" }, "obszary": [[0, 4, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Kwartały zachodnie", "en": "Western blocks" }, "obszary": [[5, 13, 0, 6]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Plac Główny", "en": "Main Square" }, "obszary": [[5, 13, 7, 13]] },
            { "typ": "business", "nazwa": { "pl": "Kwartały handlowe", "en": "Retail blocks" }, "obszary": [[5, 13, 14, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Kwartały południowe", "en": "Southern blocks" }, "obszary": [[14, 19, 0, 19]] }
        ]
    },
    {
        "id": "zielone",
        "ikona": "🌿",
        "nazwa": { "pl": "Zielone śródmieście", "en": "Green downtown" },
        "opis": {
            "pl": "To samo śródmieście po przebudowie: te same budynki i ulice, ale place i parkingi zmienione w parki i łąkę kwietną, drzewa w kwartałach, białe i zielone dachy, jasna nawierzchnia placu. Wariant B pary z „Betonowe śródmieście”.",
            "en": "The same downtown after redevelopment: the same buildings and streets, but squares and parking lots turned into parks and a flower meadow, trees inside blocks, white and green roofs, a bright square. Variant B of the pair with “Concrete downtown”."
        },
        "plan": [
            "DDBBBBRBBBBBBBRBBBDD",
            "DDBBBBRBBBBBBBRBBBBD",
            "DBBBBBRBBBBBBBRBBBBB",
            "BBBBPPRBBBPBBBRBBBBB",
            "BBBBPPRBBBPBBBRBBBBB",
            "RRRRRRRRRRRRRRRRRRRR",
            "BBBBBBRBBBBBBBRBBIIB",
            "BBBBBBRBPPPPPBRBBIIB",
            "BBBBBBRBPZZZPBRBBPPB",
            "BBPBBBRBPZWZPBRBBPPB",
            "BBPBBBRBPZZZPBRBBBBB",
            "BBBBBBRBPPPPPBRBBBBB",
            "BBBBBBRBBBBBBBRBBBBB",
            "RRRRRRRRRRRRRRRRRRRR",
            "BBBBBBRBBBBBBBRBLLBB",
            "BIIPBBRBBBBBBBRBLLBB",
            "BIIPBBRBBBPBBBRBBBBB",
            "BBBBBBRBBBPBBBRBBBBB",
            "DBBBBBRBBBBBBBRBBBBD",
            "DDBBBBRBBBBBBBRBBBDD"
        ],
        # Zabudowa zajmuje tyle samo co w wariancie A; zieleń zabiera część ulic.
        "pokrycia": {
            "block": { "block": 75, "road": 10, "park": 15 },
            "highrise": { "highrise": 75, "road": 10, "park": 15 },
            "house": { "house": 80, "road": 5, "park": 15 }
        },
        "ulica": { "road": 80, "park": 20 },        # szpalery drzew
        "materialy": {
            "house":      { "dach": "tileRoof" },
            "block":      { "dach": "coolRoof" },
            "highrise":   { "dach": "coolRoof" },
            "industrial": { "dach": "greenRoof", "nawierzchnia": "grassPaver" },
            "plaza":      { "nawierzchnia": "coolPavement" }
        },
        "dzielnice": [
            { "typ": "residential", "nazwa": { "pl": "Kwartały północne", "en": "Northern blocks" }, "obszary": [[0, 4, 0, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Kwartały zachodnie", "en": "Western blocks" }, "obszary": [[5, 13, 0, 6]] },
            { "typ": "cityCenter", "nazwa": { "pl": "Plac Główny", "en": "Main Square" }, "obszary": [[5, 13, 7, 13]] },
            { "typ": "business", "nazwa": { "pl": "Kwartały handlowe", "en": "Retail blocks" }, "obszary": [[5, 13, 14, 19]] },
            { "typ": "residential", "nazwa": { "pl": "Kwartały południowe", "en": "Southern blocks" }, "obszary": [[14, 19, 0, 19]] }
        ]
    }
]


def _typ_pod_ulica(siatka, w, k, obszar):
    """Najczęstszy znak wśród sąsiadów, którzy nie są ulicą. Przy remisie
    decyduje kolejność: zachód, północ, wschód, południe, potem rogi.

    obszar to pola głównego rysunku otoczenia (60 x 60). Ulica na jego skraju
    pomija okolice dorysowane dla mapy 100 x 100, więc mniejsze mapy od nich nie zależą."""
    w_obszarze = (w, k) in obszar

    def znak(dw, dk):
        w_siatce = 0 <= w + dw < len(siatka) and 0 <= k + dk < len(siatka)
        po_tej_samej_stronie = ((w + dw, k + dk) in obszar) == w_obszarze
        return siatka[w + dw][k + dk] if w_siatce and po_tej_samej_stronie else ULICA

    kierunki = ((0, -1), (-1, 0), (0, 1), (1, 0), (-1, -1), (-1, 1), (1, 1), (1, -1))
    sasiedzi = [z for z in (znak(dw, dk) for dw, dk in kierunki) if z != ULICA]

    if not sasiedzi:
        raise ValueError(f"pole ({w}, {k}) jest otoczone samymi ulicami — duży parking to plac (Z)")

    return max(sasiedzi, key=sasiedzi.count)


def polozenie_planu(gotowe, rozmiar):
    """Wiersz i kolumna lewego górnego rogu planu 20 x 20 na mapie danego
    rozmiaru. Zwykle plan leży w środku; "wierszPlanu" w otoczeniu przesuwa go
    na mapie 60 x 60, a na innych proporcjonalnie do ich marginesu."""
    margines = rozmiar - len(gotowe["plan"])
    margines_rysunku = BOK_RYSUNKU - len(gotowe["plan"])
    wiersz = OTOCZENIA[gotowe["id"]].get("wierszPlanu", margines_rysunku // 2)
    return wiersz * margines // margines_rysunku, margines // 2


def _poczatek_wycinka(gotowe, rozmiar):
    """Wiersz i kolumna siatki 100 x 100, od których zaczyna się mniejsza mapa."""
    duza, mala = polozenie_planu(gotowe, BOK_OTOCZENIA), polozenie_planu(gotowe, rozmiar)
    return duza[0] - mala[0], duza[1] - mala[1]


def _pelny_plan(gotowe):
    """Siatka 100 x 100 ze znakami ulic: otoczenie i plan na swoim miejscu."""
    siatka = narysuj(OTOCZENIA[gotowe["id"]], *_poczatek_wycinka(gotowe, BOK_RYSUNKU))
    od_w, od_k = polozenie_planu(gotowe, BOK_OTOCZENIA)

    for w, wiersz in enumerate(gotowe["plan"]):
        siatka[od_w + w][od_k:od_k + len(wiersz)] = wiersz

    return siatka


def _wycinek(gotowe, siatka, rozmiar):
    od_w, od_k = _poczatek_wycinka(gotowe, rozmiar)
    return [wiersz[od_k:od_k + rozmiar] for wiersz in siatka[od_w:od_w + rozmiar]]


def plan_miasta(gotowe, rozmiar=20):
    """Plan w danym rozmiarze: plan 20 x 20 + wycinek otoczenia, napisy ze znaków
    LEGENDA_PLANU. Pola z ulicą mają już swój typ, liczony na pełnej mapie,
    więc taki sam w każdym rozmiarze."""
    siatka = _pelny_plan(gotowe)
    od_w, od_k = _poczatek_wycinka(gotowe, BOK_RYSUNKU)
    rysunek = {(od_w + w, od_k + k) for w in range(BOK_RYSUNKU) for k in range(BOK_RYSUNKU)}
    bez_ulic = [
        [_typ_pod_ulica(siatka, w, k, rysunek) if znak == ULICA else znak for k, znak in enumerate(wiersz)]
        for w, wiersz in enumerate(siatka)
    ]

    return ["".join(wiersz) for wiersz in _wycinek(gotowe, bez_ulic, rozmiar)]


def ulice_planu(gotowe, rozmiar=20):
    """Dla kolejnych pól planu: czy biegnie przez nie ulica."""
    return [znak == ULICA for wiersz in _wycinek(gotowe, _pelny_plan(gotowe), rozmiar) for znak in wiersz]


def dodaj_ulice(pokrycie, ulica):
    """Pas ulicy zabiera SZEROKOSC_ULICY % pola, reszta pokrycia maleje
    proporcjonalnie. Udziały są całkowite, zaokrąglenia wyrównuje droga."""
    wynik = {
        typ: round((pokrycie.get(typ, 0) * (100 - SZEROKOSC_ULICY) + ulica.get(typ, 0) * SZEROKOSC_ULICY) / 100)
        for typ in {**pokrycie, **ulica}
    }
    wynik["road"] += 100 - sum(wynik.values())

    return wynik


def pola_planu(gotowe, rozmiar=20):
    """Id typów terenu kolejnych pól planu (wiersz po wierszu)."""
    return [LEGENDA_PLANU[znak] for znak in "".join(plan_miasta(gotowe, rozmiar))]


def dzielnice_planu(gotowe, rozmiar=20):
    """Dzielnice i ich pola: [(opis, {indeksy})]. Najpierw otoczenie, potem
    środek; pole należy do ostatniej dzielnicy, która je obejmuje. Dzielnice
    otoczenia, których na mniejszej mapie nie widać, są pomijane."""
    bok_planu = len(gotowe["plan"])
    plan_w, plan_k = polozenie_planu(gotowe, rozmiar)
    wycinek_w, wycinek_k = _poczatek_wycinka(gotowe, rozmiar)
    rysunek_w, rysunek_k = _poczatek_wycinka(gotowe, BOK_RYSUNKU)      # tam leży (0, 0) otoczenia
    otoczenie = OTOCZENIA[gotowe["id"]]["dzielnice"] if rozmiar > bok_planu else []
    wlasciciel = {}

    def przypisz(nr, obszary, dw, dk, poza_planem):
        for w0, w1, k0, k1 in obszary:
            for w in range(w0 + dw, w1 + dw + 1):
                for k in range(k0 + dk, k1 + dk + 1):
                    w_planie = 0 <= w - plan_w < bok_planu and 0 <= k - plan_k < bok_planu

                    if 0 <= w < rozmiar and 0 <= k < rozmiar and not (poza_planem and w_planie):
                        wlasciciel[w * rozmiar + k] = nr

    opisy = [*otoczenie, *gotowe["dzielnice"]]

    for nr, opis in enumerate(opisy):
        if nr < len(otoczenie):
            przypisz(nr, opis["obszary"], rysunek_w - wycinek_w, rysunek_k - wycinek_k, True)
        else:
            przypisz(nr, opis["obszary"], plan_w, plan_k, False)

    pola = [(opis, {i for i, wl in wlasciciel.items() if wl == nr}) for nr, opis in enumerate(opisy)]
    return [(opis, indeksy) for opis, indeksy in pola if indeksy]


class MiastaMixin:
    def wczytaj_gotowe_miasto(self, id_miasta, ziarno=START_GOTOWYCH_MIAST["ziarno"], jezyk="pl", rozmiar=None):
        """Zastępuje całą symulację gotowym miastem.

        Plan, pokrycie, wysokości, materiały, dzielnice, data startowa i fala
        upałów; tura 0 po rozruchu. Ziarno zmienia pogodę i losowane wysokości,
        nie plan miasta, a jezyk ("pl" | "en") — nazwy dzielnic. Zmienione
        parametry modelu zostają. rozmiar — bok siatki
        (ROZMIARY_MIASTA). Przy błędzie (BladModelu) stan zostaje nietknięty.
        """
        gotowe = next((g for g in GOTOWE_MIASTA if g["id"] == id_miasta), None)

        if gotowe is None:
            raise BladModelu("miasto", id=id_miasta)

        self.nowa_symulacja(None, ziarno, rozmiar)      # czyści cały stan

        dzielnice = [
            (self.utworz_dzielnice(opis["typ"], opis["nazwa"].get(jezyk, opis["nazwa"]["pl"])), indeksy)
            for opis, indeksy in dzielnice_planu(gotowe, self.n)
        ]

        # Każde pole powstaje przez _nowe_pole, więc zużywa tyle samo liczb
        # losowych bez względu na "pokrycia": te same budynki w dwóch
        # wariantach planu mają te same wysokości.
        strumien = Strumien(ziarno, MIASTO)
        self.miasto = []

        for typ, z_ulica in zip(pola_planu(gotowe, self.n), ulice_planu(gotowe, self.n)):
            teren = self.tereny[typ]
            zakres = gotowe.get("wysokosci", {}).get(typ)
            szablon = {**teren, "minWysokosc": zakres[0], "maxWysokosc": zakres[1]} if zakres else teren
            pole = self._nowe_pole(szablon, strumien)

            pole.teren = teren
            pole.materialy.update(gotowe.get("materialy", {}).get(typ, {}))

            if typ in gotowe.get("pokrycia", {}):
                pole.pokrycie = dict(gotowe["pokrycia"][typ])

            if z_ulica:
                pole.pokrycie = dodaj_ulice(pole.pokrycie, gotowe.get("ulica", {"road": 100}))

            self.miasto.append(pole)

        for dzielnica, indeksy in dzielnice:
            for i in indeksy:
                self.miasto[i].dzielnica = dzielnica.id

        self.data_startowa = START_GOTOWYCH_MIAST["dataStartowa"]
        self.ustaw_anomalie(START_GOTOWYCH_MIAST["anomalie"])
        self.resetuj_do_tury_zero()
