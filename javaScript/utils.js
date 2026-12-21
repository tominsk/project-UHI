// =====================================================================
// utils.js — małe, czyste funkcje pomocnicze (bez DOM i bez stanu)
// =====================================================================

// Rzut kostką w interfejsie — nie ma wpływu na model (losowanie modelu: uhi/losowanie.py).
function rzutKostka(sciany = CONFIG.KOSTKA) {
    return Math.floor(Math.random() * sciany) + 1;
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

// "☀️ Dzień" -> "Dzień"
function bezEmoji(tekst) {
    return tekst.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/ +/g, " ").trim();
}
