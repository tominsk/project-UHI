"""Warianty jednego obszaru: kilka symulacji tego samego miasta z tymi samymi
ziarnami, różniących się tylko pokryciem (materiałami, wysokością) pól obszaru.

    wynik = uruchom_warianty(
        m.serializuj_stan(),                 # odniesienie: miasto jak teraz
        obszar=[105, 106, 125, 126],         # numery pól obszaru badanego
        warianty=[{"nazwa": "Park", "edycje": [{"pokrycie": {"park": 100}}]}],
        ziarna=[1, 2, 3], tury=30)

Każdy przebieg (wariant × ziarno) zaczyna od kopii odniesienia: ziarno, edycje
wariantu, rozruch (tura 0 = stan ustalony po edycjach), potem tury. Wariant
„odniesienie” (bez edycji) jest liczony zawsze i jest pierwszy w wynikach.
To samo ziarno i ta sama tura to ta sama pogoda, więc zmiana ΔT względem
odniesienia (liczona w parach, jak w porownaj.py) to sam efekt edycji.

Edycja wariantu: {"pola": [...]} (opcjonalnie, domyślnie cały obszar; tylko pola
obszaru) oraz co najmniej jedno z "pokrycie", "wysokosc", "materialy".
Pokrycie nie losuje wysokości (zachowaj_wysokosc), więc warianty nie różnią się
cieniem, chyba że wysokość zmieniono wprost.
"""

from .bledy import BladModelu
from .klimat import w_kalendarzu
from .liczby import jest_calkowita
from .losowanie import poprawne_ziarno
from .model import Model

MAKS_WARIANTOW = 10
MAKS_ZIAREN = 20
MAKS_TUR = 366                 # rok; jeden przebieg 365 tur to ok. 2 s
NAZWA_ODNIESIENIA = "odniesienie"
POLA_EDYCJI = ("pola", "pokrycie", "wysokosc", "materialy")


def otoczenie(obszar, n):
    """Pola stykające się z obszarem (także rogiem), ale do niego nienależące."""
    w_obszarze = set(obszar)
    wynik = set()

    for i in obszar:
        wiersz, kolumna = divmod(i, n)

        for dw in (-1, 0, 1):
            for dk in (-1, 0, 1):
                w, k = wiersz + dw, kolumna + dk

                if 0 <= w < n and 0 <= k < n and w * n + k not in w_obszarze:
                    wynik.add(w * n + k)

    return sorted(wynik)


def _model_z_odniesienia(stan):
    m = Model()
    m.odtworz_stan(stan)
    return m


def _sprawdz(stan, obszar, warianty, ziarna, tury):
    """Sprawdza wszystko przed pierwszym przebiegiem. Zwraca (obszar bez powtórzeń, model próbny)."""
    m = _model_z_odniesienia(stan)
    obszar = m._sprawdz_pola(obszar)

    if not isinstance(warianty, list) or not warianty:
        raise BladModelu("wariantBrak")

    if len(warianty) > MAKS_WARIANTOW:
        raise BladModelu("wariantZaDuzo", maks=MAKS_WARIANTOW)

    if not isinstance(ziarna, list) or not 1 <= len(ziarna) <= MAKS_ZIAREN:
        raise BladModelu("wariantZiarna", maks=MAKS_ZIAREN)

    for ziarno in ziarna:
        if not poprawne_ziarno(ziarno):
            raise BladModelu("ziarno", ziarno=ziarno)

    if not jest_calkowita(tury) or not 0 <= tury <= MAKS_TUR or not w_kalendarzu(m.data_startowa, tury):
        raise BladModelu("wariantTury", data=m.data_startowa, tury=tury, maks=MAKS_TUR)

    nazwy = [NAZWA_ODNIESIENIA]

    for wariant in warianty:
        nazwa = wariant.get("nazwa") if isinstance(wariant, dict) else None

        if not isinstance(nazwa, str) or not nazwa.strip() or nazwa.strip() in nazwy:
            raise BladModelu("wariantNazwa", nazwa=nazwa)

        nazwy.append(nazwa.strip())
        edycje = wariant.get("edycje")

        if not isinstance(edycje, list) or not edycje:
            raise BladModelu("wariantBezEdycji", nazwa=nazwa)

        for nr, edycja in enumerate(edycje, 1):
            if (not isinstance(edycja, dict) or any(k not in POLA_EDYCJI for k in edycja)
                    or not any(k in edycja for k in POLA_EDYCJI[1:])):
                raise BladModelu("wariantEdycja", nazwa=nazwa, nr=nr)

            if not isinstance(edycja.get("pola", obszar), list):
                raise BladModelu("wariantEdycja", nazwa=nazwa, nr=nr)

            for i in edycja.get("pola", obszar):
                if i not in obszar:
                    raise BladModelu("wariantPoza", nazwa=nazwa, pole=i)

    # Edycje na modelu próbnym: zły teren, suma ≠ 100 albo materiał wychodzą
    # tu, a nie po kilku minutach liczenia.
    for wariant in warianty:
        proba = _model_z_odniesienia(stan)
        _zastosuj(proba, wariant["edycje"], obszar)

    return obszar, m


def _zastosuj(m, edycje, obszar):
    for edycja in edycje:
        pola = edycja.get("pola", obszar)

        if "pokrycie" in edycja:
            m.zastosuj_pokrycie(pola, edycja["pokrycie"], zachowaj_wysokosc=True)

        if "wysokosc" in edycja:
            m.zmien_wysokosc(pola, edycja["wysokosc"])

        if "materialy" in edycja:
            m.zmien_materialy(pola, edycja["materialy"])


def _wiersz(m, nazwa, obszar, sasiedzi):
    odniesienie = m.statystyki["odniesienie"]
    st = m.statystyki_pol(obszar)
    st_otoczenia = m.statystyki_pol(sasiedzi)

    return {
        "wariant": nazwa,
        "ziarno": m.ziarno,
        "tura": m.tura,
        "data": m.kalendarz().data,
        "odniesienie_C": odniesienie,                     # teren podmiejski
        "srednia_obszaru_C": st["srednia"],
        "deltaT_obszaru_C": st["srednia"] - odniesienie,
        "deltaT_otoczenia_C": st_otoczenia["srednia"] - odniesienie if st_otoczenia else None,
        "deltaT_miasta_C": m.statystyki["delta_srednia"],
        "przegrzane_obszaru": st["przegrzane"],
    }


def _przebieg(stan, ziarno, edycje, obszar, sasiedzi, nazwa, tury):
    m = _model_z_odniesienia(stan)
    m.ustaw_ziarno(ziarno)
    _zastosuj(m, edycje, obszar)
    m.resetuj_do_tury_zero()              # rozruch po edycjach, pogoda z ziarna

    wiersze = [_wiersz(m, nazwa, obszar, sasiedzi)]

    for _ in range(tury):
        m.nastepna_tura()
        wiersze.append(_wiersz(m, nazwa, obszar, sasiedzi))

    opis = m.statystyki_pol(obszar)
    # Średnia wysokość wszystkich pól obszaru (statystyki_pol liczy ją tylko
    # dla terenu zabudowanego, a park z zachowaną wysokością nim nie jest).
    opis["srednia_wysokosc"] = sum(m.miasto[i].wysokosc for i in obszar) / len(obszar)
    return wiersze, opis


def _srednia(liczby):
    return sum(liczby) / len(liczby) if liczby else None


def _podsumowanie(przebieg, opisy_obszaru, nazwy, ziarna):
    """Wiersz na wariant: średnie z tur i ziaren oraz zmiana względem odniesienia
    (średnia z ziaren, a także najmniejsza i największa zmiana wśród ziaren)."""
    wiersze = {(w["wariant"], w["ziarno"], w["tura"]): w for w in przebieg}
    wynik = []

    for nazwa in nazwy:
        moje = [w for w in przebieg if w["wariant"] == nazwa]
        wiersz = {"wariant": nazwa}

        for co in ("obszaru", "otoczenia", "miasta"):
            klucz = f"deltaT_{co}_C"

            if moje[0][klucz] is None:
                wiersz[klucz] = wiersz[f"zmiana_{co}_C"] = None
                continue

            # Zmiana w parach: ten sam wariant odniesienia, ziarno i tura.
            zmiany = [_srednia([w[klucz] - wiersze[(NAZWA_ODNIESIENIA, w["ziarno"], w["tura"])][klucz]
                                for w in moje if w["ziarno"] == ziarno])
                      for ziarno in ziarna]

            wiersz[klucz] = _srednia([w[klucz] for w in moje])
            wiersz[f"zmiana_{co}_C"] = _srednia(zmiany)

            if co == "obszaru":
                wiersz["zmiana_obszaru_min_C"] = min(zmiany)
                wiersz["zmiana_obszaru_max_C"] = max(zmiany)

        opis = opisy_obszaru[nazwa]
        wiersz["zielen_procent"] = opis["powierzchnie"]["zielen"]
        wiersz["woda_procent"] = opis["powierzchnie"]["woda"]
        wiersz["uszczelniona_procent"] = opis["powierzchnie"]["uszczelniona"]
        wiersz["srednia_wysokosc_m"] = opis["srednia_wysokosc"]
        wynik.append(wiersz)

    return wynik


def uruchom_warianty(stan, obszar, warianty, ziarna, tury, postep=None):
    """stan — odniesienie (słownik z Model.serializuj_stan); obszar — numery pól;
    warianty — [{"nazwa", "edycje"}]; ziarna — lista ziaren; tury — liczba tur
    po turze 0; postep(zrobione, wszystkie) — wołane po każdym przebiegu.

    Zwraca {"obszar", "otoczenie", "przebieg": wiersz na wariant × ziarno × turę,
    "podsumowanie": wiersz na wariant}. Błędne dane: BladModelu przed liczeniem."""
    obszar, m = _sprawdz(stan, obszar, warianty, ziarna, tury)
    sasiedzi = otoczenie(obszar, m.n)

    lista = [(NAZWA_ODNIESIENIA, [])] + [(w["nazwa"].strip(), w["edycje"]) for w in warianty]
    przebieg = []
    opisy_obszaru = {}
    wszystkie = len(lista) * len(ziarna)
    zrobione = 0

    for nazwa, edycje in lista:
        for ziarno in ziarna:
            wiersze, opis = _przebieg(stan, ziarno, edycje, obszar, sasiedzi, nazwa, tury)
            przebieg += wiersze
            opisy_obszaru[nazwa] = opis              # pokrycie nie zależy od ziarna
            zrobione += 1

            if postep:
                postep(zrobione, wszystkie)

    return {
        "obszar": obszar,
        "otoczenie": sasiedzi,
        "przebieg": przebieg,
        "podsumowanie": _podsumowanie(przebieg, opisy_obszaru, [n for n, _ in lista], ziarna),
    }
