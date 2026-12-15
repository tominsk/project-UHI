// =====================================================================
// simulation.js — model symulacji. Bez DOM: da się go uruchomić w Node
// i testować (tests/model.test.js).
//
// Trzy punkty wejścia do obliczeń (wcześniej jeden: przelicz()):
//
//   odswiez()   — edycja, Cofnij/Ponów, ręczna pogoda: liczy cień,
//                 temperatury DOCELOWE pól i statystyki, ale NIE zmienia
//                 temperatur. Wynik nie zależy od liczby kliknięć.
//   krokCzasu() — upływ czasu (tura, zmiana pory roku): temperatury
//                 zbliżają się do docelowych zgodnie z bezwładnością,
//                 wpis do historii.
//   rozruch()   — nowa symulacja / wczytanie bez temperatur: kroki bez
//                 upływu czasu, aż temperatury przestaną się zmieniać
//                 (stan ustalony), więc wynik nie zależy od arbitralnego
//                 stanu początkowego.
// =====================================================================


// ---------------------------------------------------------------------
// Klimat
// ---------------------------------------------------------------------

function modyfikatoryKlimatu() {
    const k = stan.klimat;
    const { dzienRoku } = kalendarz();

    return {
        dzienRoku,                             // do modyfikatorów terenu zależnych od pory roku
        tlo: tloKlimatyczne(),
        zachmurzenie: modyfikatorZachmurzenia(k.zachmurzenie, dzienRoku),
        wiatr: WIATR[k.wiatr].modyfikator,
        anomalia: anomaliaDnia(stan.tura),
        natezenieUHI: wspolczynnikUHI(k.zachmurzenie, k.wiatr)
    };
}

// Anomalia synoptyczna (°C) w dniu tury: proces AR(1) z config.js
// (ANOMALIA). Jak pogoda zależy tylko od ziarna i numeru dnia: szum dnia s
// to liczby s·N + 3 i s·N + 4 strumienia POGODA (rozkład normalny metodą
// Boxa–Mullera). Sumujemy wstecz OKNO_DNI dni; najstarszy dzień okna (albo
// dzień 0) startuje z rozkładu stacjonarnego.
const pamiecAnomalii = new Map();

function szumNormalny(ziarno, s) {
    const n = CONFIG.LOSOWANIA_POGODY_NA_DZIEN;
    const u1 = losowaZ(ziarno, STRUMIENIE.POGODA, s * n + 3);
    const u2 = losowaZ(ziarno, STRUMIENIE.POGODA, s * n + 4);
    return Math.sqrt(-2 * Math.log(1 - u1)) * Math.cos(2 * Math.PI * u2);
}

function odchylenieAnomalii(dzienRoku) {
    const { SD_LATO, SD_ZIMA } = ANOMALIA;
    return (SD_LATO + SD_ZIMA) / 2 + (SD_LATO - SD_ZIMA) / 2 *
        Math.cos(2 * Math.PI * (dzienRoku - KLIMAT_TLA.dzienMaksimum) / 365.25);
}

function anomaliaTemperatury(tura, ziarno = stan.losowanie.ziarno) {
    const { AUTOKORELACJA: phi, OKNO_DNI } = ANOMALIA;
    const klucz = `${ziarno}|${tura}|${phi}|${OKNO_DNI}`;
    let z = pamiecAnomalii.get(klucz);

    if (z === undefined) {
        const start = Math.max(0, tura - OKNO_DNI);
        const c = Math.sqrt(1 - phi * phi);
        z = szumNormalny(ziarno, start);

        for (let s = start + 1; s <= tura; s++) {
            z = phi * z + c * szumNormalny(ziarno, s);
        }

        if (pamiecAnomalii.size > 5000) {
            pamiecAnomalii.clear();
        }
        pamiecAnomalii.set(klucz, z);
    }

    return z * odchylenieAnomalii(kalendarz(tura).dzienRoku);
}

// Wpływ zachmurzenia na temperaturę obszaru w dniu roku (°C). Wartość
// z ZACHMURZENIE jest letnia; w ciągu roku zmienia się jak tło, więc zimą
// ma przeciwny znak: pogodne niebo zimą = mroźna noc (config.js).
function modyfikatorZachmurzenia(klucz, dzienRoku) {
    return ZACHMURZENIE[klucz].modyfikator *
        Math.cos(2 * Math.PI * (dzienRoku - KLIMAT_TLA.dzienMaksimum) / 365.25);
}

// Średnia wartości pola "natezenieUHI" ważona wagami losowania.
function sredniaNatezenia(tabela) {
    let suma = 0;
    let wagi = 0;

    for (const wpis of Object.values(tabela)) {
        suma += wpis.waga * wpis.natezenieUHI;
        wagi += wpis.waga;
    }

    return wagi > 0 && suma > 0 ? suma / wagi : 1;
}

// Mnożnik modyfikatorów terenu przy danej pogodzie: > 1 przy ciszy i bez
// chmur (silna wyspa ciepła), < 1 przy wietrze i zachmurzeniu. Znormalizowany
// tak, że jego średnia przy losowej pogodzie = 1, więc średnie roczne
// modyfikatory LCZ pozostają równe zmierzonym (config.js, ZACHMURZENIE).
function wspolczynnikUHI(zachmurzenie, wiatr) {
    return ZACHMURZENIE[zachmurzenie].natezenieUHI / sredniaNatezenia(ZACHMURZENIE) *
        WIATR[wiatr].natezenieUHI / sredniaNatezenia(WIATR);
}

// Temperatura RÓWNOWAGOWA terenu podmiejskiego (°C): tło klimatyczne +
// wpływ pogody + modyfikator brzegu (z definicji 0).
function rownowagaPodmiejska(klimat = modyfikatoryKlimatu()) {
    return klimat.tlo + klimat.anomalia + klimat.zachmurzenie + klimat.wiatr + WYMIANA_CIEPLA.MODYFIKATOR_BRZEGU;
}

// Temperatura odniesienia (°C) = obecna temperatura terenu podmiejskiego.
// To temperatura brzegu siatki i punkt odniesienia ΔT w widoku temperatury
// i w statystykach — czyli ΔT to kontrast miasto–teren podmiejski,
// klasyczna miara intensywności miejskiej wyspy ciepła. Teren podmiejski
// ma bezwładność (zblizDoDocelowych), więc nie skacze z każdą zmianą pogody.
function temperaturaOdniesienia() {
    return stan.temperaturaPodmiejska ?? rownowagaPodmiejska();
}

// Bezwładność terenu podmiejskiego — ten sam wzór co dla pól (policzSkladniki).
function bezwladnoscPodmiejska() {
    const c = WYMIANA_CIEPLA.POJEMNOSC_BRZEGU;
    return c / (c + 2);
}

// Temperatura tła klimatycznego (°C) w dniu danej tury — krzywa roczna
// dopasowana do norm 1991–2020 (wzór i źródło: KLIMAT_TLA w config.js).
function tloKlimatyczne(tura = stan.tura) {
    const { dzienRoku } = kalendarz(tura);
    const k = KLIMAT_TLA;

    return k.srednia + k.amplituda * Math.cos(2 * Math.PI * (dzienRoku - k.dzienMaksimum) / 365.25);
}

// Pogoda dnia zależy tylko od ziarna i numeru tury (strumień POGODA),
// więc dwa scenariusze z tym samym ziarnem mają identyczną pogodę,
// nawet jeśli różnią się zabudową albo liczbą edycji.
//
// Trwałość (POGODA.TRWALOSC w config.js): dzień t z prawdopodobieństwem
// TRWALOSC powtarza pogodę dnia t − 1. Żeby wynik nadal zależał tylko od
// ziarna i numeru dnia (a nie od zapisanego stanu), cofamy się od dnia t do
// ostatniego dnia, w którym wypadło nowe losowanie, i bierzemy jego pogodę.
// Liczby losowe dnia s: s·N + 0 i s·N + 1 — zachmurzenie i wiatr (jak przed
// wprowadzeniem trwałości), s·N + 2 — czy pogoda się zmienia.
function pogodaDnia(tura, ziarno = stan.losowanie.ziarno) {
    const n = CONFIG.LOSOWANIA_POGODY_NA_DZIEN;
    let s = tura;

    while (s > 0 && losowaZ(ziarno, STRUMIENIE.POGODA, s * n + 2) < POGODA.TRWALOSC) {
        s--;
    }

    return zeStrumieniem({ ziarno, strumien: STRUMIENIE.POGODA, licznik: s * n }, () => ({
        zachmurzenie: losujKlucz(ZACHMURZENIE),
        wiatr: losujKlucz(WIATR)
    }));
}

function losujKlimat() {
    // Pogoda ustawiona ręcznie obowiązuje, dopóki użytkownik nie przywróci
    // losowej (odblokujKlimat).
    if (stan.klimat.reczny) {
        return;
    }

    // Anomalia wywołana ręcznie może wymusić pogodę (np. wyż w czasie
    // fali upałów); obowiązuje pogoda ostatnio dodanej z nich.
    const wymuszona = aktywneAnomalie(stan.tura).filter(a => a.pogoda).pop() ??
        losoweAnomalieDnia(stan.tura).filter(a => a.pogoda).pop();
    const { zachmurzenie, wiatr } = wymuszona ? wymuszona.pogoda : pogodaDnia(stan.tura);
    stan.klimat.zachmurzenie = zachmurzenie;
    stan.klimat.wiatr = wiatr;
}

// --- Kalendarz -------------------------------------------------------------
// Jedna tura = jeden dzień prawdziwego kalendarza (z latami przestępnymi):
// tura 0 to stan.dataStartowa, tura t to t dni później. Data, pora roku
// i jej część wynikają z numeru tury (nie są osobno zapisanym stanem, więc
// nie mogą się z nim rozjechać). Pory są meteorologiczne (config.js).
// Zwraca { data ("RRRR-MM-DD"), rok, miesiac (1–12), dzien, dzienRoku
// (1–366), pora, faza }.
function kalendarz(tura = stan.tura) {
    const ms = dataDoMs(stan.dataStartowa) + tura * MS_DZIEN;
    const d = new Date(ms);
    const rok = d.getUTCFullYear();
    const miesiac = d.getUTCMonth() + 1;
    const pora = KOLEJNOSC_POR.find(
        p => (miesiac - POCZATEK_PORY[p] + 12) % 12 < 3
    );

    return {
        data: msDoDaty(ms),
        rok,
        miesiac,
        dzien: d.getUTCDate(),
        dzienRoku: Math.round((ms - Date.UTC(rok, 0, 1)) / MS_DZIEN) + 1,
        pora,
        faza: FAZY_PORY[(miesiac - POCZATEK_PORY[pora] + 12) % 12]
    };
}

// "Następna pora roku" przechodzi do pierwszego dnia następnej pory
// (1 marca, 1 czerwca, 1 września albo 1 grudnia), symulując KAŻDY dzień
// po drodze — wynik jest identyczny z wielokrotnym "Następna tura".
// Wcześniej przeskok robił tylko jeden krok czasu, więc pola z dużą
// bezwładnością przenosiły ciepło lata do grudnia (np. średnie ΔT +8,7°C
// 1 grudnia po dwóch przeskokach od lata).
function zmienPoreRoku() {
    const { rok, miesiac, pora } = kalendarz();
    const nastepna = KOLEJNOSC_POR[(KOLEJNOSC_POR.indexOf(pora) + 1) % KOLEJNOSC_POR.length];
    const miesiacNastepnej = POCZATEK_PORY[nastepna];

    // Zima obejmuje przełom roku: z grudnia na wiosnę przechodzimy do
    // następnego roku; ze stycznia i lutego — w tym samym roku.
    const rokNastepnej = miesiacNastepnej > miesiac ? rok : rok + 1;
    const ms = Date.UTC(rokNastepnej, miesiacNastepnej - 1, 1);

    const cel = Math.round((ms - dataDoMs(stan.dataStartowa)) / MS_DZIEN);

    while (stan.tura < cel) {
        nastepnaTura();
    }
}


// --- Anomalie wywołane ręcznie (zakładka „Anomalie”) ---------------------
// Anomalia trwa od dnia "start" przez "dni" dni (start + dni − 1 włącznie).
// W tych dniach zastępuje losową anomalię synoptyczną; poza nimi działa
// losowa (o ile pogoda nie jest ustawiona ręcznie — wtedy 0).

function aktywneAnomalie(tura = stan.tura) {
    const dzis = dataDoMs(kalendarz(tura).data);

    return stan.anomalie.filter(a => {
        const od = dataDoMs(a.start);
        return dzis >= od && dzis < od + a.dni * MS_DZIEN;
    });
}

// Kolejność: anomalie ręczne > losowe fale (szansa na sezon) > AR(1).
function anomaliaDnia(tura = stan.tura) {
    const aktywne = aktywneAnomalie(tura);

    if (aktywne.length) {
        return aktywne.reduce((suma, a) => suma + a.wartosc, 0);
    }

    if (stan.klimat.reczny) {
        return 0;
    }

    const fale = losoweAnomalieDnia(tura);

    if (fale.length) {
        return fale.reduce((suma, a) => suma + a.wartosc, 0);
    }

    return anomaliaTemperatury(tura);
}

// --- Losowe fale upałów i mrozów (config.js, LOSOWE_ANOMALIE) ----------------

// Pierwszy dzień i długość sezonu, który zaczyna się w roku "rok".
function sezonAnomalii(pora, rok) {
    const start = pora === "winter" ? `${rok}-12-01` : `${rok}-06-01`;
    const koniec = pora === "winter" ? Date.UTC(rok + 1, 2, 1) : Date.UTC(rok, 8, 1);   // 1 III / 1 IX

    return { start, dni: Math.round((koniec - dataDoMs(start)) / MS_DZIEN) };
}

const pamiecFal = new Map();

// Fala typu "typ" w sezonie zaczynającym się w roku "rok" albo null.
// Cztery liczby strumienia ANOMALIE: czy fala jest, czas trwania, początek, siła.
function losowaFala(typ, rok, ziarno = stan.losowanie.ziarno) {
    const w = LOSOWE_ANOMALIE[typ];
    const klucz = `${ziarno}|${typ}|${rok}|${w.szansa}|${w.silaMin}|${w.silaMax}|${w.dniMin}|${w.dniMax}`;

    if (pamiecFal.has(klucz)) {
        return pamiecFal.get(klucz);
    }

    const baza = rok * 16 + Object.keys(LOSOWE_ANOMALIE).indexOf(typ) * 4;
    const u = i => losowaZ(ziarno, STRUMIENIE.ANOMALIE, baza + i);
    let fala = null;

    if (u(0) < w.szansa / 100) {
        const sezon = sezonAnomalii(w.pora, rok);
        const dni = Math.min(sezon.dni, w.dniMin + Math.floor(u(1) * (w.dniMax - w.dniMin + 1)));
        const przesuniecie = Math.floor(u(2) * (sezon.dni - dni + 1));

        fala = {
            typ,
            losowa: true,
            start: msDoDaty(dataDoMs(sezon.start) + przesuniecie * MS_DZIEN),
            dni,
            wartosc: zaokraglij(w.silaMin + u(3) * (w.silaMax - w.silaMin), 1),
            pogoda: w.pogoda && { ...w.pogoda }
        };
    }

    if (pamiecFal.size > 2000) {
        pamiecFal.clear();
    }
    pamiecFal.set(klucz, fala);

    return fala;
}

// Losowe fale, których sezon obejmuje dany rok kalendarzowy (zima z
// przełomu lat — obie), posortowane według daty.
function losoweFaleRoku(rok) {
    const fale = [];

    for (const typ of Object.keys(LOSOWE_ANOMALIE)) {
        const lata = LOSOWE_ANOMALIE[typ].pora === "winter" ? [rok - 1, rok] : [rok];

        for (const r of lata) {
            const fala = losowaFala(typ, r);

            if (fala) {
                fale.push(fala);
            }
        }
    }

    return fale.sort((a, b) => a.start.localeCompare(b.start));
}

function losoweAnomalieDnia(tura = stan.tura) {
    const { data, rok } = kalendarz(tura);
    const dzis = dataDoMs(data);

    return losoweFaleRoku(rok).filter(a => {
        const od = dataDoMs(a.start);
        return dzis >= od && dzis < od + a.dni * MS_DZIEN;
    });
}

// Ostatni dzień anomalii ("RRRR-MM-DD").
function koniecAnomalii(anomalia) {
    return msDoDaty(dataDoMs(anomalia.start) + (anomalia.dni - 1) * MS_DZIEN);
}

// Sprawdza i normalizuje opis anomalii. Zwraca { ok: true, anomalia }
// albo { ok: false, powod } (klucz tłumaczenia).
function sprawdzAnomalie(opis) {
    if (!opis || typeof opis !== "object") {
        return { ok: false, powod: "anomalyBad" };
    }

    const { start, dni, wartosc } = opis;
    const pogoda = opis.pogoda ?? null;

    if (!poprawnaData(start)) {
        return { ok: false, powod: "anomalyBadDate" };
    }

    if (!Number.isInteger(dni) || dni < 1 || dni > LIMITY_ANOMALII.MAKS_DNI) {
        return { ok: false, powod: "anomalyBadDays" };
    }

    if (!Number.isFinite(wartosc) || Math.abs(wartosc) > LIMITY_ANOMALII.MAKS_WARTOSC) {
        return { ok: false, powod: "anomalyBadValue" };
    }

    if (pogoda !== null && !(pogoda.zachmurzenie in ZACHMURZENIE && pogoda.wiatr in WIATR)) {
        return { ok: false, powod: "anomalyBadWeather" };
    }

    return {
        ok: true,
        anomalia: {
            start,
            dni,
            wartosc,
            pogoda: pogoda && { zachmurzenie: pogoda.zachmurzenie, wiatr: pogoda.wiatr }
        }
    };
}

// Po każdej zmianie listy: pogoda i temperatury docelowe dnia od nowa.
// Temperatury nie skaczą — dochodzą do nowych celów w kolejnych turach.
function poZmianieAnomalii() {
    losujKlimat();
    odswiez();
}

// Dodaje anomalię; bez "start" — od dziś (bieżąca tura). Zwraca
// { ok: true, id } albo { ok: false, powod }.
function dodajAnomalie(opis) {
    if (stan.anomalie.length >= LIMITY_ANOMALII.MAKS_LICZBA) {
        return { ok: false, powod: "anomalyTooMany" };
    }

    const kontrola = sprawdzAnomalie({ start: kalendarz().data, ...opis });

    if (!kontrola.ok) {
        return kontrola;
    }

    const id = stan.nastepnyIdAnomalii++;
    stan.anomalie.push({ id, ...kontrola.anomalia });
    poZmianieAnomalii();

    return { ok: true, id };
}

// Zmienia wybrane pola anomalii (np. { dni: 10 }).
function zmienAnomalie(id, zmiany) {
    const indeks = stan.anomalie.findIndex(a => a.id === id);

    if (indeks < 0) {
        return { ok: false, powod: "anomalyBad" };
    }

    const kontrola = sprawdzAnomalie({ ...stan.anomalie[indeks], ...zmiany });

    if (!kontrola.ok) {
        return kontrola;
    }

    stan.anomalie[indeks] = { id, ...kontrola.anomalia };
    poZmianieAnomalii();

    return { ok: true };
}

// "Zakończ dziś": anomalia trwa do bieżącego dnia włącznie (jeśli zaczęła
// się później — usuwamy ją).
function zakonczAnomalieDzis(id) {
    const anomalia = stan.anomalie.find(a => a.id === id);

    if (!anomalia) {
        return { ok: false, powod: "anomalyBad" };
    }

    const dni = Math.round((dataDoMs(kalendarz().data) - dataDoMs(anomalia.start)) / MS_DZIEN) + 1;

    return dni >= 1 ? zmienAnomalie(id, { dni }) : usunAnomalie(id);
}

function usunAnomalie(id) {
    const przed = stan.anomalie.length;
    stan.anomalie = stan.anomalie.filter(a => a.id !== id);

    if (stan.anomalie.length === przed) {
        return { ok: false, powod: "anomalyBad" };
    }

    poZmianieAnomalii();
    return { ok: true };
}

// Zastępuje całą listę (wczytanie pliku, scenariusz). Atomowo: błąd
// w którejkolwiek anomalii nie zmienia stanu.
function ustawAnomalie(lista) {
    if (!Array.isArray(lista) || lista.length > LIMITY_ANOMALII.MAKS_LICZBA) {
        return { ok: false, powod: "anomalyBad" };
    }

    const nowe = [];

    for (const opis of lista) {
        const kontrola = sprawdzAnomalie(opis);

        if (!kontrola.ok) {
            return kontrola;
        }

        nowe.push({ id: nowe.length + 1, ...kontrola.anomalia });
    }

    stan.anomalie = nowe;
    stan.nastepnyIdAnomalii = nowe.length + 1;

    return { ok: true };
}


// ---------------------------------------------------------------------
// Siatka, sąsiedztwo, cień
// ---------------------------------------------------------------------

function pobierzSasiadow(index, rozmiar = CONFIG.ROZMIAR_MIASTA) {
    const wiersz = Math.floor(index / rozmiar);
    const kolumna = index % rozmiar;
    const sasiedzi = [];

    for (const [dy, dx, waga] of KIERUNKI_SASIADOW) {
        const w = wiersz + dy;
        const k = kolumna + dx;

        if (w >= 0 && w < rozmiar && k >= 0 && k < rozmiar) {
            sasiedzi.push({ id: w * rozmiar + k, waga });
        }
    }

    return sasiedzi;
}

// Temperatura pól za brzegiem siatki (°C): teren podmiejski (config.js,
// WYMIANA_CIEPLA). Wcześniej poza siatką "nic nie było", więc pole
// w rogu miało 3 sąsiadów, przy krawędzi 5, a w środku 8 — i ten sam teren
// miał inną temperaturę zależnie od położenia (artefakt krawędzi).
function temperaturaBrzegu() {
    return temperaturaOdniesienia();
}

// Σ_j w_j · (T_j − T_i) po ośmiu kierunkach; kierunki poza siatką
// wnoszą temperaturę brzegu. Każde pole ma więc zawsze łączną wagę 6.
function wymianaZSasiadami(index, tBrzegu) {
    const n = CONFIG.ROZMIAR_MIASTA;
    const wiersz = Math.floor(index / n);
    const kolumna = index % n;
    const ti = stan.miasto[index].temperatura;
    let suma = 0;

    for (const [dy, dx, waga] of KIERUNKI_SASIADOW) {
        const w = wiersz + dy;
        const k = kolumna + dx;
        const tj = w >= 0 && w < n && k >= 0 && k < n
            ? stan.miasto[w * n + k].temperatura
            : tBrzegu;

        suma += waga * (tj - ti);
    }

    return suma;
}

// Pole o wysokości >= progu zacienia sąsiada w kierunku KIERUNEK_CIENIA.
// Naprawiono: wcześniej cień z ostatniej kolumny przechodził na pierwsze
// pole następnego wiersza (index + 1 bez sprawdzenia krawędzi).
function policzZacienienie() {
    const n = CONFIG.ROZMIAR_MIASTA;
    const { dx, dy } = CONFIG.KIERUNEK_CIENIA;

    for (const pole of stan.miasto) {
        pole.wCieniu = false;
    }

    stan.miasto.forEach((pole, index) => {
        if (pole.wysokosc < CONFIG.PROG_WYSOKOSCI_CIENIA) {
            return;
        }

        const w = Math.floor(index / n) + dy;
        const k = (index % n) + dx;

        if (w >= 0 && w < n && k >= 0 && k < n) {
            stan.miasto[w * n + k].wCieniu = true;
        }
    });
}


// ---------------------------------------------------------------------
// Temperatura
// ---------------------------------------------------------------------

// Rozbicie temperatury DOCELOWEJ (równowagowej) pola na składniki. Te same
// liczby służą do obliczeń i do tooltipa, więc rozpiska zawsze sumuje się
// do temperatury docelowej. Aktualna temperatura pola dochodzi do docelowej
// stopniowo, w krokach czasu (zblizDoDocelowych).
function policzSkladniki(index, klimat = modyfikatoryKlimatu(), tBrzegu = temperaturaBrzegu()) {
    const pole = stan.miasto[index];

    // Bezwładność: jaka część różnicy temperatur zostaje po jednym kroku.
    // UWAGA: współczynnik umowny i bez jednostek — w C2 zastąpi go
    // stała czasowa wyliczona z pojemności cieplnej.
    const pojemnosc = pole.teren.pojemnoscCieplna;
    const b = pojemnosc / (pojemnosc + 2);

    const skladniki = {
        baza: klimat.tlo,                    // tło klimatyczne dnia (KLIMAT_TLA)
        anomalia: klimat.anomalia,           // anomalia synoptyczna (ANOMALIA)
        // Modyfikatory LCZ są średnimi z wszystkich pogód; przy ciszy i bez
        // chmur wyspa ciepła jest silniejsza, przy wietrze słabsza (config.js).
        teren: modyfikatorPokrycia(pole.pokrycie, klimat.dzienRoku) * klimat.natezenieUHI,
        // Materiały inne niż standardowe (materialy.js); standardowe = 0.
        materialy: modyfikatorMaterialow(pole.pokrycie, pole.materialy, klimat.dzienRoku) * klimat.natezenieUHI,
        zachmurzenie: klimat.zachmurzenie,
        wiatr: klimat.wiatr,
        // Wymiana ciepła z sąsiadami (dyfuzja) zapisana jako składnik celu:
        // krok T += (1 − b)·(cel − T) z tym składnikiem daje dokładnie
        // T += (1 − b)·(T_równ − T) + k·Σw·(T_j − T). Zależy od obecnych
        // temperatur sąsiadów, więc cel zmienia się z każdym krokiem.
        sasiedzi: WYMIANA_CIEPLA.WSPOLCZYNNIK_DYFUZJI / (1 - b) * wymianaZSasiadami(index, tBrzegu),
        cien: pole.wCieniu ? CONFIG.KARA_CIENIA : 0
    };

    // Model liczy z pełną precyzją; zaokrągla dopiero wyświetlanie (fmt)
    // i historia. Wcześniej zaokrąglanie do 0.01°C w każdym kroku zatrzymywało
    // temperaturę ok. 0.01°C przed celem i kumulowało błąd w długich seriach.
    skladniki.docelowa =
        skladniki.baza + skladniki.anomalia + skladniki.teren + skladniki.zachmurzenie + skladniki.wiatr +
        skladniki.sasiedzi + skladniki.cien + skladniki.materialy;

    skladniki.wspolczynnikBezwladnosci = b;
    skladniki.bezwladnosc = zaokraglij(b, 2);

    return skladniki;
}

// Wszystkie cele liczone z temperatur SPRZED kroku (dopiero potem
// zblizDoDocelowych zmienia temperatury), więc kolejność pól nie ma
// znaczenia, a wymiana z sąsiadami jest symetryczna.
function policzDocelowe() {
    const klimat = modyfikatoryKlimatu();
    const tBrzegu = temperaturaBrzegu();
    const skladniki = stan.miasto.map((pole, index) => policzSkladniki(index, klimat, tBrzegu));

    stan.miasto.forEach((pole, index) => {
        pole.skladniki = skladniki[index];
    });
}

// Jeden krok bezwładności dla wszystkich pól i terenu podmiejskiego
// jednocześnie (cele pól policzone wcześniej z temperatur sprzed kroku).
// Zwraca największą zmianę temperatury (°C) — do sprawdzania zbieżności.
function zblizDoDocelowych() {
    let maksZmiana = 0;

    const rownowaga = rownowagaPodmiejska();
    const poprzednia = stan.temperaturaPodmiejska ?? rownowaga;
    const bp = bezwladnoscPodmiejska();

    stan.temperaturaPodmiejska = rownowaga * (1 - bp) + poprzednia * bp;
    maksZmiana = Math.abs(stan.temperaturaPodmiejska - poprzednia);

    for (const pole of stan.miasto) {
        const b = pole.skladniki.wspolczynnikBezwladnosci;
        const nowa = pole.skladniki.docelowa * (1 - b) + pole.temperatura * b;

        maksZmiana = Math.max(maksZmiana, Math.abs(nowa - pole.temperatura));
        pole.temperatura = nowa;
    }

    return maksZmiana;
}


// ---------------------------------------------------------------------
// Statystyki
// ---------------------------------------------------------------------

// Powierzchnia zbioru pól w hektarach (1 ha = 10 000 m²).
function powierzchniaHa(liczbaPol) {
    return liczbaPol * CONFIG.ROZMIAR_POLA_M ** 2 / 10000;
}

function obliczStatystyki() {
    const miasto = stan.miasto;
    const n = miasto.length;

    let suma = 0;
    let minIndex = 0;
    let maxIndex = 0;
    let przegrzane = 0;
    let sumaWysokosciZabudowy = 0;
    let liczbaZabudowy = 0;

    const sumaPokrycia = Object.fromEntries(typyTerenu.map(teren => [teren.id, 0]));

    miasto.forEach((pole, index) => {
        suma += pole.temperatura;

        if (pole.temperatura < miasto[minIndex].temperatura) {
            minIndex = index;
        }

        if (pole.temperatura > miasto[maxIndex].temperatura) {
            maxIndex = index;
        }

        if (pole.temperatura > CONFIG.PROG_PRZEGRZANIA) {
            przegrzane++;
        }

        // Wcześniej "średnia wysokość zabudowy" liczyła wszystkie pola,
        // także drogi, wodę i parki (wysokość 0), więc nie opisywała zabudowy.
        if (pole.teren.zabudowa) {
            sumaWysokosciZabudowy += pole.wysokosc;
            liczbaZabudowy++;
        }

        for (const [id, procent] of Object.entries(pole.pokrycie)) {
            if (id in sumaPokrycia) {
                sumaPokrycia[id] += procent;
            }
        }
    });

    const udzialTerenu = {};

    for (const id of Object.keys(sumaPokrycia)) {
        udzialTerenu[id] = sumaPokrycia[id] / (n * 100) * 100;
    }

    const odniesienie = temperaturaOdniesienia();

    return {
        powierzchniaHa: powierzchniaHa(n),
        odniesienie,                            // °C, patrz temperaturaOdniesienia()
        deltaSrednia: suma / n - odniesienie,   // o ile miasto jest średnio cieplejsze od odniesienia
        srednia: suma / n,          // bez zaokrąglania — zaokrągla dopiero wyświetlanie
                                    // (podwójne zaokrąglenie 0.01 -> 0.1 zawyżało wynik o 0.1°C)
        min: miasto[minIndex].temperatura,
        max: miasto[maxIndex].temperatura,
        minIndex,
        maxIndex,
        przegrzane,
        procentPrzegrzanych: przegrzane / n * 100,
        sredniaWysokoscZabudowy: liczbaZabudowy ? sumaWysokosciZabudowy / liczbaZabudowy : null,
        udzialTerenu
    };
}

// ---------------------------------------------------------------------
// Statystyki dzielnic
//
// Jedna funkcja liczy statystyki dla dowolnego zbioru pól (indeksów).
// Dzielnica to zbiór pól z jej id; ta sama funkcja z wszystkimi polami daje
// statystyki miasta (zgodne z obliczStatystyki()).
// ---------------------------------------------------------------------

// Zwraca null dla pustego zbioru (pusta dzielnica nie ma średniej).
// minIndex / maxIndex to indeksy pól w całej siatce (nie pozycje w `indeksy`).
function statystykiDlaPol(indeksy) {
    if (!indeksy.length) {
        return null;
    }

    const miasto = stan.miasto;
    const n = indeksy.length;

    let suma = 0;
    let minIndex = indeksy[0];
    let maxIndex = indeksy[0];
    let przegrzane = 0;
    let sumaWysokosciZabudowy = 0;
    let liczbaZabudowy = 0;

    const sumaPokrycia = Object.fromEntries(typyTerenu.map(teren => [teren.id, 0]));
    const sumaPowierzchni = Object.fromEntries(RODZAJE_POWIERZCHNI.map(rodzaj => [rodzaj, 0]));

    for (const index of indeksy) {
        const pole = miasto[index];

        suma += pole.temperatura;

        if (pole.temperatura < miasto[minIndex].temperatura) {
            minIndex = index;
        }

        if (pole.temperatura > miasto[maxIndex].temperatura) {
            maxIndex = index;
        }

        if (pole.temperatura > CONFIG.PROG_PRZEGRZANIA) {
            przegrzane++;
        }

        if (pole.teren.zabudowa) {
            sumaWysokosciZabudowy += pole.wysokosc;
            liczbaZabudowy++;
        }

        for (const [id, procent] of Object.entries(pole.pokrycie)) {
            if (id in sumaPokrycia) {
                sumaPokrycia[id] += procent;
                sumaPowierzchni[POWIERZCHNIA_TERENU[id] || "uszczelniona"] += procent;
            }
        }
    }

    const udzialTerenu = {};

    for (const id of Object.keys(sumaPokrycia)) {
        udzialTerenu[id] = sumaPokrycia[id] / (n * 100) * 100;
    }

    // Zieleń / woda / powierzchnie uszczelnione (% powierzchni zbioru pól),
    // razem 100%.
    const powierzchnie = {};

    for (const rodzaj of RODZAJE_POWIERZCHNI) {
        powierzchnie[rodzaj] = sumaPowierzchni[rodzaj] / n;
    }

    return {
        liczbaPol: n,
        powierzchniaHa: powierzchniaHa(n),
        srednia: suma / n,          // bez zaokrąglania — zaokrągla dopiero wyświetlanie
        min: miasto[minIndex].temperatura,
        max: miasto[maxIndex].temperatura,
        minIndex,
        maxIndex,
        przegrzane,
        procentPrzegrzanych: przegrzane / n * 100,
        sredniaWysokoscZabudowy: liczbaZabudowy ? sumaWysokosciZabudowy / liczbaZabudowy : null,
        udzialTerenu,
        powierzchnie
    };
}

// Statystyki każdej dzielnicy + pól bez dzielnicy.
// Do każdego zbioru dokładamy:
//   udzialMiasta    — jaki % pól miasta zajmuje (%)
//   roznicaDoMiasta — średnia zbioru minus średnia miasta (°C)
// Uwaga: to NIE jest klasyczny kontrast miasto–wieś ΔT(u–r). To różnica
// względem średniej całej symulowanej siatki, więc mówi, które dzielnice
// są cieplejsze lub chłodniejsze od reszty miasta.
// Pusta dzielnica ma stat === null.
function obliczStatystykiDzielnic(statystykiMiasta = stan.statystyki) {
    const liczbaPol = stan.miasto.length;
    const grupy = new Map(stan.dzielnice.map(dzielnica => [dzielnica.id, []]));
    const bezDzielnicy = [];

    stan.miasto.forEach((pole, index) => {
        // pole.district === null albo id nieistniejącej dzielnicy -> "bez dzielnicy"
        (grupy.get(pole.district) || bezDzielnicy).push(index);
    });

    const opisz = (indeksy) => {
        const stat = statystykiDlaPol(indeksy);

        if (!stat) {
            return null;
        }

        return {
            ...stat,
            udzialMiasta: stat.liczbaPol / liczbaPol * 100,
            roznicaDoMiasta: stat.srednia - statystykiMiasta.srednia
        };
    };

    const przypisane = liczbaPol - bezDzielnicy.length;

    return {
        dzielnice: stan.dzielnice.map(dzielnica => ({
            dzielnica,
            stat: opisz(grupy.get(dzielnica.id))
        })),
        bezDzielnicy: opisz(bezDzielnicy),
        liczbaPrzypisanych: przypisane,
        procentPrzypisanych: przypisane / liczbaPol * 100
    };
}

// Tworzenie i usuwanie dzielnicy nie zmienia temperatur ani temperatur
// docelowych — odświeżamy tylko statystyki dzielnic.
function odswiezStatystykiDzielnic() {
    stan.statystykiDzielnic = obliczStatystykiDzielnic();
}


// ---------------------------------------------------------------------
// Historia temperatur
// ---------------------------------------------------------------------

// Jeden wpis na turę. Historię zapisują tylko krokCzasu() i rozruch();
// ponowny zapis w tej samej turze AKTUALIZUJE ostatni wpis zamiast dodawać nowy.
// Wcześniej aktualizujStatystyki() dokładało punkt do historii miasta przy
// każdym kliknięciu pola, więc wykres zapełniał się duplikatami tej samej tury.
function dodajDoHistorii(historia, tura, temperatura, maks) {
    const ostatni = historia[historia.length - 1];

    if (ostatni && ostatni.tura === tura) {
        ostatni.temperatura = temperatura;
    } else {
        historia.push({ tura, temperatura });
    }

    while (historia.length > maks) {
        historia.shift();
    }
}

function zapiszHistorie() {
    for (const pole of stan.miasto) {
        dodajDoHistorii(
            pole.historiaTemperatur, stan.tura, zaokraglij(pole.temperatura, 2), CONFIG.MAKS_HISTORIA_POLA
        );
    }

    dodajDoHistorii(
        stan.historiaMiasta, stan.tura, zaokraglij(stan.statystyki.srednia, 2), CONFIG.MAKS_HISTORIA_MIASTA
    );
}


// ---------------------------------------------------------------------
// Punkty wejścia obliczeń: odswiez(), krokCzasu(), rozruch()
// ---------------------------------------------------------------------

function policzStatystykiStanu() {
    stan.statystyki = obliczStatystyki();
    stan.statystykiDzielnic = obliczStatystykiDzielnic(stan.statystyki);
}

// Bez upływu czasu: temperatury zostają, zmieniają się tylko docelowe.
function odswiez() {
    policzZacienienie();            // cień PRZED temperaturami docelowymi
    policzDocelowe();
    policzStatystykiStanu();
}

// Upływ jednego kroku czasu (jedna tura = jeden dzień).
function krokCzasu() {
    policzZacienienie();
    policzDocelowe();
    zblizDoDocelowych();
    policzStatystykiStanu();
    zapiszHistorie();
}

// Rozruch (spin-up): powtarza krok bezwładności BEZ upływu czasu, aż
// największa zmiana temperatury spadnie poniżej tolerancji. Temperatury
// docelowe są liczone w każdej iteracji — dziś od temperatur nie zależą,
// ale po dodaniu dyfuzji (B4) będą zależeć od temperatur sąsiadów.
// Do historii trafia tylko stan końcowy. Zwraca liczbę iteracji.
function rozruch() {
    let iteracje = 0;

    policzZacienienie();

    while (iteracje < CONFIG.MAKS_ITERACJI_ROZRUCHU) {
        iteracje++;
        policzDocelowe();

        if (zblizDoDocelowych() < CONFIG.TOLERANCJA_ROZRUCHU) {
            break;
        }
    }

    policzDocelowe();
    policzStatystykiStanu();
    zapiszHistorie();

    stan.iteracjeRozruchu = iteracje;
    return iteracje;
}


// ---------------------------------------------------------------------
// Tworzenie miasta i tura
// ---------------------------------------------------------------------

function nowePole(teren) {
    return {
        teren,
        pokrycie: generujPokrycie(teren.id),
        materialy: standardoweMaterialy(),
        wysokosc: losujWysokosc(teren),
        district: null,
        wCieniu: false,
        temperatura: KLIMAT_TLA.srednia,    // tylko punkt startu rozruchu
        skladniki: null,
        historiaTemperatur: []
    };
}

// ---------------------------------------------------------------------
// Generator miasta: udział każdego typu terenu
//
// udzialy = { idTerenu: procent } — jaki procent pól miasta ma mieć dany typ
// jako teren dominujący (suma 100%; typ bez wpisu to 0%). "Pole typu X" to pole,
// którego dominującym terenem jest X (np. pole parku ma pokrycie 90% park
// + 10% droga). Zakładka Analiza liczy udział z pokrycia, więc pokaże wartości
// nieco inne niż wpisane (np. parki w pokryciu zabudowy średniej).
// ---------------------------------------------------------------------

// Jednakowy udział każdego typu, w setnych częściach procenta tak, by suma
// wynosiła dokładnie 100 (10 typów -> po 10%; 11 typów -> 9,10% i 9,09%).
function udzialyPoRowno(idTypow = typyTerenu.map(teren => teren.id)) {
    const setne = 10000;
    const podstawa = Math.floor(setne / idTypow.length);
    const nadmiar = setne - podstawa * idTypow.length;

    return Object.fromEntries(
        idTypow.map((id, i) => [id, (podstawa + (i < nadmiar ? 1 : 0)) / 100])
    );
}

// Zwraca { ok: true } albo { ok: false, powod: "wartosc" } (nieznany typ,
// wartość ujemna, większa od 100 albo nie-liczba) albo
// { ok: false, powod: "suma", suma }. Brakujący typ = 0%.
function sprawdzUdzialy(udzialy) {
    if (!udzialy || typeof udzialy !== "object") {
        return { ok: false, powod: "wartosc" };
    }

    const znaneId = new Set(typyTerenu.map(teren => teren.id));
    let suma = 0;

    for (const [id, procent] of Object.entries(udzialy)) {
        const poprawna = typeof procent === "number" && Number.isFinite(procent) && procent >= 0 && procent <= 100;

        if (!znaneId.has(id) || !poprawna) {
            return { ok: false, powod: "wartosc" };
        }

        suma += procent;
    }

    if (Math.abs(suma - 100) > 1e-6) {
        return { ok: false, powod: "suma", suma: zaokraglij(suma, 2) };
    }

    return { ok: true };
}

// Ile pól dostaje każdy typ — metoda największych reszt, więc suma zawsze
// wynosi dokładnie liczbaPol (samo zaokrąglanie dałoby np. 399 albo 401 pól).
// Zwraca { idTerenu: liczba pól } dla wszystkich typów (też z zerem).
function rozdzielPola(udzialy, liczbaPol = CONFIG.ROZMIAR_MIASTA ** 2) {
    const wpisy = typyTerenu.map((teren, kolejnosc) => {
        // zaokrąglenie do 9 miejsc usuwa szum (7.25 * 400 / 100 = 28.999999999999996)
        const dokladnie = zaokraglij((udzialy[teren.id] || 0) * liczbaPol / 100, 9);
        const calosc = Math.floor(dokladnie);

        return { id: teren.id, kolejnosc, liczba: calosc, reszta: dokladnie - calosc };
    });

    const brakuje = Math.max(0, liczbaPol - wpisy.reduce((suma, wpis) => suma + wpis.liczba, 0));

    [...wpisy]
        .sort((a, b) => b.reszta - a.reszta || a.kolejnosc - b.kolejnosc)
        .slice(0, brakuje)
        .forEach((wpis) => { wpis.liczba++; });

    return Object.fromEntries(wpisy.map(wpis => [wpis.id, wpis.liczba]));
}

// Bez argumentu: każde pole ma losowy typ z równym prawdopodobieństwem
// (jak dotychczas — liczba pól danego typu jest "mniej więcej" równa).
// Z udzialy: liczba pól każdego typu jest dokładna (rozdzielPola), a ich
// położenie losowe (tasowanie). Przy 0% danego typu nie ma ani jednego pola
// tego typu. Zakłada, że udzialy przeszły sprawdzUdzialy().
function generujMiasto(udzialy) {
    const liczbaPol = CONFIG.ROZMIAR_MIASTA ** 2;

    if (udzialy === undefined) {
        stan.miasto = Array.from(
            { length: liczbaPol },
            () => nowePole(typyTerenu[losowaCalkowita(0, typyTerenu.length - 1)])
        );

        return;
    }

    const typyPol = [];

    for (const [id, liczba] of Object.entries(rozdzielPola(udzialy, liczbaPol))) {
        for (let i = 0; i < liczba; i++) {
            typyPol.push(id);
        }
    }

    stan.miasto = potasuj(typyPol).map(id => nowePole(terenyPoId[id]));
}

// Nowa symulacja zaczyna od tury 0 = CONFIG.DATA_STARTOWA (domyślnie 1 czerwca),
// a data, pora roku i tło klimatyczne wynikają z kalendarza.
function nowaSymulacja(udzialy, ziarno) {
    // udzialy (opcjonalne): { idTerenu: procent } z generatora, patrz generujMiasto().
    // ziarno (opcjonalne): liczba całkowita 0..2^32-1; bez niego losujemy nowe.
    // To samo ziarno i te same udziały dają identyczne miasto i pogodę.
    // Zwraca { ok: true, ziarno } albo { ok: false, powod } — wtedy stan
    // zostaje nietknięty.
    if (ziarno !== undefined && !poprawneZiarno(ziarno)) {
        return { ok: false, powod: "ziarno" };
    }

    if (udzialy !== undefined) {
        const kontrola = sprawdzUdzialy(udzialy);

        if (!kontrola.ok) {
            return kontrola;
        }
    }

    if (ziarno === undefined) {
        ziarno = noweZiarno();
    }

    stan.losowanie = { ziarno, licznikEdycji: 0 };
    stan.klimat.reczny = false;
    stan.anomalie = [];                     // nowe miasto = nowa symulacja bez wywołanych anomalii
    stan.nastepnyIdAnomalii = 1;
    stan.tura = 0;
    stan.dataStartowa = CONFIG.DATA_STARTOWA;
    stan.georeferencja = null;              // losowe miasto nie leży w terenie
    stan.historiaMiasta = [];
    stan.cofnij = [];
    stan.ponow = [];
    stan.zaznaczone = [];
    stan.aktywnePole = null;

    // dzielnice istnieją tylko, jeśli wkleiłeś już instrukcję "Dzielnice"
    if (stan.dzielnice) {
        stan.dzielnice = [];
        stan.nastepnyIdDzielnicy = 1;
    }

    zeStrumieniem(
        { ziarno, strumien: STRUMIENIE.MIASTO, licznik: 0 },
        () => generujMiasto(udzialy)
    );
    losujKlimat();
    stan.temperaturaPodmiejska = null;      // rozruch zaczyna od równowagowej
    rozruch();

    return { ok: true, ziarno };
}

// "Resetuj do tury 0": cofa CZAS, a nie miasto. Tereny, pokrycie, wysokości,
// dzielnice, ziarno, data startowa i stos Cofnij zostają; historia temperatur
// jest czyszczona, tura wraca do 0 z pogodą tego dnia (z ziarna albo ręczną,
// jeśli jest zablokowana), a temperatury wynikają z rozruchu. Wynik jest taki
// sam jak przy świeżym wygenerowaniu tego miasta (testy: tests/czas.test.js).
function resetujDoTuryZero() {
    stan.tura = 0;
    stan.historiaMiasta = [];

    // Ten sam punkt startu rozruchu co nowe pole (nowePole), więc wynik jest
    // dokładnie taki sam jak po świeżym wygenerowaniu, a nie tylko z
    // dokładnością do tolerancji rozruchu.
    for (const pole of stan.miasto) {
        pole.historiaTemperatur = [];
        pole.temperatura = KLIMAT_TLA.srednia;
    }

    losujKlimat();
    stan.temperaturaPodmiejska = null;      // rozruch zaczyna od równowagowej
    rozruch();
}

function nastepnaTura() {
    stan.tura++;
    losujKlimat();
    krokCzasu();
}


// ---------------------------------------------------------------------
// Zaznaczanie pól
// ---------------------------------------------------------------------

function przelaczZaznaczenie(index) {
    const pozycja = stan.zaznaczone.indexOf(index);

    if (pozycja >= 0) {
        stan.zaznaczone.splice(pozycja, 1);
    } else {
        stan.zaznaczone.push(index);
    }

    stan.aktywnePole = index;
}

function wyczyscZaznaczenie() {
    stan.zaznaczone = [];
}


// ---------------------------------------------------------------------
// Edycja pól z historią Cofnij / Ponów
//
// Wcześniej cofnięcie przywracało tylko pole `teren`, ale zostawiało
// nowe `pokrycie` (które decyduje o temperaturze) i wysokość — Cofnij
// zmieniało kolor, a nie temperaturę. Teraz operacja przechowuje pełną
// migawkę pola przed i po, a edytować można też pokrycie i dzielnicę.
// ---------------------------------------------------------------------

function zrobMigawke(pole) {
    return {
        teren: pole.teren,
        pokrycie: { ...pole.pokrycie },
        materialy: { ...pole.materialy },
        wysokosc: pole.wysokosc,
        district: pole.district
    };
}

function przywrocMigawke(pole, migawka) {
    pole.teren = migawka.teren;
    pole.pokrycie = { ...migawka.pokrycie };
    pole.materialy = { ...migawka.materialy };
    pole.wysokosc = migawka.wysokosc;

    // Dzielnica z migawki mogła w międzyczasie zostać usunięta —
    // wtedy pole zostaje bez dzielnicy zamiast wskazywać na nieistniejące id.
    pole.district = dzielnicaPoId(migawka.district) ? migawka.district : null;
}

// Ustawia pokrycie; teren dominujący i wysokość wynikają z pokrycia.
function ustawPokrycie(pole, pokrycie) {
    pole.pokrycie = { ...pokrycie };
    pole.teren = dominujacyTeren(pokrycie).teren;
    pole.wysokosc = losujWysokosc(pole.teren);
}

function wykonajEdycje(indeksy, zmien) {
    // Losowe elementy edycji (wysokość, pokrycie domu) biorą liczby ze
    // strumienia EDYCJE, więc ta sama sekwencja edycji daje ten sam wynik,
    // a pogoda kolejnych dni się nie zmienia.
    const strumien = {
        ziarno: stan.losowanie.ziarno,
        strumien: STRUMIENIE.EDYCJE,
        licznik: stan.losowanie.licznikEdycji
    };

    const zmiany = zeStrumieniem(strumien, () => indeksy.map((index) => {
        const pole = stan.miasto[index];
        const przed = zrobMigawke(pole);

        zmien(pole);

        return { index, przed, po: zrobMigawke(pole) };
    }));

    stan.losowanie.licznikEdycji = strumien.licznik;

    stan.cofnij.push({ zmiany });

    while (stan.cofnij.length > CONFIG.MAKS_UNDO) {
        stan.cofnij.shift();
    }

    stan.ponow = [];
    odswiez();
}

function zmienTeren(indeksy, idTerenu) {
    if (!indeksy.length || !znajdzTeren(idTerenu)) {
        return false;
    }

    // Wysokość jest losowana na nowo — wcześniej zmiana terenu zostawiała
    // wysokość starego typu (wieżowiec o wysokości 3 m, brak cienia itd.).
    // Nowy teren = nowa zabudowa, więc też materiały standardowe.
    wykonajEdycje(indeksy, (pole) => {
        ustawPokrycie(pole, generujPokrycie(idTerenu));
        pole.materialy = standardoweMaterialy();
    });

    return true;
}

// Zwraca { ok: true } albo { ok: false, powod: "suma", suma }.
// Pokrycie obejmuje wszystkie typy z typyTerenu (wcześniej pomijano plac miejski).
function zastosujPokrycie(indeksy, pokrycie) {
    const czyste = {};
    let suma = 0;

    for (const teren of typyTerenu) {
        const procent = Number(pokrycie[teren.id]) || 0;

        if (procent < 0) {
            return { ok: false, powod: "suma", suma: zaokraglij(suma, 2) };
        }

        if (procent > 0) {
            czyste[teren.id] = procent;
            suma += procent;
        }
    }

    if (Math.abs(suma - 100) > 1e-6) {
        return { ok: false, powod: "suma", suma: zaokraglij(suma, 2) };
    }

    if (!indeksy.length) {
        return { ok: false, powod: "brakZaznaczenia" };
    }

    wykonajEdycje(indeksy, pole => ustawPokrycie(pole, czyste));

    return { ok: true };
}

// Zmienia materiał dachów i / albo nawierzchni pól (materialy.js).
// zmiana = { dach, nawierzchnia }; brak klucza = ten materiał bez zmian.
// Pola, które nie mają danej powierzchni (np. dachów w parku), są pomijane.
// Zwraca { ok: true, zmienione, pominiete } (liczby pól) albo
// { ok: false, powod: "material" | "brakZmiany" | "brakZaznaczenia" | "brakPowierzchni" }.
function zmienMaterialy(indeksy, zmiana) {
    if (!zmiana || typeof zmiana !== "object") {
        return { ok: false, powod: "material" };
    }

    const rodzaje = Object.keys(zmiana).filter(rodzaj => zmiana[rodzaj] !== undefined);

    if (!rodzaje.every(rodzaj => Object.hasOwn(MATERIALY, rodzaj) && znanyMaterial(rodzaj, zmiana[rodzaj]))) {
        return { ok: false, powod: "material" };
    }

    if (!rodzaje.length) {
        return { ok: false, powod: "brakZmiany" };
    }

    if (!indeksy.length) {
        return { ok: false, powod: "brakZaznaczenia" };
    }

    const dotyczy = (pole, rodzaj) => udzialPowierzchni(pole.pokrycie, rodzaj) > 0;
    const doZmiany = indeksy.filter(i => rodzaje.some(rodzaj => dotyczy(stan.miasto[i], rodzaj)));

    if (!doZmiany.length) {
        return { ok: false, powod: "brakPowierzchni" };
    }

    wykonajEdycje(doZmiany, (pole) => {
        for (const rodzaj of rodzaje) {
            if (dotyczy(pole, rodzaj)) {
                pole.materialy[rodzaj] = zmiana[rodzaj];
            }
        }
    });

    return { ok: true, zmienione: doZmiany.length, pominiete: indeksy.length - doZmiany.length };
}

// ---------------------------------------------------------------------
// Dzielnice
//
// Dzielnica to obiekt { id, typ, numer, nazwa, kolor } w stan.dzielnice,
// a pole wskazuje ją przez pole.district (id albo null). Dzięki temu można
// mieć kilka dzielnic tego samego typu (np. trzy mieszkaniowe) i liczyć
// statystyki każdej osobno. Typ na razie tylko opisuje dzielnicę.
//
// Tworzenie i usuwanie dzielnic NIE jest w stosie Cofnij (stos przechowuje
// tylko edycje pól). Przypisanie pól do dzielnicy jest edycją pola, więc
// Cofnij / Ponów działa. Id dzielnic nigdy się nie powtarzają, więc po
// usunięciu dzielnicy stare operacje w stosie nie podpną pól do innej.
// ---------------------------------------------------------------------

function dzielnicaPoId(id) {
    return stan.dzielnice.find(dzielnica => dzielnica.id === id) || null;
}

// Nazwa wpisana przez użytkownika (także z pliku): pojedyncze spacje,
// bez białych znaków na brzegach, ucięta do limitu. Do interfejsu trafia
// wyłącznie przez textContent / esc() — nie zakładamy, że jest bezpieczna.
function czystaNazwaDzielnicy(nazwa) {
    if (typeof nazwa !== "string") {
        return "";
    }

    return Array.from(nazwa.replace(/\s+/g, " ").trim())
        .slice(0, CONFIG.MAKS_DLUGOSC_NAZWY_DZIELNICY)
        .join("")
        .trim();
}

// Pierwszy kolor z palety nieużywany przez żadną dzielnicę; gdy paleta się
// skończy — kolory zaczynają się powtarzać (według id).
function wybierzKolorDzielnicy(uzyteKolory, id) {
    const uzyte = new Set(uzyteKolory.map(kolor => String(kolor).toLowerCase()));
    const wolny = PALETA_DZIELNIC.find(kolor => !uzyte.has(kolor));

    return wolny || PALETA_DZIELNIC[(id - 1) % PALETA_DZIELNIC.length];
}

// Numer w obrębie typu: największy istniejący + 1 (a nie liczba dzielnic),
// więc po usunięciu "Mieszkaniowa 2" nowa dzielnica nie dostanie numeru,
// który ma już inna.
function kolejnyNumerDzielnicy(dzielnice, typ) {
    return dzielnice
        .filter(dzielnica => dzielnica.typ === typ)
        .reduce((maks, dzielnica) => Math.max(maks, dzielnica.numer), 0) + 1;
}

// Zwraca nową dzielnicę albo null (nieznany typ).
function utworzDzielnice(typ, nazwa = "") {
    if (!typyDzielnic.includes(typ)) {
        return null;
    }

    const id = stan.nastepnyIdDzielnicy++;

    const dzielnica = {
        id,
        typ,
        numer: kolejnyNumerDzielnicy(stan.dzielnice, typ),
        nazwa: czystaNazwaDzielnicy(nazwa),
        kolor: wybierzKolorDzielnicy(stan.dzielnice.map(d => d.kolor), id)
    };

    stan.dzielnice.push(dzielnica);
    odswiezStatystykiDzielnic();

    return dzielnica;
}

// Pola usuniętej dzielnicy zostają bez dzielnicy (nie są usuwane).
// Zwraca liczbę uwolnionych pól albo -1, gdy dzielnica nie istnieje.
function usunDzielnice(id) {
    if (!dzielnicaPoId(id)) {
        return -1;
    }

    let uwolnione = 0;

    for (const pole of stan.miasto) {
        if (pole.district === id) {
            pole.district = null;
            uwolnione++;
        }
    }

    stan.dzielnice = stan.dzielnice.filter(dzielnica => dzielnica.id !== id);
    odswiezStatystykiDzielnic();

    return uwolnione;
}

// idDzielnicy === null odpina pola od dzielnic. Zwraca false, gdy nie ma
// czego zmieniać albo dzielnica nie istnieje.
function przypiszDzielnice(indeksy, idDzielnicy) {
    if (!indeksy.length) {
        return false;
    }

    if (idDzielnicy !== null && !dzielnicaPoId(idDzielnicy)) {
        return false;
    }

    wykonajEdycje(indeksy, (pole) => {
        pole.district = idDzielnicy;
    });

    return true;
}

function cofnij() {
    const operacja = stan.cofnij.pop();

    if (!operacja) {
        return false;
    }

    for (const zmiana of operacja.zmiany) {
        przywrocMigawke(stan.miasto[zmiana.index], zmiana.przed);
    }

    stan.ponow.push(operacja);
    odswiez();

    return true;
}

function ponow() {
    const operacja = stan.ponow.pop();

    if (!operacja) {
        return false;
    }

    for (const zmiana of operacja.zmiany) {
        przywrocMigawke(stan.miasto[zmiana.index], zmiana.po);
    }

    stan.cofnij.push(operacja);
    odswiez();

    return true;
}

// ---------------------------------------------------------------------
// Ręczna pogoda
//
// Ręcznie ustawiona pogoda jest zablokowana: obowiązuje w kolejnych turach,
// dopóki nie przywrócisz losowej. Przydaje się do analiz w stałych
// warunkach (np. bezchmurnie i bez wiatru przez cały okres). Zmiana pogody
// nie przesuwa temperatur — zmienia temperatury docelowe, a temperatury
// dochodzą do nich w kolejnych turach.
// ---------------------------------------------------------------------

// Zwraca false dla nieznanego klucza zachmurzenia lub wiatru.
function ustawKlimat(zachmurzenie, wiatr) {
    if (!(zachmurzenie in ZACHMURZENIE) || !(wiatr in WIATR)) {
        return false;
    }

    stan.klimat = { zachmurzenie, wiatr, reczny: true };
    odswiez();

    return true;
}

// Przywraca losową pogodę: od razu pogoda bieżącego dnia z ziarna.
function odblokujKlimat() {
    stan.klimat.reczny = false;
    losujKlimat();
    odswiez();
}
