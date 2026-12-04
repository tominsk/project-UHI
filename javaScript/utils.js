// =====================================================================
// utils.js — małe, czyste funkcje pomocnicze (bez DOM i bez stanu)
// =====================================================================

function losowaCalkowita(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function rzutKostka(sciany = CONFIG.KOSTKA) {
    return losowaCalkowita(1, sciany);
}

// Losowanie klucza z tabeli { klucz: { waga: n, ... } }.
// Prawdopodobieństwo jest proporcjonalne do wagi.
function losujKlucz(tabela) {
    const klucze = Object.keys(tabela);
    const suma = klucze.reduce((s, k) => s + tabela[k].waga, 0);
    let los = Math.random() * suma;

    for (const klucz of klucze) {
        los -= tabela[klucz].waga;
        if (los < 0) {
            return klucz;
        }
    }

    return klucze[klucze.length - 1];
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
