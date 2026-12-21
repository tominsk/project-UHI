"""Zapis skoroszytu Excela (.xlsx) bez dodatkowych bibliotek.

    dane = skoroszyt([{
        "nazwa": "Średnia",
        "kolumny": [{"nazwa": "data", "format": "data"}, {"nazwa": "srednia_C", "format": "liczba"}],
        "wiersze": [["2026-07-01", 21.53], ["2026-07-02", 22.1]],
    }])                                             # bajty gotowego pliku

Plik .xlsx to archiwum ZIP z plikami XML. Pierwszy wiersz arkusza to nagłówek
(pogrubiony, zostaje na ekranie przy przewijaniu). Liczby i daty są prawdziwymi
liczbami i datami, więc Excel sam pokazuje je w formacie swojego języka.
"""

import io
import re
import zipfile
from datetime import date
from xml.sax.saxutils import escape

from .liczby import jest_liczba

# Format kolumny -> numer stylu komórki (kolejność <xf> w STYLE).
FORMATY = {"tekst": 0, "calkowita": 2, "liczba": 3, "data": 4}
STYL_NAGLOWKA = 1

MAKS_NAZWA_ARKUSZA = 31                   # ograniczenie Excela
SZEROKOSC_MIN, SZEROKOSC_MAKS = 9, 40     # szerokość kolumny w znakach

_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
_GLOWNY = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
_RELACJE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
_PAKIET = "http://schemas.openxmlformats.org/package/2006"
_TYP = "application/vnd.openxmlformats-officedocument.spreadsheetml"

STYLE = f"""{_XML}<styleSheet xmlns="{_GLOWNY}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>\
<fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F1"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
</styleSheet>"""


def _litery(nr):
    """Nazwa kolumny: 0 -> A, 25 -> Z, 26 -> AA."""
    litery = ""
    nr += 1

    while nr:
        nr, reszta = divmod(nr - 1, 26)
        litery = chr(65 + reszta) + litery

    return litery


def _numer_daty(tekst):
    """Data RRRR-MM-DD jako numer dnia Excela albo None. Przed marcem 1900 Excel
    ma błędny kalendarz (29 lutego 1900), więc takie daty zostają tekstem."""
    try:
        dzien = date.fromisoformat(tekst)
    except ValueError:
        return None

    return (dzien - date(1899, 12, 30)).days if dzien >= date(1900, 3, 1) else None


def _tekst(adres, tekst, styl):
    # Znaki sterujące są niedozwolone w XML i Excel uznałby plik za uszkodzony.
    tekst = escape(re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", "", str(tekst)))
    return f'<c r="{adres}" s="{styl}" t="inlineStr"><is><t xml:space="preserve">{tekst}</t></is></c>'


def _komorka(adres, wartosc, format_kolumny):
    if wartosc is None:
        return ""

    if format_kolumny == "data":
        numer = _numer_daty(str(wartosc))

        if numer is not None:
            return f'<c r="{adres}" s="{FORMATY["data"]}"><v>{numer}</v></c>'

    if jest_liczba(wartosc) and format_kolumny in ("liczba", "calkowita"):
        return f'<c r="{adres}" s="{FORMATY[format_kolumny]}"><v>{wartosc!r}</v></c>'

    return _tekst(adres, wartosc, FORMATY["tekst"])


def _szerokosc(nr, kolumna, wiersze):
    # Ułamki są pokazywane z dwoma miejscami, więc mieszczą się w szerokości minimalnej.
    # Liczby całkowite (ziarno ma do 10 cyfr) w za wąskiej kolumnie byłyby „####”.
    if kolumna["format"] == "liczba":
        znaki = len(kolumna["nazwa"])
    else:
        znaki = max([len(kolumna["nazwa"])] + [len(str(w[nr])) for w in wiersze])

    return min(max(znaki + 2, SZEROKOSC_MIN), SZEROKOSC_MAKS)


def _xml_arkusza(arkusz):
    kolumny, wiersze = arkusz["kolumny"], arkusz["wiersze"]
    litery = [_litery(nr) for nr in range(len(kolumny))]

    szerokosci = "".join(f'<col min="{nr + 1}" max="{nr + 1}" width="{_szerokosc(nr, k, wiersze)}" customWidth="1"/>'
                         for nr, k in enumerate(kolumny))
    linie = ['<row r="1">' + "".join(_tekst(f"{x}1", k["nazwa"], STYL_NAGLOWKA) for x, k in zip(litery, kolumny))
             + "</row>"]

    for nr, wiersz in enumerate(wiersze, 2):
        linie.append(f'<row r="{nr}">' + "".join(
            _komorka(f"{x}{nr}", wartosc, k["format"]) for x, k, wartosc in zip(litery, kolumny, wiersz)) + "</row>")

    return (f'{_XML}<worksheet xmlns="{_GLOWNY}"><sheetViews><sheetView workbookViewId="0">'
            '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
            f'<cols>{szerokosci}</cols><sheetData>{"".join(linie)}</sheetData></worksheet>')


def _nazwy_arkuszy(arkusze):
    """Nazwy dozwolone w Excelu: do 31 znaków, bez []:*?/\\ i bez powtórzeń."""
    nazwy = []

    for arkusz in arkusze:
        podstawa = re.sub(r"[\[\]:*?/\\]", " ", arkusz["nazwa"]).strip("' ") or "Arkusz"
        nazwa, nr = podstawa[:MAKS_NAZWA_ARKUSZA], 2

        while nazwa.lower() in [n.lower() for n in nazwy]:
            koncowka = f" ({nr})"
            nazwa, nr = podstawa[:MAKS_NAZWA_ARKUSZA - len(koncowka)] + koncowka, nr + 1

        nazwy.append(nazwa)

    return nazwy


def skoroszyt(arkusze):
    """arkusze — niepusta lista {"nazwa", "kolumny": [{"nazwa", "format"}], "wiersze":
    [[wartość, ...], ...]}; format to klucz z FORMATY. Zwraca bajty pliku .xlsx."""
    numery = range(1, len(arkusze) + 1)
    lista = "".join(f'<sheet name="{escape(nazwa, {chr(34): "&quot;"})}" sheetId="{nr}" r:id="rId{nr}"/>'
                    for nr, nazwa in zip(numery, _nazwy_arkuszy(arkusze)))
    relacje = "".join(f'<Relationship Id="rId{nr}" Type="{_RELACJE}/worksheet" Target="worksheets/sheet{nr}.xml"/>'
                      for nr in numery)
    typy = "".join(f'<Override PartName="/xl/worksheets/sheet{nr}.xml" ContentType="{_TYP}.worksheet+xml"/>'
                   for nr in numery)

    pliki = {
        "[Content_Types].xml":
            f'{_XML}<Types xmlns="{_PAKIET}/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            f'<Override PartName="/xl/workbook.xml" ContentType="{_TYP}.sheet.main+xml"/>'
            f'<Override PartName="/xl/styles.xml" ContentType="{_TYP}.styles+xml"/>{typy}</Types>',
        "_rels/.rels":
            f'{_XML}<Relationships xmlns="{_PAKIET}/relationships">'
            f'<Relationship Id="rId1" Type="{_RELACJE}/officeDocument" Target="xl/workbook.xml"/></Relationships>',
        "xl/workbook.xml":
            f'{_XML}<workbook xmlns="{_GLOWNY}" xmlns:r="{_RELACJE}"><sheets>{lista}</sheets></workbook>',
        "xl/_rels/workbook.xml.rels":
            f'{_XML}<Relationships xmlns="{_PAKIET}/relationships">{relacje}'
            f'<Relationship Id="rId{len(arkusze) + 1}" Type="{_RELACJE}/styles" Target="styles.xml"/></Relationships>',
        "xl/styles.xml": STYLE,
        **{f"xl/worksheets/sheet{nr}.xml": _xml_arkusza(arkusz) for nr, arkusz in zip(numery, arkusze)},
    }

    bufor = io.BytesIO()

    with zipfile.ZipFile(bufor, "w", zipfile.ZIP_DEFLATED) as archiwum:
        for nazwa, tresc in pliki.items():
            archiwum.writestr(nazwa, tresc.encode("utf-8"))

    return bufor.getvalue()
