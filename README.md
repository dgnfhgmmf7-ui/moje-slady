# Moje ślady

Aplikacja na telefon: nagrywa spacery oraz przejazdy autobusem, pociągiem i metrem, każde w innym kolorze, i odsłania na mapie miejsca, w których już byłaś.

- Trasy są zapisywane tylko w telefonie, nigdy w tym repozytorium.
- Zdjęcia też zostają w telefonie. `exif.js` czyta z nich miejsce i czas, a `photos.js` pokazuje miniaturki.
- `sign.js` odczytuje w telefonie napis ze zdjęcia (Tesseract.js w folderze `ocr`).
- `spots.js` to własne miejsca z notatkami i zdjęciami, `backup.js` zapisuje i wczytuje kopię wszystkiego.
- `tap.js` rozpoznaje miejsce dotknięte na mapie i pozwala je skreślić czerwonym krzyżykiem.
- `shot.js` szuka miejsca po napisach ze screenshota i oznacza je jako „Chcę zobaczyć”. Wysyła tylko napisy, które wyglądają na nazwę lub adres.
- `about.js` zamienia dane z mapy na zdania o miejscu (kuchnia, udogodnienia).
- `places.js` szuka informacji o miejscu ze zdjęcia w OpenStreetMap (Nominatim, Photon) i Wikipedii. Wysyła tylko położenie lub wpisaną nazwę.
- `app.js` to mapa i nagrywanie, `track.js` zawiera zasady filtrowania punktów GPS.
- Przy publikacji nowej wersji nie trzeba nic budować: wystarczą te pliki.
- Mapa: © OpenStreetMap. Biblioteka: Leaflet 1.9.4.
