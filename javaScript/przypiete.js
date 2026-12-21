// =====================================================================
// przypiete.js — przypięte pola: szybki powrót do ważnych miejsc na mapie
//
// Pole przypina się w zakładce „Pole” (albo klawiszem P), z własną nazwą albo
// bez. Na mapie ma pinezkę, a menu „Przypięte” nad mapą pokazuje listę;
// kliknięcie pozycji przewija mapę do pola i otwiera je w zakładce „Pole”.
//
// Model o przypięciach nie wie. Strona dopisuje je do zapisu miasta (plik
// i autozapis) jako "przypiete": [{ index, nazwa }]; model pomija ten klucz.
// =====================================================================

const MAKS_NAZWA_PRZYPIECIA = 40;

const przypiecie = index => stan.przypiete.find(p => p.index === index);
const nazwaPrzypiecia = p => p.nazwa || t("fieldNumber", { n: p.index });

// --- zapis i odczyt ---

// Dane strony dopisywane do zapisu miasta: przypięcia i drogi (drogi.js).
const zDanymiStrony = dane => ({
    ...dane,
    przypiete: stan.przypiete.map(({ index, nazwa }) => ({ index, nazwa })),
    drogi: stan.drogi
});

// Plik mógł być zmieniony ręcznie: złe i powtórzone wpisy są pomijane.
function odczytajPrzypiete(dane) {
    const wynik = new Map();

    for (const p of Array.isArray(dane.przypiete) ? dane.przypiete : []) {
        if (Number.isInteger(p?.index) && p.index >= 0 && p.index < stan.miasto.length) {
            const nazwa = typeof p.nazwa === "string" ? p.nazwa.trim().slice(0, MAKS_NAZWA_PRZYPIECIA) : "";
            wynik.set(p.index, { index: p.index, nazwa });
        }
    }

    return [...wynik.values()];
}

// --- zmiany ---

function poZmianiePrzypiec() {
    zaplanujAutozapis();
    renderujPrzypiete();
    renderujMape();
    renderujPorownanie();
}

function odepnijPole(index) {
    stan.przypiete = stan.przypiete.filter(p => p.index !== index);
    poZmianiePrzypiec();
}

function przelaczPrzypiecie() {
    const index = stan.aktywnePole;

    if (index === null) {
        pokazKomunikat(t("noFieldSelected"));
    } else if (przypiecie(index)) {
        odepnijPole(index);
    } else {
        stan.przypiete.push({ index, nazwa: el.fieldPinName.value.trim() });
        poZmianiePrzypiec();
    }
}

function zmienNazwePrzypiecia() {
    const przypiete = przypiecie(stan.aktywnePole);

    if (przypiete) {
        przypiete.nazwa = el.fieldPinName.value.trim();
        poZmianiePrzypiec();
    }
}

// --- przejście do pola ---

function pokazPole(index) {
    stan.aktywnePole = index;
    stan.panel = "field";
    wypelnijFormularzPokrycia();
    renderujWszystko();

    const komorka = el.board.children[index];
    const pole = komorka.getBoundingClientRect();
    const mapa = el.mapViewport.getBoundingClientRect();

    el.mapViewport.scrollBy(
        pole.left + pole.width / 2 - mapa.left - el.mapViewport.clientWidth / 2,
        pole.top + pole.height / 2 - mapa.top - el.mapViewport.clientHeight / 2
    );

    // Pulsujący obrys; ponowne kliknięcie zaczyna go od nowa.
    el.board.querySelector(".found")?.classList.remove("found");
    void komorka.offsetWidth;
    komorka.classList.add("found");
    komorka.addEventListener("animationend", () => komorka.classList.remove("found"), { once: true });
}

// --- widok ---

let wypelnionePrzypiecie = "";      // pole i jego przypięcie, dla których wpisano nazwę

function renderujPrzypiete() {
    const index = stan.aktywnePole;
    const przypiete = przypiecie(index);
    const klucz = JSON.stringify([index, przypiete]);

    el.fieldPin.hidden = index === null;
    el.fieldPinName.placeholder = t("pinNamePlaceholder");
    el.fieldPinToggle.textContent = t(przypiete ? "pinRemove" : "pinAdd");

    // Tylko po zmianie pola: następna tura nie kasuje wpisywanej nazwy.
    if (klucz !== wypelnionePrzypiecie) {
        wypelnionePrzypiecie = klucz;
        el.fieldPinName.value = przypiete?.nazwa ?? "";
    }

    el.pinSummary.textContent = t("pinMenu", { n: stan.przypiete.length });
    renderujListePrzypietych();
}

function renderujListePrzypietych() {
    if (!stan.przypiete.length) {
        el.pinList.replaceChildren(nowyWezel("p", "", t("pinEmpty")));
        return;
    }

    el.pinList.replaceChildren(...stan.przypiete.map((p) => {
        const pole = stan.miasto[p.index];
        const wiersz = nowyWezel("div", "pin-item");
        const przejdz = nowyWezel("button", "pin-go");
        const odepnij = nowyWezel("button", "", "✕");

        przejdz.type = odepnij.type = "button";
        przejdz.append(
            nowyWezel("strong", "", nazwaPrzypiecia(p)),
            nowyWezel("span", "", `${pole.teren.ikona} ${nazwaTerenu(pole.teren)} · ${fmt(temperaturaPola(pole))}°C`)
        );
        przejdz.addEventListener("click", () => {
            el.pinMenu.open = false;
            pokazPole(p.index);
        });

        odepnij.title = t("pinRemove");
        odepnij.setAttribute("aria-label", `${t("pinRemove")}: ${nazwaPrzypiecia(p)}`);
        odepnij.addEventListener("click", (zdarzenie) => {
            zdarzenie.stopPropagation();         // przycisk znika, a menu ma zostać otwarte
            odepnijPole(p.index);
        });

        wiersz.append(przejdz, odepnij);
        return wiersz;
    }));
}

// --- zdarzenia (wołane z podlaczZdarzenia w ui.js) ---

function podlaczZdarzeniaPrzypietych() {
    el.fieldPinName.maxLength = MAKS_NAZWA_PRZYPIECIA;
    el.fieldPinName.addEventListener("change", zmienNazwePrzypiecia);
    el.fieldPinName.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter" && !przypiecie(stan.aktywnePole)) {
            przelaczPrzypiecie();
        }
    });
    el.fieldPinToggle.addEventListener("click", przelaczPrzypiecie);

    document.addEventListener("click", (zdarzenie) => {
        if (!el.pinMenu.contains(zdarzenie.target)) {
            el.pinMenu.open = false;
        }
    });

    // Lista rozwija się w prawo, a gdy tam brakuje miejsca — w lewo.
    // Pasek nad mapą zawija się w wąskim oknie, więc strona zależy od szerokości.
    el.pinMenu.addEventListener("toggle", () => {
        const mapa = el.mapViewport.parentElement.getBoundingClientRect();
        const wPrawo = el.pinMenu.getBoundingClientRect().left + el.pinList.offsetWidth <= mapa.right;

        el.pinList.style.left = wPrawo ? "0" : "auto";
        el.pinList.style.right = wPrawo ? "auto" : "0";
    });

    el.pinMenu.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Escape") {
            el.pinMenu.open = false;
            el.pinSummary.focus();
        }
    });
}
