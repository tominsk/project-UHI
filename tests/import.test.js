// Import siatki z QGIS (javaScript/import.js, docs/import-qgis.md).
// Uruchom: node --test "tests/*.test.js"
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { wczytajModel } = require("../narzedzia/model");
const { wczytajScenariusz, symuluj } = require("../narzedzia/uruchom");

const KATALOG = path.join(__dirname, "..", "dane", "przyklad-qgis");
const CSV = fs.readFileSync(path.join(KATALOG, "siatka.csv"), "utf8");
const GEOJSON = fs.readFileSync(path.join(KATALOG, "siatka.geojson"), "utf8");

// [...] — tablice z kontekstu vm modelu do porównań deepEqual (patrz czas.test.js).
const pola = m => [...m.stan.miasto].map(p => ({ teren: p.teren.id, pokrycie: { ...p.pokrycie }, wysokosc: p.wysokosc }));
const temperatury = m => [...m.stan.miasto].map(p => p.temperatura);

function importuj(tekst, nazwa = "siatka.csv", ziarno = 7) {
    const m = wczytajModel();
    return { m, wynik: m.importujZQgis(tekst, nazwa, { ziarno }) };
}

// CSV jako tablica wierszy (nagłówek + oczka) — do psucia pliku w testach.
const linie = tekst => tekst.trim().split("\n");
const zLinii = l => l.join("\n") + "\n";

test("przykładowa siatka CSV: 400 pól we właściwych miejscach, pokrycie 100%", () => {
    const { m, wynik } = importuj(CSV);

    assert.equal(wynik.ok, true, JSON.stringify(wynik));
    assert.equal(m.stan.miasto.length, 400);
    assert.equal(m.stan.tura, 0);

    for (const pole of m.stan.miasto) {
        const suma = Object.values(pole.pokrycie).reduce((a, b) => a + b, 0);
        assert.ok(Math.abs(suma - 100) < 1e-6, `suma ${suma}`);
    }

    // Wiersz 0 = północ (największe y), kolumna 0 = zachód (najmniejsze x).
    const pole = (w, k) => m.stan.miasto[w * 20 + k];
    assert.equal(pole(0, 15).teren.id, "water");
    assert.equal(pole(4, 5).teren.id, "park");
    assert.equal(pole(13, 0).teren.id, "road");
    assert.equal(pole(19, 0).teren.id, "forest");
    assert.equal(pole(9, 8).teren.id, "skyscraper");
    assert.ok(pole(9, 8).wysokosc >= 120);
    assert.equal(pole(0, 15).wysokosc, 0, "pusta wysokość (NULL) = 0 m");

    assert.deepEqual({ ...m.stan.georeferencja }, { uklad: null, x0: 636000, y0: 488000, rozmiarPola: 100 });
    assert.equal(wynik.raport.kolumnaWysokosci, "wysokosc_mean");
});

test("pokrycie z sumą różną od 100% jest przeskalowane i zgłoszone w raporcie", () => {
    const { m, wynik } = importuj(CSV);

    // Przemysł w przykładzie sumuje się do 96% (76 + 20).
    assert.equal(wynik.raport.przeskalowane, 25);
    assert.equal(wynik.raport.maksOdchylenie, 4);

    const przemysl = m.stan.miasto[15 * 20 + 9].pokrycie;
    assert.ok(Math.abs(przemysl.industrial - 76 / 96 * 100) < 0.01);
});

test("GeoJSON daje to samo miasto i te same temperatury co CSV, z układem z pliku", () => {
    const a = importuj(CSV);
    const b = importuj(GEOJSON, "siatka.geojson");

    assert.equal(b.wynik.ok, true, JSON.stringify(b.wynik));
    assert.deepEqual(pola(b.m), pola(a.m));
    assert.deepEqual(temperatury(b.m), temperatury(a.m));
    assert.equal(b.m.stan.georeferencja.uklad, "EPSG:2180");
});

test("kolejność oczek w pliku nie ma znaczenia", () => {
    const [naglowek, ...oczka] = linie(CSV);
    const odwrocone = zLinii([naglowek, ...oczka.reverse()]);

    assert.deepEqual(pola(importuj(odwrocone).m), pola(importuj(CSV).m));
});

test("CSV ze średnikiem i przecinkiem dziesiętnym (polski Excel)", () => {
    const pl = linie(CSV)
        .map(l => l.split(",").join(";"))
        .map((l, i) => (i === 0 ? l : l.replace(/;(\d+);/, ";$1,0;")));   // jedna liczba z przecinkiem
    const { m, wynik } = importuj(zLinii(pl));

    assert.equal(wynik.ok, true, JSON.stringify(wynik));
    assert.deepEqual(pola(m), pola(importuj(CSV).m));
});

test("jawne kolumny wiersz/kolumna zamiast geometrii", () => {
    const tekst = ["wiersz,kolumna,park,road"];

    for (let w = 0; w < 20; w++) {
        for (let k = 0; k < 20; k++) {
            tekst.push(w < 10 ? `${w},${k},90,10` : `${w},${k},0,100`);
        }
    }

    const { m, wynik } = importuj(zLinii(tekst));

    assert.equal(wynik.ok, true, JSON.stringify(wynik));
    assert.equal(m.stan.miasto[0].teren.id, "park");
    assert.equal(m.stan.miasto[399].teren.id, "road");
    assert.equal(m.stan.georeferencja, null);
    assert.equal(wynik.raport.kolumnaWysokosci, null);
});

test("wiersz/kolumna razem z geometrią (wynik wtyczki QGIS): georeferencja zostaje", () => {
    const [naglowek, ...oczka] = linie(CSV);
    const z = zLinii([
        `wiersz,kolumna,${naglowek}`,
        ...oczka.map((l) => {
            const [, left, top] = l.split(",").map(Number);
            return `${(488000 - top) / 100},${(left - 636000) / 100},${l}`;
        })
    ]);
    const { m, wynik } = importuj(z);

    assert.equal(wynik.ok, true, JSON.stringify(wynik));
    assert.equal(m.stan.georeferencja.x0, 636000);
    assert.deepEqual(pola(m), pola(importuj(CSV).m));
});

test("udziały jako ułamki 0–1 są zamieniane na procenty", () => {
    const tekst = ["wiersz,kolumna,block,road"];

    for (let i = 0; i < 400; i++) {
        tekst.push(`${Math.floor(i / 20)},${i % 20},0.7,0.3`);
    }

    const { m, wynik } = importuj(zLinii(tekst));

    assert.equal(wynik.ok, true);
    assert.equal(wynik.raport.ulamki, true);
    assert.equal(wynik.raport.przeskalowane, 0);
    assert.deepEqual({ ...m.stan.miasto[0].pokrycie }, { block: 70, road: 30 });
});

test("ten sam plik i ziarno dają to samo miasto, także bez kolumny wysokości", () => {
    const bezWysokosci = zLinii(linie(CSV).map(l => l.split(",").slice(0, -1).join(",")));

    const a = importuj(bezWysokosci, "a.csv", 99);
    const b = importuj(bezWysokosci, "a.csv", 99);

    assert.equal(a.wynik.raport.kolumnaWysokosci, null);
    assert.deepEqual(pola(a.m), pola(b.m));
    assert.deepEqual(temperatury(a.m), temperatury(b.m));
});

test("błędny plik zwraca czytelny błąd i nie zmienia mapy", () => {
    const [naglowek, ...oczka] = linie(CSV);
    const przypadki = [
        ["brak oczka", zLinii([naglowek, ...oczka.slice(1)]), "importBadCount"],
        ["powtórzone oczko", zLinii([naglowek, oczka[0], ...oczka.slice(0, -1)]), "importDuplicate"],
        ["brak kolumn pokrycia", zLinii(linie(CSV).map(l => l.split(",").slice(0, 5).join(","))), "importNoCoverage"],
        ["brak położenia", zLinii(linie(CSV).map(l => l.split(",").slice(5).join(","))), "importNoPosition"],
        ["puste oczko", zLinii([naglowek, oczka[0].replace(/^(\d+,\d+,\d+,\d+,\d+),.*,(\d*)$/, "$1,0,0,0,0,0,0,0,0,0,0,$2"), ...oczka.slice(1)]), "importEmptyCell"],
        ["ujemny udział", zLinii([naglowek, oczka[0].replace(/^(\d+,\d+,\d+,\d+,\d+),\d+/, "$1,-5"), ...oczka.slice(1)]), "importBadValue"],
        ["nie-liczba", zLinii([naglowek, oczka[0].replace(/^(\d+,\d+,\d+,\d+,\d+),\d+/, "$1,abc"), ...oczka.slice(1)]), "importBadValue"],
        ["to nie GeoJSON", "{\"type\": \"Feature\"}", "importBadFile"],
        ["zepsuty JSON", "{ nie json", "importBadFile"]
    ];

    for (const [opis, tekst, klucz] of przypadki) {
        const m = wczytajModel();
        m.nowaSymulacja(undefined, 5);
        const przed = JSON.stringify(m.serializujStan());

        const wynik = m.importujZQgis(tekst, "plik.csv");

        assert.equal(wynik.ok, false, opis);
        assert.equal(wynik.klucz, klucz, opis);
        assert.equal(JSON.stringify(m.serializujStan()), przed, `${opis}: mapa się zmieniła`);
    }
});

test("siatka w stopniach (EPSG:4326) jest odrzucona z podpowiedzią o układzie", () => {
    const dane = JSON.parse(GEOJSON);

    for (const f of dane.features) {
        f.geometry.coordinates = f.geometry.coordinates.map(pierscien => pierscien.map(([x, y]) => [x / 1e5, y / 1e5]));
    }

    const { wynik } = importuj(JSON.stringify(dane), "siatka.geojson");

    assert.equal(wynik.ok, false);
    assert.equal(wynik.klucz, "importBadCellSize");
});

test("georeferencja przechodzi przez zapis i odczyt; nowa symulacja ją czyści", () => {
    const { m } = importuj(GEOJSON, "siatka.geojson");
    const plik = JSON.parse(JSON.stringify(m.serializujStan()));

    const b = wczytajModel();
    assert.equal(b.odtworzStan(plik).ok, true);
    assert.deepEqual({ ...b.stan.georeferencja }, { ...m.stan.georeferencja });
    assert.deepEqual(temperatury(b), temperatury(m));

    b.nowaSymulacja(undefined, 1);
    assert.equal(b.stan.georeferencja, null);
});

test("scenariusz z miasto.qgis liczy się bez interfejsu", () => {
    const plik = path.join(__dirname, "..", "scenariusze", "przyklad-C-qgis.json");
    const s = wczytajScenariusz(plik);
    s.tury = 5;

    const wynik = symuluj(s, s.ziarna[0]);

    assert.equal(wynik.przebieg.length, 6);
    assert.equal(wynik.pola.length, 400);
});
