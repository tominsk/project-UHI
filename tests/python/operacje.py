"""Wykonuje przypadki z wzorce/przypadki.json: { nazwa, operacje: [[operacja, argument, ...], ...] }.

    python tests/python/operacje.py      # przelicza wzorce/wyniki.json po celowej zmianie modelu
"""

import json
import sys
from pathlib import Path

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from uhi import BladModelu, Model

PROJEKT = Path(__file__).resolve().parents[2]


def _tury(m, ile):
    for _ in range(ile):
        m.nastepna_tura()


def _data_startowa(m, data):
    m.data_startowa = data
    m.resetuj_do_tury_zero()


def _zapis_odczyt(m, zmiany=None, zmiany_pol=None):
    plik = json.loads(json.dumps(m.serializuj_stan()))

    def podmien(obiekt, nowe):
        for klucz, wartosc in (nowe or {}).items():
            if wartosc is None:
                obiekt.pop(klucz, None)
            else:
                obiekt[klucz] = wartosc

    podmien(plik, zmiany)

    if isinstance(plik.get("miasto"), list):
        for pole in plik["miasto"]:
            podmien(pole, zmiany_pol)

    m.odtworz_stan(plik)


def _import_qgis(m, plik, ziarno, zamiany=()):
    tekst = (PROJEKT / plik).read_bytes().decode("utf-8")

    for stary, nowy in zamiany:
        tekst = tekst.replace(stary, nowy)

    m.importuj_z_qgis(tekst, plik, ziarno=ziarno)


OPERACJE = {
    "nowaSymulacja": lambda m, udzialy, ziarno: m.nowa_symulacja(udzialy, ziarno),
    "gotoweMiasto": lambda m, id_miasta, ziarno: m.wczytaj_gotowe_miasto(id_miasta, ziarno),
    "tury": _tury,
    "nastepnaPora": Model.zmien_pore_roku,
    "reset": Model.resetuj_do_tury_zero,
    "dataStartowa": _data_startowa,
    "teren": Model.zmien_teren,
    "pokrycie": Model.zastosuj_pokrycie,
    "materialy": Model.zmien_materialy,
    "cofnij": Model.cofnij,
    "ponow": Model.ponow,
    "utworzDzielnice": Model.utworz_dzielnice,
    "usunDzielnice": Model.usun_dzielnice,
    "przypiszDzielnice": Model.przypisz_dzielnice,
    "pogoda": Model.ustaw_klimat,
    "pogodaLosowa": Model.odblokuj_klimat,
    "dodajAnomalie": lambda m, opis: m.dodaj_anomalie(**{"dni": None, "wartosc": None, **opis}),
    "zmienAnomalie": lambda m, id_anomalii, zmiany: m.zmien_anomalie(id_anomalii, **zmiany),
    "zakonczAnomalie": Model.zakoncz_anomalie_dzis,
    "usunAnomalie": Model.usun_anomalie,
    "parametry": Model.zastosuj_parametry,
    "zapisOdczyt": _zapis_odczyt,
    "importQgis": _import_qgis,
}


def _ocena(m, nazwa, argumenty):
    """True albo powód odrzucenia operacji."""
    try:
        return OPERACJE[nazwa](m, *argumenty) is not False
    except BladModelu as e:
        return e.klucz


def _skrot(m):
    st = m.statystyki

    return st and [m.tura, m.kalendarz().data, m.klimat.zachmurzenie, m.klimat.wiatr, m.anomalia_dnia(),
                   st["srednia"], st["odniesienie"], st["min"], st["max"]]


def wykonaj(przypadek, pelne=False):
    m = Model()
    m.config["MAKS_HISTORIA_MIASTA"] = 100      # limit z czasu, gdy powstały wzorce
    kroki = [[_ocena(m, nazwa, argumenty), _skrot(m)] for nazwa, *argumenty in przypadek["operacje"]]
    zapis = m.serializuj_stan()

    if not pelne:
        pola = zapis["miasto"]
        zapis["miasto"] = {
            "teren": " ".join(p["teren"] for p in pola),
            "materialy": " ".join(f"{p['materialy']['dach']}/{p['materialy']['nawierzchnia']}" for p in pola),
            "wysokosc": [p["wysokosc"] for p in pola],
            "district": [p["district"] for p in pola],
            "temperatura": [p["temperatura"] for p in pola],
            "historiaPola0": pola[0]["historiaTemperatur"],
        }

    grupy = [*m.statystyki_dzielnic["dzielnice"].values(), m.statystyki_dzielnic["bez_dzielnicy"]]

    return {
        "nazwa": przypadek["nazwa"],
        "kroki": kroki,
        "iteracjeRozruchu": m.iteracje_rozruchu,
        "sredniaWysokoscZabudowy": m.statystyki["srednia_wysokosc_zabudowy"],
        "udzialTerenu": m.statystyki["udzial_terenu"],
        "dzielnice": [s and [s["liczba_pol"], s["roznica_do_miasta"], s["powierzchnie"]] for s in grupy],
        "zapis": zapis,
    }


def roznice(a, b, tolerancja, sciezka=""):
    """Lista różnic między strukturami; liczby równe z podaną tolerancją."""
    liczby = (int, float)

    if isinstance(a, liczby) and isinstance(b, liczby) and not isinstance(a, bool) and not isinstance(b, bool):
        return [] if abs(a - b) <= tolerancja else [f"{sciezka}: {a} != {b}"]

    if isinstance(a, dict) and isinstance(b, dict):
        if list(a) != list(b):
            return [f"{sciezka}: klucze {list(a)} != {list(b)}"]

        return [r for klucz in a for r in roznice(a[klucz], b[klucz], tolerancja, f"{sciezka}.{klucz}")]

    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{sciezka}: długość {len(a)} != {len(b)}"]

        return [r for i, (x, y) in enumerate(zip(a, b)) for r in roznice(x, y, tolerancja, f"{sciezka}[{i}]")]

    return [] if a == b and type(a) is type(b) else [f"{sciezka}: {a!r} != {b!r}"]


def _zaokraglij(wartosc):
    """9 miejsc po przecinku: mniejszy plik, a test i tak ma tolerancję."""
    if isinstance(wartosc, dict):
        return {klucz: _zaokraglij(v) for klucz, v in wartosc.items()}

    if isinstance(wartosc, (list, tuple)):
        return [_zaokraglij(v) for v in wartosc]

    return round(wartosc, 9) if isinstance(wartosc, float) else wartosc


def przelicz_wzorce(katalog=Path(__file__).resolve().parent / "wzorce"):
    przypadki = json.loads((katalog / "przypadki.json").read_text(encoding="utf-8"))
    wiersze = [json.dumps(_zaokraglij(wykonaj(p)), ensure_ascii=False, separators=(",", ":")) for p in przypadki]
    (katalog / "wyniki.json").write_bytes(("[\n" + ",\n".join(wiersze) + "\n]\n").encode("utf-8"))
    print(f"✔ {len(wiersze)} przypadków")


if __name__ == "__main__":
    przelicz_wzorce()
