# Opis modelu — stan po v0.1 (bloki A, B, C)

_Ostatnia aktualizacja: 2026-12-20. Dokument opisuje model w obecnej postaci;
zmienia się razem z kodem. Numery kroków odnoszą się do `ROADMAP.pl.md`._

## 1. Charakter modelu

Model o zredukowanej złożoności (ang. *reduced-complexity / screening model*)
na regularnej siatce pól. Nie rozwiązuje równań przepływu powietrza ani pełnego
bilansu energii — temperatura pola wynika z tła klimatycznego, klasy pokrycia
terenu (Local Climate Zones), pogody, bezwładności cieplnej i wymiany ciepła
z sąsiadami. Przeznaczenie: porównywanie scenariuszy zagospodarowania w skali
dzielnicy; po kalibracji (v0.4) — odtwarzanie rozkładu przestrzennego wyspy ciepła.

## 2. Zmienna wynikowa

**Średnia dobowa temperatura powietrza** w polu, `T_i` [°C] (poziom pomiarów
meteorologicznych, kilka metrów nad gruntem). Spójnie z tym:

- tło klimatyczne = normy średniej dobowej temperatury powietrza (IMGW/WMO),
- modyfikatory terenu = zmierzone różnice średniej dobowej temperatury powietrza
  między klasami LCZ a terenem otwartym (LCZ D).

Temperatura dnia i nocy (maksimum i minimum dobowe) wynika ze średniej
i amplitudy dobowej — p. 4.8.

**Wskaźnik główny** — intensywność miejskiej wyspy ciepła:

    ΔT_i = T_i − T_podm          (pole)
    ΔT   = średnia(T_i) − T_podm (miasto, dzielnica)

`T_podm` — temperatura terenu podmiejskiego (brzeg siatki, p. 4.4).

**Temperatura powierzchni (LST)** zostanie dodana w v0.4 jako drugi zestaw
parametrów, kalibrowany na danych Landsat 8/9. Kontrasty LST są wielokrotnie
większe niż kontrasty temperatury powietrza, więc oba warianty muszą mieć
osobne parametry. _Decyzja z 2026-12-04 (wcześniej planowano od razu LST):
dla temperatury powietrza są dane pomiarowe z Europy Środkowej, dla LST tylko
kolejność klas (Geletič i in. 2016)._

## 3. Skala

| | |
|---|---|
| siatka | domyślnie 20 × 20 pól (`CONFIG.ROZMIAR_MIASTA`), możliwe też 40 × 40, 60 × 60 i 100 × 100 (`ROZMIARY_MIASTA`); gotowe miasta najwyżej 60 × 60 |
| bok pola | 100 m (`CONFIG.ROZMIAR_POLA_M`) |
| obszar | 2 × 2 km = 400 ha (40 × 40: 1600 ha, 60 × 60: 3600 ha, 100 × 100: 10 000 ha). Całe miasto ma jedno tło klimatyczne i jedną pogodę, co przy 10 km jest większym uproszczeniem niż przy 2 km |
| krok czasu | 1 dzień (tura) |
| kalendarz | prawdziwe daty od `dataStartowa` (domyślnie 2026-06-01), z latami przestępnymi |

## 4. Równania

### 4.1. Tło klimatyczne

    T_tło(d) = 9,02 + 10,69 · cos(2π · (d − 197,8) / 365,25) + p(d)   [°C]

`d` — dzień roku. Sinusoida dopasowana metodą najmniejszych kwadratów do 12 norm
średniej miesięcznej temperatury powietrza 1991–2020 dla stacji
Warszawa-Okęcie (WMO 12375).

`p(d)` — poprawka (od 2026-12-20). Sama sinusoida zaniżała średnią sierpnia
o 0,9°C i zawyżała średnią czerwca o 0,4°C. `p(d)` to interpolacja liniowa
między środkami miesięcy, z wartościami [°C]:

| I | II | III | IV | V | VI | VII | VIII | IX | X | XI | XII |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0,11 | −0,25 | −0,55 | 0,53 | 0,20 | −0,56 | 0,03 | 1,31 | −0,57 | −0,55 | 0,30 | −0,03 |

Wartości dobrano iteracyjnie tak, żeby średnia tła z dni każdego miesiąca była
równa normie (błąd < 0,01°C; w roku przestępnym do 0,2°C, bo po 29 lutego
numer dnia roku przesuwa się o jeden). Najcieplejszy dzień tła wypada ok. 30 lipca.
Pozostałe przebiegi roczne (p. 4.2 i 4.6) to nadal czyste sinusoidy z maksimum
ok. 17 lipca. Zmiana parametrów `tlo.*` zmienia sinusoidę, a `p(d)` zostaje.

### 4.2. Temperatura równowagowa pola

    R_i = T_tło + a(t) + f_UHI · (M_teren,i(d) + M_mat,i(d)) + M_chm(d) + M_wiatr(d) + M_cień,i
    M_teren,i(d) = Σ_k (p_ik / 100) · M_k(d)

`p_ik` — udział [%] typu terenu `k` w polu `i` (mieszane pokrycie).
Modyfikator typu terenu zmienia się w ciągu roku:

    M_k(d) = (L_k + Z_k)/2 + A_k · cos(2π · (d − 197,8) / 365,25)
    A_k    = (L_k − Z_k)/2 / 0,899

`L_k`, `Z_k` — różnica względem LCZ D średnio w VI–VIII i XII–II (tab. 5.1).
Czynnik 0,899 to średnia cosinusa w 92-dniowej porze wokół maksimum, dzięki
czemu średnie M_k z lata i zimy są dokładnie równe `L_k` i `Z_k`.
`M_chm`, `M_wiatr` — modyfikatory pogody (jednakowe dla wszystkich pól);
`M_cień` = 0 od C2 (p. 6). `M_mat,i` — materiały dachów, nawierzchni i elewacji, p. 4.7. `f_UHI`, `M_chm(d)`, `M_wiatr(d)` i anomalia `a(t)` — p. 4.6.

### 4.3. Krok czasu: bezwładność i wymiana ciepła z sąsiadami

    T_i(n+1) = T_i(n) + (1 − b_i) · (R_i − T_i(n)) + k · Σ_j w_j · (T_j(n) − T_i(n))

- `b_i = C_i / (C_i + 2)`; `C_i = 1,2` dla wszystkich terenów lądowych
  (`b = 0,375`, jak teren podmiejski) i `2,5` dla wody (`b ≈ 0,56`),
- `k = 0,03` na dzień, `w_j` = 1 (sąsiedzi boczni) / 0,5 (narożni), łącznie 6,
- sąsiad poza siatką ma temperaturę `T_podm`.

Stabilność: `(1 − b_i) + 6k ≤ 1` — spełniona z zapasem (0,805 dla lądu).

### 4.4. Teren podmiejski (brzeg siatki, LCZ D)

    R_podm = T_tło + a(t) + M_chm(d) + M_wiatr(d)
    T_podm(n+1) = T_podm(n) + (1 − b_p) · (R_podm − T_podm(n)),   b_p = 0,375

### 4.5. Rozruch i reset

Kroki 4.3–4.4 bez upływu czasu, aż zmiana < 10⁻⁴°C (ok. 20 iteracji).

### 4.6. Pogoda (D1)

**Natężenie wyspy ciepła zależy od pogody.** Kontrast miasto–teren
podmiejski jest największy przy ciszy i bezchmurnym niebie, a zanika przy
silnym wietrze i pełnym zachmurzeniu (Oke 1998; Kłysik i Fortuniak 1999).
Modyfikatory terenu mnoży się przez

    f_UHI = (u_w / ū_w) · (c_N / c̄_N)

| | cisza | słaby | średni | silny wiatr |
|---|---|---|---|---|
| prędkość (założona) | ≈1 m/s | ≈2 m/s | ≈4 m/s | ≈7 m/s |
| u_w = U^(−1/2) | 1,00 | 0,71 | 0,50 | 0,38 |

| | małe | średnie | duże zachmurzenie |
|---|---|---|---|
| N (założone) | 0,2 | 0,5 | 0,9 |
| c_N = 1 − 0,8·N² | 0,97 | 0,80 | 0,35 |

ū_w, c̄_N — średnie ważone wagami losowania, więc średnia f_UHI przy losowej
pogodzie = 1 i średnie roczne modyfikatory LCZ (pomiary z wszystkich pogód)
się nie zmieniają. Losowe fale (niżej) wymuszają wyż, więc z nimi średnia jest
trochę większa: ok. 1,05 latem i 1,02 zimą. Zakres: 0,29 (silny wiatr, duże zachmurzenie) – 2,12
(cisza, małe zachmurzenie). Postać zależności — Oke (1998), wartości U i N
przypisane klasom pogody — **szacunek** do kalibracji (v0.4).

**Wpływ zachmurzenia i wiatru zależy od pory roku:**

    M_chm(d)   = m_chm   · cos(2π · (d − 197,8) / 365,25)
    M_wiatr(d) = m_wiatr · cos(2π · (d − 197,8) / 365,25)

`m_chm` = +2 / 0 / −2°C (małe / średnie / duże) i `m_wiatr` = +2 / +1 / −1 / −2°C
(cisza / słaby / średni / silny) to wartości letnie. Latem pogodne niebo i cisza
ogrzewają (słońce, słabe mieszanie powietrza), zimą ochładzają (wyż:
wypromieniowanie nocą i inwersja; wiatr przynosi zwykle łagodne powietrze
znad Atlantyku), wiosną i jesienią prawie nie działają. Pogodny, bezwietrzny
dzień w styczniu jest więc o 4°C zimniejszy od normy. **Szacunek.**

Średnia `m` ważona wagami losowania wynosi w obu tabelach 0: tło to norma,
czyli średnia ze wszystkich dni, i losowa pogoda nie może jej przesuwać.

**Trwałość pogody.** Dzień t z prawdopodobieństwem p = 0,6 (`POGODA.TRWALOSC`)
powtarza pogodę dnia t − 1, w przeciwnym razie zachmurzenie i wiatr są
losowane na nowo wagami z tabel. Średnio nowe losowanie co 2,5 dnia —
rząd wielkości trwania typów cyrkulacji. Pogoda dnia nadal zależy tylko od
ziarna i numeru dnia (cofnięcie do ostatniego losowania), więc scenariusze
A/B mają identyczną pogodę. **Szacunek** — do zastąpienia danymi IMGW/ERA5 (v0.2).

**Anomalia synoptyczna (masa powietrza).** Napływ ciepłych lub zimnych mas
powietrza przesuwa temperaturę całego obszaru o kilka stopni na wiele dni:

    a(t) = σ(d) · z(t),   z(t) = φ · z(t − 1) + √(1 − φ²) · ε(t),   ε ~ N(0, 1)
    σ(d) = (σ_L + σ_Z)/2 + (σ_L − σ_Z)/2 · cos(2π · (d − 197,8) / 365,25)

σ_L = 2,2°C, σ_Z = 3,8°C, φ = 0,8 (`ANOMALIA` w uhi/config.py). Anomalia działa
jednakowo na miasto i teren podmiejski (nie zmienia ΔT) i tylko przy pogodzie
losowej — pogoda ustawiona ręcznie opisuje typowy dzień (a = 0). Szum dnia
zależy tylko od ziarna i numeru dnia. **Szacunek** — wartości dobrane tak,
żeby razem z modyfikatorami pogody dać rząd wielkości obserwowanej
zmienności; do zastąpienia danymi IMGW/ERA5 (v0.2).

**Anomalie wywołane ręcznie** (zakładka „Pogoda”, pole `anomalie`
w scenariuszu i w zapisie mapy od wersji 6). Anomalia = { początek (data),
czas trwania (dni), siła (°C), pogoda (opcjonalnie) }. W dniach jej trwania
`a(t)` = suma sił aktywnych anomalii ZAMIAST losowej anomalii; pogoda
wymuszona przez anomalię (np. wyż: małe zachmurzenie i brak wiatru)
zastępuje losową, a więc wzmacnia też wyspę ciepła przez `f_UHI`. Siła fali
z wymuszoną pogodą to **całe** odchylenie od normy: w tych dniach
`M_chm` = `M_wiatr` = 0, bo ciepło wyżu jest już w sile fali. Przy anomalii bez
własnej pogody (np. ciepły okres) i przy pogodzie ustawionej ręcznie
zachmurzenie i wiatr działają jak zwykle.
Temperatury pól i terenu podmiejskiego dochodzą do nowej równowagi
z bezwładnością (ok. 4–5 dni do 90%). Gotowe wzorce (`WZORCE_ANOMALII`
w uhi/config.py): fala upałów +6°C / 7 dni / wyż, fala mrozów −9°C / 7 dni / wyż,
ciepły i chłodny okres ±3°C / 14 dni — rzędy wielkości, nie dane.

**Losowe fale upałów i mrozów (szansa na sezon).** Proces AR(1) prawie nie
daje kilkudniowych ekstremów (rzeczywisty rozkład ma cięższe ogony), więc
fale losuje się osobno: w każdym sezonie (lato VI–VIII, zima XII–II)
z prawdopodobieństwem `szansa` zdarza się jedna fala o równomiernie
losowanym początku, czasie trwania i sile (`LOSOWE_ANOMALIE` w uhi/config.py,
parametry `anomalie.<typ>.*`, pole w zakładce „Pogoda”):

| | szansa na sezon | siła | czas | pogoda |
|---|---|---|---|---|
| fala upałów (lato) | 60% | +4 … +8°C | 3–10 dni | małe zachmurzenie, brak wiatru |
| fala mrozów (zima) | 40% | −12 … −6°C | 3–10 dni | małe zachmurzenie, słaby wiatr |

W czasie fali jej siła zastępuje anomalię AR(1) oraz `M_chm` i `M_wiatr`
(całe odchylenie od normy, jak wyżej). Pierwszeństwo: anomalie
ręczne > losowe fale > AR(1); przy pogodzie ustawionej ręcznie losowych fal
nie ma. Fala zależy tylko od ziarna i roku (strumień ANOMALIE).
**Szacunek** — do zastąpienia statystyką fal z danych IMGW (v0.2).

Norma miesięczna jest średnią ze wszystkich dni, także z fal. Dlatego dni bez
losowej fali dostają w sezonie fal stałą poprawkę (`korekta_normy` w uhi/klimat.py):

    q · S + (1 − q) · c = 0   =>   c = −q · S / (1 − q)

q — średni udział dni fali w sezonie, S — średnia siła fali. Przy wartościach
domyślnych c = −0,27°C latem i +0,27°C zimą. Częstsze fale zmieniają więc
rozkład temperatur, a nie średnią sezonu; cieplejszy klimat ustawia się tłem.

Skutek (10 ziaren × 10 lat): serii ≥ 3 dni z anomalią ≥ +4°C jest
0,96 na lato (bez losowych fal 0,43), serii ≥ 3 dni ≤ −6°C — 0,91 na zimę
(0,50); dni z anomalią > +6°C latem 2,2% (0,4%), < −9°C zimą 2,7% (0,6%).

### 4.7. Materiały dachów, nawierzchni i elewacji

Każde pole ma materiał dachu, nawierzchni i elewacji (`uhi/materialy.py`).
Materiał **standardowy** jest typowy dla danego terenu i ma już swój udział
w zmierzonym modyfikatorze LCZ, więc jego dodatek wynosi dokładnie 0. Inne
materiały dodają różnicę względem standardowego:

    M_mat(d) = − Σ_k (p_k / 100) · Σ_s u_ks · [ κ(d) · g_s(d) · (α_mat − α_ks) + e_mat(d) ]

- `s` — dach, nawierzchnia albo elewacja; `u_ks` — m² tej powierzchni na m²
  terenu typu `k`: dla dachów i nawierzchni środki zakresów λB i λI z tab. 5.2,
  dla elewacji 2 · (H/W) · (1 − λB) (niżej),
- `g_s` — 1 dla dachu i nawierzchni; dla elewacji nasłonecznienie · ucieczka,
- `α_ks` — albedo typowe: dachy 0,20; nawierzchnie w zabudowie 0,12; droga
  0,08; plac 0,15; elewacje 0,30,
- `κ` — spadek średniej dobowej temperatury powietrza przy wzroście albedo
  o 1,0: **3°C latem**, **0,5°C zimą**, przebieg roczny jak M_k(d) w p. 4.2,
- `e_mat` — chłodzenie parowaniem latem (zimą 0), gdyby materiał pokrywał
  całe pole.

| Dach | albedo | e [°C] | | Nawierzchnia | albedo | e [°C] |
|---|---|---|---|---|---|---|
| ciemna papa | 0,08 | 0 | | asfalt | 0,08 | 0 |
| dachówka ceramiczna | 0,30 | 0 | | jasny beton | 0,30 | 0 |
| biały (chłodny) | 0,65 | 0 | | powłoka odbijająca | 0,45 | 0 |
| zielony | 0,20 | 0,8 | | ażurowa z trawą | 0,20 | 0,5 |

| Elewacja (z oknami) | albedo | e [°C] |
|---|---|---|
| ciemna | 0,12 | 0 |
| cegła | 0,25 | 0 |
| jasny tynk | 0,60 | 0 |
| szkło | 0,15 | 0 |
| zielona | 0,20 | 0,2 |

**Elewacje.** Ściana dostaje mniej słońca niż dach i część odbitego przez nią
światła trafia w ulicę oraz sąsiednie budynki, dlatego

    g_elewacji(d) = nasłonecznienie(d) · ucieczka

- nasłonecznienie: promieniowanie na m² ściany względem m² powierzchni
  poziomej, średnio dla wszystkich kierunków i z zacienieniem: **0,25 latem**,
  **0,5 zimą** (niskie Słońce),
- ucieczka: część odbitego światła, która wraca do nieba: **0,5**.

| teren | H/W | λB | m² ścian na m² terenu |
|---|---|---|---|
| dom jednorodzinny (LCZ 6) | 0,5 | 0,30 | 0,70 |
| zabudowa średnia (LCZ 2) | 1,4 | 0,55 | 1,26 |
| zabudowa wysoka (LCZ 4) | 1,0 | 0,30 | 1,40 |
| wieżowiec (LCZ 1) | 2,0 | 0,50 | 2,00 |
| przemysł (LCZ 8) | 0,2 | 0,40 | 0,24 |

H/W to środki zakresów klas LCZ (LCZ 1: dolna granica). Elewacje zależą od
klasy terenu, a nie od wysokości wpisanej w polu. Oba czynniki `g` to wartości
umowne, zmieniane parametrami `materialy.*`.

**Status: szacunek.** `κ` latem odpowiada rzędowi wielkości z przeglądu
Santamourisa (2014): +0,1 albedo miasta ≈ −0,3°C średniej temperatury
powietrza. Wartość zimowa wynika z ok. 6 razy mniejszego promieniowania
w Polsce zimą. Albedo to typowe wartości po kilku latach użytkowania,
a `e_mat` przyjęto umownie. Liczby trzeba sprawdzić w źródłach przed użyciem
w pracy i skalibrować (v0.4). Lista prac i porównanie
z założeniami modelu: [literatura-materialy.md](literatura-materialy.md).

Skutek w mieście mieszanym (35% zabudowy średniej, 35% domów, 5%
przemysłu, 15% parków, 10% wody; ziarno 11, pogoda losowa, start 1 czerwca
2026), zmiana **wszystkich** pól, średnia miasta w pierwszym lipcu / styczniu:

| zmiana | lipiec | styczeń |
|---|---|---|
| ciemna papa | +0,10°C | +0,01°C |
| zielone dachy | −0,22°C | 0,00°C |
| białe dachy | −0,37°C | −0,05°C |
| powłoka odbijająca na nawierzchniach | −0,45°C | −0,06°C |
| białe dachy i powłoka odbijająca | −0,81°C | −0,10°C |
| ciemne elewacje | +0,04°C | +0,01°C |
| elewacje z cegły | +0,01°C | 0,00°C |
| szklane elewacje | +0,03°C | +0,01°C |
| elewacje z jasnego tynku | −0,06°C | −0,02°C |
| zielone elewacje | −0,10°C | +0,01°C |
| białe dachy, powłoka odbijająca i jasny tynk | −0,88°C | −0,12°C |

Zielona elewacja jest ciemniejsza od typowej, więc zimą, bez parowania, wypada
minimalnie cieplej.

### 4.8. Dzień i noc

Krok czasu to nadal doba, a `T_i` to średnia dobowa. Z niej i z amplitudy
dobowej `A_i` wynika temperatura dnia (**maksimum** dobowe) i nocy (**minimum**):

    T_dzień,i = T_i + A_i / 2        T_noc,i = T_i − A_i / 2

    A_podm = m · A_tło(d) · (v_N / v̄_N) · (v_w / v̄_w)
    A_i    = max(0; A_podm + f_UHI · Σ_k (p_ik / 100) · D_k(d) + 2 · (1 − s) · f_UHI · M_mat,i(d))

- `A_tło` — średnie Tmax − średnie Tmin z norm 1991–2020 dla Warszawy
  (`DOBA` w `uhi/config.py`), między środkami miesięcy interpolacja liniowa;
  `m` = 1 (parametr do analizy wrażliwości),
- `v` — wpływ pogody: zachmurzenie małe / średnie / duże 1,25 / 1,00 / 0,65;
  cisza / słaby / średni / silny wiatr 1,15 / 1,05 / 0,95 / 0,85, dzielone przez
  średnie ważone, więc średnia amplituda przy losowej pogodzie jest równa normie,
- `D_k(d)` — zmiana amplitudy względem LCZ D (tabela), przebieg roczny jak
  `M_k(d)` w p. 4.2,
- `s` = 0,1 — część średniego skutku materiałów, która zostaje w nocy. W dzień
  skutek to 2 − s = 1,9 średniego.

| | I | II | III | IV | V | VI | VII | VIII | IX | X | XI | XII |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Tmax | 1,0 | 2,6 | 7,4 | 14,5 | 19,8 | 23,1 | 25,2 | 24,7 | 19,1 | 12,9 | 6,5 | 2,3 |
| Tmin | −4,0 | −3,3 | −0,6 | 4,0 | 8,8 | 12,4 | 14,5 | 13,8 | 9,5 | 5,0 | 1,3 | −2,5 |

ΔT w dzień i w nocy względem LCZ D = `M_k ± D_k/2` (lato / zima, °C):

| Typ | D_k | dzień | noc |
|---|---|---|---|
| zabudowa średnia, wieżowiec | −2,2 / −1,4 | 0 / 0 | +2,2 / +1,4 |
| zabudowa wysoka | −1,6 / −1,4 | 0 / 0 | +1,6 / +1,4 |
| dom jednorodzinny | −1,2 / −0,6 | 0 / 0 | +1,2 / +0,6 |
| przemysł | −0,8 / −0,6 | 0 / 0 | +0,8 / +0,6 |
| droga, plac | −0,6 / −0,3 | +0,3 / +0,15 | +0,9 / +0,45 |
| park | −0,6 / 0 | −0,3 / 0 | +0,3 / 0 |
| las | −0,6 / 0 | −0,8 / 0 | −0,2 / 0 |
| woda | −3,0 / −0,5 | −2,5 / +0,25 | +0,5 / +0,75 |

**Status: szacunek**, poza normami Tmax i Tmin. Uzasadnienie:

- zabudowa: w Szegedzie maksima dobowe nie dają wyraźnej kolejności klas,
  a minima dają (Skarbit, streszczenie rozprawy, Uniwersytet w Szegedzie).
  Przyjęto więc cały kontrast w nocy, czyli `D_k = −2 · M_k`. Liczb Tmax i Tmin dla
  poszczególnych klas nie sprawdzono w źródle,
- woda: ok. 2,5 K chłodniej w dzień (Völker i in. 2013), las: ok. 0,8°C
  (Knight i in. 2021),
- pogoda: chmury razem z wilgotnością gleby i opadem zmniejszają amplitudę
  o 25–50% (Dai i in. 1999); duże zachmurzenie w modelu — o 48%,
- albedo: κ w dzień 5,7°C, czyli −0,57°C na +0,1 (0,2–0,6°C, Krayenhoff
  i in. 2021).

Kontrola: przy ciszy i małym zachmurzeniu 15 lipca zabudowa średnia jest w nocy
o ok. 3,5°C cieplejsza od terenu podmiejskiego, a w dzień ma ΔT ok. −0,2°C
(Szeged w takich warunkach: ponad 3,5°C).

**Ograniczenia.** Amplituda nie ma bezwładności ani wymiany z sąsiadami, więc po
edycji lub zmianie pogody dzień i noc zmieniają się od razu, a średnia dobowa
stopniowo. Ciepło z dnia nie przechodzi wprost do nocy: nocne oddawanie ciepła
jest wpisane w `D_k`, a nie liczone. Średnia z Tmax i Tmin różni się od średniej
dobowej o maks. 0,35°C (normy miesięczne). Do zastąpienia krokiem godzinowym (v0.3).

**Wskaźniki:** pola z dniem upalnym (Tmax ≥ 30°C) i z nocą tropikalną
(Tmin ≥ 20°C). „Przegrzane pola” nadal liczą się ze średniej dobowej.
Zakładka „Wykresy” pokazuje przebieg średniej dobowej, dnia albo nocy
(`historia_miasta`; mapy zapisane wcześniej mają w historii tylko średnią dobową).

## 5. Pokrycie terenu i klasy LCZ (C1–C2)

### 5.1. Przypisanie typów terenu i modyfikatory

Wartości: różnica średniej dobowej temperatury powietrza względem LCZ D [°C].

| Typ w symulatorze | LCZ | lato (VI–VIII) | zima (XII–II) | status | źródło |
|---|---|---|---|---|---|
| Zabudowa średnia | 2 | +1,1 | +0,7 | pomiar | Skarbit i in. 2017 |
| Dom jednorodzinny | 6 | +0,6 | +0,3 | pomiar | Skarbit i in. 2017 |
| Obszar przemysłowy | 8 | +0,4 | +0,3 | pomiar | Skarbit i in. 2017 |
| Wieżowiec | 1 | +1,1 | +0,7 | szacunek | jak LCZ 2; LCZ 1–2 najcieplejsze (Stewart i Oke 2012) |
| Zabudowa wysoka | 4 | +0,8 | +0,7 | szacunek | jak LCZ 5 (podobny udział zieleni), Skarbit i in. 2017 |
| Droga | E | +0,6 | +0,3 | szacunek | brak pomiarów dla LCZ E; jak LCZ 6 |
| Plac miejski | E | +0,6 | +0,3 | szacunek | jak droga |
| Park | B | 0 | 0 | szacunek | klasa naturalna jak LCZ D; park ok. 0,94°C chłodniejszy od zabudowy w dzień (Bowler i in. 2010) — wynika z różnicy |
| Las | A | −0,5 | 0 | szacunek | pod drzewami ok. 0,8°C chłodniej w dzień, nocą cieplej (Knight i in. 2021) |
| Łąka | D | 0 | 0 | definicja | klasa odniesienia; od parku różni się w modelu tylko domyślnym pokryciem (park ma 10% drogi) |
| Woda | G | −1,0 | +0,5 | szacunek | ok. 2,5 K chłodniej w ciepłych miesiącach w dzień (Völker i in. 2013); nocą i jesienią woda ogrzewa (Theeuwes i in. 2013) |
| teren podmiejski (brzeg) | D | 0 | 0 | definicja | punkt odniesienia |

Pomiary Skarbit i in. (2017): sieć 20 stacji w Szegedzie (Węgry), VI 2014 –
V 2015, czujniki na wysokości 4 m. Szeged leży w tej samej strefie klimatu
umiarkowanego kontynentalnego co Warszawa; transfer wartości na Warszawę jest
założeniem do sprawdzenia w v0.4.

**Uwaga o polach mieszanych.** Wartości LCZ dotyczą całych dzielnic (z ulicami
i zielenią). Pole z szablonu, np. 70% zabudowy średniej + 20% drogi + 10% parku,
dostaje latem 0,7·1,1 + 0,2·0,6 + 0,1·0 = 0,89°C, czyli nieco mniej niż
zmierzone 1,1°C dla LCZ 2. Do korekty przy kalibracji.

**Droga nie jest osobnym typem pola.** Pole ma 100 m, a ulica zwykle 10–30 m,
więc droga występuje tylko jako część pokrycia (`tylkoPokrycie` w
`uhi/teren.py`). W gotowych miastach główna ulica zajmuje 20% pola, przez które
biegnie (`SZEROKOSC_ULICY` w `uhi/miasta.py`, ok. 20 m, założenie); reszta pola ma
zwykłe pokrycie swojego typu. Pole z przewagą drogi (duży parking, węzeł) może
pochodzić z QGIS, ze starszego zapisu albo z ręcznie wpisanego pokrycia.

### 5.2. Parametry klas LCZ (Stewart i Oke 2012)

Do opisu i do klasyfikacji pól z danych GIS w v0.2 (`KLASY_LCZ` w `uhi/teren.py`).

| LCZ | nazwa | λB [%] | λI [%] | λV [%] | H [m] | SVF |
|---|---|---|---|---|---|---|
| 1 | zwarta zabudowa wysoka | 40–60 | 40–60 | <10 | >25 | 0,2–0,4 |
| 2 | zwarta zabudowa średnia | 40–70 | 30–50 | <20 | 10–25 | 0,3–0,6 |
| 4 | otwarta zabudowa wysoka | 20–40 | 30–40 | 30–40 | >25 | 0,5–0,7 |
| 6 | otwarta zabudowa niska | 20–40 | 20–50 | 30–60 | 3–10 | 0,6–0,9 |
| 8 | duże budynki niskie | 30–50 | 40–50 | <20 | 3–10 | >0,7 |
| A | gęste drzewa | <10 | <10 | >90 | 3–30 | <0,4 |
| B | rozproszone drzewa | <10 | <10 | >90 | 3–15 | 0,5–0,8 |
| D | niska roślinność | <10 | <10 | >90 | <1 | >0,9 |
| E | skała / utwardzone | <10 | >90 | <10 | <0,25 | >0,9 |
| G | woda | <10 | <10 | >90 | — | >0,9 |

λB, λI, λV — udział powierzchni zabudowanej, nieprzepuszczalnej
i przepuszczalnej; H — wysokość elementów szorstkości; SVF — wskaźnik widoku
nieba. Zakresy wysokości budynków w symulatorze dopasowano do H: dom 3–10 m,
zabudowa średnia 10–25 m, przemysł 5–15 m (LCZ 10: 5–15 m).

## 6. Parametry i ich status

| Parametr | Wartość | Status | Do zastąpienia / weryfikacji |
|---|---|---|---|
| tło klimatyczne | 9,02 / 10,69 / 197,8 + poprawka miesięczna (p. 4.1) | **dane** (normy 1991–2020) | wybór miasta w generatorze (v0.2) |
| modyfikatory terenu | tab. 5.1 | **pomiar** (3 klasy) / szacunek z literatury (7 klas) | kalibracja (v0.4) |
| materiały dachów, nawierzchni i elewacji | κ 3 / 0,5°C; albedo, parowanie i geometria ścian w p. 4.7 | szacunek | źródła i kalibracja (v0.4), bilans energii (v0.3) |
| bezwładność `C` | 1,2 ląd, 2,5 woda | umowna; jednakowa dla lądu z braku danych o różnicach | kalibracja (v0.4) |
| wymiana z sąsiadami `k` | 0,03 / dzień | umowna, ograniczona stabilnością | kalibracja (v0.4) |
| modyfikatory pogody | zachmurzenie ±2, wiatr −2…+2°C (latem; zimą znak przeciwny), średnia 0 | umowne; jednakowe dla pól | dane pogodowe z pliku (v0.2) |
| natężenie UHI od pogody | f_UHI 0,29–2,12 (p. 4.6) | postać z literatury (Oke 1998), wartości szacunkowe | kalibracja (v0.4), cykl dobowy (v0.3) |
| trwałość pogody | 0,6 | szacunek | statystyka typów cyrkulacji / ERA5 (v0.2) |
| anomalia synoptyczna | σ 2,2 (lato) / 3,8°C (zima), φ = 0,8 | szacunek | dane IMGW / ERA5 (v0.2) |
| losowe fale (szansa na sezon) | upały 60%, mrozy 40%; siła i czas jak w p. 4.6 | szacunek | statystyka fal IMGW (v0.2) |
| kara za cień | 0 (było −1°C) | wyłączona: wartości LCZ już zawierają zacienienie ulic, a −1°C na ok. 20% pól przewyższało różnice między klasami | położenie Słońca (v0.3) |
| amplituda dobowa tła | normy Tmax i Tmin (p. 4.8) | **dane** (normy 1991–2020) | wybór miasta (v0.2) |
| amplituda terenów, pogody i materiałów | p. 4.8 | szacunek | pomiary Tmax/Tmin dla LCZ, kalibracja (v0.4) |
| próg przegrzania | 30°C | umowny, nieaktualny dla średniej dobowej | decyzja otwarta |

Wartości z tabeli są domyślne. Każdą z nich (i wysokości typów terenu) można
zmienić bez edycji kodu: zakładką „Parametry” w symulatorze albo polem
`parametry` w scenariuszu (`uhi/parametry.py`, `scenariusze/README.md`).
Model z takimi zmianami jest wariantem do analizy wrażliwości, nie modelem
opisanym w tym dokumencie; lista zmian zapisuje się w pliku mapy (wersja 5),
w panelu eksperckim i w `metadane.json`.

Zakładka „Panel ekspercki” pokazuje też wielkości z rozdz. 4 w bieżącej turze:
składniki `R_i` i wymiany z sąsiadami (średnio w mieście albo w wybranym polu),
`f_UHI`, `T_podm` i `R_podm`, bezwładność `b` oraz odległość pól od temperatury
docelowej (`Model.stan_modelu()` w `uhi/model.py`).

## 7. Weryfikacja

Automatyczne testy (`python -m unittest discover tests/python`), m.in.:
powtarzalność, niezależność od liczby kliknięć, zgodność tła z normami,
kalendarz, stabilność, brak artefaktu krawędzi, zasada maksimum, zapis,
**średnia temperatura sezonu z losową pogodą i falami równa normie, średnie sezonowe modyfikatorów równe danym, kolejność klas zgodna
z pomiarami, intensywność UHI w zakresie 0–1,5°C i większa latem**.

Rok symulacji, to samo losowe miasto (ziarno 836822064), ΔT względem terenu
podmiejskiego:

| | przed C2 (umowne) | po C2 (LCZ) |
|---|---|---|
| średnie ΔT miasta (lipiec / styczeń) | +1,40 / +1,41°C | +0,30 / +0,32°C |
| rozstęp ΔT na mapie (lipiec / styczeń) | 10,1 / 10,1°C | 1,8 / 0,8°C |
| woda (lipiec / styczeń) | −3,5 / −3,5°C | −0,7 / **+0,5°C** |

Dla porównania: w Szegedzie roczna różnica dla LCZ 2–9 wynosiła +0,3…+0,9°C
(średnia dobowa), nocą do ok. 3°C i więcej (Skarbit i in. 2017).

Po D1 (pogoda), 3 lata symulacji, to samo ziarno:

| | przed D1 | D1 bez anomalii | D1 z anomalią |
|---|---|---|---|
| średnie ΔT miasta (lipiec / styczeń) | +0,31 / +0,33°C | +0,24 / +0,32°C | +0,24 / +0,32°C |
| zakres dobowego ΔT miasta w lipcu | 0,20 – 0,41°C | 0,09 – 0,48°C | 0,06 – 0,48°C |
| autokorelacja anomalii temperatury dzień–dzień | 0,37 | 0,82 | 0,87 |
| odch. std. anomalii temperatury (lipiec / styczeń) | 1,40 / 1,44°C | 1,70 / 2,04°C | **2,44 / 3,42°C** |
| odch. std. zmiany z dnia na dzień | 1,64°C | 1,00°C | 1,60°C |

Rzeczywiste anomalie średniej dobowej temperatury w Polsce mają autokorelację
ok. 0,8 i odchylenie standardowe ok. 3–5°C (większe zimą). Trzy lata to mała
próba; test na 10 latach potwierdza zadane σ i φ (tests/python/test_klimat.py).

Po korekcie pogody i fal (2026-12-19), teren podmiejski względem normy,
20 ziaren × 10 lat:

| | przed korektą | po korekcie |
|---|---|---|
| średnie odchylenie od normy (rok) | +0,29°C | +0,01°C |
| średnie odchylenie od normy (lato / zima) | +0,62 / −0,08°C | −0,04 / −0,03°C |
| odchylenie w czasie losowych fal upałów (średnia siła +5,9°C) | +9,7°C | +5,9°C |
| odchylenie w czasie losowych fal mrozów (średnia siła −9,0°C) | −9,9°C | −9,0°C |
| pogodny, bezwietrzny dzień 15 stycznia | 0,0°C | −4,0°C |

Korekta prawie nie zmienia ΔT (przesuwa miasto i teren podmiejski tak samo).
Miasto z ziarna 836822064 ma dziś ΔT +0,18 / +0,30°C (lipiec / styczeń):
mniej latem niż w tabeli D1, bo w losowaniu pól jest już łąka.

## 8. Znane ograniczenia

1. Brak kroku godzinowego — dzień i noc wynikają ze średniej dobowej
   i szacowanej amplitudy (p. 4.8), a nie z bilansu ciepła (v0.3).
2. Zależność UHI od pogody (p. 4.6) ma postać z literatury, ale wartości są
   szacunkowe i dotyczą średniej dobowej; kierunek wiatru i adwekcja — v0.3.
3. Siedem z dziesięciu modyfikatorów to szacunki z literatury; trzy pochodzą
   z pomiarów w innym mieście (Szeged) — kalibracja na danych z Warszawy (v0.4).
4. Pogoda ma pamięć i anomalie mas powietrza (p. 4.6), ale jest losowa,
   a jej parametry są szacunkowe; rzeczywiste fale upałów i mrozów — dane
   IMGW/ERA5 (v0.2).
5. Obszar nie jest jeszcze rzeczywistym fragmentem miasta — v0.2.
6. LST nie jest jeszcze liczona — v0.4.
7. Materiały (p. 4.7) działają tylko przez albedo i parowanie. Magazynowanie
   ciepła w masywnych materiałach i jego nocne oddawanie wymaga kroku
   godzinowego (v0.3). Efekt jasnych nawierzchni w gęstej zabudowie jest
   prawdopodobnie zawyżony: model nie uwzględnia zacienienia ulic ani
   pochłaniania odbitego światła przez ściany. Szklane elewacje są
   uproszczone: model nie liczy ciepła oddawanego przez klimatyzację.

## Bibliografia

- Bowler D.E., Buyung-Ali L., Knight T.M., Pullin A.S. (2010). Urban greening to cool towns and cities: A systematic review of the empirical evidence. *Landscape and Urban Planning* 97(3), 147–155.
- Dai A., Trenberth K.E., Karl T.R. (1999). Effects of Clouds, Soil Moisture, Precipitation, and Water Vapor on Diurnal Temperature Range. *Journal of Climate* 12(8), 2451–2473.
- Demuzere M., Bechtel B., Middel A., Mills G. (2019). Mapping Europe into local climate zones. *PLoS ONE* 14(4), e0214474. doi:10.1371/journal.pone.0214474
- Geletič J., Lehnert M., Dobrovolný P. (2016). Land Surface Temperature Differences within Local Climate Zones, Based on Two Central European Cities. *Remote Sensing* 8, 788. doi:10.3390/rs8100788
- Krayenhoff E.S., Broadbent A.M., Zhao L. i in. (2021). Cooling hot cities: a systematic and critical review of the numerical modelling literature. *Environmental Research Letters* 16(5), 053007. doi:10.1088/1748-9326/abdcf1
- Kłysik K., Fortuniak K. (1999). Temporal and spatial characteristics of the urban heat island of Łódź, Poland. *Atmospheric Environment* 33(24–25), 3885–3895.
- Knight T., Price S., Bowler D. i in. (2021). How effective is 'greening' of urban areas in reducing human exposure to ground-level ozone concentrations, UV exposure and the 'urban heat island effect'? An updated systematic review. *Environmental Evidence* 10, 12. doi:10.1186/s13750-021-00226-y
- Oke T.R. (1998). An algorithmic scheme to estimate hourly heat island magnitude. *2nd Urban Environment Symposium*, Albuquerque, AMS, 80–83.
- Santamouris M. (2014). Cooling the cities – A review of reflective and green roof mitigation technologies to fight heat island and improve comfort in urban environments. *Solar Energy* 103, 682–703. doi:10.1016/j.solener.2012.07.003
- Skarbit N., Stewart I.D., Unger J., Gál T. (2017). Employing an urban meteorological network to monitor air temperature conditions in the 'local climate zones' of Szeged, Hungary. *International Journal of Climatology* 37(S1), 582–596. doi:10.1002/joc.5023
- Skarbit N. Streszczenie rozprawy doktorskiej, Uniwersytet w Szegedzie: https://doktori.bibl.u-szeged.hu/id/eprint/9746/
- Stewart I.D., Oke T.R. (2012). Local Climate Zones for urban temperature studies. *Bulletin of the American Meteorological Society* 93(12), 1879–1900.
- Theeuwes N.E., Solcerová A., Steeneveld G.J. (2013). Modeling the influence of open water surfaces on the summertime temperature and thermal comfort in the city. *Journal of Geophysical Research: Atmospheres* 118, 8881–8896. doi:10.1002/jgrd.50704
- Völker S., Baumeister H., Claßen T., Hornberg C., Kistemann T. (2013). Evidence for the temperature-mitigating capacity of urban blue space – a health geographic perspective. *Erdkunde* 67(4), 355–371. doi:10.3112/erdkunde.2013.04.05
- Normy Tmax i Tmin 1991–2020, stacja 12375 Warszawa, za WetterKontor: https://www.wetterkontor.de/de/klima/klima2.asp?land=PL&stat=12375
- Normy klimatyczne WMO 1991–2020, stacja 12375 Warszawa-Okęcie (dane IMGW-PIB, za JMA ClimatView).
