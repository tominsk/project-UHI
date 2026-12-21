"""Zapis i odczyt mapy.

Ten sam plik zapisuje przycisk „Zapisz” na stronie i Model.zapisz(). Zawiera tylko
dane źródłowe: id terenu, pokrycie, wysokość, dzielnice, historię i klimat.
Wczytywanie jest atomowe: błędny plik nie zmienia stanu modelu.

Wersje zapisu:
  brak / 1 — pole.district to nazwa typu dzielnicy ("residential") albo null;
             z currentSeason/currentWeather/currentWind i pełnym obiektem terenu
             w polu (najstarszy format). Przy wczytaniu każdy użyty typ staje się
             jedną dzielnicą (np. "Mieszkaniowa 1").
  2        — "dzielnice": [{ id, typ, numer, nazwa, kolor }],
             pole.district to id dzielnicy albo null.
  3        — jak 2 + "losowanie": { ziarno, licznikEdycji }, aktualna temperatura
             każdego pola, klimat.reczny (zablokowana ręczna pogoda), "dataStartowa"
             (data tury 0) i "temperaturaPodmiejska" (brzeg / odniesienie ΔT).
             Starsze pliki dostają nowe ziarno, temperatury z rozruchu i domyślną
             datę startową (1 czerwca).
  4        — jak 3 + "georeferencja" (mapa z importu QGIS, importer.py) albo null.
  5        — jak 4 + "parametry": { id: wartość } — parametry modelu zmienione
             ręcznie (parametry.py); {} = wartości domyślne. Wczytanie pliku ustawia
             te parametry. Starsze pliki nie zmieniają parametrów ustawionych teraz.
  6        — jak 5 + "anomalie": [{ start, dni, wartosc, pogoda }] — fale upałów
             i mrozów wywołane ręcznie (klimat.py). Starsze pliki: brak anomalii.
  7        — jak 6 + pole.materialy: { dach, nawierzchnia } (materialy.py).
             Brak albo nieznany materiał = "standard".
  8        — jak 7 + pole.materialy.elewacja. Starsze pliki: "standard".

Strona dopisuje do pliku "przypiete": [{ index, nazwa }] (javaScript/przypiete.js).
To zakładki na mapie, a nie dane modelu, więc model pomija ten klucz. Dla tych pól
plik ma też "historiaPol": { numer pola: [[tura, średnia, amplituda], ...] } — całą
historię zamiast ostatnich tur (historia.py). "drogi": [{ klasa, punkty }] to drogi
nałożone na planszę (drogi.py, javaScript/drogi.js). Wszystkie te klucze są nieobowiązkowe.
"""

import json
import re
from dataclasses import asdict

from . import losowanie
from .bledy import BladModelu
from .config import HISTORIA_MIASTA
from .edycje import Dzielnica, Pole, kolejny_numer, wybierz_kolor
from .klimat import Klimat, poprawna_data, w_kalendarzu
from .liczby import bez_ulamka, jest_calkowita, jest_liczba
from .losowanie import Strumien, nowe_ziarno, poprawne_ziarno
from .materialy import standardowe_materialy, znany_material
from .teren import TYPY_DZIELNIC, dominujacy_typ, generuj_pokrycie, losuj_wysokosc


def wczytaj_json(tekst):
    """json.loads, ale bez NaN i Infinity, których w JSON-ie nie ma."""
    def odrzuc(stala):
        raise ValueError(f"niedozwolona wartość {stala}")

    return json.loads(tekst, parse_constant=odrzuc)


def _jak_js(x):
    """5.0 -> 5 w całej strukturze, żeby plik wyglądał jak zapisany przez JS."""
    if isinstance(x, dict):
        return {klucz: _jak_js(wartosc) for klucz, wartosc in x.items()}

    if isinstance(x, list):
        return [_jak_js(wartosc) for wartosc in x]

    return bez_ulamka(x)


def _slownik(x):
    return x if isinstance(x, dict) else {}


def _poprawna_historia(historia, dodatkowe=()):
    """Wpisy z liczbowymi "tura" i "temperatura". Klucze z dodatkowe (np. "min")
    zostają, gdy są liczbami; starsze pliki ich nie mają."""
    if not isinstance(historia, list):
        return []

    return [
        {"tura": w["tura"], "temperatura": w["temperatura"],
         **{k: w[k] for k in dodatkowe if jest_liczba(w.get(k))}}
        for w in historia
        if isinstance(w, dict) and jest_liczba(w.get("tura")) and jest_liczba(w.get("temperatura"))
    ]


def _odczytaj_georeferencje(g):
    if not isinstance(g, dict) or not all(jest_liczba(g.get(k)) for k in ("x0", "y0", "rozmiarPola")) \
            or g["rozmiarPola"] <= 0:
        return None

    return {
        "uklad": g["uklad"][:100] if isinstance(g.get("uklad"), str) else None,
        "x0": g["x0"],
        "y0": g["y0"],
        "rozmiarPola": g["rozmiarPola"],
    }


def _odczytaj_materialy(surowe):
    wynik = standardowe_materialy()

    for rodzaj in wynik:
        if znany_material(rodzaj, _slownik(surowe).get(rodzaj)):
            wynik[rodzaj] = surowe[rodzaj]

    return wynik


def _dzielnice_ze_starego_zapisu(pola):
    """Wersja 1: jedna dzielnica na każdy użyty typ."""
    uzyte = [_slownik(pole).get("district") for pole in pola]
    wynik = []

    for typ in TYPY_DZIELNIC:
        if typ in uzyte:
            nr = len(wynik) + 1
            wynik.append(Dzielnica(nr, typ, 1, "", wybierz_kolor([d.kolor for d in wynik], nr)))

    return wynik


class ZapisMixin:
    def serializuj_stan(self):
        """Stan jako słownik w formacie pliku mapy."""
        return _jak_js({
            "format": self.config["FORMAT_ZAPISU"],
            "wersja": self.config["WERSJA_ZAPISU"],
            "tura": self.tura,
            "dataStartowa": self.data_startowa,
            "temperaturaPodmiejska": self.temperatura_podmiejska,
            "losowanie": {"ziarno": self.ziarno, "licznikEdycji": self.licznik_edycji},
            "georeferencja": self.georeferencja,
            "parametry": self.zmienione_parametry,
            "anomalie": [a.do_zapisu() for a in self.anomalie],
            "klimat": asdict(self.klimat),
            "dzielnice": [asdict(d) for d in self.dzielnice],
            "historiaMiasta": self.historia_miasta,
            "miasto": [
                {
                    "teren": pole.teren["id"],
                    "pokrycie": pole.pokrycie,
                    "materialy": pole.materialy,
                    "wysokosc": pole.wysokosc,
                    "district": pole.dzielnica,
                    "temperatura": pole.temperatura,
                    "historiaTemperatur": pole.historia,
                }
                for pole in self.miasto
            ],
        })

    def zapisz(self, sciezka):
        """Zapisuje mapę do pliku JSON."""
        with open(sciezka, "w", encoding="utf-8") as plik:
            json.dump(self.serializuj_stan(), plik, ensure_ascii=False, allow_nan=False)

    def wczytaj(self, sciezka):
        """Wczytuje mapę z pliku JSON; wynik jak odtworz_stan()."""
        with open(sciezka, encoding="utf-8-sig") as plik:
            return self.odtworz_stan(wczytaj_json(plik.read()))

    def _odczytaj_dzielnice(self, surowe):
        """Wersja 2+. Pomija niepoprawne wpisy; pola, które na nie wskazywały,
        zostaną bez dzielnicy."""
        wynik = []

        for s in surowe if isinstance(surowe, list) else []:
            if not isinstance(s, dict) or not jest_calkowita(s.get("id")) or s["id"] < 1 or \
                    any(d.id == s["id"] for d in wynik) or s.get("typ") not in TYPY_DZIELNIC:
                continue

            numer, kolor = s.get("numer"), s.get("kolor")

            if not jest_calkowita(numer) or numer < 1:
                numer = kolejny_numer(wynik, s["typ"])

            if not isinstance(kolor, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", kolor):
                kolor = wybierz_kolor([d.kolor for d in wynik], int(s["id"]))

            wynik.append(Dzielnica(
                int(s["id"]), s["typ"], int(numer), self._czysta_nazwa(s.get("nazwa")), kolor.lower()))

        return wynik

    def _odczytaj_anomalie(self, surowe):
        """Lista Anomalia z pliku — bez zmiany stanu modelu."""
        poprzednie = self.anomalie, self._nastepny_id_anomalii

        try:
            self.ustaw_anomalie([] if surowe is None else surowe)
            return self.anomalie
        except BladModelu as e:
            raise BladModelu("loadBadAnomalies") from e
        finally:
            self.anomalie, self._nastepny_id_anomalii = poprzednie

    def odtworz_stan(self, dane):
        """Wczytuje stan ze słownika (dowolna wersja formatu). Zwraca liczbę pól
        z naprawionym pokryciem."""
        oczekiwany_format = self.config["FORMAT_ZAPISU"]

        if not isinstance(dane, dict) or dane.get("format", oczekiwany_format) != oczekiwany_format:
            raise BladModelu("loadBadFormat")

        wersja = dane.get("wersja") if jest_calkowita(dane.get("wersja")) else 1

        # Plik z nowszej wersji aplikacji — nie zgadujemy, jak go czytać.
        if wersja > self.config["WERSJA_ZAPISU"]:
            raise BladModelu("loadBadFormat")

        # Rozmiar siatki wynika z liczby pól (zawsze kwadrat z ROZMIARY_MIASTA).
        liczba_pol = len(dane["miasto"]) if isinstance(dane.get("miasto"), list) else 0
        rozmiar = self._rozmiar_z_liczby_pol(liczba_pol)

        if rozmiar is None:
            raise BladModelu("loadBadSize", n=self._dozwolone_rozmiary(potega=2), jest=liczba_pol)

        # Parametry i anomalie sprawdzamy przed zmianą czegokolwiek (atomowość).
        if "parametry" in dane:
            try:
                self.sprawdz_parametry(dane["parametry"])
            except BladModelu as e:
                raise BladModelu("loadBadParams", powod=e.komunikat) from e

        anomalie = self._odczytaj_anomalie(dane.get("anomalie"))

        dzielnice = self._odczytaj_dzielnice(dane.get("dzielnice")) if wersja >= 2 \
            else _dzielnice_ze_starego_zapisu(dane["miasto"])

        # Stan losowania (wersja 3+). Brak albo błędne dane -> nowe ziarno.
        los = _slownik(dane.get("losowanie"))
        ziarno, licznik_edycji = nowe_ziarno(), 0

        if poprawne_ziarno(los.get("ziarno")):
            ziarno = int(los["ziarno"])

            if jest_calkowita(los.get("licznikEdycji")) and los["licznikEdycji"] >= 0:
                licznik_edycji = int(los["licznikEdycji"])

        # Uzupełnianie brakujących danych (pokrycie, wysokość) też jest
        # powtarzalne: ten sam plik daje zawsze to samo miasto.
        strumien = Strumien(ziarno, losowanie.WCZYTANIE)
        naprawione = 0
        miasto = []

        for nr, surowe in enumerate(map(_slownik, dane["miasto"])):
            # nowy format: teren = id; stary: teren = pełny obiekt z polem id
            typ = surowe.get("teren")
            typ = typ.get("id") if isinstance(typ, dict) else typ

            if not isinstance(typ, str) or typ not in self.tereny:
                raise BladModelu("loadBadTerrain", pole=nr)

            # Pokrycie: tylko znane typy, dodatnie, suma 100. Inaczej wracamy
            # do domyślnego pokrycia typu.
            pokrycie = None

            if isinstance(surowe.get("pokrycie"), (dict, list)):
                czyste = {t: p for t, p in _slownik(surowe["pokrycie"]).items()
                          if t in self.tereny and jest_liczba(p) and p > 0}

                if abs(sum(czyste.values()) - 100) < 1e-6:
                    pokrycie = czyste
                else:
                    naprawione += 1

            if pokrycie is None:
                pokrycie = generuj_pokrycie(typ, strumien)

            teren = self.tereny[dominujacy_typ(pokrycie)]

            # Dzielnica pola: od wersji 2 id z listy, wcześniej nazwa typu.
            district = surowe.get("district")
            dzielnica = next((d.id for d in dzielnice if district == (d.id if wersja >= 2 else d.typ)), None)

            wysokosc, temperatura = surowe.get("wysokosc"), surowe.get("temperatura")

            miasto.append(Pole(
                teren=teren,
                pokrycie=pokrycie,
                materialy=_odczytaj_materialy(surowe.get("materialy")),
                wysokosc=wysokosc if jest_liczba(wysokosc) and wysokosc >= 0 else losuj_wysokosc(teren, strumien),
                temperatura=temperatura if jest_liczba(temperatura) else None,
                dzielnica=dzielnica,
                historia=_poprawna_historia(surowe.get("historiaTemperatur")),
            ))

        klimat = _slownik(dane.get("klimat")) or {
            "zachmurzenie": dane.get("currentWeather"), "wiatr": dane.get("currentWind")}
        zachmurzenie, wiatr = klimat.get("zachmurzenie"), klimat.get("wiatr")
        tura = dane.get("turn") if dane.get("tura") is None else dane["tura"]
        tura = int(tura) if jest_calkowita(tura) and tura >= 0 else 0
        data_startowa = dane["dataStartowa"] if poprawna_data(dane.get("dataStartowa")) \
            else self.config["DATA_STARTOWA"]

        # Data bieżącej tury musi się mieścić w kalendarzu.
        if not w_kalendarzu(data_startowa, tura):
            raise BladModelu("loadBadTurn", tura=tura)

        podmiejska = dane.get("temperaturaPodmiejska")

        # --- od tego miejsca podmieniamy stan ---

        if "parametry" in dane:
            self.zastosuj_parametry(dane["parametry"])

        self.n = rozmiar
        self.miasto = miasto
        self.dzielnice = dzielnice
        self._nastepny_id_dzielnicy = max((d.id for d in dzielnice), default=0) + 1
        self.tura = tura
        self.data_startowa = data_startowa
        self.ziarno = ziarno
        self.licznik_edycji = licznik_edycji
        self.georeferencja = _odczytaj_georeferencje(dane.get("georeferencja"))
        self.klimat = Klimat(
            zachmurzenie=zachmurzenie if self._znana_pogoda(zachmurzenie, "noWind") else "mediumClouds",
            wiatr=wiatr if self._znana_pogoda("lowClouds", wiatr) else "mediumWind",
            reczny=klimat.get("reczny") is True,
        )
        self.anomalie = anomalie
        self._nastepny_id_anomalii = len(anomalie) + 1
        self.historia_miasta = _poprawna_historia(dane.get("historiaMiasta"), [k for k in HISTORIA_MIASTA if k != "temperatura"])
        self.historia_pol.wczytaj(miasto, dane.get("historiaPol"), self.config["MAKS_HISTORIA_MIASTA"])
        self._stos_cofnij = []
        self._stos_ponow = []

        # Z temperaturami z pliku symulacja toczy się dalej dokładnie tak, jak
        # przed zapisem. Bez nich (starsze pliki) — rozruch do stanu ustalonego.
        self.temperatura_podmiejska = podmiejska if jest_liczba(podmiejska) else None

        if self.temperatura_podmiejska is not None and all(p.temperatura is not None for p in self.miasto):
            self.odswiez()
            self._dopisz_historie_pol()
        else:
            for pole in self.miasto:
                pole.temperatura = self.klimat_tla["srednia"]

            self.rozruch()

        return naprawione
