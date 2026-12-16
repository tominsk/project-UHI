"""Materiały dachów i nawierzchni oraz ich wpływ na temperaturę (odpowiednik javaScript/materialy.js).

Pole ma dwa materiały: pole.materialy = {"dach", "nawierzchnia"} (id z list
niżej). "standard" = materiał typowy dla danego typu terenu. Jego wpływ
zawiera już zmierzony modyfikator LCZ, więc dodatek materiału wynosi wtedy
dokładnie 0 i nic nie jest liczone podwójnie.

  M_mat(d) = − Σ_k (p_k / 100) · Σ_s u_ks · [ κ(d) · (α_mat − α_ks) + e_mat(d) ]

  p_k   — udział [%] typu terenu k w polu
  s     — dach albo nawierzchnia
  u_ks  — jaka część typu terenu k to dach / nawierzchnia
  α     — albedo (odbita część promieniowania słonecznego), α_ks — typowe
  κ(d)  — o ile °C spada średnia dobowa temperatura powietrza, gdy albedo
          całego obszaru rośnie o 1,0 (WPLYW_ALBEDO)
  e_mat — dodatkowe chłodzenie przez parowanie [°C], gdyby materiał pokrywał
          całe pole (tylko zielony dach i nawierzchnia z trawą)

Dodatek mnoży się przez natężenie UHI od pogody (klimat.py), jak
modyfikator terenu: najsilniejszy w dni słoneczne i bezwietrzne.

NIE MA tu magazynowania ciepła w masywnych materiałach (beton, kamień):
działa ono głównie nocą, a model liczy średnią dobową (krok godzinowy: v0.3).
Wszystkie liczby to SZACUNEK — do kalibracji (v0.4); opis: docs/model.md, p. 4.7.
"""

MATERIAL_STANDARDOWY = "standard"

# Rząd wielkości z przeglądu Santamourisa (2014): wzrost albedo miasta o 0,1
# obniża średnią temperaturę powietrza o ok. 0,3°C. Zimą dociera w Polsce
# ok. 1/6 letniego promieniowania, stąd wartość zimowa.
WPLYW_ALBEDO = { "lato": 3, "zima": 0.5 }     # °C na 1,0 albedo, VI–VIII / XII–II

# albedo: None = typowe dla terenu; wartości po kilku latach (zabrudzone).
# chlodzenie: °C latem (zimą 0); 0 = materiał nie paruje.
DACHY = {
    "standard":   { "ikona": "▫️", "albedo": None, "chlodzenie": 0 },
    "darkRoof":   { "ikona": "⬛", "albedo": 0.08, "chlodzenie": 0 },
    "tileRoof":   { "ikona": "🟧", "albedo": 0.30, "chlodzenie": 0 },
    "coolRoof":   { "ikona": "⬜", "albedo": 0.65, "chlodzenie": 0 },
    "greenRoof":  { "ikona": "🌿", "albedo": 0.20, "chlodzenie": 0.8 }
}

NAWIERZCHNIE = {
    "standard":     { "ikona": "▫️", "albedo": None, "chlodzenie": 0 },
    "asphalt":      { "ikona": "⬛", "albedo": 0.08, "chlodzenie": 0 },
    "concrete":     { "ikona": "🔲", "albedo": 0.30, "chlodzenie": 0 },
    "coolPavement": { "ikona": "⬜", "albedo": 0.45, "chlodzenie": 0 },
    "grassPaver":   { "ikona": "🌱", "albedo": 0.20, "chlodzenie": 0.5 }
}

# Rodzaj materiału w polu -> lista do wyboru.
MATERIALY = { "dach": DACHY, "nawierzchnia": NAWIERZCHNIE }

# Jaka część każdego typu terenu to dachy i nawierzchnie oraz ich typowe
# albedo. Udziały: środki zakresów λB i λI klasy LCZ (KLASY_LCZ w teren.py,
# Stewart i Oke 2012). Typ bez wpisu (zieleń, woda) nie ma materiałów do zmiany.
# Nowy typ terenu: dopisz tu wpis.
POWIERZCHNIE_TERENU = {
    "house":      { "dach": { "udzial": 0.30, "albedo": 0.20 }, "nawierzchnia": { "udzial": 0.35, "albedo": 0.12 } },
    "block":      { "dach": { "udzial": 0.55, "albedo": 0.20 }, "nawierzchnia": { "udzial": 0.40, "albedo": 0.12 } },
    "highrise":   { "dach": { "udzial": 0.30, "albedo": 0.20 }, "nawierzchnia": { "udzial": 0.35, "albedo": 0.12 } },
    "skyscraper": { "dach": { "udzial": 0.50, "albedo": 0.20 }, "nawierzchnia": { "udzial": 0.50, "albedo": 0.12 } },
    "industrial": { "dach": { "udzial": 0.40, "albedo": 0.20 }, "nawierzchnia": { "udzial": 0.45, "albedo": 0.12 } },
    "road":       { "nawierzchnia": { "udzial": 0.95, "albedo": 0.08 } },
    "plaza":      { "nawierzchnia": { "udzial": 0.95, "albedo": 0.15 } }
}


def standardowe_materialy():
    return {"dach": MATERIAL_STANDARDOWY, "nawierzchnia": MATERIAL_STANDARDOWY}


def znany_material(rodzaj, id_materialu):
    return rodzaj in MATERIALY and isinstance(id_materialu, str) and id_materialu in MATERIALY[rodzaj]


def udzial_powierzchni(pokrycie, rodzaj):
    """Jaka część pola (0–1) to dachy albo nawierzchnie."""
    return sum(
        procent / 100 * POWIERZCHNIE_TERENU.get(typ, {}).get(rodzaj, {}).get("udzial", 0)
        for typ, procent in pokrycie.items()
    )
