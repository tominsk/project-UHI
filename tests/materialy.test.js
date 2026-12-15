// Materiały dachów i nawierzchni (javaScript/materialy.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { wczytajModel } = require("../narzedzia/model");
const { wczytajScenariusz, symuluj } = require("../narzedzia/uruchom");

const LIPIEC = 198;
const STYCZEN = 15;
const temperatury = m => Array.from(m.stan.miasto, p => p.temperatura);
const pola = m => Array.from(m.stan.miasto.keys());
const mat = (dach, nawierzchnia = "standard") => ({ dach, nawierzchnia });

function miasto(udzialy = { block: 100 }, ziarno = 7) {
    const m = wczytajModel();
    m.nowaSymulacja(udzialy, ziarno);
    return m;
}

test("materiały standardowe: dodatek dokładnie 0 dla każdego typu terenu", () => {
    const m = wczytajModel();

    for (const teren of m.typyTerenu) {
        for (const dzien of [STYCZEN, LIPIEC]) {
            assert.equal(m.modyfikatorMaterialow({ [teren.id]: 100 }, m.standardoweMaterialy(), dzien), 0);
        }
    }
});

test("wzór: udział dachów × κ × różnica albedo", () => {
    const m = wczytajModel();
    const { lato, zima } = m.WPLYW_ALBEDO;
    const kappa = (lato + zima) / 2 + (lato - zima) / 2 / 0.8989 * Math.cos(2 * Math.PI * (LIPIEC - 197.8) / 365.25);
    const wynik = m.modyfikatorMaterialow({ block: 70, road: 30 }, mat("coolRoof"), LIPIEC);

    assert.ok(Math.abs(wynik + 0.7 * 0.55 * kappa * (0.65 - 0.20)) < 1e-3, String(wynik));
});

test("kierunek: jasne i zielone chłodzą, ciemne grzeją; latem mocniej niż zimą", () => {
    const m = wczytajModel();
    const efekt = (materialy, dzien) => m.modyfikatorMaterialow({ block: 100 }, materialy, dzien);

    for (const chlodny of [mat("coolRoof"), mat("greenRoof"), mat("tileRoof"),
                           mat("standard", "concrete"), mat("standard", "coolPavement"), mat("standard", "grassPaver")]) {
        assert.ok(efekt(chlodny, LIPIEC) < 0, JSON.stringify(chlodny));
        assert.ok(efekt(chlodny, STYCZEN) <= 0, JSON.stringify(chlodny));
        assert.ok(efekt(chlodny, LIPIEC) < efekt(chlodny, STYCZEN), JSON.stringify(chlodny));
    }

    assert.ok(efekt(mat("darkRoof"), LIPIEC) > 0);
    assert.ok(efekt(mat("standard", "asphalt"), LIPIEC) > 0);
});

test("udziały dachów i nawierzchni są w zakresach klasy LCZ i razem ≤ 1", () => {
    const m = wczytajModel();
    const wZakresie = (udzial, zakres) => {
        const [od, doo] = zakres.startsWith(">") ? [Number(zakres.slice(1)), 100] : zakres.split("–").map(Number);
        return udzial * 100 >= od && udzial * 100 <= doo;
    };

    for (const [id, { dach, nawierzchnia }] of Object.entries(m.POWIERZCHNIE_TERENU)) {
        const klasa = m.KLASY_LCZ[m.terenyPoId[id].lcz];

        assert.ok(!dach || wZakresie(dach.udzial, klasa.lambdaB), id);
        assert.ok(wZakresie(nawierzchnia.udzial, klasa.lambdaI), id);
        assert.ok((dach?.udzial ?? 0) + nawierzchnia.udzial <= 1, id);
    }
});

test("chłodne dachy obniżają temperaturę miasta, ale o mniej niż 1,5°C (średnia dobowa)", () => {
    const a = miasto();
    const b = miasto();

    assert.deepEqual({ ...b.zmienMaterialy(pola(b), { dach: "coolRoof" }) }, { ok: true, zmienione: 400, pominiete: 0 });
    a.resetujDoTuryZero();
    b.resetujDoTuryZero();

    const roznica = a.stan.statystyki.srednia - b.stan.statystyki.srednia;
    assert.ok(roznica > 0.05 && roznica < 1.5, String(roznica));
});

test("składniki temperatury z materiałami sumują się do temperatury docelowej", () => {
    const m = miasto();
    m.zmienMaterialy([0, 1], { dach: "greenRoof", nawierzchnia: "coolPavement" });
    const s = m.stan.miasto[0].skladniki;
    const suma = s.baza + s.anomalia + s.teren + s.materialy + s.zachmurzenie + s.wiatr + s.sasiedzi + s.cien;

    assert.ok(s.materialy < 0);
    assert.ok(Math.abs(suma - s.docelowa) < 1e-9);
});

test("pola bez danej powierzchni są pomijane; złe dane nie zmieniają stanu", () => {
    const m = miasto();
    m.zmienTeren([0], "water");
    m.zmienTeren([1], "park");                       // 10% drogi: nawierzchnia tak, dach nie
    const operacje = m.stan.cofnij.length;

    assert.equal(m.zmienMaterialy([0], { dach: "coolRoof" }).powod, "brakPowierzchni");
    assert.equal(m.zmienMaterialy([2], { dach: "asphalt" }).powod, "material");
    assert.equal(m.zmienMaterialy([2], { dach: "toString" }).powod, "material");
    assert.equal(m.zmienMaterialy([2], { sciana: "coolRoof" }).powod, "material");
    assert.equal(m.zmienMaterialy([2], {}).powod, "brakZmiany");
    assert.equal(m.zmienMaterialy([], { dach: "coolRoof" }).powod, "brakZaznaczenia");
    assert.equal(m.stan.cofnij.length, operacje);

    const wynik = m.zmienMaterialy([0, 1, 2], { dach: "coolRoof", nawierzchnia: "concrete" });
    assert.deepEqual({ ...wynik }, { ok: true, zmienione: 2, pominiete: 1 });
    assert.deepEqual({ ...m.stan.miasto[1].materialy }, mat("standard", "concrete"));
    assert.deepEqual({ ...m.stan.miasto[2].materialy }, mat("coolRoof", "concrete"));
});

test("Cofnij / Ponów przywraca materiały; zmiana terenu wraca do standardowych", () => {
    const m = miasto();
    m.zmienMaterialy([5], { dach: "coolRoof" });
    m.cofnij();
    assert.equal(m.stan.miasto[5].materialy.dach, "standard");
    m.ponow();
    assert.equal(m.stan.miasto[5].materialy.dach, "coolRoof");

    m.zmienTeren([5], "house");
    assert.equal(m.stan.miasto[5].materialy.dach, "standard");
    m.cofnij();
    assert.equal(m.stan.miasto[5].materialy.dach, "coolRoof");
});

test("zapis i odczyt zachowują materiały; starszy plik i nieznany materiał = standard", () => {
    const a = miasto();
    a.zmienMaterialy([3], { dach: "greenRoof", nawierzchnia: "grassPaver" });
    const plik = JSON.parse(JSON.stringify(a.serializujStan()));

    const b = wczytajModel();
    assert.equal(b.odtworzStan(plik).ok, true);
    assert.deepEqual({ ...b.stan.miasto[3].materialy }, mat("greenRoof", "grassPaver"));
    a.nastepnaTura();
    b.nastepnaTura();
    assert.deepEqual(temperatury(b), temperatury(a));

    plik.wersja = 6;
    delete plik.miasto[3].materialy;
    plik.miasto[4].materialy = { dach: "constructor", nawierzchnia: 5 };
    assert.equal(b.odtworzStan(plik).ok, true);
    assert.deepEqual({ ...b.stan.miasto[3].materialy }, mat("standard"));
    assert.deepEqual({ ...b.stan.miasto[4].materialy }, mat("standard"));
});

test("scenariusz: edycja \"materialy\" zmienia wynik; błędna kończy się komunikatem", () => {
    const plik = path.join(__dirname, "..", "scenariusze", "przyklad-D-chlodne-dachy.json");
    const s = wczytajScenariusz(plik);
    s.tury = 2;
    const bez = { ...s, edycje: [] };

    const a = symuluj(bez, 1);
    const d = symuluj(s, 1);

    assert.ok(d.przebieg.at(-1).srednia_C < a.przebieg.at(-1).srednia_C);
    assert.ok(d.pola.some(p => p.dach === "coolRoof" && p.wplyw_materialow_C < 0));
    assert.throws(() => symuluj({ ...s, edycje: [{ pola: [0], materialy: { dach: "zloto" } }] }, 1), /coolRoof/);
});
