// =====================================================================
// schowek.js — kopiowanie właściwości pola i wklejanie ich do zaznaczonych
//
// Kopiuje się pole z zakładki „Pole” (przycisk albo Ctrl+C), a wkleja do
// wszystkich zaznaczonych (zakładka „Edycja” albo Ctrl+V): pokrycie, trzy
// materiały i wysokość. Dzielnica pól się nie zmienia.
// =====================================================================

// { pokrycie, materialy, wysokosc } w chwili kopiowania albo null. Późniejsza
// zmiana pola nie zmienia schowka, a nowe miasto go nie czyści.
let skopiowanePole = null;

function kopiujPole() {
    if (stan.aktywnePole === null) {
        pokazKomunikat(t("noFieldSelected"));
        return;
    }

    const { pokrycie, materialy, wysokosc } = stan.miasto[stan.aktywnePole];

    skopiowanePole = { pokrycie: { ...pokrycie }, materialy: { ...materialy }, wysokosc };
    renderujSchowek();
    pokazKomunikat(t("fieldCopied", { n: stan.aktywnePole }));
}

async function wklejPole() {
    if (!skopiowanePole) {
        pokazKomunikat(t("pasteEmpty"));
        return;
    }

    const liczbaPol = stan.zaznaczone.length;

    if (!liczbaPol) {
        pokazKomunikat(t("noSelection"));
        return;
    }

    const wynik = await zapytaj("wklej", { pola: stan.zaznaczone, wzor: skopiowanePole });

    if (!wynik.ok) {
        pokazKomunikat(opisBledu(wynik), "error");
        return;
    }

    wypelnijFormularzPokrycia();
    renderujWszystko();
    pokazKomunikat(t("fieldPasted", { n: liczbaPol }));
}

function renderujSchowek() {
    el.pasteButton.textContent = t("pasteButton", { n: stan.zaznaczone.length });
    el.pasteButton.disabled = !skopiowanePole || !stan.zaznaczone.length;

    el.pasteInfo.replaceChildren(...(skopiowanePole
        ? [...opisPokrycia(skopiowanePole), ...opisMaterialow(skopiowanePole), `${t("height")}: ${skopiowanePole.wysokosc} m`]
        : [t("pasteEmpty")]
    ).map(wiersz => nowyWezel("div", "", wiersz)));
}

function podlaczSchowek() {
    el.fieldCopy.addEventListener("click", kopiujPole);
    el.pasteButton.addEventListener("click", wklejPole);
}
