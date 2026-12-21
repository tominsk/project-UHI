"""Błędy modelu.

Odrzucona operacja zgłasza wyjątek BladModelu z kluczem i parametrami. Skrypty
pokazują .komunikat, a strona tłumaczy klucz (javaScript/translations.js). Każda operacja jest atomowa: po wyjątku stan modelu
jest taki jak przed wywołaniem.
"""

KOMUNIKATY = {
    "ziarno": "ziarno musi być liczbą całkowitą od 0 do 4294967295 (jest {ziarno})",
    "rozmiar": "rozmiar siatki {rozmiar} jest niedozwolony; możliwe: {dozwolone}",
    "miasto": "nieznane gotowe miasto „{id}”",
    "wartosc": "niepoprawny udział terenu „{id}”: {wartosc}",
    "suma": "udziały muszą sumować się do 100% (jest {suma})",
    "brakZaznaczenia": "nie podano żadnego pola",
    "poleSpozaSiatki": "pole {pole} jest poza siatką",
    "teren": "nieznany typ terenu „{id}”",
    "tylkoPokrycie": "„{teren}” nie może być typem całego pola, tylko częścią jego pokrycia",
    "material": "nieznany rodzaj materiału albo materiał",
    "brakZmiany": "nie podano żadnego materiału",
    "brakPowierzchni": "żadne z pól nie ma takiej powierzchni do zmiany",
    "fieldHeight": "wysokość musi być liczbą od 0 do {maks} m",
    "typDzielnicy": "nieznany typ dzielnicy „{typ}”",
    "dzielnica": "nie ma dzielnicy o id {id}",
    "kolorDzielnicy": "kolor dzielnicy musi mieć postać #rrggbb",
    "pogoda": "nieznana pogoda: zachmurzenie „{zachmurzenie}”, wiatr „{wiatr}”",

    "seriaDni": "liczba dni: całkowita od 1 do {maks}, w kalendarzu od {data} (jest {dni})",

    "wariantBrak": "podaj co najmniej jeden wariant",
    "wariantZaDuzo": "najwyżej {maks} wariantów",
    "wariantZiarna": "podaj od 1 do {maks} ziaren",
    "wariantTury": "liczba tur: całkowita od 0 do {maks}, w kalendarzu od {data} (jest {tury})",
    "wariantNazwa": "wariant musi mieć własną, niepustą nazwę inną niż „odniesienie” (jest „{nazwa}”)",
    "wariantBezEdycji": "wariant „{nazwa}” nie ma żadnej edycji",
    "wariantEdycja": "wariant „{nazwa}”, edycja {nr}: dozwolone pola, pokrycie, wysokosc, materialy "
                     "i co najmniej jedno z trzech ostatnich",
    "wariantPoza": "wariant „{nazwa}”: pole {pole} leży poza obszarem badanym",

    "anomalyBad": "niepoprawna anomalia",
    "anomalyBadDate": "niepoprawna data początku",
    "anomalyBadDays": "czas trwania: liczba całkowita od 1 do 365 dni",
    "anomalyBadValue": "siła: liczba od −20 do +20°C",
    "anomalyBadWeather": "nieznana pogoda",
    "anomalyTooMany": "najwyżej {maks} anomalii",

    "paramBadFile": "parametry muszą być obiektem {{ \"id\": liczba }}",
    "paramUnknown": "nieznany parametr „{id}”",
    "paramOutOfRange": "„{id}” = {wartosc}: dozwolone od {min} do {max}",
    "paramOutOfRangeInt": "„{id}” = {wartosc}: dozwolona liczba całkowita od {min} do {max}",
    "paramHeights": "{teren}: wysokość minimalna ({min} m) jest większa niż maksymalna ({max} m)",
    "paramAnomalyRange": "{typ}: wartość „od” ({min}) jest większa niż „do” ({max})",
    "paramWeights": "wagi losowania pogody ({grupa}) nie mogą być wszystkie równe 0",
    "paramUnstable": "k = {k} daje niestabilny model przy tych bezwładnościach i wagach sąsiadów; "
                     "największe dozwolone k to {maks}",

    "loadBadFormat": "nieznany format pliku",
    "loadBadSize": "oczekiwano siatki {n} pól, w pliku jest {jest}",
    "loadBadTerrain": "nieznany typ terenu w polu #{pole}",
    "loadBadTurn": "data startowa albo numer tury ({tura}) poza zakresem kalendarza",
    "loadBadParams": "niepoprawne parametry modelu w pliku ({powod})",
    "loadBadAnomalies": "niepoprawne anomalie w pliku",

    "importBadFile": "to nie jest plik CSV ani GeoJSON (FeatureCollection)",
    "importBadCount": "oczekiwano {n} oczek (siatka kwadratowa), w pliku jest {jest}",
    "importNoCoverage": "brak kolumn pokrycia; nazwij je jak typy terenu ({typy}), także z końcówką _pc",
    "importNoPosition": "nie da się ustalić położenia oczka #{nr}: potrzebne kolumny left/top/right/bottom, "
                        "geometria GeoJSON albo wiersz/kolumna",
    "importBadCellSize": "oczko #{nr} ma bok {bok} zamiast {oczekiwany} m — "
                         "czy warstwa jest w układzie metrycznym (EPSG:2180)?",
    "importOffGrid": "oczko #{nr} nie leży na siatce {n} × {n}",
    "importDuplicate": "dwa oczka w tym samym miejscu (wiersz {wiersz}, kolumna {kolumna})",
    "importBadValue": "niepoprawna wartość w kolumnie „{kolumna}” oczka #{nr}: {wartosc}",
    "importEmptyCell": "oczko #{nr} nie ma żadnego pokrycia (wszystkie udziały puste albo 0)",
    "importLowCoverage": "oczko #{nr} ma znane tylko {suma}% pokrycia (potrzeba co najmniej {min}%); "
                         "uzupełnij brakujące warstwy albo wypełnij część bez klasy wybranym typem",

    "importRoadsNoGeoref": "ta mapa nie ma położenia w terenie; drogi można nałożyć tylko na miasto "
                           "z siatki QGIS",
    "importRoadsNoLines": "w pliku nie ma żadnych linii",
    "importRoadsCrs": "drogi są w układzie {plik}, a siatka w {mapa}; utwórz warstwę dróg w układzie siatki",
    "importRoadsOutside": "drogi leżą poza planszą — czy plik jest z tego miasta i w układzie siatki?",
}


class BladModelu(ValueError):
    """Odrzucona operacja: klucz + parametry komunikatu."""

    def __init__(self, klucz, **parametry):
        self.klucz = klucz
        self.parametry = parametry
        super().__init__(f"{klucz}: {self.komunikat}")

    @property
    def komunikat(self):
        return KOMUNIKATY[self.klucz].format(**self.parametry)
