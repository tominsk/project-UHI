"""Długa historia temperatur wszystkich pól, do wykresu porównującego wybrane pola.

Pole.historia ma tylko ostatnie tury, bo trafia do każdej odpowiedzi serwera
i do pliku mapy. Tutaj jest cała symulacja (do MAKS_HISTORIA_MIASTA tur),
w tablicach liczb 4-bajtowych: mapa 60 × 60 zajmuje ok. 29 kB na turę.
"""

from array import array
from math import isnan, nan

from .liczby import jest_calkowita, jest_liczba, zaokraglij


class HistoriaPol:
    def __init__(self):
        self._tury = []          # [(tura, średnie dobowe pól, amplitudy pól)], rosnąco

    def dopisz(self, tura, miasto, maks):
        """Temperatury pól w tej turze. Wpis tej samej tury jest zastępowany,
        a wpisy późniejsze znikają (czas cofnięty, nowe miasto)."""
        while self._tury and self._tury[-1][0] >= tura:
            self._tury.pop()

        self._tury.append((tura,
                           array("f", [pole.temperatura for pole in miasto]),
                           array("f", [pole.amplituda for pole in miasto])))
        del self._tury[:-maks]

    def pole(self, i):
        """[[tura, średnia dobowa, amplituda], ...]; amplituda None = nieznana
        (tura sprzed wczytania pliku)."""
        return [
            [tura, zaokraglij(temperatury[i], 2), None if isnan(amplitudy[i]) else zaokraglij(amplitudy[i], 2)]
            for tura, temperatury, amplitudy in self._tury if not isnan(temperatury[i])
        ]

    def wczytaj(self, miasto, wybrane, maks):
        """Z pliku mapy: krótka historia każdego pola i, gdy jest w pliku, długa
        historia wybranych: {"numer pola": [[tura, średnia, amplituda], ...]}.
        Niepoprawne wpisy są pomijane."""
        tury = {}

        def zapisz(i, tura, temperatura, amplituda):
            if jest_calkowita(tura) and tura >= 0 and jest_liczba(temperatura):
                if tura not in tury:
                    tury[tura] = tuple(array("f", [nan]) * len(miasto) for _ in range(2))

                tury[tura][0][i] = temperatura
                tury[tura][1][i] = amplituda if jest_liczba(amplituda) else nan

        for i, pole in enumerate(miasto):
            for wpis in pole.historia:
                zapisz(i, wpis["tura"], wpis["temperatura"], None)

        for klucz, wpisy in (wybrane.items() if isinstance(wybrane, dict) else ()):
            if isinstance(klucz, str) and klucz.isdecimal() and int(klucz) < len(miasto) and isinstance(wpisy, list):
                for wpis in wpisy[-maks:]:
                    if isinstance(wpis, list) and len(wpis) == 3:
                        zapisz(int(klucz), *wpis)

        self._tury = [(int(tura), *tury[tura]) for tura in sorted(tury)][-maks:]
