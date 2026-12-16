// =====================================================================
// narzedzia/model.js — model symulatora w Node (bez interfejsu)
//
// Pliki w javaScript/ to zwykłe skrypty przeglądarki ze wspólnymi
// zmiennymi globalnymi, więc wczytujemy je w tej samej kolejności co
// index.html do jednego kontekstu vm. Kod modelu nie jest kopiowany ani
// przepisywany — Node i przeglądarka liczą dokładnie tym samym kodem.
//
// Każde wywołanie wczytajModel() daje NOWY, niezależny model (osobny
// `stan`), więc testy i kolejne symulacje serii sobie nie przeszkadzają.
//
// Używają go: tests/*.test.js i narzedzia/uruchom.js.
// =====================================================================

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const KATALOG_MODELU = path.join(__dirname, "..", "javaScript");

// Kolejność jak w index.html; bez plików interfejsu (dom, render, ui...).
const PLIKI_MODELU = [
    "config.js", "utils.js", "terrain.js", "materialy.js", "parametry.js", "translations.js",
    "state.js", "simulation.js", "miasta.js", "storage.js", "import.js"
];

// Nazwy udostępniane na zewnątrz. const/let z globalnego zakresu skryptów
// nie są własnościami kontekstu vm, więc trzeba je wymienić jawnie.
const EKSPORT = [
    "stan", "CONFIG", "WYMIANA_CIEPLA", "STRUMIENIE", "typyTerenu", "terenyPoId", "KLASY_LCZ", "modyfikatorTerenu", "ZACHMURZENIE", "WIATR", "POGODA",
    "pogodaDnia", "ANOMALIA", "anomaliaTemperatury",
    "WZORCE_ANOMALII", "dodajAnomalie", "zmienAnomalie", "usunAnomalie", "ustawAnomalie", "zakonczAnomalieDzis",
    "aktywneAnomalie", "anomaliaDnia", "LOSOWE_ANOMALIE", "losowaFala", "losoweFaleRoku", "losoweAnomalieDnia", "poZmianieAnomalii", "koniecAnomalii", "wspolczynnikUHI", "modyfikatorZachmurzenia", "modyfikatoryKlimatu",
    "GOTOWE_MIASTA", "LEGENDA_PLANU", "START_GOTOWYCH_MIAST", "polaPlanu", "wczytajGotoweMiasto",
    "nowaSymulacja", "nastepnaTura", "utworzDzielnice", "usunDzielnice", "przypiszDzielnice", "zmienTeren", "zastosujPokrycie", "zmienMaterialy", "zmienPoreRoku",
    "MATERIALY", "POWIERZCHNIE_TERENU", "WPLYW_ALBEDO", "modyfikatorMaterialow", "standardoweMaterialy",
    "importujZQgis", "parsujCsv", "cofnij", "ponow", "odswiez", "resetujDoTuryZero", "krokCzasu", "rozruch", "ustawKlimat", "odblokujKlimat",
    "PARAMETRY", "DOMYSLNE_PARAMETRY", "wartosciParametrow", "sprawdzParametry", "zastosujParametry", "KIERUNKI_SASIADOW",
    "kalendarz", "sprawdzUdzialy", "serializujStan", "odtworzStan",
    "losowaZ", "poprawneZiarno", "poprawnaData", "tloKlimatyczne", "KLIMAT_TLA", "temperaturaOdniesienia", "rownowagaPodmiejska"
];

function wczytajModel() {
    const kontekst = vm.createContext({ console, Math });

    for (const plik of PLIKI_MODELU) {
        const kod = fs.readFileSync(path.join(KATALOG_MODELU, plik), "utf8");
        vm.runInContext(kod, kontekst, { filename: plik });
    }

    const istniejace = EKSPORT.filter(
        nazwa => vm.runInContext(`typeof ${nazwa} !== "undefined"`, kontekst)
    );

    return vm.runInContext(`({ ${istniejace.join(", ")} })`, kontekst);
}

module.exports = { wczytajModel, PLIKI_MODELU };
