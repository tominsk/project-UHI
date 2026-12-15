// =====================================================================
// storage.js — zapis i odczyt mapy (czysta logika, bez DOM)
//
// Plik na dysku zawiera tylko dane źródłowe: id terenu, pokrycie, wysokość,
// dzielnice (lista + id dzielnicy w polu), historię i klimat. Wcześniej do
// pliku trafiał cały obiekt terenu w każdym z 400 pól (kopia danych, która
// nie nadążała za zmianami w terrain.js), a po wczytaniu historia Cofnij /
// zaznaczenie / historia miasta zostawały ze starej mapy.
//
// Wczytywanie jest atomowe: najpierw budujemy nowy stan z walidacją,
// dopiero potem podmieniamy stan aplikacji. Błędny plik nie psuje mapy.
//
// Wersje zapisu:
//   brak / 1 — pole.district to nazwa typu dzielnicy ("residential") albo null;
//              z currentSeason/currentWeather/currentWind i pełnym obiektem
//              terenu w polu (najstarszy format). Przy wczytaniu każdy użyty
//              typ staje się jedną dzielnicą (np. "Mieszkaniowa 1").
//   2        — "dzielnice": [{ id, typ, numer, nazwa, kolor }],
//              pole.district to id dzielnicy albo null.
//   3        — jak 2 + "losowanie": { ziarno, licznikEdycji }, czyli stan
//              generatora losowego, aktualna temperatura każdego pola
//              i klimat.reczny (zablokowana ręczna pogoda), "dataStartowa"
//              (data tury 0), "temperaturaPodmiejska" (brzeg / odniesienie ΔT). Starsze pliki dostają nowe ziarno, temperatury
//              z rozruchu i domyślną datę startową (1 czerwca).
//   4        — jak 3 + "georeferencja" (mapa z importu QGIS, import.js)
//              albo null.
//   5        — jak 4 + "parametry": { id: wartość } — parametry modelu
//              zmienione ręcznie (parametry.js); {} = wartości domyślne.
//              Wczytanie pliku ustawia te parametry. Starsze pliki nie
//              zmieniają parametrów, które są ustawione w tej chwili.
//   6        — jak 5 + "anomalie": [{ start, dni, wartosc, pogoda }] —
//              fale upałów / mrozów wywołane ręcznie (simulation.js).
//              Starsze pliki: brak anomalii.
//   7        — jak 6 + pole.materialy: { dach, nawierzchnia } (materialy.js).
//              Brak albo nieznany materiał = "standard".
// =====================================================================

const WZORZEC_KOLORU = /^#[0-9a-f]{6}$/i;

function serializujStan() {
    return {
        format: CONFIG.FORMAT_ZAPISU,
        wersja: CONFIG.WERSJA_ZAPISU,
        tura: stan.tura,
        dataStartowa: stan.dataStartowa,
        temperaturaPodmiejska: stan.temperaturaPodmiejska,
        losowanie: { ...stan.losowanie },
        georeferencja: stan.georeferencja ? { ...stan.georeferencja } : null,
        parametry: { ...stan.parametry },
        anomalie: stan.anomalie.map(({ start, dni, wartosc, pogoda }) =>
            ({ start, dni, wartosc, pogoda: pogoda && { ...pogoda } })),
        klimat: { ...stan.klimat },
        dzielnice: stan.dzielnice.map(dzielnica => ({ ...dzielnica })),
        historiaMiasta: stan.historiaMiasta.map(wpis => ({ ...wpis })),
        miasto: stan.miasto.map(pole => ({
            teren: pole.teren.id,
            pokrycie: { ...pole.pokrycie },
            materialy: { ...pole.materialy },
            wysokosc: pole.wysokosc,
            district: pole.district,
            temperatura: pole.temperatura,
            historiaTemperatur: pole.historiaTemperatur.map(wpis => ({ ...wpis }))
        }))
    };
}

function poprawnaHistoria(historia) {
    if (!Array.isArray(historia)) {
        return [];
    }

    return historia
        .filter(w => w && Number.isFinite(w.tura) && Number.isFinite(w.temperatura))
        .map(w => ({ tura: w.tura, temperatura: w.temperatura }));
}

// Lista dzielnic z pliku w wersji 2. Pomija wpisy niepoprawne
// (zły id, powtórzony id, nieznany typ); pola, które na nie wskazywały,
// zostaną bez dzielnicy. Nazwa i kolor są czyszczone — kolor trafia do
// stylów, więc musi być zapisem #rrggbb.
function odczytajDzielnice(surowe) {
    const wynik = [];

    if (!Array.isArray(surowe)) {
        return wynik;
    }

    const uzyteId = new Set();

    for (const s of surowe) {
        if (!s || typeof s !== "object") {
            continue;
        }

        if (!Number.isInteger(s.id) || s.id < 1 || uzyteId.has(s.id) || !typyDzielnic.includes(s.typ)) {
            continue;
        }

        uzyteId.add(s.id);

        wynik.push({
            id: s.id,
            typ: s.typ,
            numer: Number.isInteger(s.numer) && s.numer >= 1
                ? s.numer
                : kolejnyNumerDzielnicy(wynik, s.typ),
            nazwa: czystaNazwaDzielnicy(s.nazwa),
            kolor: typeof s.kolor === "string" && WZORZEC_KOLORU.test(s.kolor)
                ? s.kolor.toLowerCase()
                : wybierzKolorDzielnicy(wynik.map(d => d.kolor), s.id)
        });
    }

    return wynik;
}

// Starszy zapis: jedna dzielnica na każdy użyty typ (w kolejności typyDzielnic).
function dzielniceZeStaregoZapisu(surowePola) {
    const uzyteTypy = new Set(surowePola.map(pole => pole && pole.district));
    const wynik = [];

    for (const typ of typyDzielnic) {
        if (uzyteTypy.has(typ)) {
            const id = wynik.length + 1;

            wynik.push({
                id,
                typ,
                numer: 1,
                nazwa: "",
                kolor: wybierzKolorDzielnicy(wynik.map(d => d.kolor), id)
            });
        }
    }

    return wynik;
}

// Stan losowania z pliku (wersja 3). Brak albo błędne dane -> nowe ziarno.
function odczytajLosowanie(surowe) {
    if (surowe && poprawneZiarno(surowe.ziarno)) {
        return {
            ziarno: surowe.ziarno,
            licznikEdycji: Number.isInteger(surowe.licznikEdycji) && surowe.licznikEdycji >= 0
                ? surowe.licznikEdycji
                : 0
        };
    }

    return { ziarno: noweZiarno(), licznikEdycji: 0 };
}

// Materiały pola (wersja 7). Brak albo nieznany id -> standardowy.
function odczytajMaterialy(surowe) {
    const wynik = standardoweMaterialy();

    for (const rodzaj of Object.keys(wynik)) {
        if (znanyMaterial(rodzaj, surowe?.[rodzaj])) {
            wynik[rodzaj] = surowe[rodzaj];
        }
    }

    return wynik;
}

// Georeferencja z pliku (wersja 4). Niepoprawna albo brak -> null.
function odczytajGeoreferencje(surowe) {
    if (!surowe || typeof surowe !== "object" ||
        !Number.isFinite(surowe.x0) || !Number.isFinite(surowe.y0) ||
        !Number.isFinite(surowe.rozmiarPola) || surowe.rozmiarPola <= 0) {
        return null;
    }

    return {
        uklad: typeof surowe.uklad === "string" ? surowe.uklad.slice(0, 100) : null,
        x0: surowe.x0,
        y0: surowe.y0,
        rozmiarPola: surowe.rozmiarPola
    };
}

// Zwraca { ok: true, naprawione } albo { ok: false, klucz, parametry }
// (klucz = klucz tłumaczenia z translations.js).
function odtworzStan(dane) {
    const liczbaPol = CONFIG.ROZMIAR_MIASTA ** 2;

    if (!dane || typeof dane !== "object") {
        return { ok: false, klucz: "loadBadFormat" };
    }

    if (dane.format !== undefined && dane.format !== CONFIG.FORMAT_ZAPISU) {
        return { ok: false, klucz: "loadBadFormat" };
    }

    // Plik z nowszej wersji aplikacji — nie zgadujemy, jak go czytać.
    if (Number.isInteger(dane.wersja) && dane.wersja > CONFIG.WERSJA_ZAPISU) {
        return { ok: false, klucz: "loadBadFormat" };
    }

    if (!Array.isArray(dane.miasto) || dane.miasto.length !== liczbaPol) {
        return { ok: false, klucz: "loadBadSize", parametry: { n: liczbaPol } };
    }

    // Parametry z pliku sprawdzamy przed zmianą czegokolwiek (atomowość);
    // ustawiamy je razem z resztą stanu, przed liczeniem temperatur.
    if (dane.parametry !== undefined) {
        const kontrola = sprawdzParametry(dane.parametry);

        if (!kontrola.ok) {
            return { ok: false, klucz: "loadBadParams", parametry: { powod: t(kontrola.klucz, kontrola.parametry) } };
        }
    }

    // Anomalie też sprawdzamy przed zmianą stanu.
    const anomalie = dane.anomalie ?? [];

    if (!Array.isArray(anomalie) || anomalie.length > LIMITY_ANOMALII.MAKS_LICZBA ||
        !anomalie.every(a => sprawdzAnomalie(a).ok)) {
        return { ok: false, klucz: "loadBadAnomalies" };
    }

    const wersja2 = Number.isInteger(dane.wersja) && dane.wersja >= 2;

    const dzielnice = wersja2
        ? odczytajDzielnice(dane.dzielnice)
        : dzielniceZeStaregoZapisu(dane.miasto);

    const idDzielnic = new Set(dzielnice.map(dzielnica => dzielnica.id));

    const losowanie = odczytajLosowanie(dane.losowanie);

    // Uzupełnianie brakujących danych (pokrycie, wysokość) też jest
    // powtarzalne: ten sam plik daje zawsze to samo miasto.
    const strumienWczytania = { ziarno: losowanie.ziarno, strumien: STRUMIENIE.WCZYTANIE, licznik: 0 };

    let naprawione = 0;
    const miasto = [];

    for (let i = 0; i < dane.miasto.length; i++) {
        const surowe = dane.miasto[i] || {};

        // nowy format: teren = id; stary: teren = pełny obiekt z polem id
        const idTerenu = typeof surowe.teren === "string"
            ? surowe.teren
            : surowe.teren && surowe.teren.id;

        if (!znajdzTeren(idTerenu)) {
            return { ok: false, klucz: "loadBadTerrain", parametry: { pole: i } };
        }

        // Pokrycie: tylko znane typy, dodatnie, suma 100. Inaczej wracamy
        // do domyślnego pokrycia typu (np. stare zapisy z pojedynczym "building").
        let pokrycie = null;

        if (surowe.pokrycie && typeof surowe.pokrycie === "object") {
            const czyste = {};
            let suma = 0;

            for (const [id, procent] of Object.entries(surowe.pokrycie)) {
                if (znajdzTeren(id) && Number.isFinite(procent) && procent > 0) {
                    czyste[id] = procent;
                    suma += procent;
                }
            }

            if (Math.abs(suma - 100) < 1e-6) {
                pokrycie = czyste;
            } else {
                naprawione++;
            }
        }

        if (!pokrycie) {
            pokrycie = zeStrumieniem(strumienWczytania, () => generujPokrycie(idTerenu));
        }

        // Teren dominujący zawsze wynika z pokrycia (to ono decyduje o temperaturze).
        const teren = dominujacyTeren(pokrycie).teren;

        // Dzielnica pola: w wersji 2 to id z listy, w starszym zapisie nazwa typu.
        const dzielnicaPola = wersja2
            ? (idDzielnic.has(surowe.district) ? surowe.district : null)
            : (dzielnice.find(dzielnica => dzielnica.typ === surowe.district) || {}).id ?? null;

        miasto.push({
            teren,
            pokrycie,
            materialy: odczytajMaterialy(surowe.materialy),
            wysokosc: Number.isFinite(surowe.wysokosc) && surowe.wysokosc >= 0
                ? surowe.wysokosc
                : zeStrumieniem(strumienWczytania, () => losujWysokosc(teren)),
            district: dzielnicaPola,
            wCieniu: false,
            temperatura: Number.isFinite(surowe.temperatura) ? surowe.temperatura : null,
            skladniki: null,
            historiaTemperatur: poprawnaHistoria(surowe.historiaTemperatur)
        });
    }

    const klimat = dane.klimat || {
        zachmurzenie: dane.currentWeather,
        wiatr: dane.currentWind
    };

    const tura = Number.isInteger(dane.tura ?? dane.turn) && (dane.tura ?? dane.turn) >= 0
        ? (dane.tura ?? dane.turn)
        : 0;

    // --- od tego miejsca podmieniamy stan ---

    if (dane.parametry !== undefined) {
        zastosujParametry(dane.parametry);
    }

    stan.miasto = miasto;
    stan.dzielnice = dzielnice;
    stan.nastepnyIdDzielnicy = dzielnice.reduce((maks, dzielnica) => Math.max(maks, dzielnica.id), 0) + 1;
    stan.tura = tura;
    stan.dataStartowa = poprawnaData(dane.dataStartowa) ? dane.dataStartowa : CONFIG.DATA_STARTOWA;
    stan.losowanie = losowanie;
    stan.georeferencja = odczytajGeoreferencje(dane.georeferencja);
    stan.klimat = {
        zachmurzenie: klimat.zachmurzenie in ZACHMURZENIE ? klimat.zachmurzenie : "mediumClouds",
        wiatr: klimat.wiatr in WIATR ? klimat.wiatr : "mediumWind",
        reczny: klimat.reczny === true
    };
    ustawAnomalie(anomalie);
    stan.historiaMiasta = poprawnaHistoria(dane.historiaMiasta);
    stan.cofnij = [];
    stan.ponow = [];
    stan.zaznaczone = [];
    stan.aktywnePole = null;

    // Temperatury z pliku (wersja 3) — symulacja toczy się dalej dokładnie
    // tak, jak przed zapisem. Bez nich (starsze pliki albo brak choć jednej
    // wartości) liczymy rozruch od stanu ustalonego.
    stan.temperaturaPodmiejska = Number.isFinite(dane.temperaturaPodmiejska)
        ? dane.temperaturaPodmiejska
        : null;

    if (stan.miasto.every(pole => pole.temperatura !== null) && stan.temperaturaPodmiejska !== null) {
        odswiez();
    } else {
        for (const pole of stan.miasto) {
            pole.temperatura = KLIMAT_TLA.srednia;
        }

        rozruch();
    }

    return { ok: true, naprawione };
}
