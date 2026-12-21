"""Model widziany przez stronę w przeglądarce: operacje, stan do wyświetlenia, dane stałe.

Strona (folder javaScript/) niczego nie liczy. Każde kliknięcie to operacja
z OPERACJE, a odpowiedzią jest stan do narysowania (stan_dla_strony). Przesyłaniem
zajmuje się serwer.py; ten plik nic nie wie o HTTP, więc da się go testować wprost.
"""

from base64 import b64encode
from dataclasses import asdict

from . import config, materialy, miasta, teren
from .arkusz import FORMATY, skoroszyt
from .bledy import BladModelu
from .drogi import drogi_z_siatki, wczytaj_drogi
from .klimat import w_kalendarzu
from .liczby import jest_calkowita, jest_liczba
from .losowanie import MAKS_ZIARNO, nowe_ziarno
from .model import Model
from .warianty import MAKS_TUR as MAKS_TUR_WARIANTOW, MAKS_WARIANTOW, MAKS_ZIAREN, uruchom_warianty

# Najwięcej tur w jednej operacji turyDoRaportu. Dłuższe raporty strona liczy
# porcjami, dzięki czemu może pokazywać postęp.
MAKS_TUR_NARAZ = 500

# Seria na wielu ziarnach: najwięcej dni jednego przebiegu (rok przestępny).
MAKS_DNI_SERII = 366


class ZleZapytanie(ValueError):
    """Zapytanie, którego strona nie powinna wysłać (nieznana operacja, brak danych)."""


# ---------------------------------------------------------------------
# Nazwy: w Pythonie srednia_wysokosc, na stronie sredniaWysokosc
# ---------------------------------------------------------------------

def _nazwa_js(nazwa):
    pierwsza, *reszta = nazwa.split("_")
    return pierwsza + "".join(czesc.capitalize() for czesc in reszta)


def _klucze_js(slownik):
    return {_nazwa_js(klucz): wartosc for klucz, wartosc in slownik.items()}


# ---------------------------------------------------------------------
# Dane stałe: typy terenu, materiały, gotowe miasta, opis parametrów
# ---------------------------------------------------------------------

def udzialy_po_rowno(id_typow):
    """Jednakowy udział każdego typu (%), w setnych, z sumą dokładnie 100."""
    podstawa, nadmiar = divmod(10000, len(id_typow))
    return {typ: (podstawa + (i < nadmiar)) / 100 for i, typ in enumerate(id_typow)}


def dane_stale():
    """Wszystko, co strona musi wiedzieć o modelu przed pierwszą operacją."""
    m = Model()

    return {
        "config": {klucz: m.config[klucz] for klucz in (
            "ROZMIAR_MIASTA", "ROZMIARY_MIASTA", "ROZMIAR_POLA_M", "MAKS_DLUGOSC_NAZWY_DZIELNICY")},
        "maksZiarno": MAKS_ZIARNO,
        "typyTerenu": teren.TYPY_TERENU,
        "typyDzielnic": teren.TYPY_DZIELNIC,
        "zachmurzenie": list(config.ZACHMURZENIE),
        "wiatr": list(config.WIATR),
        "materialy": materialy.MATERIALY,
        "powierzchnieTerenu": materialy.POWIERZCHNIE_TERENU,
        "wzorceAnomalii": config.WZORCE_ANOMALII,
        "losoweAnomalie": list(config.LOSOWE_ANOMALIE),
        "limityAnomalii": config.LIMITY_ANOMALII,
        "limitySerii": {"dni": MAKS_DNI_SERII, "ziarna": MAKS_ZIAREN},
        "limityWariantow": {"tury": MAKS_TUR_WARIANTOW, "ziarna": MAKS_ZIAREN, "warianty": MAKS_WARIANTOW},
        "udzialyPoRowno": udzialy_po_rowno([t["id"] for t in m.typy_terenu if teren.moze_byc_polem(t)]),
        "legendaPlanu": miasta.LEGENDA_PLANU,
        "gotoweMiasta": [
            {**{k: g[k] for k in ("id", "ikona", "nazwa", "opis")},
             "plany": {n: "".join(miasta.plan_miasta(g, n)) for n in m.config["ROZMIARY_MIASTA"]}}
            for g in miasta.GOTOWE_MIASTA
        ],
        "parametry": [
            {"id": p.id, "min": p.min, "max": p.max, "jednostka": p.jednostka,
             "calkowita": p.calkowita, "domyslna": m.domyslne_parametry[p.id]}
            for p in m.parametry.values()
        ],
    }


# ---------------------------------------------------------------------
# Stan do narysowania
# ---------------------------------------------------------------------

def _anomalia(a):
    return {"id": a.id, "typ": a.typ, "koniec": a.koniec, **a.do_zapisu()}


def _zrodlo_anomalii(m):
    """Skąd bierze się dzisiejsza anomalia (kolejność jak w Model.anomalia_dnia)."""
    if m.aktywne_anomalie():
        return "wywolana"

    if m.klimat.reczny:
        return "brak"

    return "fala" if m.losowe_anomalie_dnia() else "losowa"


def stan_dla_strony(m):
    dzis = m.kalendarz()
    dzielnice = m.statystyki_dzielnic

    return {
        "rozmiar": m.n,
        "tura": m.tura,
        "kalendarz": {"data": dzis.data, "rok": dzis.rok, "pora": dzis.pora, "faza": dzis.faza},
        "ziarno": m.ziarno,
        "klimat": asdict(m.klimat),
        "parametry": m.zmienione_parametry,
        "georeferencja": m.georeferencja,
        "moznaCofnac": m.mozna_cofnac,
        "moznaPonowic": m.mozna_ponowic,
        "dzielnice": [asdict(d) for d in m.dzielnice],
        "anomalie": [_anomalia(a) for a in m.anomalie],
        "losoweFale": [_anomalia(a) for a in m.losowe_fale_roku(dzis.rok)],
        "anomaliaDnia": {"wartosc": m.anomalia_dnia(), "zrodlo": _zrodlo_anomalii(m)},
        "stanModelu": _klucze_js(m.stan_modelu()),
        "historiaMiasta": m.historia_miasta,
        "statystyki": _klucze_js(m.statystyki),
        "statystykiDzielnic": {
            "dzielnice": {id_dzielnicy: stat and _klucze_js(stat)
                          for id_dzielnicy, stat in dzielnice["dzielnice"].items()},
            "bezDzielnicy": dzielnice["bez_dzielnicy"] and _klucze_js(dzielnice["bez_dzielnicy"]),
        },
        "miasto": [
            {
                "teren": pole.teren["id"],
                "pokrycie": pole.pokrycie,
                "materialy": pole.materialy,
                "wysokosc": pole.wysokosc,
                "district": pole.dzielnica,
                "wCieniu": pole.w_cieniu,
                "temperatura": pole.temperatura,
                "temperaturaDnia": pole.temperatura_dnia,
                "temperaturaNocy": pole.temperatura_nocy,
                "skladniki": pole.skladniki,
                "historiaTemperatur": pole.historia,
            }
            for pole in m.miasto
        ],
    }


def wiersz_raportu(m):
    """Jedna tura w raporcie CSV (nazwy i format liczb zależą od języka — robi to strona)."""
    dzis = m.kalendarz()
    s = m.statystyki

    return {
        "ziarno": m.ziarno, "tura": m.tura, "data": dzis.data, "pora": dzis.pora, "faza": dzis.faza,
        "zachmurzenie": m.klimat.zachmurzenie, "wiatr": m.klimat.wiatr,
        "tlo": m.tlo_klimatyczne(), "odniesienie": s["odniesienie"],
        "srednia": s["srednia"], "deltaSrednia": s["delta_srednia"], "min": s["min"], "max": s["max"],
        "przegrzane": s["przegrzane"], "procentPrzegrzanych": s["procent_przegrzanych"],
        "sredniaDnia": s["srednia_dnia"], "deltaDnia": s["delta_dnia"],
        "sredniaNocy": s["srednia_nocy"], "deltaNocy": s["delta_nocy"],
        "upalne": s["upalne"], "tropikalne": s["tropikalne"],
    }


# ---------------------------------------------------------------------
# Operacje: funkcja(model, argumenty ze strony) -> dodatkowe dane odpowiedzi albo None
# ---------------------------------------------------------------------

def _nowa(m, udzialy=None, ziarno=None, rozmiar=None):
    m.nowa_symulacja(udzialy, ziarno, rozmiar)


def _cofnij(m):
    m.cofnij()


def _ponow(m):
    m.ponow()


def _utworz_dzielnice(m, typ, nazwa="", pola=()):
    return {"id": m.utworz_dzielnice(typ, nazwa, pola).id}


def _zmien_dzielnice(m, id, nazwa, kolor):
    m.zmien_dzielnice(id, nazwa, kolor)


def _wklej(m, pola, wzor):
    if not isinstance(wzor, dict) or set(wzor) != {"pokrycie", "materialy", "wysokosc"}:
        raise ZleZapytanie("wzor: pokrycie, materialy, wysokosc")

    m.wklej_pole(pola, **wzor)


def _usun_dzielnice(m, id):
    return {"uwolnione": m.usun_dzielnice(id)}


def _dodaj_anomalie(m, dni=None, wartosc=None, start=None, pogoda=None):
    return {"id": m.dodaj_anomalie(dni, wartosc, start, pogoda)}


def _zmien_anomalie(m, id, zmiany):
    if not isinstance(zmiany, dict) or not set(zmiany) <= {"start", "dni", "wartosc", "pogoda"}:
        raise BladModelu("anomalyBad")

    m.zmien_anomalie(id, **zmiany)


def _ziarno(m, ziarno):
    # Ta sama mapa z inną pogodą, od tury 0 (np. siatka z QGIS z ziarnem z raportu).
    m.ustaw_ziarno(ziarno)
    m.resetuj_do_tury_zero()


def _parametry(m, zmiany):
    # Nowe parametry działają od stanu ustalonego, jak po wygenerowaniu miasta.
    m.zastosuj_parametry(zmiany)
    m.resetuj_do_tury_zero()


def _historia_pol(m, pola):
    """Długa historia wybranych pól: {numer pola: [[tura, średnia, amplituda], ...]}."""
    return {str(i): m.historia_pol.pole(i) for i in (m._sprawdz_pola(pola) if pola else [])}


def _zapisz(m, pola=()):
    """Mapa do pliku. pola: przypięte na stronie, zapisywane z całą historią."""
    dane = m.serializuj_stan()

    if pola:
        dane["historiaPol"] = _historia_pol(m, pola)

    return {"dane": dane}


def _wczytaj(m, dane):
    # Plik z temperaturami nie potrzebuje rozruchu: strona ma wtedy pokazać 0,
    # a nie liczbę iteracji z poprzedniego miasta.
    poprzednie, m.iteracje_rozruchu = m.iteracje_rozruchu, 0

    try:
        return {"naprawione": m.odtworz_stan(dane)}
    except BladModelu:
        m.iteracje_rozruchu = poprzednie
        raise


def _importuj(m, tekst, nazwa=""):
    raport = m.importuj_z_qgis(tekst, nazwa)
    raport["drogi"] = drogi_z_siatki(raport["drogi"], m.georeferencja, m.n)
    return {"raport": _klucze_js(raport)}


def _tury_do_raportu(m, ile, od_obecnej=False):
    if not jest_calkowita(ile) or not 1 <= ile <= MAKS_TUR_NARAZ:
        raise ZleZapytanie(f"ile: liczba całkowita od 1 do {MAKS_TUR_NARAZ}")

    wiersze = [wiersz_raportu(m)] if od_obecnej else []

    while len(wiersze) < ile:
        m.nastepna_tura()
        wiersze.append(wiersz_raportu(m))

    return {"wiersze": wiersze}


def _przebieg_ziarna(m, dni, ziarno=None):
    """Jeden przebieg serii: to samo miasto od tury 0 z pogodą z podanego (albo
    nowego losowego) ziarna. Liczy na kopii, więc model strony się nie zmienia.
    Pogoda jest zawsze losowa: ustawiona ręcznie byłaby taka sama w każdym
    ziarnie. Wywołane anomalie (fale upałów i mrozów) zostają."""
    if not jest_calkowita(dni) or not 1 <= dni <= MAKS_DNI_SERII or not w_kalendarzu(m.data_startowa, dni - 1):
        raise BladModelu("seriaDni", dni=dni, maks=MAKS_DNI_SERII, data=m.data_startowa)

    kopia = Model()
    kopia.odtworz_stan(m.serializuj_stan())
    kopia.ustaw_ziarno(nowe_ziarno() if ziarno is None else ziarno)
    kopia.klimat.reczny = False
    kopia.resetuj_do_tury_zero()

    return {"wiersze": _tury_do_raportu(kopia, int(dni), od_obecnej=True)["wiersze"]}


def _srednia_dzienna(m, przebiegi):
    """Średnia z ziaren osobno dla każdego dnia. przebiegi — lista odpowiedzi
    przebiegZiarna; wiersze o tym samym numerze to ten sam dzień. Pogody, wiatru
    i numeru ziarna nie da się uśrednić, więc nie ma ich w wyniku."""
    if not przebiegi or len({len(p) for p in przebiegi}) != 1:
        raise ZleZapytanie("przebiegi: niepusta lista przebiegów o tej samej długości")

    wiersze = []

    for dzien in zip(*przebiegi):
        if len({w["data"] for w in dzien}) != 1:
            raise ZleZapytanie("przebiegi: różne daty w tym samym wierszu")

        wiersz = {klucz: dzien[0][klucz] for klucz in ("tura", "data", "pora", "faza")}

        for klucz, wartosc in dzien[0].items():
            if klucz not in wiersz and klucz != "ziarno" and jest_liczba(wartosc):
                wiersz[klucz] = sum(w[klucz] for w in dzien) / len(dzien)

        wiersze.append(wiersz)

    return {"wiersze": wiersze}


def _skoroszyt(m, arkusze):
    """Plik Excela (arkusz.py) w base64, bo odpowiedzi serwera to JSON."""
    if not arkusze or any(k["format"] not in FORMATY for a in arkusze for k in a["kolumny"]):
        raise ZleZapytanie(f"arkusze: niepusta lista, formaty kolumn: {', '.join(FORMATY)}")

    return {"plik": b64encode(skoroszyt(arkusze)).decode("ascii")}


def _warianty(m, obszar, warianty, ziarna, tury):
    """Warianty obszaru (warianty.py) liczone od miasta takiego, jak jest teraz.
    Model strony się nie zmienia. Oprócz tabel: średnia ΔT obszaru z ziaren
    w każdej turze, dla wykresu ({wariant: [ΔT tury 0, 1, ...]})."""
    wynik = uruchom_warianty(m.serializuj_stan(), obszar, warianty, ziarna, tury)
    srednie = {}

    for w in wynik["przebieg"]:
        srednie.setdefault(w["wariant"], [[] for _ in range(tury + 1)])[w["tura"]].append(w["deltaT_obszaru_C"])

    wynik["srednie"] = {nazwa: [sum(t) / len(t) for t in tury_wariantu] for nazwa, tury_wariantu in srednie.items()}
    return wynik


def _podglad_udzialow(m, udzialy, rozmiar=None):
    m.sprawdz_udzialy(udzialy)
    return {"liczby": m.rozdziel_pola(udzialy, m._sprawdz_rozmiar(rozmiar) ** 2)}


# Operacje zmieniające model — odpowiedź zawiera nowy stan.
OPERACJE = {
    "nowaSymulacja": _nowa,
    "gotoweMiasto": lambda m, id, jezyk="pl", rozmiar=None: m.wczytaj_gotowe_miasto(id, jezyk=jezyk, rozmiar=rozmiar),
    "wczytaj": _wczytaj,
    "importuj": _importuj,
    "nastepnaTura": Model.nastepna_tura,
    "nastepnaPora": Model.zmien_pore_roku,
    "resetuj": Model.resetuj_do_tury_zero,
    "ziarno": _ziarno,
    "teren": lambda m, pola, typ: m.zmien_teren(pola, typ),
    "pokrycie": lambda m, pola, pokrycie: m.zastosuj_pokrycie(pola, pokrycie),
    "materialy": lambda m, pola, zmiana: m.zmien_materialy(pola, zmiana),
    "wysokosc": lambda m, pola, wysokosc: m.zmien_wysokosc(pola, wysokosc),
    "wklej": _wklej,
    "cofnij": _cofnij,
    "ponow": _ponow,
    "utworzDzielnice": _utworz_dzielnice,
    "zmienDzielnice": _zmien_dzielnice,
    "usunDzielnice": _usun_dzielnice,
    "przypiszDzielnice": lambda m, pola, id: m.przypisz_dzielnice(pola, id),
    "pogoda": lambda m, zachmurzenie, wiatr: m.ustaw_klimat(zachmurzenie, wiatr),
    "pogodaLosowa": Model.odblokuj_klimat,
    "dodajAnomalie": _dodaj_anomalie,
    "zmienAnomalie": _zmien_anomalie,
    "zakonczAnomalie": lambda m, id: m.zakoncz_anomalie_dzis(id),
    "usunAnomalie": lambda m, id: m.usun_anomalie(id),
    "parametry": _parametry,
    "stan": lambda m: None,
}

# Operacje, których odpowiedź nie zawiera stanu.
OPERACJE_BEZ_STANU = {
    "zapisz": _zapisz,
    "historiaPol": lambda m, pola: {"historia": _historia_pol(m, pola)},
    "drogi": lambda m, tekst: {"drogi": wczytaj_drogi(tekst, m.georeferencja, m.n)},
    "podgladUdzialow": _podglad_udzialow,
    "sprawdzParametry": lambda m, zmiany: m.sprawdz_parametry(zmiany) and None,
    "turyDoRaportu": lambda m, ile, odObecnej=False: _tury_do_raportu(m, ile, odObecnej),
    "warianty": _warianty,
    "przebiegZiarna": _przebieg_ziarna,
    "sredniaDzienna": _srednia_dzienna,
    "skoroszyt": _skoroszyt,
}


def _opis_bledu(e):
    """Klucz tłumaczenia + parametry; przyczyna, gdy jeden błąd wynika z drugiego."""
    opis = {"klucz": e.klucz, "parametry": e.parametry, "komunikat": e.komunikat}

    if isinstance(e.__cause__, BladModelu):
        opis["przyczyna"] = _opis_bledu(e.__cause__)

    return opis


def wykonaj(m, nazwa, argumenty):
    """Wykonuje operację. Zwraca { ok: True, ..., stan } albo { ok: False, klucz, parametry }."""
    funkcja = OPERACJE.get(nazwa) or OPERACJE_BEZ_STANU.get(nazwa)

    if funkcja is None:
        raise ZleZapytanie(f"nieznana operacja „{nazwa}”")

    if not isinstance(argumenty, dict):
        raise ZleZapytanie("argumenty muszą być obiektem")

    try:
        wynik = {"ok": True, **(funkcja(m, **argumenty) or {})}
    except BladModelu as e:
        return {"ok": False, **_opis_bledu(e)}

    if nazwa in OPERACJE:
        wynik["stan"] = stan_dla_strony(m)

    return wynik
