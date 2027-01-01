'use strict';
/* Informacje o miejscu ze zdjęcia. Na zewnątrz trafia tylko położenie albo wpisana nazwa, nigdy zdjęcie.
   Źródła bez kluczy i kont: Nominatim i Photon (dane OpenStreetMap), Wikipedia, Wikidata. */
const Places = {
  KINDS: {
    bank: 'Bank', atm: 'Bankomat', restaurant: 'Restauracja', cafe: 'Kawiarnia', bar: 'Bar', pub: 'Pub', fast_food: 'Bar szybkiej obsługi', ice_cream: 'Lodziarnia', pharmacy: 'Apteka', hospital: 'Szpital', clinic: 'Przychodnia', doctors: 'Gabinet lekarski', dentist: 'Dentysta', school: 'Szkoła', kindergarten: 'Przedszkole', university: 'Uczelnia', library: 'Biblioteka', theatre: 'Teatr', cinema: 'Kino', arts_centre: 'Centrum sztuki', townhall: 'Urząd miasta', police: 'Policja', post_office: 'Poczta', fuel: 'Stacja paliw', marketplace: 'Targ', fountain: 'Fontanna', place_of_worship: 'Świątynia', embassy: 'Ambasada', courthouse: 'Sąd',
    church: 'Kościół', cathedral: 'Katedra', chapel: 'Kaplica', synagogue: 'Synagoga', mosque: 'Meczet', monastery: 'Klasztor', castle: 'Zamek', palace: 'Pałac', monument: 'Pomnik', memorial: 'Miejsce pamięci', ruins: 'Ruiny', archaeological_site: 'Stanowisko archeologiczne', city_gate: 'Brama miejska', tower: 'Wieża', bridge: 'Most', tomb: 'Grobowiec',
    bureau_de_change: 'Kantor', car_rental: 'Wypożyczalnia samochodów', casino: 'Kasyno', nightclub: 'Klub nocny', community_centre: 'Dom kultury', veterinary: 'Weterynarz', wayside_shrine: 'Kapliczka', basilica: 'Kościół', fort: 'Fort', city_wall: 'Mur miejski', museum: 'Muzeum', gallery: 'Galeria', hotel: 'Hotel', hostel: 'Hostel', attraction: 'Atrakcja', artwork: 'Dzieło sztuki', viewpoint: 'Punkt widokowy', zoo: 'Zoo', park: 'Park', garden: 'Ogród', playground: 'Plac zabaw', stadium: 'Stadion', sports_centre: 'Centrum sportowe', fitness_centre: 'Siłownia',
    supermarket: 'Supermarket', convenience: 'Sklep spożywczy', bakery: 'Piekarnia', clothes: 'Sklep odzieżowy', shoes: 'Sklep obuwniczy', books: 'Księgarnia', hairdresser: 'Fryzjer', beauty: 'Salon urody', chemist: 'Drogeria', optician: 'Optyk', jewelry: 'Jubiler', florist: 'Kwiaciarnia', mall: 'Galeria handlowa', department_store: 'Dom towarowy', insurance: 'Ubezpieczenia', estate_agent: 'Biuro nieruchomości', lawyer: 'Kancelaria', mobile_phone: 'Salon telefoniczny', electronics: 'Sklep z elektroniką', furniture: 'Sklep meblowy', gift: 'Sklep z pamiątkami', kiosk: 'Kiosk', tobacco: 'Sklep tytoniowy', alcohol: 'Sklep z alkoholem', butcher: 'Sklep mięsny', confectionery: 'Cukiernia', toys: 'Sklep z zabawkami', sports: 'Sklep sportowy', travel_agency: 'Biuro podróży', laundry: 'Pralnia', tattoo: 'Studio tatuażu', massage: 'Salon masażu', car: 'Salon samochodowy', station: 'Stacja',
    peak: 'Szczyt', beach: 'Plaża', water: 'Zbiornik wodny', waterfall: 'Wodospad', cave_entrance: 'Jaskinia', nature_reserve: 'Rezerwat przyrody', city: 'Miasto', town: 'Miasto', village: 'Wieś', island: 'Wyspa', theme_park: 'Park rozrywki', aquarium: 'Akwarium', water_park: 'Park wodny', food_court: 'Hala z restauracjami'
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
    return { osm: x.osm_type[0].toUpperCase() + x.osm_id, name: x.name, kind: this.kind(x.category, x.type, x.extratags || {}), d: this.far(at, x.boundingbox), at: [+x.lat, +x.lon], atm: x.type === 'atm', full: x };
  },
  fromPhoton(f, at) {
    const p = f?.properties, g = f?.geometry?.coordinates;
    if (!p || !p.name || !p.osm_id || !Array.isArray(g) || !this.GROUPS[p.osm_key] || this.SKIP.has(p.osm_value)) return null;
    const e = p.extent, box = Array.isArray(e) && e.length === 4 ? [e[1], e[3], e[0], e[2]] : [g[1], g[1], g[0], g[0]];
    return { osm: p.osm_type + p.osm_id, name: p.name, kind: this.kind(p.osm_key, p.osm_value), d: this.far(at, box), at: [g[1], g[0]], atm: p.osm_value === 'atm' };
  },

  merge(groups) {
    const out = [];
    for (const p of groups.flat()) {
      if (!p) continue;
      const same = out.find(o => o.osm && o.osm === p.osm || p.wiki && (o.wiki === p.wiki || o.full?.extratags?.wikipedia === 'pl:' + p.wiki || o.name.toLowerCase() === p.name.toLowerCase()));
      if (!same) out.push(p);
      else if (p.wiki) same.wiki = p.wiki;
    }
    return out.sort((a, b) => a.atm - b.atm || a.d - b.d);
  },

  /* Co jest obok zdjęcia? Jedno niedostępne źródło nie psuje reszty. */
  async nearby(at) {
    const r = at.exact ? 100 : 180;
    const all = await Promise.allSettled([
      this.nominatim('reverse', { lat: at.lat, lon: at.lng, layer: 'poi,manmade', zoom: 18 }).then(x => [this.fromNominatim(x, at)]),
      this.get('https://photon.komoot.io/reverse', { lat: at.lat, lon: at.lng, lang: 'default', radius: r / 1000, limit: 50, osm_tag: ['!historic:tomb', '!amenity:bench', '!amenity:parking', '!amenity:vending_machine', '!highway', '!place'] }).then(x => x.features.map(f => this.fromPhoton(f, at))),
      this.get('https://pl.wikipedia.org/w/api.php', { action: 'query', list: 'geosearch', gscoord: at.lat + '|' + at.lng, gsradius: r, gslimit: 10, format: 'json', origin: '*' })
        .then(x => x.query.geosearch.map(g => ({ wiki: g.title, name: g.title, kind: 'Artykuł w Wikipedii', d: g.dist, at: [g.lat, g.lon], atm: false })))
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

  /* Jedno zwykłe zdanie: co to jest. */
  lead(name, kind, x) {
    const t = x?.extratags || {}, v = x?.type;
    const faith = { roman_catholic: 'rzymskokatolicki', catholic: 'katolicki', greek_catholic: 'greckokatolicki', orthodox: 'prawosławny', lutheran: 'luterański', evangelical: 'ewangelicki', protestant: 'protestancki' }[t.denomination];
    const about = { nature: 'historii naturalnej', natural: 'historii naturalnej', natural_history: 'historii naturalnej', history: 'historyczne', local: 'regionalne', art: 'sztuki', technology: 'techniki', railway: 'kolejnictwa', military: 'wojskowe', archaeological: 'archeologiczne', ethnography: 'etnograficzne', science: 'nauki' }[t.museum || t.museum_type];
    const food = { italian: 'włoską', pizza: 'włoską', polish: 'polską', german: 'niemiecką', regional: 'regionalną', chinese: 'chińską', japanese: 'japońską', sushi: 'japońską', indian: 'indyjską', vietnamese: 'wietnamską', thai: 'tajską', turkish: 'turecką', greek: 'grecką', french: 'francuską', mexican: 'meksykańską', american: 'amerykańską', asian: 'azjatycką', georgian: 'gruzińską' }[(t.cuisine || '').split(';')[0]];
    if (v === 'bank') return `To filia banku ${name}.`;
    if (v === 'atm') return `To bankomat banku ${name}.`;
    if (kind === 'Kościół' || kind === 'Katedra') return `To ${kind.toLowerCase()}${faith && kind === 'Kościół' ? ' ' + faith : ''}.`;
    if (kind === 'Muzeum') return `To muzeum${about ? ' ' + about : ''}.`;
    if (v === 'restaurant') return `To restauracja${food ? ' z kuchnią ' + food : ''}.`;
    if (Object.values(this.KINDS).includes(kind) || ['Sklep', 'Biuro', 'Budynek', 'Zabytek'].includes(kind)) return `To ${kind.toLowerCase()}.`;
    return '';
  },

  /* Pierwsze zdania artykułu, do około 300 znaków, bez łamania skrótów typu „św.” i „m.in.”. */
  brief(text) {
    const s = text.replace(/\s*\([^()]*(\([^()]*\)[^()]*)*\)/g, '').replace(/\s+/g, ' ').trim(); let end = 0;
    for (const m of s.matchAll(/[\p{L}\d]{4,}[.!?](?=\s+\p{Lu}|$)/gu)) { const at = m.index + m[0].length; if (end && at > 300) break; end = at; if (end > 180) break; }
    return end && end <= 450 ? s.slice(0, end) : s.length <= 300 ? s : s.slice(0, s.lastIndexOf(' ', 300)) + '…';
  },

  /* Artykuł i krótki opis. Opis pokazujemy tylko po polsku, a artykuł w innym języku zostaje jako odnośnik. */
  async article(tag, item) {
    let m = /^([a-z-]{2,12}):(.+)$/.exec(tag || ''), lang = m?.[1], title = m?.[2], short = '';
    if (lang !== 'pl' && /^Q\d+$/.test(item || '')) try {
      const e = (await this.get('https://www.wikidata.org/w/api.php', { action: 'wbgetentities', ids: item, props: 'sitelinks|descriptions', languages: 'pl', sitefilter: 'plwiki|enwiki|dewiki', format: 'json', origin: '*' })).entities[item], links = e.sitelinks || {};
      short = e.descriptions?.pl?.value || ''; if (short) short = short[0].toUpperCase() + short.slice(1).replace(/\.?$/, '.');
      if (links.plwiki) { lang = 'pl'; title = links.plwiki.title; } else if (!title) for (const l of ['en', 'de']) if (links[l + 'wiki'] && !title) { lang = l; title = links[l + 'wiki'].title; }
    } catch (e) { if (!title) throw e; }
    if (!title) return short ? { about: short, text: '', url: '', lang: '' } : null;
    const url = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    const q = await this.get(`https://${lang}.wikipedia.org/w/api.php`, { action: 'query', prop: 'extracts', exintro: 1, explaintext: 1, redirects: 1, titles: title, format: 'json', formatversion: 2, origin: '*' }).catch(e => { if (!short) throw e; return null; });
    const text = (q?.query.pages[0]?.extract || '').trim();
    /* Obcojęzyczny wstęp pokazujemy osobno i podpisany, żeby nie mieszał się z polskim opisem. */
    return { about: lang !== 'pl' ? short : text ? this.brief(text) : short, foreign: lang !== 'pl' && text ? this.brief(text) : '', text: text.length > 1500 ? text.slice(0, text.lastIndexOf(' ', 1500)) + '…' : text, url, lang };
  },

  async details(p) {
    let x = p.full; const out = { name: p.name, kind: p.kind, lead: '', about: '', more: '', foreign: '', look: '', site: '', rows: [], text: '', url: '', lang: '', brand: false, partial: false };
    if (!x && p.osm) try { x = (await this.nominatim('lookup', { osm_ids: p.osm }))[0]; } catch { out.partial = true; }
    const t = x?.extratags || {};
    if (x) { out.rows = this.rows(x); out.kind = this.kind(x.category, x.type, t); out.more = About.tell(x, out.kind); out.site = this.link(t['website:menu'] || t.website || t['contact:website'] || t.url || '') || ''; }
    const a = x?.address || {}, where = a.city || a.town || a.village || '', eats = /restaurant|cafe|bar|pub|fast_food|ice_cream/.test(x?.type || '');
    out.look = 'https://www.google.com/search?' + new URLSearchParams({ q: [p.name, a.road, where, eats ? 'menu ceny opinie' : 'co to jest'].filter(Boolean).join(' ') });
    out.eats = eats;
    out.lead = x ? this.lead(p.name, out.kind, x) : p.wiki ? '' : this.lead(p.name, p.kind, { type: { Bank: 'bank', Bankomat: 'atm' }[p.kind] });
    try {
      let a = await this.article(p.wiki ? 'pl:' + p.wiki : t.wikipedia, t.wikidata);
      if (!a && (t['brand:wikidata'] || t['brand:wikipedia'])) { a = await this.article(t['brand:wikipedia'], t['brand:wikidata']); out.brand = !!a; }
      if (a) Object.assign(out, a);
    } catch { out.partial = true; }
    return out;
  },

  valid(p) {
    const s = x => typeof x === 'string';
    return !!p && ['look', 'site'].every(k => !p[k] || s(p[k]) && !!this.link(p[k])) && ['lead', 'about', 'note', 'more', 'foreign'].every(k => p[k] === undefined || s(p[k])) && s(p.name) && s(p.kind) && s(p.text) && s(p.lang) && (p.url === '' || !!this.link(p.url)) && Array.isArray(p.rows) && p.rows.every(r => Array.isArray(r) && s(r[0]) && s(r[1]) && (r[2] === undefined || /^tel:[\d+]*$/.test(r[2]) || !!this.link(r[2])));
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
    this.fill(this.button('Co to za miejsce?', () => { pref('lookup', box.checked ? '1' : '0'); this.identify(photo); }, 'main'), label,
      this.el('small', 'Aby znaleźć informacje, aplikacja wysyła położenie zdjęcia i odczytaną nazwę do serwisów OpenStreetMap i Wikipedia. Samo zdjęcie nigdzie nie jest wysyłane. Przy pierwszym użyciu pobierze około 7 MB.'));
  },

  /* Samodzielnie ustala, co jest na zdjęciu: najpierw napis z szyldu, potem położenie. */
  async identify(photo) {
    const job = ++this.job;
    this.fill(this.el('p', 'Odczytuję szyld i sprawdzam okolicę…'));
    const sign = run('readonly', s => s.get(photo.id), 'images').then(big => big ? Sign.read(new Blob([big.buf], { type: big.type || 'image/jpeg' })) : []).catch(() => null);
    let list = [], failed = false;
    const [words] = await Promise.all([sign, this.nearby(photo).then(l => { list = l; }, () => { failed = true; })]);
    if (job !== this.job) return;
    let hit = Sign.match(words || [], list);
    const ask = !hit && Sign.query(words || []);
    if (ask) { const more = await this.search(ask, photo).catch(() => []); if (job !== this.job) return; hit = Sign.match(words, more); }
    if (hit) return this.pick(photo, hit, list, '', 'Rozpoznane po napisie na zdjęciu.');
    if (failed) return this.choose(photo, [], true);
    const star = p => p.wiki || /Muzeum|Kościół|Katedra|Kaplica|Świątynia|Zamek|Pałac|Pomnik|Zabytek|Teatr|Atrakcja/.test(p.kind) ? 30 : 0;
    const best = list.filter(p => p.d <= (photo.exact ? 60 : 120) && !p.atm).sort((a, b) => a.d - star(a) - b.d + star(b))[0];
    if (best) return this.pick(photo, best, list, '', words === null ? 'Nie udało się uruchomić odczytu napisów. To najbliższe znane miejsce, więc może być inne.' : 'Na zdjęciu nie ma czytelnej nazwy. To najbliższe znane miejsce, więc może być inne.');
    this.choose(photo, list, false);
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
    for (const p of list.slice(0, 15)) {
      const b = this.button(p.name, () => this.pick(photo, p, list, name)); b.append(this.el('small', p.kind + ', ' + (p.d < 5 ? 'tutaj' : 'około ' + Math.round(p.d / 5) * 5 + ' m')));
      const li = this.el('li'); li.append(b); ul.append(li);
    }
    const head = failed ? 'Nie udało się połączyć. Sprawdź internet i spróbuj ponownie.' : list.length ? 'Co jest na zdjęciu?' : name ? `Brak „${name}” w pobliżu.` : 'Brak znanych miejsc w pobliżu. Wpisz nazwę, którą widać na zdjęciu.';
    const gap = list.partial && !failed ? [this.el('small', 'Jedno ze źródeł nie odpowiedziało, więc lista może być niepełna.'), this.button('Sprawdź ponownie', () => this.find(photo, name))] : [];
    this.fill(this.el('b', head), ...(failed ? [this.button('Spróbuj ponownie', () => this.find(photo, name), 'main')] : []), ul, form, ...gap, this.el('small', 'Dane: © OpenStreetMap, Wikipedia'));
  },

  async pick(photo, p, list, name, note = '') {
    const job = ++this.job;
    this.fill(this.el('p', `Szukam informacji: ${p.name}…`));
    try {
      const place = { ...await this.details(p), note };
      if (Photos.list.includes(photo)) { photo.place = place; await run('readwrite', s => s.put(photo), 'photos').catch(() => say('Nie udało się zapisać informacji o miejscu.')); }
      if (job === this.job) this.card(photo, list, name);
    } catch { if (job === this.job) this.choose(photo, list, true, name); }
  },

  card(photo, list, name) {
    const p = photo.place, dl = this.el('dl'), more = this.el('details'), nodes = [this.el('b', p.name, 'name')];
    const a = (text, href) => { const l = this.el('a', text); l.href = href; if (!href.startsWith('tel:')) { l.target = '_blank'; l.rel = 'noopener'; } return l; };
    nodes.push(this.el('p', p.lead || (p.about ? '' : p.kind), 'lead'));
    if (p.about) nodes.push(this.el('p', p.about));
    if (p.more) nodes.push(this.el('p', p.more));
    if (p.foreign) nodes.push(this.el('p', { en: 'Opis po angielsku: ', de: 'Opis po niemiecku: ' }[p.lang] || 'Opis w innym języku: '), this.el('p', p.foreign, 'foreign'));
    if (p.look) {
      const go = this.el('p', '', 'go'); go.append(a(p.eats ? 'Ceny i opinie w Google' : 'Szukaj w Google', p.look)); if (p.site) go.append(a('Strona miejsca', p.site)); nodes.push(go);
    } else nodes.push(this.button('Pobierz pełniejszy opis', () => this.identify(photo)));
    if (p.note) nodes.push(this.el('small', p.note));
    nodes.push(this.button('To inne miejsce', () => list ? this.choose(photo, list, false, name) : this.find(photo)));
    for (const [k, v, href] of p.rows) { const dd = this.el('dd'); dd.append(href ? a(v, href) : v); dl.append(this.el('dt', k), dd); }
    more.append(this.el('summary', 'Więcej informacji'));
    if (p.rows.length) more.append(dl);
    if (p.text && p.text !== p.about) for (const s of p.text.split(/\n+/)) more.append(this.el('p', s));
    if (p.url) more.append(a(p.lang === 'pl' ? 'Czytaj więcej w Wikipedii' : p.lang === 'de' ? 'Więcej w Wikipedii (po niemiecku)' : p.lang === 'en' ? 'Więcej w Wikipedii (po angielsku)' : 'Więcej w Wikipedii (w innym języku)', p.url));
    more.append(this.el('small', 'Dane: © OpenStreetMap, Wikipedia (CC BY-SA). Godziny mogą być nieaktualne.'));
    nodes.push(more);
    if (p.partial) nodes.push(this.el('small', 'Część informacji się nie wczytała.'), this.button('Spróbuj ponownie', () => this.identify(photo)));
    this.fill(...nodes);
  }
};
