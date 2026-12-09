#!/usr/bin/env node
// =====================================================================
// narzedzia/dzielnice-pogladowe.js — mapa z poglądowymi dzielnicami
//
// Użycie:
//   node narzedzia/dzielnice-pogladowe.js [plik wyjściowy]
//   (domyślnie scenariusze/dzielnice-pogladowe/mapa.json)
//
// Buduje fikcyjne, ale typowe miasto 20 × 20 pól (2 × 2 km) z sześcioma
// dzielnicami o wyraźnie różnym charakterze: zwarte śródmieście, osiedle
// bloków, osiedle domów, strefa przemysłowa, park miejski i nadrzecze.
// Na tej mapie scenariusze z scenariusze/dzielnice-pogladowe/ pokazują,
// jak ta sama zmiana działa w różnych częściach miasta i jak wpływa na
// dzielnice sąsiednie.
//
// Mapa jest zapisana w formacie symulatora (storage.js), więc można ją też
// otworzyć przyciskiem „Wczytaj” w przeglądarce. Nie ma w niej temperatur:
// po wczytaniu model liczy rozruch (stan ustalony).
//
// Układ jest opisany dwiema „mapami znaków” poniżej — zmiana miasta to
// zmiana liter i ponowne uruchomienie skryptu.
// =====================================================================

const fs = require("node:fs");
const path = require("node:path");
const { wczytajModel } = require("./model");

// --- Teren: litera -> pokrycie (% powierzchni pola) i wysokość (m) ---------
// Pokrycie mieszane, bo pole 100 × 100 m prawie nigdy nie jest jednolite.
const TEREN = {
    S: { opis: "wieżowce z placami",         pokrycie: { skyscraper: 70, plaza: 20, road: 10 }, wysokosc: 140 },
    H: { opis: "biurowce wysokie",           pokrycie: { highrise: 70, plaza: 20, road: 10 },   wysokosc: 60 },
    B: { opis: "kamienice / zwarta zabudowa", pokrycie: { block: 80, road: 15, plaza: 5 },       wysokosc: 22 },
    b: { opis: "bloki z zielenią osiedlową", pokrycie: { block: 55, park: 35, road: 10 },       wysokosc: 18 },
    D: { opis: "domy z ogrodami",            pokrycie: { house: 55, park: 40, road: 5 },        wysokosc: 8 },
    I: { opis: "hale i place przemysłowe",   pokrycie: { industrial: 75, road: 20, park: 5 },   wysokosc: 12 },
    R: { opis: "ulica",                      pokrycie: { road: 80, park: 20 },                  wysokosc: 0 },
    P: { opis: "plac miejski",               pokrycie: { plaza: 90, park: 10 },                 wysokosc: 0 },
    Z: { opis: "park, skwer",                pokrycie: { park: 100 },                           wysokosc: 0 },
    L: { opis: "las",                        pokrycie: { forest: 100 },                         wysokosc: 15 },
    W: { opis: "woda",                       pokrycie: { water: 100 },                          wysokosc: 0 }
};

// Wiersz 0 = północ. Rzeka płynie z zachodu na wschód w wierszach 16–17.
const UKLAD_TERENU = [
    "bbbbbbbRDDDDDDDDDDDD",   //  0
    "bZbbZbbRDDDDDDDDDDDD",   //  1
    "bbbbbbbRDDDDZZDDDDDD",   //  2
    "bZbbbZbRDDDDZZDDDDDD",   //  3
    "bbbbbbbRDDDDDDDDDDDD",   //  4
    "RRRRRRRRRRRRRRRRRRRR",   //  5
    "ZZLLZRBBBBBBBBRIIIII",   //  6
    "ZLLLZRBBHHBBBBRIIIII",   //  7
    "ZLWLZRBPSSPBBBRIIIII",   //  8
    "ZLLLZRRRSSHRRRRIIRII",   //  9
    "ZZLZZRBPHHPBBBRIIIII",   // 10
    "ZZZZZRBBBBBBBBRIIIII",   // 11
    "ZZZZZRBBPBBBBBRIIIII",   // 12
    "DDDDDRBBBBBBBBRIIIII",   // 13
    "DDbbbRbbbbDDDDRIIIII",   // 14
    "ZZZZZZZZZZZZZZRRIIII",   // 15
    "WWWWWWWWWWWWWWWWWWWW",   // 16
    "WWWWWWWWWWWWWWWWWWWW",   // 17
    "LLLZZZLLLLZZZLLLLLLL",   // 18
    "LLLLLLLLLLLLLLLLLLLL"    // 19
];

// --- Dzielnice: cyfra w UKLAD_DZIELNIC -> dzielnica ------------------------
const DZIELNICE = [
    { id: 1, typ: "cityCenter",  numer: 1, nazwa: "Śródmieście",           kolor: "#e11d48" },
    { id: 2, typ: "residential", numer: 1, nazwa: "Osiedle bloków",        kolor: "#7c3aed" },
    { id: 3, typ: "residential", numer: 2, nazwa: "Osiedle domów",         kolor: "#d97706" },
    { id: 4, typ: "industrial",  numer: 1, nazwa: "Strefa przemysłowa",    kolor: "#475569" },
    { id: 5, typ: "green",       numer: 1, nazwa: "Park miejski",          kolor: "#16a34a" },
    { id: 6, typ: "residential", numer: 3, nazwa: "Nadrzecze",             kolor: "#0891b2" }
];

const UKLAD_DZIELNIC = [
    "22222222333333333333",   //  0
    "22222222333333333333",   //  1
    "22222222333333333333",   //  2
    "22222222333333333333",   //  3
    "22222222333333333333",   //  4
    "22222222333333333333",   //  5
    "55555111111111444444",   //  6
    "55555111111111444444",   //  7
    "55555111111111444444",   //  8
    "55555111111111444444",   //  9
    "55555111111111444444",   // 10
    "55555111111111444444",   // 11
    "55555111111111444444",   // 12
    "66666666666666444444",   // 13
    "66666666666666444444",   // 14
    "66666666666666666666",   // 15
    "66666666666666666666",   // 16
    "66666666666666666666",   // 17
    "66666666666666666666",   // 18
    "66666666666666666666"    // 19
];

function zbudujMape() {
    const m = wczytajModel();
    const n = m.CONFIG.ROZMIAR_MIASTA;

    for (const [nazwa, uklad] of [["UKLAD_TERENU", UKLAD_TERENU], ["UKLAD_DZIELNIC", UKLAD_DZIELNIC]]) {
        if (uklad.length !== n || uklad.some(w => w.length !== n)) {
            throw new Error(`${nazwa}: potrzeba ${n} wierszy po ${n} znaków`);
        }
    }

    const miasto = [];

    for (let w = 0; w < n; w++) {
        for (let k = 0; k < n; k++) {
            const teren = TEREN[UKLAD_TERENU[w][k]];
            const dzielnica = Number(UKLAD_DZIELNIC[w][k]);

            if (!teren || !DZIELNICE.some(d => d.id === dzielnica)) {
                throw new Error(`pole (${w}, ${k}): nieznana litera terenu lub dzielnicy`);
            }

            // Teren dominujący = największy udział (storage.js i tak liczy go z pokrycia).
            const dominujacy = Object.entries(teren.pokrycie).sort((a, b) => b[1] - a[1])[0][0];

            miasto.push({
                teren: dominujacy,
                pokrycie: { ...teren.pokrycie },
                wysokosc: teren.wysokosc,
                district: dzielnica
            });
        }
    }

    return {
        format: m.CONFIG.FORMAT_ZAPISU,
        wersja: m.CONFIG.WERSJA_ZAPISU,
        opis: "Poglądowe dzielnice do porównywania scenariuszy (narzedzia/dzielnice-pogladowe.js). Miasto fikcyjne.",
        tura: 0,
        dataStartowa: "2026-07-01",
        losowanie: { ziarno: 1, licznikEdycji: 0 },
        georeferencja: null,
        parametry: {},
        anomalie: [],
        klimat: { zachmurzenie: "lowClouds", wiatr: "noWind", reczny: false },
        dzielnice: DZIELNICE.map(d => ({ ...d })),
        historiaMiasta: [],
        miasto
    };
}

// Jedno pole w linii — plik da się przejrzeć i porównać w Git.
function doJson(mapa) {
    const { miasto, ...reszta } = mapa;
    const naglowek = JSON.stringify(reszta, null, 2).replace(/\n}$/, "");

    return naglowek + ",\n  \"miasto\": [\n" +
        miasto.map(pole => "    " + JSON.stringify(pole)).join(",\n") +
        "\n  ]\n}\n";
}

function main() {
    const plik = process.argv[2] ??
        path.join(__dirname, "..", "scenariusze", "dzielnice-pogladowe", "mapa.json");

    const mapa = zbudujMape();

    // Kontrola: mapa musi się wczytać tak, jak w przeglądarce.
    const wynik = wczytajModel().odtworzStan(JSON.parse(doJson(mapa)));

    if (!wynik.ok || wynik.naprawione) {
        throw new Error(`mapa nie wczytuje się poprawnie: ${JSON.stringify(wynik)}`);
    }

    fs.mkdirSync(path.dirname(plik), { recursive: true });
    fs.writeFileSync(plik, doJson(mapa));
    console.log(`✔ zapisano ${path.relative(process.cwd(), plik)} (${mapa.miasto.length} pól, ${mapa.dzielnice.length} dzielnic)`);
}

if (require.main === module) {
    main();
}

module.exports = { zbudujMape, TEREN, UKLAD_TERENU, UKLAD_DZIELNIC, DZIELNICE };
