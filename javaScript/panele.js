// =====================================================================
// panele.js — zwijanie lewego i prawego panelu
//
// Paski przy krawędziach mapy (albo klawisze [ i ]) chowają panel, a mapa
// zajmuje jego miejsce. Układ zmieniają klasy left-collapsed i
// right-collapsed (style.css). Schowany panel zachowuje swoją szerokość,
// więc wykresy odświeżane w tym czasie rysują się poprawnie.
// =====================================================================

function renderujZwinieciePaneli() {
    const uklad = document.querySelector(".app-layout");

    for (const [przycisk, strona, zwiniety] of [
        [el.leftToggle, "left", stan.lewyZwiniety],
        [el.rightToggle, "right", stan.prawyZwiniety]
    ]) {
        const opis = t(strona + (zwiniety ? "PanelShow" : "PanelHide"));

        uklad.classList.toggle(strona + "-collapsed", zwiniety);
        przycisk.textContent = (strona === "left") === zwiniety ? "›" : "‹";
        przycisk.title = opis;
        przycisk.setAttribute("aria-label", opis);
        przycisk.setAttribute("aria-expanded", String(!zwiniety));
    }
}

// pole: "lewyZwiniety" | "prawyZwiniety". Mapa dopasowana do okna (⛶)
// dopasowuje się do nowego miejsca, a wybrane przybliżenie się nie zmienia.
function ustawZwiniecie(pole, zwiniety) {
    const dopasowana = stan.rozmiarKomorki === rozmiarDopasowany();

    stan[pole] = zwiniety;
    renderujZwinieciePaneli();

    if (dopasowana) {
        dopasujMape();
    }
}

function przelaczPanel(pole) {
    ustawZwiniecie(pole, !stan[pole]);
}

function podlaczPanele() {
    el.leftToggle.addEventListener("click", () => przelaczPanel("lewyZwiniety"));
    el.rightToggle.addEventListener("click", () => przelaczPanel("prawyZwiniety"));
}
