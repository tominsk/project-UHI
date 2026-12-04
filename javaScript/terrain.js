// =====================================================================
// terrain.js — dane typów terenu i dzielnic + operacje na pokryciu
//
// Każdy typ terenu opisuje się wyłącznie danymi. Formularz pokrycia,
// lista wyboru, legenda i statystyki są generowane z tej tablicy,
// więc nowy typ (np. zielony dach, cmentarz) to jeden wpis tutaj
// + nazwy w translations.js (nazwa w danych, liczba mnoga w terrainPlural).
//
//   modyfikator       — wpływ na temperaturę własnego pola (°C)
//   wplywNaSasiadow   — wpływ na ośmiu sąsiadów (°C, ważony 1 / 0.5).
//                       Wcześniej był to łańcuch 7 if-ów w policzWplywSasiadow().
//   zabudowa          — czy pole liczy się do "średniej wysokości zabudowy"
//   przepuszczalnoscWiatru, albedo, pojemnoscCieplna
//                     — zarezerwowane pod model wiatru, albedo i akumulacji
//                       ciepła (jeszcze nieużywane przez symulację)
// =====================================================================

const typyTerenu = [
    {
        id: "park",
        ikona: "🌳",
        nazwa: { pl: "Park", en: "Park" },
        kolor: "lightgreen",
        modyfikator: -2,
        wplywNaSasiadow: -0.5,
        zabudowa: false,
        minWysokosc: 0,
        maxWysokosc: 0,
        przepuszczalnoscWiatru: 1.0,
        albedo: 0.25,
        pojemnoscCieplna: 0.7
    },
    {
        id: "forest",
        ikona: "🌲",
        nazwa: { pl: "Las", en: "Forest" },
        kolor: "darkgreen",
        modyfikator: -4,
        wplywNaSasiadow: -1,
        zabudowa: false,
        minWysokosc: 8,
        maxWysokosc: 20,
        przepuszczalnoscWiatru: 0.6,
        albedo: 0.15,
        pojemnoscCieplna: 1.1
    },
    {
        id: "water",
        ikona: "🌊",
        nazwa: { pl: "Woda", en: "Water" },
        kolor: "deepskyblue",
        modyfikator: -5,
        wplywNaSasiadow: -1.5,
        zabudowa: false,
        minWysokosc: 0,
        maxWysokosc: 0,
        przepuszczalnoscWiatru: 1.0,
        albedo: 0.08,
        pojemnoscCieplna: 2.5
    },
    {
        id: "road",
        ikona: "🛣️",
        nazwa: { pl: "Droga", en: "Road" },
        kolor: "gray",
        modyfikator: 3,
        wplywNaSasiadow: 0,
        zabudowa: false,
        minWysokosc: 0,
        maxWysokosc: 0,
        przepuszczalnoscWiatru: 1.0,
        albedo: 0.08,
        pojemnoscCieplna: 2.5
    },
    {
        id: "house",
        ikona: "🏠",
        nazwa: { pl: "Dom jednorodzinny", en: "House" },
        kolor: "#d9c2a3",
        modyfikator: 2,
        wplywNaSasiadow: 0.2,
        zabudowa: true,
        minWysokosc: 6,
        maxWysokosc: 12,
        przepuszczalnoscWiatru: 0.8,
        albedo: 0.25,
        pojemnoscCieplna: 1.0
    },
    {
        id: "block",
        ikona: "🏢",
        nazwa: { pl: "Zabudowa średnia", en: "Mid-rise building" },
        kolor: "#b0b0b0",
        modyfikator: 4,
        wplywNaSasiadow: 0.4,
        zabudowa: true,
        minWysokosc: 15,
        maxWysokosc: 30,
        przepuszczalnoscWiatru: 0.6,
        albedo: 0.18,
        pojemnoscCieplna: 1.2
    },
    {
        id: "highrise",
        ikona: "🏙️",
        nazwa: { pl: "Zabudowa wysoka", en: "High-rise" },
        kolor: "#8e8e8e",
        modyfikator: 6,
        wplywNaSasiadow: 0.7,
        zabudowa: true,
        minWysokosc: 40,
        maxWysokosc: 100,
        przepuszczalnoscWiatru: 0.4,
        albedo: 0.15,
        pojemnoscCieplna: 1.4
    },
    {
        id: "skyscraper",
        ikona: "🌆",
        nazwa: { pl: "Wieżowiec", en: "Skyscraper" },
        kolor: "#606060",
        modyfikator: 8,
        wplywNaSasiadow: 1,
        zabudowa: true,
        minWysokosc: 100,
        maxWysokosc: 200,
        przepuszczalnoscWiatru: 0.25,
        albedo: 0.12,
        pojemnoscCieplna: 1.8
    },
    {
        id: "industrial",
        ikona: "🏭",
        nazwa: { pl: "Obszar przemysłowy", en: "Industrial Area" },
        kolor: "dimgray",
        modyfikator: 6,
        wplywNaSasiadow: 1,
        zabudowa: true,
        minWysokosc: 5,
        maxWysokosc: 30,
        przepuszczalnoscWiatru: 0.7,
        albedo: 0.10,
        pojemnoscCieplna: 1.7
    },
    {
        id: "plaza",
        ikona: "🏛️",
        nazwa: { pl: "Plac miejski", en: "City Plaza" },
        kolor: "#c9b28a",
        modyfikator: 5,
        wplywNaSasiadow: 0,
        zabudowa: false,
        minWysokosc: 0,
        maxWysokosc: 0,
        przepuszczalnoscWiatru: 1.0,
        albedo: 0.15,
        pojemnoscCieplna: 1.8
    }
];

const terenyPoId = Object.fromEntries(typyTerenu.map(teren => [teren.id, teren]));

// Dzielnice — na razie etykieta pola (bez wpływu na temperaturę).
// Nazwy w translations.js -> districts.
const typyDzielnic = ["cityCenter", "residential", "industrial", "green", "business"];

function znajdzTeren(id) {
    return terenyPoId[id];
}

function losujWysokosc(teren) {
    return losowaCalkowita(teren.minWysokosc, teren.maxWysokosc);
}

// Domyślne pokrycie nowo utworzonego pola danego typu (mieszane pokrycie).
// Typ bez szablonu (droga, plac) dostaje 100% samego siebie.
const SZABLONY_POKRYCIA = {
    house: () => {
        const dom = losowaCalkowita(70, 90);
        return { house: dom, road: 100 - dom };
    },
    block:      () => ({ block: 70, road: 20, park: 10 }),
    highrise:   () => ({ highrise: 70, road: 15, park: 10, plaza: 5 }),
    skyscraper: () => ({ skyscraper: 70, road: 15, plaza: 15 }),
    industrial: () => ({ industrial: 80, road: 20 }),
    park:       () => ({ park: 90, road: 10 }),
    forest:     () => ({ forest: 95, road: 5 }),
    water:      () => ({ water: 100 })
};

function generujPokrycie(typ) {
    const szablon = SZABLONY_POKRYCIA[typ];
    return szablon ? szablon() : { [typ]: 100 };
}

// Dominujący typ terenu w pokryciu { id: procent } (przy remisie — pierwszy)
function dominujacyTeren(pokrycie) {
    let najlepszy = null;

    for (const [id, procent] of Object.entries(pokrycie)) {
        if (!najlepszy || procent > najlepszy.procent) {
            najlepszy = { id, procent };
        }
    }

    return { teren: znajdzTeren(najlepszy.id), procent: najlepszy.procent };
}

// Średni wpływ pokrycia na temperaturę własnego pola (°C):
// suma modyfikatorów typów ważona udziałem procentowym.
function modyfikatorPokrycia(pokrycie) {
    let suma = 0;

    for (const [id, procent] of Object.entries(pokrycie)) {
        const teren = znajdzTeren(id);

        if (teren) {
            suma += teren.modyfikator * (procent / 100);
        }
    }

    return suma;
}

// średni wpływ pokrycia na temperaturę pól obok (°C)
// sama wpływu pola ważona udziałem procentowym
function wplywPokryciaNaSasiadow(
    pokrycie
) {

    let suma = 0;

    for (
        const [id, procent]
        of Object.entries(pokrycie)
    ) {

        const teren =
            znajdzTeren(id);

        if (teren) {

            suma +=
                teren.wplywNaSasiadow *
                procent / 100;
        }
    }

    return suma;
}

// --- Dzielnice: dane pomocnicze ---------------------------------------------

// Ikona typu dzielnicy (listy, legenda, karty statystyk).
const IKONY_DZIELNIC = {
    cityCenter: "🏛️",
    residential: "🏘️",
    industrial: "🏭",
    green: "🌳",
    business: "🏢"
};

// Rodzaj powierzchni każdego typu terenu — do struktury powierzchni w statystykach
// dzielnic (zieleń / woda / powierzchnie uszczelnione, razem 100%).
// Uproszczenie: dom jednorodzinny liczy się jako uszczelniony (zieleń przy domu
// trzeba oddać pokryciem, np. park 20%).
// Nowy typ terenu: dopisz tu wpis (bez wpisu liczy się jako uszczelniony).
const RODZAJE_POWIERZCHNI = ["zielen", "woda", "uszczelniona"];

const POWIERZCHNIA_TERENU = {
    park: "zielen",
    forest: "zielen",
    water: "woda",
    road: "uszczelniona",
    house: "uszczelniona",
    block: "uszczelniona",
    highrise: "uszczelniona",
    skyscraper: "uszczelniona",
    industrial: "uszczelniona",
    plaza: "uszczelniona"
};
