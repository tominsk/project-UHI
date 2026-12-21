"""Materiały dachów, nawierzchni i elewacji oraz ich wpływ na temperaturę.

Pole ma trzy materiały: pole.materialy = {"dach", "nawierzchnia", "elewacja"}
(id z list niżej). "standard" = materiał typowy dla danego typu terenu. Jego
wpływ zawiera już zmierzony modyfikator LCZ, więc dodatek materiału wynosi
wtedy dokładnie 0 i nic nie jest liczone podwójnie.

  M_mat(d) = − Σ_k (p_k / 100) · Σ_s u_ks · [ κ(d) · g_s(d) · (α_mat − α_ks) + e_mat(d) ]

  p_k   — udział [%] typu terenu k w polu
  s     — dach, nawierzchnia albo elewacja
  u_ks  — m² tej powierzchni na m² terenu typu k (elewacje: bywa > 1)
  g_s   — 1 dla dachu i nawierzchni; dla elewacji nasłonecznienie ściany
          względem powierzchni poziomej × część odbitego światła, która
          wraca do nieba zamiast trafić w ulicę i sąsiednie ściany (ELEWACJA)
  α     — albedo (odbita część promieniowania słonecznego), α_ks — typowe
  κ(d)  — o ile °C spada średnia dobowa temperatura powietrza, gdy albedo
          całego obszaru rośnie o 1,0 (WPLYW_ALBEDO)
  e_mat — dodatkowe chłodzenie przez parowanie [°C], gdyby materiał pokrywał
          całe pole (zielony dach, zielona elewacja i nawierzchnia z trawą)

Dodatek mnoży się przez natężenie UHI od pogody (klimat.py), jak
modyfikator terenu: najsilniejszy w dni słoneczne i bezwietrzne.

NIE MA tu magazynowania ciepła w masywnych materiałach (beton, kamień):
działa ono głównie nocą, a noc jest tu liczona ze średniej dobowej i amplitudy
(krok godzinowy: v0.3).
Wszystkie liczby to SZACUNEK — do kalibracji (v0.4); opis: docs/model.md, p. 4.7.
"""

MATERIAL_STANDARDOWY = "standard"

# Rząd wielkości z przeglądu Santamourisa (2014): wzrost albedo miasta o 0,1
# obniża średnią temperaturę powietrza o ok. 0,3°C. Zimą dociera w Polsce
# ok. 1/6 letniego promieniowania, stąd wartość zimowa.
WPLYW_ALBEDO = { "lato": 3, "zima": 0.5 }     # °C na 1,0 albedo, VI–VIII / XII–II

# Skutek nocny: jaka część średniego dobowego skutku materiału zostaje w nocy
# (minimum). Albedo i parowanie działają przy słońcu; w nocy zostaje tylko mniejsze
# nagrzanie z dnia. Skutek w dzień to 2 − NOC średniego, więc średnia dobowa się nie
# zmienia: κ = 3 daje w dzień 5,7°C na 1,0 albedo, czyli −0,57°C na +0,1 (przegląd
# Krayenhoffa i in. 2021: 0,2–0,6°C w pogodne letnie popołudnie). SZACUNEK.
SKUTEK_DOBOWY = { "NOC": 0.1 }

# Elewacje. Nasłonecznienie: promieniowanie na m² ściany (średnio dla wszystkich
# kierunków, z zacienieniem przez sąsiednie budynki) względem m² powierzchni
# poziomej; zimą większe, bo Słońce jest nisko. Wartości umowne, dobrane
# z geometrii ulicy — do kalibracji (v0.4).
ELEWACJA = { "naslonecznienieLato": 0.25, "naslonecznienieZima": 0.5, "ucieczkaOdbitego": 0.5 }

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

# Albedo średnie dla całej ściany razem z oknami. Szkło: uproszczenie — część
# energii wchodzi do wnętrza, a model nie liczy klimatyzacji.
ELEWACJE = {
    "standard":     { "ikona": "▫️", "albedo": None, "chlodzenie": 0 },
    "darkFacade":   { "ikona": "⬛", "albedo": 0.12, "chlodzenie": 0 },
    "brickFacade":  { "ikona": "🧱", "albedo": 0.25, "chlodzenie": 0 },
    "lightPlaster": { "ikona": "⬜", "albedo": 0.60, "chlodzenie": 0 },
    "glassFacade":  { "ikona": "🪟", "albedo": 0.15, "chlodzenie": 0 },
    "greenFacade":  { "ikona": "🌿", "albedo": 0.20, "chlodzenie": 0.2 }
}

# Rodzaj materiału w polu -> lista do wyboru.
MATERIALY = { "dach": DACHY, "nawierzchnia": NAWIERZCHNIE, "elewacja": ELEWACJE }


def sciany_na_grunt(stosunek_hw, lambda_b):
    """m² ścian na m² terenu. stosunek_hw — wysokość budynków do szerokości
    ulicy, lambda_b — udział zabudowy."""
    return 2 * stosunek_hw * (1 - lambda_b)      # dwie ściany po bokach ulicy


# Jaka część każdego typu terenu to dachy i nawierzchnie oraz ich typowe
# albedo. Udziały: środki zakresów λB i λI klasy LCZ (KLASY_LCZ w teren.py,
# Stewart i Oke 2012). Elewacje: m² ścian na m² terenu z geometrii ulicy; H/W —
# środki zakresów klas LCZ (LCZ 1: dolna granica, 2). Typ bez wpisu (zieleń,
# woda) nie ma materiałów do zmiany.
# Nowy typ terenu: dopisz tu wpis.
POWIERZCHNIE_TERENU = {
    "house": {
        "dach": { "udzial": 0.30, "albedo": 0.20 },
        "nawierzchnia": { "udzial": 0.35, "albedo": 0.12 },
        "elewacja": { "udzial": sciany_na_grunt(0.5, 0.30), "albedo": 0.30 }
    },
    "block": {
        "dach": { "udzial": 0.55, "albedo": 0.20 },
        "nawierzchnia": { "udzial": 0.40, "albedo": 0.12 },
        "elewacja": { "udzial": sciany_na_grunt(1.4, 0.55), "albedo": 0.30 }
    },
    "highrise": {
        "dach": { "udzial": 0.30, "albedo": 0.20 },
        "nawierzchnia": { "udzial": 0.35, "albedo": 0.12 },
        "elewacja": { "udzial": sciany_na_grunt(1.0, 0.30), "albedo": 0.30 }
    },
    "skyscraper": {
        "dach": { "udzial": 0.50, "albedo": 0.20 },
        "nawierzchnia": { "udzial": 0.50, "albedo": 0.12 },
        "elewacja": { "udzial": sciany_na_grunt(2.0, 0.50), "albedo": 0.30 }
    },
    "industrial": {
        "dach": { "udzial": 0.40, "albedo": 0.20 },
        "nawierzchnia": { "udzial": 0.45, "albedo": 0.12 },
        "elewacja": { "udzial": sciany_na_grunt(0.2, 0.40), "albedo": 0.30 }
    },
    "road":       { "nawierzchnia": { "udzial": 0.95, "albedo": 0.08 } },
    "plaza":      { "nawierzchnia": { "udzial": 0.95, "albedo": 0.15 } }
}


def standardowe_materialy():
    return dict.fromkeys(MATERIALY, MATERIAL_STANDARDOWY)


def znany_material(rodzaj, id_materialu):
    return rodzaj in MATERIALY and isinstance(id_materialu, str) and id_materialu in MATERIALY[rodzaj]


def udzial_powierzchni(pokrycie, rodzaj):
    """Ile m² danej powierzchni przypada na m² pola (elewacje: bywa > 1)."""
    return sum(
        procent / 100 * POWIERZCHNIE_TERENU.get(typ, {}).get(rodzaj, {}).get("udzial", 0)
        for typ, procent in pokrycie.items()
    )
