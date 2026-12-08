# Wtyczka QGIS „Symulator UHI”

Przygotowuje siatkę 20 × 20 oczek po 100 m dla symulatora i wczytuje jego
wyniki z powrotem na mapę. Działa w QGIS 3.30+ i QGIS 4 (testowana w 4.2).
Zastępuje starszą wtyczkę `uhi_osm_importer`, która zapisywała format sprzed v0.1
(typy `square`, `residential`, `building`), którego symulator już nie czyta.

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
| **Siatka z warstw pokrycia** | po jednej warstwie na typ terenu (poligony; linie dostają szerokość) | siatka dla symulatora |
| **Siatka z jednej warstwy z klasą** | jedna warstwa + pole klasy + przypisanie `kod=typ`; domyślnie kody **Urban Atlas 2018** | siatka dla symulatora |
| **Wyniki symulacji na mapę** | `pola_koncowe.csv` z `narzedzia/uruchom.js` | oczka z ΔT (średnia, min, max po ziarnach), kolory jak w symulatorze |

Wspólne parametry obu algorytmów siatki:

- **Obszar badań:** dowolny zasięg (np. narysowany na mapie). Siatka 2 × 2 km
  ma środek w środku zasięgu, a narożniki wyrównane do pełnych 100 m.
- **Układ:** metryczny, domyślnie EPSG:2180. Warstwy w innych układach są
  przeliczane w locie.
- **Szerokość obiektów liniowych:** np. osie dróg z BDOT10k albo OSM. Linia
  dostaje bufor tej szerokości (domyślnie 8 m), a 0 pomija linie.
- **Część oczka bez klasy:** zostawić (symulator przeskaluje pokrycie do 100%)
  albo przypisać wybranemu typowi, np. zabudowie jednorodzinnej.
- **Wysokość:** raster nDSM albo para NMPT + NMT. Średnia liczy się tylko
  z pikseli wyższych niż próg (domyślnie 2,5 m). Raster musi być w układzie siatki.

Nakładające się obiekty nie są liczone podwójnie. Obszar wspólny dostaje typ
w kolejności: woda, drogi, place, wieżowce, zabudowa wysoka, zabudowa średnia,
przemysł, domy, las, park.

Wynik zapisz jako **CSV** albo **GeoJSON** i wczytaj w symulatorze przyciskiem
*🗺️ Import QGIS* albo w scenariuszu `"miasto": { "qgis": "siatka.csv" }`.
Kolumny wyniku: `id, wiersz, kolumna, left, top, right, bottom, <typ>_pc,
bez_klasy_pc, wysokosc_mean, dominujacy` (szczegóły: `docs/import-qgis.md`).

## Testy

Testy wtyczki uruchamia się Pythonem z QGIS: sztuczne warstwy i rastry, trzy
algorytmy, a z podaną ścieżką do Node cała pętla siatka → import → seria
symulacji → wyniki na mapie:

```powershell
& "C:\Program Files\QGIS 4.2.3\bin\python-qgis.bat" qgis\testy\test_wtyczki.py "C:\ścieżka\do\node.exe"
```

Zgodność typów terenu, wymiarów siatki i skali ΔT z symulatorem sprawdza też
`tests/wtyczka-qgis.test.js` (zwykłe `node --test`, bez QGIS).

## Struktura

| Plik | Zawartość |
|---|---|
| `typy.py` | typy terenu (jak `terrain.js`), kolejność nakładania, kody Urban Atlas, skala ΔT |
| `siatka.py` | oczka, pokrycie, wysokość z rastra (bez Processing) |
| `alg_siatka.py` | algorytmy siatki (wspólna baza + dwa źródła pokrycia) |
| `alg_wyniki.py` | algorytm wyników z kolorami ΔT |
| `zgodnosc.py` | różnice API między QGIS 3.x i 4 |
| `provider.py`, `plugin.py` | rejestracja w Processing i menu |
