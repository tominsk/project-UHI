// =====================================================================
// main.js — start aplikacji
//
// Kolejność ładowania skryptów (patrz index.html):
//   config -> utils -> terrain -> translations -> state     (dane, bez zależności od DOM)
//   simulation -> storage                                   (model, też bez DOM)
//   dom -> charts -> render -> ui                           (interfejs)
//   main                                                    (ten plik)
// =====================================================================

function uruchom() {
    zbudujDom();
    podlaczZdarzenia();

    nowaSymulacja();
    odswiezJezyk();
    wypelnijFormularzPokrycia();
}

uruchom();
