// =====================================================================
// tests/wczytajModel.js — ładuje model (bez interfejsu) do Node
//
// Pliki w javaScript/ to zwykłe skrypty przeglądarki ze wspólnymi
// zmiennymi globalnymi, więc wczytujemy je w tej samej kolejności co
// index.html do jednego kontekstu vm. Każde wywołanie daje NOWY,
// niezależny model (osobny `stan`), więc testy sobie nie przeszkadzają.
// =====================================================================

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const PLIKI_MODELU = [
    "config.js", "utils.js", "terrain.js", "translations.js",
    "state.js", "simulation.js", "storage.js"
];

function wczytajModel() {
    const kontekst = vm.createContext({ console, Math });

    for (const plik of PLIKI_MODELU) {
        const sciezka = path.join(__dirname, "..", "javaScript", plik);
        vm.runInContext(fs.readFileSync(sciezka, "utf8"), kontekst, { filename: plik });
    }

    // const/let z globalnego zakresu skryptów nie są własnościami kontekstu —
    // wyciągamy je jawnie.
    return vm.runInContext(`({
        stan, CONFIG, STRUMIENIE, typyTerenu,
        nowaSymulacja, nastepnaTura, zmienTeren, zmienPoreRoku, cofnij, ponow,
        odswiez, krokCzasu, rozruch, ustawKlimat, odblokujKlimat,
        serializujStan, odtworzStan, losowaZ, poprawneZiarno
    })`, kontekst);
}

module.exports = { wczytajModel };
