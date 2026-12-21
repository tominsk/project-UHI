# Wersja w Pythonie

Pakiet `uhi` to cały model symulatora. Używa go mapa w przeglądarce, serie
symulacji i własne skrypty.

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

## Mapa w przeglądarce

```
python -m uhi
```

albo plik `uruchom.bat` w Windows. Opcje: `--port NUMER` (domyślnie pierwszy wolny
od 8765), `--bez-przegladarki`. Każda karta przeglądarki ma osobne miasto; program
pamięta 50 ostatnio używanych kart.

## Serie symulacji

```
python -m uhi scenariusze/przyklad-A-bez-parku.json scenariusze/przyklad-B-park.json
```

Opis scenariuszy i plików wyników: `scenariusze/README.md`. Wyniki trafiają do `wyniki/<nazwa>/`; inny
folder podaje się opcją `--wyniki FOLDER`.

Porównanie scenariuszy dzielnica po dzielnicy (pierwszy folder to odniesienie):

```
python -m uhi.porownaj wyniki/dzielnice-0-odniesienie wyniki/dzielnice-1-zielone-srodmiescie
```

## Własny skrypt

```python
from uhi import BladModelu, Model

m = Model()
m.nowa_symulacja({"block": 70, "park": 30}, ziarno=7)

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
| edycja pól | `zmien_teren`, `zastosuj_pokrycie`, `zmien_materialy`, `zmien_wysokosc`, `wklej_pole`, `cofnij`, `ponow` |
| dzielnice | `utworz_dzielnice`, `przypisz_dzielnice`, `usun_dzielnice` |
| pogoda i fale | `ustaw_klimat`, `odblokuj_klimat`, `dodaj_anomalie`, `usun_anomalie` |
| parametry | `zastosuj_parametry({"teren.block.lato": 1.3})`, potem `resetuj_do_tury_zero()` |
| wyniki | `statystyki`, `statystyki_dzielnic`, `stan_modelu()`, `historia_miasta`, `historia_pol.pole(i)`, `miasto[i].temperatura` (średnia dobowa), `.temperatura_dnia`, `.temperatura_nocy` |

## Pliki

| Plik | Zawartość |
|---|---|
| `config.py`, `teren.py`, `materialy.py`, `miasta.py` | liczby modelu, typy terenu, materiały, gotowe miasta |
| `model.py` | klasa `Model`: temperatury, upływ czasu, statystyki |
| `klimat.py`, `losowanie.py`, `liczby.py` | kalendarz, pogoda i anomalie; losowanie z ziarnem; zaokrąglanie |
| `edycje.py`, `parametry.py` | edycja pól i dzielnic, cofanie; zmiana parametrów |
| `zapis.py`, `importer.py`, `drogi.py` | plik mapy (z opisem wersji formatu), siatka z QGIS, drogi na planszę |
| `serie.py` | serie symulacji ze scenariuszy |
| `porownaj.py` | porównanie wyników serii dzielnica po dzielnicy |
| `arkusz.py` | zapis pliku Excela (.xlsx) bez dodatkowych bibliotek |
| `aplikacja.py` | operacje wywoływane ze strony i stan wysyłany do narysowania |
| `serwer.py` | lokalny serwer HTTP, dostępny tylko z tego komputera |

Nowy przycisk na stronie: operacja w `aplikacja.py` (`OPERACJE`) i wywołanie
`await zapytaj("nazwaOperacji", { ... })` w `javaScript/`.

## Testy

```
python -m unittest discover tests/python
```

`test_wzorce.py` porównuje model z zapisanymi wynikami 20 przypadków
(`tests/python/wzorce/wyniki.json`). Po celowej zmianie modelu przelicz je:

```
python tests/python/operacje.py
```
