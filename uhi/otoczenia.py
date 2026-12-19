"""Otoczenie gotowych miast: to, co na mapach 40 x 40 i 60 x 60 leży wokół planu 20 x 20.

OTOCZENIA = { id miasta: { rysunek, dzielnice } }, współrzędne w siatce 60 x 60
(wiersz, kolumna; od 0, wiersz 0 = północ). Środek, wiersze i kolumny 20–39,
zajmuje plan z miasta.py — rysunek pod nim jest niewidoczny. Mapa 40 x 40 to
wiersze i kolumny 10–49. Opcjonalny "wierszPlanu" przesuwa plan: miasto
nadmorskie leży przy północnej krawędzi, więc morze nie zajmuje pół mapy.

Rysunek to kolejne kształty; późniejszy zakrywa wcześniejszy:

  prostokat(w0, w1, k0, k1, wzor)     — włącznie
  elipsa(w, k, rw, rk, wzor)          — środek i promienie (pionowy, poziomy)
  linia(wzor, grubosc, (w, k), ...)   — łamana, np. droga albo rzeka

Wzór to znaki z LEGENDA_PLANU (miasta.py) powtarzane jak kafelki; wiersze kafelka
oddziela "/". "R" to pole, przez które biegnie ulica (miasta.py). Dzielnice mają format jak w miasta.py.
"""

BOK_OTOCZENIA = 60

# Wzory zabudowy i zieleni używane w kilku miastach
DOMY = "DDDDDDDP/DDDDDDDD/DDDPDDDD/DDDDDDDD"
LUZNE_DOMY = "DPDD/DDDP/PDDD"
KWARTALY = "BBBBBBP/BBBBBBB/BBBPBBB/BBBBBBB"
OSIEDLE = "HPHP/PHPH/HPBP/PHPP"
LAKI = "LLLLLLL/LLLFLLL/LLLLLLL/LFLLLLL"      # łąki z kępami drzew


def prostokat(w0, w1, k0, k1, wzor):
    return wzor, {(w, k) for w in range(w0, w1 + 1) for k in range(k0, k1 + 1)}


def elipsa(w, k, rw, rk, wzor):
    return wzor, {
        (i, j) for i in range(w - rw, w + rw + 1) for j in range(k - rk, k + rk + 1)
        if ((i - w) / (rw + 0.5)) ** 2 + ((j - k) / (rk + 0.5)) ** 2 <= 1
    }


def linia(wzor, grubosc, *punkty):
    pola = set()
    zasieg = range(-((grubosc - 1) // 2), grubosc // 2 + 1)

    for (w0, k0), (w1, k1) in zip(punkty, punkty[1:]):
        kroki = max(abs(w1 - w0), abs(k1 - k0), 1)

        for i in range(kroki + 1):
            # round() w liczbach całkowitych, bez błędów zaokrągleń
            w = w0 + (2 * (w1 - w0) * i + kroki) // (2 * kroki)
            k = k0 + (2 * (k1 - k0) * i + kroki) // (2 * kroki)
            pola |= {(w + a, k + b) for a in zasieg for b in zasieg}

    return wzor, pola


def narysuj(rysunek):
    """Siatka 60 x 60: lista wierszy, wiersz to lista znaków."""
    siatka = [[None] * BOK_OTOCZENIA for _ in range(BOK_OTOCZENIA)]

    for wzor, pola in rysunek:
        kafelek = wzor.split("/")

        for w, k in pola:
            if 0 <= w < BOK_OTOCZENIA and 0 <= k < BOK_OTOCZENIA:
                wiersz = kafelek[w % len(kafelek)]
                siatka[w][k] = wiersz[k % len(wiersz)]

    return siatka


def _dzielnica(typ, pl, en, *obszary):
    return {"typ": typ, "nazwa": {"pl": pl, "en": en}, "obszary": [list(o) for o in obszary]}


def _srodmiescie(plac):
    """Wspólne otoczenie pary „betonowe” / „zielone”: te same budynki, a place
    są wybrukowane ("Z") albo zamienione w parki ("P")."""
    return {
        "rysunek": [
            prostokat(0, 59, 0, 59, "D"),
            # łąki dopiero za miastem, takie same w obu wariantach
            prostokat(0, 2, 38, 59, LAKI),
            prostokat(57, 59, 0, 20, LAKI),
            prostokat(38, 59, 57, 59, LAKI),
            prostokat(4, 55, 4, 55, "B"),
            prostokat(8, 18, 38, 50, f"H{plac}HB/BH{plac}H"),
            prostokat(41, 51, 8, 18, f"H{plac}HB/BH{plac}H"),
            prostokat(14, 16, 28, 31, plac),
            prostokat(44, 46, 28, 31, plac),
            prostokat(28, 30, 46, 49, plac),
            prostokat(28, 30, 11, 14, plac),
            prostokat(11, 13, 12, 14, plac),
            prostokat(22, 24, 8, 16, "I"),
            prostokat(40, 50, 40, 50, f"II{plac}/II{plac}/{plac * 3}"),
            linia("R", 1, (25, 0), (25, 59)),
            linia("R", 1, (33, 0), (33, 59)),
            linia("R", 1, (0, 26), (59, 26)),
            linia("R", 1, (0, 34), (59, 34)),
            linia("R", 1, (6, 6), (6, 53), (53, 53), (53, 6), (6, 6)),
        ],
        "dzielnice": [
            _dzielnica("residential", "Przedmieścia", "Suburbs", (0, 59, 0, 59)),
            _dzielnica("residential", "Nowe Miasto Północne", "Northern New Town", (7, 19, 7, 37)),
            _dzielnica("residential", "Nowe Miasto Zachodnie", "Western New Town", (20, 39, 7, 19)),
            _dzielnica("residential", "Nowe Miasto Wschodnie", "Eastern New Town", (20, 39, 40, 52)),
            _dzielnica("residential", "Nowe Miasto Południowe", "Southern New Town", (40, 52, 19, 39)),
            _dzielnica("residential", "Wieżowce Północne", "Northern Towers", (7, 19, 38, 52)),
            _dzielnica("residential", "Wieżowce Południowe", "Southern Towers", (40, 52, 7, 18)),
            _dzielnica("business", "Park handlowy", "Retail park", (40, 52, 40, 52)),
        ],
    }


OTOCZENIA = {
    "stareMiasto": {
        "rysunek": [
            prostokat(0, 59, 0, 59, DOMY),
            elipsa(29, 27, 17, 17, KWARTALY),
            elipsa(6, 7, 9, 12, "L"),
            elipsa(6, 7, 8, 10, "F"),
            elipsa(52, 50, 11, 17, "L"),
            elipsa(52, 50, 10, 14, "F"),
            elipsa(4, 50, 5, 9, LAKI),
            elipsa(23, 13, 3, 3, "P"),
            prostokat(45, 56, 3, 17, OSIEDLE),
            prostokat(22, 36, 49, 57, "IIIIP/IIIII"),
            # rzeka: łąki zalewowe, bliżej śródmieścia bulwary, potem woda
            linia("L", 5, (0, 39), (8, 36), (20, 34)),
            linia("L", 5, (39, 32), (48, 29), (59, 26)),
            linia("P", 5, (14, 35), (20, 34)),
            linia("P", 5, (39, 32), (45, 30)),
            linia("W", 3, (0, 39), (8, 36), (20, 34)),
            linia("W", 3, (39, 32), (48, 29), (59, 26)),
            linia("R", 1, (0, 23), (59, 23)),
            linia("R", 1, (29, 0), (29, 59)),
            linia("R", 1, (14, 8), (14, 47), (44, 47), (44, 8), (14, 8)),
        ],
        "dzielnice": [
            _dzielnica("residential", "Przedmieścia", "Suburbs", (0, 59, 0, 59)),
            _dzielnica("residential", "Śródmieście", "Inner city", (13, 45, 9, 43)),
            _dzielnica("green", "Bulwary Północne", "Northern riverside", (0, 19, 33, 41)),
            _dzielnica("green", "Bulwary Południowe", "Southern riverside", (40, 59, 25, 34)),
            _dzielnica("green", "Las Północny", "Northern Forest", (0, 13, 0, 16)),
            _dzielnica("green", "Las Miejski", "City Forest", (45, 59, 37, 59)),
            _dzielnica("green", "Łąki", "Meadows", (0, 9, 42, 58)),
            _dzielnica("residential", "Osiedle Południowe", "Southern Estate", (45, 56, 3, 17)),
            _dzielnica("industrial", "Strefa przemysłowa", "Industrial zone", (22, 36, 49, 58)),
        ],
    },
    "blokowisko": {
        "rysunek": [
            prostokat(0, 59, 0, 59, DOMY),
            prostokat(0, 7, 0, 22, LUZNE_DOMY),
            prostokat(9, 50, 9, 50, OSIEDLE),
            prostokat(12, 14, 9, 50, "PPPF/FPPP"),
            prostokat(44, 46, 9, 38, "PPFP/PPPP"),
            prostokat(34, 36, 43, 47, "ZIIIZ"),
            prostokat(22, 24, 12, 15, "ZIIZ"),
            prostokat(1, 10, 41, 58, "IIIIIP/IIIIII"),
            prostokat(22, 35, 52, 59, "PPDP/DPPP"),
            # nieużytki na skraju miasta, łąki nad zalewem
            prostokat(0, 3, 8, 20, LAKI),
            prostokat(52, 59, 28, 45, LAKI),
            prostokat(43, 49, 0, 6, LAKI),
            elipsa(51, 50, 8, 9, "F"),
            elipsa(54, 14, 5, 9, "L"),
            elipsa(54, 14, 3, 6, "P"),
            elipsa(54, 14, 2, 5, "W"),
            linia("R", 1, (28, 0), (28, 59)),
            linia("R", 1, (0, 29), (59, 29)),
            linia("R", 1, (8, 0), (8, 59)),
            linia("R", 1, (0, 51), (41, 51), (41, 0)),
        ],
        "dzielnice": [
            _dzielnica("residential", "Domy zewnętrzne", "Outer houses", (0, 59, 0, 59)),
            _dzielnica("residential", "Stara Wieś", "Old Village", (0, 7, 0, 22)),
            _dzielnica("residential", "Osiedle Zewnętrzne Północ", "Outer Estate North", (9, 19, 9, 50)),
            _dzielnica("residential", "Osiedle Zachodnie", "West Estate", (20, 40, 9, 19)),
            _dzielnica("residential", "Osiedle Wschodnie", "East Estate", (20, 40, 40, 50)),
            _dzielnica("residential", "Osiedle Zewnętrzne Południe", "Outer Estate South", (40, 50, 9, 40)),
            _dzielnica("industrial", "Bazy i magazyny", "Depots and warehouses", (1, 10, 41, 58)),
            _dzielnica("green", "Ogródki działkowe", "Allotments", (22, 35, 52, 59)),
            _dzielnica("green", "Las osiedlowy", "Estate Forest", (43, 59, 41, 59)),
            _dzielnica("green", "Park nad zalewem", "Reservoir Park", (51, 59, 5, 23)),
        ],
    },
    "centrumBiznesowe": {
        "rysunek": [
            prostokat(0, 59, 0, 59, DOMY),
            prostokat(6, 53, 6, 53, KWARTALY),
            prostokat(9, 16, 27, 32, "HBH/BHB"),
            prostokat(21, 31, 42, 48, "SHS/HSS/SSH"),
            prostokat(42, 52, 36, 51, OSIEDLE),
            elipsa(13, 13, 5, 6, "P"),
            elipsa(46, 13, 6, 7, "P"),
            elipsa(46, 13, 2, 3, "W"),
            elipsa(20, 40, 3, 3, "P"),
            elipsa(37, 18, 3, 3, "P"),
            elipsa(4, 54, 9, 11, "L"),
            elipsa(4, 54, 7, 8, "F"),
            prostokat(0, 4, 0, 12, LAKI),
            prostokat(54, 59, 19, 24, "L"),
            prostokat(55, 59, 40, 59, LAKI),
            prostokat(54, 59, 0, 18, "I"),
            linia("R", 1, (25, 0), (25, 59)),
            linia("R", 1, (33, 0), (33, 59)),
            linia("R", 1, (0, 26), (59, 26)),
            linia("R", 1, (0, 33), (59, 33)),
            linia("R", 1, (7, 7), (7, 52), (53, 52), (53, 7), (7, 7)),
        ],
        "dzielnice": [
            _dzielnica("residential", "Przedmieścia", "Suburbs", (0, 59, 0, 59)),
            _dzielnica("residential", "Śródmieście Zewnętrzne", "Outer downtown", (8, 52, 8, 51)),
            _dzielnica("business", "Aleja Północna", "North Avenue", (8, 19, 27, 32)),
            _dzielnica("business", "Nowe City", "New City", (21, 32, 42, 48)),
            _dzielnica("residential", "Osiedle Południowo-Wschodnie", "South-East Estate", (42, 52, 36, 51)),
            _dzielnica("green", "Park Północny", "North Park", (8, 18, 8, 19)),
            _dzielnica("green", "Park z jeziorem", "Lake Park", (40, 52, 8, 20)),
            _dzielnica("green", "Las Wschodni", "East Forest", (0, 11, 53, 59), (0, 6, 46, 52)),
            _dzielnica("industrial", "Bocznica kolejowa", "Railway yard", (54, 59, 0, 18)),
        ],
    },
    "miastoPrzemyslowe": {
        "rysunek": [
            prostokat(0, 59, 0, 59, DOMY),
            prostokat(4, 29, 24, 55, "I"),
            prostokat(31, 45, 8, 42, KWARTALY),
            prostokat(31, 37, 36, 59, "I"),
            prostokat(41, 50, 40, 58, "BPB/PBP/DDD"),
            # lasy i łąki oddzielające przemysł od mieszkań, łąki nad kanałem
            linia("L", 3, (30, 0), (30, 19)),
            linia("L", 6, (0, 20), (29, 22)),
            elipsa(52, 4, 11, 9, "L"),
            prostokat(53, 59, 34, 59, LAKI),
            prostokat(0, 3, 20, 59, "F"),
            prostokat(4, 29, 56, 59, "F"),
            linia("F", 4, (0, 20), (29, 22)),
            linia("F", 3, (39, 40), (39, 59)),
            elipsa(52, 4, 9, 7, "F"),
            elipsa(50, 24, 4, 8, "P"),
            elipsa(50, 24, 1, 4, "W"),
            linia("W", 1, (30, 0), (30, 59)),
            linia("R", 1, (26, 0), (26, 59)),
            linia("R", 1, (36, 0), (36, 59)),
            linia("R", 1, (0, 31), (59, 31)),
            linia("R", 1, (15, 0), (15, 55)),
        ],
        "dzielnice": [
            _dzielnica("residential", "Przedmieścia", "Suburbs", (0, 59, 0, 59)),
            _dzielnica("residential", "Kolonia Zachodnia", "Western colony", (4, 29, 0, 18)),
            _dzielnica("industrial", "Zakłady Północne", "Northern Works", (4, 29, 24, 55)),
            _dzielnica("green", "Pas izolacyjny", "Buffer belt", (0, 29, 19, 23), (0, 3, 24, 59), (4, 29, 56, 59)),
            _dzielnica("residential", "Dzielnica Zachodnia", "West End", (31, 45, 0, 19)),
            _dzielnica("industrial", "Zakłady Wschodnie", "Eastern Works", (30, 37, 40, 59)),
            _dzielnica("green", "Las Wschodni", "East Forest", (38, 40, 40, 59)),
            _dzielnica("residential", "Nowe Osiedle", "New Estate", (41, 50, 40, 59)),
            _dzielnica("green", "Park Południowy", "South Park", (46, 54, 16, 32)),
            _dzielnica("green", "Las Zachodni", "West Forest", (46, 59, 0, 11)),
        ],
    },
    "miastoOgrod": {
        "rysunek": [
            prostokat(0, 59, 0, 59, LAKI),
            elipsa(29, 30, 14, 14, "F"),
            # cztery osady z własnym rynkiem, połączone drogą obwodową
            *(elipsa(w, k, 7, 8, "DDDPD/DDDDD/DPDDD") for w in (11, 48) for k in (12, 47)),
            *(prostokat(w - 1, w + 1, k - 1, k + 2, "BPZB") for w in (11, 48) for k in (12, 47)),
            elipsa(29, 54, 6, 3, "F"),
            elipsa(29, 54, 4, 2, "W"),
            prostokat(26, 32, 2, 7, "IIP/III"),
            linia("R", 1, (9, 12), (9, 47), (50, 47), (50, 12), (9, 12)),
            linia("R", 1, (29, 0), (29, 48)),
            linia("R", 1, (0, 30), (59, 30)),
        ],
        "dzielnice": [
            _dzielnica("green", "Pola i łąki", "Fields and meadows", (0, 59, 0, 59)),
            _dzielnica("green", "Pierścień leśny", "Forest ring", (15, 43, 16, 44)),
            _dzielnica("residential", "Osada Lipowa", "Linden Village", (4, 18, 4, 20)),
            _dzielnica("residential", "Osada Dębowa", "Oak Village", (4, 18, 39, 55)),
            _dzielnica("residential", "Osada Bukowa", "Beech Village", (41, 55, 4, 20)),
            _dzielnica("residential", "Osada Brzozowa", "Birch Village", (41, 55, 39, 55)),
            _dzielnica("green", "Jezioro Leśne", "Forest Lake", (22, 36, 49, 59)),
            _dzielnica("industrial", "Warsztaty", "Workshops", (26, 32, 0, 8)),
        ],
    },
    "miastoNadmorskie": {
        # Prosty brzeg przez całą szerokość mapy: morze to wiersze 0–12, plan 8–27.
        "wierszPlanu": 8,
        "rysunek": [
            prostokat(13, 59, 0, 59, DOMY),
            prostokat(0, 12, 0, 59, "W"),
            prostokat(19, 30, 12, 46, "BDDBDD/DDBDDP/DBDDBD"),
            # wydmy i łąki nadmorskie, za nimi las
            prostokat(13, 18, 0, 59, "L"),
            prostokat(15, 18, 0, 19, "F"),
            prostokat(14, 18, 40, 59, "FFFFFLL/FFFFFFF/FLLFFFF"),
            prostokat(13, 17, 14, 19, "IIIIII/IIIIZI"),
            prostokat(24, 30, 36, 49, "IIIIIP/IIIIII"),
            prostokat(32, 40, 8, 23, OSIEDLE),
            elipsa(36, 39, 5, 8, "P"),
            elipsa(36, 39, 1, 2, "W"),
            # głąb lądu: pas lasu, dalej łąki i wieś przy drodze
            prostokat(42, 59, 0, 59, LAKI),
            prostokat(43, 47, 0, 59, "F"),
            elipsa(53, 28, 4, 7, "DDDP/DPDD"),
            elipsa(56, 52, 5, 8, "F"),
            linia("R", 1, (19, 0), (19, 59)),
            linia("R", 1, (28, 28), (59, 28)),
            linia("R", 1, (31, 0), (31, 59)),
            linia("R", 1, (19, 4), (15, 4), (15, 13)),
        ],
        "dzielnice": [
            _dzielnica("residential", "Przedmieścia", "Suburbs", (13, 59, 0, 59)),
            _dzielnica("residential", "Osiedle Zachodnie", "West Estate", (20, 30, 0, 19)),
            _dzielnica("residential", "Osiedle Wschodnie", "East Estate", (20, 30, 50, 59)),
            _dzielnica("industrial", "Magazyny Wschodnie", "Eastern Warehouses", (24, 30, 36, 49)),
            _dzielnica("green", "Wybrzeże Zachodnie", "West Coast", (13, 18, 0, 19)),
            _dzielnica("green", "Wybrzeże Wschodnie", "East Coast", (13, 18, 40, 59)),
            _dzielnica("industrial", "Port", "Harbour", (13, 17, 14, 19)),
            _dzielnica("residential", "Osiedle Leśne", "Forest Estate", (32, 40, 8, 23)),
            _dzielnica("green", "Park ze stawem", "Pond Park", (32, 41, 31, 47)),
            _dzielnica("green", "Las Południowy", "South Forest", (42, 47, 0, 59)),
            _dzielnica("green", "Pola i łąki", "Fields and meadows", (48, 59, 0, 59)),
            _dzielnica("residential", "Wieś", "Village", (49, 57, 21, 35)),
        ],
    },
    "maleMiasto": {
        "rysunek": [
            prostokat(0, 59, 0, 59, LAKI),
            elipsa(29, 29, 13, 13, LUZNE_DOMY),
            elipsa(8, 9, 8, 9, "F"),
            elipsa(50, 52, 9, 9, "F"),
            # dwie wsie wzdłuż dróg, tartak i mały zalew
            elipsa(10, 46, 4, 6, "DDDP/DPDD"),
            elipsa(49, 12, 4, 6, "DDPD/PDDD"),
            prostokat(26, 28, 49, 53, "IIIIP/IIIII"),
            elipsa(16, 17, 3, 4, "L"),
            elipsa(16, 17, 1, 2, "W"),
            linia("R", 1, (30, 0), (30, 59)),
            linia("R", 1, (0, 29), (59, 29)),
            linia("R", 1, (10, 29), (10, 52)),
            linia("R", 1, (49, 6), (49, 29)),
        ],
        "dzielnice": [
            _dzielnica("green", "Pola i łąki", "Fields and meadows", (0, 59, 0, 59)),
            _dzielnica("residential", "Obrzeża", "Outskirts", (16, 42, 16, 42)),
            _dzielnica("green", "Las Północny", "North Forest", (0, 15, 0, 18)),
            _dzielnica("green", "Las Południowy", "South Forest", (41, 59, 43, 59)),
            _dzielnica("residential", "Wieś Górna", "Upper Village", (6, 14, 40, 52)),
            _dzielnica("residential", "Wieś Dolna", "Lower Village", (45, 53, 6, 18)),
            _dzielnica("green", "Zalew", "Reservoir", (13, 19, 13, 21)),
            _dzielnica("industrial", "Tartak", "Sawmill", (26, 28, 49, 53)),
        ],
    },
    "betonowe": _srodmiescie("Z"),
    "zielone": _srodmiescie("P"),
}
