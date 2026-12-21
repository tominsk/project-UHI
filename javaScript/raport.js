// =====================================================================
// raport.js — symulacja wybranej liczby tur, z raportem CSV albo bez
//
// Tury liczy model (operacja "turyDoRaportu"), porcjami, żeby było widać
// postęp. W index.html wczytaj ten plik PO main.js.
// =====================================================================

const TUR_NARAZ = 30;              // po tylu turach odświeża się licznik postępu

// Nazwa z tłumaczeń bez emoji (czytelniejsze dane w arkuszu / QGIS).
function nazwaDoRaportu(klucz) {
    return bezEmoji(t(klucz));
}

// Liczba z przecinkiem dziesiętnym w wersji polskiej (polski Excel).
function liczbaDoRaportu(liczba, miejsca = 2) {
    const tekst = liczba.toFixed(miejsca);
    return stan.lang === "pl" ? tekst.replace(".", ",") : tekst;
}

function wierszRaportu(w) {
    return [
        w.ziarno,
        w.tura,
        w.data,
        nazwaDoRaportu("seasons." + w.pora),
        nazwaDoRaportu("phases." + w.faza),
        nazwaDoRaportu("clouds." + w.zachmurzenie),
        nazwaDoRaportu("winds." + w.wiatr),
        liczbaDoRaportu(w.tlo),
        liczbaDoRaportu(w.odniesienie),
        liczbaDoRaportu(w.srednia),
        liczbaDoRaportu(w.deltaSrednia),
        liczbaDoRaportu(w.min),
        liczbaDoRaportu(w.max),
        w.przegrzane,
        liczbaDoRaportu(w.procentPrzegrzanych, 1),
        liczbaDoRaportu(w.sredniaDnia),
        liczbaDoRaportu(w.deltaDnia),
        liczbaDoRaportu(w.sredniaNocy),
        liczbaDoRaportu(w.deltaNocy),
        w.upalne,
        w.tropikalne
    ];
}

function zbudujCsv(wiersze) {
    const naglowek = stan.lang === "pl"
        ? ["ziarno", "tura", "data", "pora_roku", "czesc_pory", "pogoda", "wiatr", "tlo_C", "odniesienie_C", "srednia_C", "deltaT_C",
           "minimum_C", "maksimum_C", "przegrzane_pola", "przegrzane_procent",
           "dzien_C", "deltaT_dzien_C", "noc_C", "deltaT_noc_C", "upalne_pola", "tropikalne_pola"]
        : ["seed", "turn", "date", "season", "season_part", "weather", "wind", "background_C", "reference_C", "average_C", "deltaT_C",
           "minimum_C", "maximum_C", "overheated_fields", "overheated_percent",
           "day_C", "deltaT_day_C", "night_C", "deltaT_night_C", "hot_day_fields", "tropical_night_fields"];

    return [naglowek, ...wiersze]
        .map(wiersz => wiersz.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";"))
        .join("\r\n");
}

function pobierzCsv(nazwa, tekst) {
    // BOM (\uFEFF): dzięki niemu Excel poprawnie czyta polskie znaki.
    pobierzBlob(nazwa, new Blob(["\uFEFF" + tekst], { type: "text/csv;charset=utf-8" }));      // eksport.js
}

// Bez raportu: symulacja przesuwa się o tyle tur, ile wpisano (100 -> tura 100).
// Z raportem: zawsze tyle wierszy, ile wpisano tur. W nowej symulacji pierwszym
// jest tura 0 (obecny stan), np. 100 -> tury 0–99. Później: kolejne tury.
// Mapa odświeża się dopiero na końcu.
async function symulujTury(przycisk, pole, zRaportem) {
    const liczbaTur = Number(pole.value);

    if (!Number.isInteger(liczbaTur) || liczbaTur < 1 || liczbaTur > CONFIG.MAKS_LICZBA_TUR) {
        pokazKomunikat(stan.lang === "pl"
            ? `Wpisz liczbę całkowitą od 1 do ${CONFIG.MAKS_LICZBA_TUR}`
            : `Enter a whole number from 1 to ${CONFIG.MAKS_LICZBA_TUR}`, "error");
        return;
    }

    // Zasłona blokuje klikanie w trakcie (edycja mapy zmieniłaby wyniki).
    const zaslona = document.createElement("div");
    zaslona.className = "simulation-overlay";          // skroty.js: klawisze też czekają
    zaslona.style.cssText =
        "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);color:#fff;" +
        "display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;font-size:24px";
    // Porcja tur jest krótka, więc przerwanie działa po chwili.
    let przerwane = false;
    const licznik = nowyWezel("div");
    const przerwij = nowyWezel("button", "", t("simulationStop"));
    const naEsc = (zdarzenie) => {
        if (zdarzenie.key === "Escape") {
            przerwij.click();
        }
    };

    przerwij.type = "button";
    przerwij.addEventListener("click", () => {
        przerwane = true;
        przerwij.disabled = true;
    });
    zaslona.append(licznik, przerwij);
    document.addEventListener("keydown", naEsc);
    document.body.append(zaslona);
    przycisk.blur();
    pole.blur();        // żeby Enter nie uruchomił drugiej symulacji
    przerwij.focus();

    const start = performance.now();

    try {
        const tury = [];

        while (tury.length < liczbaTur && !przerwane) {
            licznik.textContent = `${tury.length} / ${liczbaTur}`;

            const wynik = await zapytaj("turyDoRaportu", {
                ile: Math.min(TUR_NARAZ, liczbaTur - tury.length),
                odObecnej: zRaportem && tury.length === 0 && stan.tura === 0
            });

            if (!wynik.ok) {
                return;             // komunikat pokazał już api.js
            }

            tury.push(...wynik.wiersze);
        }

        if (!(await zapytaj("stan")).ok) {
            return;
        }

        // Przerwany raport nie byłby kompletny, więc plik nie powstaje.
        if (zRaportem && !przerwane) {
            const bok = stan.rozmiar;
            pobierzCsv(
                `raport_${bok}x${bok}_tury_${tury[0].ziarno}-${stan.tura}.csv`,
                zbudujCsv(tury.map(wierszRaportu))
            );
        }

        renderujWszystko();

        if (przerwane) {
            pokazKomunikat(t("simulationStopped", { n: stan.tura }));
            return;
        }

        const sekundy = ((performance.now() - start) / 1000).toFixed(1);
        const tekst = stan.lang === "pl"
            ? (zRaportem ? "Raport gotowy" : "Symulacja gotowa")
            : (zRaportem ? "Report ready" : "Simulation ready");
        pokazKomunikat(`${tekst} (${sekundy} s)`);
    } finally {
        zaslona.remove();
        document.removeEventListener("keydown", naEsc);
    }
}

// Pole z liczbą tur i przyciski obok "Następna tura".
(function dodajPrzyciskiSymulacji() {
    const pole = document.createElement("input");
    pole.type = "number";
    pole.min = "1";
    pole.max = String(CONFIG.MAKS_LICZBA_TUR);
    pole.step = "1";
    pole.value = String(stan.liczbaTur);

    const [symuluj, raport] = [false, true].map(zRaportem => {
        const przycisk = document.createElement("button");
        przycisk.type = "button";
        przycisk.className = el.nextTurnButton.className;
        przycisk.addEventListener("click", () => symulujTury(przycisk, pole, zRaportem));
        return przycisk;
    });

    const podpisz = () => {
        const pl = stan.lang === "pl";

        symuluj.textContent = pl ? "⏩ Symuluj" : "⏩ Simulate";
        raport.textContent = pl ? "📄 Symuluj + raport" : "📄 Simulate + report";
        pole.title = pl ? "Liczba tur do symulacji" : "Number of turns to simulate";
        pole.setAttribute("aria-label", pole.title);
    };

    podpisz();
    pole.addEventListener("input", () => {
        stan.liczbaTur = Number(pole.value);         // zła liczba nie wróci po odświeżeniu (ustawienia.js)
    });
    pole.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            symuluj.click();             // raport pobiera plik, więc tylko na wyraźne kliknięcie
        }
    });
    el.langButton.addEventListener("click", podpisz);
    el.nextTurnButton.after(pole, symuluj, raport);
})();
