# Scenariusze symulacji

Pliki JSON opisujące serie symulacji uruchamiane bez interfejsu (Python: `uhi/README.md`):

```
python -m uhi scenariusze/przyklad-A-bez-parku.json scenariusze/przyklad-B-park.json
```

Wyniki trafiają do `wyniki/<nazwa>/` (folder jest w `.gitignore` — wyniki
odtwarza się z scenariusza i commita modelu zapisanego w `metadane.json`).

## Pola scenariusza

Nieznane pole, np. literówka `"edycja"` zamiast `"edycje"`, zatrzymuje scenariusz
z komunikatem. Uwagi wpisuj w `opis`.

| Pole | Wymagane | Opis |
|---|---|---|
| `nazwa` | nie (domyślnie nazwa pliku) | nazwa folderu wyników; litery, cyfry, spacje, `. _ -` |
| `opis` | nie | dowolny tekst, trafia do metadanych |
| `ziarna` | nie (domyślnie `[1]`) | lista ziaren; każde to osobna symulacja (seria Monte Carlo), więc nie mogą się powtarzać. Zamiast listy można podać `"ziarno": 7` |
| `miasto` | nie | `{ "udzialy": { "block": 50, ... } }` — generator (suma 100%), albo `{ "plik": "mapa.json" }` — mapa zapisana w symulatorze, albo `{ "qgis": "siatka.csv" }` — siatka z QGIS, CSV lub GeoJSON (docs/import-qgis.md; ścieżki względem pliku scenariusza), albo `{ "gotowe": "betonowe" }` — gotowe miasto (patrz niżej); bez tego pola: miasto losowe |
| `dataStartowa` | nie | data tury 0, np. `"2026-07-01"`; domyślnie z pliku mapy, gotowego miasta albo `CONFIG.DATA_STARTOWA` (1 czerwca 2026) |
| `edycje` | nie | lista zmian stosowanych po zbudowaniu miasta (patrz niżej) |
| `pogoda` | nie (domyślnie `"losowa"`) | `"losowa"` (z ziarna, także gdy mapa z pliku ma inną albo ustawioną ręcznie) albo stała: `{ "zachmurzenie": "lowClouds", "wiatr": "noWind" }` |
| `anomalie` | nie (domyślnie z pliku mapy albo gotowego miasta, inaczej brak; `[]` usuwa) | fale upałów / mrozów: `[{ "start": "2026-07-10", "dni": 7, "wartosc": 6, "pogoda": { "zachmurzenie": "lowClouds", "wiatr": "noWind" } }]`; `pogoda` może być `null` (losowa). W dniach anomalii jej siła zastępuje losową anomalię temperatury, a przy podanej pogodzie jest całym odchyleniem od normy (zachmurzenie i wiatr już go nie zmieniają) (docs/model.md, p. 4.6) |
| `parametry` | nie (domyślnie `{}`) | parametry modelu zmienione ręcznie, np. `{ "teren.block.lato": 1.3, "wymiana.dyfuzja": 0.04 }` (patrz niżej) |
| `tury` | tak | liczba kroków czasu (dni) po turze 0 |
| `wyniki` | nie | `{ "katalog": "wyniki", "polaKoncowe": true, "formatPl": false }`; `formatPl: true` = `;` i przecinek dziesiętny (polski Excel) |

### Gotowe miasta

Schematyczne plany typowych układów miejskich z dzielnicami i materiałami
(`uhi/miasta.py`). To nie są mapy konkretnych miast. W symulatorze:
zakładka „Generator” → „Gotowe miasta”.

| `gotowe` | Miasto |
|---|---|
| `stareMiasto` | stare miasto z plantami nad rzeką |
| `blokowisko` | osiedle z wielkiej płyty |
| `centrumBiznesowe` | wieżowce wokół placu |
| `miastoPrzemyslowe` | strefa hal oddzielona kanałem i lasem |
| `miastoOgrod` | domy z ogrodami, małe centrum |
| `miastoNadmorskie` | morze z prostym brzegiem, promenada, centrum |
| `maleMiasto` | prawie same domy, rynek i kilka wyższych budynków |
| `betonowe` | śródmieście bez zieleni (wariant A; łąki tylko za miastem, na mapach 60 i 100) |
| `zielone` | to samo śródmieście po przebudowie (wariant B) |

Pole `rozmiar` wybiera bok mapy: 20 (domyślnie), 40, 60 albo 100 pól, np.
`{ "gotowe": "stareMiasto", "rozmiar": 60 }`. Plan miasta jest zawsze ten sam, a na
większych mapach dochodzi otoczenie: przedmieścia, osiedla, łąki, lasy, przemysł, a na
największej także okoliczne wsie i miasteczka
(`uhi/otoczenia.py`). `rozmiar` działa też z `udzialy` i z miastem losowym.

W `udzialy` i w edycji `teren` nie ma drogi (`road`): pole ma 100 m, a ulica
10–30 m, więc droga jest tylko częścią pokrycia pól. Starszy scenariusz
z `"road": 20` w `udzialy` zgłosi błąd — rozdziel ten udział między inne typy.
Duży parking można wpisać edycją `pokrycie`, np. `{ "road": 100 }`.

Każde zaczyna się 1 lipca 2026 i ma falę upałów od 8 lipca (7 dni, +6°C);
`dataStartowa` i `anomalie` scenariusza zastępują te wartości. Przy tym samym
ziarnie pogoda we wszystkich jest identyczna, a `betonowe` i `zielone` mają
te same budynki o tych samych wysokościach. Przykład pary:

```
python -m uhi scenariusze/przyklad-E-betonowe.json scenariusze/przyklad-F-zielone.json
```

### Edycje

Każda edycja wskazuje pola i to, co z nimi zrobić:

```json
{ "pola": [0, 1, 2], "teren": "park" }
{ "prostokat": { "wiersze": [7, 12], "kolumny": [7, 12] }, "teren": "water" }
{ "pola": [45], "pokrycie": { "block": 60, "park": 40 } }
{ "prostokat": { "wiersze": [0, 19], "kolumny": [0, 19] }, "materialy": { "dach": "coolRoof", "nawierzchnia": "concrete" } }
```

`materialy` zmienia `dach`, `nawierzchnia` i / albo `elewacja` (docs/model.md, p. 4.7); można
je podać także razem z `teren` albo `pokrycie` (tych dwóch nie da się łączyć). Pola bez takiej powierzchni są
pomijane. Dachy: `standard`, `darkRoof`, `tileRoof`, `coolRoof`, `greenRoof`.
Nawierzchnie: `standard`, `asphalt`, `concrete`, `coolPavement`, `grassPaver`.
Elewacje: `standard`, `darkFacade`, `brickFacade`, `lightPlaster`, `glassFacade`, `greenFacade`.
Przykład: `przyklad-D-chlodne-dachy.json` (do porównania z A).

Nowe pokrycie losuje wysokość pola na nowo (jak nowa zabudowa). Z
`"zachowajWysokosc": true` (tylko przy `pokrycie`) pole zostaje tak wysokie jak
przed edycją, więc warianty jednego obszaru różnią się samym pokryciem, a nie
cieniem. Uwaga: zabudowa zamieniona tak w park zachowuje wysokość budynków.

```json
{ "pola": [45, 46], "pokrycie": { "park": 70, "block": 30 }, "zachowajWysokosc": true }
```

Pole o numerze `i` leży w wierszu `i / n` i kolumnie `i % n` (`n` — bok siatki, domyślnie 20;
numeracja od 0, od lewego górnego rogu). Prostokąt obejmuje podane wiersze
i kolumny włącznie.

W mieście z dzielnicami (gotowe albo z pliku mapy) pola można wskazać nazwą lub id
dzielnicy. `zTerenu` (typ albo lista typów; działa też z `pola` i `prostokat`)
zostawia tylko pola o takim terenie dominującym:

```json
{ "dzielnica": "Śródmieście", "zTerenu": "plaza", "pokrycie": { "park": 80, "plaza": 20 } }
```

Przykład porównania dzielnic: [`dzielnice/`](dzielnice/README.md).

### Parametry

Każdą liczbę modelu można zmienić bez edycji kodu. Identyfikatory i zakresy
są w `uhi/parametry.py`; te same parametry zmienia zakładka
„Parametry” w symulatorze, a jej przycisk „Zapisz” daje plik
`{ "parametry": { ... } }` gotowy do wklejenia do scenariusza.

| Identyfikator | Znaczenie |
|---|---|
| `tlo.srednia`, `tlo.amplituda`, `tlo.dzienMaksimum` | krzywa tła klimatycznego |
| `tlo.mnoznikAmplitudyDobowej`, `pogoda.<klucz>.amplitudaDobowa`, `teren.<typ>.amplitudaLato`, `.amplitudaZima`, `materialy.skutekNocny` | różnica między dniem a nocą (docs/model.md, p. 4.8); nie zmieniają średniej dobowej |
| `progi.upal`, `progi.nocTropikalna` | progi dnia upalnego (Tmax) i nocy tropikalnej (Tmin) |
| `wymiana.dyfuzja`, `wymiana.wagaNaroznikow` | wymiana ciepła z sąsiadami (`k` i waga narożnych) |
| `wymiana.pojemnoscBrzegu`, `wymiana.modyfikatorBrzegu` | teren podmiejski (brzeg siatki) |
| `pogoda.<klucz>.modyfikator`, `.waga`, `.natezenieUHI` | klucze z `ZACHMURZENIE` i `WIATR`, np. `pogoda.noWind.waga` |
| `anomalie.<heatWave/coldWave>.szansa`, `.silaMin`, `.silaMax`, `.dniMin`, `.dniMax` | losowe fale upałów / mrozów: szansa na sezon [%], zakres siły [°C] i czasu trwania [dni]; `szansa: 0` wyłącza |
| `pogoda.trwalosc`, `pogoda.anomaliaLato`, `pogoda.anomaliaZima`, `pogoda.anomaliaAutokorelacja` | trwałość pogody i losowa anomalia temperatury |
| `progi.przegrzanie`, `progi.wysokoscCienia`, `progi.karaCienia` | próg przegrzania i cień |
| `materialy.wplywAlbedoLato`, `.wplywAlbedoZima`, `.naslonecznienieElewacjiLato`, `.naslonecznienieElewacjiZima`, `.ucieczkaOdbitego`, `materialy.<materiał>.albedo`, `.chlodzenie` | wpływ materiałów, np. `materialy.coolRoof.albedo` |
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
3. Anomalie, potem pogoda stała albo losowa (z ziarna scenariusza i daty startowej).
4. Rozruch — stan ustalony miasta **po** edycjach (tura 0 bez stanu przejściowego).
5. `tury` kroków czasu; po każdym wiersz w `przebieg.csv`.

Scenariusze A i B z tymi samymi ziarnami mają to samo miasto wyjściowe
i tę samą pogodę, więc różnica wyników pochodzi tylko z edycji.

## Pliki wyników

- `przebieg.csv` — jeden wiersz na ziarno i turę: data/pora, pogoda, tło (`tlo_C`), temperatura terenu podmiejskiego (`odniesienie_C`), średnia, **ΔT miasto − teren podmiejski (`deltaT_C`)**, minimum, maksimum, pola przegrzane
- `dzielnice.csv` — tylko gdy miasto ma dzielnice: wiersz na ziarno, turę i dzielnicę — średnia, **ΔT dzielnica − teren podmiejski (`deltaT_C`)**, minimum, maksimum, pola przegrzane, % zieleni, wody i powierzchni uszczelnionej. Porównanie scenariuszy: `python -m uhi.porownaj wyniki/<odniesienie> wyniki/<wariant>`
- `pola_koncowe.csv` — stan każdego pola po ostatniej turze: wiersz, kolumna, **środek pola w metrach (`x_m`, `y_m`; początek w lewym dolnym rogu siatki, x na wschód, y na północ)**, teren, pokrycie, wysokość, temperatura, ΔT, temperatura docelowa, materiał dachu, nawierzchni i elewacji oraz ich łączny wpływ (`wplyw_materialow_C`)
- we wszystkich trzech plikach CSV na końcu: **dzień (maksimum dobowe) i noc (minimum)** — `dzien_C`, `deltaT_dzien_C`, `noc_C`, `deltaT_noc_C`, a w dwóch pierwszych także `upalne_pola` (maksimum ≥ 30°C) i `tropikalne_pola` (minimum ≥ 20°C)
- `metadane.json` — pełny scenariusz, commit modelu, siatka i rozmiar pola, wersja Pythona, czas obliczeń
