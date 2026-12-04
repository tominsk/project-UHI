# Refaktoryzacja plików „3" — Symulator Miejskiej Wyspy Ciepła

**Uruchomienie:** otwórz `index.html` (bez serwera i bez instalacji — to nadal zwykłe skrypty, tak jak wcześniej).
**Testy modelu:** `node tests/model.test.js` (34 testy, bez zależności).

## Nowa struktura

| Było | Jest | Co się zmieniło |
|---|---|---|
| `globals 3.js` (~25 zmiennych globalnych) | `state.js` — jeden obiekt `stan` | Same klucze (pora, pogoda, wiatr); modyfikatory liczone, nie trzymane osobno |
| liczby rozrzucone po plikach | `config.js` | Próg 28°C, cień 20 m / −1°C, limity historii, skale klimatu i kolorów w jednym miejscu |
| `terrain 3.js` | `terrain.js` | Te same dane + `wplywNaSasiadow` i `zabudowa` jako dane (zamiast 7 `if`-ów w symulacji) |
| `simulation 3.js` (model + DOM + wykresy + zapis) | `simulation.js`, `storage.js`, `charts.js`, `render.js` | Model bez DOM — da się testować w Node |
| `ui 3.js`, `main 3.js` | `ui.js`, `main.js` | `ui.js` = tylko zdarzenia; `main.js` = start |
| `dom 3.js` (55 `const`) | `dom.js` — jeden obiekt `el` | Brakujący element = czytelny błąd przy starcie |
| `translations 3.js` | `translations.js` + `t()` | Wartości liczbowe z `config.js`, nie z tekstu; pełne PL/EN |
| `index 3.html`, `style 3.css` | `index.html`, `style.css` | Formularze generowane z danych; CSS bez duplikatów |

Dodawanie nowego typu terenu (np. zielony dach) = jeden wpis w `terrain.js` + nazwy w `translations.js`. Formularz pokrycia, lista wyboru, legenda i statystyki pojawią się same.

## Błędy znalezione w wersji „3" i naprawione

**Model (wpływały na wyniki)**
- **Cofnij nie cofało temperatury** — przywracało tylko `teren`, nie `pokrycie` ani wysokość, więc zmieniał się kolor pola, ale nie jego temperatura. Teraz operacja trzyma pełną migawkę pola.
- **Historia miasta rosła przy każdym kliknięciu** (statystyki dopisywały punkt przy każdym odświeżeniu). Teraz jeden punkt na turę.
- **„Następna tura" nie odświeżała statystyk** (średnia/min/max/przegrzane zostawały z poprzedniego stanu).
- **Cień liczony po temperaturach** — kara −1°C spóźniała się o jedno odświeżenie.
- **Cień zawijał się przez krawędź** — wieżowiec w ostatniej kolumnie zacieniał pierwsze pole następnego wiersza.
- **Start niespójny**: pora roku „Lato", ale jej modyfikator = 0 (powinno być +4), a pierwsze temperatury nie uwzględniały wylosowanej pogody.
- **„Zastosuj pokrycie" pomijało plac miejski**, nie dopisywało do historii Cofnij i nie przeliczało temperatur.
- **Zmiana terenu zostawiała starą wysokość** (wieżowiec o wysokości 3 m, który nie rzucał cienia).
- **„Średnia wysokość zabudowy"** liczyła też drogi, wodę i parki (wysokość 0).
- **„Zmień porę roku"** mogła wylosować tę samą porę, czyli nic nie robiła.
- Szum zmiennoprzecinkowy (27.200000000000003) w tooltipach i przy porównaniu z progiem przegrzania.

**Interfejs**
- Przycisk „Rzuć kostką" po każdym kliknięciu zgłaszał `ReferenceError` (`console.log(pole...)` w złym miejscu).
- Odświeżenie po każdej turze wyrzucało z zakładki „Wykresy" do „Pole" i kasowało wartości wpisane w formularzu pokrycia.
- Legenda i lista terenów były puste do pierwszej zmiany języka; lista nie zawierała placu miejskiego; w HTML były dwa elementy `id="terrainSelect"`.
- Zmiana języka nie tłumaczyła paska tury ani większości przycisków; wiele tekstów było na sztywno po polsku.
- Tooltip miał zdublowany nagłówek „Ostatnie temperatury", a rozpiska nie sumowała się do wyniku (pokazywała modyfikator dominującego terenu zamiast ważonego pokryciem; brak cienia).
- Dwa wykresy to ~500 linii kopiuj-wklej, z podziałką osi rysowaną dwa razy; canvas 280 px w panelu 250 px.
- Niedomknięty `<div class="app-layout">` wrzucał skrypty do siatki.
- Etykiety legendy temperatur nie miały stylów (próbki kolorów niewidoczne).

**Zapis / odczyt**
- Do pliku trafiała kopia całego obiektu terenu w każdym z 400 pól; po wczytaniu zostawały stare: historia Cofnij, zaznaczenie, historia miasta.
- Brak obsługi błędnego JSON-a; ponowne wczytanie tego samego pliku nie działało.
- Teraz: wczytywanie atomowe z walidacją (błędny plik nie psuje mapy), czytelne komunikaty, **zgodność ze starym formatem zapisu**.

## Zmiany, które świadomie zmieniają liczby

Wzór na temperaturę jest ten sam co w wersji „3" — test porównuje wynik z transkrypcją oryginalnego kodu na 50 losowych miastach (20 000 pól), bez różnic. Liczby zmieniają się tylko tam, gdzie poprawiłem błąd:

1. Start z modyfikatorem pory roku +4°C (lato).
2. Cień liczony przed temperaturą i bez zawijania przez krawędź.
3. Temperatura zaokrąglona do 0,01°C.
4. „Średnia wysokość zabudowy" = tylko pola zabudowane (dom, zabudowa średnia/wysoka, wieżowiec, przemysł).
5. Zmiana terenu losuje wysokość nowego typu.

## Czego NIE zmieniałem (decyzja modelowa — Twoja)

- **Wpływ sąsiadów liczy się wg terenu dominującego sąsiada**, a własna temperatura wg pełnego pokrycia. To niespójne z kierunkiem „mieszane pokrycie". Zmiana na ważenie pokryciem zmieni wyniki, więc zostawiłem ją na świadomą decyzję (np. przed użyciem w pracy inżynierskiej). Dane są już gotowe: `wplywNaSasiadow` w `terrain.js`.
- Losowe generowanie miasta (równomierny rozkład typów), losowanie pogody i wiatru.

## Dodane — tylko tam, gdzie przyciski już istniały, ale nic nie robiły

- **Widok „Temperatura"** (kolory ze skali w `config.js`, legenda generowana z tej samej tabeli).
- **Zoom +/−/Reset** (kroki w `config.js`).
- **Panel ekspercki** pokazuje wartości (średnia, najgorętsze/najchłodniejsze pole, liczba przegrzanych).
- Cofnij/Ponów obejmuje też pokrycie i dzielnice; przyciski są nieaktywne, gdy stos jest pusty.

Jeśli wolisz czystą refaktoryzację bez tych dodatków, każdy z nich to kilka linii w `ui.js` / `render.js`.

## Co daje ta zmiana dla dalszego rozwoju

- **Model bez DOM** → można go uruchamiać w Node, testować i później użyć w wersji desktopowej lub do eksperymentów (scenariusze A/B, porównanie dzielnic) bez przeglądarki.
- **Dane zamiast kodu** (`terrain.js`, `config.js`) → nowe typy terenu, skale i parametry (albedo, pojemność cieplna, przepuszczalność wiatru) dopisuje się w jednym miejscu.
- **`storage.js` oddzielony od interfejsu** → naturalny punkt na import/eksport GeoJSON / OpenStreetMap / CORINE: wystarczy dopisać drugi format obok `serializujStan()` i `odtworzStan()`.
- **Jeden punkt wejścia `przelicz()`** → dodanie akumulacji ciepła, kierunku słońca czy wiatru to nowy krok w tej jednej funkcji, a nie szukanie, gdzie jeszcze trzeba odświeżyć stan.

## Ograniczenia testów

Testy przeglądarkowe (76 kontroli: kliknięcia, tury, edycja, Cofnij, zapis/odczyt, język, widok temperatury, zoom, konsola bez błędów) uruchamiałem w Chromium. Nie sprawdzałem Firefoksa ani Safari. Wczytywanie starego formatu przetestowałem na zapisie zbudowanym według kodu wersji „3", nie na Twoich prawdziwych plikach `miasto.json` — warto wczytać jeden z nich.

## Dzielnice i ich statystyki

**Model danych.** Dzielnica to obiekt `{ id, typ, numer, nazwa, kolor }` w `stan.dzielnice`, a pole wskazuje ją przez `pole.district` (id albo `null`). Wcześniej `pole.district` było nazwą typu („residential"), więc dało się mieć najwyżej jedną dzielnicę każdego typu i nie było jak policzyć osobnych statystyk dla dwóch osiedli mieszkaniowych. Teraz można utworzyć dowolnie wiele dzielnic tego samego typu (np. „Mieszkaniowa 1", „Mieszkaniowa 2", „Osiedle Nad Rzeką").

**Obsługa.** Lewy panel → „Dzielnice": wybierz typ, wpisz opcjonalną nazwę, „Utwórz dzielnicę". Zaznacz pola na mapie, wybierz dzielnicę z listy i „Przypisz zaznaczone pola" (pozycja „— bez dzielnicy —" odpina pola). Przypisanie jest w historii Cofnij / Ponów. Usunięcie dzielnicy odpina jej pola (pola zostają) i pyta o potwierdzenie — samo tworzenie i usuwanie dzielnic nie jest w stosie Cofnij.

**Widok „Dzielnice" na mapie** koloruje pola kolorem dzielnicy (pola bez dzielnicy są szare); legenda na mapie pokazuje listę dzielnic.

**Zakładka „Dzielnice" w prawym panelu** — karta każdej dzielnicy i karta pól bez dzielnicy:
- liczba pól i udział w mieście,
- średnia temperatura, **różnica względem średniej miasta**, min / max,
- liczba i procent przegrzanych pól (powyżej `CONFIG.PROG_PRZEGRZANIA`),
- średnia wysokość zabudowy (tylko pola zabudowane),
- struktura powierzchni: zieleń (park, las) / woda / powierzchnie uszczelnione, w % powierzchni dzielnicy (tabela `POWIERZCHNIA_TERENU` w `terrain.js`).

**Jak to jest policzone.** Jedna funkcja `statystykiDlaPol(indeksy)` liczy statystyki dowolnego zbioru pól; dzielnica to zbiór pól z jej id. Statystyki dzielnic liczą się w `przelicz()`, więc odświeżają się po turze, edycji pokrycia, Cofnij, zmianie pory roku i wczytaniu. Tworzenie i usuwanie dzielnicy odświeża tylko statystyki dzielnic (`odswiezStatystykiDzielnic()`), bez `przelicz()`, żeby nie przesuwać temperatur bezwładnością cieplną.

**Zapis.** Format zapisu ma wersję 2 (`dzielnice` + `district` jako id). Stare pliki (wersja 1 / bez wersji) wczytują się: każdy użyty typ dzielnicy staje się jedną dzielnicą (np. „Centrum miasta 1"). Plik z nowszą wersją jest odrzucany, a nie zgadywany. Wczytane nazwy i kolory są czyszczone (kolor musi być `#rrggbb`, nazwa ma limit 40 znaków), a nazwy trafiają do strony wyłącznie przez `textContent` / `esc()`.

**Ograniczenia (świadome):**
- „Różnica do średniej miasta" to **nie** klasyczny kontrast miasto–wieś ΔT(u–r). Model nie ma obszaru referencyjnego poza siatką, więc porównuje dzielnicę ze średnią całej symulowanej siatki. W pracy inżynierskiej nazwij to tak, a nie „intensywnością miejskiej wyspy ciepła".
- **Typ dzielnicy na razie tylko opisuje** dzielnicę (nazwa, ikona) — nie wchodzi do wzoru na temperaturę.
- W statystykach powierzchni dom jednorodzinny liczy się jako powierzchnia uszczelniona (ogród w pokryciu pola trzeba oddać osobnym udziałem parku).
- Statystyki dzielnic pokazują stan bieżący; historii temperatur dzielnic jeszcze nie ma (historia jest dla pól i dla całego miasta).
## Kalendarz: pory roku po sobie, trzy części pory, licznik lat

Jedna **tura = jeden dzień**. Pora roku, jej część i rok **wynikają z numeru tury** (`kalendarz(tura)` w `simulation.js`), więc nie są osobno zapisanym stanem i nie mogą się rozjechać z turą.

- **Pory następują po sobie** (`KOLEJNOSC_POR` w `config.js`): wiosna → lato → jesień → zima → wiosna. Każda trwa `CONFIG.DNI_W_PORZE = 91` dni, rok ma 4 × 91 = 364 dni. Zmiana pory dokładnie w turach 91, 182, 273, 364 (licząc od startu symulacji).
- **Trzy części pory** (`FAZY_PORY`): początek, środek, koniec. 91 dni nie dzieli się na 3 po równo, więc części mają 31 + 30 + 30 dni.
- **Każda część ma własny wpływ na temperaturę** (`PORY_ROKU[pora].fazy`, °C): wiosna −5 / −2 / +1, lato +2 / +4 / +3, jesień +1 / 0 / −3, zima −5 / −8 / −6. Wartość środkowa to dotychczasowy modyfikator pory; początek i koniec dobrano tak, żeby przejścia między porami były płynne. Liczby są **założeniem modelowym** (względem temperatury bazowej 25°C), nie danymi pomiarowymi — do kalibracji np. normami klimatycznymi dla wybranego miasta.
- **Start symulacji**: `CONFIG.POCZATKOWA_PORA` (domyślnie `"summer"`: tura 0 = pierwszy dzień lata). **Licznik lat** liczy lata od startu: `Rok = ROK_STARTOWY + floor(tura / 364)`.
- **Pasek górny**: `Rok: 1 | Tura: 0 | Pora roku: ☀️ Lato · początek | ...`. Tooltip pola pokazuje część pory przy wpływie pory roku.
- **„Następna pora roku”** (dawniej losowa „Zmień porę roku”) przeskakuje na pierwszy dzień następnej pory. Pominięte dni nie są symulowane (w historii zostaje jeden punkt).
- **Zapis**: pora nie jest już zapisywana w pliku — po wczytaniu wynika z numeru tury. Stare zapisy wczytują się, ale pole `pora` z pliku jest ignorowane (np. zapis z tury 5 i zimą wróci jako początek lata).
