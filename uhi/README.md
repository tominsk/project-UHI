# Wersja w Pythonie

Pakiet `uhi` to model symulatora (ten sam co w `javaScript/`) bez interfejsu:
do serii symulacji, analizy wyników i własnych skryptów. Strona w przeglądarce
działa dalej na wersji JS i nie zależy od tego folderu.

Opis modelu i źródła parametrów: `docs/model.md`.

## Czego potrzeba

Python 3.9 lub nowszy, bez dodatkowych bibliotek. Sprawdzone na Pythonie 3.12.

- Instalacja: https://www.python.org/downloads/ (przy instalacji zaznacz
  „Add python.exe to PATH”).
- Bez instalacji: QGIS ma własnego Pythona. W poleceniach poniżej zamiast
  `python` wpisz wtedy (numer wersji QGIS może być inny):

```
& "C:\Program Files\QGIS 4.2.3\apps\Python312\python.exe"
```

Polecenia uruchamia się w głównym folderze projektu.

## Serie symulacji

```
python -m uhi scenariusze/przyklad-A-bez-parku.json scenariusze/przyklad-B-park.json
```

Scenariusze i pliki wyników są takie same jak w `node narzedzia/uruchom.js`
(opis: `scenariusze/README.md`). Wyniki trafiają do `wyniki/<nazwa>/`; inny
folder podaje się opcją `--wyniki FOLDER`.

## Własny skrypt

```python
from uhi import BladModelu, Model

m = Model()
m.nowa_symulacja({"block": 50, "road": 30, "park": 20}, ziarno=7)

m.zmien_teren([189, 190, 209, 210], "park")             # numery pól 0–399
m.zmien_materialy(range(400), {"dach": "coolRoof"})     # pola bez dachów są pomijane
m.resetuj_do_tury_zero()                                # stan ustalony po zmianach

for _ in range(30):
    m.nastepna_tura()
    print(m.kalendarz().data, round(m.statystyki["delta_srednia"], 2))

m.zapisz("mapa.json")                                   # da się otworzyć w przeglądarce

try:
    m.zmien_teren([5], "zoo")
except BladModelu as e:
    print(e)                                            # błędna operacja niczego nie zmienia
```

| Co | Metoda |
|---|---|
| nowe miasto | `nowa_symulacja(udzialy, ziarno)`, `wczytaj_gotowe_miasto(id)`, `importuj_z_qgis(tekst, nazwa_pliku)`, `wczytaj(plik)` |
| czas | `nastepna_tura()`, `zmien_pore_roku()`, `resetuj_do_tury_zero()` |
| edycja pól | `zmien_teren`, `zastosuj_pokrycie`, `zmien_materialy`, `cofnij`, `ponow` |
| dzielnice | `utworz_dzielnice`, `przypisz_dzielnice`, `usun_dzielnice` |
| pogoda i fale | `ustaw_klimat`, `odblokuj_klimat`, `dodaj_anomalie`, `usun_anomalie` |
| parametry | `zastosuj_parametry({"teren.block.lato": 1.3})`, potem `resetuj_do_tury_zero()` |
| wyniki | `statystyki`, `statystyki_dzielnic`, `historia_miasta`, `miasto[i].temperatura` |

## Pliki

| Plik | Odpowiednik w `javaScript/` |
|---|---|
| `config.py`, `teren.py`, `materialy.py`, `miasta.py` | `config.js`, `terrain.js`, `materialy.js`, `miasta.js` |
| `klimat.py` | `anomalie.js` oraz kalendarz i pogoda z `simulation.js` |
| `model.py`, `edycje.py` | `simulation.js` |
| `parametry.py`, `zapis.py`, `importer.py` | `parametry.js`, `storage.js`, `import.js` |
| `serie.py` | `narzedzia/uruchom.js` |

## Testy i zgodność z wersją JS

```
python -m unittest discover tests/python
```

`tests/python/test_zgodnosc_js.py` porównuje model z wynikami policzonymi przez
wersję JS (`tests/python/wzorce/wyniki.json`). Model istnieje teraz w dwóch
wersjach, więc każdą zmianę trzeba wprowadzić w obu:

1. zmień `javaScript/` i `uhi/`,
2. przelicz wzorce: `node narzedzia/wzorce.js`,
3. uruchom testy w Pythonie — pokażą, czy obie wersje nadal liczą to samo.

Jedyna celowa różnica: scenariusz z mapą w starym formacie (bez zapisanego
ziarna) używa w Pythonie ziarna scenariusza. Wersja JS losuje wtedy ziarno przy
wczytywaniu, więc kolejne uruchomienia minimalnie się różnią.
