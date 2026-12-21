// =====================================================================
// charts.js — wykres liniowy: historia temperatur, wykresy miasta i porównanie wariantów
//
// Zastępuje rysujWykresTemperatur() i rysujWykresMiasta() — dwie niemal
// identyczne funkcje po ~250 linii, w których podziałka osi Y i podpisy
// osi X były rysowane dwukrotnie (jedne na drugich), a canvas miał stały
// rozmiar 280x160 przy panelu o szerokości 250 px.
// =====================================================================

const WYKRES = {
    wysokosc: 160,
    margines: { lewy: 46, prawy: 14, gora: 14, dol: 26 },
    kolorLinii: "#4da6ff",
    kolorSiatki: "rgba(255,255,255,0.15)",
    kolorTekstu: "#cbd5e1",
    kolorOsi: "#ffffff",
    czcionka: "10px sans-serif",
    liczbaPodzialek: 4,
    opisTury: tura => [String(tura)],    // wiersze podpisu osi X
    liczba: tekst => tekst
};

// punkty: [{ tura, temperatura }] — jedna linia (historia pola).
function rysujWykres(canvas, punkty) {
    rysujWykresSerii(canvas, [{ kolor: WYKRES.kolorLinii, punkty: punkty.map(p => ({ tura: p.tura, wartosc: p.temperatura })) }]);
}

// serie: [{ kolor, punkty: [{ tura, wartosc }] }]. Oś X to numery tur ze
// wszystkich serii, więc seria może zaczynać się później (np. min/max miasta
// po wczytaniu starszego zapisu bez tych wartości). Rysuje na canvasie dopasowanym do jego
// szerokości w CSS i do gęstości pikseli ekranu (ostry obraz na Retina).
// znak: podpisy osi Y ze znakiem (+0,5°C), np. dla ΔT.
// zDatami: tury to tury miasta, więc dymek nad punktem pokazuje ich datę
// (wykres wariantów liczy tury od własnego startu — tam bez daty).
// Seria może mieć nazwę ("min", wariant) — pokazuje ją dymek.
function rysujWykresSerii(canvas, serie, znak = false, zDatami = true) {
    canvas.wykres = { serie, znak, zDatami };       // dla eksportu (eksport.js)

    const dpr = window.devicePixelRatio || 1;
    const szer = canvas.clientWidth || 250;
    const wys = WYKRES.wysokosc;

    canvas.width = Math.round(szer * dpr);     // przypisanie czyści canvas
    canvas.height = Math.round(wys * dpr);

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // Punkty dla dymka (podlaczDymkiWykresow).
    canvas.punktyWykresu = narysujWykres(ctx, szer, wys, serie, znak, WYKRES).map(p => ({ ...p, znak, zDatami }));
    odswiezPrzyciskPng(canvas);
}

// Samo rysowanie, na ekran i do pliku. Zwraca położenia punktów:
// [{ x, y, tura, wartosc, nazwa, kolor }]; [] = za mało danych. styl: jak WYKRES.
function narysujWykres(ctx, szer, wys, serie, znak, styl) {
    const punkty = [];
    const tury = [...new Set(serie.flatMap(s => s.punkty.map(p => p.tura)))].sort((a, b) => a - b);

    if (tury.length < 2) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(t("chartNeedData"), szer / 2, wys / 2);
        return punkty;
    }

    const m = styl.margines;
    const lewo = m.lewy;
    const prawo = szer - m.prawy;
    const gora = m.gora;
    const dol = wys - m.dol;

    const wszystkie = serie.flatMap(s => s.punkty.map(p => p.wartosc));
    let min = wszystkie.reduce((a, b) => Math.min(a, b));
    let max = wszystkie.reduce((a, b) => Math.max(a, b));

    if (max - min < 1) {            // płaska linia: wyśrodkuj zamiast kleić do dołu
        const srodek = (max + min) / 2;
        min = srodek - 0.5;
        max = srodek + 0.5;
    }

    const pierwsza = tury[0];
    const ostatnia = tury[tury.length - 1];
    const x = tura => lewo + ((tura - pierwsza) / (ostatnia - pierwsza)) * (prawo - lewo);
    const y = wartosc => dol - ((wartosc - min) / (max - min)) * (dol - gora);

    // --- siatka i podziałka osi Y (jednokrotnie) ---

    ctx.font = styl.czcionka;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;

    for (let i = 0; i <= styl.liczbaPodzialek; i++) {
        const wartosc = max - ((max - min) * i) / styl.liczbaPodzialek;
        const py = y(wartosc);

        ctx.strokeStyle = styl.kolorSiatki;
        ctx.beginPath();
        ctx.moveTo(lewo, py);
        ctx.lineTo(prawo, py);
        ctx.stroke();

        ctx.fillStyle = styl.kolorTekstu;
        ctx.fillText(styl.liczba(znak ? fmtZnak(wartosc) : fmt(wartosc)) + "°C", lewo - 6, py);
    }

    // --- osie ---

    ctx.strokeStyle = styl.kolorOsi;
    ctx.beginPath();
    ctx.moveTo(lewo, gora);
    ctx.lineTo(lewo, dol);
    ctx.lineTo(prawo, dol);
    ctx.stroke();

    // --- podziałka osi X: numery tur pod kreskami (jednokrotnie) ---

    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    const indeksyPodzialek = new Set();

    for (let i = 0; i <= styl.liczbaPodzialek; i++) {
        indeksyPodzialek.add(Math.round((i * (tury.length - 1)) / styl.liczbaPodzialek));
    }

    for (const indeks of indeksyPodzialek) {
        const px = x(tury[indeks]);

        ctx.strokeStyle = styl.kolorOsi;
        ctx.beginPath();
        ctx.moveTo(px, dol);
        ctx.lineTo(px, dol + 4);
        ctx.stroke();

        ctx.fillStyle = styl.kolorTekstu;
        styl.opisTury(tury[indeks]).forEach((tekst, nr) => ctx.fillText(tekst, px, dol + 6 + nr * 17));
    }

    // --- linie i punkty pomiarowe ---

    // Przy długiej historii kropki zlałyby się w grubą linię.
    const promien = tury.length > 150 ? 0 : tury.length > 30 ? 2 : 3;

    for (const seria of serie) {
        ctx.strokeStyle = seria.kolor;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.beginPath();

        seria.punkty.forEach((p, indeks) => {
            if (indeks === 0) {
                ctx.moveTo(x(p.tura), y(p.wartosc));
            } else {
                ctx.lineTo(x(p.tura), y(p.wartosc));
            }
        });

        ctx.stroke();
        ctx.fillStyle = seria.kolor;

        seria.punkty.forEach((p) => {
            const [px, py] = [x(p.tura), y(p.wartosc)];

            if (promien) {
                ctx.beginPath();
                ctx.arc(px, py, promien, 0, Math.PI * 2);
                ctx.fill();
            }

            punkty.push({ x: px, y: py, tura: p.tura, wartosc: p.wartosc, nazwa: seria.nazwa, kolor: seria.kolor });
        });
    }

    return punkty;
}

// ---------------------------------------------------------------------
// Zakładka "Wykresy": cztery serie historii miasta (uhi/model.py,
// _zapisz_historie). Osobno — każda na swoim wykresie i we własnej skali;
// nałożone — na jednym wykresie, z wyborem serii. Wszystkie pokazują średnią
// dobową, dzień (maksimum dobowe) albo noc (minimum) — stan.poraDoby, jak mapa.
// ---------------------------------------------------------------------

const SERIE_MIASTA = [
    { id: "srednia", pola: { mean: "temperatura", day: "dzien", night: "noc" }, kolor: "#fbbf24", tytul: "cityTempChart", nazwa: "seriesAvg" },
    { id: "tlo", pola: { mean: "tlo", day: "dzienTlo", night: "nocTlo" }, kolor: "#4ade80", tytul: "cityBackgroundChart", nazwa: "seriesBackground" },
    { id: "max", pola: { mean: "max", day: "dzienMax", night: "nocMax" }, kolor: "#f87171", tytul: "cityMaxChart", nazwa: "seriesMax" },
    { id: "min", pola: { mean: "min", day: "dzienMin", night: "nocMin" }, kolor: "#38bdf8", tytul: "cityMinChart", nazwa: "seriesMin" }
];

// Punkty serii z historii miasta; wpisy bez tej wartości (starszy zapis) pomija.
function punktySeriiMiasta(seria) {
    const pole = seria.pola[stan.poraDoby];

    return stan.historiaMiasta
        .filter(w => typeof w[pole] === "number")
        .map(w => ({ tura: w.tura, wartosc: w[pole] }));
}

// Buduje raz: nagłówek + canvas na serię (osobno) i pola wyboru serii (nałożone).
function zbudujWykresyMiasta() {
    el.cityCharts.replaceChildren(...SERIE_MIASTA.flatMap((seria) => {
        const naglowek = nowyWezel("h3", "chart-title");
        const probka = nowyWezel("span", "legend-swatch");
        const canvas = nowyWezel("canvas");

        probka.style.background = seria.kolor;
        naglowek.append(probka, nowyWezel("span"));
        naglowek.dataset.seria = seria.id;
        canvas.dataset.seria = seria.id;

        return [naglowek, canvas];
    }));

    el.cityOverlaySeries.replaceChildren(...SERIE_MIASTA.map((seria) => {
        const etykieta = nowyWezel("label", "chart-series-option");
        const pole = nowyWezel("input");
        const probka = nowyWezel("span", "legend-swatch");

        pole.type = "checkbox";
        pole.value = seria.id;
        probka.style.background = seria.kolor;
        etykieta.append(pole, probka, nowyWezel("span"));

        return etykieta;
    }));
}

function renderujWykresyMiasta() {
    const nalozone = stan.wykresyNalozone;

    el.chartsOverlay.checked = nalozone;
    el.cityCharts.hidden = nalozone;
    el.cityOverlay.hidden = !nalozone;

    const pora = t(TEKSTY_PORY[stan.poraDoby]);
    el.chartsPhaseHint.textContent = t(TEKSTY_PORY[stan.poraDoby] + "Hint");
    el.cityOverlayTitle.textContent = `${t("cityOverlayChart")} · ${pora}`;

    // Podpisy przy każdym renderze: zmiana języka nie buduje wykresów od nowa.
    el.cityCharts.querySelectorAll("h3").forEach((naglowek) => {
        const seria = SERIE_MIASTA.find(s => s.id === naglowek.dataset.seria);
        naglowek.lastChild.textContent = `${t(seria.tytul)} · ${pora}`;
    });

    el.cityOverlaySeries.querySelectorAll("label").forEach((etykieta, nr) => {
        const seria = SERIE_MIASTA[nr];
        etykieta.querySelector("input").checked = stan.wykresyWidoczne.includes(seria.id);
        etykieta.lastChild.textContent = t(seria.nazwa);
    });

    if (stan.panel !== "charts") {
        return;      // ukryty canvas ma szerokość 0
    }

    if (nalozone) {
        const serie = SERIE_MIASTA
            .filter(s => stan.wykresyWidoczne.includes(s.id))
            .map(s => ({ kolor: s.kolor, nazwa: t(s.nazwa), punkty: punktySeriiMiasta(s) }));

        rysujWykresSerii(el.cityOverlayChart, serie);
        return;
    }

    el.cityCharts.querySelectorAll("canvas").forEach((canvas) => {
        const seria = SERIE_MIASTA.find(s => s.id === canvas.dataset.seria);
        rysujWykresSerii(canvas, [{ kolor: seria.kolor, nazwa: t(seria.nazwa), punkty: punktySeriiMiasta(seria) }]);
    });
}

// ---------------------------------------------------------------------
// Dymek nad punktem: data tury i wartość. Jeden nasłuch na całą stronę
// obsługuje każdy canvas, który rysujWykresSerii() opisał punktami.
// ---------------------------------------------------------------------

const PROMIEN_TRAFIENIA = 8;     // px od środka kropki

// Data tury miasta: tura 0 to data startowa, każda tura to jeden dzień
// (uhi/klimat.py, kalendarz), więc liczymy wstecz od daty bieżącej tury.
function dataTuryIso(tura) {
    const [r, m, d] = stan.kalendarz.data.split("-").map(Number);
    const dzien = new Date(Date.UTC(r, m - 1, d - (stan.tura - tura)));

    return dzien.toISOString().slice(0, 10);
}

const dataTury = tura => fmtData(dataTuryIso(tura), stan.lang);

function opisPunktu(p) {
    const wartosc = (p.znak ? fmtZnak(p.wartosc, 2) : fmt(p.wartosc, 2)) + "°C";
    const kiedy = p.zDatami ? `${dataTury(p.tura)} · ${t("turnShort", { n: p.tura })}` : t("turnShort", { n: p.tura });
    const tekst = nowyWezel("span", "", p.nazwa ? `${p.nazwa}: ${wartosc}` : wartosc);
    const probka = nowyWezel("span", "legend-swatch");

    probka.style.background = p.kolor;
    tekst.prepend(probka);

    return [nowyWezel("div", "chart-tooltip-date", kiedy), tekst];
}

// Najbliższa kropka pod kursorem albo null.
function punktPodKursorem(canvas, zdarzenie) {
    const ramka = canvas.getBoundingClientRect();
    const mx = zdarzenie.clientX - ramka.left;
    const my = zdarzenie.clientY - ramka.top;
    let najblizszy = null;
    let odleglosc = PROMIEN_TRAFIENIA ** 2;

    for (const p of canvas.punktyWykresu) {
        const d = (p.x - mx) ** 2 + (p.y - my) ** 2;

        if (d <= odleglosc) {
            najblizszy = p;
            odleglosc = d;
        }
    }

    return najblizszy;
}

function podlaczDymkiWykresow() {
    const dymek = nowyWezel("div", "chart-tooltip");
    dymek.hidden = true;
    document.body.append(dymek);

    document.addEventListener("mousemove", (zdarzenie) => {
        const canvas = zdarzenie.target;
        const punkt = canvas.punktyWykresu ? punktPodKursorem(canvas, zdarzenie) : null;

        if (canvas.punktyWykresu) {
            canvas.style.cursor = punkt ? "pointer" : "";
        }

        if (!punkt) {
            dymek.hidden = true;
            return;
        }

        dymek.replaceChildren(...opisPunktu(punkt));
        dymek.hidden = false;

        // Nad kursorem; przy prawej krawędzi okna — na lewo od niego.
        const szer = dymek.offsetWidth;
        const lewo = Math.min(zdarzenie.clientX + 12, window.innerWidth - szer - 8);
        dymek.style.left = `${lewo}px`;
        dymek.style.top = `${zdarzenie.clientY - dymek.offsetHeight - 10}px`;
    });
}
