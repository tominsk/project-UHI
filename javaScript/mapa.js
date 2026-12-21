// =====================================================================
// mapa.js — dymek nad polem, zoom i przesuwanie mapy
//
//   kółko myszy        przybliża i oddala; pole pod kursorem zostaje na miejscu
//   prawy przycisk     przytrzymany przesuwa mapę
//   Shift + kółko      przewija mapę w bok
//   + i −              to samo względem środka widocznej mapy
//   ⛶                  cała mapa w oknie
//   ↔                  mapa na całą szerokość okna
//   Reset              domyślny rozmiar pól
// =====================================================================

// --- dymek ---

let dymekPola = null;
let kursor = { x: 0, y: 0 };

// Tylko najważniejsze: teren, temperatura w wybranej porze doby, dzielnica
// i wysokość. Reszta jest w zakładkach „Pole” i „Panel ekspercki”.
function trescDymkaPola(pole) {
    const pora = { mean: "", day: ` · ${t("phaseDay")}`, night: ` · ${t("phaseNight")}` }[stan.poraDoby];
    const wiersze = [
        nowyWezel("strong", "", `${pole.teren.ikona} ${nazwaTerenu(pole.teren)}`),
        nowyWezel("div", "field-tooltip-temp", `${fmt(temperaturaPola(pole))}°C`),
        nowyWezel("div", "", `ΔT ${fmtZnak(temperaturaPola(pole) - odniesieniePory())}°C${pora}`)
    ];

    if (przypiecie(najechanePole)?.nazwa) {
        wiersze.unshift(nowyWezel("div", "", `📌 ${przypiecie(najechanePole).nazwa}`));
    }

    if (pole.district !== null) {
        wiersze.push(nowyWezel("div", "field-tooltip-note", opisDzielnicyPola(pole)));
    }

    if (pole.wysokosc) {
        wiersze.push(nowyWezel("div", "field-tooltip-note", `${t("height")}: ${pole.wysokosc} m`));
    }

    return wiersze;
}

// Wołane też po każdym rysowaniu mapy: dymek pokazuje aktualną turę.
function renderujDymekPola() {
    if (!dymekPola) {
        return;                          // przed podłączeniem zdarzeń
    }

    dymekPola.hidden = najechanePole < 0;

    if (dymekPola.hidden) {
        return;
    }

    dymekPola.replaceChildren(...trescDymkaPola(stan.miasto[najechanePole]));
    ustawDymekPola();
}

// Pod kursorem po prawej; przy krawędzi okna po jego drugiej stronie.
function ustawDymekPola() {
    const odstep = 16;
    const { offsetWidth: szer, offsetHeight: wys } = dymekPola;
    const prawo = kursor.x + odstep + szer <= window.innerWidth;
    const dol = kursor.y + odstep + wys <= window.innerHeight;

    dymekPola.style.left = `${prawo ? kursor.x + odstep : kursor.x - odstep - szer}px`;
    dymekPola.style.top = `${dol ? kursor.y + odstep : kursor.y - odstep - wys}px`;
}

function opuscPole() {
    najechanePole = -1;
    czyscPodswietlenie();
    renderujDymekPola();
}

// --- zoom ---

const SZEROKOSC_PASKA = 18;      // px — miejsce na pionowy pasek przewijania

// Zmienia rozmiar pól tak, żeby punkt mapy pod (x, y) w oknie został na miejscu.
function ustawZoom(rozmiar, x, y) {
    const { paddingLeft, paddingTop } = getComputedStyle(el.board);
    const poczatek = () => {
        const plansza = el.board.getBoundingClientRect();
        return { x: plansza.left + parseFloat(paddingLeft), y: plansza.top + parseFloat(paddingTop) };
    };

    const przed = poczatek();
    const skala = rozmiar / stan.rozmiarKomorki;

    stan.rozmiarKomorki = rozmiar;
    ustawRozmiarKomorki();

    const po = poczatek();
    el.mapViewport.scrollBy(po.x + (x - przed.x) * skala - x, po.y + (y - przed.y) * skala - y);
}

// krok: 1 = przybliż, -1 = oddal. Po dopasowaniu do okna rozmiar może być
// spoza listy, więc szukamy najbliższego większego albo mniejszego.
function zmienZoom(krok, x, y) {
    const rozmiary = CONFIG.ROZMIARY_KOMORKI;
    const nowy = krok > 0
        ? rozmiary.find(r => r > stan.rozmiarKomorki)
        : rozmiary.findLast(r => r < stan.rozmiarKomorki);

    if (nowy) {
        ustawDopasowanie(null);
        ustawZoom(nowy, x, y);
    }
}

function zmienZoomPrzyciskiem(krok) {
    const mapa = el.mapViewport.getBoundingClientRect();
    zmienZoom(krok, mapa.left + el.mapViewport.clientWidth / 2, mapa.top + el.mapViewport.clientHeight / 2);
}

// Największe pola, przy których mapa mieści się w oknie w całości ("calosc")
// albo zajmuje całą jego szerokość, a resztę się przewija ("szerokosc").
function rozmiarDopasowany(tryb) {
    const odstepy = (element, ...strony) => strony
        .reduce((suma, nazwa) => suma + parseFloat(getComputedStyle(element)["padding" + nazwa]), 0);
    // Pole ma pełną liczbę pikseli ekranu, inaczej między polami widać cienkie linie.
    const gestosc = window.devicePixelRatio || 1;
    const pole = (miejsce, ...strony) => {
        const bok = miejsce - odstepy(el.mapViewport, ...strony) - odstepy(el.board, ...strony);
        return Math.floor(bok / stan.rozmiar * gestosc) / gestosc;
    };

    // offset*, a nie client*: gdy widać całą mapę, pasków przewijania nie ma.
    const wSzerokosci = pole(el.mapViewport.offsetWidth, "Left", "Right");
    const wWysokosci = pole(el.mapViewport.offsetHeight, "Top", "Bottom");
    let rozmiar = Math.min(wSzerokosci, wWysokosci, CONFIG.ROZMIARY_KOMORKI.at(-1));

    if (tryb === "szerokosc") {
        rozmiar = wSzerokosci <= wWysokosci
            ? wSzerokosci
            : pole(el.mapViewport.offsetWidth - SZEROKOSC_PASKA, "Left", "Right");
    }

    return Math.max(CONFIG.NAJMNIEJSZA_KOMORKA, rozmiar);
}

// Wołane po każdej zmianie miejsca na mapę: okna, paneli, legendy. Po ręcznym
// przybliżeniu (dopasowanie = null) rozmiar pól się nie zmienia.
function dopasujMape() {
    if (stan.dopasowanie) {
        const mapa = el.mapViewport.getBoundingClientRect();
        ustawZoom(rozmiarDopasowany(stan.dopasowanie), mapa.left + mapa.width / 2, mapa.top + mapa.height / 2);
    }

    el.fitView.classList.toggle("active", stan.dopasowanie === "calosc");
    el.fitWidth.classList.toggle("active", stan.dopasowanie === "szerokosc");
}

function ustawDopasowanie(tryb) {
    stan.dopasowanie = tryb;
    dopasujMape();
}

const PIKSELI_NA_KROK = 60;      // ząbek kółka to ok. 100 px, gładzik wysyła wiele małych ruchów
let przewiniete = 0;

function zoomKolkiem(zdarzenie) {
    if (zdarzenie.shiftKey) {
        return;                          // przewijanie w bok
    }

    zdarzenie.preventDefault();

    // Firefox podaje wiersze (1) albo strony (2) zamiast pikseli.
    const ruch = zdarzenie.deltaY * [1, 40, 400][zdarzenie.deltaMode];

    if (ruch * przewiniete < 0) {
        przewiniete = 0;                 // zmiana kierunku działa od razu
    }

    przewiniete += ruch;

    if (Math.abs(przewiniete) >= PIKSELI_NA_KROK) {
        zmienZoom(przewiniete < 0 ? 1 : -1, zdarzenie.clientX, zdarzenie.clientY);
        przewiniete = 0;
    }
}

// --- przesuwanie prawym przyciskiem ---

const PRAWY_PRZYCISK = 2;
let przesuwanie = null;          // { x, y, lewo, gora }: kursor i przewinięcie na początku
let mapaPrzesunieta = false;     // czy ostatnie naciśnięcie przesunęło mapę

function zacznijPrzesuwanie(zdarzenie) {
    if (zdarzenie.button !== PRAWY_PRZYCISK) {
        return;
    }

    przesuwanie = {
        x: zdarzenie.clientX, y: zdarzenie.clientY,
        lewo: el.mapViewport.scrollLeft, gora: el.mapViewport.scrollTop
    };

    opuscPole();
    el.mapViewport.classList.add("panning");
    el.mapViewport.setPointerCapture(zdarzenie.pointerId);     // działa też poza mapą i oknem
}

function przesunMape(zdarzenie) {
    if (przesuwanie) {
        mapaPrzesunieta = true;
        el.mapViewport.scrollTo(
            przesuwanie.lewo + przesuwanie.x - zdarzenie.clientX,
            przesuwanie.gora + przesuwanie.y - zdarzenie.clientY
        );
    }
}

function zakonczPrzesuwanie() {
    przesuwanie = null;
    el.mapViewport.classList.remove("panning");
}

// --- zdarzenia (wołane z podlaczZdarzenia w ui.js) ---

function podlaczZdarzeniaMapy() {
    dymekPola = nowyWezel("div", "chart-tooltip field-tooltip");
    dymekPola.hidden = true;
    document.body.append(dymekPola);

    el.board.addEventListener("mousemove", (zdarzenie) => {
        kursor = { x: zdarzenie.clientX, y: zdarzenie.clientY };

        const komorka = zdarzenie.target.closest(".cell");
        const index = komorka ? Number(komorka.dataset.index) : -1;

        if (przeciaganie) {
            return;
        }

        if (index < 0) {
            opuscPole();                 // ramka planszy
        } else if (index !== najechanePole) {
            czyscPodswietlenie();
            najechanePole = index;
            podswietlSasiadow(index);
            renderujDymekPola();
        } else {
            ustawDymekPola();
        }
    });

    el.board.addEventListener("mouseleave", opuscPole);

    el.mapViewport.addEventListener("wheel", zoomKolkiem, { passive: false });

    window.addEventListener("pointerdown", () => { mapaPrzesunieta = false; }, true);
    el.mapViewport.addEventListener("pointerdown", zacznijPrzesuwanie);
    el.mapViewport.addEventListener("pointermove", przesunMape);
    el.mapViewport.addEventListener("lostpointercapture", zakonczPrzesuwanie);    // po puszczeniu przycisku

    // Bez menu przeglądarki na mapie, także gdy przycisk puszczono już poza nią.
    window.addEventListener("contextmenu", (zdarzenie) => {
        if (mapaPrzesunieta || el.mapViewport.contains(zdarzenie.target)) {
            zdarzenie.preventDefault();
        }
    });

    el.zoomIn.addEventListener("click", () => zmienZoomPrzyciskiem(1));
    el.zoomOut.addEventListener("click", () => zmienZoomPrzyciskiem(-1));
    el.fitView.addEventListener("click", () => ustawDopasowanie("calosc"));
    el.fitWidth.addEventListener("click", () => ustawDopasowanie("szerokosc"));
    new ResizeObserver(dopasujMape).observe(el.mapViewport, { box: "border-box" });

    el.resetView.addEventListener("click", () => {
        ustawDopasowanie(null);
        stan.rozmiarKomorki = CONFIG.DOMYSLNE_ROZMIARY_KOMORKI[stan.rozmiar];
        ustawRozmiarKomorki();
    });
}
