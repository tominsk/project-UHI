// =====================================================================
// ekspercki.js — zakładka „Panel ekspercki”
//
//   „Skąd ta temperatura”  składniki temperatury docelowej: średnio w mieście
//                          albo w wybranym polu
//   „Stan modelu”          wielkości z równań (docs/model.md, p. 4) w tej turze
//
// Liczby pochodzą z modelu: pole.skladniki i stan.stanModelu (uhi/model.py,
// stan_modelu). Tu liczą się tylko różnice i długości pasków.
// =====================================================================

// Pogoda bywa kilkanaście razy silniejsza od wpływu terenu, dlatego każda
// grupa ma własną skalę pasków, podaną w nagłówku.
const GRUPY_SKLADNIKOW = [
    { tytul: "expertCommon", skladniki: ["anomalia", "zachmurzenie", "wiatr"] },
    { tytul: "expertLocal", skladniki: ["teren", "materialy", "sasiedzi", "cien"], lokalne: true }
];

const NAZWY_SKLADNIKOW = {
    anomalia: "tipAnomaly", zachmurzenie: "expertClouds", wiatr: "wind", teren: "tipTerrain",
    materialy: "tipMaterials", sasiedzi: "tipNeighbors", cien: "tipShade"
};

const NAJMNIEJSZA_SKALA = 0.1;      // °C; przy samych zerach paski zostają puste
const PROG_NATEZENIA = 0.05;        // |f_UHI − 1| poniżej: pogoda ani nie wzmacnia, ani nie osłabia

function renderujEksperta() {
    renderujSkladniki();
    renderujStanModelu();
}

// ---------------------------------------------------------------------
// Skąd ta temperatura
// ---------------------------------------------------------------------

function renderujSkladniki() {
    const zPola = stan.skladnikiPola;

    el.expertCity.classList.toggle("active", !zPola);
    el.expertField.classList.toggle("active", zPola);
    el.expertCity.setAttribute("aria-pressed", String(!zPola));
    el.expertField.setAttribute("aria-pressed", String(zPola));

    if (zPola && stan.aktywnePole === null) {
        el.expertComponents.replaceChildren(nowyWezel("p", "expert-note", t("noFieldSelected")));
        return;
    }

    const miasto = stan.stanModelu.skladniki;
    const pole = zPola ? stan.miasto[stan.aktywnePole] : null;
    const s = pole ? pole.skladniki : miasto;
    const temperatura = pole ? pole.temperatura : stan.statystyki.srednia;
    const wezly = [];

    if (pole) {
        wezly.push(nowyWezel("p", "expert-field", opisPolaEksperta(stan.aktywnePole)));
    }

    wezly.push(wierszSumy(t("tipBase"), `${fmt(s.baza, 2)}°C`));

    for (const grupa of GRUPY_SKLADNIKOW) {
        const porownanie = pole && grupa.lokalne ? miasto : null;      // reszta jest wszędzie taka sama
        const wartosci = grupa.skladniki.flatMap(id => porownanie ? [s[id], porownanie[id]] : [s[id]]);
        const skala = Math.max(NAJMNIEJSZA_SKALA, ...wartosci.map(Math.abs));

        const naglowek = nowyWezel("h4", "expert-group", t(grupa.tytul));
        naglowek.append(nowyWezel("span", "expert-scale", t("expertScale", { v: fmt(skala, 2) })));
        wezly.push(naglowek, ...grupa.skladniki.map(
            id => pasekSkladnika(t(NAZWY_SKLADNIKOW[id]), s[id], skala, porownanie && porownanie[id])));
    }

    const deltaT = temperatura - stan.statystyki.odniesienie;

    wezly.push(
        wierszSumy(t("targetTemperature"), `${fmt(s.docelowa, 2)}°C`, "expert-total"),
        wierszSumy(t("expertInertia"), `${fmtZnak(temperatura - s.docelowa, 2)}°C`),
        wierszSumy(t(pole ? "tipCurrent" : "expertAverage"), `${fmt(temperatura, 2)}°C`, "expert-total"),
        wierszSumy(t("expertDeltaT"), `${fmtZnak(deltaT, 2)}°C`)
    );

    if (pole) {
        wezly.push(nowyWezel("p", "expert-note", t("expertMarkerHint")));
    }

    el.expertComponents.replaceChildren(...wezly);
}

function wierszSumy(nazwa, wartosc, klasa = "") {
    const wiersz = nowyWezel("div", `expert-row ${klasa}`.trim());
    wiersz.append(nowyWezel("span", "", nazwa), nowyWezel("span", "expert-value", wartosc));

    return wiersz;
}

// Pasek od zera w środku: w prawo ogrzewa, w lewo chłodzi.
// srednia — wartość średnia miasta (kreska na pasku) albo null.
function pasekSkladnika(nazwa, wartosc, skala, srednia) {
    const element = nowyWezel("div", "expert-component");
    const tor = nowyWezel("div", "expert-track");
    const pasek = nowyWezel("span", wartosc < 0 ? "expert-bar cooler" : "expert-bar warmer");
    const dlugosc = Math.abs(wartosc) / skala * 50;

    pasek.style.width = `${dlugosc}%`;
    pasek.style.left = `${wartosc < 0 ? 50 - dlugosc : 50}%`;
    tor.append(pasek);
    element.append(wierszSumy(nazwa, `${fmtZnak(wartosc, 2)}°C`), tor);

    if (srednia !== null) {
        const kreska = nowyWezel("span", "expert-marker");
        kreska.style.left = `${50 + srednia / skala * 50}%`;
        tor.append(kreska);
        element.title = t("expertCityMean", { v: fmtZnak(srednia, 2) });
    }

    return element;
}

// ---------------------------------------------------------------------
// Stan modelu w tej turze
// ---------------------------------------------------------------------

function opisPolaEksperta(index) {
    const { teren } = stan.miasto[index];
    return `#${index} · ${teren.ikona} ${nazwaTerenu(teren)}`;
}

// Kliknięcie dodaje pole do zaznaczenia i pokazuje jego składniki.
function przyciskPola(index, wartosc) {
    const przycisk = nowyWezel("button", "expert-link", `${opisPolaEksperta(index)} · ${wartosc}°C`);

    przycisk.type = "button";
    przycisk.dataset.pole = index;
    przycisk.title = t("expertShowField");

    return przycisk;
}

function opisNatezenia(f) {
    const klucz = f > 1 + PROG_NATEZENIA ? "expertUhiStronger"
        : f < 1 - PROG_NATEZENIA ? "expertUhiWeaker" : "expertUhiNeutral";

    return `${fmt(f, 2)} — ${t(klucz)}`;
}

// Najliczniejsza grupa (domyślnie cały ląd) bez wyliczania nazw.
function opisBezwladnosci(grupy) {
    return grupy.map(({ b, tereny }, nr) => {
        const nazwy = grupy.length === 1 ? t("expertAllTerrains")
            : nr === 0 ? t("expertOtherTerrains")
                : tereny.map(id => nazwaTerenu(znajdzTeren(id))).join(", ");

        return `${nazwy}: ${fmt(b, 3)}`;
    });
}

function opisZmienionychParametrow() {
    const zmienione = Object.entries(stan.parametry).map(([id, wartosc]) =>
        `${opisParametru(id)} = ${fmtParametr(wartosc)} (${t("paramDefault", { v: fmtParametr(PARAMETRY_PO_ID[id].domyslna) })})`);

    return zmienione.length ? zmienione : ["—"];
}

function renderujStanModelu() {
    const m = stan.stanModelu;
    const s = stan.statystyki;
    const odchyleniePola = stan.miasto[m.najdalszePole].temperatura - stan.miasto[m.najdalszePole].skladniki.docelowa;

    // [nazwa, wartości (tekst albo przycisk, każda w osobnym wierszu), wyjaśnienie w dymku]
    const wiersze = [
        [t("date"), [`${fmtData(stan.kalendarz.data, stan.lang)} (${t("expertDayOfYear", { n: m.dzienRoku })})`]],
        [t("tipAnomaly"), [`${fmtZnak(stan.anomaliaDnia.wartosc, 2)}°C — ${t("expertAnomalySource." + stan.anomaliaDnia.zrodlo)}`]],
        [t("expertUhiFactor"), [opisNatezenia(m.natezenieUhi)], t("expertUhiFactorTitle")],
        [t("expertRural"), [t("expertRuralValue", {
            teraz: fmt(s.odniesienie, 2), cel: fmt(m.podmiejskaDocelowa, 2)
        })], t("expertRuralTitle")],
        [t("expertDistance"), [`${fmt(m.srednieOdchylenie, 2)}°C`], t("expertDistanceTitle")],
        [t("expertFarthest"), [przyciskPola(m.najdalszePole, fmtZnak(odchyleniePola, 2))], t("expertDistanceTitle")],
        [t("expertInertiaFactor"), opisBezwladnosci(m.bezwladnosc), t("expertInertiaFactorTitle")],
        [t("expertWarmup"), [m.iteracjeRozruchu || t("expertWarmupNone")], t("expertWarmupTitle")],
        [t("expertHottest"), [przyciskPola(s.maxIndeks, fmt(s.max, 2))]],
        [t("expertColdest"), [przyciskPola(s.minIndeks, fmt(s.min, 2))]],
        [t("expertParams"), opisZmienionychParametrow()]
    ];

    el.expertContent.replaceChildren(...wiersze.flatMap(([nazwa, wartosci, wyjasnienie]) => {
        const dt = nowyWezel("dt", "", nazwa);

        if (wyjasnienie) {
            dt.title = wyjasnienie;
            dt.classList.add("has-title");
        }

        return [dt, ...wartosci.map((wartosc) => {
            const dd = nowyWezel("dd");
            dd.append(wartosc);
            return dd;
        })];
    }));
}

function podlaczEksperta() {
    const pokaz = (zPola) => {
        stan.skladnikiPola = zPola;
        renderujSkladniki();
    };

    el.expertCity.addEventListener("click", () => pokaz(false));
    el.expertField.addEventListener("click", () => pokaz(true));

    el.expertContent.addEventListener("click", (zdarzenie) => {
        const przycisk = zdarzenie.target.closest("[data-pole]");

        if (!przycisk) {
            return;
        }

        const index = Number(przycisk.dataset.pole);

        if (!stan.zaznaczone.includes(index)) {
            stan.zaznaczone.push(index);
        }

        stan.aktywnePole = index;
        stan.skladnikiPola = true;
        wypelnijFormularzPokrycia();
        renderujWszystko();
        el.board.children[index].scrollIntoView({ block: "nearest", inline: "nearest" });
        el.expertCity.scrollIntoView({ block: "nearest" });
    });
}
