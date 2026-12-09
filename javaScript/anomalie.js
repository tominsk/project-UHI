// =====================================================================
// anomalie.js — zakładka „Anomalie” (lewy panel): ręczne wywoływanie fal
// upałów i mrozów, zmiana ich siły, daty i czasu trwania.
//
// Logika modelu jest w simulation.js (dodajAnomalie, zmienAnomalie,
// usunAnomalie, zakonczAnomalieDzis); tu tylko formularz i lista.
// Każda zmiana zmienia temperatury DOCELOWE dnia — temperatury pól
// dochodzą do nich w kolejnych turach (bezwładność), więc fala upałów
// „rozkręca się” przez kilka dni.
// =====================================================================

const ELEMENTY_ANOMALII = [
    "anomalyPreset", "anomalyValue", "anomalyDays", "anomalyStart", "anomalyToday",
    "anomalyClouds", "anomalyWind", "anomalyAdd", "anomalyMessage", "anomalyNow", "anomaliesList"
];

function zbudujZakladkeAnomalii() {
    for (const id of ELEMENTY_ANOMALII) {
        el[id] = document.getElementById(id);

        if (!el[id]) {
            throw new Error("index.html: brak elementu o id: " + id);
        }
    }

    el.anomalyValue.min = String(-LIMITY_ANOMALII.MAKS_WARTOSC);
    el.anomalyValue.max = String(LIMITY_ANOMALII.MAKS_WARTOSC);
    el.anomalyDays.max = String(LIMITY_ANOMALII.MAKS_DNI);

    el.anomalyPreset.addEventListener("change", () => wypelnijFormularzAnomalii(el.anomalyPreset.value));
    // Data początku podąża za bieżącym dniem, dopóki użytkownik jej nie zmieni.
    el.anomalyStart.addEventListener("change", () => {
        el.anomalyStart.dataset.reczna = "1";
    });
    el.anomalyToday.addEventListener("click", () => {
        delete el.anomalyStart.dataset.reczna;
        el.anomalyStart.value = kalendarz().data;
    });
    el.anomalyAdd.addEventListener("click", dodajAnomalieZFormularza);
    el.anomalyValue.addEventListener("keydown", (z) => z.key === "Enter" && dodajAnomalieZFormularza());
    el.anomalyDays.addEventListener("keydown", (z) => z.key === "Enter" && dodajAnomalieZFormularza());

    // Zmiany na liście: pola mają data-id i data-pole, przyciski data-akcja.
    el.anomaliesList.addEventListener("change", (zdarzenie) => {
        const pole = zdarzenie.target;
        const id = Number(pole.dataset.id);

        if (!pole.dataset.pole) {
            return;
        }

        const wartosc = pole.dataset.pole === "start" ? pole.value : Number(pole.value);
        wykonajNaAnomalii(() => zmienAnomalie(id, { [pole.dataset.pole]: wartosc }));
    });

    el.anomaliesList.addEventListener("click", (zdarzenie) => {
        const przycisk = zdarzenie.target.closest("button[data-akcja]");

        if (!przycisk) {
            return;
        }

        const id = Number(przycisk.dataset.id);
        const akcja = przycisk.dataset.akcja;

        if (akcja === "usun") {
            wykonajNaAnomalii(() => usunAnomalie(id));
        } else if (akcja === "koniec") {
            wykonajNaAnomalii(() => zakonczAnomalieDzis(id));
        } else if (akcja === "dluzej" || akcja === "krocej") {
            const anomalia = stan.anomalie.find(a => a.id === id);
            wykonajNaAnomalii(() => zmienAnomalie(id, { dni: anomalia.dni + (akcja === "dluzej" ? 1 : -1) }));
        }
    });
}

function wypelnijFormularzAnomalii(wzorzec) {
    const w = WZORCE_ANOMALII[wzorzec];

    if (!w) {
        return;
    }

    el.anomalyValue.value = String(w.wartosc);
    el.anomalyDays.value = String(w.dni);
    el.anomalyClouds.value = w.pogoda ? w.pogoda.zachmurzenie : "";
    el.anomalyWind.value = w.pogoda ? w.pogoda.wiatr : "";
}

function pokazKomunikatAnomalii(tekst, rodzaj = "info") {
    el.anomalyMessage.textContent = tekst;
    el.anomalyMessage.className = "message " + rodzaj;
}

function wykonajNaAnomalii(operacja) {
    const wynik = operacja();

    pokazKomunikatAnomalii(wynik.ok ? "" : t(wynik.powod, { maks: LIMITY_ANOMALII.MAKS_LICZBA }), wynik.ok ? "info" : "error");
    renderujWszystko();
}

function dodajAnomalieZFormularza() {
    const chmury = el.anomalyClouds.value;
    const wiatr = el.anomalyWind.value;

    if (Boolean(chmury) !== Boolean(wiatr)) {
        pokazKomunikatAnomalii(t("anomalyWeatherBoth"), "error");
        return;
    }

    const opis = {
        wartosc: Number(el.anomalyValue.value),
        dni: Number(el.anomalyDays.value),
        pogoda: chmury ? { zachmurzenie: chmury, wiatr } : null
    };

    if (el.anomalyStart.value) {
        opis.start = el.anomalyStart.value;
    }

    if (el.anomalyValue.value.trim() === "") {
        opis.wartosc = NaN;
    }

    const wynik = dodajAnomalie(opis);

    if (wynik.ok) {
        const a = stan.anomalie.find(x => x.id === wynik.id);
        pokazKomunikatAnomalii(t("anomalyAdded", { od: fmtData(a.start, stan.lang), do: fmtData(koniecAnomalii(a), stan.lang) }), "ok");
        renderujWszystko();
    } else {
        pokazKomunikatAnomalii(t(wynik.powod, { maks: LIMITY_ANOMALII.MAKS_LICZBA }), "error");
    }
}

// Napisy zależne od języka (wzorce, opcje pogody).
function renderujListyAnomalii() {
    wypelnijSelect(el.anomalyPreset, Object.keys(WZORCE_ANOMALII).map(id => ({ wartosc: id, etykieta: t("anomalyPresets." + id) })));
    wypelnijSelect(el.anomalyClouds, [{ wartosc: "", etykieta: t("anomalyRandomWeather") },
        ...Object.keys(ZACHMURZENIE).map(id => ({ wartosc: id, etykieta: t("clouds." + id) }))]);
    wypelnijSelect(el.anomalyWind, [{ wartosc: "", etykieta: t("anomalyRandomWeather") },
        ...Object.keys(WIATR).map(id => ({ wartosc: id, etykieta: t("winds." + id) }))]);

    // Pierwsze wypełnienie formularza — dopiero gdy listy pogody mają opcje.
    if (!el.anomalyValue.value) {
        wypelnijFormularzAnomalii(el.anomalyPreset.value);
    }
}

function stanAnomalii(a) {
    const dzis = kalendarz().data;

    if (dzis < a.start) {
        return "planned";
    }

    return dzis > koniecAnomalii(a) ? "finished" : "active";
}

function renderujAnomalie() {
    if (!el.anomaliesList) {
        return;
    }

    const aktywne = aktywneAnomalie();
    const dzisiaj = anomaliaDnia();
    el.anomalyNow.textContent = t(aktywne.length ? "anomalyNowManual" : (stan.klimat.reczny ? "anomalyNowNone" : "anomalyNowRandom"),
        { v: fmtZnak(dzisiaj) });

    if (!el.anomalyStart.dataset.reczna || !el.anomalyStart.value) {
        el.anomalyStart.value = kalendarz().data;
    }

    if (!stan.anomalie.length) {
        el.anomaliesList.innerHTML = `<p class="hint">${t("anomaliesEmpty")}</p>`;
        return;
    }

    // Najpierw najwcześniejsze.
    const lista = [...stan.anomalie].sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id);

    el.anomaliesList.innerHTML = lista.map((a) => {
        const s = stanAnomalii(a);
        const ikona = a.wartosc >= 0 ? "🔥" : "❄️";
        const pogoda = a.pogoda
            ? `${t("clouds." + a.pogoda.zachmurzenie)}, ${t("winds." + a.pogoda.wiatr)}`
            : t("anomalyRandomWeather");

        return `
        <div class="anomaly-card ${s}">
            <div class="anomaly-head">
                <strong>${ikona} ${fmtZnak(a.wartosc)}°C</strong>
                <span class="anomaly-state">${t("anomalyState." + s)}</span>
            </div>
            <div class="anomaly-dates">${fmtData(a.start, stan.lang)} – ${fmtData(koniecAnomalii(a), stan.lang)}</div>
            <div class="anomaly-weather">${esc(pogoda)}</div>
            <div class="anomaly-fields">
                <label>${t("anomalyStart")}
                    <input type="date" data-id="${a.id}" data-pole="start" value="${a.start}">
                </label>
                <label>${t("anomalyValue")}
                    <input type="number" step="0.5" data-id="${a.id}" data-pole="wartosc" value="${a.wartosc}">
                </label>
                <label>${t("anomalyDays")}
                    <span class="anomaly-days">
                        <button data-akcja="krocej" data-id="${a.id}" title="${t("anomalyShorter")}">−</button>
                        <input type="number" min="1" step="1" data-id="${a.id}" data-pole="dni" value="${a.dni}">
                        <button data-akcja="dluzej" data-id="${a.id}" title="${t("anomalyLonger")}">+</button>
                    </span>
                </label>
            </div>
            <div class="anomaly-buttons">
                ${s === "active" ? `<button data-akcja="koniec" data-id="${a.id}">${t("anomalyEndToday")}</button>` : ""}
                <button data-akcja="usun" data-id="${a.id}">${t("anomalyDelete")}</button>
            </div>
        </div>`;
    }).join("");
}
