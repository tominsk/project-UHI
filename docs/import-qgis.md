# Import siatki z QGIS

_Krok v0.2: rzeczywisty fragment miasta zamiast losowego. Kod: `uhi/importer.py`,
testy: `tests/python/test_import.py`, przykład: `dane/przyklad-qgis/`._

Jedno oczko siatki QGIS = jedno pole symulatora. Z każdego oczka importer bierze
**położenie**, **pokrycie terenu** (udział każdego typu w %) i opcjonalnie
**wysokość**. Wynik to nowa mapa w turze 0, liczona dokładnie tak samo jak mapa
wygenerowana w symulatorze.

**Najprościej: wtyczka QGIS „Symulator UHI”** (`qgis/`, instrukcja obsługi:
[wtyczka-qgis.md](wtyczka-qgis.md)). Algorytm „Siatka z OpenStreetMap” sam pobiera dane dla
zaznaczonego obszaru. Wtyczka robi kroki 2–6 poniżej jednym algorytmem, także z jednej
warstwy z klasą, np. Urban Atlas 2018. Poniżej jest ręczna droga i opis formatu,
który wtyczka zapisuje.

## Wymagania

| | |
|---|---|
| liczba oczek | siatka kwadratowa: 20 × 20 = 400, 40 × 40 = 1600, 60 × 60 = 3600 albo 100 × 100 = 10 000 (`ROZMIARY_MIASTA`) |
| bok oczka | 100 m (`CONFIG.ROZMIAR_POLA_M`), tolerancja 1% |
| układ | metryczny, zalecany **EPSG:2180** (PUWG 1992); siatka w stopniach (EPSG:4326) jest odrzucana |
| format | CSV (`,` albo `;` z przecinkiem dziesiętnym) albo GeoJSON (FeatureCollection) |

## Krok po kroku w QGIS (3.x)

1. **Układ projektu:** EPSG:2180 (prawy dolny róg okna QGIS).

2. **Siatka:** *Wektor → Narzędzia badawcze → Utwórz siatkę*
   - typ: Prostokąt (wielokąt),
   - zasięg: obszar badań 2 × 2 km; narożniki najlepiej w pełnych setkach metrów,
   - odstęp poziomy i pionowy: 100 m,
   - układ: EPSG:2180.

   Siatka dostaje atrybuty `id, left, top, right, bottom`. Importer odczytuje z nich
   położenie oczek, więc nie usuwaj tych kolumn.

3. **Warstwy pokrycia:** jedna warstwa poligonów na każdy typ terenu, **nazwana tak jak
   typ** w symulatorze:

   | warstwa | typ terenu | przykładowe źródło |
   |---|---|---|
   | `park` | park, zieleń urządzona (LCZ B) | BDOT10k, Urban Atlas |
   | `forest` | las (LCZ A) | BDOT10k, Copernicus HRL |
   | `meadow` | łąki, pola, niska roślinność (LCZ D) | BDOT10k, Urban Atlas |
   | `water` | woda (LCZ G) | BDOT10k |
   | `road` | drogi, parkingi (LCZ E) | BDOT10k, OSM |
   | `plaza` | place utwardzone (LCZ E) | BDOT10k, OSM |
   | `house` | zabudowa jednorodzinna (LCZ 6) | BDOT10k, Urban Atlas |
   | `block` | zwarta zabudowa średnia (LCZ 2) | BDOT10k, Urban Atlas |
   | `highrise` | otwarta zabudowa wysoka (LCZ 4) | BDOT10k + wysokość |
   | `skyscraper` | zwarta zabudowa wysoka (LCZ 1) | BDOT10k + wysokość |
   | `industrial` | przemysł, hale (LCZ 8) | BDOT10k, Urban Atlas |

   Warstwy nie powinny się nakładać. Wewnątrz warstwy połącz poligony
   (*Wektor → Geoprocessing → Agreguj / Rozpuść*), żeby ten sam obszar nie liczył
   się dwa razy.

4. **Udziały w oczkach:** *Przybornik → Oblicz nakładanie się wektorów*
   (*Overlap analysis*)
   - warstwa wejściowa: siatka,
   - warstwy nakładki: wszystkie warstwy pokrycia.

   Do siatki dochodzą kolumny `<warstwa>_area` i `<warstwa>_pc` (udział w %).
   Importer czyta `park_pc`, `block_pc` itd. Kolumny `_area` są pomijane.

5. **Wysokość (opcjonalnie):** z NMPT i NMT (Geoportal):
   - *Kalkulator rastrów*: `NMPT − NMT` (wysokość obiektów nad gruntem),
   - żeby średnia dotyczyła budynków, a nie całego oczka, ustaw piksele niższe niż
     ok. 2,5 m jako NoData,
   - *Przybornik → Statystyki strefowe*: warstwa = siatka, prefiks `wysokosc_`,
     statystyka **Średnia** → kolumna `wysokosc_mean`.

   Bez kolumny wysokości symulator losuje wysokość z zakresu typu (z ziarna, więc
   powtarzalnie). Wysokość wpływa dziś tylko na cień (od 20 m) i statystyki
   zabudowy, a cień ma zerową karę temperatury (`CONFIG.KARA_CIENIA`). Na temperaturę
   praktycznie nie wpływa.

6. **Eksport:** prawy klik na siatce → *Eksportuj → Zapisz obiekty jako…*
   - **CSV**: geometria niepotrzebna (położenie jest w `left/top/right/bottom`), albo
   - **GeoJSON**: układ **EPSG:2180**, nie domyślny WGS 84.

7. **W symulatorze:** przycisk **🗺️ Import QGIS** na górnym pasku
   (**📂 Wczytaj** też rozpozna taki plik). Bez interfejsu
   użyj scenariusza z polem `"miasto": { "qgis": "ścieżka/siatka.csv" }`, np.
   `scenariusze/przyklad-C-qgis.json`.

   Każdy import losuje nowe ziarno. Żeby powtórzyć pogodę z wcześniejszego
   raportu, po imporcie wpisz jego ziarno w zakładce **Pogoda → Ziarno dla
   obecnej mapy**: mapa zostaje, a symulacja wraca do tury 0.

## Format pliku

| kolumna | wymagana | znaczenie |
|---|---|---|
| `left`, `top`, `right`, `bottom` | jedno z trzech | prostokąt oczka (z *Utwórz siatkę*) |
| geometria GeoJSON | jedno z trzech | prostokąt otaczający poligon oczka |
| `wiersz`, `kolumna` (albo `row`, `col`) | jedno z trzech | numer od 0; wiersz 0 = północ, kolumna 0 = zachód. Używane tylko, gdy nie ma geometrii ani `left/top/right/bottom` (wtedy mapa nie ma georeferencji) |
| `<typ>` albo `<typ>_pc` | co najmniej jedna | udział typu terenu w oczku, % (albo ułamek 0–1 we wszystkich oczkach) |
| `wysokosc`, `wysokosc_mean`, `height`, `height_mean`, `h_mean` | nie | wysokość, m |
| `drogi` | nie | linie rysowane na planszy: `klasa x y x y …\|klasa …`, współrzędne w pełnych metrach w układzie siatki; zapisuje ją *Siatka z OpenStreetMap* |

Nazwy kolumn nie zależą od wielkości liter. Inne kolumny są pomijane. Kolejność
oczek w pliku nie ma znaczenia.

## Jak importer traktuje dane

- **Położenie:** narożnik siatki to najmniejsze `left` i największe `top`. Każde
  oczko musi leżeć w węźle siatki co 100 m (tolerancja 1 m).
- **Suma pokrycia różna od 100%** (obszar bez klasy, nakładanie się warstw,
  zaokrąglenia): udziały są przeskalowane do 100%. Komunikat po imporcie podaje,
  w ilu oczkach odchylenie przekraczało 0,5 pp i jakie było największe. Duże
  odchylenia to sygnał, że warstw pokrycia brakuje albo się nakładają.
- **Znane mniej niż 50% oczka:** import jest odrzucany z numerem oczka.
  Przeskalowanie zamieniłoby np. 5% zabudowy i 95% bez klasy w 100% zabudowy.
  Uzupełnij warstwy albo wypełnij część bez klasy wybranym typem (opcja wtyczki).
  Próg jest umowny (`MIN_SUMA_POKRYCIA` w `uhi/importer.py`).
- **Brak atrybutu w oczku** (częste w GeoJSON) znaczy to samo co pusta wartość:
  udział 0% albo wysokość 0 m. Kolumny są zbierane ze wszystkich oczek.
- **Udziały 0–1:** gdy suma w każdym oczku jest ≤ 1, są traktowane jako ułamki.
- **Wysokość:** pusta (NULL, np. oczko bez budynków) = 0 m; ujemna (szum
  NMPT − NMT) = 0 m.
- **Teren dominujący** pola (kolor na mapie) to typ o największym udziale.
  Temperatura zależy od całego pokrycia.
- **Georeferencja:** narożnik siatki i układ (z GeoJSON) są zapisywane z mapą
  (format zapisu w wersji 4), a dzielnice są puste.

Błędny plik nie zmienia mapy. Komunikat podaje numer oczka (kolejność w pliku,
od 1) i przyczynę: zła liczba oczek, brak kolumn pokrycia, brak położenia, zły
bok oczka (zwykle zły układ), oczko poza siatką, powtórzone oczko, puste
albo w większości nieznane pokrycie albo niepoprawna wartość.

## Wyniki z powrotem w QGIS

`pola_koncowe.csv` ze scenariusza (`python -m uhi`) ma kolumny `x_uklad`,
`y_uklad`: środek pola w układzie siatki. W QGIS: *Warstwa → Dodaj warstwę →
Warstwa z pliku tekstowego*, X = `x_uklad`, Y = `y_uklad`, układ EPSG:2180. Potem
*Złącz atrybuty według położenia* z siatką, żeby pokolorować oczka według
`deltaT_C`.

## Ograniczenia

- Siatka musi mieć 20 × 20, 40 × 40, 60 × 60 albo 100 × 100 oczek po 100 m (stałe
  w `uhi/config.py`). Wtyczka QGIS tworzy wszystkie cztery rozmiary.
- Typy terenu przypisuje się w QGIS (nazwy warstw). Automatycznej klasyfikacji
  LCZ z parametrów λB, λI, H nie ma (`KLASY_LCZ` w `uhi/teren.py` ma zakresy).
- Przykład w `dane/przyklad-qgis/` jest **syntetyczny** (rzeka, park, centrum,
  przemysł, las), w formacie eksportu QGIS. Nie są to dane z rzeczywistego obszaru.
