// =====================================================================
// charts.js — wykres liniowy: historia temperatur i porównanie wariantów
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
    liczbaPodzialek: 4
};

// punkty: [{ tura, temperatura }] — jedna linia (historia pola albo miasta).
function rysujWykres(canvas, punkty) {
    rysujWykresSerii(canvas, [{ kolor: WYKRES.kolorLinii, punkty: punkty.map(p => ({ tura: p.tura, wartosc: p.temperatura })) }]);
}

// serie: [{ kolor, punkty: [{ tura, wartosc }] }] — wszystkie z tymi samymi
// turami (oś X z pierwszej serii). Rysuje na canvasie dopasowanym do jego
// szerokości w CSS i do gęstości pikseli ekranu (ostry obraz na Retina).
// znak: podpisy osi Y ze znakiem (+0,5°C), np. dla ΔT.
function rysujWykresSerii(canvas, serie, znak = false) {
    const dpr = window.devicePixelRatio || 1;
    const szer = canvas.clientWidth || 250;
    const wys = WYKRES.wysokosc;

    canvas.width = Math.round(szer * dpr);     // przypisanie czyści canvas
    canvas.height = Math.round(wys * dpr);

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    const punkty = serie.length ? serie[0].punkty : [];

    if (punkty.length < 2) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(t("chartNeedData"), szer / 2, wys / 2);
        return;
    }

    const m = WYKRES.margines;
    const lewo = m.lewy;
    const prawo = szer - m.prawy;
    const gora = m.gora;
    const dol = wys - m.dol;

    const wszystkie = serie.flatMap(s => s.punkty.map(p => p.wartosc));
    let min = Math.min(...wszystkie);
    let max = Math.max(...wszystkie);

    if (max - min < 1) {            // płaska linia: wyśrodkuj zamiast kleić do dołu
        const srodek = (max + min) / 2;
        min = srodek - 0.5;
        max = srodek + 0.5;
    }

    const x = indeks => lewo + (indeks / (punkty.length - 1)) * (prawo - lewo);
    const y = wartosc => dol - ((wartosc - min) / (max - min)) * (dol - gora);

    // --- siatka i podziałka osi Y (jednokrotnie) ---

    ctx.font = "10px sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 1;

    for (let i = 0; i <= WYKRES.liczbaPodzialek; i++) {
        const wartosc = max - ((max - min) * i) / WYKRES.liczbaPodzialek;
        const py = y(wartosc);

        ctx.strokeStyle = WYKRES.kolorSiatki;
        ctx.beginPath();
        ctx.moveTo(lewo, py);
        ctx.lineTo(prawo, py);
        ctx.stroke();

        ctx.fillStyle = WYKRES.kolorTekstu;
        ctx.fillText((znak ? fmtZnak(wartosc) : fmt(wartosc)) + "°C", lewo - 6, py);
    }

    // --- osie ---

    ctx.strokeStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(lewo, gora);
    ctx.lineTo(lewo, dol);
    ctx.lineTo(prawo, dol);
    ctx.stroke();

    // --- podziałka osi X: numery tur pod kreskami (jednokrotnie) ---

    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    const indeksyPodzialek = new Set();

    for (let i = 0; i <= WYKRES.liczbaPodzialek; i++) {
        indeksyPodzialek.add(Math.round((i * (punkty.length - 1)) / WYKRES.liczbaPodzialek));
    }

    for (const indeks of indeksyPodzialek) {
        const px = x(indeks);

        ctx.strokeStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(px, dol);
        ctx.lineTo(px, dol + 4);
        ctx.stroke();

        ctx.fillStyle = WYKRES.kolorTekstu;
        ctx.fillText(String(punkty[indeks].tura), px, dol + 6);
    }

    // --- linie i punkty pomiarowe ---

    const promien = punkty.length > 30 ? 2 : 3;

    for (const seria of serie) {
        ctx.strokeStyle = seria.kolor;
        ctx.lineWidth = 2;
        ctx.beginPath();

        seria.punkty.forEach((p, indeks) => {
            if (indeks === 0) {
                ctx.moveTo(x(indeks), y(p.wartosc));
            } else {
                ctx.lineTo(x(indeks), y(p.wartosc));
            }
        });

        ctx.stroke();
        ctx.fillStyle = seria.kolor;

        seria.punkty.forEach((p, indeks) => {
            ctx.beginPath();
            ctx.arc(x(indeks), y(p.wartosc), promien, 0, Math.PI * 2);
            ctx.fill();
        });
    }
}
