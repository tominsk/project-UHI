// =====================================================================
// dom.js — referencje do elementów strony
//
// Wcześniej: ~55 osobnych const (board, avgTemp, minTemp, button, result...)
// jako globalne nazwy. Część wskazywała na nieistniejące elementy
// (pageTitle, buildingPercent), a część była zasłaniana lokalnymi zmiennymi
// o tych samych nazwach (parkPercent, minTemp, maxTemp w ui.js i wykresach).
// Teraz wszystko jest w jednym obiekcie el.<id>, a brakujący element
// kończy się czytelnym błędem już przy starcie.
// =====================================================================

const el = {};

const WYMAGANE_ELEMENTY = [
    "generatorRows", "generatorSum", "generatorEqual", "generateCity", "generatorMessage",
    "seedInput", "useCurrentSeed",
    "appTitle", "yearInfo", "turnInfo", "seasonInfo", "weatherInfo", "windInfo", "seedInfo",
    "undoButton", "redoButton", "saveButton", "loadButton", "loadInput",
    "rollButton", "nextTurnButton", "langButton", "seasonButton", "resetTimeButton",
    "terrainSelect", "changeTerrainButton",
    "coverageRows", "coverageSum", "applyCoverage", "coverageMessage",
    "selectedInfo", "result",
    "terrainViewButton", "temperatureViewButton", "districtsViewButton", "legendPanel",
    "districtTypeSelect", "districtName", "createDistrict",
    "districtSelect", "assignDistrict", "deleteDistrict",
    "zoomIn", "zoomOut", "resetView", "mapViewport", "board",
    "temperatureLegend", "districtsLegend", "toast",
    "analysisPanel", "fieldPanel", "chartsPanel", "expertPanel", "districtsPanel",
    "avgTemp", "minTemp", "maxTemp", "uhiStats", "uhiIntensity", "terrainStats", "buildingHeightInfo", "areaInfo",
    "fieldDetails", "temperatureHistory", "temperatureChart",
    "cityTemperatureChart", "expertContent", "districtsSummary", "districtsStats",
    "weatherSelect", "windSelect", "applyClimate", "randomClimate"
];

function zbudujDom() {
    const brakujace = [];

    for (const id of WYMAGANE_ELEMENTY) {
        el[id] = document.getElementById(id);

        if (!el[id]) {
            brakujace.push(id);
        }
    }

    if (brakujace.length) {
        throw new Error("index.html: brak elementów o id: " + brakujace.join(", "));
    }

    el.zakladki = Array.from(document.querySelectorAll(".panel-tabs button"));
    el.panele = Array.from(document.querySelectorAll(".right-panel > div[data-panel]"));
    el.zakladkiLewe = Array.from(document.querySelectorAll(".left-tabs button"));
    el.paneleLewe = Array.from(document.querySelectorAll(".left-panel > div[data-left-panel]"));

    el.board.style.setProperty("--n", CONFIG.ROZMIAR_MIASTA);
    el.districtName.maxLength = CONFIG.MAKS_DLUGOSC_NAZWY_DZIELNICY;

    zbudujFormularzPokrycia();
    zbudujFormularzGeneratora();
    zbudujSiatke();
}

// Jeden wiersz formularza na każdy typ terenu z terrain.js
// (wcześniej 10 ręcznie skopiowanych bloków w HTML i 3 kopie list w JS).
function zbudujFormularzPokrycia() {
    el.pokrycieWejscia = {};
    el.coverageRows.replaceChildren();

    for (const teren of typyTerenu) {
        const wiersz = document.createElement("div");
        wiersz.className = "coverage-row";

        const etykieta = document.createElement("label");
        etykieta.htmlFor = "coverage-" + teren.id;
        etykieta.dataset.terrain = teren.id;

        const pole = document.createElement("input");
        pole.type = "number";
        pole.id = "coverage-" + teren.id;
        pole.min = "0";
        pole.max = "100";
        pole.value = "0";

        wiersz.append(etykieta, pole);
        el.coverageRows.append(wiersz);
        el.pokrycieWejscia[teren.id] = pole;
    }
}

// Generator: wiersz na każdy typ terenu — etykieta, pole z procentem
// i (wypełniana przez render) liczba pól. Domyślnie wszystkie typy po równo.
function zbudujFormularzGeneratora() {
    const poRowno = udzialyPoRowno();

    el.generatorWejscia = {};
    el.generatorLiczby = {};
    el.generatorRows.replaceChildren();

    for (const teren of typyTerenu) {
        const wiersz = document.createElement("div");
        wiersz.className = "generator-row";

        const etykieta = document.createElement("label");
        etykieta.htmlFor = "generator-" + teren.id;
        etykieta.dataset.terrain = teren.id;

        const pole = document.createElement("input");
        pole.type = "number";
        pole.id = "generator-" + teren.id;
        pole.min = "0";
        pole.max = "100";
        pole.step = "any";
        pole.value = poRowno[teren.id];

        const liczba = document.createElement("span");
        liczba.className = "count";

        wiersz.append(etykieta, pole, liczba);
        el.generatorRows.append(wiersz);
        el.generatorWejscia[teren.id] = pole;
        el.generatorLiczby[teren.id] = liczba;
    }
}

// Siatka komórek tworzona raz; render tylko aktualizuje ich wygląd
// (wcześniej każde odświeżenie kasowało i budowało od nowa 400 elementów
// z 800 osobnymi nasłuchiwaczami zdarzeń).
function zbudujSiatke() {
    const liczba = CONFIG.ROZMIAR_MIASTA ** 2;
    const komorki = [];

    for (let i = 0; i < liczba; i++) {
        const komorka = document.createElement("div");
        komorka.className = "cell";
        komorka.dataset.index = i;
        komorki.push(komorka);
    }

    el.board.replaceChildren(...komorki);
}
