'use strict';
/* „Chcę zobaczyć” ze screenshota: napisy odczytuje telefon, a do wyszukiwarki map trafia tylko to, co wygląda na nazwę lub adres.
   Gdy wynik jest pewny, miejsce od razu pojawia się na mapie. Gdy nie, wybiera się je z listy. */
const Shot = {
  job: 0, file: null, spot: null, asked: [],

  /* ---------- co w napisach może być nazwą miejsca ---------- */
  NOISE: new Set(('obserwuj obserwujesz obserwowani follow following followers lubie to polubienia polubien likes like odpowiedz reply komentarz komentarze komentarzy comments skomentuj dodaj udostepnij share zapisz zapisano save saved szukaj search wyszukaj trasa wskazowki directions zadzwon call rozpocznij start strona witryna website opinie reviews zdjecia photos informacje about przeglad overview menu otwarte open zamkniete closed wiadomosc wiadomosci message wyslij send wiecej more zobacz tlumaczenie translation przetlumacz instagram tiktok facebook google maps mapy youtube pinterest safari reels rolki sponsorowane sponsored reklama post posty posts profil profile znajomi dla ciebie for you na zywo live przyjaciele friends home glowna inbox skrzynka odbiorcza dzwiek oryginalny original audio sound czynne teraz now w poblizu nearby zarezerwuj stolik rezerwuj book zamow online order aktualnosci updates gotowe done anuluj cancel wstecz back dzis dzisiaj wczoraj today yesterday temu ago godz min tyg dni liczba ukryj zamkniecie otwarcie wkrotce').split(' ')),
  LINKS: new Set('de da di del della delle du des la le les el al the of and und am an im zum zur der die das pod na w we i u nad przy sw ks jana'.split(' ')),
  COUNTRY: new Set('polska poland polen niemcy germany deutschland wlochy italy italia hiszpania spain espana francja france austria osterreich czechy czechia czech cesko slowacja slovakia wegry hungary portugalia portugal grecja greece chorwacja croatia hrvatska anglia england uk szwajcaria switzerland holandia netherlands nederland belgia belgium dania denmark szwecja sweden norwegia norway japonia japan turcja turkey usa irlandia ireland szkocja scotland'.split(' ')),

  /* Popularne miasta w odmianie i w hasztagach: „w Rzymie”, „#rome”. */
  CITIES: 'krakow:Kraków cracow:Kraków warszaw:Warszawa warsaw:Warszawa gdansk:Gdańsk gdyni:Gdynia sopo:Sopot wroclaw:Wrocław poznan:Poznań lodzi:Łódź lublin:Lublin katowic:Katowice toruni:Toruń torun:Toruń zakopan:Zakopane szczecin:Szczecin rzym:Rzym rome:Rzym roma:Rzym mediolan:Mediolan milan:Mediolan wenecj:Wenecja venic:Wenecja florencj:Florencja florence:Florencja neapol:Neapol paryz:Paryż paris:Paryż londyn:Londyn london:Londyn berlin:Berlin monachi:Monachium munich:Monachium munchen:Monachium frankfur:Frankfurt hambur:Hamburg koloni:Kolonia wiedni:Wiedeń wieden:Wiedeń vienna:Wiedeń wien:Wiedeń prag:Praga pradz:Praga budapesz:Budapeszt budapest:Budapeszt barcelon:Barcelona madry:Madryt madrid:Madryt sewill:Sewilla walencj:Walencja lizbon:Lizbona lisbon:Lizbona porto:Porto amsterdam:Amsterdam bruksel:Bruksela kopenha:Kopenhaga sztokholm:Sztokholm aten:Ateny stambu:Stambuł istanbul:Stambuł tokio:Tokio tokyo:Tokio dublin:Dublin edynbur:Edynburg'.split(' ').map(x => x.split(':')),

  /* Odczyt myli „#” z „H”, a numer z listy („1. Nazwa”) nie należy do nazwy. */
  tidy: s => s.replace(/(^|\s)H(?=[bcdfgjklmnpqrstvwxz]\p{Ll})/gu, '$1#').replace(/^[^\p{L}\d#@„"]+|[^\p{L}\d)”"!.]+$/gu, '').replace(/^(?:[a-zA-Z\d]|[^\p{L}\d\s]+)\s+(?=\p{Lu})/u, '').replace(/^\d{1,2}[.)]\s+(?=\p{Lu})/u, '').replace(/\s+/g, ' ').trim(),

  /* lines: [{text, conf, size, y}] od góry. Zwraca {names, street, city, text}. */
  plan(lines) {
    const rows = lines.map(l => ({ ...l, text: this.tidy(l.text) })).filter(l => l.text.length >= 3 && !(l.y < 0.08 && /\b\d{1,2}:\d{2}\b|\b[345]G\b|LTE|\d%/.test(l.text))), names = new Map();
    let street = '', streetAt = -1, city = '';
    for (const [i, l] of rows.entries()) {
      const zip = /(?:^|[\s,])(?:\d{2}-\d{3}|\d{5}|\d{4})\s+(\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?)/u.exec(l.text), parts = l.text.split(/\s*,\s*/);
      if (!city && zip) city = zip[1];
      const c = parts.findIndex((p, k) => k && this.COUNTRY.has(Sign.fold(p))); if (!city && c > 0) city = parts[c - 1].replace(/^[\d\s-]+/, '');
      /* „Hala Koszyki, Warszawa”, czyli oznaczenie miejsca z Instagrama. */
      if (!city && parts.length === 2 && l.text.length < 60 && parts.every(p => /^\p{Lu}[\p{L}\d\s.'&-]+$/u.test(p)) && parts[1].split(' ').length <= 3 && !/\d/.test(l.text)) city = parts[1];
      const s = /^(?:(?:ul|al|pl|os)\.?\s+)?\p{L}[\p{L}.\s'-]{2,40}\s\d{1,4}\s?[a-zA-Z]?(?:\/\d+)?$/u.exec(parts[0]) || /^(?:via|viale|piazza|rue|calle|carrer|rua)\s.+$/iu.exec(parts[0]);
      if (!street && s && (parts.length > 1 || /^(ul|al|pl|os)\.?\s/i.test(l.text) || zip || /(stra(ss|ß)e|str\.|platz|gasse|weg|allee)\s*\d/i.test(l.text))) { street = s[0]; streetAt = i; if (!city && parts.length > 1 && /^\p{Lu}[\p{L}\s-]+$/u.test(parts.at(-1)) && !this.COUNTRY.has(Sign.fold(parts.at(-1)))) city = parts.at(-1); }
    }
    const top = Math.max(...rows.map(l => l.size), 0.001), own = Sign.fold(city);
    const add = (text, value) => {
      text = text.replace(/^[„"'”]+|[„"'”.!,:;]+$/g, '').trim(); const f = Sign.fold(text), w = f.split(' ');
      if (f.length < 4 || text.length > 50 || f === own || this.COUNTRY.has(f) || w.every(x => this.NOISE.has(x) || Sign.COMMON.has(x) || /^\d+$/.test(x) || x.length < 2)) return;
      if (!(names.get(f)?.value >= value)) names.set(f, { text, value });
    };
    for (const [i, l] of rows.entries()) {
      const t = l.text; if (/^[@#]|https?:|www\.|\.(com|pl|de)\b|\S@\S|\p{L}\.\p{L}{2}|^[\d\s.,:%()+-]+$|_/iu.test(t) || i === streetAt || l.conf < 55) continue;
      const base = l.size / top * 40 + (l.conf - 60) / 4 + (streetAt > i && streetAt - i <= 4 ? 25 - 4 * (streetAt - i) : 0);
      const parts = t.split(/\s*[,|•·]\s*/), head = parts[0], words = head.split(' ');
      const caps = words.filter(w => /^[„"(]?[\p{Lu}\d]/u.test(w)).length, kind = Sign.fold(head).split(' ').some(w => Sign.COMMON.has(w)) ? 15 : 0;
      const where = parts.length > 1 && parts.slice(1).some(p => this.COUNTRY.has(Sign.fold(p)) || own && Sign.fold(p) === own) ? 20 : 0;
      if (words.length <= 7 && head.length <= 50 && /^[„"(]?(?:\d+\s)?\p{Lu}/u.test(head) && !/[.!?]$/.test(head)) add(head, base + caps / words.length * 20 + kind + where);
      /* Nazwa w środku zdania: ciąg słów wielką literą albo tekst w cudzysłowie. */
      for (const m of t.matchAll(/„([^”"]{3,50})[”"]/g)) add(m[1], base + 25);
      let run = []; const end = () => { while (run.length && this.LINKS.has(Sign.fold(run.at(-1)))) run.pop(); if (run.length > 1) add(run.join(' '), base + 10 + (run.some(w => Sign.COMMON.has(Sign.fold(w))) ? 15 : 0)); run = []; };
      for (const w of t.split(' ')) { const bare = w.replace(/^[^\p{L}\d]+|[^\p{L}\d.'-]+$/gu, ''); if (/^\p{Lu}/u.test(bare) || run.length && this.LINKS.has(Sign.fold(bare))) { run.push(bare); if (/[,.!?;:]$/.test(w) && bare.length > 3) end(); } else end(); }
      end();
    }
    const hints = rows.flatMap(l => [...l.text.matchAll(/(?:^|\s)(?:we?|do|in|near|koło)\s(\p{Lu}\p{Ll}{3,})/gu)].map(m => Sign.fold(m[1]))).concat(rows.flatMap(l => l.text.match(/#\p{L}{4,}/gu) || []).map(x => Sign.fold(x)));
    const known = Sign.fold(city) && this.CITIES.find(([stem]) => Sign.fold(city).startsWith(stem)); if (known) city = known[1];
    if (!city) for (const h of hints) { const c = this.CITIES.find(([stem]) => h.startsWith(stem) && h.length <= stem.length + 4); if (c) { city = c[1]; break; } }
    return { hints, known: this.CITIES.some(c => c[1] === city), names: [...names.values()].sort((a, b) => b.value - a.value).slice(0, 5).map(n => n.text), street, city, text: rows.map(l => l.text).join(' ') };
  },

  /* ---------- wyszukiwanie ---------- */
  WIDE: new Set(['place', 'boundary', 'highway', 'landuse', 'waterway']),
  /* Środek mapy zaokrąglony do około 10 km, żeby wśród takich samych nazw wygrała ta z Twojej okolicy. */
  area() { const c = map.getCenter().wrap(); return [+c.lat.toFixed(1), +c.lng.toFixed(1)]; },
  async ask(q) {
    const [la, lo] = this.area(); this.asked.push(q);
    const list = await Places.nominatim('search', { q, limit: 40, viewbox: [lo - 0.4, la + 0.3, lo + 0.4, la - 0.3].join() });
    return list.filter(x => x.name && !Places.SKIP.has(x.type)).map(x => {
      const a = x.address || {}, t = x.extratags || {};
      return { osm: x.osm_type[0].toUpperCase() + x.osm_id, name: x.name, kind: x.category === 'highway' ? 'Ulica' : Places.kind(x.category, x.type, t), at: [+x.lat, +x.lon], full: x, road: a.road || a.pedestrian || a.square || '', nr: a.house_number || '',
        city: a.city || a.town || a.village || '', country: a.country || '', rank: +x.importance || 0, wide: this.WIDE.has(x.category), q };
    });
  },
  /* Ta sama nazwa tuż obok to zwykle to samo miejsce narysowane dwa razy. */
  merge(list) {
    const out = [];
    for (const p of list) { const i = out.findIndex(o => o.osm === p.osm || Sign.fold(o.name) === Sign.fold(p.name) && Track.dist(o.at, p.at) < 250); if (i < 0) out.push(p); else if (out[i].wide && !p.wide) out[i] = p; }
    return out;
  },
  /* Jak bardzo wynik zgadza się z tym, co widać na screenshocie? */
  judge(p, plan) {
    const seen = Sign.fold(plan.text).split(' '), has = s => { const w = Sign.fold(s).split(' ').filter(x => x.length >= 3); return w.length > 0 && w.every(x => seen.some(y => Sign.near(x, y))); };
    const all = Sign.fold(p.name).split(' ').filter(w => w.length >= 2), own = all.filter(w => !Sign.COMMON.has(w) && !this.LINKS.has(w)), use = own.length ? own : all;
    const hit = use.filter(w => seen.some(y => Sign.near(w, y))), got = hit.join('').length;
    p.cover = got / Math.max(1, use.join('').length); p.letters = got; p.plain = !own.length;
    /* Znane miejsce bywa na mapie pod dłuższą nazwą: „Basílica de la Sagrada Família”. */
    const short = Sign.fold(p.q).split(' ').filter(w => w.length >= 3 && !Sign.COMMON.has(w)); if (p.rank >= 0.4 && short.length && short.every(w => all.some(x => Sign.near(w, x)))) p.cover = Math.max(p.cover, 0.9);
    p.street = !!p.road && has(p.road); p.door = p.street && !!p.nr && seen.includes(Sign.fold(p.nr));
    /* „w Rzymie” pasuje do „Rzym”, „#krakow” do „Kraków”. */
    const stem = s => { const f = Sign.fold(s), n = Math.max(4, f.length - 2); return f.length >= 4 && plan.hints.some(h => h.slice(0, n) === f.slice(0, n)); };
    p.town = !!p.city && (has(p.city) || stem(p.city)) || !!plan.city && (Sign.fold(p.city) === Sign.fold(plan.city) || !plan.known && p.q.endsWith(' ' + plan.city));
    p.stop = ['railway', 'public_transport'].includes(p.full.category);
    p.score = p.cover * 100 + Math.min(got, 20) + (p.street ? 25 : 0) + (p.door ? 20 : 0) + (p.town ? 25 : stem(p.country) ? 10 : 0) + p.rank * 40 - (p.wide ? 40 : 0) - (p.plain || p.stop ? 30 : 0);
    return p;
  },
  sure(list) {
    const [a, b] = list; if (!a || a.wide || a.plain || a.cover < 0.8 || a.letters < 4) return null;
    const rival = b && !b.wide && (!b.stop || a.stop) && a.rank - b.rank < 0.3 && b.cover >= a.cover - 0.1 && b.letters >= a.letters - 2;
    if (a.street && (a.door || a.town) && !(rival && b.street && b.door === a.door)) return a;
    if (a.town && !(rival && b.town)) return a;
    return a.letters >= 6 && a.cover === 1 && a.rank >= 0.4 && !(rival && b.rank > a.rank - 0.15) ? a : null;
  },
  async search(plan, alive) {
    let list = [], failed = 0, tries = 0;
    const go = async q => { if (!alive() || this.asked.includes(q)) return null; tries++; try { list = this.merge([...list, ...await this.ask(q)]).map(p => this.judge(p, plan)).filter(p => p.cover >= 0.5 && p.letters >= 3).sort((a, b) => b.score - a.score); } catch { failed++; } return this.sure(list); };
    for (const n of plan.names.slice(0, 3)) {
      const has = plan.city && Sign.fold(n).includes(Sign.fold(plan.city));
      const hit = await go(plan.city && !has ? n + ' ' + plan.city : n); if (hit) return { hit, list };
    }
    /* „Trattoria Da Enzo” bywa na mapie jako „Da Enzo al 29”. */
    const bare = (plan.names[0] || '').split(' ').filter(w => !Sign.COMMON.has(Sign.fold(w))).join(' ');
    if (plan.city && bare.length >= 5 && bare !== plan.names[0] && !list.length) { const hit = await go(bare + ' ' + plan.city); if (hit) return { hit, list }; }
    if (plan.city && plan.names[0] && !list.length) { const hit = await go(plan.names[0]); if (hit) return { hit, list }; }
    /* Lokalu może nie być na mapie, ale adres zwykle jest. */
    let door = null;
    if (plan.street && plan.city && alive()) { const q = plan.street.replace(/^(ul|os)\.?\s+/i, '') + ', ' + plan.city; this.asked.push(q); tries++;
      try { const x = (await Places.nominatim('search', { q, limit: 1 }))[0]; if (x?.address?.house_number) door = { name: plan.names[0] || q, kind: 'Adres ze screenshota', at: [+x.lat, +x.lon], road: x.address.road || '', nr: x.address.house_number, city: plan.city, address: q }; } catch { failed++; } }
    return { hit: null, list: door ? [door, ...list] : list, failed: tries > 0 && failed === tries };
  },

  /* ---------- karta ---------- */
  el: (...a) => Places.el(...a), button: (...a) => Places.button(...a),
  fill(...nodes) { $('shotBody').replaceChildren(...nodes.filter(Boolean)); $('shotBody').scrollTop = 0; },
  close: () => $('shot').close(),
  open() {
    if ($('list').open) $('list').close();
    if (document.body.classList.contains('placing')) Spots.endPlace();
    this.job++; this.file = this.spot = null; this.asked = [];
    this.fill(this.el('b', 'Chcę zobaczyć', 'name'), this.el('p', 'Wybierz screenshot, na którym widać nazwę miejsca, najlepiej razem z miastem lub adresem. Aplikacja znajdzie je i oznaczy na mapie.'),
      this.button('Wybierz screenshot', () => $('shotFile').click(), 'main'), this.form(''), this.button('Wskaż na mapie', () => this.byHand()),
      this.el('small', 'Screenshot zostaje w telefonie. Do serwisów OpenStreetMap i Wikipedia trafiają tylko odczytane z niego napisy, które wyglądają na nazwę lub adres, albo nazwa wpisana przez Ciebie, oraz przybliżona okolica widoczna na mapie. Przy pierwszym użyciu aplikacja może pobrać około 7 MB.'),
      this.button('Zamknij', this.close));
    if (!$('shot').open) $('shot').showModal();
  },
  form(value) {
    const f = this.el('form'), i = this.el('input'); i.placeholder = 'Albo wpisz nazwę i miasto'; i.setAttribute('aria-label', 'Nazwa miejsca i miasto'); i.maxLength = 100; i.value = value; i.enterKeyHint = 'search'; i.autocomplete = 'off';
    f.append(i, this.button('Szukaj')); f.onsubmit = e => { e.preventDefault(); i.blur(); if (i.value.trim()) this.typed(i.value.trim()); }; return f;
  },
  byHand() { const file = this.file; this.close(); Spots.place(null, null, { type: 'want', file }); },

  async take(file) {
    const job = ++this.job, alive = () => job === this.job; this.file = file; this.asked = []; this.spot = null;
    const step = t => this.fill(this.el('b', 'Chcę zobaczyć', 'name'), this.el('p', t), this.button('Zamknij', this.close));
    step('Odczytuję napisy ze screenshota…');
    let lines; try { lines = await Sign.lines(file); } catch { if (alive()) this.choose([], 'Nie udało się odczytać screenshota. Sprawdź internet i spróbuj ponownie albo wpisz nazwę.'); return; }
    if (!alive()) return;
    const plan = this.plan(lines);
    if (!plan.names.length && !plan.street) return this.choose([], 'Nie widzę na tym screenshocie nazwy miejsca. Wpisz ją albo wskaż punkt na mapie.');
    step(plan.names[0] ? `Szukam miejsca: ${plan.names[0]}…` : 'Szukam adresu…');
    const r = await this.search(plan, alive); if (!alive()) return;
    if (r.hit) return this.keep(r.hit, r.list, true);
    this.choose(r.list, !r.failed && plan.city && r.list.length && !r.list.some(p => p.town || p.address) ? `Nie ma tego miejsca na mapie miasta ${plan.city}. Czy to jedno z tych?` : r.failed ? 'Nie udało się połączyć. Sprawdź internet i spróbuj ponownie.' : r.list.length ? 'Które miejsce chcesz zobaczyć?' : 'Nie udało się znaleźć tego miejsca na mapie.', plan.names[0] ? plan.names[0] + (plan.city ? ' ' + plan.city : '') : '', r.failed);
  },
  async typed(q) {
    const job = ++this.job; this.asked = [];
    this.fill(this.el('b', 'Chcę zobaczyć', 'name'), this.el('p', `Szukam: ${q}…`), this.button('Zamknij', this.close));
    let list = [], failed = false; try { list = this.merge(await this.ask(q)); } catch { failed = true; }
    if (job === this.job) this.choose(list, failed ? 'Nie udało się połączyć. Sprawdź internet i spróbuj ponownie.' : list.length ? 'Które miejsce chcesz zobaczyć?' : 'Nie ma takiego miejsca na mapie. Sprawdź pisownię albo dopisz miasto.', q);
  },
  where: p => [[p.road, p.nr].filter(Boolean).join(' '), p.city, p.country].filter(Boolean).join(', '),
  choose(list, head, value = '', again = false) {
    const ul = this.el('ul');
    for (const p of list.slice(0, 8)) { const li = this.el('li'), b = this.button(p.name, () => this.keep(p, list, false)); b.append(this.el('small', [p.kind, this.where(p)].filter(Boolean).join(', '))); li.append(b); ul.append(li); }
    this.fill(this.el('b', head, 'name'), list.length ? ul : null, again && this.file ? this.button('Spróbuj ponownie', () => this.take(this.file), 'main') : null, this.form(value), this.button('Wskaż na mapie', () => this.byHand()), this.button('Wybierz inny screenshot', () => $('shotFile').click()),
      this.asked.length ? this.el('small', 'Szukane: ' + this.asked.join('; ')) : null, this.el('small', 'Dane: © OpenStreetMap'), this.button('Zamknij', this.close));
  },

  /* Zapisuje miejsce od razu, a opis dopisuje, gdy się wczyta. */
  async keep(p, list, auto) {
    const job = ++this.job, file = this.file, [lat, lng] = p.at;
    const old = Spots.list.find(s => s.name === p.name && Track.dist([s.lat, s.lng], [lat, lng]) < 40);
    const s = old || { id: 'm' + Date.now() + Math.random().toString(36).slice(2, 6), lat: +lat.toFixed(6), lng: +lng.toFixed(6), type: 'want', name: p.name.slice(0, 120), note: '', t: Date.now(), photos: [] };
    if (!old) { if (!await Spots.save(s)) return this.close(); Spots.list.push(s); Spots.draw(); navigator.storage?.persist?.().catch(() => {}); }
    this.spot = old ? null : s; follow = false; center(s.lat, s.lng, 16);
    const about = this.el('p', p.full ? 'Sprawdzam, co to za miejsce…' : '');
    const view = () => { if (job !== this.job) return; this.fill(this.el('b', p.name, 'name'), this.el('small', [p.kind, this.where(p)].filter(Boolean).join(', ')), this.el('p', old ? `To miejsce już masz na mapie jako „${Spots.TYPES[old.type][0]}”.` : 'Oznaczone na mapie jako „Chcę zobaczyć”.'), about.textContent ? about : null,
      this.button('Gotowe', this.close, 'main'), this.button('Notatka i zdjęcia', () => { this.close(); Spots.open(s); }),
      this.button('To inne miejsce', () => this.undo(list)), auto ? this.el('small', 'Rozpoznane po napisach ze screenshota.') : null, this.el('small', 'Dane: © OpenStreetMap, Wikipedia')); };
    view();
    if (file && !old) await Spots.addPics([file], false, s);
    if (!p.full) return;
    const d = await Places.details({ ...p, wiki: '' }).catch(() => null), text = d ? [d.lead, d.about, d.more].filter(Boolean).join(' ') : '';
    about.textContent = text; view();
    if (!text || old || !Spots.list.includes(s) || s.note || Spots.now === s && $('spotNote').value) return;
    const addr = this.where(p); s.note = text + (addr ? '\n' + addr : ''); if (Spots.now === s) $('spotNote').value = s.note;
    await Spots.save(s);
  },
  async undo(list) {
    const s = this.spot; this.spot = null; this.job++; if (s) await Spots.drop(s).catch(() => {});
    this.choose(list, 'Które miejsce chcesz zobaczyć?');
  }
};
if (typeof module !== 'undefined') module.exports = Shot;
else {
  $('shotFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) Shot.take(f); };
  $('placeShot').onclick = $('listShot').onclick = () => Shot.open();
  $('shot').addEventListener('close', () => { Shot.job++; Shot.file = Shot.spot = null; });
}
