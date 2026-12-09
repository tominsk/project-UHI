#!/usr/bin/env node
// =====================================================================
// narzedzia/porownaj.js — porównanie scenariuszy dzielnica po dzielnicy
//
// Użycie:
//   node narzedzia/porownaj.js wyniki/<odniesienie> wyniki/<wariant> [...]
//
// Czyta dzielnice.csv (z narzedzia/uruchom.js) każdego katalogu. Pierwszy
// katalog to wariant odniesienia. Dla każdego wariantu i każdej dzielnicy
// liczy średnie ΔT (dzielnica − teren podmiejski) ze wszystkich ziaren
// i tur oraz zmianę względem odniesienia. Zmiana jest liczona w parach:
// to samo ziarno i ta sama tura, czyli ta sama pogoda — zostaje sam efekt
// edycji. min / max to zakres średniej zmiany w pojedynczych ziarnach.
//
// Wynik: tabela w konsoli i porownanie.csv w katalogu nadrzędnym
// pierwszego katalogu (zwykle wyniki/porownanie.csv).
// =====================================================================

const fs = require("node:fs");
const path = require("node:path");
const { doCsv } = require("./uruchom");

// CSV z uruchom.js: "," i kropka albo (formatPl) ";" i przecinek.
function wczytajCsv(plik) {
    const linie = fs.readFileSync(plik, "utf8").split(/\r?\n/).filter(Boolean);
    const formatPl = linie[0].includes(";");
    const sep = formatPl ? ";" : ",";
    const kolumny = linie[0].split(sep);

    return linie.slice(1).map(linia => {
        const komorki = linia.split(sep);
        const wiersz = {};

        kolumny.forEach((k, i) => {
            const tekst = formatPl ? komorki[i].replace(",", ".") : komorki[i];
            wiersz[k] = tekst !== "" && !Number.isNaN(Number(tekst)) ? Number(tekst) : komorki[i];
        });

        return wiersz;
    });
}

function wczytajWariant(katalog) {
    const plik = path.join(katalog, "dzielnice.csv");

    if (!fs.existsSync(plik)) {
        throw new Error(`${plik}: brak pliku — scenariusz musi używać mapy z dzielnicami (np. scenariusze/dzielnice-pogladowe/)`);
    }

    // klucz "ziarno|tura|id" -> wiersz
    const wiersze = new Map(wczytajCsv(plik).map(w => [`${w.ziarno}|${w.tura}|${w.dzielnica_id}`, w]));

    return { nazwa: path.basename(path.resolve(katalog)), wiersze };
}

const srednia = liczby => liczby.reduce((a, b) => a + b, 0) / liczby.length;

function porownaj(odniesienie, warianty) {
    const dzielnice = new Map();

    for (const w of odniesienie.wiersze.values()) {
        dzielnice.set(w.dzielnica_id, w.dzielnica);
    }

    const wynik = [];

    for (const wariant of [odniesienie, ...warianty]) {
        for (const [id, nazwa] of dzielnice) {
            const zmianyZiaren = new Map();   // ziarno -> lista zmian ΔT
            const deltaT = [];
            const zielen = [];
            let przegrzaneZmiana = 0;

            for (const [klucz, w] of wariant.wiersze) {
                if (w.dzielnica_id !== id) {
                    continue;
                }

                const odn = odniesienie.wiersze.get(klucz);

                if (!odn) {
                    throw new Error(`${wariant.nazwa}: brak pary w ${odniesienie.nazwa} dla ziarna ${w.ziarno}, tury ${w.tura} — porównuj scenariusze z tymi samymi ziarnami i liczbą tur`);
                }

                deltaT.push(w.deltaT_C);
                zielen.push(w.zielen_procent);
                przegrzaneZmiana += w.przegrzane_pola - odn.przegrzane_pola;

                if (!zmianyZiaren.has(w.ziarno)) {
                    zmianyZiaren.set(w.ziarno, []);
                }
                zmianyZiaren.get(w.ziarno).push(w.deltaT_C - odn.deltaT_C);
            }

            const naZiarno = [...zmianyZiaren.values()].map(srednia);

            wynik.push({
                wariant: wariant.nazwa,
                dzielnica_id: id,
                dzielnica: nazwa,
                zielen_procent: srednia(zielen),
                deltaT_C: srednia(deltaT),
                zmiana_deltaT_C: srednia(naZiarno),
                zmiana_min_C: Math.min(...naZiarno),
                zmiana_max_C: Math.max(...naZiarno),
                zmiana_przegrzanych_polodni: przegrzaneZmiana / zmianyZiaren.size
            });
        }
    }

    return wynik;
}

function wypisz(wynik) {
    const zn = x => (x > 0.0005 ? "+" : x < -0.0005 ? "−" : " ") + Math.abs(x).toFixed(3);
    const dzielnice = [...new Set(wynik.map(w => w.dzielnica))];
    const szer = Math.max(...dzielnice.map(d => d.length), 9);

    for (const wariant of [...new Set(wynik.map(w => w.wariant))]) {
        console.log(`\n${wariant}`);
        console.log(`  ${"dzielnica".padEnd(szer)}  zieleń %   ΔT °C   zmiana °C  (min … max w ziarnach)`);

        for (const w of wynik.filter(w => w.wariant === wariant)) {
            console.log(
                `  ${w.dzielnica.padEnd(szer)}  ${w.zielen_procent.toFixed(0).padStart(7)}  ${zn(w.deltaT_C)}  ` +
                `${zn(w.zmiana_deltaT_C).padStart(9)}  (${zn(w.zmiana_min_C)} … ${zn(w.zmiana_max_C)})`
            );
        }
    }
}

function main() {
    const katalogi = process.argv.slice(2);

    if (katalogi.length < 2) {
        console.error("Użycie: node narzedzia/porownaj.js wyniki/<odniesienie> wyniki/<wariant> [...]");
        process.exit(2);
    }

    try {
        const [odniesienie, ...warianty] = katalogi.map(wczytajWariant);
        const wynik = porownaj(odniesienie, warianty);

        wypisz(wynik);

        const plik = path.join(path.dirname(path.resolve(katalogi[0])), "porownanie.csv");
        fs.writeFileSync(plik, doCsv(wynik, false));
        console.log(`\n✔ ${path.relative(process.cwd(), plik)} (odniesienie: ${odniesienie.nazwa})`);
    } catch (e) {
        console.error(`✘ ${e.message}`);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { wczytajCsv, porownaj };
