"""Porównanie scenariuszy dzielnica po dzielnicy.

    python -m uhi.porownaj wyniki/<odniesienie> wyniki/<wariant> [kolejny ...]

Czyta dzielnice.csv (serie.py) z każdego folderu; pierwszy to odniesienie.
Zmiana ΔT jest liczona w parach: to samo ziarno i ta sama tura, czyli ta sama
pogoda — zostaje sam efekt edycji. Tabela trafia na ekran, a liczby do
porownanie.csv obok folderu odniesienia (zwykle wyniki/porownanie.csv).
"""

import argparse
import csv
import sys
from pathlib import Path

from .serie import do_csv


class BladPorownania(Exception):
    pass


def wczytaj_wariant(folder):
    """Zwraca (nazwa, wiersze); wiersze = {(ziarno, tura, id dzielnicy): wiersz}."""
    folder = Path(folder).resolve()
    plik = folder / "dzielnice.csv"

    try:
        tekst = plik.read_text(encoding="utf-8")
    except OSError as e:
        raise BladPorownania(f"nie można odczytać {plik}; scenariusz musi mieć miasto z dzielnicami ({e})") from e

    # formatPl: separator ";" i przecinek dziesiętny
    format_pl = ";" in tekst.split("\n", 1)[0]

    def liczba(v):
        return float(v.replace(",", ".") if format_pl else v)

    wiersze = {}

    for w in csv.DictReader(tekst.splitlines(), delimiter=";" if format_pl else ","):
        klucz = int(w["ziarno"]), int(w["tura"]), int(w["dzielnica_id"])
        wiersze[klucz] = {
            "data": w["data"],
            "dzielnica": w["dzielnica"],
            "deltaT_C": liczba(w["deltaT_C"]),
            "zielen_procent": liczba(w["zielen_procent"]),
        }

    return folder.name, wiersze


def _srednia(liczby):
    return sum(liczby) / len(liczby)


def porownaj(odniesienie, warianty):
    """Wiersze tabeli: każdy wariant (też odniesienie) × każda dzielnica."""
    nazwa_odniesienia, bazowe = odniesienie
    dzielnice = {id_dzielnicy: w["dzielnica"] for (_, _, id_dzielnicy), w in bazowe.items()}
    ziarna = sorted({ziarno for ziarno, _, _ in bazowe})
    wynik = []

    for nazwa, wiersze in [odniesienie, *warianty]:
        # Inne ziarna, tury, dni albo dzielnice = to nie są pary.
        if wiersze.keys() != bazowe.keys() or any(
                (w["data"], w["dzielnica"]) != (bazowe[k]["data"], bazowe[k]["dzielnica"]) for k, w in wiersze.items()):
            raise BladPorownania(f"{nazwa} i {nazwa_odniesienia} muszą mieć te same ziarna, tury, daty i dzielnice")

        for id_dzielnicy, dzielnica in dzielnice.items():
            klucze = [k for k in wiersze if k[2] == id_dzielnicy]
            zmiany = [_srednia([wiersze[k]["deltaT_C"] - bazowe[k]["deltaT_C"] for k in klucze if k[0] == ziarno])
                      for ziarno in ziarna]

            wynik.append({
                "wariant": nazwa,
                "dzielnica_id": id_dzielnicy,
                "dzielnica": dzielnica,
                "zielen_procent": _srednia([wiersze[k]["zielen_procent"] for k in klucze]),
                "deltaT_C": _srednia([wiersze[k]["deltaT_C"] for k in klucze]),
                "zmiana_C": _srednia(zmiany),
                "zmiana_min_C": min(zmiany),      # zakres średnich z pojedynczych ziaren
                "zmiana_max_C": max(zmiany),
            })

    return wynik


def _ze_znakiem(x, miejsca):
    return f"{round(x, miejsca) + 0.0:+.{miejsca}f}"      # + 0.0: bez "-0.000"


def wypisz(wynik):
    szerokosc = max(len(w["dzielnica"]) for w in wynik)
    wariant = None

    for w in wynik:
        if w["wariant"] != wariant:
            wariant = w["wariant"]
            print(f"\n{wariant}\n  {'dzielnica':<{szerokosc}}  zieleń %   ΔT °C  zmiana °C  (zakres w ziarnach)")

        print(f"  {w['dzielnica']:<{szerokosc}}  {w['zielen_procent']:8.0f}  {_ze_znakiem(w['deltaT_C'], 2):>6}  "
              f"{_ze_znakiem(w['zmiana_C'], 3):>9}"
              f"  ({_ze_znakiem(w['zmiana_min_C'], 3)} … {_ze_znakiem(w['zmiana_max_C'], 3)})")


def main(argumenty=None):
    # Konsola Windows bywa ustawiona na stronę kodową bez polskich znaków i Δ.
    for strumien in (sys.stdout, sys.stderr):
        if hasattr(strumien, "reconfigure"):
            strumien.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(prog="python -m uhi.porownaj",
                                     description="Zmiana ΔT każdej dzielnicy względem scenariusza odniesienia.")
    parser.add_argument("odniesienie", help="folder wyników, np. wyniki/dzielnice-0-odniesienie")
    parser.add_argument("warianty", nargs="+", metavar="wariant", help="foldery wyników do porównania")
    opcje = parser.parse_args(argumenty)

    try:
        wynik = porownaj(wczytaj_wariant(opcje.odniesienie), [wczytaj_wariant(f) for f in opcje.warianty])
    except BladPorownania as e:
        print(f"✘ {e}", file=sys.stderr)
        return 1

    wypisz(wynik)
    plik = Path(opcje.odniesienie).resolve().parent / "porownanie.csv"
    plik.write_bytes(do_csv(wynik).encode("utf-8"))
    print(f"\n✔ {plik}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
