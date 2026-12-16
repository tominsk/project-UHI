"""Lokalny serwer symulatora: strona z mapą + model w Pythonie.

    python -m uhi            # uruchamia serwer i otwiera przeglądarkę

Adresy:
    GET  /               strona (index.html, style.css, javaScript/*.js)
    GET  /dane.js        dane stałe modelu (aplikacja.dane_stale) jako skrypt: const DANE = {...}
    POST /api/<operacja> operacja na modelu (aplikacja.wykonaj), argumenty w JSON

Każda karta przeglądarki ma własny model; rozróżnia je nagłówek X-Sesja
z identyfikatorem losowanym przez stronę.

Serwer słucha tylko na 127.0.0.1, więc nie widać go z innych komputerów. Inne
strony otwarte w przeglądarce też nie mogą go używać: sprawdzamy nagłówki Host
i Origin, a nagłówek X-Sesja wymaga zgody, której serwer nie udziela (CORS).
"""

import json
import os
import re
import sys
import threading
import traceback
import webbrowser
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .aplikacja import ZleZapytanie, dane_stale, wykonaj
from .model import Model

KATALOG_PROJEKTU = Path(__file__).resolve().parents[1]
PORT = 8765
PROB_PORTU = 20                       # zajęty port -> następny
MAKS_SESJI = 50                       # najdawniej używane karty są zapominane
MAKS_ZAPYTANIE = 64 * 1024 * 1024     # bajtów (mapa z historią to ok. 0,5 MB)

TYPY_PLIKOW = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
}


class Sesje:
    """Model każdej karty przeglądarki z blokadą: jedna operacja naraz."""

    def __init__(self, maks=MAKS_SESJI):
        self._maks = maks
        self._sesje = OrderedDict()
        self._blokada = threading.Lock()

    def daj(self, id_sesji, utworz=False):
        """(model, blokada) albo None, gdy serwer nie zna sesji."""
        with self._blokada:
            if id_sesji not in self._sesje:
                if not utworz:
                    return None

                self._sesje[id_sesji] = Model(), threading.Lock()

                while len(self._sesje) > self._maks:
                    self._sesje.popitem(last=False)

            self._sesje.move_to_end(id_sesji)
            return self._sesje[id_sesji]


def _plik_strony(sciezka):
    """Plik do wysłania albo None. Tylko pliki strony, nic więcej z projektu."""
    if sciezka == "/":
        return KATALOG_PROJEKTU / "index.html"

    if sciezka in ("/index.html", "/style.css") or re.fullmatch(r"/javaScript/[A-Za-z0-9_-]+\.js", sciezka):
        plik = KATALOG_PROJEKTU / sciezka[1:]
        return plik if plik.is_file() else None

    return None


class Obsluga(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *_):
        pass                                     # bez wpisu w konsoli na każde kliknięcie

    def _odpowiedz(self, kod, tresc, typ="application/json; charset=utf-8"):
        self.send_response(kod)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(tresc)))
        self.send_header("Cache-Control", "no-store")      # po zmianie plików wystarczy odświeżyć stronę
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()

        if self.command != "HEAD":
            self.wfile.write(tresc)

    def _json(self, dane, kod=200):
        self._odpowiedz(kod, json.dumps(dane, ensure_ascii=False, separators=(",", ":"),
                                        allow_nan=False).encode("utf-8"))

    def _blad(self, kod, klucz, komunikat):
        # Treść zapytania mogła zostać nieprzeczytana, więc kończymy połączenie.
        self.close_connection = True
        self._json({"ok": False, "klucz": klucz, "parametry": {}, "komunikat": komunikat}, kod)

    def _z_tego_komputera(self):
        """Host i Origin: ochrona przed innymi stronami (też przez podmianę DNS)."""
        port = self.server.server_address[1]
        hosty = {f"localhost:{port}", f"127.0.0.1:{port}"}
        origin = self.headers.get("Origin")

        return self.headers.get("Host") in hosty and (
            origin is None or origin in {f"http://{host}" for host in hosty})

    def do_GET(self):
        if not self._z_tego_komputera():
            return self._blad(403, "serwerBlad", "niedozwolony adres")

        sciezka = self.path.split("?")[0]

        if sciezka == "/dane.js":
            return self._odpowiedz(200, self.server.dane_js, TYPY_PLIKOW[".js"])

        plik = _plik_strony(sciezka)

        if plik is None:
            return self._blad(404, "serwerBlad", "nie ma takiego pliku")

        self._odpowiedz(200, plik.read_bytes(), TYPY_PLIKOW[plik.suffix])

    do_HEAD = do_GET

    def do_POST(self):
        id_sesji = self.headers.get("X-Sesja", "")
        dlugosc = self.headers.get("Content-Length", "")

        if not self._z_tego_komputera():
            return self._blad(403, "serwerBlad", "niedozwolony adres")

        if not self.path.startswith("/api/"):
            return self._blad(404, "serwerBlad", "nie ma takiego adresu")

        if not re.fullmatch(r"[A-Za-z0-9-]{8,64}", id_sesji):
            return self._blad(400, "serwerBlad", "brak nagłówka X-Sesja")

        if not re.fullmatch(r"[0-9]{1,12}", dlugosc) or int(dlugosc) > MAKS_ZAPYTANIE:
            return self._blad(413, "serwerBlad", "zapytanie jest za duże")

        operacja = self.path[len("/api/"):]
        tresc = self.rfile.read(int(dlugosc))

        # Sesję tworzy tylko początek pracy strony; inaczej po ponownym
        # uruchomieniu serwera kliknięcie trafiłoby po cichu w puste miasto.
        sesja = self.server.sesje.daj(id_sesji, utworz=operacja == "nowaSymulacja")

        if sesja is None:
            return self._blad(410, "serwerSesja", "serwer nie zna tej sesji")

        try:
            argumenty = json.loads(tresc or b"{}")
            model, blokada = sesja

            with blokada:
                wynik = wykonaj(model, operacja, argumenty)
        except (ZleZapytanie, TypeError, ValueError) as e:
            traceback.print_exc()
            return self._blad(400, "serwerBlad", str(e))
        except Exception as e:      # błąd w programie: opis w konsoli, strona działa dalej
            traceback.print_exc()
            return self._blad(500, "serwerBlad", f"{type(e).__name__}: {e}")

        self._json(wynik)


class Serwer(ThreadingHTTPServer):
    daemon_threads = True
    # W Windows ta opcja pozwala dwóm serwerom zająć ten sam port.
    allow_reuse_address = os.name != "nt"

    def __init__(self, port=PORT):
        super().__init__(("127.0.0.1", port), Obsluga)
        self.sesje = Sesje()
        self.dane_js = ("const DANE = " + json.dumps(dane_stale(), ensure_ascii=False) + ";\n").encode("utf-8")

    @property
    def adres(self):
        # Nie "localhost": Windows próbuje wtedy najpierw IPv6 i każde połączenie czeka.
        return f"http://127.0.0.1:{self.server_address[1]}/"


def utworz_serwer(port=None):
    """Serwer na podanym porcie albo na pierwszym wolnym od PORT."""
    if port is not None:
        return Serwer(port)

    for kolejny in range(PORT, PORT + PROB_PORTU):
        try:
            return Serwer(kolejny)
        except OSError:
            pass

    raise OSError(f"porty {PORT}–{PORT + PROB_PORTU - 1} są zajęte")


def uruchom(port=None, otworz=True):
    try:
        serwer = utworz_serwer(port)
    except OSError as e:
        print(f"✘ Nie udało się uruchomić serwera: {e}", file=sys.stderr)
        return 1

    print(f"Symulator działa pod adresem {serwer.adres}")
    print("Zostaw to okno otwarte. Koniec pracy: Ctrl+C albo zamknięcie okna.", flush=True)

    if otworz:
        webbrowser.open(serwer.adres)

    try:
        serwer.serve_forever()
    except KeyboardInterrupt:
        print("Zatrzymano.")
    finally:
        serwer.server_close()

    return 0
