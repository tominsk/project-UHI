// =====================================================================
// skroty.js — skróty klawiszowe
//
//   Ctrl+Z              cofnij
//   Ctrl+Y, Ctrl+Shift+Z  ponów
//   Ctrl+S              zapisz miasto
//   N albo spacja       następna tura
//   P                   przypnij albo odepnij pole z zakładki „Pole”
//   1, 2, 3             widok: tereny, temperatura, dzielnice
//   Esc                 wyczyść zaznaczenie (zaznaczanie.js)
//
// W polach formularza klawisze działają jak zwykle (poza Ctrl+S), a spacja
// na przycisku naciska ten przycisk.
// =====================================================================

const SKROTY_CTRL = { z: "undoButton", y: "redoButton", s: "saveButton" };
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

        zdarzenie.preventDefault();      // Ctrl+S: bez zapisywania strony przez przeglądarkę

        if (!zdarzenie.repeat && !stronaZajeta()) {
            el[przycisk].click();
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
    } else if (klawisz === "p" && !zdarzenie.repeat) {
        przelaczPrzypiecie();
    } else if (klawisz in SKROTY_WIDOKOW) {
        ustawWidok(SKROTY_WIDOKOW[klawisz]);
    }
}

function podlaczSkroty() {
    document.addEventListener("keydown", obsluzSkrot);
}
