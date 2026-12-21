// =====================================================================
// skroty.js — skróty klawiszowe
//
//   Ctrl+Z              cofnij
//   Ctrl+Y, Ctrl+Shift+Z  ponów
//   Ctrl+S              zapisz miasto
//   Ctrl+C, Ctrl+V      kopiuj pole z zakładki „Pole”, wklej do zaznaczonych
//   N albo spacja       następna tura
//   P                   przypnij albo odepnij pole z zakładki „Pole”
//   1, 2, 3             widok: tereny, temperatura, dzielnice
//   [, ]                zwiń albo rozwiń lewy, prawy panel
//   L                   pokaż albo ukryj legendę mapy
//   ?                   okienko z tą listą
//   Esc                 wyczyść zaznaczenie (zaznaczanie.js)
//
// W polach formularza klawisze działają jak zwykle (poza Ctrl+S), a spacja
// na przycisku naciska ten przycisk. Gdy na stronie jest zaznaczony tekst,
// Ctrl+C kopiuje tekst. Nowy skrót dopisz też do POMOC (niżej).
// =====================================================================

const SKROTY_CTRL = { z: "undoButton", y: "redoButton", s: "saveButton", c: "fieldCopy", v: "pasteButton" };
const SKROTY_PANELI = { "[": "lewyZwiniety", "]": "prawyZwiniety" };
const SKROTY_WIDOKOW = { 1: "terrain", 2: "temperature", 3: "districts" };

// Okienko albo trwająca symulacja: mapy nie można teraz zmieniać.
function stronaZajeta() {
    return document.body.inert || document.querySelector("dialog[open], .simulation-overlay") !== null;
}

function obsluzSkrot(zdarzenie) {
    const klawisz = zdarzenie.key.toLowerCase();
    const ctrl = zdarzenie.ctrlKey || zdarzenie.metaKey;
    const wPolu = zdarzenie.target.closest("input:not([type=checkbox]), select, textarea") !== null;

    if (zdarzenie.altKey) {
        return;                          // AltGr+Z to polska litera „ż”
    }

    if (ctrl) {
        const przycisk = klawisz === "z" && zdarzenie.shiftKey ? "redoButton" : SKROTY_CTRL[klawisz];

        if (!przycisk || (wPolu && klawisz !== "s")) {
            return;
        }

        if (klawisz === "c" && String(window.getSelection())) {
            return;
        }

        zdarzenie.preventDefault();      // Ctrl+S: bez zapisywania strony przez przeglądarkę

        if (!zdarzenie.repeat && !stronaZajeta()) {
            // Wyłączony przycisk „Wklej” milczy, a skrót mówi, czego brakuje.
            if (klawisz === "v") {
                wklejPole();
            } else {
                el[przycisk].click();
            }
        }

        return;
    }

    if (wPolu || stronaZajeta()) {
        return;
    }

    if (klawisz === "n" || (klawisz === " " && !zdarzenie.target.closest("button, summary, input"))) {
        zdarzenie.preventDefault();      // spacja nie przewija strony

        if (!zdarzenie.repeat) {         // przytrzymany klawisz to jedna tura
            el.nextTurnButton.click();
        }
    } else if (klawisz === "?") {
        otworzPomoc();
    } else if (klawisz === "p" && !zdarzenie.repeat) {
        przelaczPrzypiecie();
    } else if (klawisz in SKROTY_PANELI && !zdarzenie.repeat) {
        przelaczPanel(SKROTY_PANELI[klawisz]);
    } else if (klawisz === "l" && !zdarzenie.repeat) {
        przelaczLegende();
    } else if (klawisz in SKROTY_WIDOKOW) {
        ustawWidok(SKROTY_WIDOKOW[klawisz]);
    }
}

// --- okienko „?” ---

const POMOC = [                          // [klawisze albo mysz, klucz opisu]
    ["Ctrl+Z", "undoTitle"], ["Ctrl+Y", "redoTitle"], ["Ctrl+S", "saveTitle"],
    ["Ctrl+C", "fieldCopyTitle"], ["Ctrl+V", "pasteButtonTitle"],
    ["N / helpSpace", "nextTurnTitle"], ["P", "pinToggleTitle"],
    ["1", "viewTerrain"], ["2", "viewTemperature"], ["3", "viewDistricts"],
    ["[", "leftPanelToggle"], ["]", "rightPanelToggle"], ["L", "legendToggleTitle"],
    ["Esc", "clearSelectionTitle"], ["?", "helpTitle"],
    ["helpLeft", "helpLeftText"], ["helpRight", "helpRightText"], ["helpWheel", "helpWheelText"], ["helpFile", "helpFileText"]
];

function otworzPomoc() {
    // Opisy pochodzą z podpowiedzi przycisków, bez skrótu w nawiasie na końcu.
    el.helpList.replaceChildren(...POMOC.flatMap(([klawisze, opis]) => [
        nowyWezel("dt", "", klawisze.replace(/help\w+/, klucz => t(klucz))),
        nowyWezel("dd", "", bezEmoji(t(opis)).replace(/ \([^()]*\)$/, ""))
    ]));
    el.helpDialog.showModal();
}

function podlaczSkroty() {
    el.helpButton.addEventListener("click", otworzPomoc);
    document.addEventListener("keydown", obsluzSkrot);
}
