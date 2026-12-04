Symulator Miejskiej Wyspy Ciepła (UHI): edukacyjne i badawcze narzędzie do porównywania scenariuszy urbanistycznych w mikroskali.

_Ostatnia aktualizacja: 2026-12-03. Terminy i numery wersji są planem, nie zobowiązaniem._

## Stan obecny

- Siatka 20×20, 10 typów terenu, mieszane pokrycie (własne pole i wpływ na sąsiadów)
- Kalendarz (1 tura = 1 dzień), pory roku, losowa i ręczna pogoda oraz wiatr
- Cień od wysokich obiektów, bezwładność cieplna
- Dzielnice z osobnymi statystykami, generator miasta z udziałami terenów
- Wykresy, widok temperatury, panel ekspercki, Cofnij/Ponów, zapis i odczyt (JSON)
- Symulacja wielu tur z raportem CSV, interfejs polski i angielski

## Znane ograniczenia

- Wartości temperatur to założenia modelowe, **niezweryfikowane** pomiarami.
- Bezwładność cieplna działa przy każdym przeliczeniu (edycja, Cofnij, zmiana klimatu), nie tylko przy upływie czasu.
- Cień pada w jednym stałym kierunku; wiatr nie ma kierunku.
- `albedo` i przepuszczalność wiatru są zdefiniowane, ale jeszcze nieużywane.
- Siatka nie ma fizycznego rozmiaru komórki ani odniesienia przestrzennego.

## Harmonogram

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %m.%Y
    section Model
    v0.1 Wiarygodność             :v01, 2026-12-01, 2027-02-28
    v0.2 Realizm klimatyczny      :v02, 2027-03-01, 2027-06-30
    section Analizy
    v0.3 Mikroskala i scenariusze :v03, 2027-07-01, 2027-09-30
    v0.4 Integracja z GIS         :v04, 2027-10-01, 2027-12-31
    section Badania
    v1.0 Walidacja                :v10, 2028-01-01, 2028-04-30
```

## v0.1 — Wiarygodność modelu

- [ ] Bezwładność cieplna tylko przy upływie tury
- [ ] Generator losowy z ziarnem (powtarzalne symulacje)
- [ ] Automatyczne testy modelu (Node)
- [ ] Tabela parametrów: źródło lub „założenie” dla każdej wartości
- [ ] Dokumentacja modelu i README
- [ ] Pełne tłumaczenie interfejsu (przycisk klimatu)

**Gotowe, gdy:** te same dane i ziarno dają ten sam wynik, a testy przechodzą.

## v0.2 — Realizm klimatyczny

- [ ] Cykl dobowy (krok godzinowy), w tym nocne oddawanie ciepła
- [ ] Azymut i wysokość słońca, długość cienia zależna od wysokości
- [ ] Kierunek wiatru i przepuszczalność wiatru
- [ ] Albedo i rozbudowana akumulacja ciepła
- [ ] Dane pogodowe z plików (np. IMGW)

**Gotowe, gdy:** wyniki reagują na porę dnia, położenie słońca i kierunek wiatru.

## v0.3 — Mikroskala i scenariusze

- [ ] Określony rozmiar komórki w metrach
- [ ] Porównanie scenariuszy A/B przy identycznej pogodzie
- [ ] Zielone dachy, jasne nawierzchnie, drzewa uliczne
- [ ] Historia temperatur dzielnic i eksport statystyk
- [ ] Opcjonalnie: stopniodni grzewcze i chłodnicze dla dzielnic

**Gotowe, gdy:** można porównać i wyeksportować dwa warianty zieleni.

## v0.4 — Integracja z GIS

- [ ] Georeferencja siatki (np. EPSG:2180)
- [ ] Eksport GeoJSON do QGIS
- [ ] Import pokrycia terenu i budynków z OpenStreetMap lub warstw QGIS
- [ ] Urban Atlas jako źródło uzupełniające

**Gotowe, gdy:** fragment prawdziwego miasta można zaimportować, zasymulować i otworzyć w QGIS.

## v1.0 — Walidacja

- [ ] Wybór obszaru badawczego (najpóźniej w v0.3)
- [ ] Pomiary temperatury powietrza (lato 2027)
- [ ] Kalibracja i walidacja na osobnych zbiorach danych
- [ ] Analiza wrażliwości, MAE i RMSE
- [ ] Porównanie wzorców przestrzennych z temperaturą powierzchni z Landsat (to nie temperatura powietrza)

**Gotowe, gdy:** błąd modelu i zakres jego stosowalności są udokumentowane.

## Pomysły na później

- Większe siatki
- Wersja desktopowa
- Publikacja naukowa na podstawie studium przypadku

## Poza zakresem

- Mechaniki typowe dla gier
- Symulacja przepływu powietrza na poziomie CFD
