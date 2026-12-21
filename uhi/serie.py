"""Serie symulacji bez interfejsu.

    python -m uhi scenariusze/przyklad-A-bez-parku.json [kolejny.json ...]

Scenariusz to plik JSON (opis pól: scenariusze/README.md). Dla każdego ziarna
z listy program buduje miasto, stosuje edycje, liczy rozruch, symuluje zadaną
liczbę tur i zapisuje w wyniki/<nazwa>/:
  przebieg.csv      — statystyki miasta w każdej turze (wszystkie ziarna)
  dzielnice.csv     — statystyki dzielnic w każdej turze (gdy miasto je ma)
  pola_koncowe.csv  — stan każdego pola po ostatniej turze
  metadane.json     — scenariusz, wersja modelu (commit Git), czas

Kolumny plików CSV opisuje scenariusze/README.md.
"""

import argparse
import difflib
import json
import platform
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from .bledy import BladModelu
from .klimat import poprawna_data, w_kalendarzu
from .liczby import jest_calkowita, jest_liczba, na_stale, suma
from .losowanie import MAKS_ZIARNO, poprawne_ziarno
from .miasta import GOTOWE_MIASTA
from .model import Model
from .zapis import wczytaj_json

KATALOG_PROJEKTU = Path(__file__).resolve().parent.parent

# Dozwolone pola scenariusza. Nieznane pole to błąd, a nie coś do pominięcia:
# "edycja" zamiast "edycje" dałoby po cichu wariant B równy wariantowi A.
POLA_SCENARIUSZA = ("nazwa", "opis", "ziarna", "ziarno", "miasto", "dataStartowa", "pogoda", "edycje",
                    "anomalie", "parametry", "tury", "wyniki")
POLA_MIASTA = ("udzialy", "plik", "qgis", "gotowe", "rozmiar")
POLA_EDYCJI = ("pola", "prostokat", "dzielnica", "zTerenu", "teren", "pokrycie", "zachowajWysokosc", "materialy")
POLA_PROSTOKATA = ("wiersze", "kolumny")
POLA_POGODY = ("zachmurzenie", "wiatr")
POLA_ANOMALII = ("start", "dni", "wartosc", "pogoda")
WYNIKI_DOMYSLNE = {"katalog": "wyniki", "polaKoncowe": True, "formatPl": False}


class BladScenariusza(Exception):
    pass


# ---------------------------------------------------------------------
# Wczytanie i sprawdzenie scenariusza
# ---------------------------------------------------------------------

def _sprawdz_pola(obiekt, dozwolone, gdzie=""):
    """Zgłasza BladScenariusza, gdy obiekt ma pole spoza listy dozwolonych."""
    for klucz in obiekt:
        if klucz not in dozwolone:
            podobne = difflib.get_close_matches(klucz, dozwolone, 1)
            raise BladScenariusza(f'nieznane pole "{klucz}"' + (f' w "{gdzie}"' if gdzie else "")
                                  + (f'; czy chodziło o "{podobne[0]}"?' if podobne else "")
                                  + f" Dozwolone: {', '.join(dozwolone)}")


def wczytaj_scenariusz(plik):
    """Scenariusz z pliku JSON jako słownik z uzupełnionymi wartościami domyślnymi."""
    plik = Path(plik)

    def blad(komunikat):
        raise BladScenariusza(f"{plik}: {komunikat}")

    try:
        dane = wczytaj_json(plik.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as e:
        blad(f"nie można odczytać pliku JSON ({e})")

    if not isinstance(dane, dict):
        blad("scenariusz musi być obiektem { ... }")

    def pole(klucz, domyslna):
        return domyslna if dane.get(klucz) is None else dane[klucz]

    for klucz in ("miasto", "wyniki"):
        if not isinstance(pole(klucz, {}), dict):
            blad(f'"{klucz}" musi być obiektem {{ ... }}')

    try:
        _sprawdz_pola(dane, POLA_SCENARIUSZA)
        _sprawdz_pola(pole("miasto", {}), POLA_MIASTA, "miasto")
        _sprawdz_pola(pole("wyniki", {}), tuple(WYNIKI_DOMYSLNE), "wyniki")
    except BladScenariusza as e:
        blad(e)

    if "ziarna" in dane and "ziarno" in dane:
        blad('podaj "ziarna" (listę) albo "ziarno" (jedno), nie oba')

    s = {
        "plik": plik,
        "dane": dane,
        "nazwa": pole("nazwa", plik.stem),
        "ziarna": pole("ziarna", [pole("ziarno", 1)]),
        "miasto": pole("miasto", {}),
        "dataStartowa": dane.get("dataStartowa"),
        "pogoda": pole("pogoda", "losowa"),
        "edycje": pole("edycje", []),
        "parametry": pole("parametry", {}),
        "anomalie": dane.get("anomalie"),
        "tury": dane.get("tury"),
        "wyniki": {**WYNIKI_DOMYSLNE, **pole("wyniki", {})},
    }

    if not isinstance(s["nazwa"], str) or not re.fullmatch(r"[\w .-]+", s["nazwa"]) or not s["nazwa"].strip(" ."):
        blad('"nazwa" może zawierać tylko litery, cyfry, spacje i . _ -')

    if not isinstance(s["ziarna"], list) or not s["ziarna"]:
        blad('"ziarna" musi być niepustą listą liczb całkowitych')

    for ziarno in s["ziarna"]:
        if not poprawne_ziarno(ziarno):
            blad(f"ziarno musi być liczbą całkowitą od 0 do {MAKS_ZIARNO} (jest {ziarno!r})")

        # Powtórzone ziarno to ta sama symulacja policzona dwa razy: średnia
        # i rozrzut serii byłyby fałszywe.
        if s["ziarna"].count(ziarno) > 1:
            blad(f'ziarno {ziarno} powtarza się w "ziarna"')

    if not jest_calkowita(s["tury"]) or s["tury"] < 0:
        blad('"tury" musi być liczbą całkowitą >= 0')

    if sum(klucz in s["miasto"] for klucz in ("udzialy", "plik", "qgis", "gotowe")) > 1:
        blad('"miasto" może mieć tylko jedno z: "udzialy", "plik", "qgis", "gotowe"')

    if "rozmiar" in s["miasto"] and ("plik" in s["miasto"] or "qgis" in s["miasto"]):
        blad('"miasto.rozmiar" nie łączy się z "plik" ani "qgis": rozmiar wynika z liczby pól w pliku')

    for klucz in ("plik", "qgis"):
        if klucz in s["miasto"] and (not isinstance(s["miasto"][klucz], str) or not s["miasto"][klucz].strip()):
            blad(f'"miasto.{klucz}" musi być ścieżką do pliku')

    if "udzialy" in s["miasto"] and not isinstance(s["miasto"]["udzialy"], dict):
        blad('"miasto.udzialy" musi być obiektem { "typ terenu": % }')

    if not isinstance(s["wyniki"]["katalog"], str) or not s["wyniki"]["katalog"].strip():
        blad('"wyniki.katalog" musi być nazwą folderu')

    for klucz in ("polaKoncowe", "formatPl"):
        if not isinstance(s["wyniki"][klucz], bool):
            blad(f'"wyniki.{klucz}" to true albo false')

    if not isinstance(s["parametry"], dict):
        blad('"parametry" musi być obiektem { "id parametru": liczba }')

    if s["anomalie"] is not None and not isinstance(s["anomalie"], list):
        blad('"anomalie" musi być listą { "start": "RRRR-MM-DD", "dni": n, "wartosc": °C }')

    if not isinstance(s["edycje"], list) or not all(isinstance(e, dict) for e in s["edycje"]):
        blad('"edycje" musi być listą obiektów { ... }')

    if s["pogoda"] != "losowa" and not isinstance(s["pogoda"], dict):
        blad('"pogoda" to "losowa" albo { "zachmurzenie": ..., "wiatr": ... }')

    s["tury"] = int(s["tury"])
    return s


def _pola_edycji(m, edycja):
    """{"pola": [indeksy]}, {"prostokat": {"wiersze": [od, do], "kolumny":
    [od, do]}} (włącznie) albo {"dzielnica": nazwa lub id}. Dodatkowe "zTerenu"
    (typ albo lista typów) zostawia tylko pola o takim terenie dominującym."""
    if sum(klucz in edycja for klucz in ("pola", "prostokat", "dzielnica")) != 1:
        raise BladScenariusza('podaj jedno z: "pola", "prostokat", "dzielnica"')

    if "dzielnica" in edycja:
        pola = _pola_dzielnicy(m, edycja["dzielnica"])
    else:
        pola = _pola_z_siatki(edycja, m.n)

    if "zTerenu" not in edycja:
        return pola

    typy = edycja["zTerenu"] if isinstance(edycja["zTerenu"], list) else [edycja["zTerenu"]]

    for typ in typy:
        if not isinstance(typ, str) or typ not in m.tereny:
            raise BladScenariusza(f'nieznany teren w "zTerenu": {typ!r}')

    pola = [i for i in pola if m.miasto[i].teren["id"] in typy]

    if not pola:
        raise BladScenariusza(f'żadne z wybranych pól nie ma terenu {" / ".join(typy)}')

    return pola


def _pola_dzielnicy(m, szukana):
    """Numery pól dzielnicy podanej nazwą albo id."""
    pasujace = [d for d in m.dzielnice if szukana in (d.id, d.nazwa) and szukana != ""]

    if not pasujace:
        dostepne = ", ".join(f"{_nazwa_dzielnicy(d)} (id {d.id})" for d in m.dzielnice)
        raise BladScenariusza(f"nie ma dzielnicy {szukana!r}; dostępne: {dostepne or 'miasto nie ma dzielnic'}")

    if len(pasujace) > 1:
        raise BladScenariusza(f"kilka dzielnic ma nazwę {szukana!r}; podaj id: "
                              + ", ".join(str(d.id) for d in pasujace))

    pola = [i for i, pole in enumerate(m.miasto) if pole.dzielnica == pasujace[0].id]

    if not pola:
        raise BladScenariusza(f"dzielnica {szukana!r} nie ma pól")

    return pola


def _nazwa_dzielnicy(dzielnica):
    return dzielnica.nazwa or f"{dzielnica.typ} {dzielnica.numer}"


def _pola_z_siatki(edycja, n):
    if isinstance(edycja.get("pola"), list):
        for i in edycja["pola"]:
            if not jest_calkowita(i) or not 0 <= i < n * n:
                raise BladScenariusza(f"pole {i} jest poza siatką 0..{n * n - 1}")

        return [int(i) for i in edycja["pola"]]

    if isinstance(edycja.get("prostokat"), dict):
        _sprawdz_pola(edycja["prostokat"], POLA_PROSTOKATA, "prostokat")

    try:
        w0, w1 = edycja["prostokat"]["wiersze"]
        k0, k1 = edycja["prostokat"]["kolumny"]
    except (KeyError, TypeError, ValueError):
        raise BladScenariusza('"pola" to lista numerów, a "prostokat" to { "wiersze": [od, do], "kolumny": [od, do] }') from None

    if not all(jest_calkowita(x) and 0 <= x < n for x in (w0, w1, k0, k1)) or w0 > w1 or k0 > k1:
        raise BladScenariusza(f"prostokąt poza siatką 0..{n - 1}")

    return [w * n + k for w in range(int(w0), int(w1) + 1) for k in range(int(k0), int(k1) + 1)]


# ---------------------------------------------------------------------
# Jedna symulacja (jedno ziarno)
# ---------------------------------------------------------------------

def symuluj(s, ziarno):
    """Zwraca słownik: przebieg, dzielnice i pola (listy wierszy CSV), iteracje_rozruchu,
    parametry (zmienione), rozmiar (bok siatki)."""
    try:
        return _symuluj(s, ziarno)
    except (BladModelu, BladScenariusza) as e:
        raise BladScenariusza(f"{s['plik']}: {e}") from e


def _symuluj(s, ziarno):
    m = Model()

    # Parametry przed budową miasta, bo wpływają też na losowane wysokości.
    m.zastosuj_parametry(s["parametry"])
    _zbuduj_miasto(m, s, ziarno)

    # Data tury 0 (domyślnie: z pliku mapy, gotowego miasta albo DATA_STARTOWA).
    if s["dataStartowa"] is not None:
        if not poprawna_data(s["dataStartowa"]):
            raise BladScenariusza(f'"dataStartowa" musi być datą RRRR-MM-DD (jest {s["dataStartowa"]!r})')

        if not w_kalendarzu(s["dataStartowa"], s["tury"]):
            raise BladScenariusza(f'symulacja od {s["dataStartowa"]} przez {s["tury"]} dni wykracza poza lata '
                                  f'{m.config["MIN_ROK"]}–{m.config["MAKS_ROK"]}')

        m.data_startowa = s["dataStartowa"]

    # Edycje (np. wariant B: park zamiast zabudowy).
    for nr, edycja in enumerate(s["edycje"], 1):
        try:
            _zastosuj_edycje(m, edycja)
        except (BladModelu, BladScenariusza) as e:
            raise BladScenariusza(f"edycja {nr}: {e}") from e

    # Anomalie zastępują listę z pliku mapy albo gotowego miasta; [] ją usuwa.
    if s["anomalie"] is not None:
        for nr, opis in enumerate(s["anomalie"], 1):
            if isinstance(opis, dict):
                _sprawdz_pola(opis, POLA_ANOMALII, f"anomalie (nr {nr})")

                if isinstance(opis.get("pogoda"), dict):
                    _sprawdz_pola(opis["pogoda"], POLA_POGODY, f"anomalie (nr {nr}), pogoda")

        m.ustaw_anomalie(s["anomalie"])

    # Pogoda po dacie i anomaliach, bo od nich zależy pogoda tury 0. Losowa też
    # wymaga losowania od nowa: mapa z pliku pamięta pogodę dnia zapisu (czasem
    # ustawioną ręcznie), a gotowe miasto — pogodę swojej daty startowej.
    if s["pogoda"] == "losowa":
        m.odblokuj_klimat()
    else:
        _sprawdz_pola(s["pogoda"], POLA_POGODY, "pogoda")

        try:
            m.ustaw_klimat(s["pogoda"].get("zachmurzenie"), s["pogoda"].get("wiatr"))
        except BladModelu as e:
            raise BladScenariusza(f"{e}; dozwolone: zachmurzenie {'/'.join(m.zachmurzenie)}, "
                                  f"wiatr {'/'.join(m.wiatr)}") from e

    # Stan początkowy = stan ustalony miasta PO edycjach i przy pogodzie
    # scenariusza, więc tura 0 nie zawiera stanu przejściowego.
    for pole in m.miasto:
        pole.historia = []

    m.historia_miasta = []
    m.rozruch()

    przebieg = [_wiersz_przebiegu(m)]
    dzielnice = _wiersze_dzielnic(m)

    for _ in range(s["tury"]):
        m.nastepna_tura()
        przebieg.append(_wiersz_przebiegu(m))
        dzielnice += _wiersze_dzielnic(m)

    return {
        "przebieg": przebieg,
        "dzielnice": dzielnice,
        "pola": _wiersze_pol(m),
        "iteracje_rozruchu": m.iteracje_rozruchu,
        "parametry": dict(m.zmienione_parametry),
        "rozmiar": m.n,
    }


def _zbuduj_miasto(m, s, ziarno):
    """Miasto z siatki QGIS, z pliku zapisu, gotowe, z udziałów albo losowe."""
    miasto = s["miasto"]
    katalog = s["plik"].parent      # ścieżki względem pliku scenariusza

    if "qgis" in miasto:
        try:
            tekst = (katalog / miasto["qgis"]).read_text(encoding="utf-8-sig")
        except (OSError, ValueError) as e:
            raise BladScenariusza(f"nie można odczytać siatki QGIS {miasto['qgis']} ({e})") from e

        m.importuj_z_qgis(tekst, miasto["qgis"], ziarno=ziarno)

    elif "plik" in miasto:
        try:
            mapa = wczytaj_json((katalog / miasto["plik"]).read_text(encoding="utf-8-sig"))
        except (OSError, ValueError) as e:
            raise BladScenariusza(f"nie można wczytać mapy {miasto['plik']} ({e})") from e

        # Starsze mapy (wersje 1–2) nie mają ziarna. odtworz_stan() losuje wtedy
        # nowe, więc ten sam scenariusz dawałby za każdym razem inny wynik.
        if isinstance(mapa, dict) and not mapa.get("losowanie"):
            mapa["losowanie"] = {"ziarno": ziarno, "licznikEdycji": 0}

        m.odtworz_stan(mapa)

        # Parametry scenariusza mają pierwszeństwo przed parametrami z pliku,
        # a ziarno scenariusza zastępuje ziarno z pliku: decyduje o pogodzie.
        m.zastosuj_parametry({**m.zmienione_parametry, **s["parametry"]})
        m.ustaw_ziarno(ziarno)
        m.tura = 0
        m.historia_miasta = []

    elif "gotowe" in miasto:
        if miasto["gotowe"] not in [g["id"] for g in GOTOWE_MIASTA]:
            raise BladScenariusza(f"nieznane gotowe miasto {miasto['gotowe']!r}; dozwolone: "
                                  + ", ".join(g["id"] for g in GOTOWE_MIASTA))

        m.wczytaj_gotowe_miasto(miasto["gotowe"], ziarno, rozmiar=miasto.get("rozmiar"))

    else:
        m.nowa_symulacja(miasto.get("udzialy"), ziarno, miasto.get("rozmiar"))


def _zastosuj_edycje(m, edycja):
    _sprawdz_pola(edycja, POLA_EDYCJI)

    if "teren" in edycja and "pokrycie" in edycja:
        raise BladScenariusza('podaj "teren" albo "pokrycie", nie oba')

    # Tylko z "pokrycie": "teren" to nowa zabudowa, więc wysokość jest losowana zawsze.
    zachowaj_wysokosc = edycja.get("zachowajWysokosc", False)

    if "zachowajWysokosc" in edycja and "pokrycie" not in edycja:
        raise BladScenariusza('"zachowajWysokosc" działa tylko z "pokrycie"')

    if not isinstance(zachowaj_wysokosc, bool):
        raise BladScenariusza(f'"zachowajWysokosc" to true albo false (jest {zachowaj_wysokosc!r})')

    pola = _pola_edycji(m, edycja)

    if "teren" in edycja:
        m.zmien_teren(pola, edycja["teren"])
    elif "pokrycie" in edycja:
        m.zastosuj_pokrycie(pola, edycja["pokrycie"], zachowaj_wysokosc)
    elif "materialy" not in edycja:
        raise BladScenariusza('podaj "teren", "pokrycie" albo "materialy"')

    # Materiały po terenie / pokryciu, więc można je podać w jednej edycji.
    if "materialy" in edycja:
        try:
            m.zmien_materialy(pola, edycja["materialy"])
        except BladModelu as e:
            dozwolone = ", ".join(f"{rodzaj}: {'/'.join(lista)}" for rodzaj, lista in m.materialy.items())
            raise BladScenariusza(f'niepoprawne "materialy" ({e}); dozwolone: {dozwolone}') from e


def _wiersz_przebiegu(m):
    dzien = m.kalendarz()
    st = m.statystyki
    skladniki = m.miasto[0].skladniki

    return {
        "ziarno": m.ziarno,
        "tura": m.tura,
        "data": dzien.data,
        "rok": dzien.rok,
        "pora": dzien.pora,
        "czesc_pory": dzien.faza,
        "zachmurzenie": m.klimat.zachmurzenie,
        "wiatr": m.klimat.wiatr,
        "tlo_C": skladniki["baza"],               # tło klimatyczne dnia
        "anomalia_C": skladniki["anomalia"],      # anomalia synoptyczna dnia
        "odniesienie_C": st["odniesienie"],       # teren podmiejski (brzeg siatki)
        "srednia_C": st["srednia"],
        "deltaT_C": st["delta_srednia"],          # intensywność UHI: miasto − teren podmiejski
        "min_C": st["min"],
        "max_C": st["max"],
        "przegrzane_pola": st["przegrzane"],
        "przegrzane_procent": st["procent_przegrzanych"],
        "dzien_C": st["srednia_dnia"],            # średnia z maksimów dobowych pól
        "deltaT_dzien_C": st["delta_dnia"],
        "noc_C": st["srednia_nocy"],              # średnia z minimów dobowych pól
        "deltaT_noc_C": st["delta_nocy"],
        "upalne_pola": st["upalne"],
        "tropikalne_pola": st["tropikalne"],
    }


def _wiersze_dzielnic(m):
    """Wiersz na każdą niepustą dzielnicę; pola bez dzielnicy są pominięte."""
    odniesienie = m.statystyki["odniesienie"]
    wiersze = []

    for d in m.dzielnice:
        st = m.statystyki_dzielnic["dzielnice"][d.id]

        if st is None:
            continue

        wiersze.append({
            "ziarno": m.ziarno,
            "tura": m.tura,
            "data": m.kalendarz().data,
            "dzielnica_id": d.id,
            "dzielnica": _nazwa_dzielnicy(d),
            "typ": d.typ,
            "pola": st["liczba_pol"],
            "srednia_C": st["srednia"],
            "deltaT_C": st["srednia"] - odniesienie,      # dzielnica − teren podmiejski
            "min_C": st["min"],
            "max_C": st["max"],
            "przegrzane_pola": st["przegrzane"],
            "zielen_procent": st["powierzchnie"]["zielen"],
            "woda_procent": st["powierzchnie"]["woda"],
            "uszczelniona_procent": st["powierzchnie"]["uszczelniona"],
            "dzien_C": st["srednia_dnia"],
            "deltaT_dzien_C": st["srednia_dnia"] - m.statystyki["odniesienie_dnia"],
            "noc_C": st["srednia_nocy"],
            "deltaT_noc_C": st["srednia_nocy"] - m.statystyki["odniesienie_nocy"],
            "upalne_pola": st["upalne"],
            "tropikalne_pola": st["tropikalne"],
        })

    return wiersze


def _wiersze_pol(m):
    """x_m, y_m — środek pola w metrach: początek w lewym dolnym rogu siatki,
    x na wschód, y na północ. x_uklad, y_uklad — to samo w układzie mapy
    zaimportowanej z QGIS; puste, gdy mapa nie ma georeferencji."""
    n = m.n
    bok = m.config["ROZMIAR_POLA_M"]
    odniesienie = m.statystyki["odniesienie"]
    geo = m.georeferencja
    wiersze = []

    for i, pole in enumerate(m.miasto):
        wiersz, kolumna = divmod(i, n)

        wiersze.append({
            "ziarno": m.ziarno,
            "pole": i,
            "wiersz": wiersz,
            "kolumna": kolumna,
            "x_m": (kolumna + 0.5) * bok,
            "y_m": (n - wiersz - 0.5) * bok,
            "x_uklad": geo["x0"] + (kolumna + 0.5) * geo["rozmiarPola"] if geo else "",
            "y_uklad": geo["y0"] - (wiersz + 0.5) * geo["rozmiarPola"] if geo else "",
            "teren": pole.teren["id"],
            "pokrycie": " ".join(f"{typ}:{_krotko(p)}" for typ, p in pole.pokrycie.items()),
            "wysokosc_m": pole.wysokosc,
            "dzielnica": "" if pole.dzielnica is None else pole.dzielnica,
            "temperatura_C": pole.temperatura,
            "deltaT_C": pole.temperatura - odniesienie,
            "docelowa_C": pole.skladniki["docelowa"],
            "dach": pole.materialy["dach"],
            "nawierzchnia": pole.materialy["nawierzchnia"],
            "elewacja": pole.materialy["elewacja"],
            "wplyw_materialow_C": pole.skladniki["materialy"],
            "dzien_C": pole.temperatura_dnia,
            "deltaT_dzien_C": pole.temperatura_dnia - m.statystyki["odniesienie_dnia"],
            "noc_C": pole.temperatura_nocy,
            "deltaT_noc_C": pole.temperatura_nocy - m.statystyki["odniesienie_nocy"],
        })

    return wiersze


# ---------------------------------------------------------------------
# Zapis wyników
# ---------------------------------------------------------------------

def _krotko(x):
    """Liczba jak w JS: 70.0 -> "70", 70.25 -> "70.25"."""
    return str(int(x) if jest_calkowita(x) else x)


def do_csv(wiersze, format_pl=False):
    """format_pl: separator ";" i przecinek dziesiętny (polski Excel).
    Domyślnie "," i kropka (Python, R, QGIS)."""
    if not wiersze:
        return ""

    sep = ";" if format_pl else ","

    def komorka(v):
        if jest_liczba(v):
            tekst = str(int(v)) if jest_calkowita(v) else na_stale(v, 4)
            tekst = tekst.replace(".", ",") if format_pl else tekst
        else:
            tekst = str(v)

        # W cudzysłów tylko komórki z separatorem, cudzysłowem lub końcem linii.
        if re.search(f'[{sep}"\r\n]', tekst):
            return '"' + tekst.replace('"', '""') + '"'

        return tekst

    linie = [sep.join(wiersze[0])] + [sep.join(komorka(v) for v in w.values()) for w in wiersze]
    return "\r\n".join(linie) + "\r\n"


def _wersja_modelu():
    def git(*argumenty):
        return subprocess.run(["git", *argumenty], cwd=KATALOG_PROJEKTU, check=True,
                              capture_output=True, text=True, encoding="utf-8").stdout.strip()

    try:
        return {"commit": git("rev-parse", "--short", "HEAD"),
                "niezapisaneZmianyModelu": bool(git("status", "--porcelain", "--", "uhi"))}
    except (OSError, subprocess.CalledProcessError):
        return {"commit": None, "niezapisaneZmianyModelu": None}


def _wzgledna(sciezka):
    try:
        return sciezka.resolve().relative_to(KATALOG_PROJEKTU)
    except ValueError:
        return sciezka.resolve()


def uruchom_scenariusz(plik, katalog_wynikow=None):
    """Liczy wszystkie ziarna scenariusza i zapisuje wyniki. Zwraca folder wyników."""
    s = wczytaj_scenariusz(plik)
    start = time.perf_counter()
    symulacje = [symuluj(s, ziarno) for ziarno in s["ziarna"]]
    sekundy = time.perf_counter() - start

    przebieg = [w for wynik in symulacje for w in wynik["przebieg"]]
    dzielnice = [w for wynik in symulacje for w in wynik["dzielnice"]]
    pola = [w for wynik in symulacje for w in wynik["pola"]]

    katalog = KATALOG_PROJEKTU / (katalog_wynikow or s["wyniki"]["katalog"]) / s["nazwa"]
    katalog.mkdir(parents=True, exist_ok=True)

    def zapisz(nazwa, tekst):
        (katalog / nazwa).write_bytes(tekst.encode("utf-8"))      # bez zmiany końców linii

    zapisz("przebieg.csv", do_csv(przebieg, s["wyniki"]["formatPl"]))

    if dzielnice:
        zapisz("dzielnice.csv", do_csv(dzielnice, s["wyniki"]["formatPl"]))
    else:
        (katalog / "dzielnice.csv").unlink(missing_ok=True)      # z poprzedniego uruchomienia

    if s["wyniki"]["polaKoncowe"]:
        zapisz("pola_koncowe.csv", do_csv(pola, s["wyniki"]["formatPl"]))

    wersja = _wersja_modelu()
    model = Model()
    rozmiar = symulacje[-1]["rozmiar"]
    metadane = {
        "scenariusz": s["dane"],
        "plikScenariusza": str(_wzgledna(s["plik"])),
        "model": wersja,
        "parametryZmienione": symulacje[-1]["parametry"],      # różne od domyślnych; {} = bez zmian
        "siatka": {"pola": f"{rozmiar} x {rozmiar}", "rozmiarPolaM": model.config["ROZMIAR_POLA_M"]},
        "python": platform.python_version(),
        "uruchomiono": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "czasSekundy": round(sekundy, 3),
        "iteracjeRozruchu": [wynik["iteracje_rozruchu"] for wynik in symulacje],
    }
    zapisz("metadane.json", json.dumps(metadane, ensure_ascii=False, indent=2) + "\n")

    srednia = suma(w["srednia_C"] for w in przebieg) / len(przebieg)
    print(f"✔ {s['nazwa']}: {len(s['ziarna'])} ziaren × {s['tury']} tur, średnia {srednia:.2f}°C, "
          f"{sekundy:.1f} s -> {_wzgledna(katalog)}")

    if wersja["niezapisaneZmianyModelu"]:
        print("  ⚠ model ma niezapisane zmiany (git) — wynik nie będzie odtwarzalny z commita", file=sys.stderr)

    return katalog


def main(argumenty=None):
    # Konsola Windows bywa ustawiona na stronę kodową bez polskich znaków i ✔.
    for strumien in (sys.stdout, sys.stderr):
        if hasattr(strumien, "reconfigure"):
            strumien.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(
        prog="python -m uhi",
        description="Symulator miejskiej wyspy ciepła. Bez scenariuszy: mapa w przeglądarce. "
                    "Ze scenariuszami JSON: serie symulacji z wynikami w plikach CSV.")
    parser.add_argument("scenariusze", nargs="*", metavar="scenariusz.json")
    parser.add_argument("--port", type=int, help="port serwera mapy (domyślnie pierwszy wolny od 8765)")
    parser.add_argument("--bez-przegladarki", action="store_true", help="nie otwieraj przeglądarki")
    parser.add_argument("--wyniki", metavar="FOLDER",
                        help='folder wyników zamiast podanego w scenariuszu (domyślnie "wyniki")')
    opcje = parser.parse_args(argumenty)

    if not opcje.scenariusze:
        from .serwer import uruchom
        return uruchom(opcje.port, otworz=not opcje.bez_przegladarki)

    bledy = 0

    for plik in opcje.scenariusze:
        try:
            uruchom_scenariusz(plik, opcje.wyniki)
        except BladScenariusza as e:
            bledy += 1
            print(f"✘ {e}", file=sys.stderr)

    return 1 if bledy else 0
