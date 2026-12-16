// Test: gotowe scenariusze miast (javaScript/miasta.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { wczytajModel } = require("../narzedzia/model");
const { wczytajScenariusz, symuluj } = require("../narzedzia/uruchom");

const { GOTOWE_MIASTA } = wczytajModel();
const IDS = [...GOTOWE_MIASTA].map(miasto => miasto.id);

function wczytaj(id, ziarno) {
    const m = wczytajModel();
    assert.equal(m.wczytajGotoweMiasto(id, ziarno).ok, true);
    return m;
}

test("id są unikalne, a nazwy i opisy są w obu językach", () => {
    assert.equal(new Set(IDS).size, IDS.length);

    for (const miasto of GOTOWE_MIASTA) {
        for (const teksty of [miasto.nazwa, miasto.opis, ...miasto.dzielnice.map(d => d.nazwa)]) {
            assert.ok(teksty.pl && teksty.en, miasto.id);
        }
    }
});

for (const miasto of GOTOWE_MIASTA) {
    test(`${miasto.id}: plan, pokrycie, materiały i dzielnice są poprawne`, () => {
        const m = wczytaj(miasto.id);
        const n = m.CONFIG.ROZMIAR_MIASTA;

        assert.equal(miasto.plan.length, n);
        miasto.plan.forEach((wiersz, i) => assert.equal(wiersz.length, n, `wiersz ${i}`));
        assert.ok([...miasto.plan.join("")].every(znak => znak in m.LEGENDA_PLANU));

        const typy = m.polaPlanu(miasto);

        m.stan.miasto.forEach((pole, i) => {
            const suma = Object.values(pole.pokrycie).reduce((a, b) => a + b, 0);
            const najwiekszy = Object.entries(pole.pokrycie).sort((a, b) => b[1] - a[1])[0][0];

            assert.equal(suma, 100);
            assert.equal(pole.teren.id, typy[i]);
            assert.equal(najwiekszy, typy[i]);
            assert.ok(pole.materialy.dach in m.MATERIALY.dach);
            assert.ok(pole.materialy.nawierzchnia in m.MATERIALY.nawierzchnia);
            assert.ok(pole.district !== null || typy[i] === "water", `pole ${i} bez dzielnicy`);
            assert.ok(Number.isFinite(pole.temperatura));
        });

        // Ustawienia podane dla typu, którego nie ma na planie, to literówka.
        for (const klucz of ["pokrycia", "wysokosci", "materialy"]) {
            for (const typ of Object.keys(miasto[klucz] ?? {})) {
                assert.ok(typy.includes(typ), `${klucz}.${typ}`);
            }
        }

        // Żadna dzielnica nie jest pusta (zasłonięta przez późniejsze).
        for (const dzielnica of m.stan.dzielnice) {
            assert.ok(m.stan.miasto.some(pole => pole.district === dzielnica.id), dzielnica.nazwa);
            assert.ok(miasto.dzielnice.some(d => d.nazwa.pl === dzielnica.nazwa), "nazwa nie jest ucięta");
        }
    });

    test(`${miasto.id}: zapis i odczyt odtwarzają miasto`, () => {
        const m = wczytaj(miasto.id);
        const zapis = JSON.stringify(m.serializujStan());
        const kopia = wczytajModel();

        assert.deepEqual({ ...kopia.odtworzStan(JSON.parse(zapis)) }, { ok: true, naprawione: 0 });
        assert.equal(JSON.stringify(kopia.serializujStan()), zapis);
    });
}

test("wszystkie miasta mają tę samą pogodę i falę upałów od 8 lipca", () => {
    const przebiegi = IDS.map((id) => {
        const m = wczytaj(id);
        assert.equal(m.kalendarz().data, "2026-07-01");

        return Array.from({ length: 15 }, () => {
            m.nastepnaTura();
            return `${m.stan.klimat.zachmurzenie} ${m.stan.klimat.wiatr} ${m.anomaliaDnia()}`;
        });
    });

    przebiegi.forEach(p => assert.deepEqual(p, przebiegi[0]));
    assert.equal(przebiegi[0][6], "lowClouds noWind 6");      // tura 7 = 8 lipca
});

test("wczytanie zastępuje poprzedni stan i jest powtarzalne", () => {
    const m = wczytajModel();
    m.nowaSymulacja(undefined, 5);
    m.ustawKlimat("highClouds", "strongWind");
    m.nastepnaTura();
    m.wczytajGotoweMiasto("stareMiasto");

    assert.equal(JSON.stringify(m.serializujStan()), JSON.stringify(wczytaj("stareMiasto").serializujStan()));
    assert.equal(m.stan.cofnij.length, 0);
});

test("nieznane miasto albo złe ziarno nie zmienia stanu", () => {
    const m = wczytaj("blokowisko");
    const przed = JSON.stringify(m.serializujStan());

    assert.equal(m.wczytajGotoweMiasto("atlantyda").ok, false);
    assert.equal(m.wczytajGotoweMiasto("zielone", -1).ok, false);
    assert.equal(JSON.stringify(m.serializujStan()), przed);
});

test("betonowe i zielone: te same budynki, a zielone jest chłodniejsze", () => {
    const a = wczytaj("betonowe");
    const b = wczytaj("zielone");

    a.stan.miasto.forEach((pole, i) => {
        const po = b.stan.miasto[i];

        if (pole.teren.zabudowa || po.teren.zabudowa) {
            assert.equal(po.teren.id, pole.teren.id);
            assert.equal(po.wysokosc, pole.wysokosc);
            assert.equal(po.pokrycie[po.teren.id] ?? 0, pole.pokrycie[pole.teren.id] ?? 0);
        }
    });

    for (let i = 0; i < 14; i++) {
        a.nastepnaTura();
        b.nastepnaTura();
        assert.ok(b.stan.statystyki.srednia < a.stan.statystyki.srednia);
    }
});

test("uruchom.js: miasto.gotowe; data i anomalie scenariusza mają pierwszeństwo", () => {
    const s = wczytajScenariusz(path.join(__dirname, "..", "scenariusze", "przyklad-E-betonowe.json"));
    s.tury = 8;

    const zFala = symuluj(s, 1).przebieg;
    assert.equal(zFala[0].data, "2026-07-01");
    assert.equal(zFala[7].anomalia_C, 6);

    const bezFali = symuluj({ ...s, anomalie: [], dataStartowa: "2026-01-10" }, 1).przebieg;
    assert.equal(bezFali[0].data, "2026-01-10");
    assert.ok(bezFali.every(w => w.anomalia_C !== 6));

    assert.throws(() => symuluj({ ...s, miasto: { gotowe: "atlantyda" } }, 1), /atlantyda/);
});
