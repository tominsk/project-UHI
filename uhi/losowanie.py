"""Losowanie z ziarnem (odpowiednik początku javaScript/utils.js).

Model nie używa modułu random. Każda losowa liczba pochodzi z jednego
ze „strumieni” i jest wyliczana z trzech liczb: ziarna symulacji, numeru
strumienia i licznika (generator licznikowy: liczba = hash(ziarno,
strumień, licznik)). Dzięki temu:
  - to samo ziarno daje zawsze to samo miasto i tę samą pogodę,
    w Pythonie i w przeglądarce,
  - strumienie są od siebie niezależne: edycja pól nie zmienia pogody
    kolejnych dni (ważne przy porównaniu scenariuszy A/B),
  - stan generatora to zwykłe liczby, które łatwo zapisać do pliku.

mieszaj32 to hash „lowbias32” (C. Wellons, hash-prospector).
"""

import math
import random

from .liczby import jest_calkowita

# Numery strumieni
MIASTO = 1       # generowanie miasta
POGODA = 2       # pogoda kolejnych dni (licznik wynika z numeru tury)
EDYCJE = 3       # losowe elementy edycji (wysokość, pokrycie domów)
WCZYTANIE = 4    # uzupełnianie brakujących danych przy wczytaniu pliku
ANOMALIE = 5     # losowe fale upałów i mrozów (licznik wynika z roku)

MASKA32 = 0xFFFFFFFF
MAKS_ZIARNO = MASKA32


def mieszaj32(x):
    x &= MASKA32
    x = ((x ^ (x >> 16)) * 0x7FEB352D) & MASKA32
    x = ((x ^ (x >> 15)) * 0x846CA68B) & MASKA32
    return x ^ (x >> 16)


def losowa_z(ziarno, strumien, licznik):
    """Liczba z przedziału [0, 1) dla (ziarno, strumień, licznik)."""
    h = mieszaj32(mieszaj32(mieszaj32(ziarno) ^ strumien) + licznik)
    return h / 4294967296


def poprawne_ziarno(ziarno):
    return jest_calkowita(ziarno) and 0 <= ziarno <= MAKS_ZIARNO


def nowe_ziarno():
    """Ziarno, gdy nie podano własnego — jedyne miejsce z losowością systemową."""
    return random.randint(0, MAKS_ZIARNO)


class Strumien:
    """Kolejne liczby jednego strumienia; licznik mówi, ile już zużyto."""

    def __init__(self, ziarno, strumien, licznik=0):
        self.ziarno = ziarno
        self.strumien = strumien
        self.licznik = licznik

    def losowa(self):
        wynik = losowa_z(self.ziarno, self.strumien, self.licznik)
        self.licznik += 1
        return wynik

    def calkowita(self, minimum, maksimum):
        return math.floor(self.losowa() * (maksimum - minimum + 1)) + minimum

    def klucz(self, tabela):
        """Klucz z tabeli { klucz: { waga: n, ... } }, proporcjonalnie do wagi."""
        suma = 0

        for wpis in tabela.values():
            suma += wpis["waga"]

        los = self.losowa() * suma

        for klucz, wpis in tabela.items():
            los -= wpis["waga"]

            if los < 0:
                return klucz

        return list(tabela)[-1]

    def potasuj(self, lista):
        """Tasowanie Fishera–Yatesa: nowa lista, oryginał bez zmian."""
        wynik = list(lista)

        for i in range(len(wynik) - 1, 0, -1):
            j = self.calkowita(0, i)
            wynik[i], wynik[j] = wynik[j], wynik[i]

        return wynik
