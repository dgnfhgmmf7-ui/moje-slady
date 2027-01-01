'use strict';
/* Zdjęcia na mapie. Zostają w telefonie: 'photos' to miejsce i miniaturka, 'images' to większy podgląd. */
const Photos = {
  list: [], shown: true, markers: L.layerGroup(), group: [], at: 0, url: null, file: null, pending: [],

  valid: p => !!p && typeof p.id === 'string' && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180 &&
    (p.t === null || Number.isFinite(p.t)) && typeof p.thumb === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.thumb) && (p.place === undefined || Places.valid(p.place)),

  async load() {
    this.list = await run('readonly', s => s.getAll(), 'photos');
    this.shown = pref('photos') !== '0';
    this.markers.addTo(map); map.on('zoomend', this.draw, this); this.draw();
  },

  /* Zdjęcia, które zachodziłyby na siebie, pokazujemy jako jeden stosik z liczbą. */
  draw() {
    this.markers.clearLayers();
    $('photoBtn').hidden = !this.list.length; $('photoBtn').setAttribute('aria-pressed', this.shown);
    if (!this.shown) return;
    const stacks = [];
    for (const p of [...this.list].sort((a, b) => (b.t || 0) - (a.t || 0))) {
      const q = map.project([p.lat, p.lng]), near = stacks.find(s => Math.abs(s.q.x - q.x) < 44 && Math.abs(s.q.y - q.y) < 44);
      near ? near.items.push(p) : stacks.push({ q, items: [p] });
    }
    for (const { items } of stacks) {
      const el = document.createElement('div'), img = new Image();
      img.src = items[0].thumb; img.alt = ''; el.append(img);
      if (items.length > 1) { const n = document.createElement('b'); n.textContent = items.length; el.append(n); }
      L.marker([items[0].lat, items[0].lng], { icon: L.divIcon({ className: 'photo', html: el, iconSize: [52, 52], iconAnchor: [26, 60] }), title: items.length > 1 ? 'Zdjęcia: ' + items.length : 'Zdjęcie', zIndexOffset: -1000 })
        .on('click', () => this.open(items)).addTo(this.markers);
    }
  },

  async shrink(file) {
    const url = URL.createObjectURL(file), img = new Image();
    try {
      img.src = url; await img.decode();
      const make = (w, h, sx, sy, sw, sh) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, w, h); return c; };
      const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 1280 / Math.max(W, H)), side = Math.min(W, H);
      const small = make(160, 160, (W - side) / 2, (H - side) / 2, side, side), big = make(Math.round(W * k), Math.round(H * k), 0, 0, W, H);
      const blob = await new Promise(r => big.toBlob(r, 'image/jpeg', 0.8)), thumb = small.toDataURL('image/jpeg', 0.75);
      big.width = small.width = 0; // iPhone ma mało pamięci na obrazy
      if (!blob) throw new Error('toBlob');
      return { W, H, thumb, buf: await blob.arrayBuffer() };
    } finally { URL.revokeObjectURL(url); }
  },

  /* Aparat otwarty z aplikacji oddaje plik „image.jpg” bez miejsca i zwykle bez daty. Zdjęcia z galerii mają własne nazwy. */
  fresh: (files, t) => files.length === 1 && files[0].name === 'image.jpg' && (t === null || Math.abs(Date.now() - t) < 2 * 60e3),

  /* Miejsce, w którym stoisz: [lat, lng, dokładność] albo null. */
  async now() {
    const pos = await new Promise(ok => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok, () => ok(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }) : ok(null));
    if (pos) return [pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy];
    if (current && here && Date.now() - lastFix < 2 * 60e3) { const q = here.getLatLng(); return [q.lat, q.lng, Infinity]; }
    return null;
  },

  async add(files, shot = false) {
    let exact = 0, near = 0, lost = 0, bad = 0, full = false, shotNow = null; const added = [], kept = [];
    for (const [i, f] of files.entries()) {
      say(`Dodaję zdjęcie ${i + 1} z ${files.length}…`, true);
      try {
        const raw = await f.arrayBuffer(), x = Exif.read(raw), taken = shot || this.fresh(files, x.t);
        if (taken && x.t === null) x.t = f.takenAt || Date.now();
        const spot = taken && x.lat === null ? await this.now() : null;
        const place = x.lat !== null ? [x.lat, x.lng] : spot || (x.t !== null ? Exif.locate(walks, x.t) : null);
        if (!place) { if (taken) { f.takenAt = x.t; kept.push(f); } else lost++; continue; }
        const s = await this.shrink(f), id = `p${x.t ?? 's' + f.size}-${x.sub}-${s.W}x${s.H}`, old = this.list.find(p => p.id === id);
        const p = { id, lat: place[0], lng: place[1], t: x.t, exact: x.lat !== null || !!spot && spot[2] <= 50, thumb: s.thumb };
        if (spot) p.here = true;
        if (old?.place) p.place = old.place;
        if (taken) shotNow = p;
        if (old?.exact && !p.exact) { p.lat = old.lat; p.lng = old.lng; p.exact = true; }
        try {
          await run('readwrite', st => st.put(taken ? { id, buf: raw, type: f.type || 'image/jpeg' } : { id, buf: s.buf }), 'images');
          await run('readwrite', st => st.put(p), 'photos');
        } catch { full = true; if (taken) { f.takenAt = x.t; kept.push(f); } break; }
        this.list = this.list.filter(q => q.id !== id); this.list.push(p); added.push(p); p.exact ? exact++ : near++;
      } catch { bad++; }
    }
    this.pending = this.pending.filter(f => !files.includes(f)).concat(kept);
    if (added.length) { this.shown = true; pref('photos', '1'); follow = false; this.draw(); this.fit(added); }
    const out = [];
    if (added.length) out.push(`Zdjęcia na mapie: ${added.length}.`);
    if (near) out.push(`W przybliżonym miejscu: ${near}.`);
    if (kept.length && !full) out.push('Nie znam miejsca tego zdjęcia. Włącz lokalizację, naciśnij „Dodaj zdjęcia” i spróbuj jeszcze raz. Nie zamykaj aplikacji, bo zdjęcie przepadnie.');
    if (lost) out.push(`Bez lokalizacji, niedodane: ${lost}. Wybierz je jeszcze raz i w „Opcje” włącz położenie.`);
    if (bad) out.push(`Nie udało się otworzyć: ${bad}.`);
    if (full) out.push('Brakuje miejsca w telefonie, więc część zdjęć nie została dodana.');
    say(out.join(' '), !!(lost || bad || full || kept.length));
    /* Po zrobieniu zdjęcia od razu je otwieramy i, jeśli się na to zgodziłaś, sprawdzamy miejsce. */
    if (shotNow && added.length === 1 && !document.querySelector('dialog[open]')) { this.open([shotNow]); if (Places.auto()) Places.identify(shotNow); }
    navigator.storage?.persist?.().catch(() => {});
  },

  fit(list) { map.fitBounds(L.latLngBounds(list.map(p => [p.lat, p.lng])), { paddingTopLeft: [50, 110], paddingBottomRight: [80, $('panel').offsetHeight + 30], maxZoom: 17 }); },

  open(items) { this.group = items; this.at = 0; $('viewer').showModal(); this.show(); },
  async show() {
    const p = this.group[this.at], img = $('big');
    $('prev').hidden = $('next').hidden = this.group.length < 2;
    $('delPhoto').classList.remove('sure'); $('delPhoto').textContent = 'Usuń z mapy';
    $('when').textContent = p.t ? new Date(p.t).toLocaleString('pl', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nieznana data';
    $('where').textContent = (p.here ? (p.exact ? 'Miejsce, w którym stałaś' : 'Miejsce przybliżone') : p.exact ? 'Miejsce zapisane w zdjęciu' : 'Miejsce przybliżone, według trasy') + (this.group.length > 1 ? `, ${this.at + 1} z ${this.group.length}` : '');
    Places.show(p);
    img.src = p.thumb; this.file = null; $('savePhoto').hidden = true;
    const big = await run('readonly', s => s.get(p.id), 'images').catch(() => null);
    if (this.group[this.at] !== p || !$('viewer').open) return;
    this.free(); if (!big) return;
    this.file = new File([big.buf], 'zdjecie.jpg', { type: big.type || 'image/jpeg' });
    img.src = this.url = URL.createObjectURL(this.file);
    $('savePhoto').hidden = !navigator.canShare?.({ files: [this.file] });
  },
  free() { if (this.url) URL.revokeObjectURL(this.url); this.url = null; },
  step(d) { this.at = (this.at + d + this.group.length) % this.group.length; this.show(); },
  async remove() {
    const b = $('delPhoto'), p = this.group[this.at];
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Na pewno?'; return; }
    try { await run('readwrite', s => s.delete(p.id), 'photos'); await run('readwrite', s => s.delete(p.id), 'images'); } catch { $('viewer').close(); return say('Nie udało się usunąć zdjęcia.'); }
    this.list = this.list.filter(q => q.id !== p.id); this.group = this.group.filter(q => q !== p); this.draw();
    if (!this.group.length) return $('viewer').close();
    this.at %= this.group.length; this.show();
  }
};
$('addPhotos').onclick = () => { $('retry').hidden = !Photos.pending.length; $('tip').showModal(); };
$('shoot').onclick = () => { $('tip').close(); $('camera').click(); };
$('retry').onclick = () => { $('tip').close(); Photos.add(Photos.pending, true); };
$('camera').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) Photos.add(f, true); };
$('savePhoto').onclick = () => { if (Photos.file) navigator.share({ files: [Photos.file] }).catch(() => {}); };
$('pick').onclick = () => { $('tip').close(); $('photoFile').click(); };
$('closeTip').onclick = () => $('tip').close();
$('photoFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) Photos.add(f); };
$('photoBtn').onclick = () => { Photos.shown = !Photos.shown; pref('photos', Photos.shown ? '1' : '0'); Photos.draw(); say(Photos.shown ? 'Zdjęcia są widoczne.' : 'Zdjęcia są ukryte.'); };
$('closeViewer').onclick = () => $('viewer').close();
$('viewer').addEventListener('close', () => { Places.job++; Photos.free(); $('big').removeAttribute('src'); });
$('prev').onclick = () => Photos.step(-1);
$('next').onclick = () => Photos.step(1);
$('delPhoto').onclick = () => Photos.remove();
