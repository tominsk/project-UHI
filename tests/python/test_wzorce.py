"""Model daje te same wyniki co zapisane wzorce.

Wzorce (wzorce/wyniki.json) policzył ten model; test wykrywa niezamierzone zmiany.
Pierwsze wzorce pochodziły z dawnej wersji w JavaScripcie. Przeliczono je, gdy
droga przestała być osobnym typem pola.
Numer wersji formatu zapisu nie jest wynikiem modelu, więc go nie porównujemy.
Po celowej zmianie modelu: sprawdź różnice i przelicz wzorce
(python tests/python/operacje.py).
"""

import json
import unittest
from pathlib import Path

from operacje import roznice, wykonaj

WZORCE = Path(__file__).resolve().parent / "wzorce"

# Wzorce są zaokrąglone do 1e-9. Funkcje cos i log mogą się między systemami
# różnić na ostatnim bicie (rzędu 1e-15).
TOLERANCJA = 2e-9


class Wzorce(unittest.TestCase):
    def test_te_same_wyniki_co_we_wzorcach(self):
        przypadki = json.loads((WZORCE / "przypadki.json").read_text(encoding="utf-8"))
        wyniki = json.loads((WZORCE / "wyniki.json").read_text(encoding="utf-8"))
        self.assertEqual([p["nazwa"] for p in przypadki], [w["nazwa"] for w in wyniki],
                         "wzorce są nieaktualne — uruchom: python tests/python/operacje.py")

        for przypadek, wzorzec in zip(przypadki, wyniki):
            with self.subTest(przypadek["nazwa"]):
                wynik = json.loads(json.dumps(wykonaj(przypadek)))
                wynik["zapis"].pop("wersja")
                wzorzec["zapis"].pop("wersja")

                self.assertEqual(roznice(wynik, wzorzec, TOLERANCJA)[:5], [])


if __name__ == "__main__":
    unittest.main()
