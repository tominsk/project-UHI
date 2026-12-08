// =====================================================================
// main.js — start aplikacji
//
// Kolejność ładowania skryptów (patrz index.html):
//   config -> utils -> terrain -> parametry -> translations -> state   (dane, bez DOM)
//   simulation -> storage                                   (model, też bez DOM)
//   dom -> charts -> render -> ui                           (interfejs)
//   main                                                    (ten plik)
// =====================================================================

function uruchom() {
    zbudujDom();
    podlaczZdarzenia();

    nowaSymulacja();
    wypelnijFormularzParametrow();
    odswiezJezyk();
    wypelnijFormularzPokrycia();
}

uruchom();
