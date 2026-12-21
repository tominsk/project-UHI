// =====================================================================
// config.js — ustawienia wyglądu i dane modelu potrzebne stronie
//
// Liczby modelu są w Pythonie (uhi/config.py, teren.py, materialy.py).
// Serwer przesyła je jako obiekt DANE (skrypt /dane.js, uhi/aplikacja.py),
// więc nie ma tu ich kopii. Poniżej tylko to, co dotyczy samego interfejsu.
// =====================================================================

const CONFIG = {
    ...DANE.config,                      // ROZMIAR_MIASTA, ROZMIARY_MIASTA, ROZMIARY_GOTOWYCH_MIAST, ROZMIAR_POLA_M, MAKS_DLUGOSC_NAZWY_DZIELNICY

    KOSTKA: 24,                          // liczba ścianek kostki "Rzuć kostką"

    ROZMIARY_KOMORKI: [8, 12, 16, 24, 32, 40, 48, 56, 64, 72],   // px — kroki zoomu
    NAJMNIEJSZA_KOMORKA: 4,              // px — przy dopasowaniu mapy do małego okna
    DOMYSLNE_ROZMIARY_KOMORKI: { 20: 40, 40: 24, 60: 12, 100: 8 },    // bok siatki -> px
    MAKS_LICZBA_TUR: 3653,               // 10 lat symulacji (z latami przestępnymi)
    MAKS_POL_Z_POSWIATA: 10,             // przy większym zaznaczeniu pola mają samą ramkę
    NAJMNIEJSZA_KOMORKA_Z_LICZBA: 24     // px — w mniejszych polach nie widać temperatury
};

// --- Skala kolorów widoku temperatury ----------------------------------------
// Widok temperatury koloruje pola według ΔT = T − T_odniesienia, czyli o ile
// pole jest cieplejsze lub chłodniejsze od terenu podmiejskiego. Skala
// dywergentna: niebieski = chłodniej, biały = jak odniesienie, czerwony =
// cieplej. Pole dostaje kolor pierwszego przedziału, dla którego ΔT < do.
// Legenda na mapie jest generowana z tej samej tabeli.
//
// Progi dobrane do średniej dobowej temperatury powietrza: różnice między
// klasami LCZ to dziesiąte części stopnia do ok. 1°C. Tę samą skalę ma
// wtyczka QGIS (qgis/symulator_uhi/typy.py; pilnuje tego test_aplikacja.py).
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

// Dzień i noc: kontrasty są ok. 2 razy większe niż w średniej dobowej, więc
// te same kolory mają dwa razy szersze przedziały.
const SKALA_DELTA_T_DOBA = SKALA_DELTA_T.map(p => ({ ...p, do: p.do * 2 }));

// Pola bez dzielnicy w widoku "Dzielnice" (kolory dzielnic nadaje model).
const KOLOR_BEZ_DZIELNICY = "#475569";
