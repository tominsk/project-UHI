// Test: anomalie wywołane ręcznie (zakładka „Anomalie”) — fale upałów i mrozów.
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

function model(ziarno = 3) {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, ziarno);      // tura 0 = 2026-06-01
    return m;
}

test("anomalia działa dokładnie w dniach od start przez dni i zastępuje losową", () => {
    const m = model();
    const wynik = m.dodajAnomalie({ start: "2026-06-05", dni: 3, wartosc: 6, pogoda: null });
    assert.equal(wynik.ok, true);

    // 2026-06-05 = tura 4; aktywna w turach 4, 5, 6
    assert.equal(m.anomaliaDnia(3) === 6, false);
    for (const t of [4, 5, 6]) {
        assert.equal(m.anomaliaDnia(t), 6);
    }
    assert.notEqual(m.anomaliaDnia(7), 6);
    assert.equal(m.koniecAnomalii(m.stan.anomalie[0]), "2026-06-07");
});

test("fala upałów podnosi temperaturę miasta i terenu podmiejskiego, nie ΔT", () => {
    const a = model();
    const b = model();
    b.dodajAnomalie({ dni: 10, wartosc: 6, pogoda: null });      // od dziś

    for (let i = 0; i < 8; i++) {
        a.nastepnaTura();
        b.nastepnaTura();
    }

    const roznica = b.stan.statystyki.srednia - a.stan.statystyki.srednia;
    assert.ok(roznica > 3, `różnica średniej ${roznica.toFixed(2)}`);
    assert.ok(Math.abs(b.stan.statystyki.deltaSrednia - a.stan.statystyki.deltaSrednia) < 0.05);
});

test("wymuszona pogoda (wyż) obowiązuje w czasie anomalii i wzmacnia wyspę ciepła", () => {
    const m = model();
    m.dodajAnomalie({ dni: 5, wartosc: 6, pogoda: { zachmurzenie: "lowClouds", wiatr: "noWind" } });

    assert.equal(m.stan.klimat.zachmurzenie, "lowClouds");
    assert.equal(m.stan.klimat.wiatr, "noWind");
    for (let i = 0; i < 4; i++) {
        m.nastepnaTura();
        assert.equal(m.stan.klimat.wiatr, "noWind");
    }
});

test("zmiana czasu trwania, zakończenie dziś i usunięcie", () => {
    const m = model();
    const { id } = m.dodajAnomalie({ dni: 3, wartosc: -8, pogoda: null });

    assert.equal(m.zmienAnomalie(id, { dni: 10 }).ok, true);
    assert.equal(m.anomaliaDnia(9), -8);
    assert.equal(m.zmienAnomalie(id, { dni: 0 }).ok, false);
    assert.equal(m.stan.anomalie[0].dni, 10, "błędna zmiana nie psuje anomalii");

    m.nastepnaTura();
    m.nastepnaTura();
    assert.equal(m.zakonczAnomalieDzis(id).ok, true);
    assert.equal(m.stan.anomalie[0].dni, 3);
    assert.notEqual(m.anomaliaDnia(3), -8);

    assert.equal(m.usunAnomalie(id).ok, true);
    assert.equal(m.stan.anomalie.length, 0);
});

test("błędne anomalie są odrzucane", () => {
    const m = model();
    for (const zla of [
        { dni: 0, wartosc: 5 }, { dni: 2.5, wartosc: 5 }, { dni: 3, wartosc: 99 },
        { dni: 3, wartosc: 5, start: "2026-02-30" }, { dni: 3, wartosc: 5, pogoda: { zachmurzenie: "x", wiatr: "noWind" } }
    ]) {
        assert.equal(m.dodajAnomalie(zla).ok, false, JSON.stringify(zla));
    }
    assert.equal(m.stan.anomalie.length, 0);
});

test("zapis i odczyt przenoszą anomalie; reset do tury 0 je zostawia, nowe miasto czyści", () => {
    const a = model();
    a.dodajAnomalie({ start: "2026-06-03", dni: 4, wartosc: 7, pogoda: { zachmurzenie: "lowClouds", wiatr: "noWind" } });
    a.nastepnaTura();
    a.nastepnaTura();

    const zapis = JSON.parse(JSON.stringify(a.serializujStan()));
    const b = wczytajModel();
    assert.equal(b.odtworzStan(zapis).ok, true);
    assert.deepEqual(JSON.parse(JSON.stringify(b.stan.anomalie)).map(({ id, ...r }) => r), zapis.anomalie);

    a.nastepnaTura();
    b.nastepnaTura();
    assert.deepEqual([...a.stan.miasto].map(p => p.temperatura), [...b.stan.miasto].map(p => p.temperatura));

    a.resetujDoTuryZero();
    assert.equal(a.stan.anomalie.length, 1);
    a.nowaSymulacja(undefined, 9);
    assert.equal(a.stan.anomalie.length, 0);

    zapis.anomalie = [{ start: "2026-06-03", dni: -1, wartosc: 7 }];
    assert.equal(wczytajModel().odtworzStan(zapis).ok, false);
});

// --- losowe fale (szansa na sezon, config.js LOSOWE_ANOMALIE) ---

test("losowe fale: częstość zgodna z szansą, czas i siła w zakresach, fala w swoim sezonie", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 11);
    const w = m.LOSOWE_ANOMALIE.heatWave;
    let liczba = 0;
    const lat = 2000;

    for (let rok = 2000; rok < 2000 + lat; rok++) {
        const f = m.losowaFala("heatWave", rok);
        if (!f) continue;
        liczba++;
        assert.ok(f.dni >= w.dniMin && f.dni <= w.dniMax);
        assert.ok(f.wartosc >= w.silaMin && f.wartosc <= w.silaMax);
        assert.ok(f.start >= `${rok}-06-01` && m.koniecAnomalii(f) <= `${rok}-08-31`, f.start);
    }

    assert.ok(Math.abs(liczba / lat - w.szansa / 100) < 0.04, `częstość ${(liczba / lat).toFixed(3)}`);

    for (let rok = 2000; rok < 2200; rok++) {
        const zima = m.losowaFala("coldWave", rok);
        if (zima) {
            assert.ok([12, 1, 2].includes(Number(zima.start.slice(5, 7))), zima.start);
            assert.ok(m.koniecAnomalii(zima) < `${rok + 1}-03-01`, m.koniecAnomalii(zima));
        }
    }
});

test("losowa fala działa w symulacji: zastępuje AR(1) i wymusza pogodę; szansa 0 ją wyłącza", () => {
    const m = wczytajModel();
    let ziarno = 1, fala = null;
    for (; !fala; ziarno++) {
        m.nowaSymulacja(undefined, ziarno);
        fala = m.losowaFala("heatWave", 2026);
    }

    const tura = Math.round((Date.parse(fala.start) - Date.parse("2026-06-01")) / 86400000);
    assert.equal(m.anomaliaDnia(tura), fala.wartosc);
    while (m.stan.tura < tura) m.nastepnaTura();
    assert.equal(m.stan.klimat.wiatr, fala.pogoda.wiatr);

    // ręczna anomalia ma pierwszeństwo
    m.dodajAnomalie({ dni: 1, wartosc: -2, pogoda: null });
    assert.equal(m.anomaliaDnia(tura), -2);

    assert.equal(m.zastosujParametry({ "anomalie.heatWave.szansa": 0 }).ok, true);
    m.usunAnomalie(m.stan.anomalie[0].id);
    assert.notEqual(m.anomaliaDnia(tura), fala.wartosc);
});

test("parametry fal: „od” > „do” jest odrzucane", () => {
    const m = wczytajModel();
    assert.equal(m.sprawdzParametry({ "anomalie.heatWave.dniMin": 12 }).ok, false);
    assert.equal(m.sprawdzParametry({ "anomalie.coldWave.silaMin": -7 }).ok, true);
    assert.equal(m.sprawdzParametry({ "anomalie.coldWave.silaMin": -4, "anomalie.coldWave.silaMax": -5 }).ok, false);
});
