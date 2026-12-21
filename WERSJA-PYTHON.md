# Wersja w Pythonie

**Cały model symulatora miejskiej wyspy ciepła działa w Pythonie** (folder [`uhi/`](uhi/)).

Mapa z przyciskami nadal jest w przeglądarce (`index.html` i folder `javaScript/`),
ale niczego nie liczy: wysyła kliknięcia do programu w Pythonie i rysuje to, co
on odeśle. Program działa tylko na tym komputerze i nie potrzebuje internetu.

## Uruchomienie

- **Windows:** kliknij dwa razy `uruchom.bat`.
- **Każdy system:** w głównym folderze projektu wpisz `python -m uhi`
  (Python 3.9 lub nowszy, bez dodatkowych bibliotek).

Otworzy się przeglądarka z mapą. Okno programu musi zostać otwarte; jego
zamknięcie kończy pracę. Strona zapisuje pracę w przeglądarce i po odświeżeniu albo
ponownym uruchomieniu proponuje ją przywrócić; ważne mapy zapisuj też do pliku („Zapisz”).

Sam plik `index.html`, otwarty z dysku, już nie działa.

## Serie symulacji bez mapy

```
python -m uhi scenariusze/przyklad-A-bez-parku.json
```

Wyniki w plikach CSV trafiają do folderu `wyniki/`. Więcej: [`uhi/README.md`](uhi/README.md).
