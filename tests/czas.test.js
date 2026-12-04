// Test A2: odświeżanie widoku a krok czasu, rozruch, ręczna pogoda.
// Uruchom: node --test "tests/*.test.js"
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

// [...] tworzy tablicę w kontekście testu (model żyje w osobnym kontekście vm,
// a deepEqual porównuje też prototypy tablic).
const temperatury = m => [...m.stan.miasto].map(p => p.temperatura);
const docelowe = m => [...m.stan.miasto].map(p => p.skladniki.docelowa);
const maksRoznica = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));

function nowyModel(ziarno = 314) {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, ziarno);
    return m;
}

test("edycja nie zmienia temperatur, tylko temperatury docelowe", () => {
    const m = nowyModel();
    const przed = temperatury(m);
    const docPrzed = m.stan.miasto[0].skladniki.docelowa;

    m.zmienTeren([0], m.stan.miasto[0].teren.id === "water" ? "skyscraper" : "water");

    assert.deepEqual(temperatury(m), przed);
    assert.notEqual(m.stan.miasto[0].skladniki.docelowa, docPrzed);
});

test("wynik nie zależy od liczby kliknięć (cofnij/ponów, odświeżanie)", () => {
    const a = nowyModel();
    const b = nowyModel();

    a.zmienTeren([10, 11, 12], "park");

    b.zmienTeren([10, 11, 12], "park");
    for (let i = 0; i < 5; i++) {
        b.cofnij();
        b.ponow();
        b.odswiez();
    }

    for (let i = 0; i < 5; i++) {
        a.nastepnaTura();
        b.nastepnaTura();
    }

    assert.deepEqual(temperatury(a), temperatury(b));
});

test("edycja działa stopniowo: temperatury dążą monotonicznie do nowego stanu ustalonego", () => {
    const m = nowyModel();
    m.ustawKlimat("mediumClouds", "mediumWind");      // stała pogoda
    m.zmienTeren([50], "house");                       // dom: < 20 m, nie rzuca cienia
    m.CONFIG.TOLERANCJA_ROZRUCHU = 1e-12;              // dokładny stan ustalony przed edycją
    m.CONFIG.MAKS_ITERACJI_ROZRUCHU = 10000;
    m.rozruch();
    m.zmienTeren([50], "water");                       // obniża temperaturę równowagową pola

    // Nowy stan ustalony liczony na kopii (ta sama data i pogoda).
    const kopia = wczytajModel();
    kopia.odtworzStan(JSON.parse(JSON.stringify(m.serializujStan())));
    kopia.CONFIG.TOLERANCJA_ROZRUCHU = 1e-12;
    kopia.CONFIG.MAKS_ITERACJI_ROZRUCHU = 10000;
    kopia.rozruch();
    const cel = temperatury(kopia);

    let poprzednie = temperatury(m);
    for (let i = 0; i < 10; i++) {
        m.krokCzasu();                                 // krok czasu bez zmiany daty
        const teraz = temperatury(m);

        teraz.forEach((t, j) => {
            assert.ok(t <= poprzednie[j] + 1e-9, `pole ${j} nie powinno się ogrzewać`);
            assert.ok(t >= cel[j] - 1e-9, `pole ${j} nie powinno przeskoczyć stanu ustalonego`);
        });
        assert.ok(teraz[50] < poprzednie[50], "edytowane pole powinno się ochładzać");
        poprzednie = teraz;
    }
});

test("po rozruchu temperatury są w stanie ustalonym", () => {
    const m = nowyModel();

    assert.ok(m.stan.iteracjeRozruchu < m.CONFIG.MAKS_ITERACJI_ROZRUCHU);
    assert.ok(maksRoznica(temperatury(m), docelowe(m)) < 0.001);
});

test("rozruch nie zależy od stanu początkowego", () => {
    const a = nowyModel();
    const b = nowyModel();

    for (const pole of a.stan.miasto) pole.temperatura = -20;
    for (const pole of b.stan.miasto) pole.temperatura = 60;
    a.rozruch();
    b.rozruch();

    assert.ok(maksRoznica(temperatury(a), temperatury(b)) < 0.001);
});

test("rozruch nie dopisuje do historii nic poza stanem początkowym", () => {
    const m = nowyModel();

    assert.equal(m.stan.historiaMiasta.length, 1);
    assert.equal(m.stan.historiaMiasta[0].tura, 0);
    assert.equal(m.stan.miasto[0].historiaTemperatur.length, 1);
});

test("ręczna pogoda zostaje na kolejne tury, a po odblokowaniu wraca pogoda z ziarna", () => {
    const m = nowyModel(77);
    const wzorzec = nowyModel(77);

    m.ustawKlimat("lowClouds", "noWind");
    for (let i = 0; i < 10; i++) {
        m.nastepnaTura();
        wzorzec.nastepnaTura();
        assert.equal(m.stan.klimat.zachmurzenie, "lowClouds");
        assert.equal(m.stan.klimat.wiatr, "noWind");
    }

    m.odblokujKlimat();
    assert.equal(m.stan.klimat.zachmurzenie, wzorzec.stan.klimat.zachmurzenie);
    assert.equal(m.stan.klimat.wiatr, wzorzec.stan.klimat.wiatr);
});

test("zmiana ręcznej pogody nie przesuwa temperatur", () => {
    const m = nowyModel();
    const przed = temperatury(m);

    m.ustawKlimat("highClouds", "strongWind");
    m.ustawKlimat("lowClouds", "noWind");

    assert.deepEqual(temperatury(m), przed);
    assert.equal(m.ustawKlimat("burza", "noWind"), false);
});

test("zapis i odczyt zachowują temperatury i ręczną pogodę", () => {
    const a = nowyModel(1001);
    a.zmienTeren([3, 4], "highrise");
    a.nastepnaTura();
    a.nastepnaTura();
    a.ustawKlimat("lowClouds", "weakWind");

    const plik = JSON.parse(JSON.stringify(a.serializujStan()));
    const b = wczytajModel();
    assert.equal(b.odtworzStan(plik).ok, true);

    assert.deepEqual(temperatury(b), temperatury(a));
    assert.equal(b.stan.klimat.reczny, true);

    for (let i = 0; i < 10; i++) {
        a.nastepnaTura();
        b.nastepnaTura();
    }
    assert.deepEqual(temperatury(b), temperatury(a));
});

test("plik bez temperatur (starsza wersja) przechodzi rozruch", () => {
    const a = nowyModel(5);
    const plik = JSON.parse(JSON.stringify(a.serializujStan()));

    plik.wersja = 2;
    delete plik.losowanie;
    for (const pole of plik.miasto) delete pole.temperatura;

    const b = wczytajModel();
    assert.equal(b.odtworzStan(plik).ok, true);
    assert.ok(maksRoznica(temperatury(b), docelowe(b)) < 0.02);
});
