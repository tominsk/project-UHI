"""Model symulacji miejskiej wyspy ciepła.

    from uhi import Model

    m = Model()
    m.nowa_symulacja({"block": 60, "park": 40}, ziarno=7)
    m.nastepna_tura()
    print(m.statystyki["srednia"])

Każdy Model jest niezależny: ma własny stan i własną kopię parametrów.

Trzy punkty wejścia do obliczeń:

  odswiez()    — edycja, Cofnij/Ponów, ręczna pogoda: liczy cień, temperatury
                 DOCELOWE pól i statystyki, ale NIE zmienia temperatur.
  krok_czasu() — upływ czasu (tura): temperatury zbliżają się do docelowych
                 zgodnie z bezwładnością, wpis do historii.
  rozruch()    — nowa symulacja / wczytanie bez temperatur: kroki bez upływu
                 czasu, aż temperatury przestaną się zmieniać (stan ustalony).

Kolejność działań na liczbach ma znaczenie dla ostatnich cyfr wyniku. Że wyniki
się nie zmieniły, pilnuje tests/python/test_wzorce.py.
"""

from copy import deepcopy

from . import config, losowanie, materialy, teren
from .bledy import BladModelu
from .edycje import EdycjeMixin, Pole
from .importer import ImportMixin
from .historia import HistoriaPol
from .klimat import Klimat, KlimatMixin
from .liczby import jest_calkowita, jest_liczba, zaokraglij
from .losowanie import Strumien, nowe_ziarno, poprawne_ziarno
from .miasta import MiastaMixin
from .parametry import ParametryMixin
from .zapis import ZapisMixin

# Składniki temperatury docelowej: ich suma to pole.skladniki["docelowa"].
SKLADNIKI = ("baza", "anomalia", "zachmurzenie", "wiatr", "teren", "materialy", "sasiedzi", "cien")


class Model(KlimatMixin, EdycjeMixin, ParametryMixin, ZapisMixin, ImportMixin, MiastaMixin):
    def __init__(self):
        # Własna kopia parametrów (config.py, teren.py, materialy.py)
        self.config = deepcopy(config.CONFIG)
        self.klimat_tla = deepcopy(config.KLIMAT_TLA)
        self.doba = deepcopy(config.DOBA)
        self.wymiana = deepcopy(config.WYMIANA_CIEPLA)
        self.kierunki = deepcopy(config.KIERUNKI_SASIADOW)
        self.zachmurzenie = deepcopy(config.ZACHMURZENIE)
        self.wiatr = deepcopy(config.WIATR)
        self.pogoda = deepcopy(config.POGODA)
        self.anomalia_ar1 = deepcopy(config.ANOMALIA)
        self.losowe_anomalie = deepcopy(config.LOSOWE_ANOMALIE)
        self.typy_terenu = deepcopy(teren.TYPY_TERENU)
        self.tereny = {t["id"]: t for t in self.typy_terenu}
        self.wplyw_albedo = deepcopy(materialy.WPLYW_ALBEDO)
        self.skutek_dobowy = deepcopy(materialy.SKUTEK_DOBOWY)
        self.elewacja = deepcopy(materialy.ELEWACJA)
        self.materialy = deepcopy(materialy.MATERIALY)

        # Stan symulacji
        self.n = self.config["ROZMIAR_MIASTA"]                 # liczba pól w boku siatki
        self.tura = 0
        self.data_startowa = self.config["DATA_STARTOWA"]      # data tury 0
        self.ziarno = 0
        self.licznik_edycji = 0              # ile liczb losowych zużyły dotąd edycje pól
        self.klimat = Klimat()
        self.miasto = []                     # lista Pole, wiersz po wierszu od północy
        self.dzielnice = []
        self.anomalie = []                   # anomalie wywołane ręcznie
        self.temperatura_podmiejska = None   # °C; None = jeszcze nie policzona
        self.georeferencja = None            # tylko mapa z QGIS: {uklad, x0, y0, rozmiarPola}
        self.historia_miasta = []            # [{"tura", "temperatura", ...}], klucze: config.HISTORIA_MIASTA
        self.historia_pol = HistoriaPol()    # długa historia każdego pola (historia.py)
        self.statystyki = None
        self.statystyki_dzielnic = None
        self.iteracje_rozruchu = 0

        self._stos_cofnij = []
        self._stos_ponow = []
        self._nastepny_id_dzielnicy = 1
        self._nastepny_id_anomalii = 1
        self._pamiec_anomalii = {}

        self._przygotuj_parametry()

    def _sprawdz_rozmiar(self, rozmiar, lista="ROZMIARY_MIASTA"):
        """Bok siatki; None = domyślny. lista — klucz CONFIG z dozwolonymi rozmiarami."""
        rozmiar = self.config["ROZMIAR_MIASTA"] if rozmiar is None else rozmiar

        if not jest_calkowita(rozmiar) or rozmiar not in self.config[lista]:
            raise BladModelu("rozmiar", rozmiar=rozmiar, dozwolone=self._dozwolone_rozmiary(lista=lista))

        return int(rozmiar)

    def _dozwolone_rozmiary(self, potega=1, lista="ROZMIARY_MIASTA"):
        return ", ".join(str(n ** potega) for n in self.config[lista])

    def _rozmiar_z_liczby_pol(self, liczba_pol):
        """Bok siatki o tylu polach albo None, gdy takiej siatki nie ma."""
        return next((n for n in self.config["ROZMIARY_MIASTA"] if n * n == liczba_pol), None)

    # ---------------------------------------------------------------------
    # Nowa symulacja i upływ czasu
    # ---------------------------------------------------------------------

    def nowa_symulacja(self, udzialy=None, ziarno=None, rozmiar=None):
        """Losowe miasto, tura 0 = DATA_STARTOWA, temperatury po rozruchu.

        udzialy — {id terenu: % pól}, suma 100; bez nich typy są losowe.
        ziarno — 0..2^32−1; bez niego losowane. To samo ziarno i udziały dają
        identyczne miasto i pogodę (przy tym samym rozmiarze). rozmiar — bok
        siatki w polach (ROZMIARY_MIASTA), domyślnie ROZMIAR_MIASTA. Zwraca użyte ziarno. Zmienione parametry
        modelu zostają.
        """
        if ziarno is None:
            ziarno = nowe_ziarno()
        elif not poprawne_ziarno(ziarno):
            raise BladModelu("ziarno", ziarno=ziarno)

        if udzialy is not None:
            self.sprawdz_udzialy(udzialy)

        self.n = self._sprawdz_rozmiar(rozmiar)
        self.ziarno = int(ziarno)
        self.licznik_edycji = 0
        self.klimat.reczny = False
        self.anomalie = []
        self._nastepny_id_anomalii = 1
        self.tura = 0
        self.data_startowa = self.config["DATA_STARTOWA"]
        self.georeferencja = None
        self.historia_miasta = []
        self._stos_cofnij = []
        self._stos_ponow = []
        self.dzielnice = []
        self._nastepny_id_dzielnicy = 1

        self._generuj_miasto(udzialy, Strumien(self.ziarno, losowanie.MIASTO))
        self._losuj_klimat()
        self.temperatura_podmiejska = None
        self.rozruch()

        return self.ziarno

    def ustaw_ziarno(self, ziarno):
        """Zmienia ziarno istniejącego miasta: od teraz decyduje o pogodzie
        i losowych elementach edycji. Samo miasto się nie zmienia."""
        if not poprawne_ziarno(ziarno):
            raise BladModelu("ziarno", ziarno=ziarno)

        self.ziarno = int(ziarno)
        self.licznik_edycji = 0

    def resetuj_do_tury_zero(self):
        """Cofa CZAS, a nie miasto: tereny, pokrycie, dzielnice, ziarno, data
        startowa i stos Cofnij zostają; historia znika, a temperatury wynikają
        z rozruchu — tak samo jak po świeżym wygenerowaniu tego miasta."""
        self.tura = 0
        self.historia_miasta = []

        for pole in self.miasto:
            pole.historia = []
            pole.temperatura = self.klimat_tla["srednia"]

        self._losuj_klimat()
        self.temperatura_podmiejska = None
        self.rozruch()

    def nastepna_tura(self):
        self.tura += 1
        self._losuj_klimat()
        self.krok_czasu()

    def odswiez(self):
        """Bez upływu czasu: temperatury zostają, zmieniają się tylko docelowe."""
        self._policz_zacienienie()           # cień PRZED temperaturami docelowymi
        self._policz_docelowe()
        self._policz_statystyki()

    def krok_czasu(self):
        """Upływ jednego kroku czasu (dzień)."""
        self._policz_zacienienie()
        self._policz_docelowe()
        self._zbliz_do_docelowych()
        self._policz_statystyki()
        self._zapisz_historie()

    def rozruch(self):
        """Powtarza krok bezwładności BEZ upływu czasu, aż największa zmiana
        temperatury spadnie poniżej tolerancji. Zwraca liczbę iteracji."""
        iteracje = 0
        self._policz_zacienienie()

        while iteracje < self.config["MAKS_ITERACJI_ROZRUCHU"]:
            iteracje += 1
            self._policz_docelowe()

            if self._zbliz_do_docelowych() < self.config["TOLERANCJA_ROZRUCHU"]:
                break

        self._policz_docelowe()
        self._policz_statystyki()
        self._zapisz_historie()

        self.iteracje_rozruchu = iteracje
        return iteracje

    # ---------------------------------------------------------------------
    # Generator miasta
    # ---------------------------------------------------------------------

    def sprawdz_udzialy(self, udzialy):
        """{id terenu: %}: znane typy, wartości 0–100, suma 100. Brakujący typ = 0%.
        Typ, który może być tylko częścią pokrycia (droga), musi mieć 0%."""
        if not isinstance(udzialy, dict):
            raise BladModelu("wartosc", id="", wartosc=udzialy)

        suma = 0

        for typ, procent in udzialy.items():
            if typ not in self.tereny or not jest_liczba(procent) or not 0 <= procent <= 100:
                raise BladModelu("wartosc", id=typ, wartosc=procent)

            if procent > 0 and not teren.moze_byc_polem(self.tereny[typ]):
                raise BladModelu("tylkoPokrycie", teren=typ)

            suma += procent

        if abs(suma - 100) > 1e-6:
            raise BladModelu("suma", suma=zaokraglij(suma, 2))

    def rozdziel_pola(self, udzialy, liczba_pol=None):
        """Ile pól dostaje każdy typ — metoda największych reszt, więc suma
        zawsze wynosi dokładnie liczba_pol."""
        liczba_pol = self.n ** 2 if liczba_pol is None else liczba_pol
        liczby = {}
        reszty = {}

        for typ in self.tereny:
            # zaokrąglenie do 9 miejsc usuwa szum (7.25 * 400 / 100 = 28.999999999999996)
            dokladnie = zaokraglij(udzialy.get(typ, 0) * liczba_pol / 100, 9)
            liczby[typ] = int(dokladnie)
            reszty[typ] = dokladnie - liczby[typ]

        brakuje = max(0, liczba_pol - sum(liczby.values()))

        # sorted jest stabilne, więc przy remisie decyduje kolejność typów
        for typ in sorted(reszty, key=lambda t: -reszty[t])[:brakuje]:
            liczby[typ] += 1

        return liczby

    def _nowe_pole(self, typ_terenu, strumien):
        # Kolejność losowań ma znaczenie: najpierw pokrycie, potem wysokość.
        pokrycie = teren.generuj_pokrycie(typ_terenu["id"], strumien)

        return Pole(
            teren=typ_terenu,
            pokrycie=pokrycie,
            materialy=materialy.standardowe_materialy(),
            wysokosc=teren.losuj_wysokosc(typ_terenu, strumien),
            temperatura=self.klimat_tla["srednia"],      # tylko punkt startu rozruchu
        )

    def _generuj_miasto(self, udzialy, strumien):
        """Bez udziałów: każde pole ma losowy typ z równym prawdopodobieństwem
        (poza typami, które są tylko częścią pokrycia).
        Z udziałami: liczba pól każdego typu jest dokładna, położenie losowe."""
        if udzialy is None:
            typy = [t for t in self.typy_terenu if teren.moze_byc_polem(t)]
            self.miasto = [
                self._nowe_pole(typy[strumien.calkowita(0, len(typy) - 1)], strumien)
                for _ in range(self.n ** 2)
            ]
            return

        typy_pol = [typ for typ, liczba in self.rozdziel_pola(udzialy).items() for _ in range(liczba)]
        self.miasto = [self._nowe_pole(self.tereny[typ], strumien) for typ in strumien.potasuj(typy_pol)]

    # ---------------------------------------------------------------------
    # Siatka: cień i wymiana z sąsiadami
    # ---------------------------------------------------------------------

    def _policz_zacienienie(self):
        """Pole o wysokości >= progu zacienia sąsiada w kierunku KIERUNEK_CIENIA."""
        n = self.n
        prog = self.config["PROG_WYSOKOSCI_CIENIA"]
        dx, dy = self.config["KIERUNEK_CIENIA"]["dx"], self.config["KIERUNEK_CIENIA"]["dy"]

        for pole in self.miasto:
            pole.w_cieniu = False

        for i, pole in enumerate(self.miasto):
            w, k = i // n + dy, i % n + dx

            if pole.wysokosc >= prog and 0 <= w < n and 0 <= k < n:
                self.miasto[w * n + k].w_cieniu = True

    def _wymiana_z_sasiadami(self, i, t_brzegu):
        """Σ_j w_j · (T_j − T_i) po ośmiu kierunkach; kierunki poza siatką
        wnoszą temperaturę brzegu, więc każde pole ma zawsze tę samą łączną wagę."""
        n = self.n
        wiersz, kolumna = divmod(i, n)
        ti = self.miasto[i].temperatura
        suma = 0

        for dy, dx, waga in self.kierunki:
            w, k = wiersz + dy, kolumna + dx
            tj = self.miasto[w * n + k].temperatura if 0 <= w < n and 0 <= k < n else t_brzegu
            suma += waga * (tj - ti)

        return suma

    # ---------------------------------------------------------------------
    # Temperatura
    # ---------------------------------------------------------------------

    def _sezonowo(self, lato, zima, dzien_roku):
        return teren.wartosc_sezonowa(lato, zima, dzien_roku, self.klimat_tla["dzienMaksimum"])

    def modyfikator_terenu(self, typ_terenu, dzien_roku):
        """Modyfikator typu terenu w dniu roku (°C względem LCZ D)."""
        m = typ_terenu["modyfikator"]
        return self._sezonowo(m["lato"], m["zima"], dzien_roku)

    def modyfikator_pokrycia(self, pokrycie, dzien_roku):
        """Suma modyfikatorów typów ważona udziałem procentowym."""
        suma = 0

        for typ, procent in pokrycie.items():
            suma += self.modyfikator_terenu(self.tereny[typ], dzien_roku) * (procent / 100)

        return suma

    def modyfikator_materialow(self, pokrycie, materialy_pola, dzien_roku):
        """Dodatek materiałów (°C) przed pomnożeniem przez natężenie UHI — wzór
        w materialy.py. Materiały standardowe: dokładnie 0."""
        suma = 0

        for rodzaj, lista in self.materialy.items():
            material = lista[materialy_pola[rodzaj]]

            if material["albedo"] is None:
                continue

            # Przebieg sinusoidalny schodzi w styczniu odrobinę poniżej średniej
            # zimowej; max(0, …) pilnuje, żeby chłodzenie nie zmieniło znaku.
            kappa = max(0, self._sezonowo(self.wplyw_albedo["lato"], self.wplyw_albedo["zima"], dzien_roku))

            if rodzaj == "elewacja":
                kappa *= self.elewacja["ucieczkaOdbitego"] * max(0, self._sezonowo(
                    self.elewacja["naslonecznienieLato"], self.elewacja["naslonecznienieZima"], dzien_roku))

            parowanie = max(0, self._sezonowo(material["chlodzenie"], 0, dzien_roku))

            for typ, procent in pokrycie.items():
                powierzchnia = materialy.POWIERZCHNIE_TERENU.get(typ, {}).get(rodzaj)

                if powierzchnia:
                    suma -= procent / 100 * powierzchnia["udzial"] * (
                        kappa * (material["albedo"] - powierzchnia["albedo"]) + parowanie)

        return suma

    def _policz_skladniki(self, i, klimat, t_brzegu):
        """Rozbicie temperatury DOCELOWEJ (równowagowej) pola na składniki."""
        pole = self.miasto[i]
        dzien_roku, natezenie = klimat["dzien_roku"], klimat["natezenie_uhi"]

        # Bezwładność: jaka część różnicy temperatur zostaje po jednym kroku.
        pojemnosc = pole.teren["pojemnoscCieplna"]
        b = pojemnosc / (pojemnosc + 2)

        s = {
            "baza": klimat["tlo"],
            "anomalia": klimat["anomalia"],
            "teren": self.modyfikator_pokrycia(pole.pokrycie, dzien_roku) * natezenie,
            "materialy": self.modyfikator_materialow(pole.pokrycie, pole.materialy, dzien_roku) * natezenie,
            "zachmurzenie": klimat["zachmurzenie"],
            "wiatr": klimat["wiatr"],
            # Wymiana ciepła z sąsiadami (dyfuzja) zapisana jako składnik celu:
            # krok T += (1 − b)·(cel − T) z tym składnikiem daje dokładnie
            # T += (1 − b)·(T_równ − T) + k·Σw·(T_j − T).
            "sasiedzi": self.wymiana["WSPOLCZYNNIK_DYFUZJI"] / (1 - b) * self._wymiana_z_sasiadami(i, t_brzegu),
            "cien": self.config["KARA_CIENIA"] if pole.w_cieniu else 0,
        }

        s["docelowa"] = (s["baza"] + s["anomalia"] + s["teren"] + s["zachmurzenie"] + s["wiatr"]
                         + s["sasiedzi"] + s["cien"] + s["materialy"])
        s["bezwladnosc"] = b

        return s

    def _policz_docelowe(self):
        # Wszystkie cele z temperatur SPRZED kroku, więc kolejność pól nie ma
        # znaczenia, a wymiana z sąsiadami jest symetryczna.
        klimat = self.modyfikatory_klimatu()
        t_brzegu = self.temperatura_odniesienia()

        for i, pole in enumerate(self.miasto):
            pole.skladniki = self._policz_skladniki(i, klimat, t_brzegu)

    def _zbliz_do_docelowych(self):
        """Jeden krok bezwładności dla wszystkich pól i terenu podmiejskiego.
        Zwraca największą zmianę temperatury (°C)."""
        rownowaga = self.rownowaga_podmiejska()
        poprzednia = rownowaga if self.temperatura_podmiejska is None else self.temperatura_podmiejska
        c = self.wymiana["POJEMNOSC_BRZEGU"]
        bp = c / (c + 2)

        self.temperatura_podmiejska = rownowaga * (1 - bp) + poprzednia * bp
        maks_zmiana = abs(self.temperatura_podmiejska - poprzednia)

        for pole in self.miasto:
            b = pole.skladniki["bezwladnosc"]
            nowa = pole.skladniki["docelowa"] * (1 - b) + pole.temperatura * b

            maks_zmiana = max(maks_zmiana, abs(nowa - pole.temperatura))
            pole.temperatura = nowa

        return maks_zmiana

    def _policz_amplitudy(self):
        """Amplituda dobowa pól: z niej temperatura dnia i nocy (docs/model.md, p. 4.8).

        Zależy tylko od daty, pogody, pokrycia i materiałów, więc nie ma
        bezwładności i nie trzeba jej zapisywać w pliku mapy. Nie wpływa na
        średnią dobową. Obcięcie do 0: noc nie może być cieplejsza od dnia."""
        podmiejska = self.amplituda_podmiejska()
        klimat = self.modyfikatory_klimatu()
        teren_dnia = {
            typ: klimat["natezenie_uhi"] * self._sezonowo(
                t["amplituda"]["lato"], t["amplituda"]["zima"], klimat["dzien_roku"])
            for typ, t in self.tereny.items()
        }
        # Skutek w dzień to (2 − NOC), a w nocy NOC średniego skutku materiału.
        materialy_dnia = 2 * (1 - self.skutek_dobowy["NOC"])

        for pole in self.miasto:
            zmiana = sum(teren_dnia[typ] * procent / 100 for typ, procent in pole.pokrycie.items())
            pole.amplituda = max(0, podmiejska + zmiana + materialy_dnia * pole.skladniki["materialy"])

    # ---------------------------------------------------------------------
    # Statystyki
    # ---------------------------------------------------------------------

    def statystyki_pol(self, indeksy):
        """Statystyki dowolnego zbioru pól (None dla pustego). Udziały w %,
        temperatury w °C bez zaokrąglania."""
        indeksy = list(indeksy)

        if not indeksy:
            return None

        liczba = len(indeksy)
        suma = 0
        suma_wysokosci = 0
        liczba_zabudowy = 0
        przegrzane = 0
        suma_dnia = suma_nocy = 0
        upalne = tropikalne = 0
        pokrycie = {typ: 0 for typ in self.tereny}
        powierzchnie = {rodzaj: 0 for rodzaj in teren.RODZAJE_POWIERZCHNI}

        for i in indeksy:
            pole = self.miasto[i]
            suma += pole.temperatura
            suma_dnia += pole.temperatura_dnia
            suma_nocy += pole.temperatura_nocy
            upalne += pole.temperatura_dnia >= self.config["PROG_UPALU"]
            tropikalne += pole.temperatura_nocy >= self.config["PROG_NOCY_TROPIKALNEJ"]

            if pole.temperatura > self.config["PROG_PRZEGRZANIA"]:
                przegrzane += 1

            if pole.teren["zabudowa"]:
                suma_wysokosci += pole.wysokosc
                liczba_zabudowy += 1

            for typ, procent in pole.pokrycie.items():
                pokrycie[typ] += procent
                powierzchnie[teren.POWIERZCHNIA_TERENU.get(typ, "uszczelniona")] += procent

        najchlodniejsze = min(indeksy, key=lambda i: self.miasto[i].temperatura)
        najcieplejsze = max(indeksy, key=lambda i: self.miasto[i].temperatura)

        return {
            "liczba_pol": liczba,
            "powierzchnia_ha": liczba * self.config["ROZMIAR_POLA_M"] ** 2 / 10000,
            "srednia": suma / liczba,
            "srednia_dnia": suma_dnia / liczba,         # średnia z maksimów dobowych pól
            "srednia_nocy": suma_nocy / liczba,         # średnia z minimów dobowych pól
            "upalne": upalne,                           # pola z dniem upalnym
            "tropikalne": tropikalne,                   # pola z nocą tropikalną
            "min": self.miasto[najchlodniejsze].temperatura,
            "max": self.miasto[najcieplejsze].temperatura,
            "min_dnia": min(self.miasto[i].temperatura_dnia for i in indeksy),
            "max_dnia": max(self.miasto[i].temperatura_dnia for i in indeksy),
            "min_nocy": min(self.miasto[i].temperatura_nocy for i in indeksy),
            "max_nocy": max(self.miasto[i].temperatura_nocy for i in indeksy),
            "min_indeks": najchlodniejsze,
            "max_indeks": najcieplejsze,
            "przegrzane": przegrzane,
            "procent_przegrzanych": przegrzane / liczba * 100,
            "srednia_wysokosc_zabudowy": suma_wysokosci / liczba_zabudowy if liczba_zabudowy else None,
            "udzial_terenu": {typ: p / (liczba * 100) * 100 for typ, p in pokrycie.items()},
            "powierzchnie": {rodzaj: p / liczba for rodzaj, p in powierzchnie.items()},
        }

    def _policz_statystyki(self):
        self._policz_amplitudy()
        odniesienie = self.temperatura_odniesienia()
        polowa = self.amplituda_podmiejska() / 2
        miasto = self.statystyki_pol(range(len(self.miasto)))

        self.statystyki = {
            **miasto,
            "odniesienie": odniesienie,                           # teren podmiejski, °C
            "delta_srednia": miasto["srednia"] - odniesienie,     # ΔT: miasto − teren podmiejski
            "odniesienie_dnia": odniesienie + polowa,
            "odniesienie_nocy": odniesienie - polowa,
            "delta_dnia": miasto["srednia_dnia"] - (odniesienie + polowa),
            "delta_nocy": miasto["srednia_nocy"] - (odniesienie - polowa),
        }
        self._policz_statystyki_dzielnic()

    def _policz_statystyki_dzielnic(self):
        """Statystyki każdej dzielnicy + pól bez dzielnicy. roznica_do_miasta to
        różnica względem średniej całej siatki, a nie kontrast miasto–wieś."""
        grupy = {dzielnica.id: [] for dzielnica in self.dzielnice}
        bez_dzielnicy = []

        for i, pole in enumerate(self.miasto):
            grupy.get(pole.dzielnica, bez_dzielnicy).append(i)

        def opisz(indeksy):
            stat = self.statystyki_pol(indeksy)

            return stat and {
                **stat,
                "udzial_miasta": stat["liczba_pol"] / len(self.miasto) * 100,
                "roznica_do_miasta": stat["srednia"] - self.statystyki["srednia"],
            }

        self.statystyki_dzielnic = {
            "dzielnice": {id_dzielnicy: opisz(indeksy) for id_dzielnicy, indeksy in grupy.items()},
            "bez_dzielnicy": opisz(bez_dzielnicy),
        }

    # ---------------------------------------------------------------------
    # Zakładka „Panel ekspercki”: wartości z równań modelu w obecnej turze
    # ---------------------------------------------------------------------

    def stan_modelu(self):
        """Składniki temperatury średnio w mieście i wielkości z równań
        (docs/model.md, p. 4). Tylko odczyt: niczego w modelu nie zmienia."""
        liczba = len(self.miasto)
        klimat = self.modyfikatory_klimatu()

        def srednia(wartosci):
            return sum(wartosci) / liczba

        # Ile polu brakuje do temperatury docelowej (> 0: pole jest jeszcze cieplejsze).
        odchylenia = [pole.temperatura - pole.skladniki["docelowa"] for pole in self.miasto]

        return {
            "dzien_roku": klimat["dzien_roku"],
            "natezenie_uhi": klimat["natezenie_uhi"],
            "skladniki": {s: srednia(pole.skladniki[s] for pole in self.miasto)
                          for s in (*SKLADNIKI, "docelowa")},
            "podmiejska_docelowa": self.rownowaga_podmiejska(klimat),
            "srednie_odchylenie": srednia(abs(o) for o in odchylenia),
            "najdalsze_pole": max(range(liczba), key=lambda i: abs(odchylenia[i])),
            "bezwladnosc": self._grupy_bezwladnosci(),
            "iteracje_rozruchu": self.iteracje_rozruchu,
        }

    def _grupy_bezwladnosci(self):
        """Typy terenu o tej samej bezwładności b, od najliczniejszej grupy:
        [{"b": 0.375, "tereny": ["park", ...]}, ...]."""
        grupy = {}

        for typ in self.typy_terenu:
            pojemnosc = typ["pojemnoscCieplna"]
            grupy.setdefault(pojemnosc / (pojemnosc + 2), []).append(typ["id"])

        return [{"b": b, "tereny": tereny}
                for b, tereny in sorted(grupy.items(), key=lambda g: -len(g[1]))]

    # ---------------------------------------------------------------------
    # Historia temperatur: jeden wpis na turę
    # ---------------------------------------------------------------------

    def _dodaj_do_historii(self, historia, wartosci, maks):
        """wartosci: {"temperatura": ..., ...} — wpis tury bez klucza "tura"."""
        wpis = {"tura": self.tura, **{k: zaokraglij(v, 2) for k, v in wartosci.items()}}

        if historia and historia[-1]["tura"] == self.tura:
            historia[-1] = wpis
        else:
            historia.append(wpis)

        del historia[:-maks]

    def _zapisz_historie(self):
        for pole in self.miasto:
            self._dodaj_do_historii(
                pole.historia, {"temperatura": pole.temperatura}, self.config["MAKS_HISTORIA_POLA"])

        self._dodaj_do_historii(
            self.historia_miasta,
            {klucz: self.statystyki[pole] for klucz, pole in config.HISTORIA_MIASTA.items()},
            self.config["MAKS_HISTORIA_MIASTA"])

        self._dopisz_historie_pol()

    def _dopisz_historie_pol(self):
        self.historia_pol.dopisz(self.tura, self.miasto, self.config["MAKS_HISTORIA_MIASTA"])
