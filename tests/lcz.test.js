// Testy C1–C2: klasy LCZ i modyfikatory terenu z literatury.
const test = require("node:test");
const assert = require("node:assert/strict");
const { wczytajModel } = require("../narzedzia/model");

const m = wczytajModel();
const dniRoku = (od, ileDni) => Array.from({ length: ileDni }, (_, i) => od + i);
const srednia = a => a.reduce((x, y) => x + y, 0) / a.length;
// VI–VIII i XII–II w roku nieprzestępnym (dzień roku 1 = 1 stycznia)
const LATO = dniRoku(152, 92);
const ZIMA = [...dniRoku(335, 31), ...dniRoku(1, 59)];

test("każdy typ terenu ma klasę LCZ, modyfikator lato/zima i źródło ze statusem", () => {
    for (const teren of m.typyTerenu) {
        assert.ok(teren.lcz in m.KLASY_LCZ, `${teren.id}: klasa ${teren.lcz}`);
        assert.ok(Number.isFinite(teren.modyfikator.lato) && Number.isFinite(teren.modyfikator.zima), teren.id);
        assert.match(teren.zrodloModyfikatora, /^(pomiar|szacunek): .{20,}/, teren.id);
    }
});

test("średnia modyfikatora z VI–VIII = lato, z XII–II = zima (jak w danych)", () => {
    for (const teren of m.typyTerenu) {
        const lato = srednia(LATO.map(d => m.modyfikatorTerenu(teren, d)));
        const zima = srednia(ZIMA.map(d => m.modyfikatorTerenu(teren, d)));

        assert.ok(Math.abs(lato - teren.modyfikator.lato) < 0.02, `${teren.id} lato ${lato.toFixed(3)}`);
        assert.ok(Math.abs(zima - teren.modyfikator.zima) < 0.02, `${teren.id} zima ${zima.toFixed(3)}`);
    }
});

test("woda: latem chłodniejsza, zimą cieplejsza od terenu podmiejskiego", () => {
    const woda = m.terenyPoId.water;

    assert.ok(m.modyfikatorTerenu(woda, 198) < 0);
    assert.ok(m.modyfikatorTerenu(woda, 15) > 0);
});

test("kolejność klas zgodna z pomiarami: LCZ 2 > LCZ 6 > LCZ D = 0", () => {
    const { block, house } = m.terenyPoId;

    assert.ok(block.modyfikator.lato > house.modyfikator.lato && house.modyfikator.lato > 0);
    assert.ok(block.modyfikator.zima > house.modyfikator.zima && house.modyfikator.zima > 0);
});

test("wysokości zabudowy w zakresach klas LCZ", () => {
    const { house, block, highrise, skyscraper } = m.terenyPoId;

    assert.deepEqual([house.minWysokosc, house.maxWysokosc], [3, 10]);     // LCZ 6: 3–10 m
    assert.deepEqual([block.minWysokosc, block.maxWysokosc], [10, 25]);    // LCZ 2: 10–25 m
    assert.ok(highrise.minWysokosc > 25 && skyscraper.minWysokosc > 25);  // LCZ 4, 1: > 25 m
});

test("intensywność UHI w mieście mieszanym jest rzędu pomiarów (0–1,5°C) i większa latem", () => {
    const x = wczytajModel();
    x.nowaSymulacja({ block: 30, house: 25, road: 15, park: 15, forest: 5, water: 5, industrial: 5 }, 11);
    x.stan.dataStartowa = "2027-01-01";
    x.resetujDoTuryZero();

    const dT = [x.stan.statystyki.deltaSrednia];
    for (let t = 1; t < 365; t++) {
        x.nastepnaTura();
        dT.push(x.stan.statystyki.deltaSrednia);
    }

    const lato = srednia(LATO.map(d => dT[d - 1]));
    const zima = srednia(ZIMA.map(d => dT[d - 1]));

    assert.ok(srednia(dT) > 0 && srednia(dT) < 1.5, `średnie ΔT ${srednia(dT).toFixed(2)}`);
    assert.ok(lato > zima, `lato ${lato.toFixed(2)} > zima ${zima.toFixed(2)}`);
});
