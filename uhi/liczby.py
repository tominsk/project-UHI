"""Działania na liczbach zgodne z JavaScriptem.

Python i JS liczą na tych samych liczbach zmiennoprzecinkowych, ale różnią się
zaokrąglaniem: round(2.5) to w Pythonie 2, a Math.round(2.5) w JS to 3. Model
musi używać tych funkcji zamiast round(), żeby obie wersje dawały te same liczby.
"""

import math
from decimal import ROUND_HALF_UP, Decimal


def jest_liczba(x):
    """Skończona liczba (jak Number.isFinite); True i False to nie liczby."""
    if isinstance(x, bool) or not isinstance(x, (int, float)):
        return False

    try:
        return math.isfinite(x)
    except OverflowError:      # liczba całkowita spoza zakresu float
        return False


def jest_calkowita(x):
    """Liczba całkowita, także zapisana jako 5.0 (jak Number.isInteger)."""
    return jest_liczba(x) and x == math.floor(x)


def zaokraglij(liczba, miejsca=1):
    """Połówki zawsze w górę, jak Math.round w JS."""
    mnoznik = 10 ** miejsca
    x = liczba * mnoznik
    calosc = math.floor(x)

    return (calosc + 1 if x - calosc >= 0.5 else calosc) / mnoznik


def na_stale(liczba, miejsca):
    """Tekst o stałej liczbie miejsc po przecinku, jak toFixed w JS."""
    tekst = str(Decimal(abs(liczba)).quantize(Decimal(1).scaleb(-miejsca), rounding=ROUND_HALF_UP))
    return "-" + tekst if liczba < 0 else tekst


def bez_ulamka(x):
    """5.0 -> 5, żeby zapis wyglądał jak w JS; inne wartości bez zmian."""
    return int(x) if isinstance(x, float) and jest_calkowita(x) else x


def suma(liczby):
    """Zwykłe dodawanie po kolei.

    Wbudowane sum() od Pythona 3.12 koryguje błędy zaokrągleń, więc dawałoby
    inny ostatni bit niż JS i starsze wersje Pythona.
    """
    wynik = 0

    for x in liczby:
        wynik += x

    return wynik
