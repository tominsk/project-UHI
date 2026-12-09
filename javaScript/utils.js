// =====================================================================
// utils.js — małe, czyste funkcje pomocnicze (bez DOM i bez stanu)
// =====================================================================

// ---------------------------------------------------------------------
// Losowanie z ziarnem (powtarzalne symulacje)
//
// Model nie używa Math.random. Każda losowa liczba pochodzi z jednego
// z "strumieni" i jest wyliczana z trzech liczb: ziarna symulacji, numeru
// strumienia i licznika (generator licznikowy: liczba = hash(ziarno,
// strumień, licznik)). Dzięki temu:
//   - to samo ziarno daje zawsze to samo miasto i tę samą pogodę,
//   - strumienie są od siebie niezależne: edycja pól nie zmienia pogody
//     kolejnych dni (ważne przy porównaniu scenariuszy A/B),
//   - stan generatora to zwykłe liczby, które łatwo zapisać do pliku.
//
// Funkcja mieszaj32 to hash "lowbias32" (C. Wellons, hash-prospector):
// szybki, dobrze mieszający bity i łatwy do przeniesienia do innego języka.
// ---------------------------------------------------------------------

const STRUMIENIE = {
    MIASTO: 1,       // generowanie miasta
    POGODA: 2,       // pogoda kolejnych dni (licznik wynika z numeru tury)
    EDYCJE: 3,       // losowe elementy edycji (wysokość, pokrycie domów)
    WCZYTANIE: 4,    // uzupełnianie brakujących danych przy wczytaniu pliku
    ANOMALIE: 5      // losowe fale upałów i mrozów (licznik wynika z roku)
};

const MAKS_ZIARNO = 4294967295;   // 2^32 - 1

function mieszaj32(x) {
    x = x >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
    return (x ^ (x >>> 16)) >>> 0;
}

// Liczba z przedziału [0, 1) dla (ziarno, strumień, licznik).
function losowaZ(ziarno, strumien, licznik) {
    const h = mieszaj32((mieszaj32(mieszaj32(ziarno) ^ strumien) + licznik) >>> 0);
    return h / 4294967296;
}

function poprawneZiarno(ziarno) {
    return Number.isInteger(ziarno) && ziarno >= 0 && ziarno <= MAKS_ZIARNO;
}

// Nowe ziarno, gdy użytkownik nie podał własnego. To jedyne miejsce
// (poza rzutem kostką), gdzie wolno użyć losowości systemowej.
function noweZiarno() {
    return Math.floor(Math.random() * (MAKS_ZIARNO + 1));
}

// Aktywny strumień: { ziarno, strumien, licznik }. Ustawia go tylko
// zeStrumieniem(), więc każde losowanie w modelu ma jawne źródło.
let aktywnyStrumien = null;

// Wykonuje funkcję z podanym strumieniem i zwraca jej wynik.
// Licznik strumienia jest zwiększany przy każdym losowaniu, więc po
// powrocie strumien.licznik mówi, ile liczb zużyto.
function zeStrumieniem(strumien, funkcja) {
    const poprzedni = aktywnyStrumien;
    aktywnyStrumien = strumien;

    try {
        return funkcja();
    } finally {
        aktywnyStrumien = poprzedni;
    }
}

// Liczba z przedziału [0, 1) z aktywnego strumienia. Bez strumienia
// (np. rzut kostką w interfejsie, który nie należy do modelu) — Math.random.
function losowa() {
    const s = aktywnyStrumien;

    if (!s) {
        return Math.random();
    }

    return losowaZ(s.ziarno, s.strumien, s.licznik++);
}

function losowaCalkowita(min, max) {
    return Math.floor(losowa() * (max - min + 1)) + min;
}

function rzutKostka(sciany = CONFIG.KOSTKA) {
    return losowaCalkowita(1, sciany);
}

// Losowanie klucza z tabeli { klucz: { waga: n, ... } }.
// Prawdopodobieństwo jest proporcjonalne do wagi.
function losujKlucz(tabela) {
    const klucze = Object.keys(tabela);
    const suma = klucze.reduce((s, k) => s + tabela[k].waga, 0);
    let los = losowa() * suma;

    for (const klucz of klucze) {
        los -= tabela[klucz].waga;
        if (los < 0) {
            return klucz;
        }
    }

    return klucze[klucze.length - 1];
}

// ---------------------------------------------------------------------
// Daty (kalendarz symulacji). Wszystko w UTC, żeby czas letni i strefa
// czasowa komputera nie przesuwały dni.
// ---------------------------------------------------------------------

const MS_DZIEN = 86400000;

// "2026-06-01" -> true; "2026-02-30", "1.06.2026" -> false
function poprawnaData(tekst) {
    if (typeof tekst !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(tekst)) {
        return false;
    }

    const d = new Date(tekst + "T00:00:00Z");

    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === tekst;
}

function dataDoMs(tekst) {
    return Date.parse(tekst + "T00:00:00Z");
}

function msDoDaty(ms) {
    return new Date(ms).toISOString().slice(0, 10);
}

// Data do wyświetlenia: "2026-06-01" -> "1.06.2026" (pl) albo bez zmian (en).
function fmtData(tekst, jezyk = "pl") {
    if (jezyk !== "pl") {
        return tekst;
    }

    const [r, m, d] = tekst.split("-");
    return `${Number(d)}.${m}.${r}`;
}

function zaokraglij(liczba, miejsca = 1) {
    const mnoznik = 10 ** miejsca;
    return Math.round(liczba * mnoznik) / mnoznik;
}

// Do wyświetlania: 27.2000000004 -> "27.2"
function fmt(liczba, miejsca = 1) {
    return zaokraglij(liczba, miejsca).toFixed(miejsca);
}

// Ze znakiem: 2 -> "+2.0", -1.25 -> "-1.3"
function fmtZnak(liczba, miejsca = 1) {
    const z = zaokraglij(liczba, miejsca);
    return (z >= 0 ? "+" : "") + z.toFixed(miejsca);
}

// Modyfikator z tabel konfiguracji: 2 -> "+2", 0 -> "0", -2 -> "-2", 0.5 -> "+0.5"
function fmtMod(liczba) {
    if (liczba === 0) {
        return "0";
    }

    const tekst = Number.isInteger(liczba) ? String(liczba) : fmt(liczba);

    return (liczba > 0 ? "+" : "") + tekst;
}

// Ucieczka znaków HTML dla tekstu wpisanego przez użytkownika (nazwy dzielnic —
// także te z wczytanego pliku), który trafia do innerHTML.
function esc(tekst) {
    return String(tekst)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Tasowanie Fishera–Yatesa: zwraca nową tablicę w losowej kolejności
// (każda kolejność jest tak samo prawdopodobna). Oryginał nie jest zmieniany.
function potasuj(tablica) {
    const wynik = [...tablica];

    for (let i = wynik.length - 1; i > 0; i--) {
        const j = losowaCalkowita(0, i);
        [wynik[i], wynik[j]] = [wynik[j], wynik[i]];
    }

    return wynik;
}
