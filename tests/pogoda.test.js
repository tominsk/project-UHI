// Test: realistyczna pogoda — trwałość, zależny od pory roku wpływ chmur
// i natężenie wyspy ciepła zależne od wiatru i zachmurzenia (config.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

function modelOd(data, ziarno = 1) {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, ziarno);
    m.stan.dataStartowa = data;
    m.stan.tura = 0;
    return m;
}

// ΔT miasta w stanie ustalonym przy stałej (ręcznej) pogodzie.
function deltaUstalona(m, zachmurzenie, wiatr) {
    m.ustawKlimat(zachmurzenie, wiatr);
    m.stan.temperaturaPodmiejska = null;
    m.CONFIG.TOLERANCJA_ROZRUCHU = 1e-9;
    m.CONFIG.MAKS_ITERACJI_ROZRUCHU = 20000;
    m.rozruch();
    return m.stan.statystyki.deltaSrednia;
}

test("pogoda jest trwała: ok. TRWALOSC dni powtarza wczorajszą, częstości zgodne z wagami", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 4242);
    const dni = 4000;
    let powtorzone = 0;
    const licznik = {};
    let poprzednia = m.pogodaDnia(0);

    for (let t = 1; t < dni; t++) {
        const p = m.pogodaDnia(t);
        if (p.zachmurzenie === poprzednia.zachmurzenie && p.wiatr === poprzednia.wiatr) {
            powtorzone++;
        }
        licznik[p.wiatr] = (licznik[p.wiatr] || 0) + 1;
        poprzednia = p;
    }

    // Powtórzenie = trwałość albo nowe losowanie, które trafiło w to samo (1/12).
    const oczekiwane = m.POGODA.TRWALOSC + (1 - m.POGODA.TRWALOSC) / 12;
    assert.ok(Math.abs(powtorzone / dni - oczekiwane) < 0.04, `powtórzone ${(powtorzone / dni).toFixed(3)}`);

    for (const klucz of Object.keys(m.WIATR)) {
        assert.ok(Math.abs(licznik[klucz] / dni - 0.25) < 0.05, `${klucz}: ${licznik[klucz]}`);
    }
});

test("pogoda dnia zależy tylko od ziarna i numeru dnia (kolejność wywołań bez znaczenia)", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 99);
    const wPrzod = [...Array(50).keys()].map(t => m.pogodaDnia(t));
    const wTyl = [...Array(50).keys()].reverse().map(t => m.pogodaDnia(t)).reverse();
    assert.deepEqual(JSON.parse(JSON.stringify(wPrzod)), JSON.parse(JSON.stringify(wTyl)));
});

test("zachmurzenie: latem bezchmurnie cieplej, zimą bezchmurnie zimniej", () => {
    const m = wczytajModel();
    assert.ok(m.modyfikatorZachmurzenia("lowClouds", 198) > 1.9);
    assert.ok(m.modyfikatorZachmurzenia("lowClouds", 15) < -1.8);
    assert.ok(m.modyfikatorZachmurzenia("highClouds", 15) > 1.8);
});

test("mnożnik UHI: średnia przy losowej pogodzie = 1; cisza i bez chmur > 1 > wiatr i chmury", () => {
    const m = wczytajModel();
    let suma = 0;
    let n = 0;

    for (const c of Object.keys(m.ZACHMURZENIE)) {
        for (const w of Object.keys(m.WIATR)) {
            suma += m.wspolczynnikUHI(c, w);
            n++;
        }
    }

    assert.ok(Math.abs(suma / n - 1) < 1e-12);
    assert.ok(m.wspolczynnikUHI("lowClouds", "noWind") > 1.5);
    assert.ok(m.wspolczynnikUHI("highClouds", "strongWind") < 0.5);
});

test("wyspa ciepła latem najsilniejsza przy ciszy i bez chmur, słaba przy wietrze i chmurach", () => {
    const m = modelOd("2026-07-17");
    const silna = deltaUstalona(m, "lowClouds", "noWind");
    const slaba = deltaUstalona(m, "highClouds", "strongWind");

    assert.ok(silna > 0 && slaba > 0);
    assert.ok(silna > 3 * slaba, `ΔT cisza ${silna.toFixed(2)}, wiatr ${slaba.toFixed(2)}`);
});

test("anomalia synoptyczna: większa zimą, autokorelacja ok. φ, zależy tylko od ziarna i dnia", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 777);
    m.stan.dataStartowa = "2026-01-01";
    const a = [...Array(3650).keys()].map(t => m.anomaliaTemperatury(t));
    const sd = x => { const mu = x.reduce((p, q) => p + q, 0) / x.length; return Math.sqrt(x.reduce((p, q) => p + (q - mu) ** 2, 0) / x.length); };
    const dzien = t => m.kalendarz(t).miesiac;
    const lato = a.filter((_, t) => [6, 7, 8].includes(dzien(t)));
    const zima = a.filter((_, t) => [12, 1, 2].includes(dzien(t)));

    assert.ok(Math.abs(sd(lato) - m.ANOMALIA.SD_LATO) < 0.4, `lato ${sd(lato).toFixed(2)}`);
    assert.ok(Math.abs(sd(zima) - m.ANOMALIA.SD_ZIMA) < 0.6, `zima ${sd(zima).toFixed(2)}`);

    let licz = 0, mian = 0;
    for (let t = 1; t < a.length; t++) { licz += a[t] * a[t - 1]; }
    for (const x of a) { mian += x * x; }
    assert.ok(Math.abs(licz / mian - m.ANOMALIA.AUTOKORELACJA) < 0.05, `φ ${(licz / mian).toFixed(3)}`);

    const b = wczytajModel();
    b.nowaSymulacja(undefined, 777);
    b.stan.dataStartowa = "2026-01-01";
    assert.equal(b.anomaliaTemperatury(500), a[500]);
});

test("anomalia nie zmienia ΔT, a przy ręcznej pogodzie jest wyłączona", () => {
    const a = modelOd("2026-01-10", 5);
    const b = modelOd("2026-01-10", 5);
    b.ANOMALIA.SD_LATO = 0;
    b.ANOMALIA.SD_ZIMA = 0;
    a.rozruch();
    b.rozruch();
    assert.ok(Math.abs(a.stan.statystyki.deltaSrednia - b.stan.statystyki.deltaSrednia) < 1e-6);

    a.ustawKlimat("mediumClouds", "mediumWind");
    assert.equal(a.stan.miasto[0].skladniki.anomalia, 0);
});
