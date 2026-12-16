"""Model w Pythonie daje te same wyniki co model w JavaScripcie.

Wzorce (wzorce/wyniki.json) policzyła wersja JS: node narzedzia/wzorce.js.
Po zmianie modelu w javaScript/ trzeba je przeliczyć i wprowadzić tę samą zmianę
w pakiecie uhi. Do samego testu Node nie jest potrzebny.
"""

import json
import unittest
from pathlib import Path

from operacje import roznice, wykonaj

WZORCE = Path(__file__).resolve().parent / "wzorce"

# Wzorce są zaokrąglone do 1e-9. Funkcje cos i log w JS i Pythonie mogą się
# różnić na ostatnim bicie (rzędu 1e-15).
TOLERANCJA = 2e-9


class ZgodnoscZJs(unittest.TestCase):
    def test_te_same_wyniki_co_w_js(self):
        przypadki = json.loads((WZORCE / "przypadki.json").read_text(encoding="utf-8"))
        wyniki = json.loads((WZORCE / "wyniki.json").read_text(encoding="utf-8"))
        self.assertEqual([p["nazwa"] for p in przypadki], [w["nazwa"] for w in wyniki],
                         "wzorce są nieaktualne — uruchom: node narzedzia/wzorce.js")

        for przypadek, wzorzec in zip(przypadki, wyniki):
            with self.subTest(przypadek["nazwa"]):
                wynik = json.loads(json.dumps(wykonaj(przypadek)))

                # JS przy niektórych błędach zwraca samo false, bez powodu.
                for krok, krok_js in zip(wynik["kroki"], wzorzec["kroki"]):
                    if krok_js[0] is False and krok[0] is not True:
                        krok[0] = False

                self.assertEqual(roznice(wynik, wzorzec, TOLERANCJA)[:5], [])


if __name__ == "__main__":
    unittest.main()
