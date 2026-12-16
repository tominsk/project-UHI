"""Funkcje wspólne dla testów modelu w Pythonie."""

import json
import unittest
from pathlib import Path

from uhi import BladModelu, Model
from uhi.serie import wczytaj_scenariusz

PROJEKT = Path(__file__).resolve().parents[2]


def model(ziarno=1, udzialy=None, data=None):
    """Nowa symulacja. data zmienia tylko datę tury 0 — bez ponownego rozruchu."""
    m = Model()
    m.nowa_symulacja(udzialy, ziarno)

    if data:
        m.data_startowa = data

    return m


def tury(m, ile):
    for _ in range(ile):
        m.nastepna_tura()


def temperatury(m):
    return [pole.temperatura for pole in m.miasto]


def dokladny_rozruch(m, tolerancja=1e-12):
    m.config["TOLERANCJA_ROZRUCHU"] = tolerancja
    m.config["MAKS_ITERACJI_ROZRUCHU"] = 20000
    m.rozruch()


def przez_plik(m):
    """Stan modelu po zapisie do JSON i odczycie — jak z dysku."""
    return json.loads(json.dumps(m.serializuj_stan()))


def odtworzony(plik):
    m = Model()
    m.odtworz_stan(plik)
    return m


def scenariusz(nazwa, **zmiany):
    return {**wczytaj_scenariusz(PROJEKT / "scenariusze" / nazwa), **zmiany}


def srednia(liczby):
    liczby = list(liczby)
    return sum(liczby) / len(liczby)


class TestModelu(unittest.TestCase):
    def assertBlad(self, klucz, funkcja, *argumenty, **nazwane):
        """Operacja odrzucona z podanym kluczem błędu."""
        with self.assertRaises(BladModelu) as kontekst:
            funkcja(*argumenty, **nazwane)

        self.assertEqual(kontekst.exception.klucz, klucz)
        self.assertTrue(str(kontekst.exception))      # komunikat daje się złożyć
