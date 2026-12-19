// =====================================================================
// terrain.js — typy terenu, materiały i dzielnice po stronie interfejsu
//
// Same dane pochodzą z Pythona (uhi/teren.py, uhi/materialy.py) przez DANE.
// Nowy typ terenu dopisuje się tam; formularze, listy, legenda i statystyki
// pojawią się tutaj same.
// =====================================================================

const typyTerenu = DANE.typyTerenu;
const terenyPoId = Object.fromEntries(typyTerenu.map(teren => [teren.id, teren]));

// Typy do wyboru jako całe pole; droga jest tylko częścią pokrycia.
const typyPol = typyTerenu.filter(teren => !teren.tylkoPokrycie);

function znajdzTeren(id) {
    return Object.hasOwn(terenyPoId, id) ? terenyPoId[id] : undefined;
}

// Rodzaj materiału w polu ("dach", "nawierzchnia", "elewacja") -> lista do wyboru.
const MATERIALY = DANE.materialy;

// Klucze tłumaczeń dla rodzajów materiałów (MATERIALY).
const TEKSTY_MATERIALOW = {
    dach: { etykieta: "roofMaterial", nazwy: "roofs" },
    nawierzchnia: { etykieta: "pavementMaterial", nazwy: "pavements" },
    elewacja: { etykieta: "facadeMaterial", nazwy: "facades" }
};

// Czy pole o takim pokryciu ma w ogóle dachy, nawierzchnie albo elewacje (woda nie ma).
function maPowierzchnie(pokrycie, rodzaj) {
    return Object.entries(pokrycie).some(
        ([id, procent]) => procent > 0 && DANE.powierzchnieTerenu[id]?.[rodzaj]
    );
}

// --- Dzielnice ---------------------------------------------------------------
// Nazwy w translations.js -> districts.

const typyDzielnic = DANE.typyDzielnic;

const IKONY_DZIELNIC = {
    cityCenter: "🏛️",
    residential: "🏘️",
    industrial: "🏭",
    green: "🌳",
    business: "🏢"
};

// Kolejność odcinków na pasku struktury powierzchni dzielnicy.
const RODZAJE_POWIERZCHNI = ["zielen", "woda", "uszczelniona"];

// --- Gotowe miasta (uhi/miasta.py): { id, ikona, nazwa, opis, pola } -----------

function gotoweMiastoPoId(id) {
    return DANE.gotoweMiasta.find(miasto => miasto.id === id);
}
