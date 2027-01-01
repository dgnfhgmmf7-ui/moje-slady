'use strict';
/* Dotknięcie miejsca na mapie pokazuje jego nazwę i pozwala je skreślić albo zapisać.
   Przytrzymanie palca oznacza dokładnie ten punkt, bez szukania nazwy i bez wysyłania czegokolwiek. */
const Tap = {
  job: 0, at: null, timer: null, pin: null, down: false,
  MIN_ZOOM: 16, // dalej nie widać pojedynczych miejsc

  press(latlng) {
    clearTimeout(this.timer);
    if (map.getZoom() < this.MIN_ZOOM || document.body.classList.contains('placing') || document.querySelector('dialog[open]')) return;
    this.timer = setTimeout(() => this.open(latlng), 280); // czekamy, czy to nie podwójne dotknięcie, które przybliża mapę
  },
  open(latlng) {
    const q = latlng.wrap(); this.at = { lat: q.lat, lng: q.lng, exact: true };
    $('tap').showModal();
    if (pref('taps') === '1') return this.find();
    this.fill(Places.el('b', 'Co tu jest?', 'name'), Places.button('Sprawdź to miejsce', () => { pref('taps', '1'); this.find(); }, 'main'),
      Places.el('small', 'Aby znaleźć nazwę, aplikacja wysyła położenie dotkniętego punktu do serwisów OpenStreetMap i Wikipedia. Potem będzie to robić od razu po dotknięciu miejsca na mapie.'), this.cancel());
  },
  hold(latlng) {
    clearTimeout(this.timer);
    if (document.body.classList.contains('placing') || document.querySelector('dialog[open]')) return;
    const q = latlng.wrap(); this.at = { lat: q.lat, lng: q.lng, exact: true }; follow = false;
    this.fill(Places.el('b', 'Oznacz ten punkt', 'name'), Places.button('Chcę zobaczyć', () => this.mark(null, 'want'), 'want'), Places.button('Nie chcę tu iść', () => this.mark(null, 'no'), 'no'),
      Places.button('Byłam tu', () => this.mark(null, 'been')), Places.button('Ważne dla mnie', () => this.mark(null, 'star')),
      Places.button('Popraw położenie', () => { $('tap').close(); Spots.place(null, this.at); }), this.cancel());
    $('tap').showModal();
    /* Znacznik pokazuje wybrany punkt, a mapa odsuwa się, jeśli zasłoniłaby go karta. */
    this.pin = L.marker([q.lat, q.lng], { icon: L.divIcon({ className: 'pin', iconSize: [22, 22] }), interactive: false }).addTo(map);
    map.panInside(this.pin.getLatLng(), { paddingTopLeft: [40, 90], paddingBottomRight: [80, $('tap').offsetHeight + 40] });
  },
  fill(...nodes) { $('tapBody').replaceChildren(...nodes); },
  cancel: () => Places.button('Zamknij', () => $('tap').close()),

  async find() {
    const job = ++this.job; let list = [], failed = false;
    this.fill(Places.el('p', 'Sprawdzam, co tu jest…'), this.cancel());
    try { list = await Places.nearby(this.at); } catch { failed = true; }
    if (job !== this.job) return;
    list = list.filter(p => p.at).sort((a, b) => a.d - b.d);
    const mid = map.getSize().divideBy(2), perPx = map.distance(map.containerPointToLatLng(mid), map.containerPointToLatLng(mid.add([1, 0])));
    const close = list.filter(p => p.d <= Math.max(12, 30 * perPx));
    this.show(close[0] || null, (close.length ? list : list.slice(0, 6)).slice(0, 8), failed);
  },

  show(p, list, failed) {
    const el = Places.el.bind(Places), nodes = [el('b', p ? p.name : failed ? 'Nie udało się sprawdzić nazwy' : 'Nie znam nazwy tego punktu', 'name')];
    if (p) nodes.push(el('small', p.kind)); else nodes.push(el('small', failed ? 'Sprawdź internet. Możesz też zaznaczyć ten punkt bez nazwy.' : 'Wybierz miejsce z listy albo zaznacz ten punkt bez nazwy.'));
    nodes.push(Places.button('Chcę zobaczyć', () => this.mark(p, 'want'), 'want'));
    nodes.push(Places.button('Nie chcę tu iść', () => this.mark(p, 'no'), 'no'));
    nodes.push(Places.button('Zapisz w moich miejscach', () => this.mark(p, 'been')));
    if (failed) nodes.push(Places.button('Spróbuj ponownie', () => this.find()));
    const rest = list.filter(x => x !== p);
    if (rest.length) {
      const ul = el('ul'); nodes.push(el('b', p ? 'Chodziło o inne miejsce?' : 'W pobliżu'), ul);
      for (const x of rest) { const li = el('li'), b = Places.button(x.name, () => { this.show(x, list, false); $('tapBody').scrollTop = 0; }); b.append(el('small', x.kind)); li.append(b); ul.append(li); }
    }
    nodes.push(el('small', 'Dane: © OpenStreetMap, Wikipedia'), this.cancel());
    this.fill(...nodes);
  },

  async mark(p, type) {
    const [lat, lng] = p ? p.at : [this.at.lat, this.at.lng], name = p ? p.name : '';
    const old = name && Spots.list.find(s => s.name === name && Track.dist([s.lat, s.lng], [lat, lng]) < 40);
    const s = old || { id: 'm' + Date.now() + Math.random().toString(36).slice(2, 6), lat: +(+lat).toFixed(6), lng: +(+lng).toFixed(6), type, name, note: '', t: Date.now(), photos: [] };
    const before = s.type; if (type === 'no' || type === 'want' || !old || old.type === 'no') s.type = type;
    $('tap').close();
    if (!await Spots.save(s)) { s.type = before; return; }
    if (!old) Spots.list.push(s);
    Spots.draw();
    if (type === 'no') say(`Skreślone: ${Spots.title(s)}. Aby to zmienić, naciśnij krzyżyk.`); else if (type === 'want') say(`Chcesz zobaczyć: ${Spots.title(s)}. Aby dodać notatkę, naciśnij gwiazdkę.`); else Spots.open(s);
    navigator.storage?.persist?.().catch(() => {});
  }
};
map.on('click', e => Tap.press(e.latlng));
map.on('contextmenu', e => Tap.hold(e.latlng));
map.on('dblclick zoomstart dragstart', () => clearTimeout(Tap.timer));
$('tap').addEventListener('close', () => { Tap.job++; Tap.pin?.remove(); Tap.pin = null; });
/* Puszczenie palca po przytrzymaniu nie może zamknąć karty, więc zamyka ją tylko nowe dotknięcie obok. */
$('tap').addEventListener('pointerdown', e => { Tap.down = e.target === $('tap'); });
$('tap').addEventListener('click', e => { if (e.target === $('tap') && Tap.down) $('tap').close(); Tap.down = false; });
