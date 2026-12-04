// Test A1: losowanie z ziarnem. Uruchom: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

// "Odcisk" symulacji: tereny, pokrycie, wysokości, pogoda, temperatury.
function odcisk(m) {
    return JSON.stringify({
        pola: m.stan.miasto.map(p => [p.teren.id, p.pokrycie, p.wysokosc, p.temperatura]),
        klimat: m.stan.klimat
    });
}

function pogodaPrzez(m, dni) {
    const wynik = [];
    for (let i = 0; i < dni; i++) {
        m.nastepnaTura();
        wynik.push(`${m.stan.klimat.zachmurzenie}/${m.stan.klimat.wiatr}`);
    }
    return wynik;
}

test("to samo ziarno daje to samo miasto, pogodę i temperatury", () => {
    const a = wczytajModel();
    const b = wczytajModel();

    a.nowaSymulacja(undefined, 12345);
    b.nowaSymulacja(undefined, 12345);
    assert.equal(odcisk(a), odcisk(b));

    assert.deepEqual(pogodaPrzez(a, 50), pogodaPrzez(b, 50));
    assert.equal(odcisk(a), odcisk(b));
});

test("to samo ziarno i udziały z generatora dają to samo miasto", () => {
    const udzialy = { park: 20, block: 50, road: 30 };
    const a = wczytajModel();
    const b = wczytajModel();

    a.nowaSymulacja(udzialy, 7);
    b.nowaSymulacja(udzialy, 7);
    assert.equal(odcisk(a), odcisk(b));
});

test("różne ziarna dają różne miasta", () => {
    const a = wczytajModel();
    const b = wczytajModel();

    a.nowaSymulacja(undefined, 1);
    b.nowaSymulacja(undefined, 2);
    assert.notEqual(odcisk(a), odcisk(b));
});

test("edycja pól nie zmienia pogody kolejnych dni (scenariusze A/B)", () => {
    const a = wczytajModel();
    const b = wczytajModel();

    a.nowaSymulacja(undefined, 99);
    b.nowaSymulacja(undefined, 99);
    b.zmienTeren([0, 1, 2, 21, 22], "house");   // wariant B: zabudowa zamiast tego, co było

    assert.deepEqual(pogodaPrzez(a, 30), pogodaPrzez(b, 30));
});

test("zapis i odczyt zachowują ziarno i dalszy przebieg symulacji", () => {
    const a = wczytajModel();
    a.nowaSymulacja(undefined, 2026);
    pogodaPrzez(a, 10);
    a.zmienTeren([5], "house");

    const plik = JSON.parse(JSON.stringify(a.serializujStan()));
    const b = wczytajModel();
    assert.equal(b.odtworzStan(plik).ok, true);

    assert.equal(b.stan.losowanie.ziarno, 2026);
    assert.equal(b.stan.losowanie.licznikEdycji, a.stan.losowanie.licznikEdycji);
    assert.deepEqual(pogodaPrzez(a, 20), pogodaPrzez(b, 20));
});

test("niepoprawne ziarno jest odrzucane, a stan zostaje nietknięty", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 5);
    const przed = odcisk(m);

    for (const zle of [-1, 1.5, 2 ** 32, NaN, "12"]) {
        assert.equal(m.nowaSymulacja(undefined, zle).ok, false);
    }
    assert.equal(odcisk(m), przed);
    assert.equal(m.stan.losowanie.ziarno, 5);
});

test("generator daje liczby z [0, 1) o średniej ok. 0,5", () => {
    const m = wczytajModel();
    let suma = 0;
    const n = 100000;

    for (let i = 0; i < n; i++) {
        const x = m.losowaZ(42, m.STRUMIENIE.POGODA, i);
        assert.ok(x >= 0 && x < 1);
        suma += x;
    }
    assert.ok(Math.abs(suma / n - 0.5) < 0.01);
});
