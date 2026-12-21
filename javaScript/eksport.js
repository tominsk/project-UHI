// =====================================================================
// eksport.js — mapa i wykresy do PNG, dane wykresów do CSV
//
// Obrazy mają białe tło i ciemny tekst, bo trafiają do dokumentów. Wykres
// rysuje ta sama funkcja co na ekranie (charts.js, narysujWykres), tylko
// w innym stylu i większy.
// =====================================================================

const DRUK = {
    skala: 2,                            // piksele obrazu na jednostkę rysunku
    szerokosc: 800, wysokosc: 450,       // wykres
    tekst: "#1e293b",
    drugi: "#475569",                    // tekst mniej ważny
    font: "'Segoe UI', Arial, sans-serif"
};

// --- pliki ---

function pobierzBlob(nazwa, blob) {
    const url = URL.createObjectURL(blob);
    const odnosnik = document.createElement("a");

    odnosnik.href = url;
    odnosnik.download = nazwa;
    document.body.append(odnosnik);
    odnosnik.click();
    odnosnik.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// "Kraków_wykres-tlo-noc_tura25": nazwa miasta, treść, tura.
const nazwaEksportu = tresc => nazwaPliku(`${stan.nazwaMiasta ?? t("exportCity")}_${tresc}_${t("exportTurn")}${stan.tura}`);

function pobierzPng(canvas, tresc) {
    canvas.toBlob((blob) => {
        if (blob) {
            pobierzBlob(nazwaEksportu(tresc) + ".png", blob);
        } else {
            pokazKomunikat(t("exportError"), "error");
        }
    }, "image/png");
}

function nowaKartka(szer, wys) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(szer * DRUK.skala);
    canvas.height = Math.round(wys * DRUK.skala);

    const ctx = canvas.getContext("2d");
    ctx.scale(DRUK.skala, DRUK.skala);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, szer, wys);
    ctx.textBaseline = "top";

    return { canvas, ctx };
}

// 1.3 -> 1,3 po polsku; nie dla tekstów z datami.
const przecinek = tekst => stan.lang === "pl" ? tekst.replace(/(\d)\.(\d)/g, "$1,$2") : tekst;

const czcionka = (rozmiar, grubosc = "normal") => `${grubosc} ${rozmiar}px ${DRUK.font}`;

// Dzieli tekst na wiersze nie szersze niż szer (czcionka ustawiona w ctx).
function zawijaj(ctx, tekst, szer) {
    const wiersze = [];

    for (const slowo of tekst.split(/\s+/)) {
        const proba = wiersze.length ? `${wiersze.at(-1)} ${slowo}` : slowo;

        if (wiersze.length && ctx.measureText(proba).width <= szer) {
            wiersze[wiersze.length - 1] = proba;
        } else {
            wiersze.push(slowo);
        }
    }

    return wiersze;
}

// --- wykresy ---

// Jasne kolory z ekranu ginęłyby na białym tle: przyciemnia kolor "#rrggbb"
// do kontrastu co najmniej 3:1 (WCAG dla elementów graficznych).
function kolorDoDruku(kolor) {
    let rgb = [1, 3, 5].map(i => parseInt(kolor.slice(i, i + 2), 16));
    const kontrast = () => {
        const [r, g, b] = rgb.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
    };

    while (kontrast() < 3) {
        rgb = rgb.map(v => v * 0.95);
    }

    return `rgb(${rgb.map(Math.round).join(", ")})`;
}

// Legenda pod wykresem: pozycje w wierszach i wysokość do odjęcia od wykresu.
function ulozLegende(ctx, serie, szer) {
    const pozycje = [];
    let x = 0;
    let wiersz = 0;

    ctx.font = czcionka(13);

    for (const seria of serie) {
        const dlugosc = ctx.measureText(seria.nazwa).width + 40;

        if (x > 0 && x + dlugosc > szer) {
            x = 0;
            wiersz++;
        }

        pozycje.push({ seria, x, y: wiersz * 20 });
        x += dlugosc;
    }

    return { pozycje, wysokosc: (wiersz + 1) * 20 + 10 };
}

function wykresDoPng(canvasEkranu, tytul) {
    const { serie, znak, zDatami } = canvasEkranu.wykres;
    const szer = DRUK.szerokosc;
    const doDruku = serie.map(s => ({ ...s, kolor: kolorDoDruku(s.kolor) }));
    const legenda = serie.length > 1
        ? ulozLegende(nowaKartka(1, 1).ctx, doDruku, szer - 90)
        : { pozycje: [], wysokosc: 0 };
    const wys = DRUK.wysokosc + legenda.wysokosc;
    const { canvas, ctx } = nowaKartka(szer, wys);
    const dol = 52 + legenda.wysokosc;

    ctx.fillStyle = DRUK.tekst;
    ctx.font = czcionka(17, "600");
    ctx.fillText(tytul, 20, 16, szer - 40);

    narysujWykres(ctx, szer, wys, doDruku, znak, {
        margines: { lewy: 78, prawy: 44, gora: 56, dol },
        czcionka: czcionka(13),
        kolorSiatki: "#e2e8f0",
        kolorOsi: "#64748b",
        kolorTekstu: DRUK.tekst,
        liczbaPodzialek: 5,
        opisTury: tura => zDatami ? [String(tura), dataTury(tura)] : [String(tura)],
        liczba: przecinek
    });

    // Podpis osi X po lewej, w wierszu z numerami tur.
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = czcionka(13);
    ctx.fillStyle = DRUK.drugi;
    ctx.fillText(t("turn"), 10, wys - dol + 6);

    for (const { seria, x, y } of legenda.pozycje) {
        const gora = wys - legenda.wysokosc + y;

        ctx.fillStyle = seria.kolor;
        ctx.fillRect(78 + x, gora + 7, 16, 4);
        ctx.fillStyle = DRUK.tekst;
        ctx.fillText(seria.nazwa, 78 + x + 22, gora);
    }

    return canvas;
}

// Przycisk „PNG” pod wykresem. tytul i tresc (do nazwy pliku) są funkcjami:
// zależą od języka i pory doby w chwili kliknięcia.
function dodajPrzyciskPng(canvas, tytul, tresc) {
    const przycisk = nowyWezel("button", "chart-export", "PNG");

    przycisk.type = "button";
    przycisk.disabled = true;            // włącza go rysujWykresSerii, gdy są dane
    przycisk.addEventListener("click", () => pobierzPng(wykresDoPng(canvas, tytul()), tresc()));
    canvas.przyciskPng = przycisk;
    canvas.after(przycisk);
}

function odswiezPrzyciskPng(canvas) {
    if (canvas.przyciskPng) {
        canvas.przyciskPng.disabled = !canvas.punktyWykresu.length;
        canvas.przyciskPng.title = t("exportChartTitle");
    }
}

const poraDoNazwy = () => t({ mean: "exportMean", day: "exportDay", night: "exportNight" }[stan.poraDoby]);

// --- mapa ---

const PINEZKA = new Path2D("M12 1a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8z");

// Wiersze legendy widocznej obok mapy: { kolor, tekst, dopisek } albo { naglowek }.
function wierszeLegendyMapy() {
    const legenda = { terrain: el.terrainLegend, temperature: el.temperatureLegend, districts: el.districtsLegend }[stan.widok];

    return [...legenda.children].map((wiersz) => {
        const opis = wiersz.lastElementChild;

        return opis ? {
            kolor: wiersz.firstElementChild.style.background,
            tekst: opis.firstChild.textContent,
            dopisek: przecinek(opis.querySelector("small")?.textContent ?? "")
        } : { naglowek: przecinek(bezEmoji(wiersz.textContent)) };
    });
}

function narysujPinezki(ctx, x0, y0, bok, pole) {
    const n = stan.rozmiar;

    for (const p of stan.przypiete) {
        const x = x0 + (p.index % n + 0.5) * pole;
        const y = y0 + (Math.floor(p.index / n) + 0.5) * pole;

        // Czubek pinezki wskazuje środek pola.
        ctx.save();
        ctx.translate(x - 12, y - 23);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.fillStyle = "#e11d48";
        ctx.stroke(PINEZKA);
        ctx.fill(PINEZKA);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(12, 9, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Podpis po prawej, a przy prawej krawędzi mapy po lewej; biała obwódka.
        ctx.font = czcionka(13, "600");
        const podpis = nazwaPrzypiecia(p);
        const wPrawo = x + 12 + ctx.measureText(podpis).width <= x0 + bok;
        const xPodpisu = x + (wPrawo ? 12 : -12);
        const yPodpisu = Math.max(y0 + 2, y - 22);

        ctx.textAlign = wPrawo ? "left" : "right";
        ctx.lineWidth = 4;
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#ffffff";
        ctx.fillStyle = DRUK.tekst;
        ctx.strokeText(podpis, xPodpisu, yPodpisu);
        ctx.fillText(podpis, xPodpisu, yPodpisu);
        ctx.textAlign = "left";
    }
}

// Rysuje legendę od (x, y0) i zwraca jej wysokość.
function narysujLegendeMapy(ctx, wiersze, x, y0, szer) {
    let y = y0;

    for (const w of wiersze) {
        const wciecie = w.naglowek ? 0 : 26;

        if (w.kolor) {
            ctx.fillStyle = w.kolor;
            ctx.fillRect(x, y + 1, 16, 16);
            ctx.strokeStyle = "#94a3b8";
            ctx.lineWidth = 0.5;
            ctx.strokeRect(x, y + 1, 16, 16);
        }

        for (const [tekst, rozmiar, kolor] of [[w.naglowek ?? w.tekst, 14, DRUK.tekst], [w.dopisek, 11.5, DRUK.drugi]]) {
            if (tekst) {
                ctx.font = czcionka(rozmiar, w.naglowek ? "600" : "normal");
                ctx.fillStyle = kolor;

                for (const linia of zawijaj(ctx, tekst, szer - wciecie)) {
                    ctx.fillText(linia, x + wciecie, y);
                    y += rozmiar * 1.35;
                }
            }
        }

        y += 7;
    }

    return y - y0;
}

// Podziałka 1 km i strzałka północy (wiersze siatki idą od północy).
function narysujPodzialke(ctx, x, y, bok, pole) {
    const kilometr = 1000 / CONFIG.ROZMIAR_POLA_M * pole;

    ctx.strokeStyle = DRUK.tekst;
    ctx.fillStyle = DRUK.tekst;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + kilometr, y);
    ctx.lineTo(x + kilometr, y - 5);
    ctx.stroke();
    ctx.font = czcionka(13);
    ctx.fillText("1 km", x, y + 5);

    const xN = x + bok - 10;
    ctx.beginPath();
    ctx.moveTo(xN, y - 10);
    ctx.lineTo(xN + 6, y + 6);
    ctx.lineTo(xN - 6, y + 6);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillText("N", xN, y + 8);
    ctx.textAlign = "left";
}

function mapaDoPng() {
    const n = stan.rozmiar;
    const pole = Math.floor(600 / n);
    const bok = n * pole;
    const margines = 20;
    const gora = 76;
    const szerLegendy = 230;
    const szer = margines * 3 + bok + szerLegendy;
    const legenda = wierszeLegendyMapy();

    // Wysokość legendy zależy od zawijania, więc najpierw rysujemy ją na próbę.
    const wysLegendy = narysujLegendeMapy(nowaKartka(1, 1).ctx, legenda, 0, 0, szerLegendy);
    const { canvas, ctx } = nowaKartka(szer, gora + Math.max(bok + 44, wysLegendy) + margines);

    const widok = t({ terrain: "exportTerrain", temperature: "exportTemperature", districts: "exportDistricts" }[stan.widok]);
    const km = fmt(n * CONFIG.ROZMIAR_POLA_M / 1000, 0);

    ctx.fillStyle = DRUK.tekst;
    ctx.font = czcionka(20, "600");
    ctx.fillText(stan.nazwaMiasta ? `${stan.nazwaMiasta} — ${widok}` : widok, margines, 14, szer - 2 * margines);
    ctx.font = czcionka(13);
    ctx.fillStyle = DRUK.drugi;
    ctx.fillText(
        [fmtData(stan.kalendarz.data, stan.lang), t("turnShort", { n: stan.tura }), t("mapSizeOption", { n, km })].join(" · "),
        margines, 46
    );

    const koloryDzielnic = new Map(stan.dzielnice.map(d => [d.id, d.kolor]));

    stan.miasto.forEach((p, i) => {
        ctx.fillStyle = kolorKomorki(p, koloryDzielnic);
        ctx.fillRect(margines + (i % n) * pole, gora + Math.floor(i / n) * pole, pole, pole);
    });

    narysujDrogi(ctx, margines, gora, pole);

    ctx.strokeStyle = DRUK.drugi;
    ctx.lineWidth = 1;
    ctx.strokeRect(margines, gora, bok, bok);

    narysujPinezki(ctx, margines, gora, bok, pole);
    narysujPodzialke(ctx, margines, gora + bok + 18, bok, pole);
    narysujLegendeMapy(ctx, legenda, margines * 2 + bok, gora, szerLegendy);

    return canvas;
}

function pobierzMapePng() {
    const widok = t({ terrain: "exportTerrainFile", temperature: "exportTemperatureFile", districts: "exportDistrictsFile" }[stan.widok]);
    pobierzPng(mapaDoPng(), stan.widok === "temperature" ? `${widok}-${poraDoNazwy()}` : widok);
}

// --- CSV (format jak w raportach: raport.js) ---

const KOLUMNY_HISTORII = {               // klucz wpisu historii miasta: [pl, en]
    temperatura: ["srednia_C", "mean_C"], min: ["min_C", "min_C"], max: ["max_C", "max_C"], tlo: ["tlo_C", "background_C"],
    dzien: ["dzien_srednia_C", "day_mean_C"], dzienMin: ["dzien_min_C", "day_min_C"],
    dzienMax: ["dzien_max_C", "day_max_C"], dzienTlo: ["dzien_tlo_C", "day_background_C"],
    noc: ["noc_srednia_C", "night_mean_C"], nocMin: ["noc_min_C", "night_min_C"],
    nocMax: ["noc_max_C", "night_max_C"], nocTlo: ["noc_tlo_C", "night_background_C"]
};

const KOLUMNY_POLA = { mean: ["srednia_C", "mean_C"], day: ["dzien_C", "day_C"], night: ["noc_C", "night_C"] };

const poJezyku = ([pl, en]) => stan.lang === "pl" ? pl : en;
const poczatekWiersza = tura => ({ [poJezyku(["tura", "turn"])]: tura, [poJezyku(["data", "date"])]: dataTuryIso(tura) });

// Wszystkie serie i pory doby naraz, niezależnie od tego, co pokazuje wykres.
function pobierzCsvMiasta() {
    const wiersze = stan.historiaMiasta.map(w => ({
        ...poczatekWiersza(w.tura),
        ...Object.fromEntries(Object.entries(KOLUMNY_HISTORII).map(([klucz, nazwy]) => [poJezyku(nazwy), w[klucz]]))
    }));

    pobierzCsv(nazwaEksportu(t("exportCityData")) + ".csv", csvZObiektow(wiersze));
}

// Tło, a potem kolumny każdego widocznego pola: średnia dobowa, dzień i noc.
function pobierzCsvPorownania() {
    const pola = widocznePrzypiete().map(p => ({
        opis: opisPrzypietego(p),
        historia: new Map((historiaPrzypietych[p.index] ?? []).map(wpis => [wpis[0], wpis]))
    }));
    const tlo = new Map(stan.historiaMiasta.map(w => [w.tura, w]));
    const tury = [...new Set(pola.flatMap(p => [...p.historia.keys()]))].sort((a, b) => a - b);

    if (!tury.length) {
        return;
    }

    const wiersze = tury.map((tura) => {
        const wiersz = poczatekWiersza(tura);

        for (const klucz of ["tlo", "dzienTlo", "nocTlo"]) {
            wiersz[poJezyku(KOLUMNY_HISTORII[klucz])] = tlo.get(tura)?.[klucz];
        }

        for (const { opis, historia } of pola) {
            for (const [pora, nazwy] of Object.entries(KOLUMNY_POLA)) {
                const wpis = historia.get(tura);
                wiersz[`${opis} ${poJezyku(nazwy)}`] = wpis && temperaturaZHistorii(wpis, pora);
            }
        }

        return wiersz;
    });

    pobierzCsv(nazwaEksportu(t("exportCompare")) + ".csv", csvZObiektow(wiersze));
}

// --- zdarzenia (wołane z podlaczZdarzenia w ui.js) ---

function podlaczEksport() {
    for (const canvas of el.cityCharts.querySelectorAll("canvas")) {
        const seria = SERIE_MIASTA.find(s => s.id === canvas.dataset.seria);

        dodajPrzyciskPng(
            canvas,
            () => `${t(seria.tytul)} · ${bezEmoji(t(TEKSTY_PORY[stan.poraDoby]))}`,
            () => `${t("exportChart")}-${bezEmoji(t(seria.nazwa))}-${poraDoNazwy()}`
        );
    }

    dodajPrzyciskPng(
        el.cityOverlayChart,
        () => bezEmoji(el.cityOverlayTitle.textContent),
        () => `${t("exportChart")}-${t("exportCityData")}-${poraDoNazwy()}`
    );
    dodajPrzyciskPng(
        el.compareChart,
        () => bezEmoji(el.compareTitle.textContent) + (stan.porownanieDelta ? ` · ${t("compareDelta")}` : ""),
        () => `${t("exportChart")}-${t("exportCompare")}-${poraDoNazwy()}`
    );
    dodajPrzyciskPng(
        el.temperatureChart,
        () => `${t("temperatureHistory")} · ${przypiecie(stan.aktywnePole)?.nazwa || t("fieldNumber", { n: stan.aktywnePole })}`,
        () => `${t("exportChart")}-${t("exportField")}-${stan.aktywnePole}`
    );
    dodajPrzyciskPng(
        el.variantsChart,
        () => t("variantsChartTitle"),
        () => `${t("exportChart")}-${t("exportVariants")}`
    );

    el.mapPng.addEventListener("click", pobierzMapePng);
    el.cityCsv.addEventListener("click", pobierzCsvMiasta);
}
