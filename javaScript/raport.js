// =====================================================================
// raport.js — symulacja wybranej liczby tur i raport CSV
//
// Dodatek: nie zmienia modelu ani pozostałych plików. W index.html wczytaj
// go PO main.js. Korzysta z: stan, el, nastepnaTura(), kalendarz(), t(),
// renderujWszystko(), pokazKomunikat().
// =====================================================================

const DOMYSLNA_LICZBA_TUR = 100;
const MAKS_LICZBA_TUR = 3653;      // 10 lat symulacji (z latami przestępnymi)

// Nazwa z tłumaczeń bez emoji (czytelniejsze dane w arkuszu / QGIS).
function nazwaDoRaportu(klucz) {
    return t(klucz).replace(/[\p{Extended_Pictographic}️‍]/gu, "").trim();
}

// Liczba z przecinkiem dziesiętnym w wersji polskiej (polski Excel).
function liczbaDoRaportu(liczba, miejsca = 2) {
    const tekst = liczba.toFixed(miejsca);
    return stan.lang === "pl" ? tekst.replace(".", ",") : tekst;
}

function wierszRaportu() {
    const data = kalendarz();
    const s = stan.statystyki;

    return [
        stan.losowanie.ziarno,
        stan.tura,
        data.data,
        nazwaDoRaportu("seasons." + data.pora),
        nazwaDoRaportu("phases." + data.faza),
        nazwaDoRaportu("clouds." + stan.klimat.zachmurzenie),
        nazwaDoRaportu("winds." + stan.klimat.wiatr),
        liczbaDoRaportu(stan.miasto[0].skladniki.baza),
        liczbaDoRaportu(s.odniesienie),
        liczbaDoRaportu(s.srednia),
        liczbaDoRaportu(s.deltaSrednia),
        liczbaDoRaportu(s.min),
        liczbaDoRaportu(s.max),
        s.przegrzane,
        liczbaDoRaportu(s.procentPrzegrzanych, 1)
    ];
}

function zbudujCsv(wiersze) {
    const naglowek = stan.lang === "pl"
        ? ["ziarno", "tura", "data", "pora_roku", "czesc_pory", "pogoda", "wiatr", "tlo_C", "odniesienie_C", "srednia_C", "deltaT_C",
           "minimum_C", "maksimum_C", "przegrzane_pola", "przegrzane_procent"]
        : ["seed", "turn", "date", "season", "season_part", "weather", "wind", "background_C", "reference_C", "average_C", "deltaT_C",
           "minimum_C", "maximum_C", "overheated_fields", "overheated_percent"];

    return [naglowek, ...wiersze]
        .map(wiersz => wiersz.map(v => `"${String(v).replace(/"/g, '""')}"`).join(";"))
        .join("\r\n");
}

function pobierzCsv(nazwa, tekst) {
    // BOM (﻿) — dzięki niemu Excel poprawnie czyta polskie znaki.
    const url = URL.createObjectURL(new Blob(["﻿" + tekst], { type: "text/csv;charset=utf-8" }));
    const odnosnik = document.createElement("a");

    odnosnik.href = url;
    odnosnik.download = nazwa;
    document.body.append(odnosnik);
    odnosnik.click();
    odnosnik.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Zawsze tyle wierszy, ile wpisano tur. W nowej symulacji pierwszym jest
// tura 0 (obecny stan), np. 100 -> tury 0–99. Później: kolejne tury.
// Mapa odświeża się dopiero na końcu.
async function symulujZRaportem(przycisk, pole) {
    const liczbaTur = Number(pole.value);

    if (!Number.isInteger(liczbaTur) || liczbaTur < 1 || liczbaTur > MAKS_LICZBA_TUR) {
        pokazKomunikat(stan.lang === "pl"
            ? `Wpisz liczbę całkowitą od 1 do ${MAKS_LICZBA_TUR}`
            : `Enter a whole number from 1 to ${MAKS_LICZBA_TUR}`, "error");
        return;
    }

    // Zasłona blokuje klikanie w trakcie (edycja mapy zmieniłaby wyniki).
    const zaslona = document.createElement("div");
    zaslona.style.cssText =
        "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.6);color:#fff;" +
        "display:flex;align-items:center;justify-content:center;font-size:24px";
    document.body.append(zaslona);
    przycisk.blur();
    pole.blur();        // żeby Enter nie uruchomił drugiej symulacji

    const start = performance.now();

    try {
        const wiersze = stan.tura === 0 ? [wierszRaportu()] : [];

        while (wiersze.length < liczbaTur) {
            zaslona.textContent = `${wiersze.length} / ${liczbaTur}`;
            await new Promise(gotowe => setTimeout(gotowe, 0));   // pokaż postęp

            nastepnaTura();
            wiersze.push(wierszRaportu());
        }

        const bok = Math.round(Math.sqrt(stan.miasto.length));
        pobierzCsv(
            `raport_${bok}x${bok}_tury_${wiersze[0][0]}-${stan.tura}.csv`,
            zbudujCsv(wiersze)
        );

        renderujWszystko();

        const sekundy = ((performance.now() - start) / 1000).toFixed(1);
        pokazKomunikat(stan.lang === "pl"
            ? `Raport gotowy (${sekundy} s)`
            : `Report ready (${sekundy} s)`);
    } finally {
        zaslona.remove();
    }
}

// Pole z liczbą tur i przycisk obok "Następna tura".
(function dodajPrzyciskRaportu() {
    const pole = document.createElement("input");
    pole.type = "number";
    pole.min = "1";
    pole.max = String(MAKS_LICZBA_TUR);
    pole.step = "1";
    pole.value = String(DOMYSLNA_LICZBA_TUR);
    pole.style.width = "80px";

    const przycisk = document.createElement("button");
    przycisk.type = "button";
    przycisk.className = el.nextTurnButton.className;

    const podpisz = () => {
        const pl = stan.lang === "pl";

        przycisk.textContent = pl ? "📄 Symuluj + raport" : "📄 Simulate + report";
        pole.title = pl ? "Liczba tur do symulacji" : "Number of turns to simulate";
        pole.setAttribute("aria-label", pole.title);
    };

    const uruchomRaport = () => symulujZRaportem(przycisk, pole);

    podpisz();
    przycisk.addEventListener("click", uruchomRaport);
    pole.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            uruchomRaport();
        }
    });
    el.langButton.addEventListener("click", podpisz);
    el.nextTurnButton.after(pole, przycisk);
})();
