# Poglądowe dzielnice

Fikcyjne, ale typowe miasto 20 × 20 pól (2 × 2 km) z sześcioma dzielnicami
o wyraźnie różnym charakterze. Służy do **pokazania różnic między
scenariuszami**: ta sama pogoda, to samo miasto, zmienia się tylko jedna
dzielnica — widać, o ile zmienia się ona sama i jej sąsiedzi.

Miasto nie odpowiada żadnemu rzeczywistemu miejscu. Do pracy badawczej
służy obszar z QGIS (v0.2); ta mapa jest do prezentacji i sprawdzania
modelu.

## Mapa

```
      kolumny 0 ........................ 19
 0  b b b b b b b R D D D D D D D D D D D D   ┐
 1  b Z b b Z b b R D D D D D D D D D D D D   │ Osiedle bloków (kol. 0–7)
 2  b b b b b b b R D D D D Z Z D D D D D D   │ Osiedle domów  (kol. 8–19)
 3  b Z b b b Z b R D D D D Z Z D D D D D D   │
 4  b b b b b b b R D D D D D D D D D D D D   │
 5  R R R R R R R R R R R R R R R R R R R R   ┘
 6  Z Z L L Z R B B B B B B B B R I I I I I   ┐
 7  Z L L L Z R B B H H B B B B R I I I I I   │ Park miejski (kol. 0–4)
 8  Z L W L Z R B P S S P B B B R I I I I I   │ Śródmieście  (kol. 5–13)
 9  Z L L L Z R R R S S H R R R R I I R I I   │ Strefa przemysłowa (kol. 14–19,
10  Z Z L Z Z R B P H H P B B B R I I I I I   │   wiersze 6–14)
11  Z Z Z Z Z R B B B B B B B B R I I I I I   │
12  Z Z Z Z Z R B B P B B B B B R I I I I I   ┘
13  D D D D D R B B B B B B B B R I I I I I   ┐
14  D D b b b R b b b b D D D D R I I I I I   │ Nadrzecze (reszta: zabudowa nad
15  Z Z Z Z Z Z Z Z Z Z Z Z Z Z R R I I I I   │   rzeką, bulwary, rzeka, las)
16  W W W W W W W W W W W W W W W W W W W W   │
17  W W W W W W W W W W W W W W W W W W W W   │
18  L L L Z Z Z L L L L Z Z Z L L L L L L L   │
19  L L L L L L L L L L L L L L L L L L L L   ┘
```

| Litera | Pole | Pokrycie (% pola) |
|---|---|---|
| S | wieżowce z placami | wieżowiec 70, plac 20, droga 10 |
| H | biurowce wysokie | wysokościowiec 70, plac 20, droga 10 |
| B | kamienice, zwarta zabudowa | zabudowa średnia 80, droga 15, plac 5 |
| b | bloki z zielenią osiedlową | zabudowa średnia 55, park 35, droga 10 |
| D | domy z ogrodami | dom 55, park 40, droga 5 |
| I | hale i place przemysłowe | przemysł 75, droga 20, park 5 |
| R | ulica | droga 80, park (drzewa) 20 |
| P | plac miejski | plac 90, park 10 |
| Z / L / W | park / las / woda | 100 |

Mapę tworzy `narzedzia/dzielnice-pogladowe.js` z dwóch „map znaków”
(teren i dzielnice). Zmiana miasta = zmiana liter w skrypcie, potem:

```
node narzedzia/dzielnice-pogladowe.js
```

`mapa.json` można też otworzyć w symulatorze przyciskiem **Wczytaj** —
dzielnice są widoczne w zakładce dzielnic, a edycje z tabeli niżej da się
wykonać ręcznie.

## Scenariusze

| Plik | Co się zmienia |
|---|---|
| `0-stan-obecny.json` | nic — wariant odniesienia |
| `1-zielone-srodmiescie.json` | Śródmieście: place → skwery, kwartały kamienic z zielonymi podwórkami (zieleń 5% → 25%) |
| `2-park-poprzemyslowy.json` | południowa część Strefy przemysłowej → park ze stawem |
| `3-zageszczenie.json` | Osiedle domów: domy z ogrodami → bloki (zieleń 40% → 17%) |

Wszystkie: lipiec 2026 (30 dni), te same ziarna 1–5, pogoda losowa — więc
każdy wariant ma dokładnie tę samą pogodę co odniesienie.

```
node narzedzia/uruchom.js scenariusze/dzielnice-pogladowe/0-stan-obecny.json scenariusze/dzielnice-pogladowe/1-zielone-srodmiescie.json scenariusze/dzielnice-pogladowe/2-park-poprzemyslowy.json scenariusze/dzielnice-pogladowe/3-zageszczenie.json
node narzedzia/porownaj.js wyniki/dzielnice-0-stan-obecny wyniki/dzielnice-1-zielone-srodmiescie wyniki/dzielnice-2-park-poprzemyslowy wyniki/dzielnice-3-zageszczenie
```

`porownaj.js` wypisuje dla każdego wariantu i dzielnicy średnie ΔT
(dzielnica − teren podmiejski) i jego zmianę względem odniesienia,
liczoną w parach ziarno–tura, oraz zapisuje `wyniki/porownanie.csv`.

### Przykładowy wynik (commit modelu z 2026-12-09)

Średnia zmiana ΔT w lipcu, °C (w nawiasie zakres w 5 ziarnach):

| Dzielnica | ΔT odniesienia | 1 zielone śródmieście | 2 park poprzemysłowy | 3 zagęszczenie |
|---|---|---|---|---|
| Śródmieście | +0,99 | **−0,21** (−0,23 … −0,18) | 0,00 | 0,00 |
| Osiedle bloków | +0,65 | 0,00 | 0,00 | +0,01 |
| Osiedle domów | +0,43 | 0,00 | 0,00 | **+0,50** (+0,43 … +0,56) |
| Strefa przemysłowa | +0,52 | 0,00 | **−0,32** (−0,39 … −0,27) | 0,00 |
| Park miejski | −0,20 | 0,00 | 0,00 | 0,00 |
| Nadrzecze | −0,35 | 0,00 | 0,00 | 0,00 |

Wnioski poglądowe: efekt zmiany zostaje prawie wyłącznie w dzielnicy, która
się zmieniła; wpływ na sąsiadów to tysięczne części stopnia. To skutek
małego współczynnika wymiany ciepła (`wymiana.dyfuzja` = 0,03, wartość
umowna do kalibracji w v0.4) i średniej dobowej jako zmiennej — warto to
powiedzieć wprost przy prezentacji. Wrażliwość można pokazać, dopisując
do scenariuszy np. `"parametry": { "wymiana.dyfuzja": 0.06 }`.
