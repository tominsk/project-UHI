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
    TEMPERATURA_BAZOWA: 25,              // °C
    PROG_PRZEGRZANIA: 30,                // °C — pole cieplejsze jest "przegrzane"

    PROG_WYSOKOSCI_CIENIA: 20,           // m — od tej wysokości obiekt rzuca cień
    KARA_CIENIA: -1,                     // °C dla pola w cieniu
    KIERUNEK_CIENIA: { dx: 1, dy: 0 },   // cień pada na pole po prawej (wschód)

    KOSTKA: 24,                          // liczba ścianek kostki "Rzuć kostką"

    MAKS_HISTORIA_POLA: 20,              // punktów historii temperatury jednego pola
    MAKS_HISTORIA_MIASTA: 100,           // punktów historii średniej temperatury miasta
    MAKS_UNDO: 50,                       // operacji w stosie Cofnij

    ROZMIARY_KOMORKI: [24, 32, 40, 48, 56, 64, 72],   // px — kroki zoomu
    DOMYSLNY_ROZMIAR_KOMORKI: 40,

    FORMAT_ZAPISU: "uhi-simulator",
    WERSJA_ZAPISU: 3,                    // 3: ziarno i stan losowania; 2: dzielnice jako obiekty (w wersji 1 pole.district = nazwa typu)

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

    // Kalendarz: jedna tura = jeden dzień. Pory roku następują po sobie
    // (KOLEJNOSC_POR), każda trwa DNI_W_PORZE dni, rok ma 4 x 91 = 364 dni.
    DNI_W_PORZE: 91,
    POCZATKOWA_PORA: "summer",           // pora, od której zaczyna się nowa symulacja (tura 0 = jej pierwszy dzień)
    ROK_STARTOWY: 1                      // numer roku w turze 0
};

// Sąsiedztwo Moore'a: [dy, dx, waga]. Sąsiedzi po przekątnej wpływają o połowę słabiej.
const KIERUNKI_SASIADOW = [
    [-1,  0, 1], [1,  0, 1], [0, -1, 1], [0, 1, 1],
    [-1, -1, 0.5], [-1, 1, 0.5], [1, -1, 0.5], [1, 1, 0.5]
];

// --- Klimat: klucz -> modyfikator (°C) i waga losowania ----------------------
// Nazwy tekstowe są w translations.js pod tymi samymi kluczami.

const ZACHMURZENIE = {
    lowClouds:    { modyfikator:  2, waga: 1 },
    mediumClouds: { modyfikator:  0, waga: 1 },
    highClouds:   { modyfikator: -2, waga: 1 }
};

const WIATR = {
    noWind:     { modyfikator:  2, waga: 1 },
    weakWind:   { modyfikator:  1, waga: 1 },
    mediumWind: { modyfikator:  0, waga: 1 },
    strongWind: { modyfikator: -2, waga: 1 }
};

// Pory roku następują po sobie w tej kolejności i po zimie znów jest wiosna.
const KOLEJNOSC_POR = ["spring", "summer", "autumn", "winter"];

// Każda pora dzieli się na trzy równe części (91 dni: 31 + 30 + 30), a każda
// część ma własny wpływ na temperaturę (°C). Wartość "mid" to dotychczasowy
// modyfikator pory (wiosna -2, lato +4, jesień 0, zima -8); początek i koniec
// układają się tak, żeby przejścia między porami były płynne:
// ... jesień koniec -3 -> zima początek -5, zima koniec -6 -> wiosna początek -5, lato koniec +3 -> jesień początek +1 ...
const FAZY_PORY = ["early", "mid", "late"];

const PORY_ROKU = {
    spring: { fazy: { early: -5, mid: -2, late:  1 } },
    summer: { fazy: { early:  2, mid:  4, late:  3 } },
    autumn: { fazy: { early:  1, mid:  0, late: -3 } },
    winter: { fazy: { early: -5, mid: -8, late: -6 } }
};

// --- Skala kolorów widoku temperatury ----------------------------------------
// Pole o temperaturze T dostaje kolor pierwszego przedziału, dla którego T < do.
// Legenda na mapie jest generowana z tej samej tabeli.

const SKALA_TEMPERATURY = [
    { do: 15,       kolor: "#2563eb" },
    { do: 20,       kolor: "#0891b2" },
    { do: 25,       kolor: "#16a34a" },
    { do: 30,       kolor: "#ca8a04" },
    { do: 35,       kolor: "#ea580c" },
    { do: Infinity, kolor: "#dc2626" }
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
