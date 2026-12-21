// =====================================================================
// porownanie.js — zakładka „Wykresy”: przypięte pola na jednym wykresie
//
// Całą historię pól pamięta model (uhi/historia.py). Strona prosi tylko
// o przypięte pola i tylko wtedy, gdy wykres widać.
// =====================================================================

const KOLORY_PRZYPIETYCH = KOLORY_WARIANTOW.slice(1);        // bez białego: to kolor odniesienia

// { numer pola: [[tura, średnia dobowa, amplituda], ...] } i stan, którego dotyczy.
let historiaPrzypietych = {};
let kluczHistorii = "";

const kolorPrzypietego = nr => KOLORY_PRZYPIETYCH[nr % KOLORY_PRZYPIETYCH.length];
const widocznePrzypiete = () => stan.przypiete.filter(p => !p.ukryte);
const opisPrzypietego = p => p.nazwa ? `${p.nazwa} (#${p.index})` : t("fieldNumber", { n: p.index });

// Maksimum i minimum dobowe z amplitudy, jak w modelu. null = nieznane
// (tury sprzed wczytania pliku mogą mieć tylko średnią dobową).
function temperaturaZHistorii([, srednia, amplituda], pora) {
    if (pora === "mean") {
        return srednia;
    }

    return amplituda === null ? null : srednia + (pora === "day" ? amplituda : -amplituda) / 2;
}

function seriePorownania() {
    const poleTla = SERIE_MIASTA.find(s => s.id === "tlo").pola[stan.poraDoby];
    const tlo = new Map(stan.historiaMiasta.map(w => [w.tura, w[poleTla]]));

    return stan.przypiete.flatMap((p, nr) => p.ukryte ? [] : [{
        kolor: kolorPrzypietego(nr),
        nazwa: opisPrzypietego(p),
        punkty: (historiaPrzypietych[p.index] ?? []).flatMap((wpis) => {
            const temperatura = temperaturaZHistorii(wpis, stan.poraDoby);
            const odniesienie = stan.porownanieDelta ? tlo.get(wpis[0]) : 0;

            return temperatura === null || typeof odniesienie !== "number" ? []
                : [{ tura: wpis[0], wartosc: temperatura - odniesienie }];
        })
    }]);
}

async function pobierzHistoriePrzypietych() {
    const pola = stan.przypiete.map(p => p.index);
    const klucz = JSON.stringify([numerStanu, pola]);

    if (klucz === kluczHistorii) {
        return;                          // aktualna albo już w drodze
    }

    kluczHistorii = klucz;
    const wynik = await zapytaj("historiaPol", { pola });

    if (kluczHistorii !== klucz) {
        return;                          // w międzyczasie poszło nowsze zapytanie
    }

    if (wynik.ok) {
        historiaPrzypietych = wynik.historia;
        renderujPorownanie();
    } else {
        kluczHistorii = "";
    }
}

function renderujPorownanie() {
    const sa = stan.przypiete.length > 0;

    el.compareEmpty.hidden = sa;
    el.compareContent.hidden = !sa;
    el.compareDelta.checked = stan.porownanieDelta;
    el.compareTitle.textContent = `${t("compareTitle")} · ${t(TEKSTY_PORY[stan.poraDoby])}`;

    if (!sa || stan.panel !== "charts") {
        return;
    }

    el.compareSeries.replaceChildren(...stan.przypiete.map((p, nr) => {
        const etykieta = nowyWezel("label", "chart-series-option");
        const pole = nowyWezel("input");
        const probka = nowyWezel("span", "legend-swatch");

        pole.type = "checkbox";
        pole.checked = !p.ukryte;
        pole.addEventListener("change", () => {
            p.ukryte = !pole.checked;
            renderujPorownanie();
            el.compareSeries.querySelectorAll("input")[nr].focus();     // lista powstała od nowa
        });
        probka.style.background = kolorPrzypietego(nr);
        etykieta.append(pole, probka, nowyWezel("span", "", opisPrzypietego(p)));

        return etykieta;
    }));

    el.compareCsv.disabled = !widocznePrzypiete().length;
    rysujWykresSerii(el.compareChart, seriePorownania(), stan.porownanieDelta);
    pobierzHistoriePrzypietych();
}

function podlaczPorownanie() {
    el.compareDelta.addEventListener("change", () => {
        stan.porownanieDelta = el.compareDelta.checked;
        renderujPorownanie();
    });
    el.compareCsv.addEventListener("click", pobierzCsvPorownania);      // eksport.js
}
