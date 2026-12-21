// =====================================================================
// warianty.js — kilka symulacji tego samego obszaru z tymi samymi ziarnami
//
// Lewy panel „Warianty”: obszar badany (pola z zaznaczenia), lista wariantów
// (pokrycie, materiały, wysokość obszaru) i uruchomienie. Liczy model
// (operacja "warianty", uhi/warianty.py) od miasta takiego, jak jest teraz;
// mapa na stronie się nie zmienia. Wyniki: prawy panel „Warianty”.
// =====================================================================

const KOLORY_WARIANTOW = ["#e2e8f0", "#4ade80", "#60a5fa", "#f472b6", "#facc15", "#a78bfa",
                          "#fb923c", "#2dd4bf", "#f87171", "#a3e635", "#38bdf8"];
const MAKS_NAZWA_WARIANTU = 40;
const NAZWA_ODNIESIENIA = "odniesienie";          // jak w uhi/warianty.py

// Przybliżony czas jednego przebiegu (wariant × ziarno), s: rozruch + tury.
const CZAS_ROZRUCHU_S = 0.1;
const CZAS_TURY_S = 0.006;

function pokazKomunikatWariantu(tekst, rodzaj = "info") {
    el.variantMessage.textContent = tekst;
    el.variantMessage.className = "message " + rodzaj;
}

function pokazKomunikatUruchomienia(tekst, rodzaj = "info") {
    el.variantsRunMessage.textContent = tekst;
    el.variantsRunMessage.className = "message " + rodzaj;
}

function nazwaWariantu(nazwa) {
    return nazwa === NAZWA_ODNIESIENIA ? t("variantsReference") : nazwa;
}

// "1, 2, 5" -> [1, 2, 5]; null, gdy któreś ziarno jest błędne albo lista pusta.
function odczytajZiarna(tekst) {
    const czesci = tekst.split(/[\s,;]+/).filter(Boolean);
    const ziarna = czesci.map(odczytajZiarno);

    if (!ziarna.length || ziarna.some(z => z === null)) {
        return null;
    }

    return [...new Set(ziarna)];
}

// Jedna edycja wariantu z formularza (cały obszar) albo { blad }.
function edycjaZFormularza() {
    const edycja = {};
    const pokrycie = odczytajPokrycieZFormularza(el.wariantWejscia);
    const suma = Object.values(pokrycie).reduce((a, b) => a + b, 0);

    // Same zera: pokrycie bez zmian.
    if (suma > 0) {
        if (Math.abs(suma - 100) > 1e-6) {
            return { blad: t("coverageMustBe100", { suma: zaokraglij(suma, 2) }) };
        }

        edycja.pokrycie = Object.fromEntries(Object.entries(pokrycie).filter(([, p]) => p > 0));
    }

    const materialy = {};

    for (const [select, rodzaj] of [[el.variantRoof, "dach"], [el.variantPavement, "nawierzchnia"], [el.variantFacade, "elewacja"]]) {
        if (select.value) {
            materialy[rodzaj] = select.value;
        }
    }

    if (Object.keys(materialy).length) {
        edycja.materialy = materialy;
    }

    // Puste pole to „bez zmian”, a nie 0 m.
    const wysokosc = el.variantHeight.value.trim();

    if (wysokosc !== "") {
        edycja.wysokosc = Number(wysokosc);
    }

    if (!Object.keys(edycja).length) {
        return { blad: t("variantNoChange") };
    }

    return { edycja };
}

function opisEdycji(edycja) {
    const czesci = [];

    if (edycja.pokrycie) {
        czesci.push(Object.entries(edycja.pokrycie)
            .map(([id, p]) => `${nazwaTerenu(znajdzTeren(id))} ${zaokraglij(p, 2)}%`).join(", "));
    }

    for (const [rodzaj, id] of Object.entries(edycja.materialy || {})) {
        czesci.push(nazwaMaterialu(rodzaj, id));
    }

    if (edycja.wysokosc !== undefined) {
        czesci.push(`${t("height").toLowerCase()} ${edycja.wysokosc} m`);
    }

    return czesci.join("; ");
}

// Wariant wczytany do formularza przyciskiem ✎ (obiekt z stan.warianty) albo null.
let edytowanyWariant = null;

function wpiszDoFormularza(edycja = {}) {
    for (const [id, pole] of Object.entries(el.wariantWejscia)) {
        pole.value = edycja.pokrycie?.[id] ?? 0;
    }

    el.variantRoof.value = edycja.materialy?.dach ?? "";
    el.variantPavement.value = edycja.materialy?.nawierzchnia ?? "";
    el.variantFacade.value = edycja.materialy?.elewacja ?? "";
    el.variantHeight.value = edycja.wysokosc ?? "";
}

function edytujWariant(wariant) {
    edytowanyWariant = wariant;
    el.variantName.value = wariant.nazwa;
    wpiszDoFormularza(wariant.edycje[0]);
    pokazKomunikatWariantu("");
    renderujPanelWariantow();
    el.variantForm.open = true;
    el.variantName.focus();
}

function zakonczEdycjeWariantu() {
    edytowanyWariant = null;
    el.variantName.value = "";
    wpiszDoFormularza();
}

// "Park" -> "Park (2)", a gdy taki już jest, "Park (3)"; mieści się w limicie długości.
function nazwaKopii(nazwa) {
    const podstawa = nazwa.replace(/ \(\d+\)$/, "");

    for (let nr = 2; ; nr++) {
        const koncowka = ` (${nr})`;
        const kopia = podstawa.slice(0, MAKS_NAZWA_WARIANTU - koncowka.length) + koncowka;

        if (!stan.warianty.some(w => w.nazwa === kopia)) {
            return kopia;
        }
    }
}

function kopiujWariant(wariant) {
    if (stan.warianty.length >= DANE.limityWariantow.warianty) {
        pokazKomunikat(t("wariantZaDuzo", { maks: DANE.limityWariantow.warianty }), "error");
        return;
    }

    const kopia = { nazwa: nazwaKopii(wariant.nazwa), edycje: structuredClone(wariant.edycje) };

    stan.warianty.splice(stan.warianty.indexOf(wariant) + 1, 0, kopia);
    zaplanujAutozapis();
    edytujWariant(kopia);                // kopię robi się po to, żeby coś w niej zmienić
}

function usunWariant(wariant) {
    if (wariant === edytowanyWariant) {
        zakonczEdycjeWariantu();
    }

    stan.warianty = stan.warianty.filter(w => w !== wariant);
    zaplanujAutozapis();
    renderujPanelWariantow();
}

// „Dodaj wariant” albo, w trakcie edycji, „Zapisz zmiany”.
function zatwierdzWariant() {
    // Wczytane miasto albo przywrócona praca: edytowanego wariantu już nie ma.
    if (edytowanyWariant && !stan.warianty.includes(edytowanyWariant)) {
        edytowanyWariant = null;
    }

    const nazwa = el.variantName.value.trim();

    if (!nazwa) {
        pokazKomunikatWariantu(t("variantNameMissing"), "error");
        return;
    }

    if (nazwa === NAZWA_ODNIESIENIA || stan.warianty.some(w => w.nazwa === nazwa && w !== edytowanyWariant)) {
        pokazKomunikatWariantu(t("variantNameTaken", { nazwa }), "error");
        return;
    }

    if (!edytowanyWariant && stan.warianty.length >= DANE.limityWariantow.warianty) {
        pokazKomunikatWariantu(t("wariantZaDuzo", { maks: DANE.limityWariantow.warianty }), "error");
        return;
    }

    const { edycja, blad } = edycjaZFormularza();

    if (blad) {
        pokazKomunikatWariantu(blad, "error");
        return;
    }

    if (edytowanyWariant) {
        Object.assign(edytowanyWariant, { nazwa, edycje: [edycja] });
        zakonczEdycjeWariantu();
        pokazKomunikatWariantu(t("variantSaved", { nazwa }), "ok");
    } else {
        stan.warianty.push({ nazwa, edycje: [edycja] });
        el.variantName.value = "";
        pokazKomunikatWariantu(t("variantAdded", { nazwa }), "ok");
    }

    zaplanujAutozapis();
    renderujPanelWariantow();
}

function ustawObszarZZaznaczenia() {
    if (!stan.zaznaczone.length) {
        pokazKomunikat(t("noSelection"));
        return;
    }

    stan.obszarBadany = [...stan.zaznaczone].sort((a, b) => a - b);
    zaplanujAutozapis();
    wyczyscZaznaczenie();               // obrys obszaru widać dopiero bez zaznaczenia
    renderujWszystko();
    pokazKomunikat(t("variantsAreaSet", { n: stan.obszarBadany.length }));
}

function liczbaPrzebiegow(ziarna) {
    return (stan.warianty.length + 1) * ziarna.length;
}

async function uruchomWarianty() {
    const ziarna = odczytajZiarna(el.variantsSeeds.value);
    const tury = Number(el.variantsTurns.value);

    if (!stan.obszarBadany.length) {
        pokazKomunikatUruchomienia(t("variantsNeedArea"), "error");
        return;
    }

    if (!stan.warianty.length) {
        pokazKomunikatUruchomienia(t("variantsNeedVariant"), "error");
        return;
    }

    if (ziarna === null) {
        pokazKomunikatUruchomienia(t("variantsBadSeeds", { maks: DANE.maksZiarno }), "error");
        return;
    }

    const argumenty = { obszar: stan.obszarBadany, warianty: stan.warianty, ziarna, tury };

    el.variantsRun.disabled = true;
    pokazKomunikatUruchomienia(t("variantsRunning", { n: liczbaPrzebiegow(ziarna) }));

    const wynik = await zapytaj("warianty", argumenty);
    el.variantsRun.disabled = false;

    if (!wynik.ok) {
        if (!wynik.klucz.startsWith("serwer")) {          // te pokazał już api.js
            pokazKomunikatUruchomienia(opisBledu(wynik), "error");
        }

        return;
    }

    stan.wynikWariantow = { ...wynik, ziarna, tury, data: stan.kalendarz.data, turaMiasta: stan.tura };
    pokazKomunikatUruchomienia(t("variantsDone"), "ok");
    stan.panel = "variants";
    ustawZwiniecie("prawyZwiniety", false);     // wyniki są w prawym panelu
    renderujPanele();
}

// --- CSV: wiersze z modelu, nazwy kolumn jak w uhi/warianty.py ---

function csvZObiektow(wiersze) {
    const kolumny = Object.keys(wiersze[0]);
    const komorka = v => typeof v === "number" && !Number.isInteger(v) ? liczbaDoRaportu(v, 3) : String(v ?? "");

    return [kolumny, ...wiersze.map(w => kolumny.map(k => komorka(w[k])))]
        .map(wiersz => wiersz.map(v => `"${v.replace(/"/g, '""')}"`).join(";"))
        .join("\r\n");
}

function pobierzCsvWariantow(co) {
    const wynik = stan.wynikWariantow;

    if (wynik) {
        pobierzCsv(`warianty-${co}-${wynik.data}.csv`, csvZObiektow(wynik[co]));
    }
}

// ---------------------------------------------------------------------
// Widok
// ---------------------------------------------------------------------

function renderujPanelWariantow() {
    const n = stan.obszarBadany.length;
    const ha = n * CONFIG.ROZMIAR_POLA_M ** 2 / 10000;

    el.variantsAreaInfo.textContent = n ? t("variantsArea", { n, ha: zaokraglij(ha, 2) }) : t("variantsAreaNone");
    el.variantsClearArea.disabled = !n;

    // Materiały: „bez zmian” i lista w języku interfejsu (wybór zostaje).
    for (const [select, rodzaj] of [[el.variantRoof, "dach"], [el.variantPavement, "nawierzchnia"], [el.variantFacade, "elewacja"]]) {
        wypelnijSelect(select, [{ wartosc: "", etykieta: t("materialKeep") },
            ...Object.keys(MATERIALY[rodzaj]).map(id => ({ wartosc: id, etykieta: nazwaMaterialu(rodzaj, id) }))]);
    }

    const edycja = stan.warianty.includes(edytowanyWariant);
    el.variantName.maxLength = MAKS_NAZWA_WARIANTU;
    el.variantFormTitle.textContent = edycja ? t("variantEditTitle", { nazwa: edytowanyWariant.nazwa }) : t("variantsNewTitle");
    el.variantAdd.textContent = t(edycja ? "variantSave" : "variantAdd");
    el.variantCancel.hidden = !edycja;
    el.variantsTurns.max = String(DANE.limityWariantow.tury);
    aktualizujSumeWariantu();

    // Lista wariantów; odniesienie jest zawsze i nie da się go usunąć.
    el.variantsListTitle.textContent = t("variantsListTitle", { n: stan.warianty.length });
    const wiersze = [nowyWezel("p", "variant-item reference", t("variantsReferenceLong"))];

    stan.warianty.forEach((wariant) => {
        const wiersz = nowyWezel("div", "variant-item");
        const opis = nowyWezel("div", "variant-text");
        opis.append(nowyWezel("strong", "", wariant.nazwa), nowyWezel("span", "", opisEdycji(wariant.edycje[0])));

        const przyciski = [["✎", "variantEdit", edytujWariant], ["⧉", "variantCopy", kopiujWariant],
                           ["✕", "variantDelete", usunWariant]].map(([znak, klucz, dzialanie]) => {
            const przycisk = nowyWezel("button", "variant-button", znak);
            przycisk.type = "button";
            przycisk.title = t(klucz);
            przycisk.setAttribute("aria-label", `${t(klucz)}: ${wariant.nazwa}`);
            przycisk.addEventListener("click", () => dzialanie(wariant));
            return przycisk;
        });

        wiersz.classList.toggle("edited", wariant === edytowanyWariant);
        wiersz.append(opis, ...przyciski);
        wiersze.push(wiersz);
    });

    el.variantsList.replaceChildren(...wiersze);

    if (!el.variantsSeeds.value.trim()) {
        el.variantsSeeds.value = String(stan.ziarno);
    }

    renderujSzacunek();
}

function aktualizujSumeWariantu() {
    const suma = Object.values(odczytajPokrycieZFormularza(el.wariantWejscia)).reduce((a, b) => a + b, 0);

    el.variantCoverageSum.textContent = suma > 0 ? `${t("coverageSum")}: ${zaokraglij(suma, 2)}%` : t("variantCoverageKeep");
    el.variantCoverageSum.classList.toggle("invalid", suma > 0 && Math.abs(suma - 100) > 1e-6);
}

function renderujSzacunek() {
    const ziarna = odczytajZiarna(el.variantsSeeds.value) || [];
    const tury = Math.max(0, Number(el.variantsTurns.value) || 0);
    const przebiegi = liczbaPrzebiegow(ziarna);
    const sekundy = Math.ceil(przebiegi * (CZAS_ROZRUCHU_S + tury * CZAS_TURY_S));

    el.variantsEstimate.textContent = t("variantsEstimate", { n: przebiegi, s: sekundy });
}

function renderujWynikiWariantow() {
    const wynik = stan.wynikWariantow;
    el.variantsCsv.disabled = el.variantsCsvSummary.disabled = !wynik;

    if (!wynik) {
        el.variantsResultsInfo.textContent = t("variantsResultsNone");
        el.variantsTable.replaceChildren();
        el.variantsChartLegend.replaceChildren();

        if (stan.panel === "variants") {
            rysujWykresSerii(el.variantsChart, []);
        }

        return;
    }

    el.variantsResultsInfo.textContent = t("variantsResultsInfo", {
        n: wynik.obszar.length, ziarna: wynik.ziarna.join(", "), tury: wynik.tury,
        data: fmtData(wynik.data, stan.lang), tura: wynik.turaMiasta
    });

    // Tabela: wiersz na wariant (podsumowanie z modelu).
    const tabela = nowyWezel("table", "variants-table");
    const naglowek = tabela.createTHead().insertRow();

    for (const [klucz, tytul] of [["variantsColVariant"], ["variantsColGreen"], ["variantsColDeltaT", "variantsColDeltaTTitle"],
                                  ["variantsColChange", "variantsColChangeTitle"],
                                  ["variantsColDay", "variantsColDayTitle"], ["variantsColNight", "variantsColNightTitle"], ["variantsColRing", "variantsColRingTitle"]]) {
        const th = nowyWezel("th", "", t(klucz));
        th.title = tytul ? t(tytul) : "";
        naglowek.append(th);
    }

    const cialo = tabela.createTBody();

    wynik.podsumowanie.forEach((w, nr) => {
        const wiersz = cialo.insertRow();
        const nazwa = nowyWezel("td");
        const kolor = nowyWezel("span", "variant-swatch");
        kolor.style.background = KOLORY_WARIANTOW[nr % KOLORY_WARIANTOW.length];
        nazwa.append(kolor, nazwaWariantu(w.wariant));

        // Zmiana, a pod nią zakres wśród ziaren (odniesienie ma zawsze 0).
        const zmiana = nowyWezel("td", w.zmiana_obszaru_C < 0 ? "cooler" : w.zmiana_obszaru_C > 0 ? "warmer" : "",
                                 fmtZnak(w.zmiana_obszaru_C, 2));

        if (w.wariant !== NAZWA_ODNIESIENIA) {
            zmiana.append(nowyWezel("small", "", `${fmtZnak(w.zmiana_obszaru_min_C, 2)}…${fmtZnak(w.zmiana_obszaru_max_C, 2)}`));
        }

        wiersz.append(
            nazwa,
            nowyWezel("td", "", `${fmt(w.zielen_procent, 0)}%`),
            nowyWezel("td", "", fmtZnak(w.deltaT_obszaru_C, 2)),
            zmiana,
            nowyWezel("td", "", fmtZnak(w.zmiana_obszaru_dzien_C, 2)),
            nowyWezel("td", "", fmtZnak(w.zmiana_obszaru_noc_C, 2)),
            nowyWezel("td", "", w.zmiana_otoczenia_C === null ? "—" : fmtZnak(w.zmiana_otoczenia_C, 2))
        );
        wiersz.title = t("variantsRowTitle", { miasto: fmtZnak(w.zmiana_miasta_C, 3), wysokosc: fmt(w.srednia_wysokosc_m, 1) });
    });

    const przewijanie = nowyWezel("div", "variants-table-wrap");     // wąski panel: tabela przewija się w bok
    przewijanie.append(tabela);
    el.variantsTable.replaceChildren(przewijanie);

    // Wykres: średnia ΔT obszaru z ziaren w każdej turze, linia na wariant.
    const serie = wynik.podsumowanie.map((w, nr) => ({
        nazwa: nazwaWariantu(w.wariant),
        kolor: KOLORY_WARIANTOW[nr % KOLORY_WARIANTOW.length],
        punkty: wynik.srednie[w.wariant].map((wartosc, tura) => ({ tura, wartosc }))
    }));

    el.variantsChartLegend.replaceChildren(...serie.map(s => wierszLegendy(s.kolor, s.nazwa)));

    if (stan.panel === "variants") {
        rysujWykresSerii(el.variantsChart, serie, true, false);
    }
}

// ---------------------------------------------------------------------
// Zdarzenia (wołane z podlaczZdarzenia w ui.js)
// ---------------------------------------------------------------------

function podlaczZdarzeniaWariantow() {
    el.variantsSetArea.addEventListener("click", ustawObszarZZaznaczenia);
    el.variantsClearArea.addEventListener("click", () => {
        stan.obszarBadany = [];
        zaplanujAutozapis();
        renderujWszystko();
    });

    el.variantAdd.addEventListener("click", zatwierdzWariant);
    el.variantCancel.addEventListener("click", () => {
        zakonczEdycjeWariantu();
        pokazKomunikatWariantu("");
        renderujPanelWariantow();
    });
    el.variantCoverageRows.addEventListener("input", aktualizujSumeWariantu);

    el.variantsSeeds.addEventListener("input", renderujSzacunek);
    el.variantsTurns.addEventListener("input", renderujSzacunek);
    el.variantsCurrentSeed.addEventListener("click", () => {
        el.variantsSeeds.value = String(stan.ziarno);
        renderujSzacunek();
    });

    el.variantsRun.addEventListener("click", uruchomWarianty);
    el.variantsCsv.addEventListener("click", () => pobierzCsvWariantow("przebieg"));
    el.variantsCsvSummary.addEventListener("click", () => pobierzCsvWariantow("podsumowanie"));
}
