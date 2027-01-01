'use strict';
const $ = id => document.getElementById(id);
const REVEAL = 35; // m; tyle mapy po obu stronach trasy odsłaniamy
let walks = [], current = null, watch = null, lock = null, here = null, mode = 'walk', follow = true, zoomed = false, fog = true, msgTimer, lastFix = 0;

/* ---------- zapis w telefonie ---------- */
let db;
const openDb = () => new Promise((ok, no) => {
  const r = indexedDB.open('moje-slady', 2);
  r.onupgradeneeded = () => { for (const s of ['walks', 'photos', 'images']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
  r.onblocked = () => say('Zamknij inne karty z tą aplikacją, aby dokończyć aktualizację.', true);
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => no(r.error);
});
const run = (mode, fn, store = 'walks') => new Promise((ok, no) => {
  const t = db.transaction(store, mode), r = fn(t.objectStore(store));
  t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
});
const save = w => run('readwrite', s => s.put(w)).catch(() => say('Nie udało się zapisać trasy. Sprawdź wolne miejsce w telefonie.'));
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };

/* ---------- mapa ---------- */
const map = L.map('map', { zoomControl: false }).setView([52.1, 19.4], 6);
map.attributionControl.setPrefix(false);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);

const Trails = L.Layer.extend({
  onAdd(m) {
    this.c = L.DomUtil.create('canvas', 'leaflet-zoom-hide', m.getPane('overlayPane'));
    this.c.style.pointerEvents = 'none';
    m.on('moveend zoomend resize', this.draw, this); this.draw();
  },
  draw() {
    const size = map.getSize(), pad = size.multiplyBy(0.5).round(), full = size.add(pad.multiplyBy(2)), k = Math.min(devicePixelRatio || 1, 2);
    const c = this.c, g = c.getContext('2d');
    c.width = full.x * k; c.height = full.y * k; c.style.width = full.x + 'px'; c.style.height = full.y + 'px';
    L.DomUtil.setPosition(c, map.containerPointToLayerPoint(pad.multiplyBy(-1)));
    g.scale(k, k); g.lineCap = g.lineJoin = 'round';
    const mid = map.getCenter(), perPx = 40075016.686 * Math.cos(mid.lat * Math.PI / 180) / (256 * 2 ** map.getZoom());
    const r = Math.max(REVEAL / perPx, 4), paths = {};
    for (const id in Track.MODES) paths[id] = new Path2D();
    for (const w of walks) for (const s of w.segs) {
      const path = paths[Track.modeOf(w)];
      let px = NaN, py = NaN;
      s.forEach((p, i) => {
        const q = map.latLngToContainerPoint([p[0], p[1]]), x = q.x + pad.x, y = q.y + pad.y;
        if (!i) { path.moveTo(x, y); path.lineTo(x + 0.01, y); }
        else if (Math.abs(x - px) + Math.abs(y - py) < 1.5 && i < s.length - 1) return;
        else path.lineTo(x, y);
        px = x; py = y;
      });
    }
    if (fog) {
      g.fillStyle = 'rgba(29,43,83,.58)'; g.fillRect(0, 0, full.x, full.y);
      g.globalCompositeOperation = 'destination-out'; g.lineWidth = r * 2;
      for (const id in paths) if (Track.MODES[id].reveal) g.stroke(paths[id]);
      g.globalCompositeOperation = 'source-over';
    }
    // Pieszo na wierzchu. Biała obwódka oddziela kolory od mapy, a metro jest przerywane, bo jedzie pod ziemią.
    for (const id of Object.keys(paths).reverse()) {
      g.strokeStyle = '#fff'; g.lineWidth = 7; g.stroke(paths[id]);
      g.setLineDash(id === 'metro' ? [9, 7] : []);
      g.strokeStyle = Track.MODES[id].color; g.lineWidth = 4; g.stroke(paths[id]); g.setLineDash([]);
    }
  }
});
const trails = new Trails().addTo(map);

/* Środek widocznej części mapy, czyli tej nad panelem. */
function center(lat, lng, zoom = Math.max(map.getZoom(), 16)) {
  const off = $('panel').offsetHeight / 2, p = map.project([lat, lng], zoom).add([0, off]);
  map.setView(map.unproject(p, zoom), zoom);
}
function showHere(lat, lng) {
  if (here) here.setLatLng([lat, lng]);
  else here = L.marker([lat, lng], { icon: L.divIcon({ className: 'me', iconSize: [20, 20] }), interactive: false, keyboard: false }).addTo(map);
}
map.on('dragstart', () => { follow = false; });

/* ---------- teksty ---------- */
const metres = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toLocaleString('pl', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' km';
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0'); return (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60); };
const plural = n => n === 1 ? 'trasa' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'trasy' : 'tras';
function say(text, stay) { clearTimeout(msgTimer); $('msg').textContent = text; $('msg').hidden = !text; if (text && !stay) msgTimer = setTimeout(() => say(''), 6000); }
const elapsed = () => current.before + Date.now() - current.since;

function refresh() {
  const on = !!current;
  $('rec').classList.toggle('on', on);
  $('rec').lastElementChild.textContent = on ? 'Zatrzymaj' : 'Nagrywaj';
  $('pocket').hidden = !on;
  $('all').hidden = on || !walks.length;
  for (const b of $('modes').children) b.setAttribute('aria-checked', b.dataset.mode === mode);
  const m = on ? Track.length(current.walk) : walks.reduce((a, w) => a + Track.length(w), 0);
  $('km').textContent = $('darkKm').textContent = metres(m);
  $('kmLabel').textContent = on ? 'ta trasa' : 'łącznie';
  $('time').textContent = on ? clock(elapsed()) : walks.length;
  $('timeLabel').textContent = on ? 'czas' : plural(walks.length);
}

/* ---------- nagrywanie ---------- */
async function keepAwake() {
  if (!current || lock || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
    if (!current) lock.release();
  } catch {
    lock = null;
    if (current && document.visibilityState === 'visible') say('Ekran może sam zgasnąć i przerwać nagrywanie. Wyłącz tryb niskiego zużycia energii i nie blokuj telefonu.');
  }
}
function listen() {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition(onFix, onFail, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
function onFix(pos) {
  if (!current) return;
  const { latitude: a, longitude: b, accuracy } = pos.coords;
  lastFix = Date.now(); showHere(a, b);
  if (accuracy > Track.MODES[mode].accuracy) say('Słaby sygnał GPS. Zapisuję dalej, gdy się poprawi.');
  else if (!$('msg').hidden && /GPS/.test($('msg').textContent)) say('');
  if (Track.add(current.walk, a, b, accuracy, pos.timestamp)) {
    if (!walks.includes(current.walk)) walks.push(current.walk);
    save(current.walk); trails.draw(); refresh();
  }
  // Przybliżamy tylko raz na początku. Potem zostaje przybliżenie wybrane palcami, żeby było widać okoliczne trasy.
  if (follow && document.visibilityState === 'visible') { center(a, b, zoomed ? map.getZoom() : undefined); zoomed = true; }
}
function onFail(e) {
  if (e.code === 1) { stop(); say('Brak zgody na lokalizację. Włącz ją w Ustawieniach iPhone\'a: Prywatność i ochrona, Usługi lokalizacji, Witryny Safari.', true); }
  else say(mode === 'metro' ? 'Brak GPS pod ziemią. Połączę trasę, gdy sygnał wróci.' : 'Szukam sygnału GPS. Najlepiej działa na zewnątrz.', true);
}
function start() {
  if (!navigator.geolocation) return say('Ten telefon nie udostępnia lokalizacji.');
  const now = Date.now(), last = walks.reduce((a, w) => !a || w.end > a.end ? w : a, null);
  let walk, before = 0;
  if (last && Track.modeOf(last) === mode && now - last.end < Track.RESUME) { walk = last; walk.segs.push([]); before = walk.time || 0; }
  else walk = { id: 'w' + now + Math.random().toString(36).slice(2, 6), mode, start: now, end: now, time: 0, segs: [[]] };
  current = { walk, before, since: now };
  follow = true; zoomed = false; lastFix = now; pref('recording', '1');
  say('Szukam sygnału GPS…', true);
  listen(); keepAwake(); refresh();
  navigator.storage?.persist?.().catch(() => {});
}
function stop() {
  if (!current) return;
  navigator.geolocation.clearWatch(watch); watch = null;
  const w = current.walk; w.time = elapsed(); w.segs = w.segs.filter(s => s.length);
  current = null; pref('recording', null); lock?.release(); $('dark').hidden = true; say('');
  if (w.segs.length) save(w);
  trails.draw(); refresh();
}
/* Po zatrzymaniu pokazujemy wszystkie dotychczasowe trasy, nie tylko ostatnią. */
$('rec').onclick = () => { if (!current) return start(); stop(); showAll(); };

/* Zmiana środka transportu w trakcie nagrywania kończy jedną trasę i od razu zaczyna następną. */
function setMode(id) {
  if (id === mode) return;
  const on = !!current;
  if (on) stop();
  mode = id; pref('mode', id);
  if (on) start(); else refresh();
}
for (const [id, m] of Object.entries(Track.MODES)) {
  const b = document.createElement('button');
  b.dataset.mode = id; b.textContent = m.name; b.style.setProperty('--c', m.color); b.setAttribute('role', 'radio');
  b.onclick = () => setMode(id); $('modes').append(b);
}
setInterval(() => {
  if (!current) return;
  current.walk.time = elapsed();
  $('time').textContent = clock(elapsed());
}, 1000);

/* iPhone wstrzymuje stronę po zablokowaniu ekranu, więc po powrocie mówimy o tym wprost. */
document.addEventListener('visibilitychange', () => {
  if (!current) return;
  if (document.visibilityState === 'visible') {
    const gap = Date.now() - lastFix;
    listen(); keepAwake();
    if (gap > Track.GAP) say('Ekran był wyłączony, więc ten fragment trasy mógł się nie nagrać.');
  } else { current.walk.time = elapsed(); if (walks.includes(current.walk)) save(current.walk); }
});

/* ---------- ciemny ekran do kieszeni ---------- */
let holdTimer;
$('pocket').onclick = () => { $('dark').hidden = false; };
$('dark').addEventListener('pointerdown', () => { clearTimeout(holdTimer); holdTimer = setTimeout(() => { $('dark').hidden = true; }, 2000); });
for (const e of ['pointerup', 'pointercancel', 'pointerleave']) $('dark').addEventListener(e, () => clearTimeout(holdTimer));
$('dark').addEventListener('contextmenu', e => e.preventDefault());

/* ---------- przyciski mapy ---------- */
$('locate').onclick = () => {
  follow = true;
  navigator.geolocation?.getCurrentPosition(p => { showHere(p.coords.latitude, p.coords.longitude); center(p.coords.latitude, p.coords.longitude); }, onFail, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
};
const setFog = v => { fog = v; $('fogBtn').setAttribute('aria-pressed', v); pref('fog', v ? '1' : '0'); trails.draw(); };
$('fogBtn').onclick = () => { setFog(!fog); say(fog ? 'Nieodwiedzone miejsca są przyciemnione.' : 'Widać całą mapę i Twoje trasy.'); };
function fit(list) {
  const b = L.latLngBounds(list.flatMap(w => w.segs.flat().map(p => [p[0], p[1]])));
  if (b.isValid()) map.fitBounds(b, { paddingTopLeft: [30, 70], paddingBottomRight: [30, $('panel').offsetHeight + 30], maxZoom: 17 });
}

function showAll() { follow = false; fit(walks); }
$('all').onclick = showAll;

/* ---------- lista i kopia ---------- */
function drawList() {
  const ul = $('walks'); ul.textContent = ''; $('sums').textContent = '';
  for (const [id, m] of Object.entries(Track.MODES)) {
    const own = walks.filter(w => Track.modeOf(w) === id); if (!own.length) continue;
    const s = document.createElement('span'); s.dataset.mode = id; s.style.setProperty('--c', m.color);
    s.textContent = m.name + ' ' + metres(own.reduce((a, w) => a + Track.length(w), 0)); $('sums').append(s);
  }
  if (!walks.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nie masz jeszcze żadnych tras. Wyjdź na zewnątrz i naciśnij Nagrywaj.'; return ul.append(li); }
  for (const w of [...walks].sort((a, b) => b.start - a.start)) {
    const li = document.createElement('li'), show = document.createElement('button'), info = document.createElement('small');
    show.className = 'show'; show.textContent = new Date(w.start).toLocaleDateString('pl', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const m = Track.modeOf(w); show.dataset.mode = m; show.style.setProperty('--c', Track.MODES[m].color);
    info.textContent = Track.MODES[m].name + ', ' + new Date(w.start).toLocaleTimeString('pl', { hour: '2-digit', minute: '2-digit' }) + ', ' + metres(Track.length(w)) + (w.time ? ', ' + clock(w.time) : '');
    show.append(info); show.onclick = () => { $('list').close(); follow = false; fit([w]); };
    li.append(show);
    if (w !== current?.walk) {
      const del = document.createElement('button'); del.className = 'del'; del.textContent = 'Usuń';
      del.onclick = async () => {
        if (!del.classList.contains('sure')) { del.classList.add('sure'); del.textContent = 'Na pewno?'; return setTimeout(() => { del.classList.remove('sure'); del.textContent = 'Usuń'; }, 3000); }
        try { await run('readwrite', s => s.delete(w.id)); } catch { return say('Nie udało się usunąć trasy.'); }
        walks = walks.filter(x => x !== w); trails.draw(); refresh(); drawList();
      };
      li.append(del);
    }
    ul.append(li);
  }
}
$('openList').onclick = () => { drawList(); $('list').showModal(); };
$('closeList').onclick = () => $('list').close();
$('export').onclick = async () => {
  const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const file = new File([JSON.stringify({ app: 'moje-slady', walks, photos: Photos.list })], `moje-slady-${day}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('list').close();
  try {
    const data = JSON.parse(await f.text()), list = data.walks, pics = data.photos || [];
    if (!Array.isArray(pics) || !pics.every(p => Photos.valid(p)) || !Array.isArray(list) || !list.every(w => Track.valid(w))) throw 0;
    const fresh = list.filter(w => !walks.some(x => x.id === w.id));
    await run('readwrite', s => { let r = s.count(); for (const w of fresh) r = s.put(w); return r; });
    const newPics = pics.filter(p => !Photos.list.some(x => x.id === p.id));
    await run('readwrite', s => { let r = s.count(); for (const p of newPics) r = s.put(p); return r; }, 'photos');
    Photos.list.push(...newPics); Photos.draw();
    walks.push(...fresh); trails.draw(); refresh(); fit(walks);
    say(fresh.length || newPics.length ? `Wczytano z kopii: ${fresh.length} ${plural(fresh.length)}, zdjęcia: ${newPics.length}.` : 'Wszystko z tej kopii już tu jest.');
  } catch { say('To nie wygląda na kopię z tej aplikacji.'); }
};

/* ---------- start ---------- */
addEventListener('DOMContentLoaded', async () => {
  if (Object.hasOwn(Track.MODES, pref('mode') || '')) mode = pref('mode');
  fog = pref('fog') !== '0'; $('fogBtn').setAttribute('aria-pressed', fog);
  $('rec').disabled = $('addPhotos').disabled = true;
  try { db = await openDb(); walks = await run('readonly', s => s.getAll()); await Photos.load(); }
  catch { say('Przeglądarka nie pozwala zapisywać tras. Wyłącz tryb prywatny.', true); return; }
  $('rec').disabled = $('addPhotos').disabled = false;
  trails.draw(); refresh(); fit(walks);
  if (pref('recording')) { start(); say('Wznawiam przerwane nagrywanie.'); }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
});
