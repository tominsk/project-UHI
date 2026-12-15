// =====================================================================
// parametry.js — ręczna zmiana parametrów modelu (zakładka „Parametry”)
//
// Każdy parametr, który wpływa na obliczenia, ma tu jeden wpis: skąd się
// go czyta (obiekt z config.js / terrain.js i nazwa pola), zakres i jednostkę.
// Zmiana parametru zmienia WPROST te obiekty (CONFIG, KLIMAT_TLA,
// WYMIANA_CIEPLA, ZACHMURZENIE, WIATR, POGODA, ANOMALIA, KIERUNKI_SASIADOW, typyTerenu),
// więc reszta modelu nie musi o niczym wiedzieć.
//
// Jedynym źródłem prawdy jest stan.parametry = { id: wartość } — tylko
// parametry RÓŻNE od domyślnych. zastosujParametry() zawsze zaczyna od
// wartości domyślnych (DOMYSLNE_PARAMETRY, migawka z chwili wczytania
// skryptu) i dopiero na nie nakłada zmiany, więc kolejność zmian nie ma
// znaczenia, a „Przywróć domyślne” to zastosujParametry({}).
//
// Ten sam format { id: wartość } ma pole "parametry" w scenariuszach
// (narzedzia/uruchom.js) i w pliku zapisu mapy (wersja 5).
//
// UWAGA: parametry zmienione ręcznie nie mają źródła w literaturze. Wyniki
// z nimi nadają się do analizy wrażliwości i eksperymentów, a w pracy trzeba
// je podawać razem z listą zmian (zapis mapy i metadane.json ją zawierają).
//
// Nie ma tu parametrów zarezerwowanych na v0.3 (teren.albedo,
// przepuszczalnoscWiatru) — dziś niczego nie zmieniają.
// =====================================================================

// Wpis: { id, grupa, obiekt(), pole, min, max, krok, jednostka, etykieta {pl, en} }
// albo (dla typów terenu) obiekt() zwraca teren, a pole to ścieżka "modyfikator.lato".
// Wagi narożnych sąsiadów mają własne odczytaj/ustaw (zmieniają 4 wpisy tablicy).
const GRUPY_PARAMETROW = ["tlo", "wymiana", "pogoda", "anomalie", "progi", "materialy", "teren"];

function wpisParametru(id, grupa, obiekt, pole, zakres, etykieta) {
    return {
        id,
        grupa,
        min: zakres.min,
        max: zakres.max,
        krok: zakres.krok ?? "any",
        jednostka: zakres.jednostka ?? "",
        calkowita: zakres.calkowita === true,
        etykieta,
        odczytaj: () => pole.split(".").reduce((o, czesc) => o[czesc], obiekt()),
        ustaw: (wartosc) => {
            const czesci = pole.split(".");
            const ostatnia = czesci.pop();
            czesci.reduce((o, czesc) => o[czesc], obiekt())[ostatnia] = wartosc;
        }
    };
}

const PARAMETRY = [
    // --- tło klimatyczne (config.js, KLIMAT_TLA) ---
    wpisParametru("tlo.srednia", "tlo", () => KLIMAT_TLA, "srednia",
        { min: -30, max: 40, krok: 0.1, jednostka: "°C" },
        { pl: "Średnia roczna tła", en: "Background annual mean" }),
    wpisParametru("tlo.amplituda", "tlo", () => KLIMAT_TLA, "amplituda",
        { min: 0, max: 30, krok: 0.1, jednostka: "°C" },
        { pl: "Amplituda roczna tła", en: "Background annual amplitude" }),
    wpisParametru("tlo.dzienMaksimum", "tlo", () => KLIMAT_TLA, "dzienMaksimum",
        { min: 1, max: 366, krok: 0.1, jednostka: "d" },
        { pl: "Dzień roku z maksimum tła", en: "Day of year of the background maximum" }),

    // --- wymiana ciepła i teren podmiejski (config.js, WYMIANA_CIEPLA) ---
    wpisParametru("wymiana.dyfuzja", "wymiana", () => WYMIANA_CIEPLA, "WSPOLCZYNNIK_DYFUZJI",
        { min: 0, max: 1, krok: 0.005, jednostka: "1/d" },
        { pl: "Współczynnik wymiany z sąsiadami k", en: "Neighbour exchange coefficient k" }),
    {
        id: "wymiana.wagaNaroznikow",
        grupa: "wymiana",
        min: 0,
        max: 1,
        krok: 0.05,
        jednostka: "",
        calkowita: false,
        etykieta: { pl: "Waga sąsiadów narożnych", en: "Weight of diagonal neighbours" },
        odczytaj: () => KIERUNKI_SASIADOW.find(([dy, dx]) => dy && dx)[2],
        ustaw: (wartosc) => {
            for (const kierunek of KIERUNKI_SASIADOW) {
                if (kierunek[0] && kierunek[1]) {
                    kierunek[2] = wartosc;
                }
            }
        }
    },
    wpisParametru("wymiana.pojemnoscBrzegu", "wymiana", () => WYMIANA_CIEPLA, "POJEMNOSC_BRZEGU",
        { min: 0, max: 100, krok: 0.1 },
        { pl: "Bezwładność terenu podmiejskiego C", en: "Suburban inertia C" }),
    wpisParametru("wymiana.modyfikatorBrzegu", "wymiana", () => WYMIANA_CIEPLA, "MODYFIKATOR_BRZEGU",
        { min: -10, max: 10, krok: 0.1, jednostka: "°C" },
        { pl: "Modyfikator terenu podmiejskiego", en: "Suburban modifier" }),

    // --- pogoda (config.js, ZACHMURZENIE, WIATR i POGODA) ---
    wpisParametru("pogoda.trwalosc", "pogoda", () => POGODA, "TRWALOSC",
        { min: 0, max: 0.99, krok: 0.05 },
        { pl: "Trwałość pogody (szansa powtórzenia wczorajszej)", en: "Weather persistence (chance of repeating yesterday)" }),
    wpisParametru("pogoda.anomaliaLato", "pogoda", () => ANOMALIA, "SD_LATO",
        { min: 0, max: 15, krok: 0.1, jednostka: "°C" },
        { pl: "Wahania temperatury latem (odch. std. anomalii)", en: "Summer temperature variability (anomaly std. dev.)" }),
    wpisParametru("pogoda.anomaliaZima", "pogoda", () => ANOMALIA, "SD_ZIMA",
        { min: 0, max: 15, krok: 0.1, jednostka: "°C" },
        { pl: "Wahania temperatury zimą (odch. std. anomalii)", en: "Winter temperature variability (anomaly std. dev.)" }),
    wpisParametru("pogoda.anomaliaAutokorelacja", "pogoda", () => ANOMALIA, "AUTOKORELACJA",
        { min: 0, max: 0.99, krok: 0.01 },
        { pl: "Pamięć anomalii z dnia na dzień φ", en: "Day-to-day anomaly memory φ" }),
    ...Object.keys(ZACHMURZENIE).flatMap(klucz => [
        wpisParametru(`pogoda.${klucz}.modyfikator`, "pogoda", () => ZACHMURZENIE[klucz], "modyfikator",
            { min: -20, max: 20, krok: 0.1, jednostka: "°C" },
            { pl: "modyfikator latem (zimą przeciwny znak)", en: "summer modifier (opposite sign in winter)", tekst: "clouds." + klucz }),
        wpisParametru(`pogoda.${klucz}.natezenieUHI`, "pogoda", () => ZACHMURZENIE[klucz], "natezenieUHI",
            { min: 0, max: 10, krok: 0.01 },
            { pl: "względne natężenie wyspy ciepła", en: "relative heat island strength", tekst: "clouds." + klucz }),
        wpisParametru(`pogoda.${klucz}.waga`, "pogoda", () => ZACHMURZENIE[klucz], "waga",
            { min: 0, max: 100, krok: 1 },
            { pl: "waga losowania", en: "draw weight", tekst: "clouds." + klucz })
    ]),
    ...Object.keys(WIATR).flatMap(klucz => [
        wpisParametru(`pogoda.${klucz}.modyfikator`, "pogoda", () => WIATR[klucz], "modyfikator",
            { min: -20, max: 20, krok: 0.1, jednostka: "°C" },
            { pl: "modyfikator", en: "modifier", tekst: "winds." + klucz }),
        wpisParametru(`pogoda.${klucz}.natezenieUHI`, "pogoda", () => WIATR[klucz], "natezenieUHI",
            { min: 0, max: 10, krok: 0.01 },
            { pl: "względne natężenie wyspy ciepła", en: "relative heat island strength", tekst: "winds." + klucz }),
        wpisParametru(`pogoda.${klucz}.waga`, "pogoda", () => WIATR[klucz], "waga",
            { min: 0, max: 100, krok: 1 },
            { pl: "waga losowania", en: "draw weight", tekst: "winds." + klucz })
    ]),

    // --- losowe fale upałów i mrozów (config.js, LOSOWE_ANOMALIE) ---
    ...Object.keys(LOSOWE_ANOMALIE).flatMap(typ => [
        wpisParametru(`anomalie.${typ}.szansa`, "anomalie", () => LOSOWE_ANOMALIE[typ], "szansa",
            { min: 0, max: 100, krok: 1, jednostka: "%" },
            { pl: "szansa na sezon", en: "chance per season", tekst: "randomAnomalies." + typ }),
        wpisParametru(`anomalie.${typ}.silaMin`, "anomalie", () => LOSOWE_ANOMALIE[typ], "silaMin",
            { min: -20, max: 20, krok: 0.5, jednostka: "°C" },
            { pl: "siła od", en: "strength from", tekst: "randomAnomalies." + typ }),
        wpisParametru(`anomalie.${typ}.silaMax`, "anomalie", () => LOSOWE_ANOMALIE[typ], "silaMax",
            { min: -20, max: 20, krok: 0.5, jednostka: "°C" },
            { pl: "siła do", en: "strength to", tekst: "randomAnomalies." + typ }),
        wpisParametru(`anomalie.${typ}.dniMin`, "anomalie", () => LOSOWE_ANOMALIE[typ], "dniMin",
            { min: 1, max: 90, krok: 1, jednostka: "d", calkowita: true },
            { pl: "czas trwania od", en: "duration from", tekst: "randomAnomalies." + typ }),
        wpisParametru(`anomalie.${typ}.dniMax`, "anomalie", () => LOSOWE_ANOMALIE[typ], "dniMax",
            { min: 1, max: 90, krok: 1, jednostka: "d", calkowita: true },
            { pl: "czas trwania do", en: "duration to", tekst: "randomAnomalies." + typ })
    ]),

    // --- progi i cień (config.js, CONFIG) ---
    wpisParametru("progi.przegrzanie", "progi", () => CONFIG, "PROG_PRZEGRZANIA",
        { min: -50, max: 60, krok: 0.5, jednostka: "°C" },
        { pl: "Próg przegrzania pola", en: "Overheating threshold" }),
    wpisParametru("progi.wysokoscCienia", "progi", () => CONFIG, "PROG_WYSOKOSCI_CIENIA",
        { min: 0, max: 1000, krok: 1, jednostka: "m" },
        { pl: "Wysokość rzucająca cień", en: "Height that casts a shadow" }),
    wpisParametru("progi.karaCienia", "progi", () => CONFIG, "KARA_CIENIA",
        { min: -10, max: 10, krok: 0.1, jednostka: "°C" },
        { pl: "Kara za cień", en: "Shadow penalty" }),

    // --- materiały dachów i nawierzchni (materialy.js) ---
    wpisParametru("materialy.wplywAlbedoLato", "materialy", () => WPLYW_ALBEDO, "lato",
        { min: 0, max: 20, krok: 0.1, jednostka: "°C" },
        { pl: "Ochłodzenie latem przy wzroście albedo o 1", en: "Summer cooling per albedo increase of 1" }),
    wpisParametru("materialy.wplywAlbedoZima", "materialy", () => WPLYW_ALBEDO, "zima",
        { min: 0, max: 20, krok: 0.1, jednostka: "°C" },
        { pl: "Ochłodzenie zimą przy wzroście albedo o 1", en: "Winter cooling per albedo increase of 1" }),
    ...[["roofs", DACHY], ["pavements", NAWIERZCHNIE]].flatMap(([nazwy, lista]) =>
        Object.keys(lista).filter(id => id !== MATERIAL_STANDARDOWY).flatMap(id => [
            wpisParametru(`materialy.${id}.albedo`, "materialy", () => lista[id], "albedo",
                { min: 0, max: 1, krok: 0.01 },
                { pl: "albedo", en: "albedo", tekst: nazwy + "." + id }),
            wpisParametru(`materialy.${id}.chlodzenie`, "materialy", () => lista[id], "chlodzenie",
                { min: 0, max: 10, krok: 0.1, jednostka: "°C" },
                { pl: "chłodzenie parowaniem latem", en: "summer evaporative cooling", tekst: nazwy + "." + id })
        ])
    ),

    // --- typy terenu (terrain.js) ---
    ...typyTerenu.flatMap(teren => [
        wpisParametru(`teren.${teren.id}.lato`, "teren", () => teren, "modyfikator.lato",
            { min: -10, max: 10, krok: 0.1, jednostka: "°C" },
            { pl: "Modyfikator lata (VI–VIII)", en: "Summer modifier (Jun–Aug)" }),
        wpisParametru(`teren.${teren.id}.zima`, "teren", () => teren, "modyfikator.zima",
            { min: -10, max: 10, krok: 0.1, jednostka: "°C" },
            { pl: "Modyfikator zimy (XII–II)", en: "Winter modifier (Dec–Feb)" }),
        wpisParametru(`teren.${teren.id}.pojemnosc`, "teren", () => teren, "pojemnoscCieplna",
            { min: 0, max: 100, krok: 0.1 },
            { pl: "Bezwładność C", en: "Inertia C" }),
        wpisParametru(`teren.${teren.id}.minWysokosc`, "teren", () => teren, "minWysokosc",
            { min: 0, max: 1000, krok: 1, jednostka: "m", calkowita: true },
            { pl: "Wysokość minimalna", en: "Minimum height" }),
        wpisParametru(`teren.${teren.id}.maxWysokosc`, "teren", () => teren, "maxWysokosc",
            { min: 0, max: 1000, krok: 1, jednostka: "m", calkowita: true },
            { pl: "Wysokość maksymalna", en: "Maximum height" })
    ])
];

const PARAMETRY_PO_ID = Object.fromEntries(PARAMETRY.map(p => [p.id, p]));

// Typ terenu, którego dotyczy parametr "teren.<id>.<pole>" (albo null).
function terenParametru(parametr) {
    return parametr.grupa === "teren" ? znajdzTeren(parametr.id.split(".")[1]) : null;
}

function wartosciParametrow() {
    return Object.fromEntries(PARAMETRY.map(p => [p.id, p.odczytaj()]));
}

// Migawka wartości z config.js / terrain.js — punkt odniesienia dla zmian.
const DOMYSLNE_PARAMETRY = wartosciParametrow();

// Bezwładność b = C / (C + 2), jak w simulation.js (policzSkladniki).
function bezwladnosc(c) {
    return c / (c + 2);
}

// Sprawdza zestaw zmian { id: wartość } nałożony na wartości domyślne.
// Zwraca { ok: true, wartosci } albo { ok: false, klucz, parametry }
// (klucz = klucz tłumaczenia, parametry do podstawienia w komunikacie).
function sprawdzParametry(nadpisania) {
    if (!nadpisania || typeof nadpisania !== "object" || Array.isArray(nadpisania)) {
        return { ok: false, klucz: "paramBadFile" };
    }

    const wartosci = { ...DOMYSLNE_PARAMETRY };

    for (const [id, wartosc] of Object.entries(nadpisania)) {
        const p = PARAMETRY_PO_ID[id];

        if (!p) {
            return { ok: false, klucz: "paramUnknown", parametry: { id } };
        }

        const poprawna = typeof wartosc === "number" && Number.isFinite(wartosc) &&
            wartosc >= p.min && wartosc <= p.max && (!p.calkowita || Number.isInteger(wartosc));

        if (!poprawna) {
            return {
                ok: false,
                klucz: p.calkowita ? "paramOutOfRangeInt" : "paramOutOfRange",
                parametry: { id, wartosc: typeof wartosc === "number" ? wartosc : String(wartosc), min: p.min, max: p.max }
            };
        }

        wartosci[id] = wartosc;
    }

    // Losowanie wysokości: losowaCalkowita(min, max) wymaga min ≤ max.
    for (const teren of typyTerenu) {
        const min = wartosci[`teren.${teren.id}.minWysokosc`];
        const max = wartosci[`teren.${teren.id}.maxWysokosc`];

        if (min > max) {
            return { ok: false, klucz: "paramHeights", parametry: { teren: teren.id, min, max } };
        }
    }

    for (const typ of Object.keys(LOSOWE_ANOMALIE)) {
        for (const [od, doo] of [["silaMin", "silaMax"], ["dniMin", "dniMax"]]) {
            const min = wartosci[`anomalie.${typ}.${od}`];
            const max = wartosci[`anomalie.${typ}.${doo}`];

            if (min > max) {
                return { ok: false, klucz: "paramAnomalyRange", parametry: { typ: t("randomAnomalies." + typ), min, max } };
            }
        }
    }

    for (const [nazwa, tabela] of [["clouds", ZACHMURZENIE], ["winds", WIATR]]) {
        const suma = Object.keys(tabela).reduce((s, klucz) => s + wartosci[`pogoda.${klucz}.waga`], 0);

        if (suma <= 0) {
            return { ok: false, klucz: "paramWeights", parametry: { grupa: nazwa } };
        }
    }

    // Stabilność schematu jawnego (config.js, WYMIANA_CIEPLA): dla każdego
    // pola (1 − b) + k · Σw ≤ 1, czyli k · Σw ≤ b_min. Σw = 4 + 4 · waga narożnych.
    const sumaWag = 4 + 4 * wartosci["wymiana.wagaNaroznikow"];
    const bMin = Math.min(...typyTerenu.map(teren => bezwladnosc(wartosci[`teren.${teren.id}.pojemnosc`])));
    const k = wartosci["wymiana.dyfuzja"];

    if (k * sumaWag > bMin + 1e-12) {
        return {
            ok: false,
            klucz: "paramUnstable",
            parametry: { k, maks: Math.floor(bMin / sumaWag * 10000) / 10000 }
        };
    }

    return { ok: true, wartosci };
}

// Ustawia parametry modelu: domyślne + nadpisania. Atomowo — przy błędzie
// nic się nie zmienia. stan.parametry dostaje tylko wartości różne od
// domyślnych. Nie liczy temperatur (to robi wywołujący, np. reset do tury 0).
function zastosujParametry(nadpisania) {
    const kontrola = sprawdzParametry(nadpisania);

    if (!kontrola.ok) {
        return kontrola;
    }

    const zmienione = {};

    for (const p of PARAMETRY) {
        const wartosc = kontrola.wartosci[p.id];
        p.ustaw(wartosc);

        if (wartosc !== DOMYSLNE_PARAMETRY[p.id]) {
            zmienione[p.id] = wartosc;
        }
    }

    stan.parametry = zmienione;
    return { ok: true, zmienione };
}

function liczbaZmienionychParametrow() {
    return Object.keys(stan.parametry).length;
}
