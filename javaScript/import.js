// =====================================================================
// import.js — import siatki z QGIS (CSV albo GeoJSON), bez DOM
//
// Jedno oczko siatki QGIS = jedno pole symulatora. Z każdego oczka
// importer bierze:
//   położenie  — z atrybutów left/top/right/bottom (QGIS: „Utwórz siatkę”),
//                z geometrii GeoJSON albo z kolumn wiersz/kolumna (od 0),
//   pokrycie   — kolumny nazwane jak typy terenu (park, block, ...) albo
//                z końcówką _pc (QGIS: „Oblicz nakładanie się wektorów”), w %,
//   wysokość   — kolumna wysokosc / wysokosc_mean / height / height_mean /
//                h_mean (np. średnia z NMPT − NMT ze statystyk strefowych);
//                bez tej kolumny wysokość jest losowana z ziarna.
//
// Importer buduje zwykły zapis mapy i wczytuje go przez odtworzStan()
// (storage.js), więc walidacja i podmiana stanu są te same co przy
// „Wczytaj”: błędny plik nie zmienia mapy. Instrukcja: docs/import-qgis.md.
// =====================================================================

const KOLUMNY_WYSOKOSCI = ["wysokosc", "wysokosc_mean", "height", "height_mean", "h_mean"];
const KOLUMNY_WIERSZA = ["wiersz", "row"];
const KOLUMNY_KOLUMNY = ["kolumna", "col"];

// Suma pokrycia oczka może odbiegać od 100% (obszar bez klasy, nakładające
// się warstwy, zaokrąglenia). Pokrycie jest zawsze przeskalowane do 100%;
// oczka z odchyleniem większym niż ta tolerancja (punkty procentowe) są
// liczone w raporcie jako „przeskalowane”.
const TOLERANCJA_SUMY_POKRYCIA = 0.5;

// Bok oczka może się różnić od CONFIG.ROZMIAR_POLA_M o tyle (ułamek boku),
// a położenie oczka od węzła siatki — o tyle samo.
const TOLERANCJA_GEOMETRII = 0.01;


// ---------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------

// Separator z wiersza nagłówka: ten z ; , i tabulatora, który występuje
// najczęściej (poza cudzysłowami). Średnik oznacza zapis „polski”
// (przecinek dziesiętny), jak w eksporcie z polskiego Excela.
function wykryjSeparator(naglowek) {
    let wCudzyslowie = false;
    const liczby = { ";": 0, ",": 0, "\t": 0 };

    for (const znak of naglowek) {
        if (znak === "\"") {
            wCudzyslowie = !wCudzyslowie;
        } else if (!wCudzyslowie && znak in liczby) {
            liczby[znak]++;
        }
    }

    return Object.keys(liczby).reduce((a, b) => (liczby[b] > liczby[a] ? b : a), ",");
}

// Zwraca { naglowki, wiersze: [{ kolumna: tekst }], przecinekDziesietny }.
// Obsługuje pola w cudzysłowach (z "" w środku), CRLF i znak BOM.
function parsujCsv(tekst) {
    tekst = tekst.replace(/^﻿/, "");

    const pierwszaLinia = tekst.split(/\r?\n/, 1)[0];
    const separator = wykryjSeparator(pierwszaLinia);
    const rekordy = [];
    let rekord = [];
    let pole = "";
    let wCudzyslowie = false;

    for (let i = 0; i < tekst.length; i++) {
        const znak = tekst[i];

        if (wCudzyslowie) {
            if (znak === "\"" && tekst[i + 1] === "\"") {
                pole += "\"";
                i++;
            } else if (znak === "\"") {
                wCudzyslowie = false;
            } else {
                pole += znak;
            }
        } else if (znak === "\"") {
            wCudzyslowie = true;
        } else if (znak === separator) {
            rekord.push(pole);
            pole = "";
        } else if (znak === "\n" || znak === "\r") {
            if (znak === "\r" && tekst[i + 1] === "\n") {
                i++;
            }
            rekord.push(pole);
            rekordy.push(rekord);
            rekord = [];
            pole = "";
        } else {
            pole += znak;
        }
    }

    if (pole !== "" || rekord.length) {
        rekord.push(pole);
        rekordy.push(rekord);
    }

    const niepuste = rekordy.filter(r => r.some(wartosc => wartosc.trim() !== ""));
    const naglowki = (niepuste.shift() || []).map(n => n.trim());

    return {
        naglowki,
        wiersze: niepuste.map(r => Object.fromEntries(naglowki.map((n, i) => [n, r[i] ?? ""]))),
        przecinekDziesietny: separator === ";"
    };
}


// ---------------------------------------------------------------------
// GeoJSON
// ---------------------------------------------------------------------

// Prostokąt otaczający geometrię (dowolne zagnieżdżenie współrzędnych).
function prostokatGeometrii(geometria) {
    if (!geometria || !Array.isArray(geometria.coordinates)) {
        return null;
    }

    const p = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };

    const odwiedz = (wspolrzedne) => {
        if (typeof wspolrzedne[0] === "number") {
            const [x, y] = wspolrzedne;
            p.left = Math.min(p.left, x);
            p.right = Math.max(p.right, x);
            p.bottom = Math.min(p.bottom, y);
            p.top = Math.max(p.top, y);
        } else {
            wspolrzedne.forEach(odwiedz);
        }
    };

    odwiedz(geometria.coordinates);

    return Number.isFinite(p.left) ? p : null;
}

// Nazwa układu współrzędnych z GeoJSON (QGIS zapisuje ją w "crs", np.
// "urn:ogc:def:crs:EPSG::2180"), skrócona do "EPSG:2180".
function ukladGeoJson(dane) {
    const nazwa = dane && dane.crs && dane.crs.properties && dane.crs.properties.name;

    if (typeof nazwa !== "string") {
        return null;
    }

    const epsg = nazwa.match(/EPSG:+(\d+)/i);
    return epsg ? `EPSG:${epsg[1]}` : nazwa;
}


// ---------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------

// Rekordy z pliku: [{ atrybuty: { nazwa (małe litery): wartość }, prostokat }]
// albo { blad }.
function rekordyZPliku(tekst, nazwaPliku = "") {
    const poczatek = tekst.replace(/^﻿/, "").trimStart();
    const geojson = /\.(geo)?json$/i.test(nazwaPliku) || poczatek.startsWith("{");

    if (geojson) {
        let dane;

        try {
            dane = JSON.parse(poczatek);
        } catch (e) {
            return { blad: { klucz: "importBadFile" } };
        }

        if (!dane || dane.type !== "FeatureCollection" || !Array.isArray(dane.features)) {
            return { blad: { klucz: "importBadFile" } };
        }

        return {
            uklad: ukladGeoJson(dane),
            przecinekDziesietny: false,
            rekordy: dane.features.map(f => ({
                atrybuty: maleLitery((f && f.properties) || {}),
                prostokat: prostokatGeometrii(f && f.geometry)
            }))
        };
    }

    const csv = parsujCsv(tekst);

    if (csv.naglowki.length < 2) {
        return { blad: { klucz: "importBadFile" } };
    }

    return {
        uklad: null,
        przecinekDziesietny: csv.przecinekDziesietny,
        rekordy: csv.wiersze.map(w => ({ atrybuty: maleLitery(w), prostokat: null }))
    };
}

function maleLitery(obiekt) {
    return Object.fromEntries(Object.entries(obiekt).map(([k, v]) => [k.trim().toLowerCase(), v]));
}

// Wartość liczbowa atrybutu: null dla pustej / NULL, NaN dla nie-liczby.
function liczbaAtrybutu(wartosc, przecinekDziesietny) {
    if (wartosc === null || wartosc === undefined) {
        return null;
    }

    if (typeof wartosc === "number") {
        return wartosc;
    }

    let tekst = String(wartosc).trim();

    if (tekst === "" || /^null$/i.test(tekst)) {
        return null;
    }

    if (przecinekDziesietny) {
        tekst = tekst.replace(/\s/g, "").replace(",", ".");
    }

    return Number(tekst);
}

// Pierwsza z nazw kolumn, która istnieje w atrybutach.
function znajdzKolumne(atrybuty, nazwy) {
    return nazwy.find(nazwa => nazwa in atrybuty);
}

// Kolumny pokrycia: { idTerenu: nazwaKolumny }. Nazwa typu ma pierwszeństwo
// przed nazwą z końcówką _pc.
function kolumnyPokrycia(atrybuty) {
    const wynik = {};

    for (const teren of typyTerenu) {
        const kolumna = znajdzKolumne(atrybuty, [teren.id.toLowerCase(), `${teren.id.toLowerCase()}_pc`]);

        if (kolumna) {
            wynik[teren.id] = kolumna;
        }
    }

    return wynik;
}

// Położenie wszystkich oczek: { ok, pozycje: [{ wiersz, kolumna }], georeferencja }
// albo { ok: false, klucz, parametry }.
function ustalPolozenie(rekordy, przecinekDziesietny) {
    const n = CONFIG.ROZMIAR_MIASTA;
    const atrybuty0 = rekordy[0].atrybuty;
    const kolW = znajdzKolumne(atrybuty0, KOLUMNY_WIERSZA);
    const kolK = znajdzKolumne(atrybuty0, KOLUMNY_KOLUMNY);

    // Geometria (prostokąty oczek) ma pierwszeństwo, bo daje też
    // georeferencję; jawne wiersz / kolumna tylko, gdy geometrii brak.
    const maGeometrie = rekordy[0].prostokat ||
        ["left", "top", "right", "bottom"].every(nazwa => nazwa in atrybuty0);

    // 1. Jawne wiersz / kolumna (od 0, wiersz 0 = północ).
    if (kolW && kolK && !maGeometrie) {
        const pozycje = [];

        for (let i = 0; i < rekordy.length; i++) {
            const w = liczbaAtrybutu(rekordy[i].atrybuty[kolW], przecinekDziesietny);
            const k = liczbaAtrybutu(rekordy[i].atrybuty[kolK], przecinekDziesietny);

            if (!Number.isInteger(w) || !Number.isInteger(k) || w < 0 || w >= n || k < 0 || k >= n) {
                return { ok: false, klucz: "importOffGrid", parametry: { nr: i + 1, n } };
            }

            pozycje.push({ wiersz: w, kolumna: k });
        }

        return { ok: true, pozycje, georeferencja: null };
    }

    // 2. Prostokąt oczka: z geometrii GeoJSON albo z atrybutów QGIS.
    const prostokaty = [];

    for (let i = 0; i < rekordy.length; i++) {
        const r = rekordy[i];
        let p = r.prostokat;

        if (!p) {
            const a = r.atrybuty;
            const wartosci = ["left", "top", "right", "bottom"].map(nazwa => liczbaAtrybutu(a[nazwa], przecinekDziesietny));

            if (wartosci.every(Number.isFinite)) {
                const [left, top, right, bottom] = wartosci;
                p = { left, top, right, bottom };
            }
        }

        if (!p) {
            return { ok: false, klucz: "importNoPosition", parametry: { nr: i + 1 } };
        }

        const bokX = p.right - p.left;
        const bokY = p.top - p.bottom;
        const oczekiwany = CONFIG.ROZMIAR_POLA_M;

        if (Math.abs(bokX - oczekiwany) > oczekiwany * TOLERANCJA_GEOMETRII ||
            Math.abs(bokY - oczekiwany) > oczekiwany * TOLERANCJA_GEOMETRII) {
            return {
                ok: false,
                klucz: "importBadCellSize",
                parametry: { nr: i + 1, bok: zaokraglij(Math.max(Math.abs(bokX), Math.abs(bokY)), 4), oczekiwany }
            };
        }

        prostokaty.push(p);
    }

    const x0 = Math.min(...prostokaty.map(p => p.left));
    const y0 = Math.max(...prostokaty.map(p => p.top));
    const bok = CONFIG.ROZMIAR_POLA_M;
    const pozycje = [];

    for (let i = 0; i < prostokaty.length; i++) {
        const kolumna = (prostokaty[i].left - x0) / bok;
        const wiersz = (y0 - prostokaty[i].top) / bok;
        const k = Math.round(kolumna);
        const w = Math.round(wiersz);

        if (Math.abs(kolumna - k) > TOLERANCJA_GEOMETRII || Math.abs(wiersz - w) > TOLERANCJA_GEOMETRII ||
            w >= n || k >= n) {
            return { ok: false, klucz: "importOffGrid", parametry: { nr: i + 1, n } };
        }

        pozycje.push({ wiersz: w, kolumna: k });
    }

    return { ok: true, pozycje, georeferencja: { x0, y0, rozmiarPola: bok } };
}

// Pokrycie oczka przeskalowane do 100%, zaokrąglone do 0,01 pp (reszta
// zaokrągleń trafia do największego udziału). Zwraca { pokrycie, suma }
// albo { blad }.
function pokrycieOczka(atrybuty, kolumny, mnoznik, przecinekDziesietny, nr) {
    const surowe = {};
    let suma = 0;

    for (const [id, kolumna] of Object.entries(kolumny)) {
        const wartosc = liczbaAtrybutu(atrybuty[kolumna], przecinekDziesietny);

        if (wartosc === null || wartosc === 0) {
            continue;
        }

        if (!Number.isFinite(wartosc) || wartosc < 0) {
            return { blad: { klucz: "importBadValue", parametry: { nr, kolumna, wartosc: String(atrybuty[kolumna]) } } };
        }

        surowe[id] = wartosc * mnoznik;
        suma += wartosc * mnoznik;
    }

    if (suma <= 0) {
        return { blad: { klucz: "importEmptyCell", parametry: { nr } } };
    }

    const pokrycie = {};
    let najwiekszy = null;
    let zaokraglonaSuma = 0;

    for (const [id, wartosc] of Object.entries(surowe)) {
        const procent = zaokraglij(wartosc * 100 / suma, 2);

        if (procent > 0) {
            pokrycie[id] = procent;
            zaokraglonaSuma += procent;

            if (!najwiekszy || procent > pokrycie[najwiekszy]) {
                najwiekszy = id;
            }
        }
    }

    pokrycie[najwiekszy] = zaokraglij(pokrycie[najwiekszy] + 100 - zaokraglonaSuma, 2);

    return { pokrycie, suma };
}

// Główna funkcja importu. opcje.ziarno (opcjonalne) — ziarno nowej
// symulacji (pogoda, brakujące wysokości); bez niego losowane.
// Zwraca { ok: true, raport } albo { ok: false, klucz, parametry } —
// wtedy stan aplikacji zostaje nietknięty.
function importujZQgis(tekst, nazwaPliku = "", opcje = {}) {
    const n = CONFIG.ROZMIAR_MIASTA;
    const liczbaPol = n * n;

    if (opcje.ziarno !== undefined && !poprawneZiarno(opcje.ziarno)) {
        return { ok: false, klucz: "importBadFile" };
    }

    const plik = rekordyZPliku(String(tekst), nazwaPliku);

    if (plik.blad) {
        return { ok: false, ...plik.blad };
    }

    const { rekordy, przecinekDziesietny } = plik;

    if (rekordy.length !== liczbaPol) {
        return { ok: false, klucz: "importBadCount", parametry: { n: liczbaPol, bok: n, jest: rekordy.length } };
    }

    const kolumny = kolumnyPokrycia(rekordy[0].atrybuty);

    if (!Object.keys(kolumny).length) {
        return { ok: false, klucz: "importNoCoverage", parametry: { typy: typyTerenu.map(t => t.id).join(", ") } };
    }

    const polozenie = ustalPolozenie(rekordy, przecinekDziesietny);

    if (!polozenie.ok) {
        return polozenie;
    }

    // Udziały jako ułamki 0–1 (każde oczko sumuje się do ok. 1) -> procenty.
    const sumy = rekordy.map(r => Object.values(kolumny)
        .map(k => liczbaAtrybutu(r.atrybuty[k], przecinekDziesietny))
        .filter(Number.isFinite)
        .reduce((a, b) => a + b, 0));
    const ulamki = sumy.every(s => s <= 1 + 1e-6) && sumy.some(s => s > 0);
    const mnoznik = ulamki ? 100 : 1;

    const kolumnaWysokosci = znajdzKolumne(rekordy[0].atrybuty, KOLUMNY_WYSOKOSCI);
    const pola = new Array(liczbaPol).fill(null);
    let przeskalowane = 0;
    let maksOdchylenie = 0;

    for (let i = 0; i < rekordy.length; i++) {
        const { wiersz, kolumna } = polozenie.pozycje[i];
        const index = wiersz * n + kolumna;

        if (pola[index]) {
            return { ok: false, klucz: "importDuplicate", parametry: { wiersz, kolumna } };
        }

        const wynik = pokrycieOczka(rekordy[i].atrybuty, kolumny, mnoznik, przecinekDziesietny, i + 1);

        if (wynik.blad) {
            return { ok: false, ...wynik.blad };
        }

        const odchylenie = Math.abs(wynik.suma - 100);
        maksOdchylenie = Math.max(maksOdchylenie, odchylenie);

        if (odchylenie > TOLERANCJA_SUMY_POKRYCIA) {
            przeskalowane++;
        }

        // Wysokość: brak wartości (NULL — np. oczko bez budynków) = 0 m;
        // wartości ujemne (szum NMPT − NMT) też 0 m.
        let wysokosc;

        if (kolumnaWysokosci) {
            const h = liczbaAtrybutu(rekordy[i].atrybuty[kolumnaWysokosci], przecinekDziesietny);

            if (h !== null && !Number.isFinite(h)) {
                return {
                    ok: false,
                    klucz: "importBadValue",
                    parametry: { nr: i + 1, kolumna: kolumnaWysokosci, wartosc: String(rekordy[i].atrybuty[kolumnaWysokosci]) }
                };
            }

            wysokosc = Math.max(0, h ?? 0);
        }

        pola[index] = {
            teren: dominujacyTeren(wynik.pokrycie).teren.id,
            pokrycie: wynik.pokrycie,
            wysokosc
        };
    }

    const ziarno = opcje.ziarno ?? noweZiarno();
    const georeferencja = polozenie.georeferencja
        ? { uklad: plik.uklad ?? opcje.uklad ?? null, ...polozenie.georeferencja }
        : null;

    const wynik = odtworzStan({
        format: CONFIG.FORMAT_ZAPISU,
        wersja: CONFIG.WERSJA_ZAPISU,
        tura: 0,
        losowanie: { ziarno, licznikEdycji: 0 },
        dzielnice: [],
        georeferencja,
        miasto: pola
    });

    if (!wynik.ok) {
        return wynik;
    }

    // Tura 0 z pogodą tego dnia z ziarna (jak nowa symulacja).
    stan.klimat.reczny = false;
    resetujDoTuryZero();

    return {
        ok: true,
        raport: {
            liczbaPol,
            ziarno,
            kolumnyPokrycia: kolumny,
            kolumnaWysokosci: kolumnaWysokosci ?? null,
            ulamki,
            przeskalowane,
            maksOdchylenie: zaokraglij(maksOdchylenie, 2),
            georeferencja
        }
    };
}
