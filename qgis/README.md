# Wtyczka QGIS „Symulator UHI”

Przygotowuje siatkę oczek po 100 m (2, 4, 6 albo 10 km) dla symulatora i wczytuje jego
wyniki z powrotem na mapę. Działa w QGIS 3.30+ i QGIS 4 (testowana w 4.2).
Zastępuje starszą wtyczkę `uhi_osm_importer`, która zapisywała format sprzed v0.1
(typy `square`, `residential`, `building`), którego symulator już nie czyta.

**Instrukcja obsługi krok po kroku, ze zrzutami ekranu: [docs/wtyczka-qgis.md](../docs/wtyczka-qgis.md).**
Ten plik jest skróconym opisem technicznym.

## Instalacja

**Z pliku ZIP** (zalecane). W PowerShell, w folderze repozytorium:

```powershell
Compress-Archive -Path qgis\symulator_uhi -DestinationPath symulator_uhi.zip -Force
```

Potem w QGIS: *Wtyczki → Zarządzaj wtyczkami → Instaluj z ZIP* → `symulator_uhi.zip`.

**Do pracy nad wtyczką:** skopiuj albo podlinkuj folder `qgis/symulator_uhi` do
`%APPDATA%\QGIS\QGIS4\profiles\default\python\plugins\` i włącz ją w menedżerze
wtyczek. Starą `uhi_osm_importer` warto wyłączyć, żeby nie mylić menu.

## Algorytmy

Są w *Przyborniku Processing* (grupa *Symulator UHI*) i w menu *Wtyczki → Symulator UHI*.
Działają też w Model Designerze i w trybie wsadowym.

| Algorytm | Wejście | Wynik |
|---|---|---|
| **Siatka z OpenStreetMap** | tylko obszar na mapie; dane pobiera wtyczka | siatka dla symulatora |
| **Drogi z OpenStreetMap** | obszar siatki; dane pobiera wtyczka | linie ulic i torów z polem `klasa`, do narysowania na planszy symulatora |
| **Siatka z warstw pokrycia** | po jednej warstwie na typ terenu (poligony; linie dostają szerokość) | siatka dla symulatora |
| **Siatka z jednej warstwy z klasą** | jedna warstwa + pole klasy + przypisanie `kod=typ`; domyślnie kody **Urban Atlas 2018** | siatka dla symulatora |
| **Wyniki symulacji na mapę** | `pola_koncowe.csv` z serii symulacji (`python -m uhi`) | oczka z ΔT średniej dobowej, dnia albo nocy (średnia, min, max po ziarnach), kolory jak w symulatorze |

### Siatka z OpenStreetMap

Najkrótsza droga od mapy do symulatora:

1. *Wtyczki → Symulator UHI → Siatka z OpenStreetMap…*
2. Przy *Obszarze badań* kliknij małą strzałkę obok przycisku, wybierz *Rysuj
   w widoku mapy* i zaznacz prostokąt (okno formularza można odsunąć na bok).
   Sam przycisk wpisuje cały bieżący widok mapy.
   Siatka stanie na jego środku. Wybierz jej rozmiar: 2, 4, 6 albo 10 km.
3. W polu wyniku podaj plik `.geojson` i uruchom. Pobieranie trwa zwykle do minuty.
4. Obejrzyj siatkę w kolorach typów terenu, a potem wczytaj plik w symulatorze
   przyciskiem *🗺️ Import QGIS*.

Reguły zamiany tagów OSM na typy są w `klasy_osm.py`. Teren mieszkaniowy
i usługowy dostaje w każdym oczku typ od stojących tam budynków. Część, której
OSM nie opisuje (`bez_klasy_pc`), dostaje domyślnie typ `meadow`. Morza OSM nie
opisuje jako powierzchni, więc nad brzegiem morza wtyczka ostrzega i te oczka
trzeba poprawić ręcznie. Dane tego samego obszaru są pamiętane przez 24 godziny.

Wysokość oczka (`wysokosc_mean`) to średnia z budynków ważona powierzchnią obrysów:
z tagu `height`, potem z liczby pięter × 3 m, a bez nich z szacunku (dom 6 m, hala
8 m, inny budynek 12 m). Oczko bez budynków ma 0 m, także w lesie. Podany raster
wysokości ma pierwszeństwo.

Kolumna `drogi` ma ulice i tory do narysowania na planszy: `klasa x y x y …|klasa …`, w metrach
w układzie siatki. Każda linia jest w oczku, w którym się zaczyna. Czyta to `uhi/drogi.py`.
Osobny algorytm *Drogi z OpenStreetMap* jest dla siatek, które tej kolumny nie mają.

Do zapytania trafia tylko prostokąt obszaru (serwery Overpass API). Mapy i wyniki
z tych danych podpisuj „© autorzy OpenStreetMap” (licencja ODbL).

Wspólne parametry algorytmów siatki (szerokości linii i przypisań nie ma przy OSM):

- **Obszar badań:** dowolny zasięg (np. narysowany na mapie). Siatka
  ma środek w środku zasięgu, a narożniki wyrównane do pełnych 100 m.
- **Rozmiar siatki:** 20 × 20, 40 × 40, 60 × 60 albo 100 × 100 oczek (2, 4, 6 albo 10 km).
- **Układ:** metryczny, domyślnie EPSG:2180. Warstwy w innych układach są
  przeliczane w locie.
- **Szerokość obiektów liniowych:** np. osie dróg z BDOT10k albo OSM. Linia
  dostaje bufor tej szerokości (domyślnie 8 m), a 0 pomija linie.
- **Część oczka bez klasy:** zostawić (symulator przeskaluje pokrycie do 100%,
  ale odrzuci siatkę, w której jakieś oczko ma znane mniej niż 50%) albo
  przypisać wybranemu typowi, np. zabudowie jednorodzinnej.
- **Wysokość:** raster nDSM albo para NMPT + NMT. Średnia liczy się tylko
  z pikseli wyższych niż próg (domyślnie 2,5 m). Raster musi być w układzie siatki.

Nakładające się obiekty nie są liczone podwójnie. Obszar wspólny dostaje typ
w kolejności: woda, drogi, place, wieżowce, zabudowa wysoka, zabudowa średnia,
przemysł, domy, las, park, łąka.

Wynik zapisz jako **CSV** albo **GeoJSON** i wczytaj w symulatorze przyciskiem
*🗺️ Import QGIS* albo w scenariuszu `"miasto": { "qgis": "siatka.csv" }`.
Kolumny wyniku: `id, wiersz, kolumna, left, top, right, bottom, <typ>_pc,
bez_klasy_pc, wysokosc_mean, dominujacy`; `wysokosc_mean` jest tylko wtedy, gdy są
dane o wysokości, bez niej symulator losuje wysokości z zakresu typu (szczegóły: `docs/import-qgis.md`).

## Testy

Testy wtyczki uruchamia się Pythonem z QGIS: sztuczne warstwy i rastry, wszystkie
algorytmy i cała pętla siatka → import → seria
symulacji → wyniki na mapie:

```powershell
& "C:\Program Files\QGIS 4.2.3\bin\python-qgis.bat" qgis\testy\test_wtyczki.py
```

Zgodność typów terenu, wymiarów siatki i skali ΔT z symulatorem sprawdza też
`tests/python` (bez QGIS).

## Struktura

| Plik | Zawartość |
|---|---|
| `typy.py` | typy terenu (jak `uhi/teren.py`), kolejność nakładania, kody Urban Atlas, skala ΔT |
| `siatka.py` | oczka, pokrycie, wysokość z rastra (bez Processing) |
| `klasy_osm.py` | tagi OpenStreetMap → typ terenu, szerokość drogi, wysokość budynku (bez QGIS) |
| `osm.py` | pobranie danych OSM (Overpass API) i geometrie według typu |
| `alg_osm.py` | algorytm siatki z OSM, kolory typów terenu |
| `alg_drogi.py` | algorytm dróg na planszę, grubości linii |
| `alg_siatka.py` | algorytmy siatki (wspólna baza + dwa źródła pokrycia) |
| `alg_wyniki.py` | algorytm wyników z kolorami ΔT |
| `zgodnosc.py` | różnice API między QGIS 3.x i 4 |
| `provider.py`, `plugin.py` | rejestracja w Processing i menu |
