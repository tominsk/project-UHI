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
    "cityPreset", "cityPresetSize", "cityPresetPreview", "cityPresetDescription", "loadCityPreset", "cityPresetMessage",
    "generatorSize", "generatorRows", "generatorSum", "generatorEqual", "generateCity", "generatorMessage",
    "seedInput", "useCurrentSeed", "mapSeedInput", "applyMapSeed", "mapSeedMessage",
    "paramsGroups", "paramsInfo", "paramsApply", "paramsReset", "paramsSave", "paramsLoad", "paramsInput", "paramsStatus",
    "appTitle", "yearInfo", "turnInfo", "seasonInfo", "weatherInfo", "windInfo", "seedInfo",
    "undoButton", "redoButton", "saveButton", "loadButton", "loadInput", "importButton", "importInput",
    "rollButton", "nextTurnButton", "langButton", "timeMenu", "seasonButton", "resetTimeButton",
    "terrainSelect", "changeTerrainButton",
    "coverageRows", "coverageSum", "applyCoverage", "coverageMessage",
    "roofSelect", "pavementSelect", "facadeSelect", "applyMaterials", "materialsMessage",
    "selectedInfo", "districtSelectedInfo", "result",
    "terrainViewButton", "temperatureViewButton", "temperatureMenu", "phaseOptions", "districtsViewButton",
    "dayTemp", "dayDelta", "nightTemp", "nightDelta", "hotFields", "hotFieldsLabel", "tropicalFields", "tropicalFieldsLabel",
    "weatherEffects",
    "districtTypeSelect", "districtName", "createDistrict",
    "districtSelect", "assignDistrict", "deleteDistrict",
    "leftToggle", "rightToggle", "legendToggle", "fitWidth",
    "zoomIn", "zoomOut", "fitView", "resetView", "mapViewport", "board",
    "saveDialog", "saveForm", "saveName", "saveCancel", "saveConfirm",
    "restoreBar", "restoreInfo", "restoreButton", "discardButton",
    "pasteInfo", "pasteButton", "fieldCopy", "heightInput", "applyHeight", "heightMessage",
    "districtEdit", "districtRename", "districtColor", "districtRenameApply",
    "menuButton", "startMenu", "menuContinue", "menuContinueInfo", "menuSize", "menuRandom", "menuPreset", "menuLoadPreset",
    "menuLoad", "menuImport", "menuShow", "menuLang", "menuHelp",
    "variantForm", "variantFormTitle", "variantCancel", "helpButton", "helpDialog", "helpList",
    "compareTitle", "compareEmpty", "compareContent", "compareDelta", "compareChart", "compareSeries", "compareCsv",
    "mapPng", "cityCsv",
    "pinMenu", "pinSummary", "pinList", "fieldPin", "fieldPinName", "fieldPinToggle",
    "roadsMenu", "roadsShow", "roadsLoad", "roadsRemove", "roadsHint", "roadsInput", "roadsLayer",
    "selectMenu", "selectGroups", "clearSelection",
    "terrainLegend", "temperatureLegend", "districtsLegend", "toast",
    "analysisPanel", "fieldPanel", "chartsPanel", "expertPanel", "districtsPanel",
    "avgTemp", "minTemp", "maxTemp", "uhiStats", "uhiIntensity", "terrainStats", "buildingHeightInfo", "areaInfo",
    "fieldEdit", "fieldTerrain", "fieldTerrainApply",
    "fieldCoverageRows", "fieldCoverageSum", "fieldCoverageApply",
    "fieldNoSurface", "fieldRoof", "fieldPavement", "fieldFacade", "fieldMaterialsApply",
    "fieldDistrict", "fieldDistrictApply", "fieldHeight", "fieldHeightHint", "fieldHeightApply",
    "fieldDetails", "temperatureHistory", "temperatureChart",
    "chartsOverlay", "cityCharts", "cityOverlay", "cityOverlayTitle", "chartsPhaseHint", "cityOverlayChart", "cityOverlaySeries",
    "expertCity", "expertField", "expertComponents", "expertContent", "districtsSummary", "districtsStats",
    "weatherSelect", "windSelect", "applyClimate", "randomClimate",
    "variantsAreaInfo", "variantsSetArea", "variantsClearArea", "variantName", "variantCoverageRows", "variantCoverageSum",
    "variantRoof", "variantPavement", "variantFacade", "variantHeight", "variantAdd", "variantMessage",
    "variantsListTitle", "variantsList", "variantsSeeds", "variantsCurrentSeed", "variantsTurns", "variantsEstimate",
    "variantsRun", "variantsRunMessage", "variantsResultsInfo", "variantsTable", "variantsChart", "variantsChartLegend",
    "variantsCsv", "variantsCsvSummary",
    "seriesMenu", "seriesCount", "seriesDays", "seriesSeeds", "seriesRun", "seriesMessage"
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
    el.przyciskiPory = Array.from(document.querySelectorAll("button[data-pora]"));     // nad mapą i w „Wykresach”
    el.zakladkiLewe = Array.from(document.querySelectorAll(".left-tabs button"));
    el.paneleLewe = Array.from(document.querySelectorAll(".left-panel > div[data-left-panel]"));

    el.districtName.maxLength = el.districtRename.maxLength = CONFIG.MAKS_DLUGOSC_NAZWY_DZIELNICY;

    el.pokrycieWejscia = zbudujFormularzPokrycia(el.coverageRows, "coverage-");
    el.poleWejscia = zbudujFormularzPokrycia(el.fieldCoverageRows, "field-coverage-");
    el.wariantWejscia = zbudujFormularzPokrycia(el.variantCoverageRows, "variant-coverage-");
    zbudujFormularzGeneratora();
    zbudujFormularzParametrow();
    zbudujSiatke();
}

// Parametry: rozwijana sekcja na każdą grupę z PARAMETRY (parametry.js),
// a w grupie "teren" osobna sekcja na każdy typ terenu. Wiersz = etykieta,
// pole liczbowe, jednostka. Napisy wstawia render (zależą od języka).
function zbudujFormularzParametrow() {
    el.parametryWejscia = {};
    el.parametryWiersze = {};
    el.paramsGroups.replaceChildren();

    const sekcja = (naglowekDataset) => {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        Object.assign(summary.dataset, naglowekDataset);
        details.append(summary);
        return details;
    };

    const wiersz = (p) => {
        const div = document.createElement("div");
        div.className = "param-row";

        const etykieta = document.createElement("label");
        etykieta.htmlFor = "param-" + p.id;
        etykieta.dataset.param = p.id;

        const pole = document.createElement("input");
        pole.type = "number";
        pole.id = "param-" + p.id;
        pole.min = String(p.min);
        pole.max = String(p.max);
        pole.step = String(p.krok);
        pole.dataset.param = p.id;

        const jednostka = document.createElement("span");
        jednostka.className = "unit";
        jednostka.textContent = p.jednostka;

        div.append(etykieta, pole, jednostka);
        el.parametryWejscia[p.id] = pole;
        el.parametryWiersze[p.id] = div;
        return div;
    };

    for (const grupa of GRUPY_PARAMETROW) {
        const details = sekcja({ paramGroup: grupa });
        const wGrupie = PARAMETRY.filter(p => p.grupa === grupa);

        if (grupa === "teren") {
            for (const teren of typyTerenu) {
                const podsekcja = sekcja({ terrain: teren.id });
                podsekcja.className = "param-subgroup";
                wGrupie.filter(p => terenParametru(p) === teren).forEach(p => podsekcja.append(wiersz(p)));
                details.append(podsekcja);
            }
        } else {
            wGrupie.forEach(p => details.append(wiersz(p)));
        }

        el.paramsGroups.append(details);
    }
}

// Jeden wiersz formularza na każdy typ terenu
// (wcześniej 10 ręcznie skopiowanych bloków w HTML i 3 kopie list w JS).
// Formularz jest w zakładkach „Edycja” i „Pole”. Zwraca { id terenu: input }.
function zbudujFormularzPokrycia(kontener, przedrostek) {
    const wejscia = {};
    kontener.replaceChildren();

    for (const teren of typyTerenu) {
        const wiersz = document.createElement("div");
        wiersz.className = "coverage-row";

        const etykieta = document.createElement("label");
        etykieta.htmlFor = przedrostek + teren.id;
        etykieta.dataset.terrain = teren.id;

        const pole = document.createElement("input");
        pole.type = "number";
        pole.id = przedrostek + teren.id;
        pole.min = "0";
        pole.max = "100";
        pole.value = "0";

        wiersz.append(etykieta, pole);
        kontener.append(wiersz);
        wejscia[teren.id] = pole;
    }

    return wejscia;
}

// Generator: wiersz na każdy typ pola (bez drogi) — etykieta, pole z procentem
// i (wypełniana przez render) liczba pól. Domyślnie wszystkie typy po równo.
function zbudujFormularzGeneratora() {
    const poRowno = DANE.udzialyPoRowno;

    el.generatorWejscia = {};
    el.generatorLiczby = {};
    el.generatorRows.replaceChildren();

    for (const teren of typyPol) {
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

// Siatka komórek tworzona raz dla danego rozmiaru mapy; render tylko aktualizuje ich wygląd
// (wcześniej każde odświeżenie kasowało i budowało od nowa 400 elementów
// z 800 osobnymi nasłuchiwaczami zdarzeń).
function zbudujSiatke() {
    const liczba = stan.rozmiar ** 2;
    const komorki = [];

    for (let i = 0; i < liczba; i++) {
        const komorka = document.createElement("div");
        komorka.className = "cell";
        komorka.dataset.index = i;
        komorki.push(komorka);
    }

    el.board.style.setProperty("--n", stan.rozmiar);
    el.board.replaceChildren(...komorki);
}
