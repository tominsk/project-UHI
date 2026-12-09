// Test B3: tło klimatyczne Warszawy i kalendarz dat.
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

// Model z datą startową; tura t = data startowa + t dni.
function modelOd(data) {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 1);
    m.stan.dataStartowa = data;
    m.stan.tura = 0;
    return m;
}

const dni = (od, d) => Math.round((Date.parse(d) - Date.parse(od)) / 86400000);

test("krzywa tła odtwarza normy miesięczne 1991–2020 z błędem < 1°C (RMSE < 0,5°C)", () => {
    const m = modelOd("2025-01-01");     // rok nieprzestępny
    const srodki = [16, 45.5, 75, 105.5, 136, 166.5, 197, 228, 258.5, 289, 319.5, 350];
    let sumaKw = 0;

    m.KLIMAT_TLA.normyMiesieczne.forEach((norma, i) => {
        // środek miesiąca: interpolacja między dniami
        const d0 = Math.floor(srodki[i]) - 1;
        const t = (m.tloKlimatyczne(d0) + m.tloKlimatyczne(Math.ceil(srodki[i]) - 1)) / 2;
        const r = t - norma;

        assert.ok(Math.abs(r) < 1, `miesiąc ${i + 1}: krzywa ${t.toFixed(2)}, norma ${norma}`);
        sumaKw += r * r;
    });

    assert.ok(Math.sqrt(sumaKw / 12) < 0.5);
});

test("najcieplej w lipcu, najzimniej w styczniu; zima jest zimą", () => {
    const m = modelOd("2026-01-01");
    const tla = Array.from({ length: 365 }, (_, t) => m.tloKlimatyczne(t));
    const maks = tla.indexOf(Math.max(...tla));
    const min = tla.indexOf(Math.min(...tla));

    assert.equal(m.kalendarz(maks).miesiac, 7);
    assert.equal(m.kalendarz(min).miesiac, 1);
    assert.ok(tla[min] < 0, "w połowie stycznia tło poniżej 0°C");
    assert.ok(tla[maks] > 19 && tla[maks] < 21);
});

test("kalendarz: daty, pory meteorologiczne i ich części", () => {
    const m = modelOd("2026-06-01");
    const k = t => { const x = m.kalendarz(t); return `${x.data} ${x.pora} ${x.faza}`; };

    assert.equal(k(0), "2026-06-01 summer early");
    assert.equal(k(dni("2026-06-01", "2026-07-15")), "2026-07-15 summer mid");
    assert.equal(k(dni("2026-06-01", "2026-12-24")), "2026-12-24 winter early");
    assert.equal(k(dni("2026-06-01", "2027-01-10")), "2027-01-10 winter mid");
    assert.equal(k(dni("2026-06-01", "2027-02-28")), "2027-02-28 winter late");
    assert.equal(k(dni("2026-06-01", "2027-03-01")), "2027-03-01 spring early");
});

test("kalendarz uwzględnia lata przestępne", () => {
    const m = modelOd("2028-02-28");

    assert.equal(m.kalendarz(1).data, "2028-02-29");
    assert.equal(m.kalendarz(1).dzienRoku, 60);
    assert.equal(m.kalendarz(2).data, "2028-03-01");
    assert.equal(modelOd("2028-12-31").kalendarz(0).dzienRoku, 366);
});

test("następna pora roku przeskakuje na 1. dzień kolejnej pory, także przez przełom roku", () => {
    const m = modelOd("2026-06-10");
    const daty = [];

    for (let i = 0; i < 5; i++) {
        m.zmienPoreRoku();
        daty.push(m.kalendarz().data);
    }

    assert.deepEqual(daty, ["2026-09-01", "2026-12-01", "2027-03-01", "2027-06-01", "2027-09-01"]);

    const zima = modelOd("2027-01-20");
    zima.zmienPoreRoku();
    assert.equal(zima.kalendarz().data, "2027-03-01");
});

test("temperatura pola = tło dnia + składniki; tło nie zależy od pogody ani terenu", () => {
    const m = modelOd("2026-07-17");
    m.odswiez();

    const tlo = m.tloKlimatyczne();
    for (const pole of m.stan.miasto) {
        const s = pole.skladniki;
        assert.equal(s.baza, tlo);
        assert.ok(Math.abs(s.docelowa - (s.baza + s.anomalia + s.teren + s.zachmurzenie + s.wiatr + s.sasiedzi + s.cien)) < 1e-9);
    }
});

test("zapis i odczyt zachowują datę startową; stary plik dostaje domyślną", () => {
    const a = modelOd("2026-03-15");
    a.nastepnaTura();

    const plik = JSON.parse(JSON.stringify(a.serializujStan()));
    const b = wczytajModel();
    assert.equal(b.odtworzStan(plik).ok, true);
    assert.equal(b.kalendarz().data, "2026-03-16");

    delete plik.dataStartowa;
    const c = wczytajModel();
    c.odtworzStan(plik);
    assert.equal(c.stan.dataStartowa, c.CONFIG.DATA_STARTOWA);
});

test("poprawnaData odrzuca błędne daty", () => {
    const m = wczytajModel();

    assert.equal(m.poprawnaData("2026-06-01"), true);
    for (const zla of ["2026-02-30", "1.06.2026", "2026-6-1", "", null, 20260601]) {
        assert.equal(m.poprawnaData(zla), false, String(zla));
    }
});

test("teren podmiejski: w stanie ustalonym = tło + pogoda; ΔT miasta liczone względem niego", () => {
    const m = modelOd("2026-12-03");
    m.ustawKlimat("mediumClouds", "strongWind");
    m.CONFIG.TOLERANCJA_ROZRUCHU = 1e-12;
    m.CONFIG.MAKS_ITERACJI_ROZRUCHU = 20000;
    m.rozruch();

    const s = m.stan.statystyki;
    const oczekiwane = m.tloKlimatyczne() + m.modyfikatorZachmurzenia("mediumClouds", m.kalendarz().dzienRoku) + m.WIATR.strongWind.modyfikator;

    assert.ok(Math.abs(s.odniesienie - oczekiwane) < 1e-6);
    assert.ok(Math.abs(s.deltaSrednia - (s.srednia - s.odniesienie)) < 1e-9);
});

test("teren podmiejski ma bezwładność: zmiana pogody nie przesuwa odniesienia skokowo", () => {
    const m = modelOd("2026-12-03");
    m.ustawKlimat("mediumClouds", "mediumWind");
    m.CONFIG.TOLERANCJA_ROZRUCHU = 1e-12;
    m.CONFIG.MAKS_ITERACJI_ROZRUCHU = 20000;
    m.rozruch();
    const przed = m.temperaturaOdniesienia();

    m.ustawKlimat("mediumClouds", "strongWind");        // równowaga spada o 2°C
    assert.equal(m.temperaturaOdniesienia(), przed, "sama zmiana pogody nie zmienia temperatury");

    m.krokCzasu();
    const b = m.WYMIANA_CIEPLA.POJEMNOSC_BRZEGU / (m.WYMIANA_CIEPLA.POJEMNOSC_BRZEGU + 2);
    const spadek = przed - m.temperaturaOdniesienia();
    assert.ok(Math.abs(spadek - 2 * (1 - b)) < 1e-9, `spadek po jednym kroku ${spadek.toFixed(3)}`);
});

test("zapis i odczyt zachowują temperaturę terenu podmiejskiego", () => {
    const a = modelOd("2026-07-01");
    a.ustawKlimat("lowClouds", "noWind");
    a.nastepnaTura();

    const b = wczytajModel();
    b.odtworzStan(JSON.parse(JSON.stringify(a.serializujStan())));
    assert.equal(b.stan.temperaturaPodmiejska, a.stan.temperaturaPodmiejska);
});

test("następna pora roku = symulacja każdego dnia (identycznie jak kolejne tury)", () => {
    const a = modelOd("2026-06-15");
    const b = modelOd("2026-06-15");

    a.zmienPoreRoku();                                  // -> 1 września
    while (b.kalendarz().data !== "2026-09-01") {
        b.nastepnaTura();
    }

    assert.equal(a.stan.tura, b.stan.tura);
    assert.deepEqual([...a.stan.miasto].map(p => p.temperatura), [...b.stan.miasto].map(p => p.temperatura));
    assert.deepEqual([...a.stan.historiaMiasta].map(w => w.tura), [...b.stan.historiaMiasta].map(w => w.tura));
});

test("po przeskoku do zimy miasto nie niesie ciepła lata", () => {
    const m = modelOd("2026-06-01");
    m.zmienPoreRoku();
    m.zmienPoreRoku();                                  // -> 1 grudnia

    assert.equal(m.kalendarz().data, "2026-12-01");
    assert.ok(m.stan.statystyki.deltaSrednia < 4, `średnie ΔT ${m.stan.statystyki.deltaSrednia.toFixed(2)}`);
});

test("B1: pole 100 m, miasto 20 x 20 = 400 ha; powierzchnia dzielnic w ha", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 1);

    assert.equal(m.CONFIG.ROZMIAR_POLA_M, 100);
    assert.equal(m.stan.statystyki.powierzchniaHa, 400);
    assert.equal(m.stan.statystykiDzielnic.bezDzielnicy.powierzchniaHa, 400);
});
