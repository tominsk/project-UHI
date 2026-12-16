#!/usr/bin/env node
// =====================================================================
// narzedzia/wzorce.js — wyniki wersji JS jako wzorzec dla modelu w Pythonie
//
// Użycie (po każdej zmianie modelu w javaScript/):
//   node narzedzia/wzorce.js
//
// Wykonuje operacje z tests/python/wzorce/przypadki.json i zapisuje wyniki
// w tests/python/wzorce/wyniki.json. Test tests/python/test_zgodnosc_js.py
// wykonuje te same operacje w Pythonie (pakiet uhi) i porównuje liczby.
//
// Przypadek: { nazwa, operacje: [[operacja, argument, ...], ...] }.
// Opcjonalne argumenty: plik przypadków, plik wyników, --pelne (cały stan
// z historią pól i pełną precyzją).
// =====================================================================

const fs = require("node:fs");
const path = require("node:path");
const { wczytajModel } = require("./model");

const PROJEKT = path.join(__dirname, "..");
const KATALOG = path.join(PROJEKT, "tests", "python", "wzorce");

const OPERACJE = {
    nowaSymulacja: (m, udzialy, ziarno) => m.nowaSymulacja(udzialy ?? undefined, ziarno),
    gotoweMiasto: (m, id, ziarno) => m.wczytajGotoweMiasto(id, ziarno),
    tury: (m, ile) => { for (let i = 0; i < ile; i++) m.nastepnaTura(); },
    nastepnaPora: m => m.zmienPoreRoku(),
    reset: m => m.resetujDoTuryZero(),
    dataStartowa: (m, data) => { m.stan.dataStartowa = data; m.resetujDoTuryZero(); },
    teren: (m, pola, id) => m.zmienTeren(pola, id),
    pokrycie: (m, pola, pokrycie) => m.zastosujPokrycie(pola, pokrycie),
    materialy: (m, pola, zmiana) => m.zmienMaterialy(pola, zmiana),
    cofnij: m => m.cofnij(),
    ponow: m => m.ponow(),
    utworzDzielnice: (m, typ, nazwa) => m.utworzDzielnice(typ, nazwa) !== null,
    usunDzielnice: (m, id) => m.usunDzielnice(id) >= 0,
    przypiszDzielnice: (m, pola, id) => m.przypiszDzielnice(pola, id),
    pogoda: (m, zachmurzenie, wiatr) => m.ustawKlimat(zachmurzenie, wiatr),
    pogodaLosowa: m => m.odblokujKlimat(),
    dodajAnomalie: (m, opis) => m.dodajAnomalie(opis),
    zmienAnomalie: (m, id, zmiany) => m.zmienAnomalie(id, zmiany),
    zakonczAnomalie: (m, id) => m.zakonczAnomalieDzis(id),
    usunAnomalie: (m, id) => m.usunAnomalie(id),
    parametry: (m, zmiany) => m.zastosujParametry(zmiany),
    // Zapis i odczyt tego samego modelu. zmiany podmienia klucze pliku
    // (null = usuń klucz), a zmianyPol — klucze każdego pola mapy.
    zapisOdczyt: (m, zmiany = {}, zmianyPol = {}) => {
        const plik = JSON.parse(JSON.stringify(m.serializujStan()));
        const podmien = (obiekt, nowe) => {
            for (const [klucz, wartosc] of Object.entries(nowe)) {
                if (wartosc === null) delete obiekt[klucz]; else obiekt[klucz] = wartosc;
            }
        };
        podmien(plik, zmiany);
        if (Array.isArray(plik.miasto)) plik.miasto.forEach(pole => podmien(pole, zmianyPol));
        return m.odtworzStan(plik);
    },
    // Import pliku z katalogu projektu; zamiany = [[tekst, nowy tekst], ...] (wszystkie wystąpienia).
    importQgis: (m, plik, ziarno, zamiany = []) => {
        let tekst = fs.readFileSync(path.join(PROJEKT, plik), "utf8");
        for (const [stary, nowy] of zamiany) tekst = tekst.split(stary).join(nowy);
        return m.importujZQgis(tekst, plik, { ziarno });
    }
};

// true albo powód odrzucenia operacji (false, gdy funkcja nie podaje powodu).
function ocena(wynik) {
    if (wynik && typeof wynik === "object" && wynik.ok === false) {
        return wynik.klucz ?? wynik.powod;
    }

    return wynik !== false;
}

function skrot(m) {
    const st = m.stan.statystyki;
    const k = m.stan.klimat;

    return st && [m.stan.tura, m.kalendarz().data, k.zachmurzenie, k.wiatr, m.anomaliaDnia(), st.srednia, st.odniesienie, st.min, st.max];
}

function wykonaj(przypadek, pelne) {
    const m = wczytajModel();
    const kroki = przypadek.operacje.map(([nazwa, ...argumenty]) =>
        [ocena(OPERACJE[nazwa](m, ...argumenty)), skrot(m)]);
    const zapis = JSON.parse(JSON.stringify(m.serializujStan()));

    if (!pelne) {
        zapis.miasto = {
            teren: zapis.miasto.map(p => p.teren).join(" "),
            materialy: zapis.miasto.map(p => `${p.materialy.dach}/${p.materialy.nawierzchnia}`).join(" "),
            wysokosc: zapis.miasto.map(p => p.wysokosc),
            district: zapis.miasto.map(p => p.district),
            temperatura: zapis.miasto.map(p => p.temperatura),
            historiaPola0: zapis.miasto[0].historiaTemperatur
        };
    }

    const { bezDzielnicy, dzielnice } = m.stan.statystykiDzielnic;

    return {
        nazwa: przypadek.nazwa,
        kroki,
        iteracjeRozruchu: m.stan.iteracjeRozruchu,
        sredniaWysokoscZabudowy: m.stan.statystyki.sredniaWysokoscZabudowy,
        udzialTerenu: m.stan.statystyki.udzialTerenu,
        dzielnice: [...dzielnice.map(d => d.stat), bezDzielnicy].map(s => s && [s.liczbaPol, s.roznicaDoMiasta, s.powierzchnie]),
        zapis
    };
}

const argumenty = process.argv.slice(2);
const pelne = argumenty.includes("--pelne");
const [wejscie = path.join(KATALOG, "przypadki.json"), wyjscie = path.join(KATALOG, "wyniki.json")] =
    argumenty.filter(a => !a.startsWith("--"));

// Wzorzec w repozytorium: 9 miejsc po przecinku (mniejszy plik, test i tak ma tolerancję).
const zaokraglenie = (klucz, v) => (typeof v === "number" && !pelne ? Number(v.toFixed(9)) : v);
const wyniki = JSON.parse(fs.readFileSync(wejscie, "utf8")).map(p => JSON.stringify(wykonaj(p, pelne), zaokraglenie));

fs.writeFileSync(wyjscie, `[\n${wyniki.join(",\n")}\n]\n`);
console.log(`✔ ${wyniki.length} przypadków -> ${path.relative(PROJEKT, wyjscie)}`);
