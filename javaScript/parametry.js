// =====================================================================
// parametry.js — opis parametrów modelu dla zakładki „Parametry”
//
// Listę parametrów, zakresy, jednostki i wartości domyślne podaje model
// (uhi/parametry.py); on też sprawdza i stosuje zmiany. Tutaj są tylko
// etykiety i krok strzałek w polach formularza.
//
// stan.parametry = { id: wartość } — tylko parametry RÓŻNE od domyślnych.
// =====================================================================

const GRUPY_PARAMETROW = ["tlo", "wymiana", "pogoda", "anomalie", "progi", "materialy", "teren"];

// Id parametru to "grupa.nazwa" albo "grupa.obiekt.nazwa" (np. "teren.block.lato").
// Klucz tabeli: cały id albo "grupa.*.nazwa". Bez pola krok: 0.1.
const OPISY_PARAMETROW = {
    "tlo.srednia":                  { pl: "Średnia roczna tła", en: "Background annual mean" },
    "tlo.amplituda":                { pl: "Amplituda roczna tła", en: "Background annual amplitude" },
    "tlo.dzienMaksimum":            { pl: "Dzień roku z maksimum tła", en: "Day of year of the background maximum" },

    "wymiana.dyfuzja":              { pl: "Współczynnik wymiany z sąsiadami k", en: "Neighbour exchange coefficient k", krok: 0.005 },
    "wymiana.wagaNaroznikow":       { pl: "Waga sąsiadów narożnych", en: "Weight of diagonal neighbours", krok: 0.05 },
    "wymiana.pojemnoscBrzegu":      { pl: "Bezwładność terenu podmiejskiego C", en: "Suburban inertia C" },
    "wymiana.modyfikatorBrzegu":    { pl: "Modyfikator terenu podmiejskiego", en: "Suburban modifier" },

    "pogoda.trwalosc":              { pl: "Trwałość pogody (szansa powtórzenia wczorajszej)", en: "Weather persistence (chance of repeating yesterday)", krok: 0.05 },
    "pogoda.anomaliaLato":          { pl: "Wahania temperatury latem (odch. std. anomalii)", en: "Summer temperature variability (anomaly std. dev.)" },
    "pogoda.anomaliaZima":          { pl: "Wahania temperatury zimą (odch. std. anomalii)", en: "Winter temperature variability (anomaly std. dev.)" },
    "pogoda.anomaliaAutokorelacja": { pl: "Pamięć anomalii z dnia na dzień φ", en: "Day-to-day anomaly memory φ", krok: 0.01 },
    "pogoda.*.modyfikator":         { pl: "modyfikator", en: "modifier" },
    "pogoda.*.natezenieUHI":        { pl: "względne natężenie wyspy ciepła", en: "relative heat island strength", krok: 0.01 },
    "pogoda.*.waga":                { pl: "waga losowania", en: "draw weight", krok: 1 },

    "anomalie.*.szansa":            { pl: "szansa na sezon", en: "chance per season", krok: 1 },
    "anomalie.*.silaMin":           { pl: "siła od", en: "strength from", krok: 0.5 },
    "anomalie.*.silaMax":           { pl: "siła do", en: "strength to", krok: 0.5 },
    "anomalie.*.dniMin":            { pl: "czas trwania od", en: "duration from", krok: 1 },
    "anomalie.*.dniMax":            { pl: "czas trwania do", en: "duration to", krok: 1 },

    "progi.przegrzanie":            { pl: "Próg przegrzania pola", en: "Overheating threshold", krok: 0.5 },
    "progi.wysokoscCienia":         { pl: "Wysokość rzucająca cień", en: "Height that casts a shadow", krok: 1 },
    "progi.karaCienia":             { pl: "Kara za cień", en: "Shadow penalty" },

    "materialy.wplywAlbedoLato":    { pl: "Ochłodzenie latem przy wzroście albedo o 1", en: "Summer cooling per albedo increase of 1" },
    "materialy.wplywAlbedoZima":    { pl: "Ochłodzenie zimą przy wzroście albedo o 1", en: "Winter cooling per albedo increase of 1" },
    "materialy.*.albedo":           { pl: "albedo", en: "albedo", krok: 0.01 },
    "materialy.*.chlodzenie":       { pl: "chłodzenie parowaniem latem", en: "summer evaporative cooling" },

    "teren.*.lato":                 { pl: "Modyfikator lata (VI–VIII)", en: "Summer modifier (Jun–Aug)" },
    "teren.*.zima":                 { pl: "Modyfikator zimy (XII–II)", en: "Winter modifier (Dec–Feb)" },
    "teren.*.pojemnosc":            { pl: "Bezwładność C", en: "Inertia C" },
    "teren.*.minWysokosc":          { pl: "Wysokość minimalna", en: "Minimum height", krok: 1 },
    "teren.*.maxWysokosc":          { pl: "Wysokość maksymalna", en: "Maximum height", krok: 1 }
};

// Wpływ zachmurzenia zmienia znak zimą, więc ma dokładniejszy opis niż wiatr.
const OPIS_MODYFIKATORA_CHMUR = { pl: "modyfikator latem (zimą przeciwny znak)", en: "summer modifier (opposite sign in winter)" };

// Klucz tłumaczenia obiektu, którego dotyczy parametr (np. "clouds.lowClouds").
// Typ terenu go nie ma: jego nazwa jest w nagłówku podsekcji.
function tekstObiektu(grupa, obiekt) {
    switch (obiekt && grupa) {
        case "pogoda": return (DANE.zachmurzenie.includes(obiekt) ? "clouds." : "winds.") + obiekt;
        case "anomalie": return "randomAnomalies." + obiekt;
        case "materialy": return (Object.hasOwn(MATERIALY.dach, obiekt) ? "roofs." : "pavements.") + obiekt;
        default: return undefined;
    }
}

// { id, min, max, jednostka, calkowita, domyslna, grupa, obiekt, krok, etykieta: { pl, en, tekst } }
const PARAMETRY = DANE.parametry.map((p) => {
    const czesci = p.id.split(".");
    const grupa = czesci[0];
    const obiekt = czesci.length === 3 ? czesci[1] : null;
    const nazwa = czesci.at(-1);

    // Parametr dopisany w modelu bez opisu tutaj pokaże się pod swoim id.
    const opis = OPISY_PARAMETROW[p.id] ?? OPISY_PARAMETROW[`${grupa}.*.${nazwa}`] ?? { pl: p.id, en: p.id };
    const { pl, en } = nazwa === "modyfikator" && DANE.zachmurzenie.includes(obiekt) ? OPIS_MODYFIKATORA_CHMUR : opis;

    return { ...p, grupa, obiekt, krok: opis.krok ?? 0.1, etykieta: { pl, en, tekst: tekstObiektu(grupa, obiekt) } };
});

const PARAMETRY_PO_ID = Object.fromEntries(PARAMETRY.map(p => [p.id, p]));

// Typ terenu, którego dotyczy parametr "teren.<id>.<pole>" (albo null).
function terenParametru(parametr) {
    return parametr.grupa === "teren" ? znajdzTeren(parametr.obiekt) : null;
}

// Wartość, z którą model liczy w tej chwili.
function wartoscParametru(id) {
    return stan.parametry[id] ?? PARAMETRY_PO_ID[id].domyslna;
}

function liczbaZmienionychParametrow() {
    return Object.keys(stan.parametry).length;
}
