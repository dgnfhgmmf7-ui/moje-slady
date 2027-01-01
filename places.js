'use strict';
/* Informacje o miejscu ze zdjęcia. Na zewnątrz trafia tylko położenie albo wpisana nazwa, nigdy zdjęcie.
   Źródła bez kluczy i kont: Nominatim i Photon (dane OpenStreetMap), Wikipedia, Wikidata. */
const Places = {
  KINDS: {
    bank: 'Bank', atm: 'Bankomat', restaurant: 'Restauracja', cafe: 'Kawiarnia', bar: 'Bar', pub: 'Pub', fast_food: 'Bar szybkiej obsługi', ice_cream: 'Lodziarnia', pharmacy: 'Apteka', hospital: 'Szpital', clinic: 'Przychodnia', doctors: 'Gabinet lekarski', dentist: 'Dentysta', school: 'Szkoła', kindergarten: 'Przedszkole', university: 'Uczelnia', library: 'Biblioteka', theatre: 'Teatr', cinema: 'Kino', arts_centre: 'Centrum sztuki', townhall: 'Urząd miasta', police: 'Policja', post_office: 'Poczta', fuel: 'Stacja paliw', marketplace: 'Targ', fountain: 'Fontanna', place_of_worship: 'Świątynia', embassy: 'Ambasada', courthouse: 'Sąd',
    church: 'Kościół', cathedral: 'Katedra', chapel: 'Kaplica', synagogue: 'Synagoga', mosque: 'Meczet', monastery: 'Klasztor', castle: 'Zamek', palace: 'Pałac', monument: 'Pomnik', memorial: 'Miejsce pamięci', ruins: 'Ruiny', archaeological_site: 'Stanowisko archeologiczne', city_gate: 'Brama miejska', tower: 'Wieża', bridge: 'Most', tomb: 'Grobowiec',
    museum: 'Muzeum', gallery: 'Galeria', hotel: 'Hotel', hostel: 'Hostel', attraction: 'Atrakcja', artwork: 'Dzieło sztuki', viewpoint: 'Punkt widokowy', zoo: 'Zoo', park: 'Park', garden: 'Ogród', playground: 'Plac zabaw', stadium: 'Stadion', sports_centre: 'Centrum sportowe', fitness_centre: 'Siłownia',
    supermarket: 'Supermarket', convenience: 'Sklep spożywczy', bakery: 'Piekarnia', clothes: 'Sklep odzieżowy', shoes: 'Sklep obuwniczy', books: 'Księgarnia', hairdresser: 'Fryzjer', beauty: 'Salon urody', chemist: 'Drogeria', optician: 'Optyk', jewelry: 'Jubiler', florist: 'Kwiaciarnia', mall: 'Galeria handlowa', department_store: 'Dom towarowy', insurance: 'Ubezpieczenia', estate_agent: 'Biuro nieruchomości', lawyer: 'Kancelaria', station: 'Stacja'
  },
  GROUPS: { amenity: 'Miejsce', shop: 'Sklep', tourism: 'Turystyka', historic: 'Zabytek', office: 'Biuro', leisure: 'Rekreacja', craft: 'Rzemiosło', healthcare: 'Zdrowie', building: 'Budynek', man_made: 'Obiekt', railway: 'Kolej' },
  SKIP: new Set(['parking', 'parking_entrance', 'parking_space', 'bench', 'waste_basket', 'vending_machine', 'bicycle_parking', 'post_box', 'recycling', 'toilets', 'information', 'telephone', 'charging_station', 'bus_stop', 'tram_stop', 'tomb', 'grave', 'wayside_cross', 'boundary_stone']),

  kind(key, value, tags = {}) {
    if (value === 'place_of_worship') { const t = [tags.building, tags.historic].find(x => this.KINDS[x]); if (t) return this.KINDS[t]; if (tags.religion === 'christian') return 'Kościół'; }
    return this.KINDS[value] || (key === 'building' && this.KINDS[tags.historic]) || this.GROUPS[key] || 'Miejsce';
  },

  /* Nominatim prosi o najwyżej jedno zapytanie na sekundę. */
  last: 0,
  async nominatim(path, params) {
    const wait = this.last + 1100 - Date.now(); this.last = Math.max(Date.now(), this.last + 1100);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    return this.get('https://nominatim.openstreetmap.org/' + path, { ...params, format: 'jsonv2', extratags: 1, addressdetails: 1, 'accept-language': 'pl' });
  },
  async get(url, params, again = 1) {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), 12000);
    try { const r = await fetch(url + '?' + new URLSearchParams(Object.entries(params).flatMap(([k, v]) => [].concat(v).map(x => [k, x]))), { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
    catch (e) { if (!again || !(e instanceof TypeError)) throw e; } // zerwane połączenie: jedna ponowna próba
    finally { clearTimeout(timer); }
    await new Promise(r => setTimeout(r, 1200));
    return this.get(url, params, again - 1);
  },

  /* Odległość w metrach od zdjęcia do obrysu miejsca; 0, gdy stoisz w środku. */
  far(at, box) { const c = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b)); return Track.dist([at.lat, at.lng], [c(at.lat, +box[0], +box[1]), c(at.lng, +box[2], +box[3])]); },

  fromNominatim(x, at) {
    if (!x || !x.osm_id || !x.name || this.SKIP.has(x.type)) return null;
    return { osm: x.osm_type[0].toUpperCase() + x.osm_id, name: x.name, kind: this.kind(x.category, x.type, x.extratags || {}), d: this.far(at, x.boundingbox), atm: x.type === 'atm', full: x };
  },
  fromPhoton(f, at) {
    const p = f?.properties, g = f?.geometry?.coordinates;
    if (!p || !p.name || !p.osm_id || !Array.isArray(g) || !this.GROUPS[p.osm_key] || this.SKIP.has(p.osm_value)) return null;
    const e = p.extent, box = Array.isArray(e) && e.length === 4 ? [e[1], e[3], e[0], e[2]] : [g[1], g[1], g[0], g[0]];
    return { osm: p.osm_type + p.osm_id, name: p.name, kind: this.kind(p.osm_key, p.osm_value), d: this.far(at, box), atm: p.osm_value === 'atm' };
  },

  merge(groups) {
    const out = [];
    for (const p of groups.flat()) {
      if (!p) continue;
      const same = out.find(o => o.osm && o.osm === p.osm || p.wiki && (o.wiki === p.wiki || o.full?.extratags?.wikipedia === 'pl:' + p.wiki || o.name.toLowerCase() === p.name.toLowerCase()));
      if (!same) out.push(p);
      else if (p.wiki) same.wiki = p.wiki;
    }
    return out.sort((a, b) => a.atm - b.atm || a.d - b.d).slice(0, 15);
  },

  /* Co jest obok zdjęcia? Jedno niedostępne źródło nie psuje reszty. */
  async nearby(at) {
    const r = at.exact ? 100 : 180;
    const all = await Promise.allSettled([
      this.nominatim('reverse', { lat: at.lat, lon: at.lng, layer: 'poi,manmade', zoom: 18 }).then(x => [this.fromNominatim(x, at)]),
      this.get('https://photon.komoot.io/reverse', { lat: at.lat, lon: at.lng, lang: 'default', radius: r / 1000, limit: 50, osm_tag: ['!historic:tomb', '!amenity:bench', '!amenity:parking', '!amenity:vending_machine', '!highway', '!place'] }).then(x => x.features.map(f => this.fromPhoton(f, at))),
      this.get('https://pl.wikipedia.org/w/api.php', { action: 'query', list: 'geosearch', gscoord: at.lat + '|' + at.lng, gsradius: r, gslimit: 10, format: 'json', origin: '*' })
        .then(x => x.query.geosearch.map(g => ({ wiki: g.title, name: g.title, kind: 'Artykuł w Wikipedii', d: g.dist, atm: false })))
    ]);
    if (all.every(x => x.status === 'rejected')) throw new Error('offline');
    const list = this.merge(all.map(x => x.value || [])).filter(p => p.d <= r);
    list.partial = all.some(x => x.status === 'rejected');
    return list;
  },

  /* Szukanie po nazwie z szyldu, do około 400 m od zdjęcia. */
  async search(name, at) {
    const dy = 0.0036, dx = dy / Math.cos(at.lat * Math.PI / 180);
    const x = await this.nominatim('search', { q: name, viewbox: [at.lng - dx, at.lat + dy, at.lng + dx, at.lat - dy].join(), bounded: 1, limit: 10 });
    return this.merge([x.map(y => this.fromNominatim(y, at))]);
  },

  hours(s) {
    const d = { Mo: 'pn.', Tu: 'wt.', We: 'śr.', Th: 'czw.', Fr: 'pt.', Sa: 'sob.', Su: 'niedz.', PH: 'święta', off: 'zamknięte', closed: 'zamknięte' };
    return s === '24/7' ? 'całą dobę' : s.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, m => d[m]).replace(/,(?=\S)/g, ', ').replace(/;\s*/g, '\n');
  },
  link(u) { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } },

  rows(x) {
    const t = x.extratags || {}, a = x.address || {}, rows = [], add = (k, v, href) => { if (v) rows.push(href ? [k, String(v), href] : [k, String(v)]); };
    add('Adres', [[a.road || a.pedestrian || a.square, a.house_number].filter(Boolean).join(' '), [a.postcode, a.city || a.town || a.village].filter(Boolean).join(' ')].filter(Boolean).join(', '));
    add('Godziny', t.opening_hours && this.hours(t.opening_hours));
    const phone = t.phone || t['contact:phone'], site = this.link(t.website || t['contact:website'] || t.url || '');
    add('Telefon', phone, phone && 'tel:' + phone.split(';')[0].replace(/[^\d+]/g, ''));
    add('Strona', site && new URL(site).hostname.replace(/^www\./, ''), site);
    add('Powstanie', t.start_date); add('Architekt', t.architect);
    add('Styl', { gothic: 'gotyk', baroque: 'barok', renaissance: 'renesans', neogothic: 'neogotyk', 'neo-gothic': 'neogotyk', neoclassicism: 'klasycyzm', romanesque: 'romański', modern: 'modernizm', art_nouveau: 'secesja' }[t['building:architecture']]);
    if (t.heritage) add('Zabytek', t['ref:nid'] ? 'w rejestrze, nr ' + t['ref:nid'].replace(/;/g, ', ') : 'pod ochroną');
    add('Wysokość', /^\d+([.,]\d+)?$/.test(t.height || '') && t.height + ' m');
    return rows;
  },

  /* Artykuł: najpierw po polsku, a jeśli go nie ma, w języku podanym w danych. */
  async article(tag, item) {
    let m = /^([a-z-]{2,12}):(.+)$/.exec(tag || ''), lang = m?.[1], title = m?.[2];
    if (lang !== 'pl' && /^Q\d+$/.test(item || '')) try {
      const e = (await this.get('https://www.wikidata.org/w/api.php', { action: 'wbgetentities', ids: item, props: 'sitelinks', sitefilter: 'plwiki|enwiki|dewiki', format: 'json', origin: '*' })).entities[item].sitelinks;
      if (e.plwiki) { lang = 'pl'; title = e.plwiki.title; } else if (!title) for (const l of ['en', 'de']) if (e[l + 'wiki'] && !title) { lang = l; title = e[l + 'wiki'].title; }
    } catch { /* zostaje artykuł z danych mapy */ }
    if (!title) return null;
    const q = await this.get(`https://${lang}.wikipedia.org/w/api.php`, { action: 'query', prop: 'extracts', exintro: 1, explaintext: 1, redirects: 1, titles: title, format: 'json', formatversion: 2, origin: '*' });
    const p = q.query.pages[0]; if (!p || p.missing || !p.extract) return null;
    const text = p.extract.trim();
    return { text: text.length > 1500 ? text.slice(0, text.lastIndexOf(' ', 1500)) + '…' : text, url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, lang };
  },

  async details(p) {
    let x = p.full; const out = { name: p.name, kind: p.kind, rows: [], text: '', url: '', lang: '', brand: false, partial: false };
    if (!x && p.osm) try { x = (await this.nominatim('lookup', { osm_ids: p.osm }))[0]; } catch { out.partial = true; }
    const t = x?.extratags || {};
    if (x) { out.rows = this.rows(x); out.kind = this.kind(x.category, x.type, t); }
    try {
      let a = await this.article(p.wiki ? 'pl:' + p.wiki : t.wikipedia, t.wikidata);
      if (!a && (t['brand:wikidata'] || t['brand:wikipedia'])) { a = await this.article(t['brand:wikipedia'], t['brand:wikidata']); out.brand = !!a; }
      if (a) Object.assign(out, a);
    } catch { out.partial = true; }
    if (out.partial && !out.rows.length && !out.text) throw new Error('offline');
    return out;
  },

  valid(p) {
    const s = x => typeof x === 'string';
    return !!p && s(p.name) && s(p.kind) && s(p.text) && s(p.lang) && (p.url === '' || !!this.link(p.url)) && Array.isArray(p.rows) && p.rows.every(r => Array.isArray(r) && s(r[0]) && s(r[1]) && (r[2] === undefined || /^tel:[\d+]*$/.test(r[2]) || !!this.link(r[2])));
  },

  /* ---------- karta pod zdjęciem ---------- */
  job: 0,
  auto: () => pref('lookup') === '1',
  el(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; },
  button(text, fn, cls) { const b = this.el('button', text, cls); b.onclick = fn; return b; },
  fill(...nodes) { $('info').replaceChildren(...nodes); $('info').scrollTop = 0; },

  show(photo) {
    this.job++;
    if (photo.place) return this.card(photo);
    const label = this.el('label'), box = this.el('input'); box.type = 'checkbox'; box.id = 'autoLookup'; box.checked = pref('lookup') !== '0';
    label.append(box, ' Sprawdzaj od razu po zrobieniu zdjęcia');
    box.onchange = () => { if (pref('lookup') !== null || !box.checked) pref('lookup', box.checked ? '1' : '0'); };
    this.fill(this.button('Co to za miejsce?', () => { pref('lookup', box.checked ? '1' : '0'); this.find(photo); }, 'main'), label,
      this.el('small', 'Aby znaleźć informacje, aplikacja wysyła położenie zdjęcia do serwisów OpenStreetMap i Wikipedia. Samo zdjęcie nigdzie nie jest wysyłane.'));
  },

  async find(photo, name) {
    const job = ++this.job;
    this.fill(this.el('p', name ? `Szukam „${name}” w pobliżu…` : 'Sprawdzam, co jest w pobliżu…'));
    let list, failed = false;
    try { list = name ? await this.search(name, photo) : await this.nearby(photo); } catch { list = []; failed = true; }
    if (job === this.job) this.choose(photo, list, failed, name);
  },

  choose(photo, list, failed, name) {
    const form = this.el('form'), input = this.el('input'), ul = this.el('ul');
    input.id = 'sign'; input.placeholder = 'Nazwa z szyldu'; input.setAttribute('aria-label', 'Nazwa z szyldu'); input.maxLength = 80; input.value = name || ''; input.enterKeyHint = 'search';
    form.append(input, this.button('Szukaj')); form.onsubmit = e => { e.preventDefault(); input.blur(); if (input.value.trim()) this.find(photo, input.value.trim()); };
    for (const p of list) {
      const b = this.button(p.name, () => this.pick(photo, p, list, name)); b.append(this.el('small', p.kind + ', ' + (p.d < 5 ? 'tutaj' : 'około ' + Math.round(p.d / 5) * 5 + ' m')));
      const li = this.el('li'); li.append(b); ul.append(li);
    }
    const head = failed ? 'Nie udało się połączyć. Sprawdź internet i spróbuj ponownie.' : list.length ? 'Co jest na zdjęciu?' : name ? `Brak „${name}” w pobliżu.` : 'Brak znanych miejsc w pobliżu. Wpisz nazwę, którą widać na zdjęciu.';
    const gap = list.partial && !failed ? [this.el('small', 'Jedno ze źródeł nie odpowiedziało, więc lista może być niepełna.'), this.button('Sprawdź ponownie', () => this.find(photo, name))] : [];
    this.fill(this.el('b', head), ...(failed ? [this.button('Spróbuj ponownie', () => this.find(photo, name), 'main')] : []), ul, form, ...gap, this.el('small', 'Dane: © OpenStreetMap, Wikipedia'));
  },

  async pick(photo, p, list, name) {
    const job = ++this.job;
    this.fill(this.el('p', `Szukam informacji: ${p.name}…`));
    try {
      const place = await this.details(p);
      if (Photos.list.includes(photo)) { photo.place = place; await run('readwrite', s => s.put(photo), 'photos').catch(() => say('Nie udało się zapisać informacji o miejscu.')); }
      if (job === this.job) this.card(photo, list, name);
    } catch { if (job === this.job) this.choose(photo, list, true, name); }
  },

  card(photo, list, name) {
    const p = photo.place, dl = this.el('dl'), nodes = [this.el('b', p.name, 'name'), this.el('small', p.kind)];
    const a = (text, href) => { const l = this.el('a', text); l.href = href; if (!href.startsWith('tel:')) { l.target = '_blank'; l.rel = 'noopener'; } return l; };
    for (const [k, v, href] of p.rows) { const dd = this.el('dd'); dd.append(href ? a(v, href) : v); dl.append(this.el('dt', k), dd); }
    if (p.rows.length) nodes.push(dl);
    if (p.text) {
      if (p.brand) nodes.push(this.el('b', 'O firmie'));
      for (const s of p.text.split(/\n+/)) nodes.push(this.el('p', s));
      nodes.push(a(p.lang === 'pl' ? 'Czytaj więcej w Wikipedii' : p.lang === 'de' ? 'Więcej w Wikipedii (po niemiecku)' : p.lang === 'en' ? 'Więcej w Wikipedii (po angielsku)' : 'Więcej w Wikipedii (w innym języku)', p.url));
    }
    if (!p.rows.length && !p.text) nodes.push(this.el('p', 'Nie ma więcej informacji o tym miejscu.'));
    if (p.partial) nodes.push(this.el('small', 'Część informacji się nie wczytała. Wybierz miejsce jeszcze raz, aby spróbować ponownie.'));
    nodes.push(this.button('To inne miejsce', () => list ? this.choose(photo, list, false, name) : this.find(photo)), this.el('small', 'Dane: © OpenStreetMap, Wikipedia (CC BY-SA). Godziny mogą być nieaktualne.'));
    this.fill(...nodes);
  }
};
