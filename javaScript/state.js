// =====================================================================
// state.js — jedyny obiekt stanu strony
//
// Część "model" to kopia stanu modelu z serwera (uhi/aplikacja.py,
// stan_dla_strony). Zmienia ją tylko przyjmijStan() w api.js — strona
// niczego w niej nie poprawia sama. Część "interfejs" należy do strony.
// =====================================================================

const stan = {
    // --- model (z serwera) ---

    rozmiar: CONFIG.ROZMIAR_MIASTA,      // liczba pól w boku siatki
    tura: 0,
    kalendarz: null,         // { data ("RRRR-MM-DD"), rok, pora, faza }
    ziarno: 0,

    // Siatka pól, wiersz po wierszu od północy. Pole:
    // { teren (wpis z typyTerenu), pokrycie, materialy: { dach, nawierzchnia, elewacja },
    //   wysokosc, district, wCieniu, temperatura (średnia dobowa),
    //   temperaturaDnia (maksimum), temperaturaNocy (minimum), skladniki, historiaTemperatur }
    // skladniki.docelowa — temperatura, do której pole dąży w kolejnych turach;
    // district = id dzielnicy z stan.dzielnice albo null.
    miasto: [],

    // Dzielnice: { id, typ, numer, nazwa, kolor }. nazwa "" = nazwa domyślna
    // z typu i numeru ("Mieszkaniowa 2").
    dzielnice: [],

    klimat: null,            // { zachmurzenie, wiatr, reczny }

    // Anomalie wywołane ręcznie i losowe fale bieżącego roku:
    // { id, typ, start, koniec, dni, wartosc, pogoda: null | { zachmurzenie, wiatr } }
    anomalie: [],
    losoweFale: [],
    anomaliaDnia: null,      // { wartosc, zrodlo: "wywolana" | "fala" | "losowa" | "brak" }

    georeferencja: null,     // położenie siatki (tylko mapa z importu QGIS)
    parametry: {},           // parametry różne od domyślnych: { id: wartość }
    historiaMiasta: [],      // [{ tura, temperatura }] — średnia miasta
    // Zakładka "Panel ekspercki" (uhi/model.py, stan_modelu): { dzienRoku, natezenieUhi, skladniki (średnie
    // miasta), podmiejskaDocelowa, srednieOdchylenie, najdalszePole, bezwladnosc, iteracjeRozruchu }
    stanModelu: null,
    statystyki: null,
    statystykiDzielnic: null, // { dzielnice: { id: statystyki albo null }, bezDzielnicy }
    moznaCofnac: false,
    moznaPonowic: false,

    // --- interfejs ---

    lang: "pl",
    zaznaczone: [],          // indeksy zaznaczonych pól (cel operacji edycji)
    obszarBadany: [],        // pola obszaru wariantów (warianty.js); zostaje po edycjach
    warianty: [],            // [{ nazwa, edycje }] — jak w uhi/warianty.py
    wynikWariantow: null,    // odpowiedź operacji "warianty" + { ziarna, tury, obszar }
    aktywnePole: null,       // ostatnio kliknięte pole (pokazywane w panelu "Pole")
    widok: "terrain",        // "terrain" | "temperature" | "districts"
    poraDoby: "mean",        // temperatura na mapie i wykresach miasta: "mean" | "day" | "night"
    panel: "analysis",       // aktywna zakładka prawego panelu
    wykresyNalozone: false,  // zakładka "Wykresy": serie miasta na jednym wykresie
    wykresyWidoczne: ["srednia", "tlo", "max", "min"],   // serie na wykresie nałożonym
    porownanieDelta: true,   // zakładka "Wykresy": przypięte pola jako ΔT, a nie temperatura
    skladnikiPola: false,    // zakładka "Panel ekspercki": składniki wybranego pola zamiast średniej miasta
    panelLewy: "edit",       // aktywna karta lewego panelu: "edit" | "districts" | "weather" | "generator" | "params"
    lewyZwiniety: false,     // schowane panele (panele.js)
    prawyZwiniety: false,
    legendaWidoczna: true,
    dopasowanie: "szerokosc",   // mapa w oknie: "szerokosc" | "calosc" | null = własne przybliżenie (mapa.js)
    liczbaTur: 100,          // pole obok przycisku „Symuluj” (raport.js)
    menuPrzyStarcie: true,   // menu startowe po otwarciu strony (menu.js)
    przypiete: [],           // [{ index, nazwa, ukryte? }] — przypięte pola (przypiete.js); ukryte: bez linii na wykresie
    drogi: [],               // [{ klasa, punkty }] — drogi z QGIS na planszy (drogi.js)
    drogiWidoczne: true,
    nazwaMiasta: null,       // nazwa ostatniego zapisu albo wczytanego pliku, bez .json
    ostatniRzut: "-",
    rozmiarKomorki: CONFIG.DOMYSLNE_ROZMIARY_KOMORKI[CONFIG.ROZMIAR_MIASTA]
};
