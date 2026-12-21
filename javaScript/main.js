// =====================================================================
// main.js — start strony
//
// Kolejność ładowania skryptów (patrz index.html):
//   dane.js (z serwera) -> config -> utils -> terrain -> parametry -> translations -> state
//   api                                                     (rozmowa z modelem w Pythonie)
//   dom -> charts -> render -> anomalie -> warianty -> zaznaczanie -> mapa -> przypiete -> drogi -> schowek -> porownanie -> eksport -> ui -> autozapis
//   -> ustawienia -> skroty -> menu                         (interfejs)
//   main                                                    (ten plik)
//   raport
// =====================================================================

async function uruchom() {
    document.body.inert = true;             // bez klikania, dopóki nie ma miasta

    zbudujDom();
    wczytajUstawienia();
    zbudujZakladkeAnomalii();
    zbudujWykresyMiasta();
    podlaczDymkiWykresow();
    podlaczZdarzenia();
    podlaczAutozapis();
    podlaczUstawienia();
    podlaczSkroty();
    podlaczMenu();

    const wynik = await zapytaj("nowaSymulacja");

    if (!wynik.ok) {
        return;                             // komunikat pokazał już api.js
    }

    wypelnijFormularzParametrow();
    odswiezJezyk();
    wypelnijFormularzPokrycia();
    document.body.inert = false;
    await wlaczAutozapis();                 // menu pokazuje też pracę do przywrócenia

    if (stan.menuPrzyStarcie) {
        otworzMenu();
    }
}

uruchom();
