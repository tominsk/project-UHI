// =====================================================================
// seria.js — to samo miasto na kilku ziarnach i raport w Excelu
//
// Menu „Wiele ziaren”. Każde ziarno to osobny przebieg od tury 0, od tej samej
// daty i na tej samej mapie; różni się tylko pogoda. Liczy model na kopii
// miasta (operacja "przebiegZiarna"), więc mapa na stronie się nie zmienia.
// Plik: pierwszy arkusz to średnia z ziaren dla każdego dnia, potem arkusz
// na każde ziarno. W index.html wczytaj ten plik PO raport.js.
// =====================================================================

function pokazKomunikatSerii(tekst, rodzaj = "info") {
    el.seriesMessage.textContent = tekst;
    el.seriesMessage.className = "message " + rodzaj;
}

const liczbaWZakresie = (pole, maks) => {
    const liczba = Number(pole.value);
    return Number.isInteger(liczba) && liczba >= 1 && liczba <= maks ? liczba : null;
};

// Ziarna przebiegów: wpisane albo null (nowe losowe wybiera model). { ziarna } albo { blad }.
function ziarnaSerii() {
    const { ziarna: maks } = DANE.limitySerii;

    if (!el.seriesSeeds.value.trim()) {
        const ile = liczbaWZakresie(el.seriesCount, maks);
        return ile ? { ziarna: Array(ile).fill(null) } : { blad: t("seriesBadCount", { maks }) };
    }

    const ziarna = odczytajZiarna(el.seriesSeeds.value);         // warianty.js

    if (ziarna === null) {
        return { blad: t("variantsBadSeeds", { maks: DANE.maksZiarno }) };
    }

    return ziarna.length > maks ? { blad: t("seriesBadCount", { maks }) } : { ziarna };
}

// Arkusz z wierszy modelu; kolumny, których wiersze nie mają, są pomijane.
function arkuszSerii(nazwa, wiersze, srednia = false) {
    const kolumny = KOLUMNY_RAPORTU.filter(([klucz]) => klucz in wiersze[0]);
    const format = ([klucz, , , f]) => {
        if (f.startsWith("nazwa:")) {
            return "tekst";
        }

        return srednia && f === "calkowita" && klucz !== "tura" ? "liczba" : f;      // średnia liczba pól ma ułamek
    };

    return {
        nazwa,
        kolumny: kolumny.map(k => ({ nazwa: nazwaKolumnyRaportu(k), format: format(k) })),
        wiersze: wiersze.map(w => kolumny.map(k => wartoscRaportu(w, k)))
    };
}

async function uruchomSerie() {
    const { ziarna, blad } = ziarnaSerii();
    const dni = liczbaWZakresie(el.seriesDays, DANE.limitySerii.dni);

    if (blad || !dni) {
        pokazKomunikatSerii(blad ?? t("seriesBadDays", { maks: DANE.limitySerii.dni }), "error");
        return;
    }

    pokazKomunikatSerii("");

    const postep = pokazPostep();                                // raport.js
    const start = performance.now();

    // Błędy serwera pokazał już api.js.
    const zapytajSerie = async (operacja) => {
        const wynik = await operacja;

        if (!wynik.ok && !wynik.klucz.startsWith("serwer")) {
            pokazKomunikatSerii(opisBledu(wynik), "error");
        }

        return wynik.ok ? wynik : null;
    };

    try {
        const przebiegi = [];

        for (const ziarno of ziarna) {
            postep.pokaz(t("seriesProgress", { n: przebiegi.length + 1, ile: ziarna.length }));
            const wynik = await zapytajSerie(zapytaj("przebiegZiarna", { ziarno, dni }));

            if (!wynik) {
                return;
            }

            // Niepełny raport miałby średnią z innej liczby ziaren, więc plik nie powstaje.
            if (postep.przerwane) {
                pokazKomunikatSerii(t("seriesStopped"));
                return;
            }

            przebiegi.push(wynik.wiersze);
        }

        const srednia = await zapytajSerie(zapytaj("sredniaDzienna", { przebiegi }));
        const excel = srednia && await zapytajSerie(zapytaj("skoroszyt", {
            arkusze: [
                arkuszSerii(t("seriesMeanSheet"), srednia.wiersze, true),
                ...przebiegi.map(p => arkuszSerii(`${t("seed")} ${p[0].ziarno}`, p))
            ]
        }));

        if (!excel) {
            return;
        }

        const bajty = Uint8Array.from(atob(excel.plik), znak => znak.charCodeAt(0));
        const nazwa = nazwaPliku(`${stan.nazwaMiasta ?? t("exportCity")}_${t("seriesFile", { ziarna: ziarna.length, dni })}`);

        pobierzBlob(nazwa + ".xlsx", new Blob([bajty], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }));
        pokazKomunikatSerii(t("seriesDone", { s: fmt((performance.now() - start) / 1000, 1) }), "ok");
    } finally {
        postep.zamknij();
    }
}

(function podlaczSerie() {
    el.seriesCount.max = String(DANE.limitySerii.ziarna);
    el.seriesDays.max = String(DANE.limitySerii.dni);
    el.seriesRun.addEventListener("click", uruchomSerie);

    // Menu zamyka kliknięcie obok i Esc (Esc w trakcie liczenia tylko przerywa).
    document.addEventListener("click", (zdarzenie) => {
        if (!el.seriesMenu.contains(zdarzenie.target) && !zdarzenie.target.closest(".simulation-overlay")) {
            el.seriesMenu.open = false;
        }
    });
    el.seriesMenu.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Escape") {
            el.seriesMenu.open = false;
            el.seriesMenu.querySelector("summary").focus();
        }
    });
})();
