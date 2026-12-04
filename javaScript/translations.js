// =====================================================================
// translations.js — teksty interfejsu PL / EN
//
// Klucze płaskie dla napisów interfejsu, zagnieżdżone dla list
// (pory roku, zachmurzenie, wiatr, dzielnice, nazwy terenów w liczbie mnogiej).
// Wartości liczbowe (+2°C itd.) NIE są tu wpisywane — dokłada je render
// na podstawie config.js, więc zmiana modelu nie wymaga zmiany tłumaczeń.
//
// Statyczne napisy w index.html mają atrybut data-i18n="klucz".
// Test tests/model.test.js pilnuje, że oba języki mają identyczny zestaw kluczy
// i że każdy klucz użyty w HTML istnieje.
// =====================================================================

const texts = {
    pl: {
        title: "Symulator Miejskiej Wyspy Ciepła",
        button: "English",

        // pasek górny
        year: "Rok",
        date: "Data",
        turn: "Tura",
        season: "Pora roku",
        weather: "Pogoda",
        wind: "Wiatr",
        undo: "↩ Cofnij",
        redo: "↪ Ponów",
        save: "💾 Zapisz",
        load: "📂 Wczytaj",

        // lewy panel
        tools: "Narzędzia",
        rollDice: "Rzuć kostką",
        nextTurn: "Następna tura",
        changeSeason: "Następna pora roku",
        resetTime: "⏮ Resetuj do tury 0",
        resetTimeTitle: "Cofnij czas do tury 0: miasto zostaje bez zmian, historia temperatur jest czyszczona",
        confirmResetTime: "Wrócić do tury 0?\nMiasto, dzielnice i ziarno zostaną bez zmian, ale historia temperatur i wykresy zostaną wyczyszczone.",
        terrainType: "Typ terenu",
        changeTerrain: "Zmień teren",
        coverageTitle: "Pokrycie pola",
        coverageSum: "Suma",
        applyCoverage: "Zastosuj pokrycie",
        coverageMustBe100: "Suma pokrycia musi wynosić 100% (jest {suma}%).",
        coverageApplied: "Zastosowano pokrycie do pól: {n}.",
        // generator (lewy panel)
        generator: "Generator",
        generatorTitle: "Generator miasta",
        generatorIntro: "Ustaw, jaki procent pól w mieście ma mieć każdy typ terenu (razem 100%). Obok pola widać, ile to pól. Generator tworzy nową mapę: zastępuje obecne miasto razem z dzielnicami, historią i stosem Cofnij.",
        generatorMissing: "brakuje {r}%",
        generatorExcess: "za dużo o {r}%",
        generatorInvalidValue: "Każdy udział musi być liczbą od 0 do 100.",
        generatorMustBe100: "Suma udziałów musi wynosić 100% (jest {suma}%).",
        generatorEqual: "Po równo",
        generatorEqualTitle: "Ustaw jednakowy udział każdego typu terenu",
        generateCity: "Generuj nowe miasto",
        generatorDone: "Wygenerowano nowe miasto ({n} pól, ziarno {ziarno}).",
        seed: "Ziarno",
        seedTitle: "Ziarno losowania: to samo ziarno daje to samo miasto i tę samą pogodę",
        seedLabel: "Ziarno losowania (puste = nowe losowe)",
        useCurrentSeed: "Obecne",
        useCurrentSeedTitle: "Wpisz ziarno obecnej symulacji, żeby ją powtórzyć",
        seedInvalid: "Ziarno musi być liczbą całkowitą od 0 do {maks}.",
        confirmGenerate: "Wygenerować nowe miasto?\nObecna mapa, dzielnice, historia i Cofnij zostaną zastąpione. Tej operacji nie można cofnąć.",
        noSelection: "Najpierw zaznacz pola na mapie.",
        selectedFields: "Wybrane pola",
        diceResult: "Wynik",
        viewTerrain: "🌍 Tereny",
        viewTemperature: "🌡️ Temperatura",
        legend: "Legenda",
        districtsTitle: "Dzielnice",
        viewDistricts: "🏘️ Dzielnice",
        districtType: "Typ dzielnicy",
        districtNamePlaceholder: "Nazwa (opcjonalnie)",
        createDistrict: "Utwórz dzielnicę",
        deleteDistrict: "Usuń wybraną dzielnicę",
        assignDistrict: "Przypisz zaznaczone pola",
        noDistrictOption: "— bez dzielnicy (odepnij pola) —",
        districtCreated: "Utworzono dzielnicę: {nazwa}.",
        districtDeleted: "Usunięto dzielnicę: {nazwa}.",
        districtAssigned: "Przypisano pola do dzielnicy {nazwa}: {n}.",
        districtUnassigned: "Odpięto pola od dzielnic: {n}.",
        pickDistrictFirst: "Najpierw wybierz dzielnicę z listy.",
        confirmDeleteDistrict: "Usunąć dzielnicę „{nazwa}”?\nJej pola ({n}) zostaną bez dzielnicy. Tej operacji nie można cofnąć.",

        // prawy panel: zakładka "Dzielnice"
        tabDistricts: "Dzielnice",
        districtsStatsTitle: "Statystyki dzielnic",
        districtsSummary: "Dzielnice: {d} · pola przypisane: {p} z {n} ({proc}%)",
        noDistrictsYet: "Brak dzielnic. Utwórz dzielnicę w lewym panelu, zaznacz pola na mapie i przypisz je.",
        unassignedFields: "Bez dzielnicy",
        districtFields: "Pola",
        summerShort: "lato",
        winterShort: "zima",
        areaInfo: "Obszar: {bok} × {bok} km ({ha} ha) · pole {pole} × {pole} m",
        ofCity: "miasta",
        districtEmpty: "Dzielnica jest pusta — przypisz do niej pola.",
        districtAvg: "Średnia temperatura",
        districtDelta: "Różnica do średniej miasta",
        districtMinMax: "Min / Max",
        districtGreen: "Zieleń (parki, lasy)",
        districtWater: "Woda",
        districtSealed: "Powierzchnie uszczelnione",

        // mapa
        zoomIn: "Przybliż",
        zoomOut: "Oddal",
        resetView: "Reset",
        resetViewTitle: "Przywróć domyślny rozmiar pól",

        // prawy panel
        tabAnalysis: "Analiza",
        tabField: "Pole",
        tabCharts: "Wykresy",
        tabExpert: "Ekspercki",

        analysisTitle: "Analiza środowiskowa",
        statAverage: "Średnia",
        statMin: "Minimum",
        statMax: "Maksimum",
        statOverheated: "Przegrzane pola",
        terrainStructure: "Struktura terenu",
        buildingHeightTitle: "Wysokość zabudowy",
        buildingHeight: "Średnia wysokość zabudowy",

        fieldTitle: "Wybrane pole",
        fieldNumber: "Pole #{n}",
        dominantTerrain: "Dominujący teren",
        temperature: "Temperatura",
        district: "Dzielnica",
        noDistrict: "Brak",
        height: "Wysokość",
        coverageImpact: "Wpływ pokrycia",
        coverageList: "Pokrycie",
        noFieldSelected: "Kliknij pole na mapie, aby zobaczyć szczegóły.",
        temperatureHistory: "Historia temperatur",
        turnEntry: "Tura {n}: {temp}°C",

        chartsTitle: "Wykresy",
        cityTempChart: "Średnia temperatura miasta",
        chartNeedData: "Za mało danych — min. 2 punkty",

        expertTitle: "Panel ekspercki",
        expertAverage: "Średnia temperatura miasta",
        expertHottest: "Najgorętsze pole",
        expertColdest: "Najchłodniejsze pole",
        expertOverheated: "Liczba przegrzanych pól",

        // tooltip pola
        tipCoverage: "Pokrycie powierzchni pola",
        tipBase: "Tło klimatyczne (Warszawa, normy 1991–2020)",
        tipTerrain: "Teren (pokrycie)",
        tipWeather: "Pogoda",
        tipWind: "Wiatr",
        tipNeighbors: "Wymiana ciepła z sąsiadami",
        tipShade: "Cień",
        tipRecent: "Ostatnie temperatury",
        tipHeatStorage: "Akumulacja ciepła",
        tipTarget: "temperatura docelowa",
        legendDeltaT: "ΔT względem terenu podmiejskiego ({t}°C)",
        statUhiIntensity: "Średnie ΔT (miasto – teren podmiejski)",
        statUhiIntensityTitle: "Intensywność miejskiej wyspy ciepła: o ile miasto jest średnio cieplejsze od terenu podmiejskiego (brzegu siatki)",
        tipCurrent: "Obecna temperatura",
        targetTemperature: "Temperatura docelowa",
        applyClimate: "Ustaw pogodę na stałe",
        applyClimateTitle: "Wybrana pogoda będzie obowiązywać w kolejnych turach, dopóki nie przywrócisz losowej",
        randomClimate: "Losowa pogoda",
        randomClimateTitle: "Przywróć losową pogodę (z ziarna symulacji)",
        manualWeather: "(ręcznie)",

        // zapis / odczyt
        loadOk: "Wczytano mapę (tura {n}).",
        loadFixed: "Wczytano mapę (tura {n}). Naprawiono pola o niepoprawnym pokryciu: {fixed}.",
        loadErrorPrefix: "Nie udało się wczytać pliku",
        loadBadJson: "to nie jest poprawny plik JSON",
        loadBadFormat: "nieznany format pliku",
        loadBadSize: "oczekiwano siatki {n} pól",
        loadBadTerrain: "nieznany typ terenu w polu #{pole}",

        terrainPlural: {
            park: "Parki",
            forest: "Lasy",
            water: "Woda",
            road: "Drogi",
            house: "Domy jednorodzinne",
            block: "Zabudowa średnia",
            highrise: "Zabudowa wysoka",
            skyscraper: "Wieżowce",
            industrial: "Przemysł",
            plaza: "Place miejskie"
        },

        seasons: {
            spring: "🌱 Wiosna",
            summer: "☀️ Lato",
            autumn: "🍂 Jesień",
            winter: "❄️ Zima"
        },

        phases: {
            early: "początek",
            mid: "środek",
            late: "koniec"
        },

        clouds: {
            lowClouds: "☀️ Małe zachmurzenie",
            mediumClouds: "⛅ Średnie zachmurzenie",
            highClouds: "☁️ Duże zachmurzenie"
        },

        winds: {
            noWind: "🌫️ Brak wiatru",
            weakWind: "🍃 Słaby wiatr",
            mediumWind: "🌬️ Umiarkowany wiatr",
            strongWind: "💨 Silny wiatr"
        },

        districts: {
            cityCenter: "Centrum miasta",
            residential: "Mieszkaniowa",
            industrial: "Przemysłowa",
            green: "Zielona",
            business: "Biznesowa"
        }
    },

    en: {
        title: "Urban Heat Island Simulator",
        button: "Polski",

        year: "Year",
        date: "Date",
        turn: "Turn",
        season: "Season",
        weather: "Weather",
        wind: "Wind",
        undo: "↩ Undo",
        redo: "↪ Redo",
        save: "💾 Save",
        load: "📂 Load",

        tools: "Tools",
        rollDice: "Roll dice",
        nextTurn: "Next turn",
        changeSeason: "Next season",
        resetTime: "⏮ Reset to turn 0",
        resetTimeTitle: "Rewind time to turn 0: the city stays unchanged, temperature history is cleared",
        confirmResetTime: "Go back to turn 0?\nThe city, districts and seed stay unchanged, but temperature history and charts will be cleared.",
        terrainType: "Terrain type",
        changeTerrain: "Change terrain",
        coverageTitle: "Field coverage",
        coverageSum: "Sum",
        applyCoverage: "Apply coverage",
        coverageMustBe100: "Coverage must add up to 100% (currently {suma}%).",
        coverageApplied: "Coverage applied to fields: {n}.",
        // generator (left panel)
        generator: "Generator",
        generatorTitle: "City generator",
        generatorIntro: "Set what percentage of the city's fields each terrain type should get (100% in total). The number of fields is shown next to each box. The generator creates a new map: it replaces the current city together with its districts, history and undo stack.",
        generatorMissing: "missing {r}%",
        generatorExcess: "{r}% over",
        generatorInvalidValue: "Each share must be a number from 0 to 100.",
        generatorMustBe100: "Shares must add up to 100% (currently {suma}%).",
        generatorEqual: "Equal shares",
        generatorEqualTitle: "Give every terrain type the same share",
        generateCity: "Generate new city",
        generatorDone: "New city generated ({n} fields, seed {ziarno}).",
        seed: "Seed",
        seedTitle: "Random seed: the same seed gives the same city and the same weather",
        seedLabel: "Random seed (empty = new random one)",
        useCurrentSeed: "Current",
        useCurrentSeedTitle: "Fill in the current simulation's seed to repeat it",
        seedInvalid: "The seed must be a whole number from 0 to {maks}.",
        confirmGenerate: "Generate a new city?\nThe current map, districts, history and undo stack will be replaced. This cannot be undone.",
        noSelection: "Select fields on the map first.",
        selectedFields: "Selected fields",
        diceResult: "Result",
        viewTerrain: "🌍 Terrain",
        viewTemperature: "🌡️ Temperature",
        legend: "Legend",
        districtsTitle: "Districts",
        viewDistricts: "🏘️ Districts",
        districtType: "District type",
        districtNamePlaceholder: "Name (optional)",
        createDistrict: "Create district",
        deleteDistrict: "Delete selected district",
        assignDistrict: "Assign selected fields",
        noDistrictOption: "— no district (unassign fields) —",
        districtCreated: "District created: {nazwa}.",
        districtDeleted: "District deleted: {nazwa}.",
        districtAssigned: "Fields assigned to {nazwa}: {n}.",
        districtUnassigned: "Fields removed from districts: {n}.",
        pickDistrictFirst: "Pick a district from the list first.",
        confirmDeleteDistrict: "Delete district \"{nazwa}\"?\nIts {n} fields will be left without a district. This cannot be undone.",

        // right panel: "Districts" tab
        tabDistricts: "Districts",
        districtsStatsTitle: "District statistics",
        districtsSummary: "Districts: {d} · assigned fields: {p} of {n} ({proc}%)",
        noDistrictsYet: "No districts yet. Create one in the left panel, select fields on the map and assign them.",
        unassignedFields: "No district",
        districtFields: "Fields",
        summerShort: "summer",
        winterShort: "winter",
        areaInfo: "Area: {bok} × {bok} km ({ha} ha) · cell {pole} × {pole} m",
        ofCity: "of the city",
        districtEmpty: "This district is empty — assign some fields to it.",
        districtAvg: "Average temperature",
        districtDelta: "Difference from city average",
        districtMinMax: "Min / Max",
        districtGreen: "Green (parks, forests)",
        districtWater: "Water",
        districtSealed: "Sealed surfaces",

        zoomIn: "Zoom in",
        zoomOut: "Zoom out",
        resetView: "Reset",
        resetViewTitle: "Restore the default cell size",

        tabAnalysis: "Analysis",
        tabField: "Field",
        tabCharts: "Charts",
        tabExpert: "Expert",

        analysisTitle: "Environmental analysis",
        statAverage: "Average",
        statMin: "Minimum",
        statMax: "Maximum",
        statOverheated: "Overheated fields",
        terrainStructure: "Terrain structure",
        buildingHeightTitle: "Building height",
        buildingHeight: "Average building height",

        fieldTitle: "Selected field",
        fieldNumber: "Field #{n}",
        dominantTerrain: "Dominant terrain",
        temperature: "Temperature",
        district: "District",
        noDistrict: "None",
        height: "Height",
        coverageImpact: "Coverage impact",
        coverageList: "Coverage",
        noFieldSelected: "Click a field on the map to see its details.",
        temperatureHistory: "Temperature history",
        turnEntry: "Turn {n}: {temp}°C",

        chartsTitle: "Charts",
        cityTempChart: "Average city temperature",
        chartNeedData: "Not enough data — need 2+ points",

        expertTitle: "Expert panel",
        expertAverage: "Average city temperature",
        expertHottest: "Hottest field",
        expertColdest: "Coldest field",
        expertOverheated: "Overheated fields",

        tipCoverage: "Field surface coverage",
        tipBase: "Climate background (Warsaw, 1991–2020 normals)",
        tipTerrain: "Terrain (coverage)",
        tipWeather: "Weather",
        tipWind: "Wind",
        tipNeighbors: "Heat exchange with neighbours",
        tipShade: "Shade",
        tipRecent: "Recent temperatures",
        tipHeatStorage: "Heat storage",
        tipTarget: "target temperature",
        legendDeltaT: "ΔT relative to rural surroundings ({t}°C)",
        statUhiIntensity: "Mean ΔT (city – rural)",
        statUhiIntensityTitle: "Urban heat island intensity: how much warmer the city is on average than its rural surroundings (grid boundary)",
        tipCurrent: "Current temperature",
        targetTemperature: "Target temperature",
        applyClimate: "Fix this weather",
        applyClimateTitle: "The chosen weather will stay in the following turns until you restore random weather",
        randomClimate: "Random weather",
        randomClimateTitle: "Restore random weather (from the simulation seed)",
        manualWeather: "(manual)",

        loadOk: "Map loaded (turn {n}).",
        loadFixed: "Map loaded (turn {n}). Fixed fields with invalid coverage: {fixed}.",
        loadErrorPrefix: "Could not load the file",
        loadBadJson: "not a valid JSON file",
        loadBadFormat: "unknown file format",
        loadBadSize: "expected a grid of {n} fields",
        loadBadTerrain: "unknown terrain type in field #{pole}",

        terrainPlural: {
            park: "Parks",
            forest: "Forests",
            water: "Water",
            road: "Roads",
            house: "Houses",
            block: "Mid-rise buildings",
            highrise: "High-rise buildings",
            skyscraper: "Skyscrapers",
            industrial: "Industrial area",
            plaza: "City plazas"
        },

        seasons: {
            spring: "🌱 Spring",
            summer: "☀️ Summer",
            autumn: "🍂 Autumn",
            winter: "❄️ Winter"
        },

        phases: {
            early: "beginning",
            mid: "middle",
            late: "end"
        },

        clouds: {
            lowClouds: "☀️ Low cloud cover",
            mediumClouds: "⛅ Medium cloud cover",
            highClouds: "☁️ High cloud cover"
        },

        winds: {
            noWind: "🌫️ No wind",
            weakWind: "🍃 Weak wind",
            mediumWind: "🌬️ Moderate wind",
            strongWind: "💨 Strong wind"
        },

        districts: {
            cityCenter: "City center",
            residential: "Residential",
            industrial: "Industrial",
            green: "Green",
            business: "Business"
        }
    }
};

// Tłumaczenie po kluczu ("undo", "seasons.summer"), z podstawieniami {n}.
// Brakujący klucz zwraca sam klucz — widać go od razu w interfejsie,
// zamiast cichego "undefined".
function t(klucz, parametry) {
    let wartosc = klucz
        .split(".")
        .reduce((obiekt, czesc) => (obiekt == null ? obiekt : obiekt[czesc]), texts[stan.lang]);

    if (typeof wartosc !== "string") {
        return klucz;
    }

    if (parametry) {
        wartosc = wartosc.replace(
            /\{(\w+)\}/g,
            (całość, nazwa) => (nazwa in parametry ? parametry[nazwa] : całość)
        );
    }

    return wartosc;
}

function nazwaTerenu(teren) {
    return teren.nazwa[stan.lang];
}

// Nazwa dzielnicy: własna, jeśli użytkownik ją wpisał, w przeciwnym razie
// typ + numer ("Mieszkaniowa 2" / "Residential 2") w aktualnym języku.
function nazwaDzielnicy(dzielnica) {
    return dzielnica.nazwa || `${t("districts." + dzielnica.typ)} ${dzielnica.numer}`;
}

// Z ikoną typu — do list, legendy i kart: "🏘️ Mieszkaniowa 2".
function etykietaDzielnicy(dzielnica) {
    return `${IKONY_DZIELNIC[dzielnica.typ]} ${nazwaDzielnicy(dzielnica)}`;
}
