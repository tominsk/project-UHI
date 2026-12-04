# Opis modelu — stan po bloku B (v0.1 w toku)

_Ostatnia aktualizacja: 2026-12-04. Dokument opisuje model w obecnej postaci;
zmienia się razem z kodem. Numery kroków odnoszą się do `ROADMAP.pl.md`._

## 1. Charakter modelu

Model o zredukowanej złożoności (ang. *reduced-complexity / screening model*)
na regularnej siatce pól. Nie rozwiązuje równań przepływu powietrza ani pełnego
bilansu energii — temperatura pola wynika z tła klimatycznego, pokrycia terenu,
pogody, zacienienia, bezwładności cieplnej i wymiany ciepła z sąsiadami.
Przeznaczenie: porównywanie **względnych** efektów scenariuszy zagospodarowania,
a po kalibracji (v0.4) — odtwarzanie rozkładu przestrzennego wyspy ciepła.

## 2. Zmienna wynikowa (B2)

**Obecnie** model liczy dla każdego pola `T_i` [°C] — *temperaturę
reprezentatywną pola*. Jej tło to średnia dobowa temperatura powietrza
(normy klimatyczne), a wpływ terenu i pogody to modyfikatory umowne.
`T_i` **nie jest jeszcze** ani temperaturą powietrza na 2 m, ani temperaturą
powierzchni — dlatego wyników nie należy porównywać z pomiarami wprost.

**Docelowo** (decyzja z planu, realizacja w v0.4) zmienną wynikową będzie
**temperatura powierzchni (LST)** w bezchmurny dzień, w porze przelotu
satelity Landsat. Uzasadnienie: dane LST (Landsat 8/9 Collection 2 Level-2)
są bezpłatne i pokrywają każde pole siatki, więc pozwalają skalibrować
i zwalidować model przestrzennie. Kalibracja ustali przesunięcie między tłem
a LST oraz współczynniki terenu.

**Wskaźnik główny** — intensywność miejskiej wyspy ciepła:

    ΔT_i = T_i − T_podm          (pole)
    ΔT   = średnia(T_i) − T_podm (miasto, dzielnica)

gdzie `T_podm` to temperatura terenu podmiejskiego (brzeg siatki, p. 4.4).

## 3. Skala (B1)

| | |
|---|---|
| siatka | 20 × 20 pól (`CONFIG.ROZMIAR_MIASTA`) |
| bok pola | 100 m (`CONFIG.ROZMIAR_POLA_M`) |
| obszar | 2 × 2 km = 400 ha |
| krok czasu | 1 dzień (tura) |
| kalendarz | prawdziwe daty od `dataStartowa` (domyślnie 2026-06-01), z latami przestępnymi |

## 4. Równania

### 4.1. Tło klimatyczne (B3)

    T_tło(d) = 9,02 + 10,69 · cos(2π · (d − 197,8) / 365,25)   [°C]

`d` — dzień roku. Krzywa dopasowana metodą najmniejszych kwadratów do 12 norm
średniej miesięcznej temperatury powietrza 1991–2020 dla stacji
Warszawa-Okęcie (WMO 12375); RMSE 0,36°C, największa różnica 0,80°C (sierpień).
Kod: `KLIMAT_TLA` w `config.js`, `tloKlimatyczne()` w `simulation.js`.

### 4.2. Temperatura równowagowa pola

    R_i = T_tło + M_teren,i + M_chm + M_wiatr + M_cień,i
    M_teren,i = Σ_k (p_ik / 100) · M_k

`p_ik` — udział [%] typu terenu `k` w polu `i` (mieszane pokrycie),
`M_k` — modyfikator typu terenu, `M_chm`, `M_wiatr` — modyfikatory pogody dnia
(jednakowe dla wszystkich pól), `M_cień,i` = −1°C, jeśli pole leży w cieniu.

### 4.3. Krok czasu: bezwładność i wymiana ciepła z sąsiadami (A2, B4)

    T_i(n+1) = T_i(n) + (1 − b_i) · (R_i − T_i(n)) + k · Σ_j w_j · (T_j(n) − T_i(n))

- `b_i = C_i / (C_i + 2)` — bezwładność (część różnicy, która zostaje po
  kroku); `C_i` — umowna pojemność cieplna dominującego typu terenu,
- `k = 0,03` — współczynnik wymiany ciepła z sąsiadami [1/dzień],
- `w_j` = 1 dla sąsiadów bocznych, 0,5 dla narożnych (sąsiedztwo Moore'a;
  łączna waga 6 dla każdego pola),
- sąsiad poza siatką ma temperaturę `T_podm` (p. 4.4).

Wszystkie pola są aktualizowane jednocześnie z temperatur sprzed kroku.
**Stabilność** (brak oscylacji): `(1 − b_i) + 6k ≤ 1` dla każdego pola;
przy najmniejszej bezwładności (park, `b ≈ 0,26`) granica to `k ≈ 0,043`.
W kodzie wymiana z sąsiadami jest zapisana jako składnik celu
`(k / (1 − b_i)) · Σ_j w_j (T_j − T_i)`, co daje dokładnie to samo równanie.

### 4.4. Teren podmiejski (brzeg siatki, odniesienie ΔT)

    R_podm = T_tło + M_chm + M_wiatr + M_brzeg          (M_brzeg = 0)
    T_podm(n+1) = T_podm(n) + (1 − b_p) · (R_podm − T_podm(n)),   b_p = 1,2 / 3,2

Teren otwarty z niską roślinnością (LCZ D). Bezwładność brzegu jest konieczna:
bez niej odniesienie zmieniało się z pogodą natychmiast, a miasto powoli,
co dawało odwróconą zależność ΔT od pogody (p. 7).

### 4.5. Rozruch i reset (A2)

Po wygenerowaniu lub wczytaniu miasta (bez zapisanych temperatur) oraz po
„Resetuj do tury 0” model powtarza krok 4.3–4.4 **bez upływu czasu**, aż
największa zmiana temperatury spadnie poniżej 10⁻⁴°C (zwykle ok. 20 iteracji).
Wynik nie zależy od arbitralnego stanu początkowego.

## 5. Losowość (A1)

Każda liczba losowa = hash(ziarno, strumień, licznik). Strumienie: MIASTO,
POGODA, EDYCJE, WCZYTANIE. Pogoda dnia `t` zależy tylko od ziarna i `t`, więc
scenariusze A/B z tym samym ziarnem mają identyczną pogodę. Pogoda losowana
jest niezależnie z dnia na dzień (3 stany zachmurzenia × 4 stany wiatru,
równe wagi) — trwała pogoda jest w planie.

## 6. Parametry i ich status

| Parametr | Wartość | Status | Do zastąpienia |
|---|---|---|---|
| tło klimatyczne `KLIMAT_TLA` | 9,02 / 10,69 / 197,8 | **dane** (normy WMO/IMGW 1991–2020) | wybór miasta w generatorze (v0.2) |
| modyfikatory terenu `M_k` | od −5 (woda) do +8°C (wieżowiec) | umowne (prototyp) | parametry LCZ (C1–C2), kalibracja (v0.4) |
| pojemność cieplna `C_k` | 0,7–2,5 | umowna, bez jednostek | stała czasowa z literatury (C2) |
| wymiana z sąsiadami `k` | 0,03 / dzień | umowna, ograniczona stabilnością | kalibracja (v0.4) |
| wagi sąsiadów `w_j` | 1 / 0,5 | umowne | — |
| pojemność brzegu `C_p` | 1,2 | umowna (neutralne ΔT względem pogody) | LCZ D (C2) |
| modyfikatory pogody | zachmurzenie ±2, wiatr −2…+2°C | umowne, addytywne | wpływ na intensywność UHI (v0.3) |
| cień | próg 20 m, −1°C, na wschód | umowne | położenie Słońca (v0.3) |
| próg przegrzania | 30°C | umowny, nieaktualny po B3 | decyzja otwarta |

## 7. Weryfikacja

Automatyczne testy (`node --test "tests/*.test.js"`, 46 testów) sprawdzają
m.in.: powtarzalność z ziarnem, niezależność wyniku od liczby kliknięć,
zgodność krzywej tła z normami (< 1°C), kalendarz z latami przestępnymi,
stabilność schematu, brak artefaktu krawędzi, symetrię, zasadę maksimum,
zapis i odczyt.

Roczne przebiegi (1 tura = 1 dzień, 365 tur):

| | przed poprawkami | po blokach A–B |
|---|---|---|
| ΔT przy silnym wietrze / bez wiatru | +3,10 / +1,43°C | +2,21 / +2,13°C |
| odchylenie std ΔT w roku | 1,02°C | 0,05°C |
| średnie ΔT w roku | — | +2,17°C |

## 8. Znane ograniczenia

1. Zmienna wynikowa nie jest jeszcze mierzalną wielkością fizyczną (p. 2).
2. Intensywność UHI nie zależy od pory roku ani pogody; rozkład przestrzenny
   jest w ciągu roku stały (rozstęp ok. 11°C) — v0.3, C2.
3. Modyfikatory terenu są stałe w roku (np. woda zimą ok. 8°C chłodniejsza
   od terenu podmiejskiego, choć w rzeczywistości zimą zwykle go ogrzewa) — C2.
4. Pogoda bez pamięci (zmiana średniej miasta > 2°C w ok. 20% dni) — plan.
5. Brak cyklu dobowego (maksimum UHI nocą) — v0.3.
6. Obszar nie jest jeszcze rzeczywistym fragmentem miasta — v0.2.
