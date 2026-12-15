// =====================================================================
// state.js — jedyny obiekt stanu aplikacji
//
// Wcześniej: ~25 luźnych zmiennych globalnych (turn, miasto, lang,
// seasonModifier, windModifier, modyfikatorPogody, sredniaTemp,
// liczbaParkowGlobal, ...). Modyfikatory i statystyki trzymane obok
// kluczy pogody mogły się rozjechać — np. sezon "summer" z modyfikatorem 0
// zaraz po starcie. Teraz stan to same klucze, a wartości pochodne
// (modyfikatory, statystyki) liczy simulation.js.
// =====================================================================

const stan = {
    lang: "pl",
    tura: 0,
    dataStartowa: CONFIG.DATA_STARTOWA,   // data tury 0 ("RRRR-MM-DD"); data tury t = dataStartowa + t dni

    // Losowanie z ziarnem (utils.js). ziarno decyduje o wygenerowanym mieście
    // i pogodzie kolejnych dni; licznikEdycji to stan strumienia edycji
    // (ile liczb losowych zużyły dotąd edycje pól). Oba trafiają do zapisu.
    losowanie: {
        ziarno: 0,
        licznikEdycji: 0
    },

    // Siatka pól. Pole:
    // { teren, pokrycie, materialy: { dach, nawierzchnia }, wysokosc, district, wCieniu,
    //   temperatura, skladniki, historiaTemperatur }
    // temperatura — aktualna; skladniki.docelowa — do której dąży w krokach czasu
    // district = id dzielnicy z stan.dzielnice albo null (pole bez dzielnicy).
    miasto: [],

    // Dzielnice utworzone przez użytkownika: { id, typ, numer, nazwa, kolor }.
    //   typ    — jeden z typyDzielnic (np. "residential"); kilka dzielnic może mieć ten sam typ
    //   numer  — kolejny numer w obrębie typu (domyślna nazwa: "Mieszkaniowa 2")
    //   nazwa  — nazwa własna wpisana przez użytkownika albo "" (wtedy nazwa domyślna)
    //   kolor  — kolor w widoku "Dzielnice"
    dzielnice: [],
    nastepnyIdDzielnicy: 1,

    // Zaznaczenie
    zaznaczone: [],          // indeksy zaznaczonych pól (cel operacji edycji)
    aktywnePole: null,       // ostatnio kliknięte pole (pokazywane w panelu "Pole")

    // Klimat — same klucze; modyfikatory biorą się z tabel w config.js
    klimat: {
        zachmurzenie: "mediumClouds",
        wiatr: "mediumWind",
        reczny: false        // true = pogoda ustawiona ręcznie, nie losuje się w kolejnych turach
    },

    // Temperatura terenu podmiejskiego (brzeg siatki, odniesienie ΔT), °C.
    // Zmienia się z bezwładnością w krokach czasu jak pola miasta;
    // null = jeszcze nie policzona (rozruch ustawia ją na równowagową).
    temperaturaPodmiejska: null,

    // Anomalie wywołane ręcznie (zakładka „Anomalie”, simulation.js):
    // [{ id, start ("RRRR-MM-DD"), dni, wartosc (°C), pogoda: null | { zachmurzenie, wiatr } }].
    // Data zamiast numeru tury, więc anomalia zostaje na swoim miejscu
    // w kalendarzu także po „Resetuj do tury 0”.
    anomalie: [],
    nastepnyIdAnomalii: 1,

    // Położenie siatki w terenie — tylko dla mapy zaimportowanej z QGIS
    // (import.js), inaczej null: { uklad ("EPSG:2180" albo null),
    // x0, y0 (lewy górny róg siatki, jednostki układu), rozmiarPola (m) }.
    // Wiersz 0 to północny skraj siatki.
    georeferencja: null,

    // Parametry modelu zmienione ręcznie (parametry.js): { id: wartość },
    // tylko różne od domyślnych. {} = model z wartościami z config.js / terrain.js.
    parametry: {},

    iteracjeRozruchu: 0,     // ile kroków zajął ostatni rozruch (panel ekspercki)

    historiaMiasta: [],      // [{ tura, temperatura }] — średnia miasta
    cofnij: [],              // stos operacji do cofnięcia
    ponow: [],               // stos operacji do ponowienia

    statystyki: null,        // wynik obliczStatystyki()
    statystykiDzielnic: null, // wynik obliczStatystykiDzielnic()

    // Interfejs
    widok: "terrain",        // "terrain" | "temperature" | "districts"
    panel: "analysis",       // aktywna zakładka prawego panelu
    panelLewy: "tools",      // aktywna karta lewego panelu: "tools" | "generator" | "anomalies" | "params"
    ostatniRzut: "-",
    rozmiarKomorki: CONFIG.DOMYSLNY_ROZMIAR_KOMORKI
};
