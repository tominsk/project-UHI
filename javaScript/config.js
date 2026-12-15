// =====================================================================
// config.js — wszystkie liczby modelu w jednym miejscu
//
// Wcześniej stałe były rozrzucone po simulation.js, ui.js, main.js
// (np. próg 28°C, wysokość 20 m dla cienia, kara -1°C, limit historii 20)
// oraz zaszyte w tekstach tłumaczeń ("(+2°C)" w etykiecie pogody).
// Teraz zmiana parametru modelu = zmiana jednej linii tutaj,
// a etykiety z wartościami są generowane z tych tabel.
// =====================================================================

const CONFIG = {
    ROZMIAR_MIASTA: 20,                  // siatka ROZMIAR x ROZMIAR pól
    ROZMIAR_POLA_M: 100,                 // m — bok pola; siatka 20 x 20 = obszar 2 x 2 km (400 ha).
                                         // Skala dzielnicy (mikroskala/lokalna); taką samą wielkość
                                         // oczek dostanie siatka z QGIS (v0.2).
    PROG_PRZEGRZANIA: 30,                // °C — pole cieplejsze jest "przegrzane"

    PROG_WYSOKOSCI_CIENIA: 20,           // m — od tej wysokości obiekt rzuca cień
    KARA_CIENIA: 0,                      // °C dla pola w cieniu. Od C2 = 0 (było -1): modyfikatory LCZ
                                         // opisują całe dzielnice i już zawierają zacienienie ulic,
                                         // a -1°C na ok. 20% pól było większe niż różnice między
                                         // klasami LCZ. Mechanizm zostaje (widok cienia); wróci
                                         // w v0.3 z położeniem Słońca.
    KIERUNEK_CIENIA: { dx: 1, dy: 0 },   // cień pada na pole po prawej (wschód)

    KOSTKA: 24,                          // liczba ścianek kostki "Rzuć kostką"

    MAKS_HISTORIA_POLA: 20,              // punktów historii temperatury jednego pola
    MAKS_HISTORIA_MIASTA: 100,           // punktów historii średniej temperatury miasta
    MAKS_UNDO: 50,                       // operacji w stosie Cofnij

    ROZMIARY_KOMORKI: [24, 32, 40, 48, 56, 64, 72],   // px — kroki zoomu
    DOMYSLNY_ROZMIAR_KOMORKI: 40,

    FORMAT_ZAPISU: "uhi-simulator",
    WERSJA_ZAPISU: 7,                    // 7: materiały dachu i nawierzchni pola; 6: anomalie wywołane ręcznie; 5: parametry zmienione ręcznie; 4: georeferencja (import z QGIS); 3: ziarno i stan losowania;
                                         // 2: dzielnice jako obiekty (w wersji 1 pole.district = nazwa typu)

    // Pogoda dnia (tury) t używa liczb losowych o numerach
    // t * LOSOWANIA_POGODY_NA_DZIEN ... w strumieniu POGODA, więc nie zależy
    // od edycji ani od tego, ile razy przeliczono model. Zapas na przyszłe
    // zmienne pogodowe (dziś losujemy 2: zachmurzenie i wiatr).
    LOSOWANIA_POGODY_NA_DZIEN: 16,

    // Rozruch (spin-up) po wygenerowaniu lub wczytaniu miasta: kroki
    // bezwładności bez upływu czasu, aż największa zmiana temperatury
    // w kroku spadnie poniżej tolerancji (°C) albo skończy się limit.
    TOLERANCJA_ROZRUCHU: 0.0001,
    MAKS_ITERACJI_ROZRUCHU: 1000,

    MAKS_DLUGOSC_NAZWY_DZIELNICY: 40,    // znaków w nazwie dzielnicy wpisanej przez użytkownika

    // Kalendarz: jedna tura = jeden dzień prawdziwego kalendarza (z latami
    // przestępnymi). Nowa symulacja zaczyna się w tym dniu (tura 0);
    // 1 czerwca = początek lata meteorologicznego.
    DATA_STARTOWA: "2026-06-01"
};

// --- Tło klimatyczne ------------------------------------------------------------
// Temperatura tła w dniu roku d (1 = 1 stycznia):
//
//   T_tło(d) = srednia + amplituda · cos(2π · (d − dzienMaksimum) / 365,25)
//
// Parametry dopasowane metodą najmniejszych kwadratów do 12 norm średniej
// miesięcznej temperatury powietrza (normyMiesieczne, wartości w środkach
// miesięcy). Błąd dopasowania: RMSE 0,36°C, największy 0,80°C (sierpień).
// Druga harmoniczna nie zmniejsza błędu, więc wystarcza jedna sinusoida.
//
// UWAGA: to średnia DOBOWA temperatura POWIETRZA na stacji poza zwartą
// zabudową — ta sama zmienna, którą liczy model (docs/model.md, rozdz. 2).
// Temperatura powierzchni (LST) dojdzie w v0.4 jako osobny zestaw parametrów.

const KLIMAT_TLA = {
    stacja: "Warszawa-Okęcie (WMO 12375; 52,16°N 20,96°E; 107 m n.p.m.)",
    okres: "1991–2020",
    zrodlo: "Normy WMO 1991–2020 dla stacji 12375 (JMA ClimatView, dane IMGW-PIB)",
    normyMiesieczne: [-1.5, -0.4, 3.2, 9.2, 14.3, 17.7, 19.7, 19.1, 14.0, 8.6, 3.9, -0.1],   // °C, I–XII

    srednia: 9.02,           // °C — średnia roczna
    amplituda: 10.69,        // °C — połowa różnicy między najcieplejszym a najzimniejszym dniem
    dzienMaksimum: 197.8     // dzień roku z najwyższą temperaturą tła (ok. 17 lipca)
};

// --- Wymiana ciepła z sąsiadami (dyfuzja) -----------------------------------
// W każdym kroku czasu pole wymienia ciepło z ośmioma sąsiadami:
//
//   ΔT_i = k · Σ_j w_j · (T_j − T_i)
//
// k = WSPOLCZYNNIK_DYFUZJI (na krok = dzień), w_j = waga kierunku
// (KIERUNKI_SASIADOW). Ciepło płynie od cieplejszego do chłodniejszego,
// więc duże skupisko jednego terenu nie "wzmacnia samo siebie", a żadna
// temperatura nie wychodzi poza zakres temperatur równowagowych.
//
// Stabilność schematu jawnego (brak oscylacji): (1 − b) + k · Σw ≤ 1 dla
// każdego pola, czyli k ≤ b_min / 6 (Σw = 6). Przy najmniejszej
// bezwładności (tereny lądowe, b = 1,2 / 3,2 = 0,375) granica to ≈ 0,0625;
// przyjęte 0,03 ma zapas. Pilnuje tego test (tests/dyfuzja.test.js).
// WARTOŚĆ UMOWNA — do kalibracji (v0.4).
//
// Pola poza siatką (brzeg) mają temperaturę terenu podmiejskiego — teren
// otwarty / niska roślinność (LCZ D), względem którego liczy się ΔT miasta.
// Jego temperatura równowagowa = tło + pogoda + MODYFIKATOR_BRZEGU (z definicji
// 0), a temperatura dochodzi do niej z bezwładnością, tym samym wzorem co pola
// miasta: b = POJEMNOSC_BRZEGU / (POJEMNOSC_BRZEGU + 2).
//
// Bezwładność brzegu jest konieczna: bez niej odniesienie zmieniało się
// natychmiast z pogodą, a miasto powoli, więc ΔT rosło przy silnym wietrze
// i dużym zachmurzeniu (rok symulacji: ΔT +3,1°C przy silnym wietrze, +1,4°C
// bez wiatru) — odwrotnie niż w rzeczywistości. WARTOŚĆ UMOWNA, dobrana tak,
// żeby teren podmiejski reagował na pogodę mniej więcej tak samo jak miasto
// i samo przesunięcie temperatury przez pogodę nie zmieniało ΔT. Od D1
// wiatr i chmury osłabiają wyspę ciepła WPROST — mnożnikiem modyfikatorów
// terenu (natezenieUHI w ZACHMURZENIE / WIATR), z właściwym znakiem.
// Od C2 tereny lądowe miasta mają tę samą pojemność (1,2), więc reagują na
// pogodę tak samo jak brzeg; inaczej reaguje tylko woda (2,5). Pojemność
// brzegu pozostaje umowna — do kalibracji (v0.4).
// Wrażliwość zmierzona PRZED C2 (umowne modyfikatory i różne pojemności
// terenów; rok, ziarno 374698051, ΔT silny wiatr / brak wiatru, odch. std ΔT):
//   brak bezwładności: 2,65 / 0,85 °C, sd 1,09 °C
//   pojemność 0,7:     2,06 / 1,33 °C, sd 0,42 °C
//   pojemność 1,2:     1,78 / 1,55 °C, sd 0,13 °C   <- przyjęte

const WYMIANA_CIEPLA = {
    WSPOLCZYNNIK_DYFUZJI: 0.03,
    MODYFIKATOR_BRZEGU: 0,
    POJEMNOSC_BRZEGU: 1.2
};

// Sąsiedztwo Moore'a: [dy, dx, waga]. Sąsiedzi po przekątnej wpływają o połowę słabiej.
const KIERUNKI_SASIADOW = [
    [-1,  0, 1], [1,  0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, 0.5], [-1, 1, 0.5], [1, -1, 0.5], [1, 1, 0.5]
];

// --- Klimat: klucz -> modyfikator (°C), waga losowania, natężenie UHI ----------
// Nazwy tekstowe są w translations.js pod tymi samymi kluczami.
//
// modyfikator — przesunięcie temperatury całego obszaru (miasta i terenu
//   podmiejskiego). Dla zachmurzenia to wartość LETNIA; zmienia się w ciągu
//   roku jak tło (modyfikatorZachmurzenia w simulation.js):
//     M_chm(d) = modyfikator · cos(2π · (d − dzienMaksimum) / 365,25)
//   Latem bezchmurnie = cieplej (słońce), zimą bezchmurnie = zimniej
//   (wypromieniowanie nocą), wiosną i jesienią ok. 0. Wcześniej chmury
//   działały tak samo cały rok, więc pogodna zima była najcieplejsza.
//   SZACUNEK (kierunek zgodny z klimatologią, wartość umowna).
//
// natezenieUHI — WZGLĘDNA siła wyspy ciepła przy danej pogodzie. Kontrast
//   miasto–teren podmiejski jest największy przy ciszy i bezchmurnym niebie,
//   a zanika przy silnym wietrze i pełnym zachmurzeniu (Oke 1998:
//   ΔT ∝ U^(−1/2) · (1 − k·N²); Kłysik i Fortuniak 1999 — Łódź).
//   Wiatr: U ≈ 1 / 2 / 4 / 7 m/s → U^(−1/2) = 1 / 0,71 / 0,50 / 0,38.
//   Chmury: N ≈ 0,2 / 0,5 / 0,9, k = 0,8 → 1 − kN² = 0,97 / 0,80 / 0,35.
//   Model mnoży modyfikatory terenu przez iloczyn tych liczb PODZIELONYCH
//   przez ich średnią ważoną wagami losowania (wspolczynnikUHI), więc średnio
//   w roku modyfikatory LCZ (zmierzone dla wszystkich pogód) się nie zmieniają.
//   SZACUNEK z literatury — do kalibracji (v0.4).

const ZACHMURZENIE = {
    lowClouds:    { modyfikator:  2, waga: 1, natezenieUHI: 0.97 },
    mediumClouds: { modyfikator:  0, waga: 1, natezenieUHI: 0.80 },
    highClouds:   { modyfikator: -2, waga: 1, natezenieUHI: 0.35 }
};

const WIATR = {
    noWind:     { modyfikator:  2, waga: 1, natezenieUHI: 1.00 },
    weakWind:   { modyfikator:  1, waga: 1, natezenieUHI: 0.71 },
    mediumWind: { modyfikator:  0, waga: 1, natezenieUHI: 0.50 },
    strongWind: { modyfikator: -2, waga: 1, natezenieUHI: 0.38 }
};

// --- Trwałość pogody ---------------------------------------------------------
// Pogoda nie zmienia się co dzień niezależnie: układy baryczne trwają
// zwykle kilka dni. Każdego dnia z prawdopodobieństwem TRWALOSC zostaje
// pogoda z poprzedniego dnia, a w pozostałych przypadkach jest losowana
// na nowo (wagami z tabel powyżej, więc częstość stanów się nie zmienia).
// Przy 0,6 nowe losowanie wypada średnio co 2,5 dnia — rząd wielkości
// trwania typów cyrkulacji nad Polską. SZACUNEK — do zastąpienia danymi
// IMGW / ERA5 (v0.2).
const POGODA = {
    TRWALOSC: 0.6
};

// --- Anomalia synoptyczna temperatury ---------------------------------------
// Napływ mas powietrza (ciepłych lub zimnych) przesuwa temperaturę całego
// obszaru o kilka stopni na wiele dni — tego klasy zachmurzenia i wiatru
// (±2°C) nie oddają. Anomalia to proces autoregresyjny AR(1):
//
//   a(t) = φ · a(t − 1) + σ(d) · √(1 − φ²) · ε(t),   ε ~ N(0, 1)
//
// liczony w postaci ustandaryzowanej (z o odch. std. 1) i skalowany
// odchyleniem σ(d), które zmienia się w ciągu roku jak tło:
//
//   σ(d) = (SD_LATO + SD_ZIMA)/2 + (SD_LATO − SD_ZIMA)/2 · cos(2π · (d − dzienMaksimum) / 365,25)
//
// Zimą zmienność jest większa (adwekcja mroźnego powietrza z wschodu
// i łagodnego znad Atlantyku). Razem z modyfikatorami pogody daje to
// odchylenie std. anomalii średniej dobowej ok. 2,5–3°C latem i 4–4,5°C
// zimą oraz autokorelację dzień–dzień ok. 0,8 — rząd wielkości obserwowany
// w Polsce. SZACUNEK — do zastąpienia danymi IMGW / ERA5 (v0.2).
// Anomalia działa tylko przy pogodzie losowej; pogoda ustawiona ręcznie
// opisuje typowy dzień (anomalia = 0). Działa tak samo na miasto i teren
// podmiejski, więc nie zmienia ΔT.
const ANOMALIA = {
    SD_LATO: 2.2,          // °C — odch. std. anomalii w VI–VIII
    SD_ZIMA: 3.8,          // °C — w XII–II
    AUTOKORELACJA: 0.8,    // φ — dzień do dnia
    OKNO_DNI: 80           // ile dni wstecz sumować (φ^80 ≈ 2·10⁻⁸)
};

// --- Anomalie wywołane ręcznie (zakładka „Anomalie”) ---------------------------
// Fala upałów / mrozów o zadanej sile, dacie początku i czasie trwania.
// W dniach jej trwania ZASTĘPUJE losową anomalię synoptyczną (kilka anomalii
// w tym samym dniu się sumuje) i opcjonalnie wymusza pogodę (np. wyż:
// bezchmurnie i bez wiatru — wtedy wyspa ciepła jest najsilniejsza).
// Gotowe wzorce to rzędy wielkości: średnia dobowa w czasie fal upałów
// w Polsce bywa o 5–8°C wyższa od normy, w czasie fal mrozów o 8–12°C niższa.
const WZORCE_ANOMALII = {
    heatWave: { wartosc: 6,  dni: 7,  pogoda: { zachmurzenie: "lowClouds", wiatr: "noWind" } },
    coldWave: { wartosc: -9, dni: 7,  pogoda: { zachmurzenie: "lowClouds", wiatr: "weakWind" } },
    warmSpell: { wartosc: 3, dni: 14, pogoda: null },
    coolSpell: { wartosc: -3, dni: 14, pogoda: null }
};

// --- Losowe fale upałów i mrozów (szansa na sezon) ----------------------------
// Proces AR(1) (ANOMALIA) prawie nie daje kilkudniowych ekstremów: anomalia
// powyżej +6°C to ok. 0,3% letnich dni, seria ≥ 3 dni powyżej +4°C — raz na
// 2–3 lata. Rzeczywisty rozkład ma „cięższe ogony”, a fale upałów zdarzają
// się w Polsce częściej. Dlatego osobno losujemy zdarzenia:
//
//   w każdym sezonie (lato VI–VIII / zima XII–II) z prawdopodobieństwem
//   szansa [%] zdarza się JEDNA fala; jej początek, czas trwania
//   (dniMin–dniMax) i siła (silaMin–silaMax, °C) są losowane równomiernie.
//
// W czasie fali jej siła zastępuje anomalię AR(1), a pogoda jest wymuszona
// (wyż). Fala zależy tylko od ziarna i roku (strumień ANOMALIE), więc
// scenariusze A/B mają te same fale. Anomalie wywołane ręcznie mają
// pierwszeństwo przed losowymi. Przy pogodzie ustawionej ręcznie losowych
// fal nie ma (jak losowej anomalii).
// SZACUNEK: rzędy wielkości (średnia dobowa w czasie fal upałów o 4–8°C
// powyżej normy, fal mrozów o 6–12°C poniżej) — do zastąpienia statystyką
// fal z danych IMGW (v0.2).
const LOSOWE_ANOMALIE = {
    heatWave: {
        pora: "summer", szansa: 60, silaMin: 4, silaMax: 8, dniMin: 3, dniMax: 10,
        pogoda: { zachmurzenie: "lowClouds", wiatr: "noWind" }
    },
    coldWave: {
        pora: "winter", szansa: 40, silaMin: -12, silaMax: -6, dniMin: 3, dniMax: 10,
        pogoda: { zachmurzenie: "lowClouds", wiatr: "weakWind" }
    }
};

const LIMITY_ANOMALII = {
    MAKS_WARTOSC: 20,      // °C (w obie strony)
    MAKS_DNI: 365,
    MAKS_LICZBA: 50
};

// --- Pory roku (meteorologiczne) ------------------------------------------------
// Pora roku wynika z miesiąca: wiosna III–V, lato VI–VIII, jesień IX–XI,
// zima XII–II. Część pory (początek / środek / koniec) to jej pierwszy,
// drugi i trzeci miesiąc. Pory służą już tylko do opisu (status, raporty)
// — na temperaturę wpływa tło klimatyczne (KLIMAT_TLA), a nie stałe skoki.
// Wcześniej rok miał 4 x 91 = 364 dni, a każda część pory dodawała stałą
// (np. środek zimy -8°C przy bazie 25°C, czyli ok. 17°C w środku zimy).

const KOLEJNOSC_POR = ["spring", "summer", "autumn", "winter"];
const FAZY_PORY = ["early", "mid", "late"];

// Pierwszy miesiąc każdej pory (1 = styczeń).
const POCZATEK_PORY = { spring: 3, summer: 6, autumn: 9, winter: 12 };

// --- Skala kolorów widoku temperatury ----------------------------------------
// Pole o temperaturze T dostaje kolor pierwszego przedziału, dla którego T < do.
// Legenda na mapie jest generowana z tej samej tabeli.

// Widok temperatury koloruje pola według ΔT = T − T_odniesienia, czyli o ile
// pole jest cieplejsze lub chłodniejsze od terenu podmiejskiego
// (temperaturaOdniesienia() w simulation.js). Skala dywergentna: niebieski
// = chłodniej, biały = jak odniesienie, czerwony = cieplej. Dzięki temu
// rozkład przestrzenny jest czytelny o każdej porze roku (wcześniej skala
// bezwzględna od 15 do 35°C dawała zimą jeden kolor dla całego miasta).
// Pole o ΔT dostaje kolor pierwszego przedziału, dla którego ΔT < do.

// Progi dobrane do skali średniej dobowej temperatury powietrza (od C2):
// różnice między klasami LCZ to dziesiąte części stopnia do ok. 1°C.
// (Wcześniej, przy umownych modyfikatorach do +8°C: ±0,5 / 2 / 4 / 6°C.)
const SKALA_DELTA_T = [
    { do: -1.5,     kolor: "#1e3a8a" },
    { do: -1,       kolor: "#2563eb" },
    { do: -0.5,     kolor: "#60a5fa" },
    { do: -0.1,     kolor: "#bfdbfe" },
    { do: 0.1,      kolor: "#e2e8f0" },
    { do: 0.5,      kolor: "#fecaca" },
    { do: 1,        kolor: "#f87171" },
    { do: 1.5,      kolor: "#dc2626" },
    { do: Infinity, kolor: "#7f1d1d" }
];

// --- Kolory dzielnic (widok "Dzielnice" na mapie) ----------------------------
// Nowa dzielnica dostaje pierwszy kolor z palety, którego nie używa żadna
// istniejąca dzielnica; gdy paleta się skończy, kolory zaczynają się powtarzać.
// Kolor jest zapisywany razem z dzielnicą, więc po wczytaniu mapy się nie zmienia.

const PALETA_DZIELNIC = [
    "#e11d48", "#2563eb", "#16a34a", "#d97706", "#7c3aed",
    "#0891b2", "#db2777", "#65a30d", "#ea580c", "#4f46e5"
];

const KOLOR_BEZ_DZIELNICY = "#475569";
