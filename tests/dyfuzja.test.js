// Test B4: wymiana ciepła z sąsiadami (dyfuzja) i brzeg podmiejski.
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

const N = 20;
const temperatury = m => [...m.stan.miasto].map(p => p.temperatura);

function dokladnyRozruch(m) {
    m.CONFIG.TOLERANCJA_ROZRUCHU = 1e-12;
    m.CONFIG.MAKS_ITERACJI_ROZRUCHU = 20000;
    m.rozruch();
}

// Miasto w 100% z jednego typu, bez cienia (cień zależy od losowej wysokości).
function jednoliteMiasto(typ) {
    const m = wczytajModel();
    m.CONFIG.PROG_WYSOKOSCI_CIENIA = Infinity;
    m.nowaSymulacja({ [typ]: 100 }, 1);
    m.ustawKlimat("mediumClouds", "mediumWind");
    return m;
}

test("schemat jest stabilny dla każdego typu terenu: (1 − b) + 6k ≤ 1", () => {
    const m = wczytajModel();
    const k = m.WYMIANA_CIEPLA.WSPOLCZYNNIK_DYFUZJI;

    for (const teren of m.typyTerenu) {
        const b = teren.pojemnoscCieplna / (teren.pojemnoscCieplna + 2);
        assert.ok((1 - b) + 6 * k <= 1, `${teren.id}: b = ${b.toFixed(3)}`);
    }
});

test("brak artefaktu krawędzi: jednolite miasto z brzegiem o tej samej temperaturze jest jednolite", () => {
    const m = jednoliteMiasto("block");

    // Brzeg = ten sam teren co miasto -> położenie na siatce nie może mieć znaczenia.
    m.WYMIANA_CIEPLA.MODYFIKATOR_BRZEGU = m.stan.miasto[0].skladniki.teren;
    dokladnyRozruch(m);

    const t = temperatury(m);
    assert.ok(Math.max(...t) - Math.min(...t) < 1e-6, `rozrzut ${Math.max(...t) - Math.min(...t)}`);
});

test("jednolite miasto z brzegiem podmiejskim: rozkład symetryczny, najcieplej w środku", () => {
    const m = jednoliteMiasto("block");
    dokladnyRozruch(m);

    const t = temperatury(m);
    const T = (w, k) => t[w * N + k];

    for (let w = 0; w < N; w++) {
        for (let k = 0; k < N; k++) {
            assert.ok(Math.abs(T(w, k) - T(k, w)) < 1e-6, "symetria względem przekątnej");
            assert.ok(Math.abs(T(w, k) - T(N - 1 - w, k)) < 1e-6, "symetria góra-dół");
        }
    }

    assert.ok(T(0, 0) < T(0, 10), "narożnik chłodniejszy niż środek krawędzi");
    assert.ok(T(0, 10) < T(10, 10), "krawędź chłodniejsza niż środek miasta");
});

test("zasada maksimum: stan ustalony mieści się między temperaturami równowagowymi a brzegiem", () => {
    for (const ziarno of [1, 2, 3]) {
        const m = wczytajModel();
        m.nowaSymulacja(undefined, ziarno);
        dokladnyRozruch(m);

        const brzeg = m.temperaturaOdniesienia();
        const rownowagowe = [...m.stan.miasto].map(p => p.skladniki.docelowa - p.skladniki.sasiedzi);
        const min = Math.min(brzeg, ...rownowagowe);
        const max = Math.max(brzeg, ...rownowagowe);

        for (const t of temperatury(m)) {
            assert.ok(t >= min - 1e-9 && t <= max + 1e-9);
        }
    }
});

test("duże jezioro nie wychładza się samo: woda nie jest zimniejsza niż jej temperatura równowagowa", () => {
    const m = jednoliteMiasto("water");
    dokladnyRozruch(m);

    for (const pole of m.stan.miasto) {
        const rownowagowa = pole.skladniki.docelowa - pole.skladniki.sasiedzi;
        assert.ok(pole.temperatura >= rownowagowa - 1e-9);
    }
});

test("w stanie ustalonym cel pola = jego temperatura (składniki sumują się do wyniku)", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 9);
    dokladnyRozruch(m);

    for (const pole of m.stan.miasto) {
        assert.ok(Math.abs(pole.skladniki.docelowa - pole.temperatura) < 1e-6);
    }
});
