#!/usr/bin/env node
// =====================================================================
// narzedzia/uruchom.js — serie symulacji bez interfejsu (krok A3)
//
// Użycie:
//   node narzedzia/uruchom.js scenariusze/przyklad.json [kolejny.json ...]
//
// Scenariusz to plik JSON (opis pól: scenariusze/README.md). Dla każdego
// ziarna z listy skrypt buduje miasto, stosuje edycje, liczy rozruch,
// symuluje zadaną liczbę tur i zapisuje w wyniki/<nazwa>/:
//   przebieg.csv      — statystyki miasta w każdej turze (wszystkie ziarna)
//   dzielnice.csv     — statystyki każdej dzielnicy w każdej turze (gdy mapa ma dzielnice)
//   pola_koncowe.csv  — stan każdego pola po ostatniej turze
//   metadane.json     — scenariusz, wersja modelu (commit Git), czas
//
// Ten sam scenariusz i ta sama wersja modelu dają zawsze te same liczby.
// =====================================================================

const fs = require("node:fs");
const path = require("node:path");
const { execSync } = require("node:child_process");
const { wczytajModel } = require("./model");

const KATALOG_PROJEKTU = path.join(__dirname, "..");

class BladScenariusza extends Error {}

function blad(plik, komunikat) {
    throw new BladScenariusza(`${plik}: ${komunikat}`);
}

// ---------------------------------------------------------------------
// Wczytanie i sprawdzenie scenariusza
// ---------------------------------------------------------------------

function wczytajScenariusz(plik) {
    let dane;

    try {
        dane = JSON.parse(fs.readFileSync(plik, "utf8"));
    } catch (e) {
        blad(plik, `nie można odczytać pliku JSON (${e.message})`);
    }

    const s = {
        plik,
        nazwa: dane.nazwa ?? path.basename(plik, ".json"),
        opis: dane.opis ?? "",
        ziarna: dane.ziarna ?? (dane.ziarno !== undefined ? [dane.ziarno] : [1]),
        miasto: dane.miasto ?? {},
        dataStartowa: dane.dataStartowa,
        pogoda: dane.pogoda ?? "losowa",
        edycje: dane.edycje ?? [],
        parametry: dane.parametry ?? {},
        anomalie: dane.anomalie ?? [],
        tury: dane.tury,
        wyniki: { katalog: "wyniki", polaKoncowe: true, formatPl: false, ...(dane.wyniki || {}) }
    };

    if (typeof s.nazwa !== "string" || !/^[\p{L}\p{N} ._-]+$/u.test(s.nazwa)) {
        blad(plik, "\"nazwa\" może zawierać tylko litery, cyfry, spacje i . _ -");
    }

    if (!Array.isArray(s.ziarna) || s.ziarna.length === 0) {
        blad(plik, "\"ziarna\" musi być niepustą listą liczb całkowitych");
    }

    if (!Number.isInteger(s.tury) || s.tury < 0) {
        blad(plik, "\"tury\" musi być liczbą całkowitą >= 0");
    }

    if (["udzialy", "plik", "qgis"].filter(klucz => s.miasto[klucz] !== undefined).length > 1) {
        blad(plik, "\"miasto\" może mieć tylko jedno z: \"udzialy\", \"plik\", \"qgis\"");
    }

    if (!s.parametry || typeof s.parametry !== "object" || Array.isArray(s.parametry)) {
        blad(plik, "\"parametry\" musi być obiektem { \"id parametru\": liczba }");
    }

    if (!Array.isArray(s.anomalie)) {
        blad(plik, "\"anomalie\" musi być listą { \"start\": \"RRRR-MM-DD\", \"dni\": n, \"wartosc\": °C }");
    }

    if (!Array.isArray(s.edycje)) {
        blad(plik, "\"edycje\" musi być listą");
    }

    return s;
}

// Pola edycji: { "pola": [indeksy] },
// { "prostokat": { "wiersze": [od, do], "kolumny": [od, do] } } (włącznie)
// albo { "dzielnica": "nazwa" | id } — wszystkie pola dzielnicy z mapy.
// Opcjonalne "zTerenu": "plaza" (albo lista) zawęża wybór do pól, których
// teren dominujący jest jednym z podanych (np. tylko place w Śródmieściu).
function polaEdycji(edycja, m, plik, nr) {
    const pola = wybranePola(edycja, m, plik, nr);

    if (edycja.zTerenu === undefined) {
        return pola;
    }

    const tereny = [].concat(edycja.zTerenu);

    for (const id of tereny) {
        if (!m.terenyPoId[id]) {
            blad(plik, `edycja ${nr}: nieznany teren w "zTerenu": "${id}"`);
        }
    }

    const wynik = pola.filter(i => tereny.includes(m.stan.miasto[i].teren.id));

    if (!wynik.length) {
        blad(plik, `edycja ${nr}: żadne z wybranych pól nie ma terenu ${tereny.join(" / ")}`);
    }

    return wynik;
}

function wybranePola(edycja, m, plik, nr) {
    const n = m.CONFIG.ROZMIAR_MIASTA;

    if (edycja.dzielnica !== undefined) {
        const d = m.stan.dzielnice.find(d => d.id === edycja.dzielnica || d.nazwa === edycja.dzielnica);

        if (!d) {
            const dostepne = m.stan.dzielnice.map(d => d.nazwa || d.id).join(", ") || "brak (mapa bez dzielnic)";
            blad(plik, `edycja ${nr}: nie ma dzielnicy ${JSON.stringify(edycja.dzielnica)}; dostępne: ${dostepne}`);
        }

        const pola = [];
        m.stan.miasto.forEach((pole, i) => {
            if (pole.district === d.id) {
                pola.push(i);
            }
        });

        if (!pola.length) {
            blad(plik, `edycja ${nr}: dzielnica ${JSON.stringify(edycja.dzielnica)} nie ma pól`);
        }

        return pola;
    }

    if (Array.isArray(edycja.pola)) {
        for (const i of edycja.pola) {
            if (!Number.isInteger(i) || i < 0 || i >= n * n) {
                blad(plik, `edycja ${nr}: pole ${i} jest poza siatką 0..${n * n - 1}`);
            }
        }

        return edycja.pola;
    }

    const p = edycja.prostokat;

    if (p && Array.isArray(p.wiersze) && Array.isArray(p.kolumny)) {
        const [w0, w1] = p.wiersze;
        const [k0, k1] = p.kolumny;

        if (![w0, w1, k0, k1].every(x => Number.isInteger(x) && x >= 0 && x < n) || w0 > w1 || k0 > k1) {
            blad(plik, `edycja ${nr}: prostokąt poza siatką 0..${n - 1}`);
        }

        const pola = [];

        for (let w = w0; w <= w1; w++) {
            for (let k = k0; k <= k1; k++) {
                pola.push(w * n + k);
            }
        }

        return pola;
    }

    blad(plik, `edycja ${nr}: podaj "pola", "prostokat" albo "dzielnica"`);
}

// ---------------------------------------------------------------------
// Jedna symulacja (jedno ziarno)
// ---------------------------------------------------------------------

function symuluj(s, ziarno) {
    const m = wczytajModel();
    const n = m.CONFIG.ROZMIAR_MIASTA;

    if (!m.poprawneZiarno(ziarno)) {
        blad(s.plik, `niepoprawne ziarno ${ziarno}`);
    }

    // Parametry modelu zmienione w scenariuszu (javaScript/parametry.js) —
    // przed budową miasta, bo wpływają też na losowane wysokości.
    ustawParametry(m, s.parametry, s.plik);

    // Miasto: z siatki QGIS, z pliku zapisu, z generatora z udziałami albo losowe.
    if (s.miasto.qgis) {
        const sciezka = path.resolve(path.dirname(s.plik), s.miasto.qgis);
        let tekst;

        try {
            tekst = fs.readFileSync(sciezka, "utf8");
        } catch (e) {
            blad(s.plik, `nie można odczytać siatki QGIS ${s.miasto.qgis} (${e.message})`);
        }

        // Ziarno scenariusza decyduje o pogodzie i brakujących wysokościach.
        const wynik = m.importujZQgis(tekst, sciezka, { ziarno });

        if (!wynik.ok) {
            blad(s.plik, `nie można zaimportować siatki ${s.miasto.qgis} (${wynik.klucz} ${JSON.stringify(wynik.parametry ?? {})})`);
        }
    } else if (s.miasto.plik) {
        const sciezka = path.resolve(path.dirname(s.plik), s.miasto.plik);
        const wynik = m.odtworzStan(JSON.parse(fs.readFileSync(sciezka, "utf8")));

        if (!wynik.ok) {
            blad(s.plik, `nie można wczytać mapy ${s.miasto.plik} (${wynik.klucz})`);
        }

        // Plik mapy (wersja 5) mógł ustawić swoje parametry; parametry
        // scenariusza mają pierwszeństwo przed nimi.
        ustawParametry(m, { ...m.stan.parametry, ...s.parametry }, s.plik);

        // Ziarno scenariusza zastępuje ziarno z pliku: decyduje o pogodzie.
        m.stan.losowanie = { ziarno, licznikEdycji: 0 };
        m.stan.tura = 0;
        m.stan.historiaMiasta = [];
    } else {
        const wynik = m.nowaSymulacja(s.miasto.udzialy, ziarno);

        if (!wynik.ok) {
            blad(s.plik, `generator odrzucił "miasto.udzialy" (${wynik.powod}${wynik.suma !== undefined ? ", suma " + wynik.suma : ""})`);
        }
    }

    // Data tury 0 (domyślnie: z pliku mapy albo CONFIG.DATA_STARTOWA).
    if (s.dataStartowa !== undefined) {
        if (!m.poprawnaData(s.dataStartowa)) {
            blad(s.plik, `"dataStartowa" musi być datą RRRR-MM-DD (jest ${JSON.stringify(s.dataStartowa)})`);
        }

        m.stan.dataStartowa = s.dataStartowa;
    }

    // Edycje (np. wariant B: park zamiast zabudowy).
    s.edycje.forEach((edycja, i) => {
        const pola = polaEdycji(edycja, m, s.plik, i + 1);

        if (edycja.teren !== undefined) {
            if (!m.zmienTeren(pola, edycja.teren)) {
                blad(s.plik, `edycja ${i + 1}: nieznany teren "${edycja.teren}"`);
            }
        } else if (edycja.pokrycie !== undefined) {
            const wynik = m.zastosujPokrycie(pola, edycja.pokrycie);

            if (!wynik.ok) {
                blad(s.plik, `edycja ${i + 1}: pokrycie musi sumować się do 100% (jest ${wynik.suma})`);
            }
        } else {
            blad(s.plik, `edycja ${i + 1}: podaj "teren" albo "pokrycie"`);
        }
    });

    // Pogoda stała albo losowa (z ziarna).
    if (s.pogoda !== "losowa") {
        if (!m.ustawKlimat(s.pogoda.zachmurzenie, s.pogoda.wiatr)) {
            blad(s.plik, `nieznana pogoda ${JSON.stringify(s.pogoda)}; dozwolone: ` +
                `zachmurzenie ${Object.keys(m.ZACHMURZENIE).join("/")}, wiatr ${Object.keys(m.WIATR).join("/")}`);
        }
    }

    // Anomalie wywołane ręcznie (fale upałów / mrozów) — zastępują listę
    // z pliku mapy, jeśli scenariusz ją podaje.
    if (s.anomalie.length) {
        const wynik = m.ustawAnomalie(s.anomalie);

        if (!wynik.ok) {
            blad(s.plik, `"anomalie": ${wynik.powod} — każda anomalia to { "start": "RRRR-MM-DD", "dni": 1–365, "wartosc": °C, "pogoda": null | { "zachmurzenie", "wiatr" } }`);
        }

        m.poZmianieAnomalii();
    }

    // Stan początkowy = stan ustalony miasta PO edycjach i przy pogodzie
    // scenariusza, więc tura 0 nie zawiera stanu przejściowego.
    for (const pole of m.stan.miasto) {
        pole.historiaTemperatur = [];
    }
    m.stan.historiaMiasta = [];
    m.rozruch();

    const przebieg = [wierszPrzebiegu(m, ziarno)];
    const dzielnice = wierszeDzielnic(m, ziarno);

    for (let t = 0; t < s.tury; t++) {
        m.nastepnaTura();
        przebieg.push(wierszPrzebiegu(m, ziarno));
        dzielnice.push(...wierszeDzielnic(m, ziarno));
    }

    return {
        przebieg,
        dzielnice,
        pola: wierszePol(m, ziarno),
        iteracjeRozruchu: m.stan.iteracjeRozruchu,
        parametry: { ...m.stan.parametry }
    };
}

function ustawParametry(m, parametry, plik) {
    const wynik = m.zastosujParametry(parametry);

    if (!wynik.ok) {
        blad(plik, `"parametry": ${wynik.klucz} ${JSON.stringify(wynik.parametry ?? {})}`);
    }
}

function wierszPrzebiegu(m, ziarno) {
    const k = m.kalendarz();
    const st = m.stan.statystyki;

    const wiersz = { ziarno, tura: m.stan.tura };

    if (k.data) {
        wiersz.data = k.data;
    }

    Object.assign(wiersz, {
        rok: k.rok,
        pora: k.pora,
        czesc_pory: k.faza,
        zachmurzenie: m.stan.klimat.zachmurzenie,
        wiatr: m.stan.klimat.wiatr
    });

    if (m.stan.miasto[0].skladniki.baza !== undefined) {
        wiersz.tlo_C = m.stan.miasto[0].skladniki.baza;   // tło klimatyczne dnia
        wiersz.anomalia_C = m.stan.miasto[0].skladniki.anomalia;   // anomalia synoptyczna dnia
    }

    Object.assign(wiersz, {
        odniesienie_C: st.odniesienie,          // teren podmiejski (brzeg siatki)
        srednia_C: st.srednia,
        deltaT_C: st.deltaSrednia,              // intensywność UHI: miasto − teren podmiejski
        min_C: st.min,
        max_C: st.max,
        przegrzane_pola: st.przegrzane,
        przegrzane_procent: st.procentPrzegrzanych
    });

    return wiersz;
}

// Jeden wiersz na dzielnicę w danej turze (mapa bez dzielnic -> brak wierszy).
// deltaT_C — średnia dzielnicy minus teren podmiejski (jak deltaT_C miasta
// w przebieg.csv), więc dzielnice z różnych scenariuszy da się odjąć.
function wierszeDzielnic(m, ziarno) {
    if (!m.stan.dzielnice.length) {
        return [];
    }

    const k = m.kalendarz();
    const odniesienie = m.stan.statystyki.odniesienie;

    return m.obliczStatystykiDzielnic().dzielnice
        .filter(({ stat }) => stat)
        .map(({ dzielnica, stat }) => ({
            ziarno,
            tura: m.stan.tura,
            data: k.data ?? "",
            dzielnica_id: dzielnica.id,
            dzielnica: dzielnica.nazwa || `${dzielnica.typ} ${dzielnica.numer}`,
            typ: dzielnica.typ,
            pola: stat.liczbaPol,
            srednia_C: stat.srednia,
            deltaT_C: stat.srednia - odniesienie,
            max_C: stat.max,
            przegrzane_pola: stat.przegrzane,
            zielen_procent: stat.powierzchnie.zielen,
            woda_procent: stat.powierzchnie.woda,
            uszczelnione_procent: stat.powierzchnie.uszczelniona
        }));
}

// x_m, y_m — środek pola w metrach w lokalnym układzie siatki: początek
// w lewym dolnym rogu, x na wschód, y na północ (jak w GIS).
// x_uklad, y_uklad — środek pola we współrzędnych układu mapy
// zaimportowanej z QGIS (np. EPSG:2180); puste, gdy mapa nie ma georeferencji.
// W QGIS: Warstwa z tekstu rozdzielanego, X = x_uklad, Y = y_uklad.
function wierszePol(m, ziarno) {
    const n = m.CONFIG.ROZMIAR_MIASTA;
    const L = m.CONFIG.ROZMIAR_POLA_M;
    const odniesienie = m.stan.statystyki.odniesienie;
    const geo = m.stan.georeferencja;

    return m.stan.miasto.map((pole, i) => ({
        ziarno,
        pole: i,
        wiersz: Math.floor(i / n),
        kolumna: i % n,
        x_m: (i % n + 0.5) * L,
        y_m: (n - Math.floor(i / n) - 0.5) * L,
        x_uklad: geo ? geo.x0 + (i % n + 0.5) * geo.rozmiarPola : "",
        y_uklad: geo ? geo.y0 - (Math.floor(i / n) + 0.5) * geo.rozmiarPola : "",
        teren: pole.teren.id,
        pokrycie: Object.entries(pole.pokrycie).map(([id, p]) => `${id}:${p}`).join(" "),
        wysokosc_m: pole.wysokosc,
        dzielnica: pole.district ?? "",
        temperatura_C: pole.temperatura,
        deltaT_C: pole.temperatura - odniesienie,
        docelowa_C: pole.skladniki.docelowa
    }));
}

// ---------------------------------------------------------------------
// Zapis wyników
// ---------------------------------------------------------------------

// formatPl: separator ";" i przecinek dziesiętny (polski Excel).
// Domyślnie: "," i kropka (Python, R, QGIS).
function doCsv(wiersze, formatPl) {
    if (!wiersze.length) {
        return "";
    }

    const sep = formatPl ? ";" : ",";
    const kolumny = Object.keys(wiersze[0]);

    const komorka = (v) => {
        let tekst = typeof v === "number"
            ? (Number.isInteger(v) ? String(v) : v.toFixed(4))
            : String(v);

        if (formatPl && typeof v === "number") {
            tekst = tekst.replace(".", ",");
        }

        // W cudzysłów tylko komórki z separatorem, cudzysłowem lub końcem linii.
        const specjalne = tekst.includes(sep) || /["\r\n]/.test(tekst);

        return specjalne ? `"${tekst.replace(/"/g, '""')}"` : tekst;
    };

    return [kolumny.join(sep), ...wiersze.map(w => kolumny.map(k => komorka(w[k])).join(sep))]
        .join("\r\n") + "\r\n";
}

function wersjaModelu() {
    try {
        const opcje = { cwd: KATALOG_PROJEKTU, stdio: ["ignore", "pipe", "ignore"] };
        const commit = execSync("git rev-parse --short HEAD", opcje).toString().trim();
        const zmiany = execSync("git status --porcelain -- javaScript", opcje).toString().trim();

        return { commit, niezapisaneZmianyModelu: zmiany.length > 0 };
    } catch {
        return { commit: null, niezapisaneZmianyModelu: null };
    }
}

function uruchomScenariusz(plik) {
    const s = wczytajScenariusz(plik);
    const start = Date.now();

    const przebieg = [];
    const dzielnice = [];
    const pola = [];
    const rozruchy = [];
    let parametry = {};

    for (const ziarno of s.ziarna) {
        const wynik = symuluj(s, ziarno);

        przebieg.push(...wynik.przebieg);
        dzielnice.push(...wynik.dzielnice);
        pola.push(...wynik.pola);
        rozruchy.push(wynik.iteracjeRozruchu);
        parametry = wynik.parametry;
    }

    const katalog = path.resolve(KATALOG_PROJEKTU, s.wyniki.katalog, s.nazwa);
    fs.mkdirSync(katalog, { recursive: true });

    fs.writeFileSync(path.join(katalog, "przebieg.csv"), doCsv(przebieg, s.wyniki.formatPl));

    if (dzielnice.length) {
        fs.writeFileSync(path.join(katalog, "dzielnice.csv"), doCsv(dzielnice, s.wyniki.formatPl));
    }

    if (s.wyniki.polaKoncowe) {
        fs.writeFileSync(path.join(katalog, "pola_koncowe.csv"), doCsv(pola, s.wyniki.formatPl));
    }

    const wersja = wersjaModelu();
    const m0 = wczytajModel();
    const metadane = {
        scenariusz: JSON.parse(fs.readFileSync(plik, "utf8")),
        plikScenariusza: path.relative(KATALOG_PROJEKTU, path.resolve(plik)),
        model: wersja,
        // Parametry różne od domyślnych (javaScript/parametry.js); {} = bez zmian.
        parametryZmienione: parametry,
        siatka: { pola: `${m0.CONFIG.ROZMIAR_MIASTA} x ${m0.CONFIG.ROZMIAR_MIASTA}`, rozmiarPolaM: m0.CONFIG.ROZMIAR_POLA_M },
        node: process.version,
        uruchomiono: new Date().toISOString(),
        czasSekundy: (Date.now() - start) / 1000,
        iteracjeRozruchu: rozruchy
    };

    fs.writeFileSync(path.join(katalog, "metadane.json"), JSON.stringify(metadane, null, 2) + "\n");

    const sr = przebieg.reduce((a, w) => a + w.srednia_C, 0) / przebieg.length;
    console.log(
        `✔ ${s.nazwa}: ${s.ziarna.length} ziaren × ${s.tury} tur, średnia ${sr.toFixed(2)}°C, ` +
        `${metadane.czasSekundy.toFixed(1)} s -> ${path.relative(KATALOG_PROJEKTU, katalog)}`
    );

    if (wersja.niezapisaneZmianyModelu) {
        console.warn("  ⚠ model ma niezapisane zmiany (git) — wynik nie będzie odtwarzalny z commita");
    }
}

// ---------------------------------------------------------------------

function main() {
    const pliki = process.argv.slice(2);

    if (!pliki.length) {
        console.error("Użycie: node narzedzia/uruchom.js scenariusz.json [kolejny.json ...]");
        process.exit(2);
    }

    let bledy = 0;

    for (const plik of pliki) {
        try {
            uruchomScenariusz(plik);
        } catch (e) {
            bledy++;
            console.error(e instanceof BladScenariusza ? `✘ ${e.message}` : e);
        }
    }

    process.exit(bledy ? 1 : 0);
}

if (require.main === module) {
    main();
}

module.exports = { wczytajScenariusz, symuluj, doCsv };
