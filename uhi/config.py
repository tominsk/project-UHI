"""Wszystkie liczby modelu w jednym miejscu.

To wartości domyślne. Każdy Model dostaje własną kopię tych tabel, więc zmiana
parametru w jednym modelu nie wpływa na inne.
"""

CONFIG = {
    "ROZMIAR_MIASTA": 20,              # domyślna siatka: ROZMIAR x ROZMIAR pól
    "ROZMIARY_MIASTA": [20, 40, 60, 100],   # dozwolone boki siatki (2, 4, 6 i 10 km); rozmiar bieżącego
                                       # miasta to Model.n, a w pliku mapy wynika z liczby pól
    "ROZMIARY_GOTOWYCH_MIAST": [20, 40, 60],   # plany gotowych miast są narysowane do 60 x 60 (otoczenia.py)
    "ROZMIAR_POLA_M": 100,             # m — bok pola; siatka 20 x 20 = obszar 2 x 2 km (400 ha).
                                       # Skala dzielnicy (mikroskala/lokalna); taką samą wielkość
                                       # oczek dostanie siatka z QGIS (v0.2).
    "PROG_PRZEGRZANIA": 30,            # °C — pole cieplejsze jest "przegrzane"

    # Progi stosowane w klimatologii: dzień upalny (Tmax) i noc tropikalna (Tmin)
    "PROG_UPALU": 30,                  # °C — najwyższa temperatura dnia
    "PROG_NOCY_TROPIKALNEJ": 20,       # °C — najniższa temperatura nocy

    "MAKS_WYSOKOSC": 1000,            # m — największa wysokość wpisana ręcznie dla pola
    "PROG_WYSOKOSCI_CIENIA": 20,       # m — od tej wysokości obiekt rzuca cień
    "KARA_CIENIA": 0,                  # °C dla pola w cieniu. Od C2 = 0 (było -1): modyfikatory LCZ
                                       # opisują całe dzielnice i już zawierają zacienienie ulic,
                                       # a -1°C na ok. 20% pól było większe niż różnice między
                                       # klasami LCZ. Mechanizm zostaje (widok cienia); wróci
                                       # w v0.3 z położeniem Słońca.
    "KIERUNEK_CIENIA": { "dx": 1, "dy": 0 }, # cień pada na pole po prawej (wschód)

    "MAKS_HISTORIA_POLA": 20,          # punktów historii pola w pliku mapy i w zakładce „Pole”
    "MAKS_HISTORIA_MIASTA": 1096,      # punktów historii miasta i wykresu porównującego pola (3 lata)
    "MAKS_UNDO": 50,                   # operacji w stosie Cofnij

    "FORMAT_ZAPISU": "uhi-simulator",
    "WERSJA_ZAPISU": 8,                # 8: materiał elewacji pola; 7: materiały dachu i nawierzchni pola; 6: anomalie wywołane ręcznie; 5: parametry zmienione ręcznie; 4: georeferencja (import z QGIS); 3: ziarno i stan losowania;
                                       # 2: dzielnice jako obiekty (w wersji 1 pole.district = nazwa typu)

    # Pogoda dnia (tury) t używa liczb losowych o numerach
    # t * LOSOWANIA_POGODY_NA_DZIEN ... w strumieniu POGODA, więc nie zależy
    # od edycji ani od tego, ile razy przeliczono model. Zapas na przyszłe
    # zmienne pogodowe (dziś losujemy 2: zachmurzenie i wiatr).
    "LOSOWANIA_POGODY_NA_DZIEN": 16,

    # Rozruch (spin-up) po wygenerowaniu lub wczytaniu miasta: kroki
    # bezwładności bez upływu czasu, aż największa zmiana temperatury
    # w kroku spadnie poniżej tolerancji (°C) albo skończy się limit.
    "TOLERANCJA_ROZRUCHU": 0.0001,
    "MAKS_ITERACJI_ROZRUCHU": 1000,

    "MAKS_DLUGOSC_NAZWY_DZIELNICY": 40, # znaków w nazwie dzielnicy wpisanej przez użytkownika

    # Kalendarz: jedna tura = jeden dzień prawdziwego kalendarza (z latami
    # przestępnymi). Nowa symulacja zaczyna się w tym dniu (tura 0);
    # 1 czerwca = początek lata meteorologicznego.
    "DATA_STARTOWA": "2026-06-01",

    # Plik z datą bieżącej tury od tego roku wzwyż jest odrzucany: kalendarz
    # działa do roku 9999 (zapas na dalsze tury).
    "MAKS_ROK": 9000,
    "MIN_ROK": 1000                    # najwcześniejszy rok symulacji i anomalii
}

# Historia miasta (zakładka „Wykresy”): klucz wpisu -> pole Model.statystyki.
# Dla średniej dobowej, dnia i nocy: średnia miasta, najchłodniejsze
# i najcieplejsze pole oraz tło, czyli teren podmiejski.
HISTORIA_MIASTA = {
    "temperatura": "srednia", "min": "min", "max": "max", "tlo": "odniesienie",
    "dzien": "srednia_dnia", "dzienMin": "min_dnia", "dzienMax": "max_dnia", "dzienTlo": "odniesienie_dnia",
    "noc": "srednia_nocy", "nocMin": "min_nocy", "nocMax": "max_nocy", "nocTlo": "odniesienie_nocy"
}

# --- Tło klimatyczne ------------------------------------------------------------
# Temperatura tła w dniu roku d (1 = 1 stycznia):
#
#   T_tło(d) = srednia + amplituda · cos(2π · (d − dzienMaksimum) / 365,25) + p(d)
#
# Parametry sinusoidy dopasowane metodą najmniejszych kwadratów do 12 norm średniej
# miesięcznej temperatury powietrza (normyMiesieczne, wartości w środkach
# miesięcy). Sama sinusoida zaniża sierpień o 0,9°C i zawyża czerwiec o 0,4°C
# (średnie miesięczne), a druga harmoniczna tego nie poprawia. Dlatego dochodzi
# p(d): interpolacja liniowa wartości "poprawki" między środkami miesięcy
# (poprawka_tla w klimat.py). Poprawki dobrano iteracyjnie tak, żeby średnia
# tła z dni każdego miesiąca była równa normie (błąd < 0,01°C). Nie są to więc
# same różnice norma − sinusoida: interpolacja ścina szczyty, stąd sierpień
# 1,31, a nie 0,91. Po zmianie norm trzeba je dobrać od nowa; zmiana samej
# średniej lub amplitudy (zakładka „Parametry”) przesuwa tło jak dotąd.
#
# UWAGA: to średnia DOBOWA temperatura POWIETRZA na stacji poza zwartą
# zabudową — ta sama zmienna, którą liczy model (docs/model.md, rozdz. 2).
# Temperatura powierzchni (LST) dojdzie w v0.4 jako osobny zestaw parametrów.

KLIMAT_TLA = {
    "stacja": "Warszawa-Okęcie (WMO 12375; 52,16°N 20,96°E; 107 m n.p.m.)",
    "okres": "1991–2020",
    "zrodlo": "Normy WMO 1991–2020 dla stacji 12375 (JMA ClimatView, dane IMGW-PIB)",
    "normyMiesieczne": [-1.5, -0.4, 3.2, 9.2, 14.3, 17.7, 19.7, 19.1, 14.0, 8.6, 3.9, -0.1],   # °C, I–XII

    "srednia": 9.02,           # °C — średnia roczna
    "amplituda": 10.69,        # °C — połowa różnicy między najcieplejszym a najzimniejszym dniem
    "dzienMaksimum": 197.8,    # dzień roku z maksimum sinusoidy (ok. 17 lipca)

    # Poprawka sinusoidy w środkach miesięcy I–XII: dzień roku i °C
    "srodkiMiesiecy": [16, 45.5, 75, 105.5, 136, 166.5, 197, 228, 258.5, 289, 319.5, 350],
    "poprawki": [0.11, -0.25, -0.55, 0.53, 0.20, -0.56, 0.03, 1.31, -0.57, -0.55, 0.30, -0.03]
}

# --- Dzień i noc -----------------------------------------------------------------
# Model liczy średnią dobową T. Temperatura dnia (maksimum dobowe) i nocy
# (minimum dobowe) to T ± A/2, gdzie A jest amplitudą dobową (docs/model.md, p. 4.8):
#
#   A_podm = MNOZNIK · A_tło(d) · w_pogoda
#   A_i    = A_podm + f_UHI · Σ_k p_k · D_k(d) + materiały
#
# A_tło = średnie Tmax − średnie Tmin z miesiąca (normy), między środkami miesięcy
# interpolacja liniowa. w_pogoda — "amplitudaDobowa" z tabel ZACHMURZENIE i WIATR,
# D_k — "amplituda" w teren.py.

DOBA = {
    "stacja": "Warszawa (WMO 12375), 1991–2020",
    "zrodlo": "WetterKontor, klimat stacji 12375: średnie Tmax i Tmin 1991–2020",
    "normyMaksimum": [1.0, 2.6, 7.4, 14.5, 19.8, 23.1, 25.2, 24.7, 19.1, 12.9, 6.5, 2.3],     # °C, I–XII
    "normyMinimum": [-4.0, -3.3, -0.6, 4.0, 8.8, 12.4, 14.5, 13.8, 9.5, 5.0, 1.3, -2.5],      # °C, I–XII
    "MNOZNIK": 1               # skala amplitudy tła (analiza wrażliwości)
}

# --- Wymiana ciepła z sąsiadami (dyfuzja) -----------------------------------
# W każdym kroku czasu pole wymienia ciepło z ośmioma sąsiadami:
#
#   ΔT_i = k · Σ_j w_j · (T_j − T_i)
#
# k = WSPOLCZYNNIK_DYFUZJI (na krok = dzień), w_j = waga kierunku
# (KIERUNKI_SASIADOW). Ciepło płynie od cieplejszego do chłodniejszego,
# więc duże skupisko jednego terenu nie "wzmacnia samo siebie", a żadna
# temperatura nie wychodzi poza zakres temperatur równowagowych.
#
# Stabilność schematu jawnego (brak oscylacji): (1 − b) + k · Σw ≤ 1 dla
# każdego pola, czyli k ≤ b_min / 6 (Σw = 6). Przy najmniejszej
# bezwładności (tereny lądowe, b = 1,2 / 3,2 = 0,375) granica to ≈ 0,0625;
# przyjęte 0,03 ma zapas. Pilnuje tego test (tests/python/test_miasto.py).
# WARTOŚĆ UMOWNA — do kalibracji (v0.4).
#
# Pola poza siatką (brzeg) mają temperaturę terenu podmiejskiego — teren
# otwarty / niska roślinność (LCZ D), względem którego liczy się ΔT miasta.
# Jego temperatura równowagowa = tło + pogoda + MODYFIKATOR_BRZEGU (z definicji
# 0), a temperatura dochodzi do niej z bezwładnością, tym samym wzorem co pola
# miasta: b = POJEMNOSC_BRZEGU / (POJEMNOSC_BRZEGU + 2).
#
# Bezwładność brzegu jest konieczna: bez niej odniesienie zmieniało się
# natychmiast z pogodą, a miasto powoli, więc ΔT rosło przy silnym wietrze
# i dużym zachmurzeniu (rok symulacji: ΔT +3,1°C przy silnym wietrze, +1,4°C
# bez wiatru) — odwrotnie niż w rzeczywistości. WARTOŚĆ UMOWNA, dobrana tak,
# żeby teren podmiejski reagował na pogodę mniej więcej tak samo jak miasto
# i samo przesunięcie temperatury przez pogodę nie zmieniało ΔT. Od D1
# wiatr i chmury osłabiają wyspę ciepła WPROST — mnożnikiem modyfikatorów
# terenu (natezenieUHI w ZACHMURZENIE / WIATR), z właściwym znakiem.
# Od C2 tereny lądowe miasta mają tę samą pojemność (1,2), więc reagują na
# pogodę tak samo jak brzeg; inaczej reaguje tylko woda (2,5). Pojemność
# brzegu pozostaje umowna — do kalibracji (v0.4).
# Wrażliwość zmierzona PRZED C2 (umowne modyfikatory i różne pojemności
# terenów; rok, ziarno 374698051, ΔT silny wiatr / brak wiatru, odch. std ΔT):
#   brak bezwładności: 2,65 / 0,85 °C, sd 1,09 °C
#   pojemność 0,7:     2,06 / 1,33 °C, sd 0,42 °C
#   pojemność 1,2:     1,78 / 1,55 °C, sd 0,13 °C   <- przyjęte

WYMIANA_CIEPLA = {
    "WSPOLCZYNNIK_DYFUZJI": 0.03,
    "MODYFIKATOR_BRZEGU": 0,
    "POJEMNOSC_BRZEGU": 1.2
}

# Sąsiedztwo Moore'a: [dy, dx, waga]. Sąsiedzi po przekątnej wpływają o połowę słabiej.
KIERUNKI_SASIADOW = [
    [-1,  0, 1], [1,  0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, 0.5], [-1, 1, 0.5], [1, -1, 0.5], [1, 1, 0.5]
]

# --- Klimat: klucz -> modyfikator (°C), waga losowania, natężenie UHI ----------
#
# modyfikator — przesunięcie temperatury całego obszaru (miasta i terenu
#   podmiejskiego). To wartość LETNIA; zmienia się w ciągu roku jak tło
#   (modyfikator_zachmurzenia i modyfikator_wiatru w klimat.py):
#     M(d) = modyfikator · cos(2π · (d − dzienMaksimum) / 365,25)
#   Latem bezchmurnie i cicho = cieplej (słońce, słabe mieszanie powietrza),
#   zimą bezchmurnie i cicho = zimniej (wyż: wypromieniowanie nocą, inwersja;
#   wiatr przynosi zwykle łagodne powietrze znad Atlantyku), wiosną i jesienią
#   ok. 0. SZACUNEK (kierunek zgodny z klimatologią, wartość umowna).
#   Średnia ważona wagami losowania w każdej tabeli musi wynosić 0: tło to
#   norma, czyli średnia ze wszystkich dni, i pogoda nie może jej przesuwać.
#
# natezenieUHI — WZGLĘDNA siła wyspy ciepła przy danej pogodzie. Kontrast
#   miasto–teren podmiejski jest największy przy ciszy i bezchmurnym niebie,
#   a zanika przy silnym wietrze i pełnym zachmurzeniu (Oke 1998:
#   ΔT ∝ U^(−1/2) · (1 − k·N²); Kłysik i Fortuniak 1999 — Łódź).
#   Wiatr: U ≈ 1 / 2 / 4 / 7 m/s → U^(−1/2) = 1 / 0,71 / 0,50 / 0,38.
#   Chmury: N ≈ 0,2 / 0,5 / 0,9, k = 0,8 → 1 − kN² = 0,97 / 0,80 / 0,35.
#   Model mnoży modyfikatory terenu przez iloczyn tych liczb PODZIELONYCH
#   przez ich średnią ważoną wagami losowania (wspolczynnik_uhi), więc średnio
#   w roku modyfikatory LCZ (zmierzone dla wszystkich pogód) się nie zmieniają.
#   SZACUNEK z literatury — do kalibracji (v0.4).
#
# amplitudaDobowa — WZGLĘDNA różnica między dniem a nocą. Chmury ograniczają
#   nagrzewanie w dzień i wypromieniowanie w nocy (Dai, Trenberth i Karl 1999:
#   amplituda mniejsza o 25–50% niż przy bezchmurnym niebie), wiatr miesza
#   powietrze. Jak natezenieUHI: dzielona przez średnią ważoną, więc średnia
#   amplituda przy losowej pogodzie jest równa normie. SZACUNEK.

ZACHMURZENIE = {
    "lowClouds":    { "modyfikator":  2, "waga": 1, "natezenieUHI": 0.97, "amplitudaDobowa": 1.25 },
    "mediumClouds": { "modyfikator":  0, "waga": 1, "natezenieUHI": 0.80, "amplitudaDobowa": 1.00 },
    "highClouds":   { "modyfikator": -2, "waga": 1, "natezenieUHI": 0.35, "amplitudaDobowa": 0.65 }
}

WIATR = {
    "noWind":     { "modyfikator":  2, "waga": 1, "natezenieUHI": 1.00, "amplitudaDobowa": 1.15 },
    "weakWind":   { "modyfikator":  1, "waga": 1, "natezenieUHI": 0.71, "amplitudaDobowa": 1.05 },
    "mediumWind": { "modyfikator": -1, "waga": 1, "natezenieUHI": 0.50, "amplitudaDobowa": 0.95 },
    "strongWind": { "modyfikator": -2, "waga": 1, "natezenieUHI": 0.38, "amplitudaDobowa": 0.85 }
}

# --- Trwałość pogody ---------------------------------------------------------
# Pogoda nie zmienia się co dzień niezależnie: układy baryczne trwają
# zwykle kilka dni. Każdego dnia z prawdopodobieństwem TRWALOSC zostaje
# pogoda z poprzedniego dnia, a w pozostałych przypadkach jest losowana
# na nowo (wagami z tabel powyżej, więc częstość stanów się nie zmienia).
# Przy 0,6 nowe losowanie wypada średnio co 2,5 dnia — rząd wielkości
# trwania typów cyrkulacji nad Polską. SZACUNEK — do zastąpienia danymi
# IMGW / ERA5 (v0.2).
POGODA = {
    "TRWALOSC": 0.6
}

# --- Anomalia synoptyczna temperatury ---------------------------------------
# Napływ mas powietrza (ciepłych lub zimnych) przesuwa temperaturę całego
# obszaru o kilka stopni na wiele dni — tego klasy zachmurzenia i wiatru
# (±2°C) nie oddają. Anomalia to proces autoregresyjny AR(1):
#
#   a(t) = φ · a(t − 1) + σ(d) · √(1 − φ²) · ε(t),   ε ~ N(0, 1)
#
# liczony w postaci ustandaryzowanej (z o odch. std. 1) i skalowany
# odchyleniem σ(d), które zmienia się w ciągu roku jak tło:
#
#   σ(d) = (SD_LATO + SD_ZIMA)/2 + (SD_LATO − SD_ZIMA)/2 · cos(2π · (d − dzienMaksimum) / 365,25)
#
# Zimą zmienność jest większa (adwekcja mroźnego powietrza z wschodu
# i łagodnego znad Atlantyku). Razem z modyfikatorami pogody daje to
# odchylenie std. anomalii średniej dobowej ok. 2,5–3°C latem i 4–4,5°C
# zimą oraz autokorelację dzień–dzień ok. 0,8 — rząd wielkości obserwowany
# w Polsce. SZACUNEK — do zastąpienia danymi IMGW / ERA5 (v0.2).
# Anomalia działa tylko przy pogodzie losowej; pogoda ustawiona ręcznie
# opisuje typowy dzień (anomalia = 0). Działa tak samo na miasto i teren
# podmiejski, więc nie zmienia ΔT.
ANOMALIA = {
    "SD_LATO": 2.2,          # °C — odch. std. anomalii w VI–VIII
    "SD_ZIMA": 3.8,          # °C — w XII–II
    "AUTOKORELACJA": 0.8,    # φ — dzień do dnia
    "OKNO_DNI": 80           # ile dni wstecz sumować (φ^80 ≈ 2·10⁻⁸)
}

# --- Anomalie wywołane ręcznie (zakładka „Pogoda”) -----------------------------
# Fala upałów / mrozów o zadanej sile, dacie początku i czasie trwania.
# W dniach jej trwania ZASTĘPUJE losową anomalię synoptyczną (kilka anomalii
# w tym samym dniu się sumuje) i opcjonalnie wymusza pogodę (np. wyż:
# bezchmurnie i bez wiatru — wtedy wyspa ciepła jest najsilniejsza).
# Siła fali z wymuszoną pogodą to CAŁE odchylenie od normy: modyfikatory
# zachmurzenia i wiatru są wtedy równe 0, a pogoda działa tylko na wyspę ciepła.
# Gotowe wzorce to rzędy wielkości: średnia dobowa w czasie fal upałów
# w Polsce bywa o 5–8°C wyższa od normy, w czasie fal mrozów o 8–12°C niższa.
WZORCE_ANOMALII = {
    "heatWave": { "wartosc": 6,  "dni": 7,  "pogoda": { "zachmurzenie": "lowClouds", "wiatr": "noWind" } },
    "coldWave": { "wartosc": -9, "dni": 7,  "pogoda": { "zachmurzenie": "lowClouds", "wiatr": "weakWind" } },
    "warmSpell": { "wartosc": 3, "dni": 14, "pogoda": None },
    "coolSpell": { "wartosc": -3, "dni": 14, "pogoda": None }
}

# --- Losowe fale upałów i mrozów (szansa na sezon) ----------------------------
# Proces AR(1) (ANOMALIA) prawie nie daje kilkudniowych ekstremów: anomalia
# powyżej +6°C to ok. 0,3% letnich dni, seria ≥ 3 dni powyżej +4°C — raz na
# 2–3 lata. Rzeczywisty rozkład ma „cięższe ogony”, a fale upałów zdarzają
# się w Polsce częściej. Dlatego osobno losujemy zdarzenia:
#
#   w każdym sezonie (lato VI–VIII / zima XII–II) z prawdopodobieństwem
#   szansa [%] zdarza się JEDNA fala; jej początek, czas trwania
#   (dniMin–dniMax) i siła (silaMin–silaMax, °C) są losowane równomiernie.
#
# W czasie fali jej siła zastępuje anomalię AR(1) i modyfikatory pogody,
# a pogoda jest wymuszona (wyż). Norma miesięczna zawiera już fale, dlatego
# pozostałe dni sezonu dostają małą poprawkę (korekta_normy w klimat.py)
# i średnia sezonu zostaje równa normie. Fala zależy tylko od ziarna i roku
# (strumień ANOMALIE), więc scenariusze A/B mają te same fale. Anomalie
# wywołane ręcznie mają pierwszeństwo przed losowymi. Przy pogodzie ustawionej
# ręcznie losowych fal nie ma (jak losowej anomalii).
# SZACUNEK: rzędy wielkości (średnia dobowa w czasie fal upałów o 4–8°C
# powyżej normy, fal mrozów o 6–12°C poniżej) — do zastąpienia statystyką
# fal z danych IMGW (v0.2).
LOSOWE_ANOMALIE = {
    "heatWave": {
        "pora": "summer", "szansa": 60, "silaMin": 4, "silaMax": 8, "dniMin": 3, "dniMax": 10,
        "pogoda": { "zachmurzenie": "lowClouds", "wiatr": "noWind" }
    },
    "coldWave": {
        "pora": "winter", "szansa": 40, "silaMin": -12, "silaMax": -6, "dniMin": 3, "dniMax": 10,
        "pogoda": { "zachmurzenie": "lowClouds", "wiatr": "weakWind" }
    }
}

LIMITY_ANOMALII = {
    "MAKS_WARTOSC": 20,      # °C (w obie strony)
    "MAKS_DNI": 365,
    "MAKS_LICZBA": 50
}

# --- Pory roku (meteorologiczne) ------------------------------------------------
# Pora roku wynika z miesiąca: wiosna III–V, lato VI–VIII, jesień IX–XI,
# zima XII–II. Część pory (początek / środek / koniec) to jej pierwszy,
# drugi i trzeci miesiąc. Pory służą już tylko do opisu (status, raporty)
# — na temperaturę wpływa tło klimatyczne (KLIMAT_TLA), a nie stałe skoki.
# Wcześniej rok miał 4 x 91 = 364 dni, a każda część pory dodawała stałą
# (np. środek zimy -8°C przy bazie 25°C, czyli ok. 17°C w środku zimy).

KOLEJNOSC_POR = ["spring", "summer", "autumn", "winter"]
FAZY_PORY = ["early", "mid", "late"]

# Pierwszy miesiąc każdej pory (1 = styczeń).
POCZATEK_PORY = { "spring": 3, "summer": 6, "autumn": 9, "winter": 12 }

# --- Kolory dzielnic (widok "Dzielnice" na mapie) ----------------------------
# Nowa dzielnica dostaje pierwszy kolor z palety, którego nie używa żadna
# istniejąca dzielnica; gdy paleta się skończy, kolory zaczynają się powtarzać.
# Kolor jest zapisywany razem z dzielnicą, więc po wczytaniu mapy się nie zmienia.

PALETA_DZIELNIC = [
    "#e11d48", "#2563eb", "#16a34a", "#d97706", "#7c3aed",
    "#0891b2", "#db2777", "#65a30d", "#ea580c", "#4f46e5"
]
