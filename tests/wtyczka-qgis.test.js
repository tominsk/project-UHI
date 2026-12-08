// Wtyczka QGIS (qgis/symulator_uhi) musi znać te same typy terenu, siatkę
// i skalę ΔT co symulator. Sam kod wtyczki testuje qgis/testy/test_wtyczki.py
// (wymaga QGIS); ten test sprawdza tylko zgodność danych i działa bez QGIS.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { wczytajModel } = require("../narzedzia/model");

const typyPy = fs.readFileSync(path.join(__dirname, "..", "qgis", "symulator_uhi", "typy.py"), "utf8");
const m = wczytajModel();

// Fragment pliku Pythona między nazwą stałej a pierwszą linią z samym "]" lub "}".
function blok(nazwa) {
    const start = typyPy.indexOf(`${nazwa} = `);
    assert.ok(start >= 0, `brak ${nazwa} w typy.py`);
    const koniec = typyPy.slice(start).search(/\n[\]}]\n/);
    return typyPy.slice(start, start + koniec);
}

test("wtyczka zna te same typy terenu w tej samej kolejności i z tymi samymi klasami LCZ", () => {
    const zWtyczki = [...blok("TYPY_TERENU").matchAll(/\("(\w+)", "[^"]*", "(\w+)"\)/g)].map(d => [d[1], d[2]]);
    const zSymulatora = [...m.typyTerenu].map(t => [t.id, t.lcz]);

    assert.deepEqual(zWtyczki, zSymulatora);
});

test("kolejność nakładania i przypisanie Urban Atlas używają tylko znanych typów", () => {
    const id = new Set([...m.typyTerenu].map(t => t.id));
    const kolejnosc = [...blok("KOLEJNOSC_NAKLADANIA").matchAll(/"(\w+)"/g)].map(d => d[1]);
    const ua = [...blok("URBAN_ATLAS_2018").matchAll(/"\d+": "(\w+)"/g)].map(d => d[1]);

    assert.deepEqual([...kolejnosc].sort(), [...id].sort(), "każdy typ dokładnie raz");
    assert.ok(ua.length > 20);
    for (const typ of ua) {
        assert.ok(id.has(typ), `nieznany typ ${typ}`);
    }
});

test("siatka wtyczki ma wymiary symulatora", () => {
    assert.equal(Number(typyPy.match(/LICZBA_OCZEK = (\d+)/)[1]), m.CONFIG.ROZMIAR_MIASTA);
    assert.equal(Number(typyPy.match(/BOK_OCZKA_M = ([\d.]+)/)[1]), m.CONFIG.ROZMIAR_POLA_M);
});

test("skala kolorów ΔT jak w widoku temperatury symulatora", () => {
    const config = fs.readFileSync(path.join(__dirname, "..", "javaScript", "config.js"), "utf8");
    const zSymulatora = [...config.slice(config.indexOf("const SKALA_DELTA_T")).split("];")[0]
        .matchAll(/do: (-?[\d.]+|Infinity),\s*kolor: "(#\w+)"/g)]
        .map(d => [d[1] === "Infinity" ? null : Number(d[1]), d[2]]);
    const zWtyczki = [...blok("SKALA_DELTA_T").matchAll(/\((-?[\d.]+|None), "(#\w+)"\)/g)]
        .map(d => [d[1] === "None" ? null : Number(d[1]), d[2]]);

    assert.equal(zWtyczki.length, 9);
    assert.deepEqual(zWtyczki, zSymulatora);
});
