# Układy współrzędnych dla innych krajów

Lista układów do pola *Układ siatki* we [wtyczce QGIS](wtyczka-qgis.md).
Domyślny EPSG:2180 jest tylko dla Polski.

## Jak wybrać

1. **Korzystasz tylko z OpenStreetMap:** wystarczy strefa UTM danego miasta.
   Działa w każdym kraju ([wzór](#kraju-nie-ma-na-liście)).
2. **Masz też dane krajowe**, np. raster wysokości: wybierz układ, w którym są te
   dane. Raster musi być w tym samym układzie co siatka. Zwykle będzie to układ
   z tabeli, ale sprawdź go we właściwościach warstwy.

Tego samego układu użyj w każdym kroku: dla siatki, dróg i *Wyników na mapie*.

## Czego nie wybierać

Układ musi być w metrach i pasować do miejsca. Układ w stopniach wtyczka odrzuca.
Gdy bok pola różni się od 100 m o więcej niż 1%, pokazuje w dzienniku ostrzeżenie
z kodem pasującej strefy UTM, ale **siatkę i tak tworzy**. Popraw wtedy układ
i uruchom algorytm ponownie.

| Układ | Co się stanie |
|---|---|
| EPSG:4326 (WGS 84) | stopnie, wtyczka go odrzuci |
| EPSG:3857 (podkład OSM, Google) | pole „100 m” ma w Warszawie naprawdę ok. 61 m |
| układy w stopach, np. EPSG:2263 (Nowy Jork) | pole ma ok. 30 m |
| EPSG:2180 poza Polską | pole ma ok. 98 m w Paryżu i 66 m w Nowym Jorku |

## Europa

| Kraj | Układ | Uwagi |
|---|---|---|
| Polska | EPSG:2180 | |
| Albania | EPSG:6870 | |
| Austria | EPSG:31287 | |
| Belgia | EPSG:3812 | starsze dane bywają w EPSG:31370 |
| Białoruś | EPSG:32635 | Mińsk |
| Bośnia i Hercegowina | EPSG:32633, EPSG:32634 | Banja Luka, Sarajewo |
| Bułgaria | EPSG:7801 | |
| Chorwacja | EPSG:3765 | |
| Cypr | EPSG:6312 | |
| Czarnogóra | EPSG:32634 | |
| Czechy | EPSG:5514 | współrzędne są ujemne, to normalne |
| Dania | EPSG:25832 | także Kopenhaga |
| Estonia | EPSG:3301 | |
| Finlandia | EPSG:3067 | |
| Francja | EPSG:2154 | tylko część europejska |
| Grecja | EPSG:2100 | |
| Hiszpania | EPSG:25830 | Madryt, Sewilla, Walencja |
| | EPSG:25831 | Barcelona |
| | EPSG:25829 | Galicja |
| | EPSG:4083 | Wyspy Kanaryjskie |
| Holandia | EPSG:28992 | |
| Irlandia | EPSG:2157 | |
| Islandia | EPSG:8088 | |
| Kosowo | EPSG:32634 | |
| Litwa | EPSG:3346 | |
| Luksemburg | EPSG:2169 | |
| Łotwa | EPSG:3059 | |
| Macedonia Północna | EPSG:32634 | |
| Malta | EPSG:32633 | |
| Mołdawia | EPSG:4026 | |
| Niemcy | EPSG:25832 | zachód i południe: Hamburg, Kolonia, Monachium |
| | EPSG:25833 | wschód: Berlin, Lipsk, Drezno |
| Norwegia | EPSG:25832 | Oslo, Bergen, Trondheim |
| | EPSG:25833 | północ: Tromsø |
| Portugalia | EPSG:3763 | tylko część kontynentalna |
| Rumunia | EPSG:3844 | |
| Serbia | EPSG:8682 | |
| Słowacja | EPSG:5514 | współrzędne są ujemne, to normalne |
| Słowenia | EPSG:3794 | |
| Szwajcaria | EPSG:2056 | |
| Szwecja | EPSG:3006 | |
| Ukraina | EPSG:32635 | Lwów |
| | EPSG:32636 | Kijów, Odessa |
| | EPSG:32637 | Charków |
| Węgry | EPSG:23700 | |
| Wielka Brytania | EPSG:27700 | |
| Włochy | EPSG:25832 | Mediolan, Turyn |
| | EPSG:25833 | Rzym, Neapol |

## Ameryka Północna i Południowa

| Kraj | Układ | Uwagi |
|---|---|---|
| Stany Zjednoczone | EPSG:6339 | San Francisco, Seattle |
| | EPSG:6340 | Los Angeles |
| | EPSG:6341 | Phoenix |
| | EPSG:6342 | Denver |
| | EPSG:6343 | Dallas |
| | EPSG:6344 | Houston |
| | EPSG:6345 | Chicago |
| | EPSG:6346 | Miami |
| | EPSG:6347 | Nowy Jork, Waszyngton |
| | EPSG:6348 | Boston |
| Kanada | EPSG:3157 | Vancouver |
| | EPSG:2955 | Calgary |
| | EPSG:2958 | Toronto |
| | EPSG:2959 | Montreal, Ottawa |
| | EPSG:2961 | Halifax |
| Meksyk | EPSG:6369 | Meksyk, Monterrey |
| | EPSG:6368 | Guadalajara |
| Argentyna | EPSG:32721 | Buenos Aires |
| Brazylia | EPSG:31983 | São Paulo, Rio de Janeiro, Brasília |
| | EPSG:31982 | Porto Alegre |
| Chile | EPSG:32719 | Santiago |
| Ekwador | EPSG:32717 | Quito |
| Kolumbia | EPSG:9377 | |
| Peru | EPSG:32718 | Lima |
| Urugwaj | EPSG:32721 | Montevideo |

W USA dane lokalne są często w układach stanowych (*State Plane*) w stopach. Taki
raster przelicz najpierw na układ siatki: *Raster → Odwzorowania → Zmień
odwzorowanie*. Sprawdź też, czy same wysokości są w metrach, a nie w stopach.

## Azja i Oceania

| Kraj | Układ | Uwagi |
|---|---|---|
| Arabia Saudyjska | EPSG:32638 | Rijad |
| | EPSG:32637 | Dżudda |
| Australia | EPSG:7850 | Perth |
| | EPSG:7854 | Adelajda |
| | EPSG:7855 | Melbourne |
| | EPSG:7856 | Sydney, Brisbane |
| Bangladesz | EPSG:32646 | Dhaka |
| Chiny | EPSG:32649 | Kanton |
| | EPSG:32650 | Pekin |
| | EPSG:32651 | Szanghaj |
| Filipiny | EPSG:32651 | Manila |
| Gruzja | EPSG:32638 | Tbilisi |
| Hongkong | EPSG:2326 | |
| Indie | EPSG:32643 | Delhi, Mumbaj, Bengaluru |
| | EPSG:32644 | Ćennaj |
| | EPSG:32645 | Kalkuta |
| Indonezja | EPSG:32748 | Dżakarta |
| | EPSG:32749 | Surabaja |
| Iran | EPSG:32639 | Teheran |
| Izrael | EPSG:2039 | |
| Japonia | EPSG:6677 | Tokio |
| | EPSG:6674 | Osaka |
| | EPSG:6675 | Nagoja |
| Katar | EPSG:32639 | Doha |
| Kazachstan | EPSG:32643 | Ałmaty |
| Korea Południowa | EPSG:5186 | Seul |
| | EPSG:5187 | Pusan |
| Malezja | EPSG:32647 | Kuala Lumpur |
| Nowa Zelandia | EPSG:2193 | |
| Pakistan | EPSG:32642 | Karaczi |
| Singapur | EPSG:3414 | |
| Tajlandia | EPSG:32647 | Bangkok |
| Tajwan | EPSG:3826 | |
| Turcja | EPSG:32635 | Stambuł |
| | EPSG:32636 | Ankara |
| Wietnam | EPSG:32648 | Hanoi, Ho Chi Minh |
| Zjednoczone Emiraty Arabskie | EPSG:32640 | Dubaj |

## Afryka

| Kraj | Układ | Uwagi |
|---|---|---|
| Algieria | EPSG:32631 | Algier |
| Egipt | EPSG:32636 | Kair |
| Etiopia | EPSG:32637 | Addis Abeba |
| Ghana | EPSG:32630 | Akra |
| Kenia | EPSG:32737 | Nairobi |
| Maroko | EPSG:32629 | Casablanca |
| Nigeria | EPSG:32631 | Lagos |
| RPA | EPSG:32734 | Kapsztad |
| | EPSG:32735 | Johannesburg |
| | EPSG:32736 | Durban |
| Tunezja | EPSG:32632 | Tunis |

## Kraju nie ma na liście

Gdy brakuje kraju albo miasta, policz strefę UTM z długości geograficznej
(zachodnia jest ujemna):

> strefa = (długość + 180) ÷ 6, zaokrąglone w dół, plus 1

- na północ od równika: **32600 + strefa**,
- na południe od równika: **32700 + strefa**.

Przykład: Dakar ma długość −17,4. (−17,4 + 180) ÷ 6 = 27,1, czyli strefa 28
i układ EPSG:32628.

UTM działa między 80°S a 84°N. Gdy siatka leży na granicy stref, wybierz jedną
z nich dla całej siatki.

## Jak sprawdzono listę

Dla każdego miasta z tabel, a w krajach bez podanego miasta dla stolicy lub innego
dużego miasta, policzono prawdziwą długość boku pola biblioteką PROJ 9.8.1
z QGIS 4.2. Bok ma od 99,8 do 100,1 m, czyli błąd jest mniejszy niż 0,2%.

Kody pochodzą z bazy EPSG. Nie sprawdzano, w jakim układzie urzędy każdego kraju
udostępniają dziś swoje dane.
