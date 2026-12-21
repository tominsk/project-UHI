// =====================================================================
// autozapis.js — ochrona przed utratą pracy
//
// Po każdej zmianie miasta strona zapisuje je w przeglądarce (IndexedDB:
// zapis dużej mapy nie mieści się w localStorage). Każda karta ma własny
// zapis pod kluczem SESJA. Po odświeżeniu strony albo ponownym uruchomieniu
// programu pasek u góry proponuje przywrócenie ostatniego z nich.
//
// Zapis zawiera to samo, co plik z przycisku „Zapisz”, oraz obszar i listę
// wariantów. Historia Cofnij nie jest zapisywana.
//
// Dopóki ostatnia zmiana nie jest zapisana, zamknięcie karty wymaga potwierdzenia.
// =====================================================================

const AUTOZAPIS = {
    baza: "symulator-uhi",
    magazyn: "autozapis",
    opoznienie: 1000,        // ms: seria szybkich zmian to jeden zapis
    maksZapisow: 5           // starsze są usuwane
};

let autozapisWlaczony = false;       // dopiero po starcie: samo otwarcie strony nic nie zapisuje
let numerZmiany = 0;                  // rośnie z każdą zmianą
let zapisanaZmiana = 0;              // ostatnia zmiana, która jest już w zapisie
let licznikAutozapisu = null;
let bladAutozapisuPokazany = false;
let propozycja = null;               // zapis pokazywany na pasku

// Karta trzyma blokadę ze swoim identyfikatorem, dopóki jest otwarta. Dzięki
// temu inna karta nie proponuje jej zapisu jako porzuconego.
navigator.locks?.request("uhi-" + SESJA, () => new Promise(() => {}));

// --- baza w przeglądarce ---

let otwartaBaza = null;

function otworzBaze() {
    otwartaBaza ??= new Promise((gotowe, blad) => {
        const zadanie = indexedDB.open(AUTOZAPIS.baza, 1);
        zadanie.onupgradeneeded = () => zadanie.result.createObjectStore(AUTOZAPIS.magazyn, { keyPath: "id" });
        zadanie.onsuccess = () => gotowe(zadanie.result);
        zadanie.onerror = () => blad(zadanie.error);
    });

    return otwartaBaza;
}

// Jedna operacja na magazynie; wynik dopiero po zatwierdzeniu transakcji.
async function wBazie(tryb, operacja) {
    const baza = await otworzBaze();

    return new Promise((gotowe, blad) => {
        const transakcja = baza.transaction(AUTOZAPIS.magazyn, tryb);
        const zadanie = operacja(transakcja.objectStore(AUTOZAPIS.magazyn));
        transakcja.oncomplete = () => gotowe(zadanie.result);
        transakcja.onerror = transakcja.onabort = () => blad(transakcja.error);
    });
}

const usunAutozapis = id => wBazie("readwrite", magazyn => magazyn.delete(id));

// Zapisy kart, które są już zamknięte, od najnowszego.
async function porzuconeZapisy() {
    const zapisy = await wBazie("readonly", magazyn => magazyn.getAll());
    const blokady = new Set((await navigator.locks?.query())?.held.map(b => b.name));

    return zapisy
        .filter(zapis => zapis.id !== SESJA && !blokady.has("uhi-" + zapis.id))
        .sort((a, b) => b.czas - a.czas);
}

// --- zapisywanie ---

// Wołane po każdej zmianie miasta (api.js) oraz obszaru i listy wariantów (warianty.js).
function zaplanujAutozapis() {
    if (!autozapisWlaczony) {
        return;
    }

    numerZmiany++;
    licznikAutozapisu ??= setTimeout(autozapisz, AUTOZAPIS.opoznienie);
}

// Zwraca true, gdy zapis się udał.
async function autozapisz() {
    const numer = numerZmiany;           // późniejsza zmiana zaplanuje własny zapis
    licznikAutozapisu = null;

    try {
        const wynik = await zapytaj("zapisz", { pola: stan.przypiete.map(p => p.index) });

        if (!wynik.ok) {
            return false;                // komunikat pokazał już api.js
        }

        await wBazie("readwrite", magazyn => magazyn.put({
            id: SESJA,
            czas: Date.now(),
            tura: wynik.dane.tura,
            rozmiar: stan.rozmiar,
            nazwaMiasta: stan.nazwaMiasta,
            dane: zDanymiStrony(wynik.dane),
            obszarBadany: stan.obszarBadany,
            warianty: stan.warianty
        }));

        zapisanaZmiana = Math.max(zapisanaZmiana, numer);
        bladAutozapisuPokazany = false;

        for (const zapis of (await porzuconeZapisy()).slice(AUTOZAPIS.maksZapisow - 1)) {
            await usunAutozapis(zapis.id);
        }

        return true;
    } catch (blad) {
        if (!bladAutozapisuPokazany) {   // raz, a nie po każdym kliknięciu
            bladAutozapisuPokazany = true;
            pokazKomunikat(t("autosaveError"), "error");
        }

        return false;
    }
}

// --- przywracanie ---

async function zaproponujPrzywrocenie() {
    try {
        propozycja = (await porzuconeZapisy())[0] ?? null;
    } catch (blad) {
        propozycja = null;               // bez bazy nie ma czego przywracać
    }

    renderujPasekPrzywracania();
}

function opisPropozycji() {
    return t("restoreInfo", {
        czas: new Date(propozycja.czas).toLocaleString(stan.lang === "pl" ? "pl-PL" : "en-GB",
            { dateStyle: "short", timeStyle: "short" }),
        n: propozycja.rozmiar,
        tura: propozycja.tura
    });
}

function renderujPasekPrzywracania() {
    el.restoreBar.hidden = !propozycja;

    if (propozycja) {
        el.restoreInfo.textContent = opisPropozycji();
    }

    renderujMenu();                      // menu.js: „Kontynuuj ostatnią pracę”
}

async function przywrocSesje() {
    const zapis = propozycja;

    if ((jestCoStracic() || stan.warianty.length) && !window.confirm(t("confirmRestore"))) {
        return;
    }

    if (!(await wczytajZapis(zapis.dane))) {
        return;                          // zapis zostaje, komunikat już jest
    }

    stan.obszarBadany = zapis.obszarBadany;
    stan.warianty = zapis.warianty;
    stan.nazwaMiasta = zapis.nazwaMiasta ?? null;
    renderujWszystko();

    // Od teraz to praca tej karty; stary zapis znika dopiero, gdy jest nowy.
    clearTimeout(licznikAutozapisu);

    if (await autozapisz()) {
        await usunAutozapis(zapis.id);
    }

    propozycja = null;
    renderujPasekPrzywracania();
}

async function odrzucPropozycje() {
    if (!window.confirm(t("confirmDiscard"))) {
        return;
    }

    await usunAutozapis(propozycja.id);
    await zaproponujPrzywrocenie();      // starszy zapis, jeśli jest
}

function podlaczAutozapis() {
    el.restoreButton.addEventListener("click", przywrocSesje);
    el.discardButton.addEventListener("click", odrzucPropozycje);

    window.addEventListener("beforeunload", (zdarzenie) => {
        if (numerZmiany > zapisanaZmiana) {
            zdarzenie.preventDefault();
        }
    });
}

// Koniec startu strony (main.js). Obietnica spełnia się, gdy wiadomo, czy jest co przywrócić.
function wlaczAutozapis() {
    autozapisWlaczony = true;
    return zaproponujPrzywrocenie();
}
