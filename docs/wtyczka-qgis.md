# Wtyczka QGIS „Symulator UHI” — instrukcja obsługi

Wtyczka zamienia prawdziwy fragment miasta na mapę dla Symulatora Miejskiej
Wyspy Ciepła. Zaznaczasz obszar w QGIS, wtyczka pobiera dane z OpenStreetMap,
dzieli teren na pola 100 × 100 m i zapisuje plik, który otwierasz w symulatorze.

**Spis treści:**
[Czego potrzebujesz](#czego-potrzebujesz) ·
[Instalacja](#instalacja) ·
[Szybki start](#szybki-start) ·
[Drogi na planszy](#drogi-na-planszy) ·
[Ustawienia formularza](#ustawienia-formularza) ·
[Jak wtyczka rozpoznaje teren](#jak-wtyczka-rozpoznaje-teren) ·
[Obszar poza Polską](#obszar-poza-polską) ·
[Siatka z własnych danych](#siatka-z-własnych-danych) ·
[Wyniki symulacji na mapie](#wyniki-symulacji-na-mapie) ·
[Gdy coś nie działa](#gdy-coś-nie-działa) ·
[Ograniczenia](#ograniczenia)

## Czego potrzebujesz

- QGIS 3.30 lub nowszy albo QGIS 4. Wtyczka była sprawdzana w QGIS 4.2.
- Internetu, jeśli pobierasz dane z OpenStreetMap.
- Symulatora uruchomionego plikiem `uruchom.bat`.

## Instalacja

1. Przygotuj paczkę. W folderze projektu uruchom w PowerShell:

   ```powershell
   Compress-Archive -Path qgis\symulator_uhi -DestinationPath symulator_uhi.zip -Force
   ```

2. W QGIS wybierz *Wtyczki → Zarządzanie wtyczkami… → Instaluj z pliku ZIP*.
3. Wskaż `symulator_uhi.zip` i kliknij *Zainstaluj wtyczkę*.

W menu *Wtyczki* pojawi się pozycja *Symulator UHI*. Nowszą wersję instaluje się
tak samo. Jeśli masz starą wtyczkę `uhi_osm_importer`, wyłącz ją: jej plików
symulator już nie czyta.

## Szybki start

### 1. Pokaż mapę

W panelu *Przeglądarka* rozwiń *Kafle XYZ* i kliknij dwukrotnie *OpenStreetMap*.
Przybliż mapę do wybranego miejsca.

### 2. Otwórz formularz

Wybierz *Wtyczki → Symulator UHI → Siatka z OpenStreetMap…*

![Formularz Siatka z OpenStreetMap](obrazy/wtyczka-formularz.png)

### 3. Zaznacz obszar

1. Przy polu *Obszar badań* kliknij **małą strzałkę** obok przycisku.
2. Wybierz *Rysuj w widoku mapy*.
3. Przeciągnij prostokąt po mapie. Okno formularza zostaje na wierzchu, więc
   odsuń je na bok albo zacznij rysować obok niego.

Sam przycisk (bez strzałki) nie włącza rysowania, tylko wpisuje cały widoczny
fragment mapy.

> **Liczy się środek prostokąta, a nie jego wielkość.** Siatka ma zawsze
> 2, 4, 6 albo 10 km boku i staje na środku zaznaczenia.

### 4. Wybierz rozmiar i plik

1. W polu *Rozmiar siatki* wybierz 2 × 2, 4 × 4, 6 × 6 albo 10 × 10 km.
2. Przewiń formularz do pola *Siatka dla symulatora* i podaj plik z końcówką
   `.geojson`, np. `C:\siatki\moje-miasto.geojson`. Puste pole tworzy tylko
   warstwę tymczasową, której symulator nie otworzy.
3. Kliknij *Uruchom*.

Pobieranie trwa zwykle do minuty, a obliczenia od kilku sekund (2 × 2 km) do ok.
minuty (6 × 6 km). Przy 10 × 10 km oba etapy trwają dłużej, a publiczny serwer
OpenStreetMap może nie zdążyć z odpowiedzią. Spróbuj wtedy później albo wybierz
mniejszą siatkę.

### 5. Obejrzyj siatkę

Gotowa siatka pojawi się na mapie w kolorach typów terenu, takich jak
w symulatorze.

![Gotowa siatka na mapie](obrazy/wtyczka-siatka.png)

W zakładce *Plik zdarzeń* sprawdź wiersz *Średnio bez klasy*. To część terenu,
której OpenStreetMap nie opisuje. W centrum Warszawy jest to 11–13%. Dużo wyższa
wartość oznacza, że okolica jest słabo zmapowana.

### 6. Otwórz siatkę w symulatorze

Kliknij *🗺️ Import QGIS* albo *📂 Wczytaj* i wskaż zapisany plik. Pojawi się
komunikat „Zaimportowano siatkę z QGIS”. Obecna mapa zostanie zastąpiona, więc
jeśli jest potrzebna, najpierw ją zapisz.

## Drogi na planszy

Ulice i tory narysowane na planszy ułatwiają rozpoznanie miejsc i dzielnic. Są
tylko tłem: nie zmieniają pokrycia pól ani temperatur.

**Dla nowego miasta** nie trzeba nic robić: *Siatka z OpenStreetMap* zapisuje drogi
w tym samym pliku co pola (kolumna `drogi`), a symulator rysuje je od razu po
imporcie. W QGIS warstwa pokazuje tylko pola.

**Dla siatki utworzonej wcześniej** najprościej utworzyć ją jeszcze raz. Jeśli masz
już miasto ze zmianami, których nie chcesz stracić, dołóż do niego same drogi:

1. W QGIS dodaj plik siatki tego miasta (`.geojson`), jeśli nie ma go na mapie.
2. Wybierz *Wtyczki → Symulator UHI → Drogi z OpenStreetMap…*
3. Przy polu *Obszar* kliknij małą strzałkę, wybierz *Oblicz z warstwy* i wskaż
   siatkę. Jeśli nie masz już pliku siatki, narysuj prostokąt większy niż miasto:
   symulator pokaże tylko drogi na planszy.
4. Wybierz ten sam układ, w którym powstała siatka, i podaj plik wynikowy
   `.geojson`, np. `C:\siatki\moje-miasto-drogi.geojson`. Kliknij *Uruchom*.
5. W symulatorze wczytaj miasto, a potem kliknij *🛣️ Drogi → Wczytaj z pliku…*
   nad mapą.

W menu *🛣️ Drogi* można je ukryć, pokazać albo usunąć. Są zapisywane razem z miastem
i widać je na obrazie PNG mapy. Miasto musi pochodzić z siatki QGIS: miasto
z generatora nie ma położenia w terenie.

| Linia na planszy | W OpenStreetMap |
|---|---|
| najgrubsza | autostrady, drogi ekspresowe i główne (`motorway`, `trunk`, `primary`) |
| średnia | `secondary`, `tertiary` |
| cienka | ulice lokalne i deptaki |
| przerywana | tory kolejowe |

Drogi wewnętrzne, ścieżki, tunele i bocznice są pominięte. Symulator przyjmie też
drogi z innego źródła, np. z BDOT10k: warstwę liniową zapisaną jako GeoJSON
w układzie siatki. Grubość ustala tekstowe pole `klasa` (`glowna`, `zbiorcza`,
`lokalna` albo `kolej`); bez niego wszystkie linie są cienkie.

## Ustawienia formularza

| Pole | Co robi | Co zwykle wybrać |
|---|---|---|
| Obszar badań | wyznacza środek siatki | narysuj na mapie |
| Rozmiar siatki | 20 × 20, 40 × 40, 60 × 60 albo 100 × 100 pól | 2 × 2 km na początek |
| Układ siatki | układ współrzędnych, musi być w metrach | w Polsce EPSG:2180 |
| Część oczka bez żadnej klasy | typ dla terenu, którego OSM nie opisuje | łąka (domyślnie) |
| nDSM, NMPT, NMT | raster z wysokościami, zamiast wysokości z OSM | zostaw puste |
| Próg wysokości | pomija w rasterze obiekty niższe niż podana wartość | 2,5 m |
| Siatka dla symulatora | plik wynikowy | `.geojson` |

*Oczko* to jedno pole 100 × 100 m.

**Rastry wysokości** podawaj tylko wtedy, gdy masz dokładniejsze dane, np.
z Geoportalu: albo jeden nDSM, albo parę NMPT i NMT. Raster musi być w tym samym
układzie co siatka.

## Jak wtyczka rozpoznaje teren

| W OpenStreetMap | Typ w symulatorze |
|---|---|
| jeziora, rzeki, zbiorniki | Woda |
| lasy | Las |
| parki, cmentarze, ogródki działkowe, sady | Park |
| łąki, pola uprawne, trawniki | Łąka |
| ulice, parkingi, tory | Droga |
| place, targowiska, deptaki, płyty lotnisk | Plac miejski |
| tereny przemysłowe, hale, magazyny | Obszar przemysłowy |
| zabudowa poniżej 10 m | Dom jednorodzinny |
| zabudowa 10–30 m | Zabudowa średnia |
| zabudowa 30–100 m | Zabudowa wysoka |
| zabudowa od 100 m | Wieżowiec |

- **Osiedla** są traktowane jako całość, razem z podwórkami i trawnikami. Typ
  zależy od budynków stojących w danym polu.
- **Jedno pole może mieć kilka typów**, np. 70% zabudowy i 30% drogi. Kolor na
  mapie pokazuje największy udział, a temperatura zależy od całego pokrycia.
- **Wysokość pola** to średnia wysokość stojących na nim budynków: podana w OSM,
  policzona z liczby pięter (3 m na piętro) albo oszacowana z rodzaju budynku.
  Pole bez budynków ma 0 m, także w lesie.

Reguły są w pliku `qgis/symulator_uhi/klasy_osm.py`.

## Obszar poza Polską

Wtyczka działa wszędzie, gdzie są dane OpenStreetMap, ale musisz zmienić dwa
ustawienia.

**1. Układ siatki.** EPSG:2180 pasuje tylko do Polski. Gdzie indziej pola nie
miałyby prawdziwych 100 × 100 m. Gdy błąd przekracza 1%, wtyczka pokazuje
w dzienniku ostrzeżenie z kodem pasującej strefy UTM, ale i tak tworzy siatkę.
Wybierz strefę UTM dla danego miejsca:

| Miasto | Układ |
|---|---|
| Berlin | EPSG:32633 |
| Paryż | EPSG:32631 |
| Nowy Jork | EPSG:32618 |
| Tokio | EPSG:32654 |

Układy dla ok. 80 krajów są na liście [uklady-wspolrzednych.md](uklady-wspolrzednych.md).

Dla innych miejsc policz numer strefy z długości geograficznej: (długość + 180)
podzielone przez 6, zaokrąglone w dół, plus 1. Na północ od równika kod to 32600
+ numer strefy, a na południe 32700 + numer strefy. Długość zachodnia jest ujemna.

**2. Klimat w symulatorze.** Plik z QGIS opisuje tylko teren. Temperatury są
domyślnie liczone dla Warszawy, więc w zakładce *Parametry* zmień średnią,
amplitudę i dzień maksimum tła klimatycznego.

Wpływ zabudowy na temperaturę pochodzi głównie z pomiarów w Szegedzie na
Węgrzech. W zupełnie innym klimacie wyniki są tylko orientacyjne.

## Siatka z własnych danych

Zamiast OpenStreetMap możesz użyć własnych warstw:

- **Siatka z warstw pokrycia…** — osobna warstwa na każdy typ terenu, np.
  z BDOT10k. Linie, np. osie dróg, dostają szerokość podaną w formularzu.
- **Siatka z jednej warstwy z klasą (Urban Atlas)…** — jedna warstwa z polem
  klasy. Kody Urban Atlas 2018 są już przypisane do typów. Dla innych danych
  wpisz własne przypisanie, np. `las=forest, woda=water`.

W obu przypadkach część bez klasy domyślnie zostaje pusta. Jeśli warstwy nie
pokrywają całego obszaru, wybierz dla niej typ, bo symulator odrzuca siatkę,
w której znane jest mniej niż 50% któregoś pola.

Format pliku i ręczne przygotowanie siatki opisuje [import-qgis.md](import-qgis.md).

## Wyniki symulacji na mapie

Wyniki można obejrzeć w QGIS na tle prawdziwej mapy. Potrzebna jest do tego
symulacja uruchomiona ze scenariusza, czyli małego pliku z ustawieniami.

1. Zapisz plik `moje-miasto.json` w tym samym folderze co siatka:

   ```json
   {
       "nazwa": "moje-miasto",
       "ziarna": [1, 2, 3],
       "miasto": { "qgis": "moje-miasto.geojson" },
       "pogoda": "losowa",
       "tury": 30
   }
   ```

2. W folderze projektu uruchom (podaj swoją ścieżkę):

   ```powershell
   .\uruchom.bat C:\siatki\moje-miasto.json
   ```

3. W QGIS wybierz *Wtyczki → Symulator UHI → Wyniki symulacji na mapę…*
4. Wskaż plik `wyniki\moje-miasto\pola_koncowe.csv` i ten sam układ, w którym
   powstała siatka. Kliknij *Uruchom*.

W polu *Pora doby* wybierz średnią dobową, dzień (maksimum) albo noc (minimum).
Wyspa ciepła jest najsilniejsza w nocy.

Kolory pokazują ΔT, czyli o ile pole jest cieplejsze (czerwone) albo chłodniejsze
(niebieskie) od terenu podmiejskiego. Przy kilku ziarnach jest to średnia.
Wszystkie ustawienia scenariusza opisuje
[scenariusze/README.md](../scenariusze/README.md).

## Gdy coś nie działa

| Objaw | Przyczyna i rozwiązanie |
|---|---|
| Nie da się narysować prostokąta | Kliknij małą strzałkę obok przycisku i wybierz *Rysuj w widoku mapy*. |
| „Podaj nDSM albo parę NMPT + NMT, nie oba” | W polach wysokości wybrano za dużo rastrów. Jeśli ich nie masz, ustaw wszystkie trzy pola (nDSM, NMPT, NMT) na puste. |
| „…to podkład mapy, a nie raster z wysokościami” | W polu wysokości wybrano np. warstwę *OpenStreetMap*. Zostaw to pole puste. |
| „Nie udało się pobrać danych OpenStreetMap” | Serwer jest przeciążony. Spróbuj za kilka minut albo wybierz mniejszy obszar. |
| Siatka stoi w złym miejscu albo jest zniekształcona | Sprawdź układ siatki; poza Polską wybierz strefę UTM. |
| Ostrzeżenie o brzegu morza | OSM nie opisuje morza jako powierzchni, więc te pola zmieniają się w łąkę. W symulatorze zaznacz je i zmień na wodę. |
| Dużo łąki tam, gdzie stoją domy | Budynków nie ma w OSM. Popraw pola w symulatorze albo użyj innych danych, np. Urban Atlas. |
| Symulator: „oczekiwano siatki 400, 1600, 3600, 10000 pól, w pliku jest 0” | Masz starszą wersję symulatora. Użyj przycisku *Import QGIS*. |
| Symulator: „znane tylko …% pokrycia” | Utwórz siatkę ponownie i wybierz typ dla części bez klasy. |
| Symulator: „ma bok … zamiast 100 m” | Plik zapisano w stopniach. Użyj pliku utworzonego przez wtyczkę, bez eksportowania go ponownie w WGS 84. |
| Symulator: „drogi leżą poza planszą” | Wczytano inne miasto albo plik zapisano w stopniach. Użyj pliku utworzonego przez wtyczkę dla tego miasta. |
| Symulator: „drogi są w układzie …” | Utwórz drogi ponownie i wybierz układ podany w komunikacie dla siatki. |
| Na mapie widać stare dane OSM | Dane tego samego obszaru są pamiętane przez 24 godziny. |

## Ograniczenia

- Typy terenu z OpenStreetMap nie były jeszcze porównane z Urban Atlas ani innym
  źródłem odniesienia. Przed użyciem wyników w pracy sprawdź siatkę na tle mapy.
- Pobieranie z OSM sprawdzano dotąd tylko na Warszawie.
- Pole w większości zajęte przez łąkę, ale z wieżowcem na skraju, dostaje wysokość
  tego wieżowca.

**Źródło danych:** mapy i wyniki z siatki OpenStreetMap podpisuj „© autorzy
OpenStreetMap” (licencja ODbL). Do serwera wysyłany jest tylko zasięg obszaru.
