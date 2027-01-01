'use strict';
/* Moje miejsca: {id, lat, lng, type, name, note, t, photos: [{id, thumb}]}. Duże zdjęcia są w magazynie 'images'.
   Wszystko zapisuje się od razu podczas pisania, bo iPhone potrafi zamknąć aplikację w trakcie robienia zdjęcia. */
const Spots = {
  TYPES: { been: ['Byłam tu', 'M5 12.5l4.5 4.5L19 7.5'], star: ['Ważne dla mnie', 'M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z'], no: ['Nie chcę tu iść', 'M5 5l14 14M19 5L5 19'], want: ['Chcę zobaczyć', 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z'] },
  list: [], markers: L.layerGroup(), now: null, moving: null, draft: null, timer: null, url: null, pic: null, file: null,

  valid(p) {
    return !!p && typeof p.id === 'string' && p.id.length < 60 && Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180 &&
      Object.hasOwn(this.TYPES, p.type) && typeof p.name === 'string' && typeof p.note === 'string' && Number.isFinite(p.t) && Array.isArray(p.photos) &&
      p.photos.every(x => x && typeof x.id === 'string' && typeof x.thumb === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.thumb));
  },
  title: p => p.name.trim() || 'Miejsce bez nazwy',

  async load() { this.list = await run('readonly', s => s.getAll(), 'spots'); this.markers.addTo(map); this.draw(); },
  icon(type) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); path.setAttribute('d', this.TYPES[type][1]); svg.append(path); return svg;
  },
  draw() {
    this.markers.clearLayers();
    for (const p of this.list) {
      const el = document.createElement('div'); el.dataset.type = p.type; el.append(this.icon(p.type));
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: 'spot', html: el, iconSize: [40, 40], iconAnchor: [20, p.type === 'no' ? 20 : 47] }), title: (p.type === 'no' || p.type === 'want' ? this.TYPES[p.type][0] + ': ' : '') + this.title(p), zIndexOffset: -500 }).on('click', () => this.open(p)).addTo(this.markers);
    }
  },

  /* ---------- wskazywanie punktu na mapie ---------- */
  aim() { return L.point(map.getSize().x / 2, (map.getSize().y - $('panel').offsetHeight) / 2); },
  place(spot = null, at = null, draft = null) { // draft: {type, file} dla nowego miejsca
    this.moving = spot; this.draft = draft; follow = false; $('placeShot').hidden = !!spot;
    document.body.classList.add('placing'); $('placeOk').textContent = spot ? 'Przenieś tutaj' : 'Dodaj tutaj';
    const q = this.aim(); $('aim').style.left = q.x + 'px'; $('aim').style.top = q.y + 'px';
    if (at) center(at.lat, at.lng, Math.max(map.getZoom(), 16)); else if (map.getZoom() < 14 && here) { const h = here.getLatLng(); center(h.lat, h.lng); }
  },
  endPlace() { document.body.classList.remove('placing'); this.moving = this.draft = null; },
  async confirm() {
    const q = map.containerPointToLatLng(this.aim()).wrap(), old = this.moving, draft = this.draft; this.endPlace();
    const p = old || { id: 'm' + Date.now() + Math.random().toString(36).slice(2, 6), type: draft?.type || 'been', name: '', note: '', t: Date.now(), photos: [] };
    p.lat = +q.lat.toFixed(6); p.lng = +q.lng.toFixed(6);
    if (!old) this.list.push(p);
    await this.save(p); this.draw(); this.open(p);
    if (draft?.file) this.addPics([draft.file], false);
    navigator.storage?.persist?.().catch(() => {});
  },
  async here() {
    const at = await Photos.now();
    if (!document.body.classList.contains('placing')) return;
    if (!at) return say('Nie znam Twojego położenia. Przesuń mapę palcem.');
    showHere(at[0], at[1]); center(at[0], at[1], Math.max(map.getZoom(), 17));
  },

  /* ---------- karta miejsca ---------- */
  async save(p) { try { await run('readwrite', s => s.put(p), 'spots'); return true; } catch { say('Nie udało się zapisać miejsca. Sprawdź wolne miejsce w telefonie.', true); return false; } },
  flush() { clearTimeout(this.timer); this.timer = null; const p = this.now; if (p && (p.name !== $('spotName').value || p.note !== $('spotNote').value)) { p.name = $('spotName').value; p.note = $('spotNote').value; this.save(p); return true; } return false; },
  open(p) {
    this.now = p; $('spotName').value = p.name; $('spotNote').value = p.note; $('spotMsg').textContent = '';
    $('spotDel').classList.remove('sure'); $('spotDel').textContent = 'Usuń miejsce';
    for (const b of $('spotType').children) b.setAttribute('aria-checked', b.dataset.type === p.type);
    this.pics(); if (!$('spot').open) $('spot').showModal(); $('spotBody').scrollTop = 0;
  },
  pics() {
    const box = $('spotPics'); box.textContent = '';
    for (const x of this.now.photos) { const b = document.createElement('button'), i = new Image(); i.src = x.thumb; i.alt = ''; b.setAttribute('aria-label', 'Powiększ zdjęcie'); b.append(i); b.onclick = () => this.zoom(x); box.append(b); }
  },
  async addPics(files, shot, p = this.now) {
    let bad = 0, full = false;
    for (const [i, f] of files.entries()) {
      $('spotMsg').textContent = `Dodaję zdjęcie ${i + 1} z ${files.length}…`;
      let s, raw; try { raw = shot || this.now === p && Photos.fresh(files, null) ? await f.arrayBuffer() : null; s = await Photos.shrink(f); } catch { bad++; continue; }
      const x = { id: 'i' + Date.now() + Math.random().toString(36).slice(2, 8), thumb: s.thumb };
      try { await run('readwrite', st => st.put(raw ? { id: x.id, buf: raw, type: f.type || 'image/jpeg' } : { id: x.id, buf: s.buf }), 'images'); } catch { full = true; break; }
      if (!this.list.includes(p)) { run('readwrite', st => st.delete(x.id), 'images').catch(() => {}); return; }
      p.photos.push(x); if (!await this.save(p)) { full = true; break; }
      if (this.now === p) this.pics();
    }
    $('spotMsg').textContent = full ? 'Brakuje miejsca w telefonie, więc nie wszystkie zdjęcia zostały dodane.' : bad ? `Nie udało się otworzyć zdjęć: ${bad}.` : '';
  },
  async remove() {
    const b = $('spotDel'), p = this.now;
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Na pewno usunąć?'; return; }
    try { await this.drop(p); } catch { $('spotMsg').textContent = 'Nie udało się usunąć miejsca.'; return; }
    this.now = null; $('spot').close();
  },
  async drop(p) {
    await run('readwrite', s => s.delete(p.id), 'spots'); this.list = this.list.filter(x => x !== p); this.draw();
    for (const x of p.photos) await run('readwrite', s => s.delete(x.id), 'images');
  },

  /* ---------- powiększone zdjęcie ---------- */
  async zoom(x) {
    this.pic = x; this.file = null; $('zoomImg').src = x.thumb; $('zoomSave').hidden = true;
    $('zoomDel').classList.remove('sure'); $('zoomDel').textContent = 'Usuń zdjęcie'; $('zoom').showModal();
    const big = await run('readonly', s => s.get(x.id), 'images').catch(() => null);
    if (!big || this.pic !== x) return;
    this.file = new File([big.buf], 'zdjecie.jpg', { type: big.type || 'image/jpeg' });
    $('zoomImg').src = this.url = URL.createObjectURL(this.file); $('zoomSave').hidden = !navigator.canShare?.({ files: [this.file] });
  },
  async delPic() {
    const b = $('zoomDel'), x = this.pic, p = this.now;
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Na pewno?'; return; }
    const before = p.photos; p.photos = before.filter(q => q !== x);
    if (!await this.save(p)) { p.photos = before; return $('zoom').close(); }
    run('readwrite', s => s.delete(x.id), 'images').catch(() => {}); $('zoom').close(); this.pics();
  },

  /* ---------- lista ---------- */
  rows() {
    const ul = $('spotsList'); ul.textContent = '';
    if (!this.list.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Nie masz jeszcze żadnych miejsc. Dotknij miejsca na mapie albo przytrzymaj palec w dowolnym punkcie.'; return ul.append(li); }
    for (const p of [...this.list].sort((a, b) => b.t - a.t)) {
      const li = document.createElement('li'), b = document.createElement('button'), i = document.createElement('small'), dot = document.createElement('i');
      dot.dataset.type = p.type; dot.append(this.icon(p.type)); b.className = 'show'; b.textContent = this.title(p);
      i.textContent = [this.TYPES[p.type][0], p.photos.length ? 'zdjęcia: ' + p.photos.length : '', p.note.trim().split('\n')[0].slice(0, 60)].filter(Boolean).join(', ');
      b.append(i); b.onclick = () => { $('list').close(); follow = false; center(p.lat, p.lng, Math.max(map.getZoom(), 16)); this.open(p); };
      li.append(dot, b); ul.append(li);
    }
  },
  tab(spots) {
    $('tabWalks').setAttribute('aria-selected', !spots); $('tabSpots').setAttribute('aria-selected', spots);
    $('walks').hidden = $('sums').hidden = spots; $('spotsList').hidden = $('listShot').hidden = !spots; if (spots) this.rows();
  }
};
for (const [id, [name]] of Object.entries(Spots.TYPES)) {
  const b = document.createElement('button'); b.dataset.type = id; b.setAttribute('role', 'radio'); b.append(Spots.icon(id), name);
  b.onclick = () => { const p = Spots.now; p.type = id; for (const c of $('spotType').children) c.setAttribute('aria-checked', c === b); Spots.save(p); Spots.draw(); }; $('spotType').append(b);
}
$('addSpot').onclick = () => document.body.classList.contains('placing') ? Spots.endPlace() : Spots.place();
$('placeHere').onclick = () => Spots.here();
$('placeOk').onclick = () => Spots.confirm();
$('placeNo').onclick = () => { const p = Spots.moving; Spots.endPlace(); if (p) Spots.open(p); };
map.on('click', e => { if (document.body.classList.contains('placing')) center(e.latlng.lat, e.latlng.lng, map.getZoom()); });
for (const id of ['spotName', 'spotNote']) $(id).addEventListener('input', () => { clearTimeout(Spots.timer); Spots.timer = setTimeout(() => Spots.flush(), 400); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Spots.flush(); });
$('spot').addEventListener('close', () => { Spots.flush(); Spots.now = null; Spots.draw(); });
$('spotClose').onclick = () => $('spot').close();
$('spotDel').onclick = () => Spots.remove();
$('spotMove').onclick = () => { const p = Spots.now; $('spot').close(); Spots.place(p, p); };
$('spotShoot').onclick = () => $('spotCamera').click();
$('spotPick').onclick = () => $('spotFile').click();
for (const [id, shot] of [['spotCamera', true], ['spotFile', false]]) $(id).onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length && Spots.now) { Spots.flush(); Spots.addPics(f, shot); } };
$('zoomClose').onclick = () => $('zoom').close();
$('zoomDel').onclick = () => Spots.delPic();
$('zoomSave').onclick = () => { if (Spots.file) navigator.share({ files: [Spots.file] }).catch(() => {}); };
$('zoom').addEventListener('close', () => { if (Spots.url) URL.revokeObjectURL(Spots.url); Spots.url = Spots.pic = Spots.file = null; $('zoomImg').removeAttribute('src'); });
$('tabWalks').onclick = () => Spots.tab(false);
$('tabSpots').onclick = () => Spots.tab(true);
