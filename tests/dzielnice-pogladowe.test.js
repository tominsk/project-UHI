// Poglądowe dzielnice (narzedzia/dzielnice-pogladowe.js), edycje po dzielnicy,
// dzielnice.csv (narzedzia/uruchom.js) i porównanie wariantów (narzedzia/porownaj.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { wczytajModel } = require("../narzedzia/model");
const { zbudujMape } = require("../narzedzia/dzielnice-pogladowe");
const { wczytajScenariusz, symuluj } = require("../narzedzia/uruchom");
const { porownaj } = require("../narzedzia/porownaj");

const KATALOG = path.join(__dirname, "..", "scenariusze", "dzielnice-pogladowe");
const scenariusz = (nazwa, tury = 3) => {
    const s = wczytajScenariusz(path.join(KATALOG, nazwa));
    s.tury = tury;
    return s;
};

// Wiersze dzielnic -> Map jak w porownaj.js
const wariant = (nazwa, wiersze) =>
    ({ nazwa, wiersze: new Map(wiersze.map(w => [`${w.ziarno}|${w.tura}|${w.dzielnica_id}`, w])) });

test("mapa.json w repozytorium jest aktualna (zgodna z generatorem)", () => {
    const zPliku = JSON.parse(fs.readFileSync(path.join(KATALOG, "mapa.json"), "utf8"));
    assert.deepEqual(zPliku, JSON.parse(JSON.stringify(zbudujMape())));
});

test("mapa wczytuje się bez napraw, każde pole ma dzielnicę", () => {
    const m = wczytajModel();
    const wynik = m.odtworzStan(JSON.parse(fs.readFileSync(path.join(KATALOG, "mapa.json"), "utf8")));

    assert.equal(wynik.ok, true);
    assert.equal(wynik.naprawione, 0);
    assert.equal(m.stan.dzielnice.length, 6);
    assert.ok(m.stan.miasto.every(pole => pole.district !== null));
});

test("na mapie odniesienia Śródmieście jest najcieplejsze, park i nadrzecze chłodniejsze od terenu podmiejskiego", () => {
    const wiersze = symuluj(scenariusz("0-stan-obecny.json", 0), 1).dzielnice;
    const dT = nazwa => wiersze.find(w => w.dzielnica === nazwa).deltaT_C;

    assert.equal(wiersze.length, 6);
    assert.ok(wiersze.every(w => dT("Śródmieście") >= w.deltaT_C));
    assert.ok(dT("Park miejski") < 0 && dT("Nadrzecze") < 0);
});

test("edycja \"dzielnica\" + \"zTerenu\" zmienia tylko wybrane pola", () => {
    const przed = symuluj(scenariusz("0-stan-obecny.json", 0), 1).pola;
    const po = symuluj(scenariusz("1-zielone-srodmiescie.json", 0), 1).pola;

    po.forEach((p, i) => {
        const zmienione = p.pokrycie !== przed[i].pokrycie;
        const wSrodmiesciu = przed[i].dzielnica === 1 && ["plaza", "block"].includes(przed[i].teren);
        assert.equal(zmienione, wSrodmiesciu, `pole ${i}`);
    });
});

test("nieznana dzielnica i pusty wybór kończą się czytelnym błędem", () => {
    const s = scenariusz("0-stan-obecny.json", 0);

    s.edycje = [{ dzielnica: "Nie ma takiej", teren: "park" }];
    assert.throws(() => symuluj(s, 1), /nie ma dzielnicy.*dostępne: Śródmieście/);

    s.edycje = [{ dzielnica: "Park miejski", zTerenu: "skyscraper", teren: "park" }];
    assert.throws(() => symuluj(s, 1), /żadne z wybranych pól/);
});

test("porównanie: efekt edycji największy w zmienionej dzielnicy, odniesienie ma zmianę 0", () => {
    const odn = wariant("A", symuluj(scenariusz("0-stan-obecny.json"), 2).dzielnice);
    const ziel = wariant("B", symuluj(scenariusz("1-zielone-srodmiescie.json"), 2).dzielnice);
    const gest = wariant("C", symuluj(scenariusz("3-zageszczenie.json"), 2).dzielnice);

    const wynik = porownaj(odn, [ziel, gest]);
    const zmiana = (w, d) => wynik.find(r => r.wariant === w && r.dzielnica === d).zmiana_deltaT_C;

    assert.ok(wynik.filter(r => r.wariant === "A").every(r => r.zmiana_deltaT_C === 0));
    assert.ok(zmiana("B", "Śródmieście") < -0.1);
    assert.ok(zmiana("C", "Osiedle domów") > 0.1);

    for (const r of wynik.filter(r => r.wariant === "B" && r.dzielnica !== "Śródmieście")) {
        assert.ok(Math.abs(r.zmiana_deltaT_C) < Math.abs(zmiana("B", "Śródmieście")));
    }
});
