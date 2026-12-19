# Porównanie scenariuszy w dzielnicach

Cztery scenariusze na gotowym „Mieście przemysłowym” (schematyczny plan, nie
prawdziwe miasto). W każdym zmienia się jedna dzielnica, a ziarna i pogoda
są te same, więc różnica wyników to sam efekt zmiany.

| Plik | Co się zmienia |
|---|---|
| `0-odniesienie.json` | nic |
| `1-zielone-srodmiescie.json` | Śródmieście: place na skwery, zielone podwórka i drzewa w zabudowie |
| `2-park-poprzemyslowy.json` | Strefa Północna: część hal na park ze stawem |
| `3-zageszczenie.json` | Osiedle Południowe: domy na bloki |

```
python -m uhi scenariusze/dzielnice/0-odniesienie.json scenariusze/dzielnice/1-zielone-srodmiescie.json scenariusze/dzielnice/2-park-poprzemyslowy.json scenariusze/dzielnice/3-zageszczenie.json
python -m uhi.porownaj wyniki/dzielnice-0-odniesienie wyniki/dzielnice-1-zielone-srodmiescie wyniki/dzielnice-2-park-poprzemyslowy wyniki/dzielnice-3-zageszczenie
```

## Wynik (2026-12-17)

ΔT = dzielnica − teren podmiejski, średnia z tur 0–30 (od 1 lipca, z falą
upałów 8–14 lipca) i 5 ziaren, °C. W nawiasie zakres w ziarnach.

| Zmieniona dzielnica | ΔT odniesienia | Scenariusz | Zmiana ΔT |
|---|---|---|---|
| Śródmieście | +1,09 | 1 | −0,18 (−0,20 … −0,17) |
| Strefa Północna | +0,72 | 2 | −0,22 (−0,26 … −0,20) |
| Osiedle Południowe | +0,78 | 3 | +0,25 (+0,23 … +0,28) |

- W pozostałych dzielnicach zmiana nie przekracza 0,005°C. Wynika to z małej
  wymiany ciepła między polami (`wymiana.dyfuzja`, wartość umowna do kalibracji),
  więc nie jest dowodem, że parki nie chłodzą sąsiedztwa.
- Zakres w ziarnach pokazuje tylko wpływ pogody, nie niepewność modelu.
- Nie porównuj % zieleni w scenariuszu 3: pole domów nie ma w modelu osobno
  wpisanych ogrodów, a pole bloków ma 10% parku.
