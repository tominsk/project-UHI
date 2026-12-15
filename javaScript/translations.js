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
        anomaly: "masa powietrza",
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
        // materiały dachów i nawierzchni (materialy.js)
        materialsTitle: "Materiały pola",
        materialsHint: "Dotyczy zaznaczonych pól. Materiał standardowy to typowy dla danego terenu; inne dodają albo odejmują ułamek stopnia, najwięcej latem przy słońcu i ciszy.",
        roofMaterial: "Dach",
        pavementMaterial: "Nawierzchnia",
        materialKeep: "— bez zmian —",
        applyMaterials: "Zastosuj materiały",
        materialsApplied: "Zmieniono materiały na polach: {n}.",
        materialsSkipped: "Pominięto pola bez takiej powierzchni: {n}.",
        materialsNothing: "Wybierz materiał dachu albo nawierzchni.",
        materialsNoSurface: "Zaznaczone pola nie mają takiej powierzchni (np. park nie ma dachów).",
        materialsImpact: "Wpływ materiałów",
        tipMaterials: "Materiały",
        roofs: {
            standard: "Standardowy",
            darkRoof: "Ciemna papa",
            tileRoof: "Dachówka ceramiczna",
            coolRoof: "Biały (chłodny) dach",
            greenRoof: "Zielony dach"
        },
        pavements: {
            standard: "Standardowa",
            asphalt: "Asfalt",
            concrete: "Jasny beton",
            coolPavement: "Powłoka odbijająca",
            grassPaver: "Ażurowa z trawą"
        },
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
        // parametry modelu (lewy panel, parametry.js)
        anomaliesTab: "Anomalie",
        anomaliesTitle: "Anomalie pogodowe",
        anomaliesIntro: "Wywołaj falę upałów albo mrozów: masa powietrza przesuwa temperaturę całego obszaru (miasta i terenu podmiejskiego) na zadaną liczbę dni. W tym czasie zastępuje losową anomalię. Wyż (bezchmurnie, cisza) dodatkowo wzmacnia wyspę ciepła. Temperatury dochodzą do nowej wartości przez kilka dni (bezwładność).",
        anomalyPreset: "Wzorzec",
        anomalyPresets: {
            heatWave: "🔥 Fala upałów (+6°C, 7 dni, wyż)",
            coldWave: "❄️ Fala mrozów (−9°C, 7 dni, wyż)",
            warmSpell: "🌤️ Ciepły okres (+3°C, 14 dni)",
            coolSpell: "🌥️ Chłodny okres (−3°C, 14 dni)"
        },
        anomalyValue: "Siła [°C względem normy]",
        anomalyDays: "Czas trwania [dni]",
        anomalyStart: "Początek",
        anomalyToday: "Dziś",
        anomalyTodayTitle: "Zacznij od bieżącego dnia symulacji",
        anomalyWeather: "Pogoda w czasie anomalii",
        anomalyRandomWeather: "losowa",
        anomalyAdd: "⚡ Wywołaj anomalię",
        anomalyAdded: "Dodano anomalię: {od} – {do}. Przejdź kolejne tury, żeby zobaczyć jej skutki.",
        anomaliesList: "Wywołane anomalie",
        anomaliesEmpty: "Brak — działa tylko losowa zmienność pogody.",
        anomalyState: { active: "trwa", planned: "zaplanowana", finished: "zakończona" },
        anomalyEndToday: "Zakończ dziś",
        anomalyDelete: "Usuń",
        anomalyLonger: "O dzień dłużej",
        anomalyShorter: "O dzień krócej",
        anomalyNowManual: "Dziś: anomalia wywołana {v}°C",
        anomalyNowRandom: "Dziś: losowa masa powietrza {v}°C",
        anomalyNowNone: "Dziś: brak anomalii (pogoda ustawiona ręcznie)",
        anomalyBad: "Niepoprawna anomalia.",
        anomalyBadDate: "Niepoprawna data początku.",
        anomalyBadDays: "Czas trwania: liczba całkowita od 1 do 365 dni.",
        anomalyBadValue: "Siła: liczba od −20 do +20°C.",
        anomalyBadWeather: "Nieznana pogoda.",
        anomalyWeatherBoth: "Wybierz zachmurzenie i wiatr albo zostaw oba jako „losowa”.",
        anomalyTooMany: "Najwyżej {maks} anomalii.",
        randomAnomalies: { heatWave: "🔥 Losowa fala upałów (lato)", coldWave: "❄️ Losowa fala mrozów (zima)" },
        paramAnomalyRange: "{typ}: wartość „od” ({min}) jest większa niż „do” ({max})",
        randomAnomaliesTitle: "Szansa na losowe fale",
        randomAnomaliesHint: "W każdym sezonie z tą szansą zdarza się jedna fala o losowym początku, czasie trwania i sile (zakresy w zakładce „Parametry”). 0% wyłącza fale. Zmiana cofa symulację do tury 0.",
        randomChance: "{typ} [% na sezon]",
        randomApply: "Zastosuj szansę",
        randomThisYear: "Losowe fale w roku {rok}",
        randomNone: "W tym roku nie wylosowano fali.",
        anomalyNowRandomWave: "Dziś: losowa fala {v}°C",
        anomalyRandomLabel: "losowa",
        loadBadAnomalies: "niepoprawne anomalie w pliku",
        paramsTab: "Parametry",
        paramsTitle: "Parametry modelu",
        paramsIntro: "Każdą liczbę modelu możesz tu zmienić. Wartości domyślne pochodzą z literatury albo są oznaczone w docs/model.md jako umowne; zmienione ręcznie nie mają źródła, więc nadają się do eksperymentów i analizy wrażliwości. Zastosowanie zmian cofa symulację do tury 0. Wysokości działają tylko na nowo tworzone pola.",
        paramsApply: "Zastosuj",
        paramsReset: "Domyślne",
        paramsResetTitle: "Przywróć wszystkie parametry do wartości domyślnych",
        paramsSave: "💾 Zapisz",
        paramsSaveTitle: "Zapisz zmienione parametry do pliku JSON (to samo pole \"parametry\" działa w scenariuszach)",
        paramsLoad: "📂 Wczytaj",
        paramsLoadTitle: "Wczytaj parametry z pliku JSON i zastosuj je",
        paramsGroups: {
            tlo: "Tło klimatyczne",
            wymiana: "Wymiana ciepła i teren podmiejski",
            pogoda: "Pogoda",
            anomalie: "Losowe fale upałów i mrozów",
            progi: "Progi i cień",
            materialy: "Materiały dachów i nawierzchni",
            teren: "Typy terenu"
        },
        paramsNone: "Wszystkie parametry mają wartości domyślne.",
        paramsChanged: "Zmienione parametry: {n}.",
        paramsPending: "Są niezastosowane zmiany — kliknij „Zastosuj”.",
        paramsApplied: "Zastosowano. Zmienione parametry: {n}. Symulacja wróciła do tury 0.",
        paramsLoaded: "Wczytano parametry z pliku. Zmienione parametry: {n}.",
        paramDefault: "domyślnie: {v}",
        confirmParams: "Zastosować parametry?\nSymulacja wróci do tury 0: historia temperatur i wykresy zostaną wyczyszczone. Miasto i dzielnice zostają.",
        paramsStatus: "⚙️ Parametry zmienione: {n}",
        paramsStatusTitle: "Model liczy z parametrami zmienionymi ręcznie (zakładka „Parametry”)",
        paramBadFile: "plik nie zawiera obiektu parametrów { \"id\": liczba }",
        paramUnknown: "nieznany parametr „{id}”",
        paramOutOfRange: "„{id}” = {wartosc}: dozwolone od {min} do {max}",
        paramOutOfRangeInt: "„{id}” = {wartosc}: dozwolona liczba całkowita od {min} do {max}",
        paramHeights: "{teren}: wysokość minimalna ({min} m) jest większa niż maksymalna ({max} m)",
        paramWeights: "wagi losowania pogody ({grupa}) nie mogą być wszystkie równe 0",
        paramUnstable: "k = {k} daje niestabilny model przy tych bezwładnościach i wagach sąsiadów; największe dozwolone k to {maks}",
        paramsErrorPrefix: "Nie zastosowano",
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
        expertParams: "Parametry zmienione ręcznie",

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
        loadBadParams: "niepoprawne parametry modelu w pliku ({powod})",

        // import z QGIS (import.js, docs/import-qgis.md)
        importQgis: "🗺️ Import QGIS",
        importQgisTitle: "Wczytaj siatkę 100 m z QGIS (CSV albo GeoJSON): pokrycie terenu i wysokość w każdym oczku",
        importErrorPrefix: "Nie udało się zaimportować siatki",
        importOk: "Zaimportowano siatkę z QGIS ({n} oczek, ziarno {ziarno}).",
        importRescaled: "Pokrycie przeskalowane do 100% w {liczba} oczkach (największe odchylenie {maks} pp).",
        importNoHeight: "Brak kolumny wysokości — wysokości wylosowane z ziarna.",
        importBadFile: "to nie jest plik CSV ani GeoJSON (FeatureCollection)",
        importBadCount: "oczekiwano {n} oczek (siatka {bok} × {bok}), w pliku jest {jest}",
        importNoCoverage: "brak kolumn pokrycia; nazwij je jak typy terenu ({typy}), także z końcówką _pc",
        importNoPosition: "nie da się ustalić położenia oczka #{nr}: potrzebne kolumny left/top/right/bottom, geometria GeoJSON albo wiersz/kolumna",
        importBadCellSize: "oczko #{nr} ma bok {bok} zamiast {oczekiwany} m — czy warstwa jest w układzie metrycznym (EPSG:2180)?",
        importOffGrid: "oczko #{nr} nie leży na siatce {n} × {n}",
        importDuplicate: "dwa oczka w tym samym miejscu (wiersz {wiersz}, kolumna {kolumna})",
        importBadValue: "niepoprawna wartość w kolumnie „{kolumna}” oczka #{nr}: {wartosc}",
        importEmptyCell: "oczko #{nr} nie ma żadnego pokrycia (wszystkie udziały puste albo 0)",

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
        anomaly: "air mass",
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
        // roof and pavement materials (materialy.js)
        materialsTitle: "Field materials",
        materialsHint: "Applies to the selected fields. The standard material is the one typical of the terrain; others add or subtract a fraction of a degree, most in summer with sun and calm air.",
        roofMaterial: "Roof",
        pavementMaterial: "Pavement",
        materialKeep: "— unchanged —",
        applyMaterials: "Apply materials",
        materialsApplied: "Materials changed on fields: {n}.",
        materialsSkipped: "Skipped fields without such a surface: {n}.",
        materialsNothing: "Choose a roof or pavement material.",
        materialsNoSurface: "The selected fields have no such surface (e.g. a park has no roofs).",
        materialsImpact: "Material impact",
        tipMaterials: "Materials",
        roofs: {
            standard: "Standard",
            darkRoof: "Dark bitumen",
            tileRoof: "Clay tiles",
            coolRoof: "White (cool) roof",
            greenRoof: "Green roof"
        },
        pavements: {
            standard: "Standard",
            asphalt: "Asphalt",
            concrete: "Light concrete",
            coolPavement: "Reflective coating",
            grassPaver: "Grass pavers"
        },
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
        // model parameters (left panel, parametry.js)
        anomaliesTab: "Anomalies",
        anomaliesTitle: "Weather anomalies",
        anomaliesIntro: "Trigger a heat or cold wave: an air mass shifts the temperature of the whole area (city and suburbs) for the chosen number of days, replacing the random anomaly. A high (clear sky, calm) also strengthens the heat island. Temperatures approach the new value over several days (inertia).",
        anomalyPreset: "Preset",
        anomalyPresets: {
            heatWave: "🔥 Heat wave (+6°C, 7 days, high)",
            coldWave: "❄️ Cold wave (−9°C, 7 days, high)",
            warmSpell: "🌤️ Warm spell (+3°C, 14 days)",
            coolSpell: "🌥️ Cool spell (−3°C, 14 days)"
        },
        anomalyValue: "Strength [°C vs normal]",
        anomalyDays: "Duration [days]",
        anomalyStart: "Start",
        anomalyToday: "Today",
        anomalyTodayTitle: "Start on the current simulation day",
        anomalyWeather: "Weather during the anomaly",
        anomalyRandomWeather: "random",
        anomalyAdd: "⚡ Trigger anomaly",
        anomalyAdded: "Anomaly added: {od} – {do}. Advance turns to see its effect.",
        anomaliesList: "Triggered anomalies",
        anomaliesEmpty: "None — only random weather variability.",
        anomalyState: { active: "active", planned: "planned", finished: "finished" },
        anomalyEndToday: "End today",
        anomalyDelete: "Delete",
        anomalyLonger: "One day longer",
        anomalyShorter: "One day shorter",
        anomalyNowManual: "Today: triggered anomaly {v}°C",
        anomalyNowRandom: "Today: random air mass {v}°C",
        anomalyNowNone: "Today: no anomaly (manual weather)",
        anomalyBad: "Invalid anomaly.",
        anomalyBadDate: "Invalid start date.",
        anomalyBadDays: "Duration: a whole number from 1 to 365 days.",
        anomalyBadValue: "Strength: a number from −20 to +20°C.",
        anomalyBadWeather: "Unknown weather.",
        anomalyWeatherBoth: "Choose both cloud cover and wind, or leave both as “random”.",
        anomalyTooMany: "At most {maks} anomalies.",
        randomAnomalies: { heatWave: "🔥 Random heat wave (summer)", coldWave: "❄️ Random cold wave (winter)" },
        paramAnomalyRange: "{typ}: “from” ({min}) is larger than “to” ({max})",
        randomAnomaliesTitle: "Chance of random waves",
        randomAnomaliesHint: "Each season, with this chance, one wave occurs with a random start, duration and strength (ranges in the “Parameters” tab). 0% turns waves off. Changing this resets the simulation to turn 0.",
        randomChance: "{typ} [% per season]",
        randomApply: "Apply chance",
        randomThisYear: "Random waves in {rok}",
        randomNone: "No wave drawn this year.",
        anomalyNowRandomWave: "Today: random wave {v}°C",
        anomalyRandomLabel: "random",
        loadBadAnomalies: "invalid anomalies in the file",
        paramsTab: "Parameters",
        paramsTitle: "Model parameters",
        paramsIntro: "You can change every number of the model here. Default values come from the literature or are marked as assumptions in docs/model.md; values changed by hand have no source, so use them for experiments and sensitivity analysis. Applying changes resets the simulation to turn 0. Heights only affect newly created fields.",
        paramsApply: "Apply",
        paramsReset: "Defaults",
        paramsResetTitle: "Restore all parameters to their default values",
        paramsSave: "💾 Save",
        paramsSaveTitle: "Save the changed parameters to a JSON file (the same \"parametry\" field works in scenarios)",
        paramsLoad: "📂 Load",
        paramsLoadTitle: "Load parameters from a JSON file and apply them",
        paramsGroups: {
            tlo: "Climate background",
            wymiana: "Heat exchange and suburban area",
            pogoda: "Weather",
            anomalie: "Random heat and cold waves",
            progi: "Thresholds and shadow",
            materialy: "Roof and pavement materials",
            teren: "Terrain types"
        },
        paramsNone: "All parameters have their default values.",
        paramsChanged: "Changed parameters: {n}.",
        paramsPending: "There are unapplied changes — click \"Apply\".",
        paramsApplied: "Applied. Changed parameters: {n}. The simulation is back at turn 0.",
        paramsLoaded: "Parameters loaded from the file. Changed parameters: {n}.",
        paramDefault: "default: {v}",
        confirmParams: "Apply the parameters?\nThe simulation will return to turn 0: temperature history and charts will be cleared. The city and districts stay.",
        paramsStatus: "⚙️ Changed parameters: {n}",
        paramsStatusTitle: "The model runs with parameters changed by hand (Parameters tab)",
        paramBadFile: "the file does not contain a parameter object { \"id\": number }",
        paramUnknown: "unknown parameter \"{id}\"",
        paramOutOfRange: "\"{id}\" = {wartosc}: allowed from {min} to {max}",
        paramOutOfRangeInt: "\"{id}\" = {wartosc}: a whole number from {min} to {max} is allowed",
        paramHeights: "{teren}: minimum height ({min} m) is greater than maximum height ({max} m)",
        paramWeights: "weather draw weights ({grupa}) cannot all be 0",
        paramUnstable: "k = {k} makes the model unstable with these inertias and neighbour weights; the largest allowed k is {maks}",
        paramsErrorPrefix: "Not applied",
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
        expertParams: "Parameters changed by hand",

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
        loadBadParams: "invalid model parameters in the file ({powod})",

        importQgis: "🗺️ QGIS import",
        importQgisTitle: "Load a 100 m grid from QGIS (CSV or GeoJSON): land cover and height in every cell",
        importErrorPrefix: "Could not import the grid",
        importOk: "Imported the QGIS grid ({n} cells, seed {ziarno}).",
        importRescaled: "Coverage rescaled to 100% in {liczba} cells (largest deviation {maks} pp).",
        importNoHeight: "No height column — heights drawn from the seed.",
        importBadFile: "not a CSV or GeoJSON (FeatureCollection) file",
        importBadCount: "expected {n} cells ({bok} × {bok} grid), the file has {jest}",
        importNoCoverage: "no coverage columns; name them after terrain types ({typy}), optionally with the _pc suffix",
        importNoPosition: "cannot locate cell #{nr}: needs left/top/right/bottom columns, GeoJSON geometry or row/col",
        importBadCellSize: "cell #{nr} is {bok} wide instead of {oczekiwany} m — is the layer in a metric CRS (EPSG:2180)?",
        importOffGrid: "cell #{nr} does not lie on the {n} × {n} grid",
        importDuplicate: "two cells at the same place (row {wiersz}, column {kolumna})",
        importBadValue: "invalid value in column \"{kolumna}\" of cell #{nr}: {wartosc}",
        importEmptyCell: "cell #{nr} has no coverage (all shares empty or 0)",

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
