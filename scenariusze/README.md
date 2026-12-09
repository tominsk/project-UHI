# Scenariusze symulacji

Pliki JSON opisujące serie symulacji uruchamiane bez interfejsu:

```
node narzedzia/uruchom.js scenariusze/przyklad-A-bez-parku.json scenariusze/przyklad-B-park.json
```

Wyniki trafiają do `wyniki/<nazwa>/` (folder jest w `.gitignore` — wyniki
odtwarza się z scenariusza i commita modelu zapisanego w `metadane.json`).

## Pola scenariusza

| Pole | Wymagane | Opis |
|---|---|---|
| `nazwa` | nie (domyślnie nazwa pliku) | nazwa folderu wyników; litery, cyfry, spacje, `. _ -` |
| `opis` | nie | dowolny tekst, trafia do metadanych |
| `ziarna` | nie (domyślnie `[1]`) | lista ziaren; każde to osobna symulacja (seria Monte Carlo). Zamiast listy można podać `"ziarno": 7` |
| `miasto` | nie | `{ "udzialy": { "block": 50, ... } }` — generator (suma 100%), albo `{ "plik": "mapa.json" }` — mapa zapisana w symulatorze, albo `{ "qgis": "siatka.csv" }` — siatka z QGIS, CSV lub GeoJSON (docs/import-qgis.md; ścieżki względem pliku scenariusza); bez tego pola: miasto losowe |
| `dataStartowa` | nie | data tury 0, np. `"2026-07-01"`; domyślnie z pliku mapy albo `CONFIG.DATA_STARTOWA` (1 czerwca 2026) |
| `edycje` | nie | lista zmian stosowanych po zbudowaniu miasta (patrz niżej) |
| `pogoda` | nie (domyślnie `"losowa"`) | `"losowa"` (z ziarna) albo stała: `{ "zachmurzenie": "lowClouds", "wiatr": "noWind" }` |
| `anomalie` | nie (domyślnie z pliku mapy albo brak) | fale upałów / mrozów: `[{ "start": "2026-07-10", "dni": 7, "wartosc": 6, "pogoda": { "zachmurzenie": "lowClouds", "wiatr": "noWind" } }]`; `pogoda` może być `null` (losowa). W dniach anomalii jej siła zastępuje losową anomalię temperatury (docs/model.md, p. 4.6) |
| `parametry` | nie (domyślnie `{}`) | parametry modelu zmienione ręcznie, np. `{ "teren.block.lato": 1.3, "wymiana.dyfuzja": 0.04 }` (patrz niżej) |
| `tury` | tak | liczba kroków czasu (dni) po turze 0 |
| `wyniki` | nie | `{ "katalog": "wyniki", "polaKoncowe": true, "formatPl": false }`; `formatPl: true` = `;` i przecinek dziesiętny (polski Excel) |

### Edycje

Każda edycja wskazuje pola i to, co z nimi zrobić:

```json
{ "pola": [0, 1, 2], "teren": "park" }
{ "prostokat": { "wiersze": [7, 12], "kolumny": [7, 12] }, "teren": "water" }
{ "pola": [45], "pokrycie": { "block": 60, "park": 40 } }
```

Pole o numerze `i` leży w wierszu `i / 20` i kolumnie `i % 20` (siatka 20 × 20,
numeracja od 0, od lewego górnego rogu). Prostokąt obejmuje podane wiersze
i kolumny włącznie.

Na mapie z dzielnicami (`miasto.plik`) pola można wybrać po dzielnicy —
nazwą albo numerem id — i zawęzić do pól o danym terenie dominującym
(`zTerenu`, jeden teren albo lista):

```json
{ "dzielnica": "Śródmieście", "zTerenu": "plaza", "pokrycie": { "park": 80, "plaza": 20 } }
```

Gotowa mapa z dzielnicami i scenariuszami do porównań:
[`dzielnice-pogladowe/`](dzielnice-pogladowe/README.md).

### Parametry

Każdą liczbę modelu można zmienić bez edycji kodu. Identyfikatory i zakresy
są w `javaScript/parametry.js`; te same parametry zmienia zakładka
„Parametry” w symulatorze, a jej przycisk „Zapisz” daje plik
`{ "parametry": { ... } }` gotowy do wklejenia do scenariusza.

| Identyfikator | Znaczenie |
|---|---|
| `tlo.srednia`, `tlo.amplituda`, `tlo.dzienMaksimum` | krzywa tła klimatycznego |
| `wymiana.dyfuzja`, `wymiana.wagaNaroznikow` | wymiana ciepła z sąsiadami (`k` i waga narożnych) |
| `wymiana.pojemnoscBrzegu`, `wymiana.modyfikatorBrzegu` | teren podmiejski (brzeg siatki) |
| `pogoda.<klucz>.modyfikator`, `.waga`, `.natezenieUHI` | klucze z `ZACHMURZENIE` i `WIATR`, np. `pogoda.noWind.waga` |
| `anomalie.<heatWave/coldWave>.szansa`, `.silaMin`, `.silaMax`, `.dniMin`, `.dniMax` | losowe fale upałów / mrozów: szansa na sezon [%], zakres siły [°C] i czasu trwania [dni]; `szansa: 0` wyłącza |
| `pogoda.trwalosc`, `pogoda.anomaliaLato`, `pogoda.anomaliaZima`, `pogoda.anomaliaAutokorelacja` | trwałość pogody i losowa anomalia temperatury |
| `progi.przegrzanie`, `progi.wysokoscCienia`, `progi.karaCienia` | próg przegrzania i cień |
| `teren.<typ>.lato`, `.zima`, `.pojemnosc`, `.minWysokosc`, `.maxWysokosc` | typ terenu, np. `teren.block.lato` |

Model sprawdza zakresy, `min ≤ max` wysokości i stabilność schematu
(`k · Σw ≤ b_min`); błędny scenariusz kończy się komunikatem. Parametry
scenariusza mają pierwszeństwo przed parametrami zapisanymi w pliku mapy
(`miasto.plik`). Lista zmienionych parametrów trafia do `metadane.json`
(`parametryZmienione`).

Wartości zmienione ręcznie nie mają źródła w literaturze: nadają się do
analizy wrażliwości i eksperymentów, a w pracy trzeba je podać jawnie.

## Jak liczona jest jedna symulacja

1. Miasto z generatora / pliku, ziarno scenariusza.
2. Edycje (losowe elementy edycji też wynikają z ziarna).
3. Pogoda stała albo losowa.
4. Rozruch — stan ustalony miasta **po** edycjach (tura 0 bez stanu przejściowego).
5. `tury` kroków czasu; po każdym wiersz w `przebieg.csv`.

Scenariusze A i B z tymi samymi ziarnami mają to samo miasto wyjściowe
i tę samą pogodę, więc różnica wyników pochodzi tylko z edycji.

## Pliki wyników

- `przebieg.csv` — jeden wiersz na ziarno i turę: data/pora, pogoda, tło (`tlo_C`), temperatura terenu podmiejskiego (`odniesienie_C`), średnia, **ΔT miasto − teren podmiejski (`deltaT_C`)**, minimum, maksimum, pola przegrzane
- `dzielnice.csv` — tylko gdy mapa ma dzielnice: jeden wiersz na ziarno, turę i dzielnicę — średnia, **ΔT dzielnica − teren podmiejski**, maksimum, pola przegrzane, % zieleni / wody / powierzchni uszczelnionych. Porównanie wariantów: `node narzedzia/porownaj.js wyniki/<odniesienie> wyniki/<wariant> ...` (zmiana ΔT każdej dzielnicy w parach ziarno–tura, zapis do `wyniki/porownanie.csv`)
- `pola_koncowe.csv` — stan każdego pola po ostatniej turze: wiersz, kolumna, **środek pola w metrach (`x_m`, `y_m`; początek w lewym dolnym rogu siatki, x na wschód, y na północ)**, teren, pokrycie, wysokość, temperatura, ΔT, temperatura docelowa
- `metadane.json` — pełny scenariusz, commit modelu, siatka i rozmiar pola, wersja Node, czas obliczeń
