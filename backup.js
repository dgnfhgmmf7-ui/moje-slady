'use strict';
/* Kopia: trasy, zdjęcia na mapie, moje miejsca z notatkami i same zdjęcia. Plik składamy z kawałków, żeby nie zapełnić pamięci telefonu. */
const Backup = {
  file: null,
  async base64(buf) { const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(new Blob([buf])); }); return url.slice(url.indexOf(',') + 1); },
  bytes(b64) { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; },

  async build() {
    Spots.flush();
    const ids = [...Photos.list.map(p => p.id), ...Spots.list.flatMap(p => p.photos.map(x => x.id))], head = JSON.stringify({ app: 'moje-slady', walks, photos: Photos.list, spots: Spots.list });
    const parts = [head.slice(0, -1) + ',"images":[']; let n = 0;
    for (const [i, id] of ids.entries()) {
      $('export').textContent = `Przygotowuję ${i + 1} z ${ids.length}…`;
      const big = await run('readonly', s => s.get(id), 'images'); if (!big) continue;
      let buf = big.buf, type = big.type || 'image/jpeg';
      if (buf.byteLength > 7e5) try { buf = (await Photos.shrink(new Blob([buf], { type }))).buf; type = 'image/jpeg'; } catch { /* zostaje oryginał */ }
      parts.push(new Blob([(n++ ? ',' : '') + JSON.stringify({ id, type, data: await this.base64(buf) })]));
    }
    parts.push(']}');
    const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
    return new File(parts, `moje-slady-${day}.json`, { type: 'application/json' });
  },
  async give(file) {
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return true; if (e.name === 'NotAllowedError') return false; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
  },
  reset() { this.file = null; $('export').textContent = 'Zapisz kopię'; $('export').disabled = false; },
  /* Przy wielu zdjęciach przygotowanie trwa, a iPhone pozwala zapisać plik tylko zaraz po naciśnięciu. Stąd drugie naciśnięcie. */
  async save() {
    const b = $('export');
    if (this.file) { if (await this.give(this.file)) this.reset(); return; }
    b.disabled = true;
    try { const f = await this.build(); b.disabled = false; if (await this.give(f)) return this.reset(); this.file = f; b.textContent = `Gotowe, zapisz plik (${Math.max(1, Math.round(f.size / 1e6))} MB)`; }
    catch { this.reset(); $('list').close(); say('Nie udało się przygotować kopii.'); }
  },

  async load(f) {
    $('list').close(); let data;
    say('Wczytuję kopię…', true);
    try {
      data = JSON.parse(await f.text()); data.photos ||= []; data.spots ||= []; data.images ||= [];
      const ok = (a, test) => Array.isArray(a) && a.every(test);
      if (!ok(data.walks, w => Track.valid(w)) || !ok(data.photos, p => Photos.valid(p)) || !ok(data.spots, p => Spots.valid(p)) ||
        !ok(data.images, x => x && typeof x.id === 'string' && typeof x.data === 'string' && /^image\/[a-z0-9.+-]+$/.test(x.type))) throw 0;
    } catch { return say('To nie wygląda na kopię z tej aplikacji.'); }
    try {
      const fresh = (list, have) => list.filter(x => !have.some(y => y.id === x.id));
      const put = (list, store) => run('readwrite', s => { let r = s.count(); for (const x of list) r = s.put(x); return r; }, store);
      const w = fresh(data.walks, walks), p = fresh(data.photos, Photos.list), m = fresh(data.spots, Spots.list);
      const have = new Set(await run('readonly', s => s.getAllKeys(), 'images')), want = new Set([...data.photos.map(x => x.id), ...data.spots.flatMap(x => x.photos.map(y => y.id))]);
      for (const x of data.images) if (!have.has(x.id) && want.has(x.id)) await put([{ id: x.id, type: x.type, buf: this.bytes(x.data) }], 'images');
      await put(w, 'walks'); walks.push(...w); await put(p, 'photos'); Photos.list.push(...p); await put(m, 'spots'); Spots.list.push(...m);
      trails.draw(); Photos.draw(); Spots.draw(); refresh(); fit(walks);
      say(w.length + p.length + m.length ? `Wczytano z kopii. Trasy: ${w.length}, zdjęcia: ${p.length}, miejsca: ${m.length}.` : 'Wszystko z tej kopii już tu jest.');
    } catch { say('Nie udało się wczytać całej kopii. Sprawdź wolne miejsce w telefonie i spróbuj ponownie.', true); }
  }
};
$('export').onclick = () => Backup.save();
$('import').onclick = () => $('file').click();
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) Backup.load(f); };
$('list').addEventListener('close', () => { if (Backup.file) Backup.reset(); });
