// =====================================================================
// menu.js — menu startowe
//
// Okno nad mapą po otwarciu strony (i po kliknięciu „Menu”): powrót do
// ostatniej pracy, nowe miasto, gotowe miasto albo plik. Losowe miasto jest
// już wczytane pod spodem, więc Esc od razu prowadzi do mapy.
//
// Menu nie ma własnych operacji na modelu. Wybór zamyka okno i uruchamia to
// samo, co przyciski na stronie, razem z pytaniem o utratę pracy.
// =====================================================================

function otworzMenu() {
    renderujMenu();
    el.startMenu.showModal();
    (propozycja ? el.menuContinue : el.menuRandom).focus();
}

// Także po zmianie języka i zapisu do przywrócenia (autozapis.js).
function renderujMenu() {
    el.menuContinue.hidden = !propozycja;
    el.menuContinueInfo.textContent = propozycja ? opisPropozycji() : "";
    el.menuShow.checked = stan.menuPrzyStarcie;
    renderujGotoweWMenu();
}

// Lista rozmiarów w menu jest wspólna, a gotowe miasta nie mają największego.
function renderujGotoweWMenu() {
    const dostepne = CONFIG.ROZMIARY_GOTOWYCH_MIAST.includes(Number(el.menuSize.value));

    el.menuLoadPreset.disabled = !dostepne;
    el.menuPreset.disabled = !dostepne;
    el.menuLoadPreset.title = dostepne ? "" : t("menuPresetTooBig", {
        km: fmt(Math.max(...CONFIG.ROZMIARY_GOTOWYCH_MIAST) * CONFIG.ROZMIAR_POLA_M / 1000, 0)
    });
}

async function losoweMiastoZMenu() {
    if (jestCoStracic() && !window.confirm(t("confirmGenerate"))) {
        return;
    }

    if (await wykonajIOdswiez("nowaSymulacja", { rozmiar: Number(el.menuSize.value) })) {
        wypelnijFormularzPokrycia();
        pokazKomunikat(t("generatorDone", { n: stan.miasto.length, ziarno: stan.ziarno }));
    }
}

// Wybór trafia też do zakładki „Generator”, żeby obie listy pokazywały to samo.
async function gotoweMiastoZMenu() {
    el.cityPreset.value = el.menuPreset.value;
    el.cityPresetSize.value = el.menuSize.value;
    renderujPodgladGotowegoMiasta();

    if (await wczytajWybraneMiasto()) {
        pokazKomunikat(el.cityPresetMessage.textContent);
    }
}

function podlaczMenu() {
    const poZamknieciu = akcja => () => {
        el.startMenu.close();            // komunikaty strony są pod oknem
        akcja();
    };

    el.menuButton.addEventListener("click", otworzMenu);
    el.menuContinue.addEventListener("click", poZamknieciu(przywrocSesje));
    el.menuSize.addEventListener("change", renderujGotoweWMenu);
    el.menuRandom.addEventListener("click", poZamknieciu(losoweMiastoZMenu));
    el.menuLoadPreset.addEventListener("click", poZamknieciu(gotoweMiastoZMenu));

    // Menu znika dopiero po wybraniu pliku, a nie po anulowaniu wyboru.
    el.menuLoad.addEventListener("click", () => el.loadInput.click());
    el.menuImport.addEventListener("click", () => el.importInput.click());

    for (const wejscie of [el.loadInput, el.importInput]) {
        wejscie.addEventListener("change", () => el.startMenu.close());
    }

    el.menuLang.addEventListener("click", () => el.langButton.click());
    el.menuHelp.addEventListener("click", otworzPomoc);
    el.menuShow.addEventListener("change", () => {
        stan.menuPrzyStarcie = el.menuShow.checked;
    });
}
