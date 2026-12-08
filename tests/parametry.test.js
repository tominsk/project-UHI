// Ręczna zmiana parametrów modelu (javaScript/parametry.js, zakładka „Parametry”).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { wczytajModel } = require("../narzedzia/model");
const { wczytajScenariusz, symuluj } = require("../narzedzia/uruchom");

// Array.from: tablica z tego kontekstu (tablice z vm nie są równe w deepStrictEqual).
const temperatury = m => Array.from(m.stan.miasto, p => p.temperatura);

function miasto(ziarno = 7) {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, ziarno);
    return m;
}

test("bez zmian: wartości = domyślne, stan.parametry jest pusty", () => {
    const m = miasto();

    assert.deepEqual(m.wartosciParametrow(), m.DOMYSLNE_PARAMETRY);
    assert.deepEqual({ ...m.stan.parametry }, {});
    assert.equal(m.DOMYSLNE_PARAMETRY["teren.block.lato"], 1.1);
    assert.equal(m.DOMYSLNE_PARAMETRY["wymiana.dyfuzja"], 0.03);
    assert.equal(m.DOMYSLNE_PARAMETRY["wymiana.wagaNaroznikow"], 0.5);
});

test("każdy parametr da się odczytać i ustawić (wartość wraca w wartosciParametrow)", () => {
    const m = miasto();

    for (const p of m.PARAMETRY) {
        const nowa = p.calkowita ? Math.min(p.max, m.DOMYSLNE_PARAMETRY[p.id] + 1) : (p.min + p.max) / 2;
        p.ustaw(nowa);
        assert.equal(m.wartosciParametrow()[p.id], nowa, p.id);
    }
});

test("cieplejsza zabudowa podnosi temperaturę miasta i ΔT; zapisuje się tylko zmiana", () => {
    const a = miasto();
    const b = miasto();

    assert.equal(b.zastosujParametry({ "teren.block.lato": 3 }).ok, true);
    b.resetujDoTuryZero();

    assert.deepEqual({ ...b.stan.parametry }, { "teren.block.lato": 3 });
    assert.equal(b.terenyPoId.block.modyfikator.lato, 3);
    assert.ok(b.stan.statystyki.srednia > a.stan.statystyki.srednia);
    assert.ok(b.stan.statystyki.deltaSrednia > a.stan.statystyki.deltaSrednia);
});

test("błędne parametry są odrzucane, a model zostaje bez zmian", () => {
    const m = miasto();
    m.zastosujParametry({ "tlo.srednia": 12 });
    const przed = m.wartosciParametrow();

    const bledne = [
        [{ "nie.ma.takiego": 1 }, "paramUnknown"],
        [{ "teren.park.lato": 99 }, "paramOutOfRange"],
        [{ "teren.park.lato": "1" }, "paramOutOfRange"],
        [{ "teren.park.lato": NaN }, "paramOutOfRange"],
        [{ "teren.house.minWysokosc": 2.5 }, "paramOutOfRangeInt"],
        [{ "teren.house.minWysokosc": 50 }, "paramHeights"],
        [{ "pogoda.lowClouds.waga": 0, "pogoda.mediumClouds.waga": 0, "pogoda.highClouds.waga": 0 }, "paramWeights"],
        [{ "wymiana.dyfuzja": 0.2 }, "paramUnstable"],
        [[1, 2], "paramBadFile"]
    ];

    for (const [nadpisania, klucz] of bledne) {
        const wynik = m.zastosujParametry(nadpisania);
        assert.equal(wynik.ok, false, JSON.stringify(nadpisania));
        assert.equal(wynik.klucz, klucz, JSON.stringify(nadpisania));
        assert.deepEqual(m.wartosciParametrow(), przed);
        assert.deepEqual({ ...m.stan.parametry }, { "tlo.srednia": 12 });
    }
});

test("granica stabilności: k · Σw ≤ b_min jest dozwolone, powyżej — nie", () => {
    const m = miasto();
    // lądy C = 1,2 -> b = 0,375; Σw = 4 + 4 · 0,5 = 6 -> k_maks = 0,0625
    assert.equal(m.sprawdzParametry({ "wymiana.dyfuzja": 0.0625 }).ok, true);
    assert.equal(m.sprawdzParametry({ "wymiana.dyfuzja": 0.063 }).ok, false);
    // mniejsza waga narożnych pozwala na większe k
    assert.equal(m.sprawdzParametry({ "wymiana.dyfuzja": 0.09, "wymiana.wagaNaroznikow": 0 }).ok, true);
});

test("zmiany nie kumulują się: każde zastosowanie zaczyna od wartości domyślnych", () => {
    const m = miasto();
    m.zastosujParametry({ "teren.park.lato": -2 });
    m.zastosujParametry({ "teren.water.zima": 1 });

    assert.equal(m.terenyPoId.park.modyfikator.lato, 0);
    assert.equal(m.terenyPoId.water.modyfikator.zima, 1);
    assert.deepEqual({ ...m.stan.parametry }, { "teren.water.zima": 1 });
});

test("przywrócenie domyślnych daje dokładnie ten sam wynik co model bez zmian", () => {
    const a = miasto(11);
    const b = miasto(11);

    b.zastosujParametry({ "teren.road.lato": 2, "wymiana.dyfuzja": 0.05, "pogoda.noWind.waga": 5 });
    b.resetujDoTuryZero();
    b.zastosujParametry({});
    b.resetujDoTuryZero();

    for (let i = 0; i < 20; i++) {
        a.nastepnaTura();
        b.nastepnaTura();
    }

    assert.deepEqual(temperatury(b), temperatury(a));
    assert.deepEqual(b.wartosciParametrow(), b.DOMYSLNE_PARAMETRY);
});

test("waga narożnych zmienia wszystkie cztery kierunki po przekątnej", () => {
    const m = miasto();
    m.zastosujParametry({ "wymiana.wagaNaroznikow": 0.25 });

    const wagi = Array.from(m.KIERUNKI_SASIADOW).filter(([dy, dx]) => dy && dx).map(([, , w]) => w);
    assert.deepEqual(wagi, [0.25, 0.25, 0.25, 0.25]);
});

test("zapis mapy (wersja 5) przenosi parametry; wczytanie odtwarza te same temperatury", () => {
    const a = miasto(5);
    a.zastosujParametry({ "teren.block.lato": 2, "tlo.srednia": 10 });
    a.resetujDoTuryZero();
    a.nastepnaTura();

    const zapis = JSON.parse(JSON.stringify(a.serializujStan()));
    assert.equal(zapis.wersja, 5);
    assert.deepEqual(zapis.parametry, { "teren.block.lato": 2, "tlo.srednia": 10 });

    const b = wczytajModel();
    assert.equal(b.odtworzStan(zapis).ok, true);
    assert.deepEqual({ ...b.stan.parametry }, zapis.parametry);

    a.nastepnaTura();
    b.nastepnaTura();
    assert.deepEqual(temperatury(b), temperatury(a));
});

test("plik mapy z błędnymi parametrami nie zmienia stanu", () => {
    const m = miasto(5);
    const zapis = JSON.parse(JSON.stringify(m.serializujStan()));
    const przed = temperatury(m);

    zapis.parametry = { "teren.block.lato": 50 };
    const wynik = m.odtworzStan(zapis);

    assert.equal(wynik.ok, false);
    assert.equal(wynik.klucz, "loadBadParams");
    assert.deepEqual(temperatury(m), przed);
    assert.equal(m.terenyPoId.block.modyfikator.lato, 1.1);
});

test("scenariusz: pole \"parametry\" zmienia wynik i trafia do metadanych", () => {
    const plik = path.join(__dirname, "..", "scenariusze", "przyklad-A-bez-parku.json");
    const zwykly = wczytajScenariusz(plik);
    const zmieniony = wczytajScenariusz(plik);
    zwykly.tury = zmieniony.tury = 3;
    zmieniony.parametry = { "teren.block.lato": 2.5 };

    const a = symuluj(zwykly, 1);
    const b = symuluj(zmieniony, 1);

    assert.deepEqual(a.parametry, {});
    assert.deepEqual(b.parametry, { "teren.block.lato": 2.5 });
    assert.ok(b.przebieg.at(-1).deltaT_C > a.przebieg.at(-1).deltaT_C);
});

test("scenariusz: błędne parametry kończą się czytelnym błędem", () => {
    const s = wczytajScenariusz(path.join(__dirname, "..", "scenariusze", "przyklad-A-bez-parku.json"));
    s.tury = 1;
    s.parametry = { "wymiana.dyfuzja": 0.5 };

    assert.throws(() => symuluj(s, 1), /paramUnstable/);
});
