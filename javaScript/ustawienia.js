// =====================================================================
// ustawienia.js — ustawienia strony pamiętane w przeglądarce
//
// Język, widok mapy, zakładki, zwinięte panele, dopasowanie mapy, wykresy i liczba tur wracają po odświeżeniu
// strony (localStorage). Samo miasto zapisuje autozapis.js.
// =====================================================================

const KLUCZ_USTAWIEN = "symulator-uhi-ustawienia";

// Pole obiektu stan -> czy wczytana wartość jest dozwolona. Zapis mógł
// powstać w innej wersji programu, więc złe wartości są pomijane.
const ZAPAMIETANE_USTAWIENIA = {
    lang: v => v === "pl" || v === "en",
    widok: v => ["terrain", "temperature", "districts"].includes(v),
    poraDoby: v => el.przyciskiPory.some(p => p.dataset.pora === v),
    panel: v => el.zakladki.some(p => p.dataset.panel === v),
    panelLewy: v => el.zakladkiLewe.some(p => p.dataset.leftPanel === v),
    lewyZwiniety: v => typeof v === "boolean",
    prawyZwiniety: v => typeof v === "boolean",
    legendaWidoczna: v => typeof v === "boolean",
    dopasowanie: v => ["szerokosc", "calosc"].includes(v),
    wykresyNalozone: v => typeof v === "boolean",
    wykresyWidoczne: v => Array.isArray(v) && v.every(id => SERIE_MIASTA.some(s => s.id === id)),
    porownanieDelta: v => typeof v === "boolean",
    skladnikiPola: v => typeof v === "boolean",
    drogiWidoczne: v => typeof v === "boolean",
    menuPrzyStarcie: v => typeof v === "boolean",
    liczbaTur: v => Number.isInteger(v) && v >= 1 && v <= CONFIG.MAKS_LICZBA_TUR
};

let ostatnieUstawienia = "";

function wczytajUstawienia() {
    let zapisane;

    try {
        zapisane = JSON.parse(localStorage.getItem(KLUCZ_USTAWIEN)) ?? {};
    } catch (blad) {
        return;                          // brak dostępu albo uszkodzony zapis: ustawienia domyślne
    }

    for (const [nazwa, dozwolona] of Object.entries(ZAPAMIETANE_USTAWIENIA)) {
        if (dozwolona(zapisane[nazwa])) {
            stan[nazwa] = zapisane[nazwa];
        }
    }
}

function zapiszUstawienia() {
    const tekst = JSON.stringify(Object.fromEntries(
        Object.keys(ZAPAMIETANE_USTAWIENIA).map(nazwa => [nazwa, stan[nazwa]])
    ));

    if (tekst === ostatnieUstawienia) {
        return;
    }

    ostatnieUstawienia = tekst;

    try {
        localStorage.setItem(KLUCZ_USTAWIEN, tekst);
    } catch (blad) {
        // Bez miejsca albo dostępu strona działa dalej, tylko nie pamięta ustawień.
    }
}

// Ustawienia zmienia wiele przycisków, więc zamiast zapisu w każdym z nich
// sprawdzamy je po każdym kliknięciu, zmianie pola i klawiszu.
function podlaczUstawienia() {
    for (const zdarzenie of ["click", "change", "keyup"]) {
        document.addEventListener(zdarzenie, zapiszUstawienia);
    }

    window.addEventListener("pagehide", zapiszUstawienia);
}
