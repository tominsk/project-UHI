"""Model daje te same wyniki co zapisane wzorce.

Wzorce (wzorce/wyniki.json) policzyła dawna wersja modelu w JavaScripcie, więc
test pilnuje, że wersja w Pythonie liczy tak samo, i wykrywa niezamierzone zmiany.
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

                # Wersja JS przy niektórych błędach podawała samo false, bez powodu.
                for krok, krok_js in zip(wynik["kroki"], wzorzec["kroki"]):
                    if krok_js[0] is False and krok[0] is not True:
                        krok[0] = False

                self.assertEqual(roznice(wynik, wzorzec, TOLERANCJA)[:5], [])


if __name__ == "__main__":
    unittest.main()
