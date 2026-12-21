// =====================================================================
// panele.js — zwijanie lewego i prawego panelu oraz legendy
//
// Paski przy krawędziach mapy (albo klawisze [ i ]) chowają panel, a mapa
// zajmuje jego miejsce. Układ zmieniają klasy left-collapsed i
// right-collapsed (style.css). Schowany panel zachowuje swoją szerokość,
// więc wykresy odświeżane w tym czasie rysują się poprawnie. Legendę obok mapy
// chowa przycisk „Legenda” nad mapą albo klawisz L.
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

// pole: "lewyZwiniety" | "prawyZwiniety". Dopasowana mapa sama zajmie nowe
// miejsce (dopasujMape w mapa.js).
function ustawZwiniecie(pole, zwiniety) {
    stan[pole] = zwiniety;
    renderujZwinieciePaneli();
}

function przelaczPanel(pole) {
    ustawZwiniecie(pole, !stan[pole]);
}

// Widać tylko legendę bieżącego widoku.
function renderujWidocznoscLegendy() {
    for (const [legenda, widok] of [
        [el.terrainLegend, "terrain"], [el.temperatureLegend, "temperature"], [el.districtsLegend, "districts"]
    ]) {
        legenda.hidden = !stan.legendaWidoczna || stan.widok !== widok;
    }

    el.legendToggle.classList.toggle("active", stan.legendaWidoczna);
    el.legendToggle.setAttribute("aria-pressed", String(stan.legendaWidoczna));
}

function przelaczLegende() {
    stan.legendaWidoczna = !stan.legendaWidoczna;
    renderujWidocznoscLegendy();
}

function podlaczPanele() {
    el.legendToggle.addEventListener("click", przelaczLegende);
    el.leftToggle.addEventListener("click", () => przelaczPanel("lewyZwiniety"));
    el.rightToggle.addEventListener("click", () => przelaczPanel("prawyZwiniety"));
}
