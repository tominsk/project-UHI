// =====================================================================
// ui.js — obsługa zdarzeń: przyciski, mapa, zakładki, zapis/odczyt
//
// Każda akcja ma ten sam kształt: poproś model o operację (api.js), potem
// odśwież widok (render.js).
// =====================================================================

// Operacja bez własnych komunikatów: model, potem cały widok.
async function wykonajIOdswiez(operacja, argumenty) {
    const wynik = await zapytaj(operacja, argumenty);

    if (wynik.ok) {
        renderujWszystko();
    }

    return wynik.ok;
}

// Zakładka „Pole”: zmienia tylko aktywne pole, zaznaczenie na mapie zostaje.
async function zmienAktywnePole(operacja, argumenty) {
    const index = stan.aktywnePole;
    const wynik = await zapytaj(operacja, { pola: [index], ...argumenty });

    if (!wynik.ok) {
        pokazKomunikat(wynik.klucz === "suma" ? t("coverageMustBe100", wynik.parametry) : opisBledu(wynik), "error");
        return;
    }

    // Nowy teren to nowe pokrycie, także gdy w formularzu były inne liczby.
    if (operacja === "teren") {
        wypelnioneSekcjePola = {};
    }

    wypelnijFormularzPokrycia();
    renderujWszystko();
    pokazKomunikat(t("fieldChanged", { n: index }));
}

function zastosujWysokoscPola() {
    // Puste pole to brak liczby, a nie 0 m.
    const tekst = el.fieldHeight.value.trim();
    zmienAktywnePole("wysokosc", { wysokosc: tekst === "" ? null : Number(tekst) });
}

function dzielnicaPoId(id) {
    return stan.dzielnice.find(dzielnica => dzielnica.id === id) || null;
}

// Dzielnica wybrana na liście w lewym panelu (null = "bez dzielnicy").
function wybranaDzielnica() {
    return el.districtSelect.value === "" ? null : dzielnicaPoId(Number(el.districtSelect.value));
}

// Zaznaczone pola trafiają od razu do nowej dzielnicy; bez nich powstaje pusta.
async function utworzDzielniceZFormularza() {
    const liczbaPol = stan.zaznaczone.length;
    const wynik = await zapytaj("utworzDzielnice", {
        typ: el.districtTypeSelect.value,
        nazwa: el.districtName.value,
        pola: stan.zaznaczone
    });

    if (!wynik.ok) {
        return;
    }

    const dzielnica = dzielnicaPoId(wynik.id);
    const nazwa = etykietaDzielnicy(dzielnica);

    el.districtName.value = "";
    wyczyscZaznaczenie();
    renderujWszystko();
    el.districtSelect.value = String(dzielnica.id);     // nowa dzielnica od razu wybrana do przypisania
    renderujEdycjeDzielnicy();

    pokazKomunikat(liczbaPol
        ? t("districtAssigned", { nazwa, n: liczbaPol })
        : t("districtCreated", { nazwa }));
}

async function zmienWybranaDzielnice() {
    const dzielnica = wybranaDzielnica();
    const wynik = await zapytaj("zmienDzielnice", {
        id: dzielnica.id, nazwa: el.districtRename.value, kolor: el.districtColor.value
    });

    if (!wynik.ok) {
        pokazKomunikat(opisBledu(wynik), "error");
        return;
    }

    renderujWszystko();
    pokazKomunikat(t("districtChanged", { nazwa: etykietaDzielnicy(dzielnicaPoId(dzielnica.id)) }));
}

// Zakładka „Edycja”: jedna wysokość dla wszystkich zaznaczonych pól.
async function zastosujWysokoscZaznaczonych() {
    const tekst = el.heightInput.value.trim();
    const liczbaPol = stan.zaznaczone.length;
    const wynik = await zapytaj("wysokosc", { pola: stan.zaznaczone, wysokosc: tekst === "" ? null : Number(tekst) });

    if (wynik.ok) {
        renderujWszystko();
    }

    el.heightMessage.textContent = wynik.ok ? t("heightApplied", { n: liczbaPol })
        : wynik.klucz === "brakZaznaczenia" ? t("noSelection") : opisBledu(wynik);
    el.heightMessage.className = `message ${wynik.ok ? "ok" : "error"}`;
}

async function przypiszZaznaczoneDoDzielnicy() {
    const liczbaPol = stan.zaznaczone.length;

    if (!liczbaPol) {
        pokazKomunikat(t("noSelection"));
        return;
    }

    const dzielnica = wybranaDzielnica();

    const wynik = await zapytaj("przypiszDzielnice", {
        pola: stan.zaznaczone,
        id: dzielnica ? dzielnica.id : null
    });

    if (!wynik.ok) {
        return;
    }

    wyczyscZaznaczenie();               // następne pola trafią zwykle do innej dzielnicy
    renderujWszystko();

    pokazKomunikat(
        dzielnica
            ? t("districtAssigned", { nazwa: etykietaDzielnicy(dzielnica), n: liczbaPol })
            : t("districtUnassigned", { n: liczbaPol })
    );
}

async function usunWybranaDzielnice() {
    const dzielnica = wybranaDzielnica();

    if (!dzielnica) {
        pokazKomunikat(t("pickDistrictFirst"));
        return;
    }

    const nazwa = etykietaDzielnicy(dzielnica);

    if (await wykonajIOdswiez("usunDzielnice", { id: dzielnica.id })) {
        pokazKomunikat(t("districtDeleted", { nazwa }));
    }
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
    el.cityPresetSize.addEventListener("change", renderujPodgladGotowegoMiasta);
    el.loadCityPreset.addEventListener("click", wczytajWybraneMiasto);

    // --- generator ---

    for (const formularz of [el.generatorRows, el.generatorSize]) {
        formularz.addEventListener("input", () => {
            renderujPodgladGeneratora();
            pokazKomunikatGeneratora("");
        });
    }

    el.generatorRows.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            generujNoweMiasto();
        }
    });

    el.generatorEqual.addEventListener("click", () => wypelnijFormularzGeneratora(DANE.udzialyPoRowno));
    el.generateCity.addEventListener("click", generujNoweMiasto);
    el.useCurrentSeed.addEventListener("click", () => {
        el.seedInput.value = String(stan.ziarno);
    });

    // --- ziarno obecnej mapy (zakładka "Pogoda") ---

    el.applyMapSeed.addEventListener("click", ustawZiarnoMapy);
    el.mapSeedInput.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            ustawZiarnoMapy();
        }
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
        // Ten sam obiekt "parametry" można wkleić do scenariusza (scenariusze/README.md).
        pobierzPlik("parametry.json", JSON.stringify({ parametry: stan.parametry }, null, 2) + "\n");
    });

    el.paramsLoad.addEventListener("click", () => el.paramsInput.click());
    el.paramsInput.addEventListener("change", wczytajPlikParametrow);

    // --- czas symulacji i język (górny pasek) ---

    el.rollButton.addEventListener("click", () => {
        stan.ostatniRzut = rzutKostka();
        renderujStatus();
    });

    el.nextTurnButton.addEventListener("click", () => wykonajIOdswiez("nastepnaTura"));

    el.seasonButton.addEventListener("click", () => wykonajIOdswiez("nastepnaPora"));

    // Pytamy tylko, gdy jest co stracić (historia po turze 0).
    el.resetTimeButton.addEventListener("click", () => {
        if (stan.tura > 0 && !window.confirm(t("confirmResetTime"))) {
            return;
        }

        wykonajIOdswiez("resetuj");
    });

    // Menu "Czas" zamyka wybór (poza kostką — wynik jest w menu), kliknięcie obok i Esc.
    document.addEventListener("click", (zdarzenie) => {
        const wMenu = el.timeMenu.contains(zdarzenie.target);
        const wybrano = el.seasonButton.contains(zdarzenie.target) || el.resetTimeButton.contains(zdarzenie.target);

        if (!wMenu || wybrano) {
            el.timeMenu.open = false;
        }
    });

    el.timeMenu.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Escape") {
            el.timeMenu.open = false;
            el.timeMenu.querySelector("summary").focus();
        }
    });

    el.langButton.addEventListener("click", () => {
        stan.lang = stan.lang === "pl" ? "en" : "pl";
        odswiezJezyk();
    });

    // --- zakładka „Pole”: edycja jednego pola ---

    el.fieldTerrain.addEventListener("change", () => {
        el.fieldTerrainApply.disabled = false;
    });

    el.fieldCoverageRows.addEventListener("input", aktualizujSumePokrycia);

    el.fieldTerrainApply.addEventListener("click", () => zmienAktywnePole("teren", { typ: el.fieldTerrain.value }));

    el.fieldCoverageApply.addEventListener("click", () => zmienAktywnePole("pokrycie", {
        pokrycie: odczytajPokrycieZFormularza(el.poleWejscia)
    }));

    el.fieldMaterialsApply.addEventListener("click", () => {
        const { pokrycie } = stan.miasto[stan.aktywnePole];

        zmienAktywnePole("materialy", {
            zmiana: Object.fromEntries(
                Object.entries(listyMaterialowPola())
                    .filter(([rodzaj]) => maPowierzchnie(pokrycie, rodzaj))
                    .map(([rodzaj, select]) => [rodzaj, select.value])
            )
        });
    });

    el.fieldDistrictApply.addEventListener("click", () => zmienAktywnePole("przypiszDzielnice", {
        id: el.fieldDistrict.value === "" ? null : Number(el.fieldDistrict.value)
    }));

    el.fieldHeightApply.addEventListener("click", zastosujWysokoscPola);
    el.fieldHeight.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            zastosujWysokoscPola();
        }
    });

    // --- zakładka „Edycja”: wszystkie zaznaczone pola naraz ---
    // Zaznaczenie zostaje: te same pola można od razu zmienić jeszcze raz.

    el.changeTerrainButton.addEventListener("click", async () => {
        if (!stan.zaznaczone.length) {
            pokazKomunikat(t("noSelection"));
            return;
        }

        const wynik = await zapytaj("teren", { pola: stan.zaznaczone, typ: el.terrainSelect.value });

        if (!wynik.ok) {
            return;
        }

        wypelnijFormularzPokrycia();
        renderujWszystko();
    });

    el.applyCoverage.addEventListener("click", async () => {
        const liczbaPol = stan.zaznaczone.length;
        const wynik = await zapytaj("pokrycie", {
            pola: stan.zaznaczone,
            pokrycie: odczytajPokrycieZFormularza()
        });

        if (!wynik.ok) {
            pokazKomunikatPokrycia(
                wynik.klucz === "suma" ? t("coverageMustBe100", wynik.parametry)
                    : wynik.klucz === "brakZaznaczenia" ? t("noSelection")
                    : opisBledu(wynik),
                "error"
            );
            return;
        }

        renderujWszystko();
        pokazKomunikatPokrycia(t("coverageApplied", { n: liczbaPol }), "ok");
    });

    el.applyMaterials.addEventListener("click", async () => {
        // undefined nie trafia do zapytania, więc ten materiał zostaje bez zmian
        const wynik = await zapytaj("materialy", {
            pola: stan.zaznaczone,
            zmiana: {
                dach: el.roofSelect.value || undefined,
                nawierzchnia: el.pavementSelect.value || undefined,
                elewacja: el.facadeSelect.value || undefined
            }
        });

        if (!wynik.ok) {
            const klucze = {
                brakZmiany: "materialsNothing",
                brakZaznaczenia: "noSelection",
                brakPowierzchni: "materialsNoSurface"
            };

            pokazKomunikatMaterialow(wynik.klucz in klucze ? t(klucze[wynik.klucz]) : opisBledu(wynik), "error");
            return;
        }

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

    el.districtSelect.addEventListener("change", renderujEdycjeDzielnicy);
    el.districtRenameApply.addEventListener("click", zmienWybranaDzielnice);
    el.districtRename.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            zmienWybranaDzielnice();
        }
    });

    el.coverageRows.addEventListener("input", aktualizujSumePokrycia);

    el.applyHeight.addEventListener("click", zastosujWysokoscZaznaczonych);
    el.heightInput.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Enter") {
            zastosujWysokoscZaznaczonych();
        }
    });

    // --- cofnij / ponów ---

    el.undoButton.addEventListener("click", async () => {
        if (await wykonajIOdswiez("cofnij")) {
            wypelnijFormularzPokrycia();
        }
    });

    el.redoButton.addEventListener("click", async () => {
        if (await wykonajIOdswiez("ponow")) {
            wypelnijFormularzPokrycia();
        }
    });

    // --- zapis / odczyt ---

    el.saveButton.addEventListener("click", otworzOkienkoZapisu);
    el.saveName.addEventListener("input", () => {
        el.saveConfirm.disabled = !nazwaPliku(el.saveName.value);
    });
    el.saveCancel.addEventListener("click", () => el.saveDialog.close());
    el.saveForm.addEventListener("submit", zapiszMiasto);      // przycisk „Zapisz” i Enter

    el.loadButton.addEventListener("click", () => el.loadInput.click());
    el.loadInput.addEventListener("change", wczytajPlik);
    el.importButton.addEventListener("click", () => el.importInput.click());
    el.importInput.addEventListener("change", importujPlikQgis);

    // --- widok ---

    el.terrainViewButton.addEventListener("click", () => {
        ustawWidok("terrain");
    });

    // Klik włącza widok temperatury i rozwija wybór pory doby; drugi klik zwija.
    // Listę zamyka też wybór, kliknięcie obok i Esc.
    const rozwinPory = (otworz) => {
        el.phaseOptions.hidden = !otworz;
        el.temperatureViewButton.setAttribute("aria-expanded", String(otworz));
    };

    el.temperatureViewButton.addEventListener("click", () => {
        rozwinPory(el.phaseOptions.hidden);
        ustawWidok("temperature");
    });

    el.phaseOptions.addEventListener("click", (zdarzenie) => {
        if (zdarzenie.target.closest("button")) {
            rozwinPory(false);
            el.temperatureViewButton.focus();
        }
    });

    document.addEventListener("click", (zdarzenie) => {
        if (!el.temperatureMenu.contains(zdarzenie.target)) {
            rozwinPory(false);
        }
    });

    el.temperatureMenu.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Escape" && !el.phaseOptions.hidden) {
            rozwinPory(false);
            el.temperatureViewButton.focus();
        }
    });

    el.districtsViewButton.addEventListener("click", () => {
        ustawWidok("districts");
    });

    el.przyciskiPory.forEach((przycisk) => {
        przycisk.addEventListener("click", () => {
            stan.poraDoby = przycisk.dataset.pora;
            renderujStatus();
            renderujMape();
            renderujWykresyMiasta();
            renderujPorownanie();
        });
    });

    // --- zakładki prawego panelu ---

    el.zakladki.forEach((przycisk) => {
        przycisk.addEventListener("click", () => {
            stan.panel = przycisk.dataset.panel;
            renderujPanele();
        });
    });

    // --- zakładka "Wykresy": osobno / nałożone, wybór serii ---

    el.chartsOverlay.addEventListener("change", () => {
        stan.wykresyNalozone = el.chartsOverlay.checked;
        renderujWykresyMiasta();
    });

    el.cityOverlaySeries.addEventListener("change", () => {
        stan.wykresyWidoczne = [...el.cityOverlaySeries.querySelectorAll("input:checked")].map(p => p.value);
        renderujWykresyMiasta();
    });

    podlaczEksperta();

    // --- mapa: jeden nasłuch na całą planszę zamiast po dwa na każde pole ---

    el.board.addEventListener("click", (zdarzenie) => {
        const komorka = zdarzenie.target.closest(".cell");

        if (!komorka) {
            return;
        }

        przelaczZaznaczenie(Number(komorka.dataset.index));
        // Przy przypisywaniu pól do dzielnic zostajemy w zakładce "Dzielnice",
        // żeby statystyki były widoczne podczas zaznaczania; w "Panelu eksperckim" —
        // żeby porównywać składniki kolejnych pól.
        if (stan.panel === "expert") {
            stan.skladnikiPola = true;
        } else if (stan.panel !== "districts") {
            stan.panel = "field";
        }
        wypelnijFormularzPokrycia();
        renderujWszystko();
    });

    // Ręczna pogoda zostaje zablokowana na kolejne tury.
    el.applyClimate.addEventListener("click", () => wykonajIOdswiez("pogoda", {
        zachmurzenie: el.weatherSelect.value,
        wiatr: el.windSelect.value
    }));

    el.randomClimate.addEventListener("click", () => wykonajIOdswiez("pogodaLosowa"));

    podlaczZdarzeniaWariantow();        // warianty.js
    podlaczZdarzeniaZaznaczania();      // zaznaczanie.js
    podlaczZdarzeniaMapy();             // mapa.js
    podlaczZdarzeniaPrzypietych();      // przypiete.js
    podlaczZdarzeniaDrog();             // drogi.js
    podlaczSchowek();                   // schowek.js
    podlaczPorownanie();                // porownanie.js
    podlaczUpuszczanie();
    podlaczEksport();                   // eksport.js
}

// Czy zastąpienie miasta nowym skasuje pracę użytkownika. Świeżo wczytane
// gotowe miasto ma dzielnice i falę upałów, ale nie ma czego stracić —
// dopiero zmiana pól, dzielnic, anomalii albo upływ czasu.
let nietknieteGotoweMiasto = null;

// Numer zmiany (autozapis.js) tuż po wczytaniu pliku. Dopóki się nie zmieni,
// całe miasto jest w pliku, nawet gdy ma historię wielu tur.
let zmianaPoWczytaniu = null;

function odciskMiasta() {
    return JSON.stringify([stan.dzielnice, stan.anomalie, stan.georeferencja]);
}

function jestCoStracic() {
    if (numerZmiany === zmianaPoWczytaniu) {
        return false;
    }

    return stan.tura > 0 || stan.moznaCofnac || stan.przypiete.length > 0 ||
        ((stan.dzielnice.length > 0 || stan.anomalie.length > 0) && odciskMiasta() !== nietknieteGotoweMiasto);
}

function zgodaNaWczytanie(plik) {
    return !jestCoStracic() || window.confirm(t("confirmLoad", { plik }));
}

// Zwraca true, gdy miasto jest wczytane.
async function wczytajWybraneMiasto() {
    if (jestCoStracic() && !window.confirm(t("confirmCityPreset"))) {
        return false;
    }

    const id = el.cityPreset.value;

    const rozmiar = Number(el.cityPresetSize.value);

    if (!(await zapytaj("gotoweMiasto", { id, jezyk: stan.lang, rozmiar })).ok) {
        return false;
    }

    nietknieteGotoweMiasto = odciskMiasta();

    wypelnijFormularzPokrycia();
    renderujWszystko();

    el.cityPresetMessage.textContent = t("cityPresetDone", { nazwa: gotoweMiastoPoId(id).nazwa[stan.lang] });
    el.cityPresetMessage.className = "message ok";

    return true;
}

// Wpisane ziarno jako liczba albo null, gdy jest błędne.
function odczytajZiarno(tekst) {
    const ziarno = /^\d+$/.test(tekst) ? Number(tekst) : NaN;
    return ziarno <= DANE.maksZiarno ? ziarno : null;
}

// Ta sama mapa, pogoda z wpisanego ziarna, od tury 0.
async function ustawZiarnoMapy() {
    const pokaz = (tekst, rodzaj) => {
        el.mapSeedMessage.textContent = tekst;
        el.mapSeedMessage.className = `message ${rodzaj}`;
    };
    const ziarno = odczytajZiarno(el.mapSeedInput.value.trim());

    if (ziarno === null) {
        pokaz(t("seedInvalid", { maks: DANE.maksZiarno }), "error");
        return;
    }

    if (stan.tura > 0 && !window.confirm(t("confirmMapSeed"))) {
        return;
    }

    const wynik = await zapytaj("ziarno", { ziarno });

    if (!wynik.ok) {
        pokaz(opisBledu(wynik), "error");
        return;
    }

    renderujWszystko();
    pokaz(t("mapSeedDone", { ziarno: stan.ziarno }), "ok");
}

async function generujNoweMiasto() {
    const udzialy = odczytajUdzialyZFormularza();
    const kontrola = await zapytaj("podgladUdzialow", { udzialy });

    if (!kontrola.ok) {
        pokazKomunikatGeneratora(
            kontrola.klucz === "suma"
                ? t("generatorMustBe100", kontrola.parametry)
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
        ziarno = odczytajZiarno(tekstZiarna);

        if (ziarno === null) {
            pokazKomunikatGeneratora(t("seedInvalid", { maks: DANE.maksZiarno }), "error");
            return;
        }
    }

    // Generator zastępuje całą symulację — pytamy, gdy jest co stracić.
    if (jestCoStracic() && !window.confirm(t("confirmGenerate"))) {
        return;
    }

    if (!(await zapytaj("nowaSymulacja", { udzialy, ziarno, rozmiar: Number(el.generatorSize.value) })).ok) {
        return;
    }

    wypelnijFormularzPokrycia();
    renderujWszystko();
    pokazKomunikatGeneratora(
        t("generatorDone", { n: stan.miasto.length, ziarno: stan.ziarno }),
        "ok"
    );
}

// Parametry modelu (uhi/parametry.py): sprawdzenie, pytanie o utratę historii,
// zastosowanie i powrót do tury 0 — model z nowymi parametrami startuje ze
// stanu ustalonego, jak po wygenerowaniu miasta. Przy błędzie nic się nie zmienia.
// Zwraca true, jeśli parametry zastosowano.
async function zastosujParametryZFormularza(nadpisania, komunikatOk = "paramsApplied") {
    const kontrola = await zapytaj("sprawdzParametry", { zmiany: nadpisania });

    if (!kontrola.ok) {
        renderujStanParametrow(`${t("paramsErrorPrefix")}: ${opisBledu(kontrola)}`, "error");
        return false;
    }

    if (stan.tura > 0 && !window.confirm(t("confirmParams"))) {
        return false;
    }

    if (!(await zapytaj("parametry", { zmiany: nadpisania })).ok) {
        return false;
    }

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
        await zastosujParametryZFormularza(nadpisania, "paramsLoaded");
    } finally {
        zdarzenie.target.value = "";
    }
}

function ustawWidok(widok) {
    stan.widok = widok;
    renderujStatus();
    renderujMape();
}

// --- zapis miasta do pliku pod wybraną nazwą ---

// Wpisana nazwa bez końcówki .json i znaków niedozwolonych w Windows; "" = nie da się użyć.
function nazwaPliku(tekst) {
    return tekst.trim()
        .replace(/\.json$/i, "")
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, "_")
        .replace(/^[. ]+|[. ]+$/g, "");
}

// Podpowiada nazwę ostatniego zapisu albo wczytanego pliku, a dla nowego
// miasta nazwę z rozmiaru, ziarna i tury.
function otworzOkienkoZapisu() {
    el.saveName.value = stan.nazwaMiasta ?? t("saveNameDefault", { n: stan.rozmiar, ziarno: stan.ziarno, tura: stan.tura });
    el.saveConfirm.disabled = false;
    el.saveDialog.showModal();
    el.saveName.select();
}

async function zapiszMiasto(zdarzenie) {
    zdarzenie.preventDefault();
    const nazwa = nazwaPliku(el.saveName.value);

    if (!nazwa) {
        return;
    }

    el.saveDialog.close();
    const wynik = await zapytaj("zapisz", { pola: stan.przypiete.map(p => p.index) });

    if (wynik.ok) {
        stan.nazwaMiasta = nazwa;
        zaplanujAutozapis();             // nazwa jest też w autozapisie
        pobierzPlik(nazwa + ".json", JSON.stringify(zDanymiStrony(wynik.dane)));
        pokazKomunikat(t("saveDone", { nazwa: nazwa + ".json" }));
    }
}

function pobierzPlik(nazwa, tekst) {
    pobierzBlob(nazwa, new Blob([tekst], { type: "application/json" }));      // eksport.js
}

function pokazBladWczytania(blad) {
    pokazKomunikat(`${t("loadErrorPrefix")}: ${opisBledu(blad)}`, "error");
}

// Wcześniej: brak obsługi błędu JSON, a ponowne wczytanie tego samego pliku
// nie działało (zdarzenie "change" nie wraca, dopóki input.value się nie wyczyści).
async function wczytajPlik(zdarzenie) {
    const plik = zdarzenie.target.files[0];

    if (!plik) {
        return;
    }

    try {
        await otworzPlik(plik);
    } finally {
        zdarzenie.target.value = "";
    }
}

// Zapisane miasto albo siatka z QGIS (CSV, GeoJSON): rozpoznawane po treści.
async function otworzPlik(plik) {
    const tekst = await plik.text();

    if (/\.csv$/i.test(plik.name)) {
        await importujSiatke(tekst, plik.name);
        return;
    }

    let dane;

    try {
        dane = JSON.parse(tekst);
    } catch (blad) {
        pokazBladWczytania({ klucz: "loadBadJson" });
        return;
    }

    if (dane?.type === "FeatureCollection") {
        await importujSiatke(tekst, plik.name);
        return;
    }

    if (!zgodaNaWczytanie(plik.name)) {
        return;
    }

    if (await wczytajZapis(dane)) {
        stan.nazwaMiasta = nazwaPliku(plik.name) || null;
        zmianaPoWczytaniu = numerZmiany;
    }
}

// Plik przeciągnięty z folderu i upuszczony gdziekolwiek na stronie.
function podlaczUpuszczanie() {
    const zPlikiem = zdarzenie => zdarzenie.dataTransfer?.types.includes("Files");
    const moznaUpuscic = () => !stronaZajeta() || el.startMenu.open;      // plik zamiast wyboru w menu
    const podswietl = wlacz => document.body.classList.toggle("file-over", wlacz);

    // Bez preventDefault przeglądarka otworzyłaby plik zamiast strony.
    window.addEventListener("dragover", (zdarzenie) => {
        if (zPlikiem(zdarzenie)) {
            zdarzenie.preventDefault();
            podswietl(moznaUpuscic());
        }
    });

    window.addEventListener("dragleave", (zdarzenie) => {
        if (!zdarzenie.relatedTarget) {       // kursor wyjechał z okna
            podswietl(false);
        }
    });

    window.addEventListener("drop", (zdarzenie) => {
        if (zPlikiem(zdarzenie)) {
            zdarzenie.preventDefault();
            podswietl(false);

            if (moznaUpuscic()) {
                el.startMenu.close();
                otworzPlik(zdarzenie.dataTransfer.files[0]);
            }
        }
    });
}

// Zapisana mapa: z pliku albo z autozapisu (autozapis.js). Zwraca true, gdy się udało.
async function wczytajZapis(dane) {
    const wynik = await zapytaj("wczytaj", { dane });

    if (!wynik.ok) {
        pokazBladWczytania(wynik);
        return false;
    }

    stan.przypiete = odczytajPrzypiete(dane);
    stan.drogi = odczytajDrogi(dane);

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

    return true;
}

// Siatka z QGIS (CSV / GeoJSON) -> nowa mapa w turze 0 (uhi/importer.py).
async function importujPlikQgis(zdarzenie) {
    const plik = zdarzenie.target.files[0];

    if (!plik) {
        return;
    }

    try {
        await importujSiatke(await plik.text(), plik.name);
    } finally {
        zdarzenie.target.value = "";
    }
}

async function importujSiatke(tekst, nazwa) {
    if (toPlikDrog(tekst)) {
        await wczytajDrogi(tekst);       // drogi.js: nakładka na obecne miasto
        return;
    }

    if (!zgodaNaWczytanie(nazwa)) {
        return;
    }

    const wynik = await zapytaj("importuj", { tekst, nazwa });

    if (!wynik.ok) {
        pokazKomunikat(`${t("importErrorPrefix")}: ${opisBledu(wynik)}`, "error");
        return;
    }

    zmianaPoWczytaniu = numerZmiany;

    const r = wynik.raport;
    const czesci = [t("importOk", { n: r.liczbaPol, ziarno: r.ziarno })];

    stan.drogi = r.drogi;                // zapisane w siatce z OpenStreetMap

    if (r.drogi.length) {
        czesci.push(t("roadsLoaded"));
    }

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
}
