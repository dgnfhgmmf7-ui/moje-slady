'use strict';
/* Zamienia dane z OpenStreetMap na zwykłe zdania. Nic tu nie jest zgadywane: o samym miejscu mówią tylko dane,
   a wyjaśnienia ogólne (czym jest kantor, co się jada w kuchni gruzińskiej) są tak sformułowane, że widać, iż są ogólne. */
const About = {
  FOOD: {
    polish: ['polska', 'pierogi, żurek, schabowy'], german: ['niemiecka', 'sznycel, kiełbaski, golonka'], austrian: ['austriacka', 'sznycel wiedeński, gulasz, strudel'], bavarian: ['bawarska', 'golonka, białe kiełbaski, precle'], italian: ['włoska', 'makarony, pizza, risotto'], pizza: ['włoska'], pasta: ['włoska'], french: ['francuska', 'zupa cebulowa, steki, tarty'], spanish: ['hiszpańska', 'paella, tapas'], tapas: ['hiszpańska'], portuguese: ['portugalska', 'dorsz, grillowane ryby'], greek: ['grecka', 'gyros, souvlaki, musaka'], turkish: ['turecka', 'kebab, pide, meze'], kebab: ['turecka'], georgian: ['gruzińska', 'chinkali i chaczapuri'], ukrainian: ['ukraińska', 'barszcz, warenyky'], russian: ['rosyjska', 'pielmieni, bliny'], czech: ['czeska', 'knedliki, gulasz, smażony ser'], hungarian: ['węgierska', 'gulasz, langosz'], jewish: ['żydowska', 'karp, czulent, kugel'], lebanese: ['libańska', 'hummus, falafel, tabbouleh'], arab: ['arabska', 'hummus, falafel, szawarma'], israeli: ['izraelska', 'hummus, falafel, szakszuka'], persian: ['perska', 'kebaby z ryżem, gulasze'], indian: ['indyjska', 'curry, tandoori, naan'], chinese: ['chińska', 'pierożki, makaron, dania z woka'], japanese: ['japońska', 'sushi, ramen, tempura'], sushi: ['japońska'], ramen: ['japońska'], korean: ['koreańska', 'bibimbap, kimchi, mięso z grilla'], vietnamese: ['wietnamska', 'zupa pho, sajgonki, bun bo'], thai: ['tajska', 'pad thai, curry, tom yum'], asian: ['azjatycka', 'dania z woka, makarony, zupy'], mexican: ['meksykańska', 'tacos, burrito, quesadilla'], american: ['amerykańska', 'burgery, żeberka, steki'], argentinian: ['argentyńska', 'steki, empanadas'], brazilian: ['brazylijska', 'mięsa z grilla'], ethiopian: ['etiopska', 'indżera z sosami'], mediterranean: ['śródziemnomorska', 'ryby, oliwki, warzywa z grilla'], regional: ['regionalna'], local: ['regionalna'], international: ['międzynarodowa'], fusion: ['fusion, czyli łącząca różne tradycje']
  },
  DISH: { ramen: 'ramen, czyli zupa z makaronem', sushi: 'sushi', kebab: 'kebab', tapas: 'tapas, czyli małe przekąski', pasta: 'makarony', pizza: 'pizza', burger: 'burgery', steak_house: 'steki', steak: 'steki', seafood: 'owoce morza', fish: 'ryby', fish_and_chips: 'ryba z frytkami', chicken: 'kurczak', barbecue: 'mięsa z grilla', grill: 'dania z grilla', salad: 'sałatki', soup: 'zupy', noodle: 'makaron po azjatycku', dumpling: 'pierożki', dumplings: 'pierogi', pancake: 'naleśniki', crepe: 'naleśniki', breakfast: 'śniadania', brunch: 'brunche', lunch: 'lunche', sandwich: 'kanapki', bagel: 'bajgle', coffee_shop: 'kawa', coffee: 'kawa', cake: 'ciasta', dessert: 'desery', ice_cream: 'lody', donut: 'pączki', waffle: 'gofry', tea: 'herbata', juice: 'soki', bubble_tea: 'bubble tea', falafel: 'falafel', hot_dog: 'hot dogi', sausage: 'kiełbaski', friture: 'frytki i smażone przekąski', currywurst: 'currywurst', wine: 'wino', bistro: 'dania bistro', hotpot: 'hot pot', tacos: 'tacos', poke: 'poke bowl' },
  WHAT: {
    Kantor: 'Można tu wymienić waluty.', 'Dom kultury': 'Odbywają się tu zajęcia, warsztaty i wydarzenia dla mieszkańców.', 'Centrum sztuki': 'Odbywają się tu wystawy, koncerty lub spektakle.', Ambasada: 'To przedstawicielstwo innego państwa, zajmuje się między innymi wizami i sprawami swoich obywateli.', Sąd: 'Rozpatruje się tu sprawy sądowe.', 'Urząd miasta': 'Załatwia się tu sprawy urzędowe, na przykład meldunek i dokumenty.', Przychodnia: 'Przyjmują tu lekarze, zwykle po umówieniu wizyty.', 'Gabinet lekarski': 'Przyjmuje tu lekarz, zwykle po umówieniu wizyty.', Optyk: 'Można tu dobrać okulary i soczewki.', Drogeria: 'Sprzedaje kosmetyki i środki czystości.', Kancelaria: 'Udziela porad i pomocy prawnej.', 'Biuro nieruchomości': 'Pośredniczy w sprzedaży i wynajmie mieszkań.', Ubezpieczenia: 'Można tu kupić ubezpieczenie lub zgłosić szkodę.', Targ: 'Handluje się tu na stoiskach, najczęściej żywnością.', Synagoga: 'To świątynia żydowska.', Meczet: 'To świątynia muzułmańska.', Kaplica: 'To niewielkie miejsce modlitwy.', Kapliczka: 'To mały obiekt kultu, zwykle z figurą lub obrazem.', Klasztor: 'Mieszka tu lub mieszkała wspólnota zakonna.', 'Miejsce pamięci': 'Upamiętnia ludzi lub wydarzenia.', 'Brama miejska': 'To dawne wejście do miasta w murach obronnych.', 'Stanowisko archeologiczne': 'Znaleziono tu ślady dawnych ludzi lub budowli.', Hostel: 'To tani nocleg, często w pokojach wieloosobowych.', 'Dom towarowy': 'To duży sklep z wieloma działami.', 'Galeria handlowa': 'Pod jednym dachem jest tu wiele sklepów.', Pub: 'To miejsce na piwo i drinki, czasem także na proste jedzenie.', 'Bar szybkiej obsługi': 'Zamawia się tu przy ladzie i szybko dostaje jedzenie.', 'Salon telefoniczny': 'Sprzedaje telefony i abonamenty.', Uczelnia: 'To szkoła wyższa.'
  },
  join: a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' i ' + a[a.length - 1],
  clean: s => String(s).replace(/\s+/g, ' ').trim().slice(0, 400),

  food(t) {
    const all = (t.cuisine || '').split(/[;,]/).map(s => s.trim().toLowerCase()).filter(Boolean), out = [];
    const kitchens = [...new Map(all.filter(c => this.FOOD[c]).sort((a, b) => this.FOOD[a].length - this.FOOD[b].length).map(c => [this.FOOD[c][0], this.FOOD[c]])).values()], dishes = [...new Set(all.map(c => this.DISH[c]).filter(Boolean))];
    if (kitchens.length) {
      out.push(`Kuchnia ${this.join(kitchens.map(k => k[0]))}.`);
      const typical = kitchens.filter(k => k[1]).slice(0, 2);
      if (kitchens.length === 1 && typical.length) out.push(`Typowe dania takiej kuchni: ${typical[0][1]}.`);
      else if (typical.length) out.push(`Typowe dania: ${typical.map(k => `${k[1]} (${k[0]})`).join('; ')}.`);
    }
    if (dishes.length) out.push(`W menu: ${this.join(dishes)}.`);
    const v = t['diet:vegetarian'], g = t['diet:vegan'];
    if (g === 'only') out.push('Całe menu jest wegańskie.'); else if (v === 'only') out.push('Całe menu jest wegetariańskie.');
    else if (v === 'yes' && g === 'yes') out.push('Są dania wegetariańskie i wegańskie.'); else if (v === 'yes') out.push('Są dania wegetariańskie.'); else if (g === 'yes') out.push('Są dania wegańskie.');
    if (t['diet:gluten_free'] === 'yes') out.push('Są dania bez glutenu.');
    if (t['diet:halal'] === 'yes' || t['diet:halal'] === 'only') out.push('Jedzenie halal.');
    if (t['diet:kosher'] === 'yes' || t['diet:kosher'] === 'only') out.push('Jedzenie koszerne.');
    return out;
  },

  /* Zdania o miejscu; kind to nasza polska nazwa rodzaju miejsca. */
  tell(x, kind) {
    const t = x?.extratags || {}, v = x?.type, out = [], yes = k => t[k] === 'yes', eats = ['restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'ice_cream', 'biergarten', 'food_court'].includes(v);
    if (eats || t.cuisine) out.push(...this.food(t));
    if (yes('microbrewery')) out.push('Warzy własne piwo.');
    if (v === 'hotel' && /^[1-5]S?$/.test(t.stars || '')) out.push(`Hotel ma ${parseInt(t.stars)} ${t.stars[0] === '1' ? 'gwiazdkę' : t.stars[0] === '5' ? 'gwiazdek' : 'gwiazdki'}.`);
    if (/^\d+$/.test(t.rooms || '')) out.push(`Liczba pokoi: ${t.rooms}.`);
    if (t.artwork_type) out.push({ statue: 'To posąg.', sculpture: 'To rzeźba.', mural: 'To mural, czyli malowidło na ścianie.', graffiti: 'To graffiti.', installation: 'To instalacja artystyczna.', bust: 'To popiersie.', mosaic: 'To mozaika.', relief: 'To płaskorzeźba.' }[t.artwork_type] || '');
    if (t.artist_name) out.push(`Autor: ${this.clean(t.artist_name)}.`);
    if (t.memorial) out.push({ plaque: 'To tablica pamiątkowa.', statue: 'To pomnik w formie posągu.', stolperstein: 'To „kamień pamięci” wmurowany w chodnik przed domem ofiary nazizmu.', war_memorial: 'Upamiętnia ofiary wojny.', bust: 'To popiersie.', stone: 'To kamień pamiątkowy.' }[t.memorial] || '');
    if (t.inscription) out.push(`Napis: „${this.clean(t.inscription)}”.`);
    if (kind === 'Muzeum' || v === 'attraction' || v === 'gallery') { if (t.fee === 'yes') out.push('Wstęp jest płatny.'); else if (t.fee === 'no') out.push('Wstęp jest bezpłatny.'); }
    if (v === 'bank' && yes('atm')) out.push('Na miejscu jest bankomat.');
    if (v === 'atm' && yes('cash_in')) out.push('Można tu też wpłacić gotówkę.');
    if (this.WHAT[kind]) out.push(this.WHAT[kind]);
    const has = [];
    if (eats) { if (yes('outdoor_seating')) has.push('stoliki na zewnątrz'); if (yes('takeaway')) has.push('jedzenie na wynos'); if (yes('delivery')) has.push('dowóz'); }
    if (['wlan', 'yes', 'wifi'].includes(t.internet_access)) has.push(t['internet_access:fee'] === 'no' ? 'darmowe Wi-Fi' : 'Wi-Fi');
    if (has.length) out.push(`Dostępne: ${this.join(has)}.`);
    if (t.takeaway === 'only') out.push('Jedzenie jest tylko na wynos.');
    if (t.reservation === 'required') out.push('Trzeba zarezerwować stolik.'); else if (t.reservation === 'recommended') out.push('Warto zarezerwować stolik.'); else if (yes('reservation')) out.push('Można zarezerwować stolik.');
    if (t['payment:cash'] === 'only' || t['payment:cards'] === 'no') out.push('Płatność tylko gotówką.');
    if (t.wheelchair === 'yes') out.push('Dostępne dla wózków.');
    const price = t.price_range || t.charge || t['price:range']; if (price) out.push(`Ceny podane w danych mapy: ${this.clean(price)}.`);
    if (t['description:pl']) out.push(this.clean(t['description:pl']));
    return out.filter(Boolean).join(' ');
  }
};
if (typeof module !== 'undefined') module.exports = About;
