// =====================================================================
// api.js — rozmowa z modelem w Pythonie (uhi/serwer.py)
//
//   const wynik = await zapytaj("teren", { pola: [0, 1], typ: "park" });
//
// Wynik to { ok: true, ... } albo { ok: false, klucz, parametry }, gdzie
// klucz to klucz tłumaczenia. Jeśli odpowiedź zawiera stan modelu, trafia on
// od razu do obiektu stan; wywołujący tylko odświeża widok (render.js).
// =====================================================================

// Każde otwarcie strony ma własny model na serwerze.
const SESJA = Array.from(
    crypto.getRandomValues(new Uint8Array(16)),
    bajt => bajt.toString(16).padStart(2, "0")
).join("");

// Operacje, po których na mapie jest inne miasto: zaznaczenie traci sens.
const OPERACJE_NOWEGO_MIASTA = ["nowaSymulacja", "gotoweMiasto", "wczytaj", "importuj"];

// Zapytania idą po kolei: szybkie kliknięcia czekają na odpowiedź na poprzednie.
let ostatnieZapytanie = Promise.resolve();

function zapytaj(operacja, argumenty = {}) {
    const tresc = JSON.stringify(argumenty);        // od razu: zaznaczenie może się zmienić w kolejce
    const wynik = ostatnieZapytanie.then(() => wyslij(operacja, tresc));
    ostatnieZapytanie = wynik;

    return wynik;
}

// Nigdy nie zgłasza wyjątku: brak połączenia też jest wynikiem { ok: false }.
async function wyslij(operacja, tresc) {
    let wynik;

    try {
        const odpowiedz = await fetch("api/" + operacja, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Sesja": SESJA },
            body: tresc
        });
        wynik = await odpowiedz.json();
    } catch (blad) {
        wynik = { ok: false, klucz: "serwerBrak" };
    }

    if (!wynik.ok) {
        // Błędy serwera (nie modelu) dotyczą każdej operacji — pokazujemy je tutaj.
        if (wynik.klucz.startsWith("serwer")) {
            pokazKomunikat(opisBledu(wynik), "error");
        }

        return wynik;
    }

    if (wynik.stan || operacja === "turyDoRaportu") {
        zaplanujAutozapis();                 // autozapis.js
    }

    if (wynik.stan) {
        przyjmijStan(wynik.stan);

        if (OPERACJE_NOWEGO_MIASTA.includes(operacja)) {
            stan.zaznaczone = [];
            stan.aktywnePole = null;
            stan.obszarBadany = [];          // warianty dotyczyły poprzedniego miasta
            stan.wynikWariantow = null;
            stan.nazwaMiasta = null;
            stan.przypiete = [];
            stan.drogi = [];
        }
    }

    return wynik;
}

// Rośnie z każdym nowym stanem modelu: dane pobierane osobno (porownanie.js)
// wiedzą dzięki temu, że są nieaktualne.
let numerStanu = 0;

function przyjmijStan(nowy) {
    numerStanu++;

    for (const pole of nowy.miasto) {
        pole.teren = znajdzTeren(pole.teren);
    }

    Object.assign(stan, nowy);
}

// Komunikat błędu w języku interfejsu: nazwy zamiast identyfikatorów,
// liczby z przecinkiem po polsku.
function opisBledu({ klucz, parametry = {}, przyczyna, komunikat }) {
    const opisane = { komunikat };

    for (const [nazwa, wartosc] of Object.entries(parametry)) {
        if (nazwa === "id") {
            opisane.id = opisParametru(wartosc);
        } else if (nazwa === "teren") {
            opisane.teren = nazwaTerenu(znajdzTeren(wartosc));
        } else if (nazwa === "grupa") {
            opisane.grupa = t(wartosc === "zachmurzenie" ? "weather" : "wind").toLowerCase();
        } else if (nazwa === "typ") {
            opisane.typ = t("randomAnomalies." + wartosc);
        } else if (nazwa === "powod" && przyczyna) {
            opisane.powod = opisBledu(przyczyna);
        } else {
            opisane[nazwa] = typeof wartosc === "number" ? fmtParametr(wartosc) : wartosc ?? "—";
        }
    }

    const tekst = t(klucz, opisane);

    return tekst === klucz && komunikat ? komunikat : tekst;     // brak tłumaczenia
}
