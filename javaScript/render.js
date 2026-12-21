// =====================================================================
// render.js — rysowanie interfejsu na podstawie stanu
//
// Funkcje tutaj tylko czytają `stan` i aktualizują DOM — niczego nie liczą
// (liczy model w Pythonie). Wcześniej obliczenia statystyk siedziały
// w ui.js, a odświeżanie panelu przy okazji przełączało zakładki i nadpisywało
// formularz pokrycia, co psuło pracę użytkownika po każdej turze.
// =====================================================================

let najechanePole = -1;
let licznikKomunikatu = null;

// Pora doby (stan.poraDoby) -> klucz tłumaczenia
const TEKSTY_PORY = { mean: "phaseMean", day: "phaseDay", night: "phaseNight" };


// ---------------------------------------------------------------------
// Pomocnicze
// ---------------------------------------------------------------------

// Kolor pola w widoku temperatury: według ΔT względem odniesienia dnia.
function kolorDeltaT(deltaT) {
    const skala = skalaDeltaT();

    for (const przedzial of skala) {
        if (deltaT < przedzial.do) {
            return przedzial.kolor;
        }
    }

    return skala[skala.length - 1].kolor;
}

function skalaDeltaT() {
    return stan.poraDoby === "mean" ? SKALA_DELTA_T : SKALA_DELTA_T_DOBA;
}

// Temperatura pola i terenu podmiejskiego w wybranej porze doby.
function temperaturaPola(pole, pora = stan.poraDoby) {
    return { mean: pole.temperatura, day: pole.temperaturaDnia, night: pole.temperaturaNocy }[pora];
}

function odniesieniePory(pora = stan.poraDoby) {
    const s = stan.statystyki;
    return { mean: s.odniesienie, day: s.odniesienieDnia, night: s.odniesienieNocy }[pora];
}

// "25.3°C (ΔT +0.2°C)"
function opisTemperatury(pole, pora) {
    const temperatura = temperaturaPola(pole, pora);
    return `${fmt(temperatura)}°C (ΔT ${fmtZnak(temperatura - odniesieniePory(pora))}°C)`;
}

// Liczba ze znakiem do legendy: -6 -> "−6", 0.5 -> "+0,5" (pl) / "+0.5" (en)
function fmtProg(liczba) {
    const tekst = (liczba > 0 ? "+" : liczba < 0 ? "−" : "") + String(Math.abs(liczba));
    return stan.lang === "pl" ? tekst.replace(".", ",") : tekst;
}

// "☀️ Małe zachmurzenie (+2°C)" — wpływ dzisiejszej pogody podaje model
// (zachmurzenie działa zależnie od pory roku).
function etykietaKlimatu(klucz, wartosc) {
    return `${t(klucz)} (${fmtMod(zaokraglij(wartosc, 1))}°C)`;
}

// ["🌳 Park: 90%", "🛣️ Droga: 10%"] — od największego udziału
function opisPokrycia(pole) {
    return Object.entries(pole.pokrycie)
        .sort((a, b) => b[1] - a[1])
        .map(([id, procent]) => {
            const teren = znajdzTeren(id);
            return `${teren.ikona} ${nazwaTerenu(teren)}: ${procent}%`;
        });
}

// "Biały (chłodny) dach (albedo 0,65)"; materiał standardowy bez albedo.
function nazwaMaterialu(rodzaj, id) {
    const { ikona, albedo: typowe } = MATERIALY[rodzaj][id];
    const albedo = typowe === null ? null : wartoscParametru(`materialy.${id}.albedo`);
    const nazwa = `${ikona} ${t(TEKSTY_MATERIALOW[rodzaj].nazwy + "." + id)}`;

    return albedo === null ? nazwa : `${nazwa} (albedo ${fmtParametr(albedo)})`;
}

// ["Dach: ...", "Nawierzchnia: ...", "Elewacja: ..."] — tylko powierzchnie, które pole ma.
function opisMaterialow(pole) {
    return Object.keys(MATERIALY)
        .filter(rodzaj => maPowierzchnie(pole.pokrycie, rodzaj))
        .map(rodzaj => `${t(TEKSTY_MATERIALOW[rodzaj].etykieta)}: ` +
            nazwaMaterialu(rodzaj, pole.materialy[rodzaj]));
}

// Dzielnica pola jako zwykły tekst ("🏘️ Mieszkaniowa 2" albo "Brak").
// Do innerHTML trzeba go przepuścić przez esc().
function opisDzielnicyPola(pole) {
    const dzielnica = dzielnicaPoId(pole.district);

    return dzielnica ? etykietaDzielnicy(dzielnica) : t("noDistrict");
}

// Skrót do budowania węzłów bez innerHTML.
function nowyWezel(tag, klasa, tekst) {
    const element = document.createElement(tag);

    if (klasa) {
        element.className = klasa;
    }

    if (tekst !== undefined) {
        element.textContent = tekst;
    }

    return element;
}

function wypelnijSelect(select, opcje) {
    const poprzednia = select.value;

    select.replaceChildren(...opcje.map(o => new Option(o.etykieta, o.wartosc)));

    if (opcje.some(o => o.wartosc === poprzednia)) {
        select.value = poprzednia;
    }
}

function pokazKomunikat(tekst, rodzaj = "info") {
    el.toast.textContent = tekst;
    el.toast.className = "toast " + rodzaj;
    el.toast.hidden = false;

    clearTimeout(licznikKomunikatu);
    licznikKomunikatu = setTimeout(() => { el.toast.hidden = true; }, 6000);
}

function pokazKomunikatPokrycia(tekst, rodzaj = "info") {
    el.coverageMessage.textContent = tekst;
    el.coverageMessage.className = "message " + rodzaj;
}

function pokazKomunikatMaterialow(tekst, rodzaj = "info") {
    el.materialsMessage.textContent = tekst;
    el.materialsMessage.className = "message " + rodzaj;
}

function pokazKomunikatGeneratora(tekst, rodzaj = "info") {
    el.generatorMessage.textContent = tekst;
    el.generatorMessage.className = "message " + rodzaj;
}


// ---------------------------------------------------------------------
// Język i listy zależne od języka
// ---------------------------------------------------------------------

function zastosujJezyk() {
    document.documentElement.lang = stan.lang;
    document.title = t("title");

    el.appTitle.textContent = "🌍 " + t("title");
    el.langButton.textContent = t("button");

    document.querySelectorAll("[data-i18n]").forEach((wezel) => {
        wezel.textContent = t(wezel.dataset.i18n);
    });

    document.querySelectorAll("[data-i18n-title]").forEach((wezel) => {
        wezel.title = t(wezel.dataset.i18nTitle);
    });

    [...el.coverageRows.querySelectorAll("label"), ...el.fieldCoverageRows.querySelectorAll("label"), ...el.generatorRows.querySelectorAll("label")].forEach((etykieta) => {
        const teren = znajdzTeren(etykieta.dataset.terrain);
        etykieta.textContent = `${teren.ikona} ${nazwaTerenu(teren)}`;
    });

    renderujEtykietyParametrow();
}


// ---------------------------------------------------------------------
// Zakładka "Parametry" (parametry.js)
// ---------------------------------------------------------------------

// Liczba z przecinkiem dziesiętnym po polsku (bez zaokrąglania).
function fmtParametr(wartosc) {
    const tekst = String(wartosc);
    return stan.lang === "pl" ? tekst.replace(".", ",") : tekst;
}

function etykietaParametru(p) {
    const opis = p.etykieta[stan.lang] ?? p.etykieta.pl;
    return p.etykieta.tekst ? `${t(p.etykieta.tekst)} — ${opis}` : opis;
}

// Pełna nazwa parametru do komunikatów: typ terenu + etykieta.
function opisParametru(id) {
    const p = PARAMETRY_PO_ID[id];

    if (!p) {
        return id;
    }

    const teren = terenParametru(p);
    return teren ? `${nazwaTerenu(teren)} — ${etykietaParametru(p)}` : etykietaParametru(p);
}

function renderujEtykietyParametrow() {
    el.paramsGroups.querySelectorAll("summary[data-param-group]").forEach((naglowek) => {
        naglowek.textContent = t("paramsGroups." + naglowek.dataset.paramGroup);
    });

    el.paramsGroups.querySelectorAll("summary[data-terrain]").forEach((naglowek) => {
        const teren = znajdzTeren(naglowek.dataset.terrain);
        naglowek.textContent = `${teren.ikona} ${nazwaTerenu(teren)}`;
        naglowek.title = `LCZ ${teren.lcz} — ${teren.zrodloModyfikatora}`;
    });

    for (const p of PARAMETRY) {
        const etykieta = el.parametryWiersze[p.id].querySelector("label");
        etykieta.textContent = etykietaParametru(p);
        el.parametryWejscia[p.id].title = t("paramDefault", { v: fmtParametr(p.domyslna) });
    }
}

// Formularz pokazuje parametry, z którymi model liczy w tej chwili.
function wypelnijFormularzParametrow() {
    for (const p of PARAMETRY) {
        el.parametryWejscia[p.id].value = wartoscParametru(p.id);
    }

    renderujStanParametrow();
}

// Zmiany wpisane w formularzu: { id: wartość } tylko dla wartości różnych
// od domyślnych. Puste pole = wartość domyślna; tekst, którego nie da się
// odczytać jako liczby, zostaje jako NaN i odrzuci go model.
function odczytajParametryZFormularza() {
    const nadpisania = {};

    for (const p of PARAMETRY) {
        const tekst = el.parametryWejscia[p.id].value.trim();
        const wartosc = tekst === "" ? p.domyslna : Number(tekst);

        if (wartosc !== p.domyslna) {
            nadpisania[p.id] = wartosc;
        }
    }

    return nadpisania;
}

// Wyróżnia wiersze różne od wartości domyślnych i pisze, czy formularz
// różni się od parametrów, z którymi model liczy.
function renderujStanParametrow(komunikat, rodzaj = "info") {
    const wFormularzu = odczytajParametryZFormularza();
    const zastosowane = stan.parametry;

    for (const p of PARAMETRY) {
        el.parametryWiersze[p.id].classList.toggle("changed", p.id in wFormularzu);
        el.parametryWiersze[p.id].classList.toggle("pending", wFormularzu[p.id] !== zastosowane[p.id]);
    }

    // Grupa, w której coś zmieniono, też jest wyróżniona (widać to po zwinięciu).
    el.paramsGroups.querySelectorAll("details").forEach((sekcja) => {
        sekcja.classList.toggle("changed", Boolean(sekcja.querySelector(".param-row.changed")));
    });

    const oczekujace = PARAMETRY.some(p => wFormularzu[p.id] !== zastosowane[p.id]);

    if (komunikat === undefined) {
        const n = liczbaZmienionychParametrow();
        komunikat = oczekujace ? t("paramsPending") : (n ? t("paramsChanged", { n }) : t("paramsNone"));
        rodzaj = oczekujace ? "error" : "info";
    }

    el.paramsInfo.textContent = komunikat;
    el.paramsInfo.className = "message " + rodzaj;
}

// Listy wyboru powstają z danych (wcześniej: statyczne <option> w HTML bez
// placu miejskiego i drugi, pusty <select id="terrainSelect"> z tym samym id).
function renderujListy() {
    for (const lista of [el.terrainSelect, el.fieldTerrain]) {
        wypelnijSelect(lista, typyPol.map(teren => ({ wartosc: teren.id, etykieta: nazwaTerenu(teren) })));
    }

    renderujListeMaterialow();

    wypelnijSelect(
        el.cityPreset,
        DANE.gotoweMiasta.map(miasto => ({ wartosc: miasto.id, etykieta: `${miasto.ikona} ${miasto.nazwa[stan.lang]}` }))
    );

    for (const lista of [el.cityPresetSize, el.generatorSize]) {
        wypelnijSelect(lista, CONFIG.ROZMIARY_MIASTA.map(n => ({
            wartosc: String(n),
            etykieta: t("mapSizeOption", { n, km: fmt(n * CONFIG.ROZMIAR_POLA_M / 1000, 0) })
        })));
    }

    renderujPodgladGotowegoMiasta();

    // lista typów do tworzenia nowej dzielnicy
    // (lista utworzonych dzielnic: renderujListeDzielnic())
    wypelnijSelect(
        el.districtTypeSelect,
        typyDzielnic.map(id => ({ wartosc: id, etykieta: `${IKONY_DZIELNIC[id]} ${t("districts." + id)}` }))
    );

    el.districtName.placeholder = t("districtNamePlaceholder");

    wypelnijSelect(
    el.weatherSelect,
    DANE.zachmurzenie.map(id => ({wartosc: id,etykieta: t("clouds." + id)}))
    );

    wypelnijSelect(
    el.windSelect,
    DANE.wiatr.map(id => ({wartosc: id,etykieta: t("winds." + id)}))
    );
}

// Listy materiałów pokazują albedo, które można zmienić w parametrach.
function renderujListeMaterialow() {
    const opcje = rodzaj => Object.keys(MATERIALY[rodzaj])
        .map(id => ({ wartosc: id, etykieta: nazwaMaterialu(rodzaj, id) }));

    for (const [select, rodzaj] of [[el.roofSelect, "dach"], [el.pavementSelect, "nawierzchnia"], [el.facadeSelect, "elewacja"]]) {
        wypelnijSelect(select, [{ wartosc: "", etykieta: t("materialKeep") }, ...opcje(rodzaj)]);
    }

    for (const [rodzaj, select] of Object.entries(listyMaterialowPola())) {
        wypelnijSelect(select, opcje(rodzaj));
    }
}

// Legenda widoku "Tereny" obok mapy: kolor pola i modyfikator terenu
// lato / zima (°C względem terenu podmiejskiego, LCZ D).
function renderujLegendeTerenow() {
    const wiersze = typyPol.map((teren) => {
        const wiersz = wierszLegendy(teren.kolor, `${teren.ikona} ${nazwaTerenu(teren)}`);

        wiersz.title = `LCZ ${teren.lcz}. ${teren.zrodloModyfikatora}`;
        wiersz.lastChild.append(nowyWezel("small", "",
            `${t("summerShort")} ${fmtMod(wartoscParametru(`teren.${teren.id}.lato`))}, ` +
            `${t("winterShort")} ${fmtMod(wartoscParametru(`teren.${teren.id}.zima`))}°C`));

        return wiersz;
    });

    el.terrainLegend.replaceChildren(...wiersze);
}

// Zakładka "Pogoda": o ile zachmurzenie i wiatr zmieniają temperaturę.
// Zimą wpływ ma przeciwny znak niż latem (uhi/klimat.py).
function renderujWplywPogody() {
    const opis = (nazwa, klucz) => {
        const modyfikator = wartoscParametru(`pogoda.${klucz}.modyfikator`);

        return `${t(nazwa + klucz)}: ${t("summerShort")} ${fmtMod(modyfikator)}, ` +
            `${t("winterShort")} ${fmtMod(-modyfikator)}°C`;
    };

    const linie = [
        ...DANE.zachmurzenie.map(klucz => opis("clouds.", klucz)),
        ...DANE.wiatr.map(klucz => opis("winds.", klucz))
    ];

    el.weatherEffects.replaceChildren(...linie.map(linia => nowyWezel("p", "", linia)));
}

function renderujLegende() {
    renderujLegendeTerenow();
    renderujWplywPogody();
}

// Legenda skali ΔT na mapie — z tej samej tabeli, której używa kolorowanie.
// Nagłówek podaje temperaturę odniesienia dnia, więc legenda zmienia się
// razem z datą i pogodą.
function renderujLegendeTemperatur() {
    const naglowek = document.createElement("div");
    naglowek.className = "legend-title";
    naglowek.textContent = stan.statystyki
        ? `${t(TEKSTY_PORY[stan.poraDoby])}: ${t("legendDeltaT", { t: fmt(odniesieniePory()) })}`
        : "ΔT";

    const skala = skalaDeltaT();
    const wiersze = skala.map((przedzial, i) => {
        const poprzedni = i === 0 ? null : skala[i - 1].do;

        let opis;

        if (poprzedni === null) {
            opis = `< ${fmtProg(przedzial.do)}°C`;
        } else if (przedzial.do === Infinity) {
            opis = `> ${fmtProg(poprzedni)}°C`;
        } else {
            opis = `${fmtProg(poprzedni)} … ${fmtProg(przedzial.do)}°C`;
        }

        const wiersz = document.createElement("div");
        wiersz.className = "legend-item";

        const probka = document.createElement("span");
        probka.className = "legend-swatch";
        probka.style.background = przedzial.kolor;

        const tekst = document.createElement("span");
        tekst.textContent = opis;

        wiersz.append(probka, tekst);

        return wiersz;
    });

    el.temperatureLegend.replaceChildren(naglowek, ...wiersze);
}

// Lista utworzonych dzielnic (cel przypisania / usunięcia). Pierwsza pozycja
// ("") oznacza brak dzielnicy — przypisanie jej odpina zaznaczone pola.
// Przy odświeżeniu zachowuje wybraną dzielnicę, o ile jeszcze istnieje.
function renderujListeDzielnic() {
    const opcje = [{ wartosc: "", etykieta: t("noDistrictOption") }];

    for (const dzielnica of stan.dzielnice) {
        opcje.push({
            wartosc: String(dzielnica.id),
            etykieta: `${etykietaDzielnicy(dzielnica)} (${stan.statystykiDzielnic.dzielnice[dzielnica.id]?.liczbaPol ?? 0})`
        });
    }

    wypelnijSelect(el.districtSelect, opcje);
    wypelnijSelect(el.fieldDistrict, [{ wartosc: "", etykieta: t("noDistrict") }, ...opcje.slice(1)]);
}

function wierszLegendy(kolor, opis) {
    const wiersz = nowyWezel("div", "legend-item");
    const probka = nowyWezel("span", "legend-swatch");

    probka.style.background = kolor;
    wiersz.append(probka, nowyWezel("span", "", opis));

    return wiersz;
}

// Legenda widoku "Dzielnice" na mapie: lista dzielnic + pola bez dzielnicy.
function renderujLegendeDzielnic() {
    const wiersze = stan.dzielnice.map(
        dzielnica => wierszLegendy(dzielnica.kolor, etykietaDzielnicy(dzielnica))
    );

    wiersze.push(wierszLegendy(KOLOR_BEZ_DZIELNICY, t("unassignedFields")));

    el.districtsLegend.replaceChildren(...wiersze);
}


// ---------------------------------------------------------------------
// Pasek stanu i lewy panel
// ---------------------------------------------------------------------

function renderujStatus() {
    const data = stan.kalendarz;
    const wplyw = stan.miasto[0].skladniki;     // tło i pogoda są takie same dla wszystkich pól

    el.yearInfo.textContent = `${t("date")}: ${fmtData(data.data, stan.lang)}`;
    el.turnInfo.textContent = `${t("turn")}: ${stan.tura}`;
    el.seasonInfo.textContent =
        `${t("season")}: ${t("seasons." + data.pora)} · ${t("phases." + data.faza)}`;
    el.weatherInfo.textContent =
        `${t("weather")}: ${etykietaKlimatu("clouds." + stan.klimat.zachmurzenie, wplyw.zachmurzenie)}`;
    el.windInfo.textContent =
        `${t("wind")}: ${etykietaKlimatu("winds." + stan.klimat.wiatr, wplyw.wiatr)}`;

    if (wplyw.anomalia) {
        el.weatherInfo.textContent += ` · ${t("anomaly")} ${fmtZnak(wplyw.anomalia)}°C`;
    }

    if (stan.klimat.reczny) {
        el.weatherInfo.textContent += ` 🔒 ${t("manualWeather")}`;
    }

    el.randomClimate.disabled = !stan.klimat.reczny;
    el.seedInfo.textContent = `${t("seed")}: ${stan.ziarno}`;

    const zmienione = liczbaZmienionychParametrow();
    el.paramsStatus.hidden = zmienione === 0;
    el.paramsStatus.textContent = t("paramsStatus", { n: zmienione });

    el.selectedInfo.textContent = `${t("selectedFields")}: ${stan.zaznaczone.length}`;
    el.districtSelectedInfo.textContent = el.selectedInfo.textContent;
    el.result.textContent = `${t("diceResult")}: ${stan.ostatniRzut}`;

    el.undoButton.disabled = !stan.moznaCofnac;
    el.redoButton.disabled = !stan.moznaPonowic;

    el.terrainViewButton.classList.toggle("active", stan.widok === "terrain");
    el.temperatureViewButton.classList.toggle("active", stan.widok === "temperature");
    el.districtsViewButton.classList.toggle("active", stan.widok === "districts");

    el.phaseMeanButton.classList.toggle("active", stan.poraDoby === "mean");
    el.phaseDayButton.classList.toggle("active", stan.poraDoby === "day");
    el.phaseNightButton.classList.toggle("active", stan.poraDoby === "night");
}

function odczytajPokrycieZFormularza(wejscia = el.pokrycieWejscia) {
    const pokrycie = {};

    for (const teren of typyTerenu) {
        pokrycie[teren.id] = Number(wejscia[teren.id].value) || 0;
    }

    return pokrycie;
}

function aktualizujSumePokrycia() {
    for (const [wejscia, opis] of [[el.pokrycieWejscia, el.coverageSum], [el.poleWejscia, el.fieldCoverageSum]]) {
        const suma = Object.values(odczytajPokrycieZFormularza(wejscia)).reduce((a, b) => a + b, 0);

        opis.textContent = `${t("coverageSum")}: ${zaokraglij(suma, 2)}%`;
        opis.classList.toggle("invalid", Math.abs(suma - 100) > 1e-6);
    }
}

// Opis i miniatura planu gotowego miasta wybranego na liście (uhi/miasta.py).
function renderujPodgladGotowegoMiasta() {
    const miasto = gotoweMiastoPoId(el.cityPreset.value);
    const n = Number(el.cityPresetSize.value);
    const bok = el.cityPresetPreview.width / n;
    const ctx = el.cityPresetPreview.getContext("2d");

    [...miasto.plany[n]].forEach((znak, i) => {
        ctx.fillStyle = znajdzTeren(DANE.legendaPlanu[znak]).kolor;
        ctx.fillRect((i % n) * bok, Math.floor(i / n) * bok, bok, bok);
    });

    el.cityPresetDescription.textContent = miasto.opis[stan.lang];
    el.cityPresetMessage.textContent = "";
}

// Udziały (%) typów terenu wpisane w generatorze. Puste pole to 0%.
function odczytajUdzialyZFormularza() {
    const udzialy = {};

    for (const teren of typyPol) {
        udzialy[teren.id] = Number(el.generatorWejscia[teren.id].value) || 0;
    }

    return udzialy;
}

function wypelnijFormularzGeneratora(udzialy) {
    for (const teren of typyPol) {
        el.generatorWejscia[teren.id].value = udzialy[teren.id] || 0;
    }

    renderujPodgladGeneratora();
    pokazKomunikatGeneratora("");
}

// Suma udziałów (z informacją, ile brakuje albo ile jest za dużo) i liczba
// pól każdego typu obok pola. Udziały sprawdza i dzieli na pola model; liczby
// pól widać tylko dla poprawnych udziałów.
let numerPodgladu = 0;

async function renderujPodgladGeneratora() {
    const numer = ++numerPodgladu;
    const udzialy = odczytajUdzialyZFormularza();
    const wynik = await zapytaj("podgladUdzialow", {
        udzialy,
        rozmiar: Number(el.generatorSize.value)
    });

    if (numer !== numerPodgladu) {
        return;             // w międzyczasie wpisano coś nowego
    }

    for (const teren of typyPol) {
        el.generatorLiczby[teren.id].textContent = wynik.ok ? "= " + wynik.liczby[teren.id] : "";
    }

    const suma = zaokraglij(Object.values(udzialy).reduce((a, b) => a + b, 0), 2);
    let tekst = `${t("coverageSum")}: ${suma}%`;

    if (wynik.klucz === "suma") {
        const roznica = zaokraglij(100 - suma, 2);

        tekst += roznica > 0
            ? ` — ${t("generatorMissing", { r: roznica })}`
            : ` — ${t("generatorExcess", { r: -roznica })}`;
    } else if (wynik.klucz === "wartosc") {
        tekst += ` — ${t("generatorInvalidValue")}`;
    }

    el.generatorSum.textContent = tekst;
    el.generatorSum.classList.toggle("invalid", !wynik.ok);
}

// Formularz pokazuje pokrycie aktywnego pola. Wywoływany tylko przy zmianie
// aktywnego pola / po edycji — nie przy każdej turze, żeby nie kasować
// wartości wpisanych przez użytkownika.
function wypelnijFormularzPokrycia() {
    const pole = stan.aktywnePole === null ? null : stan.miasto[stan.aktywnePole];

    for (const teren of typyTerenu) {
        el.pokrycieWejscia[teren.id].value = pole ? (pole.pokrycie[teren.id] || 0) : 0;
    }

    aktualizujSumePokrycia();
    pokazKomunikatPokrycia("");
}


// ---------------------------------------------------------------------
// Mapa
// ---------------------------------------------------------------------

function ustawRozmiarKomorki() {
    el.board.style.setProperty("--cell-size", stan.rozmiarKomorki + "px");
    el.board.classList.toggle("small-cells", stan.rozmiarKomorki < CONFIG.NAJMNIEJSZA_KOMORKA_Z_LICZBA);
}

function tekstTooltipu(index) {
    const pole = stan.miasto[index];
    const s = pole.skladniki;

    const linie = [
        `${t("tipCoverage")}:`,
        ...opisPokrycia(pole),
        ...opisMaterialow(pole),
        "",
        `${t("height")}: ${pole.wysokosc} m`
    ];

    if (pole.district !== null) {
        linie.push(`${t("district")}: ${opisDzielnicyPola(pole)}`);
    }

    linie.push(
        "",
        `${t("tipBase")}: ${fmt(s.baza)}°C`,
        ...(s.anomalia ? [`${t("tipAnomaly")}: ${fmtZnak(s.anomalia)}°C`] : []),
        `${t("tipTerrain")}: ${fmtZnak(s.teren)}°C`,
        ...(s.materialy ? [`${t("tipMaterials")}: ${fmtZnak(s.materialy)}°C`] : []),
        `${t("tipWeather")}: ${fmtZnak(s.zachmurzenie)}°C`,
        `${t("tipWind")}: ${fmtZnak(s.wiatr)}°C`,
        `${t("tipNeighbors")}: ${fmtZnak(s.sasiedzi)}°C`,
        `${t("tipHeatStorage")}: ${fmt(s.bezwladnosc * 100, 0)}%`
    );

    if (s.cien) {
        linie.push(`${t("tipShade")}: ${fmtZnak(s.cien)}°C`);
    }

    linie.push(
        `= ${fmt(s.docelowa)}°C (${t("tipTarget")})`,
        `${t("tipCurrent")}: ${opisTemperatury(pole, "mean")}`,
        `${t("phaseDay")}: ${opisTemperatury(pole, "day")}`,
        `${t("phaseNight")}: ${opisTemperatury(pole, "night")}`,
        "",
        `${t("tipRecent")}:`,
        ...pole.historiaTemperatur
            .slice(-5)
            .map(w => t("turnEntry", { n: w.tura, temp: fmt(w.temperatura) }))
    );

    return linie.join("\n");
}

// Osiem pól dookoła, z którymi pole wymienia ciepło (mniej przy krawędzi mapy).
function podswietlSasiadow(index) {
    const n = stan.rozmiar;
    const wiersz = Math.floor(index / n);
    const kolumna = index % n;

    for (let w = Math.max(0, wiersz - 1); w <= Math.min(n - 1, wiersz + 1); w++) {
        for (let k = Math.max(0, kolumna - 1); k <= Math.min(n - 1, kolumna + 1); k++) {
            if (w !== wiersz || k !== kolumna) {
                el.board.children[w * n + k].classList.add("influenced");
            }
        }
    }
}

function czyscPodswietlenie() {
    el.board.querySelectorAll(".influenced").forEach(k => k.classList.remove("influenced"));
}

// Kolor tła komórki zależy od widoku: typ terenu, temperatura albo dzielnica.
function kolorKomorki(pole, koloryDzielnic) {
    if (stan.widok === "temperature") {
        return kolorDeltaT(temperaturaPola(pole) - odniesieniePory());
    }

    if (stan.widok === "districts") {
        return koloryDzielnic.get(pole.district) || KOLOR_BEZ_DZIELNICY;
    }

    return pole.teren.kolor;
}

function renderujMape() {
    // Inny rozmiar mapy (nowe miasto, wczytany plik): nowe komórki i zoom,
    // przy którym mniej więcej mieści się całe miasto.
    if (el.board.children.length !== stan.miasto.length) {
        zbudujSiatke();
        najechanePole = -1;
        stan.rozmiarKomorki = CONFIG.DOMYSLNE_ROZMIARY_KOMORKI[stan.rozmiar];
    }

    ustawRozmiarKomorki();

    const zaznaczone = new Set(stan.zaznaczone);
    const obszar = new Set(stan.obszarBadany);
    const koloryDzielnic = new Map(stan.dzielnice.map(d => [d.id, d.kolor]));
    const komorki = el.board.children;

    stan.miasto.forEach((pole, index) => {
        const komorka = komorki[index];

        komorka.style.backgroundColor = kolorKomorki(pole, koloryDzielnic);
        komorka.textContent = fmt(temperaturaPola(pole));
        komorka.classList.toggle("selected", zaznaczone.has(index));
        komorka.classList.toggle("study-area", obszar.has(index));
        komorka.classList.toggle("shaded", pole.wCieniu);
    });

    // Tooltip pozostałych komórek liczy się leniwie przy najechaniu;
    // komórka pod kursorem odświeża się od razu.
    if (najechanePole >= 0) {
        komorki[najechanePole].title = tekstTooltipu(najechanePole);
    }

    el.terrainLegend.hidden = stan.widok !== "terrain";
    el.temperatureLegend.hidden = stan.widok !== "temperature";

    // Odniesienie zmienia się z każdym dniem i pogodą — legenda też.
    if (stan.widok === "temperature") {
        renderujLegendeTemperatur();
    }
    el.districtsLegend.hidden = stan.widok !== "districts";

    if (stan.widok === "districts") {
        renderujLegendeDzielnic();
    }
}


// ---------------------------------------------------------------------
// Prawy panel
// ---------------------------------------------------------------------

function renderujAnalize() {
    const s = stan.statystyki;

    el.avgTemp.textContent = fmt(s.srednia) + "°C";
    el.minTemp.textContent = fmt(s.min) + "°C";
    el.maxTemp.textContent = fmt(s.max) + "°C";
    el.uhiStats.textContent = `${s.przegrzane} (${fmt(s.procentPrzegrzanych)}%)`;
    el.uhiIntensity.textContent = fmtZnak(s.deltaSrednia) + "°C";

    el.dayTemp.textContent = fmt(s.sredniaDnia) + "°C";
    el.dayDelta.textContent = t("statDay", { dt: fmtZnak(s.deltaDnia) });
    el.nightTemp.textContent = fmt(s.sredniaNocy) + "°C";
    el.nightDelta.textContent = t("statNight", { dt: fmtZnak(s.deltaNocy) });
    el.hotFields.textContent = String(s.upalne);
    el.hotFieldsLabel.textContent = t("statHot", { prog: fmtParametr(wartoscParametru("progi.upal")) });
    el.tropicalFields.textContent = String(s.tropikalne);
    el.tropicalFieldsLabel.textContent = t("statTropical", { prog: fmtParametr(wartoscParametru("progi.nocTropikalna")) });

    el.terrainStats.innerHTML = typyTerenu
        .map(teren => `${teren.ikona} ${t("terrainPlural." + teren.id)}: ${fmt(s.udzialTerenu[teren.id])}%`)
        .join("<br>");

    el.buildingHeightInfo.textContent = s.sredniaWysokoscZabudowy === null
        ? `${t("buildingHeight")}: -`
        : `${t("buildingHeight")}: ${fmt(s.sredniaWysokoscZabudowy)} m`;

    const bokKm = stan.rozmiar * CONFIG.ROZMIAR_POLA_M / 1000;
    el.areaInfo.textContent = t("areaInfo", {
        bok: fmt(bokKm, 1),
        ha: fmt(s.powierzchniaHa, 0),
        pole: CONFIG.ROZMIAR_POLA_M
    });
}

// Edycja jednego pola (zakładka "Pole"): { rodzaj materiału: lista }.
function listyMaterialowPola() {
    return { dach: el.fieldRoof, nawierzchnia: el.fieldPavement, elewacja: el.fieldFacade };
}

// Wartości modelu ostatnio wpisane do sekcji formularza "Pole". Sekcja wypełnia
// się od nowa dopiero, gdy zmieni się pole albo jego dane — następna tura
// nie kasuje wartości wpisanych przez użytkownika.
let wypelnioneSekcjePola = {};

function renderujEdycjePola() {
    const index = stan.aktywnePole;
    el.fieldEdit.hidden = index === null;

    if (index === null) {
        wypelnioneSekcjePola = {};
        return;
    }

    const pole = stan.miasto[index];

    const sekcja = (nazwa, dane, wypelnij) => {
        const klucz = JSON.stringify([index, dane]);

        if (wypelnioneSekcjePola[nazwa] !== klucz) {
            wypelnioneSekcjePola[nazwa] = klucz;
            wypelnij();
        }
    };

    sekcja("teren", pole.teren.id, () => {
        // Przewaga drogi w pokryciu: takiego terenu nie ma na liście.
        el.fieldTerrain.value = pole.teren.id;
        el.fieldTerrainApply.disabled = !el.fieldTerrain.value;
    });

    sekcja("pokrycie", pole.pokrycie, () => {
        for (const teren of typyTerenu) {
            el.poleWejscia[teren.id].value = pole.pokrycie[teren.id] || 0;
        }

        aktualizujSumePokrycia();
    });

    sekcja("materialy", [pole.materialy, pole.pokrycie], () => {
        let saPowierzchnie = false;

        for (const [rodzaj, select] of Object.entries(listyMaterialowPola())) {
            const ma = maPowierzchnie(pole.pokrycie, rodzaj);

            select.value = pole.materialy[rodzaj];
            select.parentElement.hidden = !ma;
            saPowierzchnie = saPowierzchnie || ma;
        }

        el.fieldNoSurface.hidden = saPowierzchnie;
        el.fieldMaterialsApply.hidden = !saPowierzchnie;
    });

    sekcja("dzielnica", pole.district, () => {
        el.fieldDistrict.value = pole.district === null ? "" : String(pole.district);
    });

    sekcja("wysokosc", pole.wysokosc, () => {
        el.fieldHeight.value = pole.wysokosc;
    });

    el.fieldHeightHint.textContent = t("fieldHeightHint", {
        prog: fmtParametr(wartoscParametru("progi.wysokoscCienia")),
        kara: fmtParametr(wartoscParametru("progi.karaCienia"))
    });
}

function renderujPole() {
    renderujEdycjePola();

    const index = stan.aktywnePole;

    if (index === null) {
        el.fieldDetails.textContent = t("noFieldSelected");
        el.temperatureHistory.textContent = "";

        if (stan.panel === "field") {
            rysujWykres(el.temperatureChart, []);
        }

        return;
    }

    const pole = stan.miasto[index];

    el.fieldDetails.innerHTML = `
        <strong>${t("fieldNumber", { n: index })}</strong><br><br>

        <strong>${t("dominantTerrain")}:</strong><br>
        ${pole.teren.ikona} ${nazwaTerenu(pole.teren)} (${pole.pokrycie[pole.teren.id]}%)<br><br>

        🌡️ ${t("temperature")}: ${opisTemperatury(pole, "mean")}<br>
        ${t("phaseDay")}: ${opisTemperatury(pole, "day")}<br>
        ${t("phaseNight")}: ${opisTemperatury(pole, "night")}<br>
        🎯 ${t("targetTemperature")}: ${fmt(pole.skladniki.docelowa)}°C
        (${fmtZnak(pole.skladniki.docelowa - pole.temperatura)}°C)<br>
        🏙️ ${t("district")}: ${esc(opisDzielnicyPola(pole))}<br>
        🏢 ${t("height")}: ${pole.wysokosc} m<br><br>

        <strong>${t("coverageImpact")}:</strong><br>
        ${fmtZnak(pole.skladniki.teren)}°C<br><br>

        <strong>${t("coverageList")}:</strong><br>
        ${opisPokrycia(pole).join("<br>")}<br><br>

        <strong>${t("materialsImpact")}:</strong><br>
        ${[`${fmtZnak(pole.skladniki.materialy)}°C`, ...opisMaterialow(pole)].join("<br>")}`;

    el.temperatureHistory.innerHTML = pole.historiaTemperatur
        .map(w => t("turnEntry", { n: w.tura, temp: fmt(w.temperatura) }))
        .join("<br>");

    if (stan.panel === "field") {
        rysujWykres(el.temperatureChart, pole.historiaTemperatur);
    }
}

function renderujEksperta() {
    const s = stan.statystyki;

    const opisPola = (index) => {
        const pole = stan.miasto[index];
        return `#${index} · ${pole.teren.ikona} ${nazwaTerenu(pole.teren)} · ${fmt(pole.temperatura)}°C`;
    };

    const wiersze = [
        [t("expertAverage"), `${fmt(s.srednia)}°C`],
        [t("expertHottest"), opisPola(s.maxIndeks)],
        [t("expertColdest"), opisPola(s.minIndeks)],
        [t("expertOverheated"), `${s.przegrzane} (${fmt(s.procentPrzegrzanych)}%)`],
        [
            t("expertParams"),
            Object.entries(stan.parametry)
                .map(([id, wartosc]) => `${opisParametru(id)} = ${fmtParametr(wartosc)} (${t("paramDefault", { v: fmtParametr(PARAMETRY_PO_ID[id].domyslna) })})`)
                .join("; ") || "—"
        ]
    ];

    const wezly = [];

    for (const [nazwa, wartosc] of wiersze) {
        const dt = document.createElement("dt");
        const dd = document.createElement("dd");

        dt.textContent = nazwa;
        dd.textContent = wartosc;

        wezly.push(dt, dd);
    }

    el.expertContent.replaceChildren(...wezly);
}

function opisDzielnicyPory(srednia, pora) {
    return `${fmt(srednia)}°C (ΔT ${fmtZnak(srednia - odniesieniePory(pora))}°C)`;
}

// Karta statystyk jednej dzielnicy (albo pól bez dzielnicy).
// stat === null — dzielnica jest pusta, więc nie ma czego liczyć.
function kartaDzielnicy(nazwa, kolor, stat) {
    const karta = nowyWezel("section", "district-card");
    const naglowek = nowyWezel("h4", "district-head");
    const probka = nowyWezel("span", "legend-swatch");

    probka.style.background = kolor;
    naglowek.append(probka, nowyWezel("span", "", nazwa));
    karta.append(naglowek);

    if (!stat) {
        karta.append(nowyWezel("p", "district-empty", t("districtEmpty")));
        return karta;
    }

    karta.append(nowyWezel(
        "p",
        "district-fields",
        `${t("districtFields")}: ${stat.liczbaPol} (${fmt(stat.powierzchniaHa, 0)} ha) · ${fmt(stat.udzialMiasta)}% ${t("ofCity")}`
    ));

    const roznica = nowyWezel("dd", "", `${fmtZnak(stat.roznicaDoMiasta)}°C`);

    if (stat.roznicaDoMiasta > 0.05) {
        roznica.className = "warmer";
    } else if (stat.roznicaDoMiasta < -0.05) {
        roznica.className = "cooler";
    }

    const wiersze = nowyWezel("dl", "district-stats");

    wiersze.append(
        nowyWezel("dt", "", t("districtAvg")),
        nowyWezel("dd", "", `${fmt(stat.srednia)}°C`),
        nowyWezel("dt", "", t("phaseDay")),
        nowyWezel("dd", "", opisDzielnicyPory(stat.sredniaDnia, "day")),
        nowyWezel("dt", "", t("phaseNight")),
        nowyWezel("dd", "", opisDzielnicyPory(stat.sredniaNocy, "night")),
        nowyWezel("dt", "", t("districtDelta")),
        roznica,
        nowyWezel("dt", "", t("districtMinMax")),
        nowyWezel("dd", "", `${fmt(stat.min)} / ${fmt(stat.max)}°C`),
        nowyWezel("dt", "", t("statOverheated")),
        nowyWezel("dd", "", `${stat.przegrzane} (${fmt(stat.procentPrzegrzanych)}%)`),
        nowyWezel("dt", "", t("buildingHeight")),
        nowyWezel("dd", "", stat.sredniaWysokoscZabudowy === null ? "-" : `${fmt(stat.sredniaWysokoscZabudowy)} m`)
    );

    karta.append(wiersze);

    // Pasek struktury powierzchni: zieleń / woda / powierzchnie uszczelnione.
    const opisy = {
        zielen: t("districtGreen"),
        woda: t("districtWater"),
        uszczelniona: t("districtSealed")
    };

    const pasek = nowyWezel("div", "surface-bar");
    const legenda = nowyWezel("ul", "surface-legend");

    for (const rodzaj of RODZAJE_POWIERZCHNI) {
        const procent = stat.powierzchnie[rodzaj];
        const odcinek = nowyWezel("span", "surface-" + rodzaj);

        odcinek.style.width = procent + "%";
        odcinek.title = `${opisy[rodzaj]}: ${fmt(procent)}%`;
        pasek.append(odcinek);

        const wpis = nowyWezel("li");
        wpis.append(nowyWezel("span", "surface-dot surface-" + rodzaj), nowyWezel("span", "", `${opisy[rodzaj]}: ${fmt(procent)}%`));
        legenda.append(wpis);
    }

    karta.append(pasek, legenda);

    return karta;
}

// Zakładka "Dzielnice": podsumowanie + karta każdej dzielnicy
// (w kolejności tworzenia) + karta pól bez dzielnicy.
function renderujDzielnice() {
    const dane = stan.statystykiDzielnic;

    if (!stan.dzielnice.length) {
        el.districtsSummary.textContent = "";
        el.districtsStats.replaceChildren(nowyWezel("p", "district-empty", t("noDistrictsYet")));
        return;
    }

    const liczbaPol = stan.miasto.length;
    const przypisane = liczbaPol - (dane.bezDzielnicy?.liczbaPol ?? 0);

    el.districtsSummary.textContent = t("districtsSummary", {
        d: stan.dzielnice.length,
        p: przypisane,
        n: liczbaPol,
        proc: fmt(przypisane / liczbaPol * 100)
    });

    const karty = stan.dzielnice.map(
        dzielnica => kartaDzielnicy(etykietaDzielnicy(dzielnica), dzielnica.kolor, dane.dzielnice[dzielnica.id])
    );

    if (dane.bezDzielnicy) {
        karty.push(kartaDzielnicy(t("unassignedFields"), KOLOR_BEZ_DZIELNICY, dane.bezDzielnicy));
    }

    el.districtsStats.replaceChildren(...karty);
}

// Zakładki: widoczność ustawia się z stan.panel — odświeżenie danych
// nie przełącza już zakładki samo (wcześniej każda tura z zaznaczonym
// polem wyrzucała użytkownika do zakładki "Pole").
function renderujPanele() {
    el.panele.forEach((panel) => {
        panel.hidden = panel.dataset.panel !== stan.panel;
    });

    el.zakladki.forEach((przycisk) => {
        przycisk.classList.toggle("active", przycisk.dataset.panel === stan.panel);
    });

    renderujAnalize();
    renderujPole();
    renderujEksperta();
    renderujDzielnice();
    renderujWynikiWariantow();

    if (stan.panel === "charts") {
        rysujWykres(el.cityTemperatureChart, stan.historiaMiasta);
    }
}


// ---------------------------------------------------------------------
// Całość
// ---------------------------------------------------------------------

// Zakładki lewego panelu: Edycja, Dzielnice, Pogoda, Generator, Parametry.
function renderujPaneleLewe() {
    el.paneleLewe.forEach((panel) => {
        panel.hidden = panel.dataset.leftPanel !== stan.panelLewy;
    });

    el.zakladkiLewe.forEach((przycisk) => {
        przycisk.classList.toggle("active", przycisk.dataset.leftPanel === stan.panelLewy);
    });
}

function renderujWszystko() {
    renderujStatus();
    renderujAnomalie();
    renderujListeDzielnic();
    renderujPanelWariantow();
    renderujMape();
    renderujPanele();
}

// Zmiana języka: napisy statyczne, listy, legendy i cały widok od nowa.
function odswiezJezyk() {
    zastosujJezyk();
    renderujListy();
    renderujLegende();
    renderujLegendeTemperatur();
    renderujListyAnomalii();
    aktualizujSumePokrycia();
    renderujPodgladGeneratora();
    pokazKomunikatGeneratora("");
    renderujStanParametrow();
    renderujPaneleLewe();
    renderujWszystko();
}
