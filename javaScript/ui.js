// =====================================================================
// ui.js — obsługa zdarzeń: przyciski, mapa, zakładki, zapis/odczyt
//
// Każda akcja ma ten sam kształt: zmień stan (simulation.js / storage.js),
// potem odśwież widok (render.js). Wcześniej logika modelu, odświeżanie
// i obsługa przycisków były przemieszane w simulation.js, ui.js i main.js.
// =====================================================================

// Dzielnica wybrana na liście w lewym panelu (null = "bez dzielnicy").
function wybranaDzielnica() {
    return el.districtSelect.value === "" ? null : dzielnicaPoId(Number(el.districtSelect.value));
}

function utworzDzielniceZFormularza() {
    const dzielnica = utworzDzielnice(el.districtTypeSelect.value, el.districtName.value);

    if (!dzielnica) {
        return;
    }

    el.districtName.value = "";
    renderujWszystko();
    el.districtSelect.value = String(dzielnica.id);     // nowa dzielnica od razu wybrana do przypisania

    pokazKomunikat(t("districtCreated", { nazwa: etykietaDzielnicy(dzielnica) }));
}

function przypiszZaznaczoneDoDzielnicy() {
    const liczbaPol = stan.zaznaczone.length;

    if (!liczbaPol) {
        pokazKomunikat(t("noSelection"));
        return;
    }

    const dzielnica = wybranaDzielnica();

    if (!przypiszDzielnice([...stan.zaznaczone], dzielnica ? dzielnica.id : null)) {
        return;
    }

    wyczyscZaznaczenie();
    renderujWszystko();

    pokazKomunikat(
        dzielnica
            ? t("districtAssigned", { nazwa: etykietaDzielnicy(dzielnica), n: liczbaPol })
            : t("districtUnassigned", { n: liczbaPol })
    );
}

function usunWybranaDzielnice() {
    const dzielnica = wybranaDzielnica();

    if (!dzielnica) {
        pokazKomunikat(t("pickDistrictFirst"));
        return;
    }

    const liczbaPol = stan.miasto.filter(pole => pole.district === dzielnica.id).length;
    const nazwa = etykietaDzielnicy(dzielnica);

    // Usunięcie dzielnicy nie jest w stosie Cofnij, więc pytamy o potwierdzenie.
    if (!window.confirm(t("confirmDeleteDistrict", { nazwa, n: liczbaPol }))) {
        return;
    }

    usunDzielnice(dzielnica.id);
    renderujWszystko();

    pokazKomunikat(t("districtDeleted", { nazwa }));
}

function podlaczZdarzenia() {

    // --- zakładki lewego panelu ---

    el.zakladkiLewe.forEach((przycisk) => {
        przycisk.addEventListener("click", () => {
            stan.panelLewy = przycisk.dataset.leftPanel;
            renderujPaneleLewe();
        });
    });

    // --- gotowe miasta ---

    el.cityPreset.addEventListener("change", renderujPodgladGotowegoMiasta);
    el.loadCityPreset.addEventListener("click", wczytajWybraneMiasto);

    // --- generator ---

    el.generatorRows.addEventListener("input", () => {
        renderujPodgladGeneratora();
        pokazKomunikatGeneratora("");
    });

    el.generatorRows.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            generujNoweMiasto();
        }
    });

    el.generatorEqual.addEventListener("click", () => wypelnijFormularzGeneratora(udzialyPoRowno()));
    el.generateCity.addEventListener("click", generujNoweMiasto);
    el.useCurrentSeed.addEventListener("click", () => {
        el.seedInput.value = String(stan.losowanie.ziarno);
    });

    // --- parametry modelu ---

    el.paramsGroups.addEventListener("input", () => renderujStanParametrow());

    el.paramsGroups.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            zastosujParametryZFormularza(odczytajParametryZFormularza());
        }
    });

    el.paramsApply.addEventListener("click", () => zastosujParametryZFormularza(odczytajParametryZFormularza()));
    el.paramsReset.addEventListener("click", () => zastosujParametryZFormularza({}));

    el.paramsSave.addEventListener("click", () => {
        // Ten sam obiekt "parametry" można wkleić do scenariusza (uruchom.js).
        pobierzPlik("parametry.json", JSON.stringify({ parametry: stan.parametry }, null, 2) + "\n");
    });

    el.paramsLoad.addEventListener("click", () => el.paramsInput.click());
    el.paramsInput.addEventListener("change", wczytajPlikParametrow);

    // --- narzędzia ---

    el.rollButton.addEventListener("click", () => {
        stan.ostatniRzut = rzutKostka();
        renderujStatus();
    });

    el.nextTurnButton.addEventListener("click", () => {
        nastepnaTura();
        renderujWszystko();
    });

    el.seasonButton.addEventListener("click", () => {
        zmienPoreRoku();
        renderujWszystko();
    });

    // Pytamy tylko, gdy jest co stracić (historia po turze 0).
    el.resetTimeButton.addEventListener("click", () => {
        if (stan.tura > 0 && !window.confirm(t("confirmResetTime"))) {
            return;
        }

        resetujDoTuryZero();
        renderujWszystko();
    });

    el.langButton.addEventListener("click", () => {
        stan.lang = stan.lang === "pl" ? "en" : "pl";
        odswiezJezyk();
    });

    // --- edycja zaznaczonych pól ---

    el.changeTerrainButton.addEventListener("click", () => {
        if (!stan.zaznaczone.length) {
            pokazKomunikat(t("noSelection"));
            return;
        }

        zmienTeren([...stan.zaznaczone], el.terrainSelect.value);
        wyczyscZaznaczenie();
        wypelnijFormularzPokrycia();
        renderujWszystko();
    });

    el.applyCoverage.addEventListener("click", () => {
        const wynik = zastosujPokrycie([...stan.zaznaczone], odczytajPokrycieZFormularza());

        if (!wynik.ok) {
            pokazKomunikatPokrycia(
                wynik.powod === "suma"
                    ? t("coverageMustBe100", { suma: wynik.suma })
                    : t("noSelection"),
                "error"
            );
            return;
        }

        const liczbaPol = stan.zaznaczone.length;

        wyczyscZaznaczenie();
        renderujWszystko();
        pokazKomunikatPokrycia(t("coverageApplied", { n: liczbaPol }), "ok");
    });

    el.applyMaterials.addEventListener("click", () => {
        const wynik = zmienMaterialy([...stan.zaznaczone], {
            dach: el.roofSelect.value || undefined,
            nawierzchnia: el.pavementSelect.value || undefined
        });

        if (!wynik.ok) {
            const klucze = {
                brakZmiany: "materialsNothing",
                brakZaznaczenia: "noSelection",
                brakPowierzchni: "materialsNoSurface"
            };

            pokazKomunikatMaterialow(t(klucze[wynik.powod]), "error");
            return;
        }

        wyczyscZaznaczenie();
        renderujWszystko();
        pokazKomunikatMaterialow(
            t("materialsApplied", { n: wynik.zmienione }) +
                (wynik.pominiete ? " " + t("materialsSkipped", { n: wynik.pominiete }) : ""),
            "ok"
        );
    });

    // --- dzielnice ---

    el.createDistrict.addEventListener("click", utworzDzielniceZFormularza);

    el.districtName.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            utworzDzielniceZFormularza();
        }
    });

    el.assignDistrict.addEventListener("click", przypiszZaznaczoneDoDzielnicy);
    el.deleteDistrict.addEventListener("click", usunWybranaDzielnice);

    el.coverageRows.addEventListener("input", aktualizujSumePokrycia);

    // --- cofnij / ponów ---

    el.undoButton.addEventListener("click", () => {
        if (cofnij()) {
            wypelnijFormularzPokrycia();
            renderujWszystko();
        }
    });

    el.redoButton.addEventListener("click", () => {
        if (ponow()) {
            wypelnijFormularzPokrycia();
            renderujWszystko();
        }
    });

    // --- zapis / odczyt ---

    el.saveButton.addEventListener("click", () => {
        pobierzPlik("miasto.json", JSON.stringify(serializujStan()));
    });

    el.loadButton.addEventListener("click", () => el.loadInput.click());
    el.loadInput.addEventListener("change", wczytajPlik);
    el.importButton.addEventListener("click", () => el.importInput.click());
    el.importInput.addEventListener("change", importujPlikQgis);

    // --- widok ---

    el.terrainViewButton.addEventListener("click", () => {
        stan.widok = "terrain";
        renderujStatus();
        renderujMape();
    });

    el.temperatureViewButton.addEventListener("click", () => {
        stan.widok = "temperature";
        renderujStatus();
        renderujMape();
    });

    el.districtsViewButton.addEventListener("click", () => {
        stan.widok = "districts";
        renderujStatus();
        renderujMape();
    });

    el.zoomIn.addEventListener("click", () => zmienZoom(1));
    el.zoomOut.addEventListener("click", () => zmienZoom(-1));

    el.resetView.addEventListener("click", () => {
        stan.rozmiarKomorki = CONFIG.DOMYSLNY_ROZMIAR_KOMORKI;
        ustawRozmiarKomorki();
    });

    // --- zakładki prawego panelu ---

    el.zakladki.forEach((przycisk) => {
        przycisk.addEventListener("click", () => {
            stan.panel = przycisk.dataset.panel;
            renderujPanele();
        });
    });

    // --- mapa: jeden nasłuch na całą planszę zamiast po dwa na każde pole ---

    el.board.addEventListener("click", (zdarzenie) => {
        const komorka = zdarzenie.target.closest(".cell");

        if (!komorka) {
            return;
        }

        przelaczZaznaczenie(Number(komorka.dataset.index));
        // Przy przypisywaniu pól do dzielnic zostajemy w zakładce "Dzielnice",
        // żeby statystyki były widoczne podczas zaznaczania.
        if (stan.panel !== "districts") {
            stan.panel = "field";
        }
        wypelnijFormularzPokrycia();
        renderujWszystko();
    });

    el.board.addEventListener("mouseover", (zdarzenie) => {
        const komorka = zdarzenie.target.closest(".cell");

        if (!komorka) {
            return;
        }

        const index = Number(komorka.dataset.index);

        if (index === najechanePole) {
            return;
        }

        czyscPodswietlenie();
        najechanePole = index;
        komorka.title = tekstTooltipu(index);
        podswietlSasiadow(index);
    });

    el.board.addEventListener("mouseleave", () => {
        najechanePole = -1;
        czyscPodswietlenie();
    });

    // Ręczna pogoda zostaje zablokowana na kolejne tury (simulation.js).
    el.applyClimate.addEventListener("click", () => {
        ustawKlimat(el.weatherSelect.value, el.windSelect.value);
        renderujWszystko();
    });

    el.randomClimate.addEventListener("click", () => {
        odblokujKlimat();
        renderujWszystko();
    });
}

// Czy zastąpienie miasta nowym skasuje pracę użytkownika. Świeżo wczytane
// gotowe miasto ma dzielnice i falę upałów, ale nie ma czego stracić —
// dopiero zmiana pól, dzielnic, anomalii albo upływ czasu.
let nietknieteGotoweMiasto = null;

function odciskMiasta() {
    return JSON.stringify([stan.dzielnice, stan.anomalie, stan.georeferencja]);
}

function jestCoStracic() {
    return stan.tura > 0 || stan.cofnij.length > 0 ||
        ((stan.dzielnice.length > 0 || stan.anomalie.length > 0) && odciskMiasta() !== nietknieteGotoweMiasto);
}

function wczytajWybraneMiasto() {
    if (jestCoStracic() && !window.confirm(t("confirmCityPreset"))) {
        return;
    }

    const id = el.cityPreset.value;

    wczytajGotoweMiasto(id);
    nietknieteGotoweMiasto = odciskMiasta();

    wypelnijFormularzPokrycia();
    renderujWszystko();

    el.cityPresetMessage.textContent = t("cityPresetDone", { nazwa: gotoweMiastoPoId(id).nazwa[stan.lang] });
    el.cityPresetMessage.className = "message ok";
}

function generujNoweMiasto() {
    const udzialy = odczytajUdzialyZFormularza();
    const kontrola = sprawdzUdzialy(udzialy);

    if (!kontrola.ok) {
        pokazKomunikatGeneratora(
            kontrola.powod === "suma"
                ? t("generatorMustBe100", { suma: kontrola.suma })
                : t("generatorInvalidValue"),
            "error"
        );
        return;
    }

    // Ziarno: puste pole = nowe losowe ziarno; wpisane = powtórzenie
    // dokładnie tego samego miasta i tej samej pogody.
    const tekstZiarna = el.seedInput.value.trim();
    let ziarno;

    if (tekstZiarna !== "") {
        ziarno = /^\d+$/.test(tekstZiarna) ? Number(tekstZiarna) : NaN;

        if (!poprawneZiarno(ziarno)) {
            pokazKomunikatGeneratora(t("seedInvalid", { maks: MAKS_ZIARNO }), "error");
            return;
        }
    }

    // Generator zastępuje całą symulację — pytamy, gdy jest co stracić.
    if (jestCoStracic() && !window.confirm(t("confirmGenerate"))) {
        return;
    }

    nowaSymulacja(udzialy, ziarno);

    wypelnijFormularzPokrycia();
    renderujWszystko();
    pokazKomunikatGeneratora(
        t("generatorDone", { n: stan.miasto.length, ziarno: stan.losowanie.ziarno }),
        "ok"
    );
}

// Parametry modelu (parametry.js): sprawdzenie, pytanie o utratę historii,
// zastosowanie i powrót do tury 0 — model z nowymi parametrami startuje ze
// stanu ustalonego, jak po wygenerowaniu miasta. Przy błędzie nic się nie zmienia.
// Zwraca true, jeśli parametry zastosowano.
function zastosujParametryZFormularza(nadpisania, komunikatOk = "paramsApplied") {
    const kontrola = sprawdzParametry(nadpisania);

    if (!kontrola.ok) {
        renderujStanParametrow(`${t("paramsErrorPrefix")}: ${tekstBleduParametrow(kontrola)}`, "error");
        return false;
    }

    if (stan.tura > 0 && !window.confirm(t("confirmParams"))) {
        return false;
    }

    zastosujParametry(nadpisania);
    resetujDoTuryZero();

    wypelnijFormularzParametrow();
    renderujListeMaterialow();
    renderujLegende();
    renderujWszystko();
    renderujStanParametrow(t(komunikatOk, { n: liczbaZmienionychParametrow() }), "ok");
    return true;
}

// Plik z parametrami: { "parametry": { id: wartość } } (jak zapisuje
// przycisk "Zapisz" i jak w scenariuszach) albo sam obiekt { id: wartość }.
async function wczytajPlikParametrow(zdarzenie) {
    const plik = zdarzenie.target.files[0];

    if (!plik) {
        return;
    }

    try {
        let dane;

        try {
            dane = JSON.parse(await plik.text());
        } catch (blad) {
            renderujStanParametrow(`${t("paramsErrorPrefix")}: ${t("loadBadJson")}`, "error");
            return;
        }

        const nadpisania = dane && typeof dane === "object" && "parametry" in dane ? dane.parametry : dane;
        zastosujParametryZFormularza(nadpisania, "paramsLoaded");
    } finally {
        zdarzenie.target.value = "";
    }
}

function zmienZoom(krok) {
    const rozmiary = CONFIG.ROZMIARY_KOMORKI;
    let pozycja = rozmiary.indexOf(stan.rozmiarKomorki);

    if (pozycja < 0) {
        pozycja = rozmiary.indexOf(CONFIG.DOMYSLNY_ROZMIAR_KOMORKI);
    }

    pozycja = Math.min(rozmiary.length - 1, Math.max(0, pozycja + krok));
    stan.rozmiarKomorki = rozmiary[pozycja];
    ustawRozmiarKomorki();
}

function pobierzPlik(nazwa, tekst) {
    const blob = new Blob([tekst], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    const odnosnik = document.createElement("a");
    odnosnik.href = url;
    odnosnik.download = nazwa;

    document.body.append(odnosnik);
    odnosnik.click();
    odnosnik.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pokazBladWczytania(klucz, parametry) {
    pokazKomunikat(`${t("loadErrorPrefix")}: ${t(klucz, parametry)}`, "error");
}

// Wcześniej: brak obsługi błędu JSON, a ponowne wczytanie tego samego pliku
// nie działało (zdarzenie "change" nie wraca, dopóki input.value się nie wyczyści).
async function wczytajPlik(zdarzenie) {
    const plik = zdarzenie.target.files[0];

    if (!plik) {
        return;
    }

    try {
        let dane;

        try {
            dane = JSON.parse(await plik.text());
        } catch (blad) {
            pokazBladWczytania("loadBadJson");
            return;
        }

        const wynik = odtworzStan(dane);

        if (!wynik.ok) {
            pokazBladWczytania(wynik.klucz, wynik.parametry);
            return;
        }

        wypelnijFormularzPokrycia();
        wypelnijFormularzParametrow();     // plik w wersji 5 ustawia też parametry
        renderujListeMaterialow();
        renderujLegende();
        renderujWszystko();

        pokazKomunikat(
            wynik.naprawione
                ? t("loadFixed", { n: stan.tura, fixed: wynik.naprawione })
                : t("loadOk", { n: stan.tura })
        );
    } finally {
        zdarzenie.target.value = "";
    }
}

// Siatka z QGIS (CSV / GeoJSON) -> nowa mapa w turze 0 (import.js).
async function importujPlikQgis(zdarzenie) {
    const plik = zdarzenie.target.files[0];

    if (!plik) {
        return;
    }

    try {
        const wynik = importujZQgis(await plik.text(), plik.name);

        if (!wynik.ok) {
            pokazKomunikat(`${t("importErrorPrefix")}: ${t(wynik.klucz, wynik.parametry)}`, "error");
            return;
        }

        const r = wynik.raport;
        const czesci = [t("importOk", { n: r.liczbaPol, ziarno: r.ziarno })];

        if (r.przeskalowane) {
            const maks = fmt(r.maksOdchylenie, 1);
            czesci.push(t("importRescaled", {
                liczba: r.przeskalowane,
                maks: stan.lang === "pl" ? maks.replace(".", ",") : maks
            }));
        }

        if (!r.kolumnaWysokosci) {
            czesci.push(t("importNoHeight"));
        }

        wypelnijFormularzPokrycia();
        renderujWszystko();
        pokazKomunikat(czesci.join(" "));
    } finally {
        zdarzenie.target.value = "";
    }
}
