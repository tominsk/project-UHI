// =====================================================================
// zaznaczanie.js — zaznaczanie pól na mapie
//
//   kliknięcie        dodaje pole do zaznaczenia albo je z niego usuwa
//   przeciągnięcie    to samo z całym prostokątem; o tym, czy dodaje, czy
//                     usuwa, decyduje pole, od którego się zaczęło
//   menu „Zaznacz”    dodaje wszystkie pola, jeden typ terenu albo dzielnicę
//   Esc, „Wyczyść”    pusty wybór
//
// Zaznaczenie (stan.zaznaczone) jest celem edycji, dzielnic i wariantów.
// =====================================================================

// Trwające przeciąganie: { poczatek, koniec, dodaje } (indeksy pól) albo null.
let przeciaganie = null;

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

function zmienZaznaczenie(pola, dodaje = true) {
    const zaznaczone = new Set(stan.zaznaczone);

    for (const index of pola) {
        if (dodaje) {
            zaznaczone.add(index);
        } else {
            zaznaczone.delete(index);
        }
    }

    stan.zaznaczone = [...zaznaczone];
    renderujZaznaczenie();
}

// Samo zaznaczenie nie zmienia wyników, więc wystarczy mapa i liczniki.
function renderujZaznaczenie() {
    renderujStatus();
    renderujMape();
}

// --- prostokąt ---

// Pole pod kursorem; poza planszą najbliższe pole przy jej krawędzi.
function poleWPunkcie(x, y) {
    const plansza = el.board.getBoundingClientRect();
    const styl = getComputedStyle(el.board);
    const numer = pozycja => Math.min(stan.rozmiar - 1, Math.max(0, Math.floor(pozycja / stan.rozmiarKomorki)));

    return numer(y - plansza.top - parseFloat(styl.paddingTop)) * stan.rozmiar +
        numer(x - plansza.left - parseFloat(styl.paddingLeft));
}

// Pola prostokąta, którego przeciwległe rogi to pola a i b.
function polaProstokata(a, b) {
    const n = stan.rozmiar;
    const [w1, w2] = [Math.floor(a / n), Math.floor(b / n)].sort((p, q) => p - q);
    const [k1, k2] = [a % n, b % n].sort((p, q) => p - q);
    const pola = [];

    for (let w = w1; w <= w2; w++) {
        for (let k = k1; k <= k2; k++) {
            pola.push(w * n + k);
        }
    }

    return pola;
}

function czyscProstokat() {
    el.board.querySelectorAll(".in-rectangle").forEach(k => k.classList.remove("in-rectangle"));
}

function przerwijPrzeciaganie() {
    przeciaganie = null;
    czyscProstokat();
}

function zacznijPrzeciaganie(zdarzenie) {
    const komorka = zdarzenie.target.closest(".cell");

    // Dotyk zostaje do przewijania mapy.
    if (!komorka || zdarzenie.button !== 0 || zdarzenie.pointerType === "touch") {
        return;
    }

    const index = Number(komorka.dataset.index);
    przeciaganie = { poczatek: index, koniec: index, dodaje: !stan.zaznaczone.includes(index) };
}

function przeciagnij(zdarzenie) {
    if (!przeciaganie) {
        return;
    }

    // Kursor poza widoczną częścią mapy przewija ją, a prostokąt kończy się
    // na jej krawędzi: nie zaznacza pól, których nie widać.
    const mapa = el.mapViewport.getBoundingClientRect();
    const x = Math.min(mapa.left + el.mapViewport.clientWidth - 1, Math.max(mapa.left, zdarzenie.clientX));
    const y = Math.min(mapa.top + el.mapViewport.clientHeight - 1, Math.max(mapa.top, zdarzenie.clientY));
    el.mapViewport.scrollBy(zdarzenie.clientX - x, zdarzenie.clientY - y);

    const index = poleWPunkcie(x, y);

    if (index === przeciaganie.koniec) {
        return;
    }

    przeciaganie.koniec = index;
    opuscPole();                         // dymek i sąsiedzi zasłanialiby prostokąt
    czyscProstokat();

    for (const pole of polaProstokata(przeciaganie.poczatek, index)) {
        el.board.children[pole].classList.add("in-rectangle");
    }
}

function zakonczPrzeciaganie() {
    if (!przeciaganie) {
        return;
    }

    const { poczatek, koniec, dodaje } = przeciaganie;
    przerwijPrzeciaganie();

    // Jedno pole to zwykłe kliknięcie (obsługa "click" w ui.js).
    if (poczatek !== koniec) {
        zmienZaznaczenie(polaProstokata(poczatek, koniec), dodaje);
    }
}

// --- menu „Zaznacz” ---

// Grupy, które mają na mapie choć jedno pole: { opis, pola } albo { naglowek }.
function grupyPol() {
    const pola = warunek => stan.miasto.flatMap((pole, index) => warunek(pole) ? [index] : []);
    const niepuste = grupy => grupy.filter(grupa => grupa.pola.length);

    const tereny = niepuste(typyTerenu.map(teren => ({
        opis: nazwaTerenu(teren), pola: pola(pole => pole.teren.id === teren.id)
    })));
    const dzielnice = niepuste(stan.dzielnice.map(dzielnica => ({
        opis: etykietaDzielnicy(dzielnica), pola: pola(pole => pole.district === dzielnica.id)
    })));

    return [
        { opis: t("selectAll"), pola: pola(() => true) },
        { naglowek: t("terrainType") },
        ...tereny,
        ...(dzielnice.length ? [
            { naglowek: t("district") },
            ...dzielnice,
            ...niepuste([{ opis: t("unassignedFields"), pola: pola(pole => pole.district === null) }])
        ] : [])
    ];
}

function renderujMenuZaznaczania() {
    el.selectGroups.replaceChildren(...grupyPol().map((grupa) => {
        if (grupa.naglowek) {
            return nowyWezel("p", "", grupa.naglowek);
        }

        const przycisk = nowyWezel("button", "", `${grupa.opis} (${grupa.pola.length})`);
        przycisk.type = "button";
        przycisk.addEventListener("click", () => zmienZaznaczenie(grupa.pola));
        return przycisk;
    }));
}

function podlaczZdarzeniaZaznaczania() {
    el.board.addEventListener("pointerdown", zacznijPrzeciaganie);
    // Na całym oknie: przycisk można puścić poza planszą.
    window.addEventListener("pointermove", przeciagnij);
    window.addEventListener("pointerup", zakonczPrzeciaganie);
    window.addEventListener("pointercancel", przerwijPrzeciaganie);

    el.clearSelection.addEventListener("click", () => {
        wyczyscZaznaczenie();
        renderujZaznaczenie();
    });

    // Lista powstaje przy otwarciu, więc liczby pól są zawsze aktualne.
    el.selectMenu.addEventListener("toggle", () => {
        if (el.selectMenu.open) {
            renderujMenuZaznaczania();
        }
    });

    document.addEventListener("click", (zdarzenie) => {
        if (!el.selectMenu.contains(zdarzenie.target)) {
            el.selectMenu.open = false;
        }
    });

    document.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key !== "Escape") {
            return;
        }

        if (przeciaganie) {
            przerwijPrzeciaganie();
        } else if (el.selectMenu.open) {
            el.selectMenu.open = false;
            el.selectMenu.querySelector("summary").focus();
        } else if (stan.zaznaczone.length && !zdarzenie.target.closest("input, select, .menu, dialog")) {
            wyczyscZaznaczenie();
            renderujZaznaczenie();
        }
    });
}
