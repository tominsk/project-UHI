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

// Kolumny raportu: [klucz wiersza z modelu, nazwa pl, nazwa en, format, miejsca po przecinku].
// Format to format kolumny w Excelu (uhi/arkusz.py); "nazwa:grupa" to tekst z tłumaczeń.
const KOLUMNY_RAPORTU = [
    ["ziarno", "ziarno", "seed", "calkowita"],
    ["tura", "tura", "turn", "calkowita"],
    ["data", "data", "date", "data"],
    ["pora", "pora_roku", "season", "nazwa:seasons"],
    ["faza", "czesc_pory", "season_part", "nazwa:phases"],
    ["zachmurzenie", "pogoda", "weather", "nazwa:clouds"],
    ["wiatr", "wiatr", "wind", "nazwa:winds"],
    ["tlo", "tlo_C", "background_C", "liczba"],
    ["odniesienie", "odniesienie_C", "reference_C", "liczba"],
    ["srednia", "srednia_C", "average_C", "liczba"],
    ["deltaSrednia", "deltaT_C", "deltaT_C", "liczba"],
    ["min", "minimum_C", "minimum_C", "liczba"],
    ["max", "maksimum_C", "maximum_C", "liczba"],
    ["przegrzane", "przegrzane_pola", "overheated_fields", "calkowita"],
    ["procentPrzegrzanych", "przegrzane_procent", "overheated_percent", "liczba", 1],
    ["sredniaDnia", "dzien_C", "day_C", "liczba"],
    ["deltaDnia", "deltaT_dzien_C", "deltaT_day_C", "liczba"],
    ["sredniaNocy", "noc_C", "night_C", "liczba"],
    ["deltaNocy", "deltaT_noc_C", "deltaT_night_C", "liczba"],
    ["upalne", "upalne_pola", "hot_day_fields", "calkowita"],
    ["tropikalne", "tropikalne_pola", "tropical_night_fields", "calkowita"]
];

const nazwaKolumnyRaportu = ([, pl, en]) => stan.lang === "pl" ? pl : en;

// Wartość kolumny: liczba bez zmian, nazwa (pora roku, pogoda) w języku strony.
function wartoscRaportu(wiersz, [klucz, , , format]) {
    return format.startsWith("nazwa:") ? nazwaDoRaportu(`${format.slice(6)}.${wiersz[klucz]}`) : wiersz[klucz];
}

function wierszRaportu(w) {
    return KOLUMNY_RAPORTU.map((kolumna) => {
        const [, , , format, miejsca] = kolumna;
        const wartosc = wartoscRaportu(w, kolumna);
        return format === "liczba" ? liczbaDoRaportu(wartosc, miejsca) : wartosc;
    });
}

function zbudujCsv(wiersze) {
    return [KOLUMNY_RAPORTU.map(nazwaKolumnyRaportu), ...wiersze]
        .map(wiersz => wiersz.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";"))
        .join("\r\n");
}

function pobierzCsv(nazwa, tekst) {
    // BOM (\uFEFF): dzięki niemu Excel poprawnie czyta polskie znaki.
    pobierzBlob(nazwa, new Blob(["\uFEFF" + tekst], { type: "text/csv;charset=utf-8" }));      // eksport.js
}

// Zasłona z postępem i przyciskiem „Przerwij”. Blokuje klikanie w trakcie
// liczenia (edycja mapy zmieniłaby wyniki). Przerwanie działa po bieżącej porcji.
function pokazPostep() {
    const zaslona = nowyWezel("div", "simulation-overlay");          // skroty.js: klawisze też czekają
    const licznik = nowyWezel("div");
    const przerwij = nowyWezel("button", "", t("simulationStop"));
    const naEsc = (zdarzenie) => {
        if (zdarzenie.key === "Escape") {
            przerwij.click();
        }
    };
    const postep = {
        przerwane: false,
        pokaz: (tekst) => { licznik.textContent = tekst; },
        zamknij: () => {
            zaslona.remove();
            document.removeEventListener("keydown", naEsc);
        }
    };

    zaslona.style.cssText =
        "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);color:#fff;" +
        "display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;font-size:24px";
    przerwij.type = "button";
    przerwij.addEventListener("click", () => {
        postep.przerwane = true;
        przerwij.disabled = true;
    });
    zaslona.append(licznik, przerwij);
    document.addEventListener("keydown", naEsc);
    document.body.append(zaslona);
    przerwij.focus();

    return postep;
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

    const postep = pokazPostep();
    przycisk.blur();
    pole.blur();        // żeby Enter nie uruchomił drugiej symulacji

    const start = performance.now();

    try {
        const tury = [];

        while (tury.length < liczbaTur && !postep.przerwane) {
            postep.pokaz(`${tury.length} / ${liczbaTur}`);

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
        if (zRaportem && !postep.przerwane) {
            const bok = stan.rozmiar;
            pobierzCsv(
                `raport_${bok}x${bok}_tury_${tury[0].ziarno}-${stan.tura}.csv`,
                zbudujCsv(tury.map(wierszRaportu))
            );
        }

        renderujWszystko();

        if (postep.przerwane) {
            pokazKomunikat(t("simulationStopped", { n: stan.tura }));
            return;
        }

        const sekundy = ((performance.now() - start) / 1000).toFixed(1);
        const tekst = stan.lang === "pl"
            ? (zRaportem ? "Raport gotowy" : "Symulacja gotowa")
            : (zRaportem ? "Report ready" : "Simulation ready");
        pokazKomunikat(`${tekst} (${sekundy} s)`);
    } finally {
        postep.zamknij();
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
