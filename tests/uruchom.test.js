// Test A3: serie symulacji bez interfejsu (narzedzia/uruchom.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { wczytajScenariusz, symuluj, doCsv } = require("../narzedzia/uruchom");

const plik = nazwa => path.join(__dirname, "..", "scenariusze", nazwa);

test("ten sam scenariusz daje identyczne wyniki", () => {
    const s = wczytajScenariusz(plik("przyklad-B-park.json"));
    s.tury = 10;

    const a = symuluj(s, 3);
    const b = symuluj(s, 3);

    assert.equal(doCsv(a.przebieg), doCsv(b.przebieg));
    assert.equal(doCsv(a.pola), doCsv(b.pola));
});

test("A i B z tym samym ziarnem mają tę samą pogodę, a różnią się temperaturą", () => {
    const sA = wczytajScenariusz(plik("przyklad-A-bez-parku.json"));
    const sB = wczytajScenariusz(plik("przyklad-B-park.json"));
    sA.tury = sB.tury = 15;

    const a = symuluj(sA, 2).przebieg;
    const b = symuluj(sB, 2).przebieg;

    assert.deepEqual(a.map(w => w.zachmurzenie + w.wiatr), b.map(w => w.zachmurzenie + w.wiatr));
    assert.ok(b.every((w, i) => w.srednia_C < a[i].srednia_C), "park powinien obniżać średnią");
});

test("tura 0 to stan ustalony po edycjach", () => {
    const s = wczytajScenariusz(plik("przyklad-B-park.json"));
    s.tury = 0;

    for (const p of symuluj(s, 1).pola) {
        assert.ok(Math.abs(p.temperatura_C - p.docelowa_C) < 0.001);
    }
});

test("format polski: średnik i przecinek dziesiętny", () => {
    const csv = doCsv([{ a: 1.5, b: "x" }], true);
    assert.equal(csv, "a;b\r\n1,5000;x\r\n");
});
