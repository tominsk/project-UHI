// =====================================================================
// drogi.js — drogi z QGIS narysowane na planszy
//
// Siatka z OpenStreetMap ma drogi w sobie i wczytują się razem z miastem.
// Osobny plik z wtyczki QGIS („Drogi z OpenStreetMap”) wczytuje menu „Drogi” nad
// mapą, a także „Import QGIS”, „Wczytaj” i upuszczenie pliku na stronie.
// Współrzędne na pola planszy przelicza uhi/drogi.py.
//
// Drogi pomagają czytać mapę, ale niczego nie zmieniają w modelu. Strona
// trzyma je w stan.drogi: [{ klasa, punkty: [x1, y1, x2, y2, ...] }] (w polach
// od lewego górnego rogu) i dopisuje do zapisu miasta jako "drogi".
// =====================================================================

// Klasa -> szerokość linii w polach (0,1 pola = 10 m) i kreskowanie.
// Kolejność rysowania: od najmniej ważnych.
const STYL_DROG = {
    lokalna: { szerokosc: 0.07 },
    kolej: { szerokosc: 0.09, kreski: [0.3, 0.2] },
    zbiorcza: { szerokosc: 0.13 },
    glowna: { szerokosc: 0.2 }
};
const KOLOR_DROG = "#111827";
const OBWODKA_DROG = { kolor: "#ffffff", szerokosc: 0.07 };     // widać je na jasnych i ciemnych polach

// --- zapis i odczyt ---

// Plik mógł być zmieniony ręcznie: złe wpisy są pomijane.
function odczytajDrogi(dane) {
    return (Array.isArray(dane.drogi) ? dane.drogi : []).filter(d =>
        Object.hasOwn(STYL_DROG, d?.klasa) && Array.isArray(d.punkty) &&
        d.punkty.length >= 4 && d.punkty.length % 2 === 0 && d.punkty.every(Number.isFinite)
    ).map(({ klasa, punkty }) => ({ klasa, punkty }));
}

// Siatka ma w GeoJSON poligony, a drogi linie.
const toPlikDrog = tekst => /"type"\s*:\s*"(Multi)?LineString"/.test(tekst);

async function wczytajDrogi(tekst) {
    const wynik = await zapytaj("drogi", { tekst });

    if (!wynik.ok) {
        pokazKomunikat(`${t("roadsErrorPrefix")}: ${opisBledu(wynik)}`, "error");
        return;
    }

    stan.drogi = wynik.drogi;
    stan.drogiWidoczne = true;
    zaplanujAutozapis();
    renderujDrogi();
    pokazKomunikat(t("roadsLoaded"));
}

async function wczytajPlikDrog(zdarzenie) {
    const plik = zdarzenie.target.files[0];

    if (plik) {
        const tekst = await plik.text();
        zdarzenie.target.value = "";     // ten sam plik można wczytać ponownie
        await wczytajDrogi(tekst);
    }
}

function usunDrogi() {
    stan.drogi = [];
    zaplanujAutozapis();
    renderujDrogi();
}

// --- rysowanie ---

// [{ d, kolor, szerokosc, kreski }] w polach: najpierw obwódki, potem drogi.
function warstwyDrog() {
    const obwodki = [];
    const linie = [];

    for (const [klasa, { szerokosc, kreski }] of Object.entries(STYL_DROG)) {
        const d = stan.drogi
            .filter(droga => droga.klasa === klasa)
            .map(droga => "M" + droga.punkty.join(" "))
            .join("");

        if (d) {
            obwodki.push({ d, kolor: OBWODKA_DROG.kolor, szerokosc: szerokosc + OBWODKA_DROG.szerokosc });
            linie.push({ d, kolor: KOLOR_DROG, szerokosc, kreski });
        }
    }

    return [...obwodki, ...linie];
}

let narysowaneDrogi = null;              // stan.drogi, z których powstał rysunek

// Wołane po każdym rysowaniu mapy; linie powstają od nowa tylko po zmianie dróg.
function renderujDrogi() {
    const sa = stan.drogi.length > 0;

    if (narysowaneDrogi !== stan.drogi) {
        narysowaneDrogi = stan.drogi;
        el.roadsLayer.setAttribute("viewBox", `0 0 ${stan.rozmiar} ${stan.rozmiar}`);
        el.roadsLayer.replaceChildren(...warstwyDrog().map(({ d, kolor, szerokosc, kreski }) => {
            const linia = document.createElementNS("http://www.w3.org/2000/svg", "path");
            linia.setAttribute("d", d);
            linia.setAttribute("stroke", kolor);
            linia.setAttribute("stroke-width", szerokosc);

            if (kreski) {
                linia.setAttribute("stroke-dasharray", kreski.join(" "));
            }

            return linia;
        }));
    }

    el.roadsLayer.classList.toggle("off", !sa || !stan.drogiWidoczne);
    el.roadsShow.checked = sa && stan.drogiWidoczne;
    el.roadsShow.disabled = el.roadsRemove.disabled = !sa;
    el.roadsHint.hidden = sa;
}

// Na obrazie PNG mapy (eksport.js): plansza od (x0, y0), pole o boku `pole`.
function narysujDrogi(ctx, x0, y0, pole) {
    if (!stan.drogiWidoczne) {
        return;
    }

    ctx.save();
    ctx.translate(x0, y0);
    ctx.scale(pole, pole);
    ctx.beginPath();
    ctx.rect(0, 0, stan.rozmiar, stan.rozmiar);
    ctx.clip();
    ctx.lineJoin = "round";

    for (const { d, kolor, szerokosc, kreski } of warstwyDrog()) {
        ctx.strokeStyle = kolor;
        ctx.lineWidth = szerokosc;
        ctx.setLineDash(kreski ?? []);
        ctx.stroke(new Path2D(d));
    }

    ctx.restore();
}

// --- zdarzenia (wołane z podlaczZdarzenia w ui.js) ---

function podlaczZdarzeniaDrog() {
    el.roadsLoad.addEventListener("click", () => el.roadsInput.click());
    el.roadsInput.addEventListener("change", wczytajPlikDrog);
    el.roadsRemove.addEventListener("click", usunDrogi);
    el.roadsShow.addEventListener("change", () => {
        stan.drogiWidoczne = el.roadsShow.checked;
        renderujDrogi();
    });

    document.addEventListener("click", (zdarzenie) => {
        if (!el.roadsMenu.contains(zdarzenie.target)) {
            el.roadsMenu.open = false;
        }
    });

    el.roadsMenu.addEventListener("keydown", (zdarzenie) => {
        if (zdarzenie.key === "Escape") {
            el.roadsMenu.open = false;
            el.roadsMenu.querySelector("summary").focus();
        }
    });
}
