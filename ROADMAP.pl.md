# Roadmapa — Symulator Miejskiej Wyspy Ciepła (UHI)

Model o zredukowanej złożoności do porównywania scenariuszy urbanistycznych w mikroskali, kalibrowany na danych satelitarnych i meteorologicznych. Projekt jest podstawą pracy inżynierskiej i planowanej publikacji naukowej.

_Ostatnia aktualizacja: 2026-12-04. Terminy są planem, nie zobowiązaniem; dopasuj je do terminu złożenia pracy._

## Cel naukowy

Model **nie przewiduje** dokładnej temperatury w danym miejscu. Ma **odtworzyć rozkład przestrzenny wyspy ciepła** dla rzeczywistego fragmentu miasta (po kalibracji na danych Landsat) i pozwalać **porównywać względne efekty scenariuszy** adaptacji do zmian klimatu.

**Pytanie badawcze (robocze):** o ile zmniejsza się intensywność UHI i liczba godzin przegrzania w dzielnicach przy różnych wariantach zazielenienia i zmiany powierzchni (zieleń, zielone/chłodne dachy, woda)?

## Stan obecny (v0)

- Siatka 20×20, 11 typów terenu, mieszane pokrycie pól, dzielnice ze statystykami
- Kalendarz (1 tura = 1 dzień), losowa i ręczna pogoda, cień, bezwładność cieplna
- Wykresy, panel ekspercki, zapis/odczyt JSON, raport CSV, interfejs PL/EN
- Model w Pythonie (`uhi/`), oddzielony od mapy w przeglądarce; działa też bez interfejsu

## Problemy do usunięcia przed użyciem w pracy

| Problem | Skutek | Wersja |
|---|---|---|
| Stała temperatura bazowa 25°C + przesunięcia pór roku | środek zimy ≈ 17°C | v0.1 |
| Brak określonej zmiennej (powietrze 2 m czy powierzchnia LST) | nie da się walidować | v0.1 |
| Pole bez rozmiaru w metrach, brak georeferencji | brak skali przestrzennej | v0.1 / v0.2 |
| Wpływ sąsiadów sumowany, a nie dyfundowany | pola przy krawędzi sztucznie chłodniejsze | v0.1 |
| Pogoda przesuwa całe miasto o stałą wartość | wiatr i chmury nie zmieniają kontrastu UHI | v0.3 |
| Krok dobowy | noc tylko z szacowanej amplitudy (docs/model.md p. 4.8), bez bilansu ciepła | v0.3 |
| Bezwładność bez jednostek, działa przy każdej edycji | wyniki zależą od liczby kliknięć | v0.1 |
| Cień zero-jedynkowy, tylko na wschód | brak zależności od Słońca | v0.3 |
| `albedo`, `przepuszczalnoscWiatru` nieużywane | — | v0.3 |
| Losowość bez ziarna | wyniki niepowtarzalne | v0.1 |
| Brak pola referencyjnego „wieś” | nie można policzyć ΔT(miasto–wieś) | v0.1 |

## Harmonogram

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %m.%Y
    section Model
    v0.1 Fundamenty naukowe        :v01, 2026-12-05, 2027-02-28
    v0.2 Dane rzeczywiste (GIS)    :v02, 2027-03-01, 2027-05-31
    v0.3 Fizyka modelu             :v03, 2027-04-15, 2027-07-31
    section Badania
    v0.4 Kalibracja i walidacja    :v04, 2027-06-01, 2027-10-15
    v0.5 Scenariusze               :v05, 2027-09-15, 2027-12-15
    section Wydanie
    v1.0 Wydanie i praca           :v10, 2027-12-01, 2028-02-28
    Artykuł naukowy                :art, 2028-01-15, 2028-06-30
```

## v0.1 — Fundamenty naukowe (XII 2026 – II 2027)

- [x] Rozdzielić „przelicz widok” od „krok czasowy” (bezwładność tylko przy upływie czasu) + rozruch
- [x] Generator losowy z ziarnem (seed)
- [x] Uruchamianie modelu w Node bez interfejsu + seria symulacji z pliku konfiguracyjnego
- [x] Testy modelu (powtarzalność, zachowanie energii przy dyfuzji, krawędzie siatki) — 97 testów w tests/
- [x] Zmienna wynikowa: średnia dobowa temperatura powietrza; temperatura powierzchni (LST) jako osobny zestaw parametrów od kalibracji v0.4 — opisane w docs/model.md (decyzja z 2026-12-04)
- [x] Rozmiar pola w metrach (domyślnie 100 m → obszar 2×2 km)
- [x] Tło klimatyczne z danych (normy miesięczne dla wybranego miasta) zamiast stałej 25°C — Warszawa-Okęcie 1991–2020
- [x] Wpływ sąsiadów jako dyfuzja (różnica temperatur), brzeg siatki o warunkach podmiejskich
- [x] Pole/obszar referencyjny „wieś” i wskaźnik ΔT(miasto–wieś) — brzeg siatki jako teren podmiejski
- [x] Przypisanie typów terenu do klas **LCZ** (Stewart & Oke, 2012) i tabela parametrów ze źródłem przy każdej wartości — docs/model.md, rozdz. 5–6

**Gotowe, gdy:** te same dane i ziarno dają ten sam wynik, testy przechodzą, a każdy parametr ma źródło albo jest oznaczony jako „założenie”.

## v0.2 — Dane rzeczywiste i GIS (III – V 2027)

- [ ] Wybór obszaru badawczego (ok. 2×2 km: centrum, osiedle, park, woda) — **uzgodnić z promotorem**
- [ ] Siatka w QGIS (oczka 100 m, EPSG:2180)
- [ ] Statystyki strefowe dla oczek:
  - [ ] udział klas pokrycia (Urban Atlas, BDOT10k, OpenStreetMap)
  - [ ] nieprzepuszczalność i gęstość koron drzew (Copernicus HRL)
  - [ ] wysokość budynków i drzew (NMPT − NMT z Geoportalu lub BDOT10k)
  - [ ] NDVI (Sentinel-2)
- [x] Import GeoJSON/CSV do symulatora (wypełnia `pokrycie`, `wysokosc`, współrzędne) — docs/import-qgis.md, przycisk „Import QGIS” i `miasto.qgis` w scenariuszach
- [x] Eksport wyników do GeoJSON i mapy w QGIS — wtyczka QGIS „Symulator UHI” (qgis/README.md): siatka z warstw albo z Urban Atlas, wyniki z kolorami ΔT
- [ ] Porównanie z mapą LCZ (WUDAPT)
- [ ] Dane pogodowe z pliku: IMGW (stacja synoptyczna) lub reanaliza ERA5, krok godzinowy
- [ ] Generator: wybór miasta / stacji meteorologicznej — wpisanie lub import 12 norm miesięcznych i automatyczne dopasowanie krzywej tła (dziś na stałe Warszawa-Okęcie), żeby symulator działał dla każdego miasta z danymi temperatury
- [ ] Trwała pogoda (układy wyżowe, fale upałów) zamiast losowania niezależnego z dnia na dzień — częściowo (D1): pogoda trwa średnio 2,5 dnia, anomalie mas powietrza AR(1), ręczne i losowe (szansa na sezon) fale upałów/mrozów (zakładka „Pogoda”); brakuje danych rzeczywistych

**Gotowe, gdy:** prawdziwy fragment miasta można zaimportować z QGIS, zasymulować dla rzeczywistej pogody i otworzyć wynik w QGIS.

## v0.3 — Fizyka modelu (IV – VII 2027)

- [ ] Krok godzinowy (tryb „doba upalna”), nocne oddawanie ciepła — częściowo: temperatura dnia i nocy ze średniej i amplitudy dobowej (docs/model.md p. 4.8)
- [ ] Uproszczony bilans energii pola: promieniowanie pochłonięte (1 − albedo), emisja długofalowa, ewapotranspiracja (zieleń/NDVI), akumulacja ciepła w J/(m²·K)
- [ ] Położenie Słońca (azymut, wysokość) → kierunek i długość cienia
- [ ] Wiatr z kierunkiem: adwekcja, `przepuszczalnoscWiatru`, osłabianie kontrastu UHI przy silnym wietrze i zachmurzeniu (to ostatnie gotowe w D1, docs/model.md p. 4.6)
- [ ] Tryb edukacyjny z losową pogodą zostaje, ale jest oddzielony od trybu badawczego

**Gotowe, gdy:** wyniki reagują na porę doby, położenie Słońca i kierunek wiatru, a maksimum UHI pojawia się w nocy.

## v0.4 — Kalibracja i walidacja (VI – X 2027)

- [ ] Sceny Landsat 8/9 Collection 2 Level-2 (temperatura powierzchni), bezchmurne dni upalne: archiwalne z lat 2022–2026 + lato 2027
- [ ] Podział scen na kalibracyjne i walidacyjne
- [ ] Kalibracja współczynników (metoda najmniejszych kwadratów)
- [ ] Metryki: RMSE, MAE, bias, R², korelacja przestrzenna
- [ ] Model odniesienia: regresja LST ~ nieprzepuszczalność + NDVI + wysokość + woda
- [ ] Analiza wrażliwości (±10–20% każdego parametru)
- [ ] Opcjonalnie: własne pomiary temperatury powietrza (rejestratory, lato 2027)
- [ ] Opcjonalnie: porównanie z UMEP/SOLWEIG (QGIS)

**Gotowe, gdy:** błąd modelu, jego wrażliwość i zakres stosowalności są udokumentowane, a model jest lepszy od regresji albo daje coś, czego regresja nie daje (dynamika, scenariusze).

## v0.5 — Scenariusze (IX – XII 2027)

- [ ] Porównanie A/B przy identycznym wymuszeniu pogodowym
- [ ] Warianty: zamiana X% powierzchni uszczelnionych na zieleń, zielone dachy, chłodne dachy (albedo), drzewa uliczne, zbiornik wodny, zagęszczenie zabudowy — częściowo: materiały dachów, nawierzchni i elewacji gotowe (docs/model.md p. 4.7)
- [ ] Wskaźniki: ΔT, intensywność UHI, % pól przegrzanych, godziny powyżej progu
- [ ] Stopniogodziny chłodzenia (CDH) w dzielnicach jako przybliżenie zapotrzebowania na chłodzenie
- [ ] Serie Monte Carlo i przedziały niepewności
- [ ] Eksport wyników (CSV + GeoJSON) i gotowe wykresy do pracy

**Gotowe, gdy:** dla obszaru badawczego istnieje zestaw scenariuszy z wynikami, niepewnością i mapami.

## v1.0 — Wydanie i praca (XII 2027 – II 2028)

- [ ] Opis modelu według protokołu **ODD** + wzory w README
- [ ] Rozdział „Ograniczenia modelu”
- [ ] Zamrożenie wersji użytej w pracy (tag `v1.0`), DOI z Zenodo
- [ ] Licencja, instrukcja uruchomienia, przykładowe dane
- [ ] Praca inżynierska oparta na wersji `v1.0`

## Ścieżka publikacji

1. Po v0.4 — referat lub poster na konferencji (studenckiej / krajowej)
2. Po v1.0 — artykuł: studium przypadku (wybór czasopisma z promotorem)
3. Opcjonalnie — artykuł o oprogramowaniu (np. Journal of Open Source Software)

## Powiązanie z pracą inżynierską

| Rozdział pracy | Źródło |
|---|---|
| Przegląd literatury (UHI, LCZ, modele) | v0.1 |
| Obszar badań i dane | v0.2 |
| Opis modelu | v0.1, v0.3, v1.0 (ODD) |
| Kalibracja i walidacja | v0.4 |
| Wyniki scenariuszy | v0.5 |
| Dyskusja i ograniczenia | v0.4, v1.0 |

## Pomysły na później

- Większe siatki (np. 50×50 lub cała dzielnica)
- Temperatura powietrza i komfort cieplny (UTCI)
- Wersja desktopowa

## Poza zakresem

- Mechaniki typowe dla gier
- Symulacja przepływu powietrza na poziomie CFD
- Symulacja energetyczna pojedynczych budynków
