# Wersja w Pythonie

**To jest wersja symulatora miejskiej wyspy ciepła napisana w Pythonie.**

Kod jest w folderze [`uhi/`](uhi/), a instrukcja w [`uhi/README.md`](uhi/README.md).

Wersja w Pythonie obejmuje model i serie symulacji, bez okna programu.
Symulator z mapą i przyciskami działa w przeglądarce i jest napisany
w JavaScripcie (`index.html` i folder `javaScript/`). Obie wersje dają te same
wyniki, a mapę zapisaną w jednej można wczytać w drugiej.

## Uruchomienie

W głównym folderze projektu (Python 3.9 lub nowszy, bez dodatkowych bibliotek):

```
python -m uhi scenariusze/przyklad-A-bez-parku.json
```

Wyniki w plikach CSV trafiają do folderu `wyniki/`.
