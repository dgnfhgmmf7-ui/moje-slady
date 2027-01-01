'use strict';
/* Odczytywanie szyldu ze zdjęcia. Działa w telefonie (Tesseract z folderu ocr), zdjęcie nigdzie nie wychodzi. */
const Sign = {
  worker: null,
  async start() {
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('ocr')); }; document.head.append(s); });
    const at = new URL('ocr', location.href).href;
    return Tesseract.createWorker('pol', 1, { workerPath: at + '/worker.min.js', corePath: at, langPath: at, workerBlobURL: false });
  },

  /* Zwraca słowa [{text, conf, size}] od największych liter. */
  async read(blob) {
    this.worker ||= this.start().catch(e => { this.worker = null; throw e; });
    const w = await this.worker, url = URL.createObjectURL(blob), img = new Image(), words = [];
    try {
      img.src = url; await img.decode();
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
      /* Dwa układy tekstu (11: rozproszony, 6: jeden blok), bo duży pojedynczy napis często widać tylko w drugim. */
      for (const [i, [psm, size]] of [['11', 800], ['6', 800], ['11', 1400], ['6', 1400]].entries()) {
        if (i === 2 && words.some(x => x.conf > 80 && x.text.length > 4)) break;
        if (i % 2 === 0) {
          const k = size / Math.max(img.naturalWidth, img.naturalHeight);
          c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); g.drawImage(img, 0, 0, c.width, c.height);
          if (i) this.stretch(g, c);
        }
        await w.setParameters({ tessedit_pageseg_mode: psm });
        const { data } = await w.recognize(c, {}, { blocks: true, text: false });
        for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) for (const x of l.words) {
          const text = x.text.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
          if (x.confidence >= 50 && text.length >= 3) words.push({ text, conf: x.confidence, size: (x.bbox.y1 - x.bbox.y0) / c.height });
        }
      }
      c.width = 0;
    } finally { URL.revokeObjectURL(url); }
    return words.sort((a, b) => b.size - a.size);
  },

  /* Dalsze podejścia: najmocniejszy kanał koloru, rozciągnięty kontrast. Pomaga na kolorowych szyldach. */
  stretch(g, c) {
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, span = [0, 1, 2].map(ch => { const h = new Uint32Array(256); for (let i = ch; i < d.length; i += 4) h[d[i]]++; const n = d.length / 4, cut = q => { let s = 0, v = 0; while (v < 255 && (s += h[v]) < n * q) v++; return v; }; return [cut(0.03), cut(0.97)]; });
    const ch = span.reduce((b, s, i) => s[1] - s[0] > span[b][1] - span[b][0] ? i : b, 0), [lo, hi] = span[ch];
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = (d[i + ch] - lo) * 255 / Math.max(1, hi - lo);
    g.putImageData(im, 0, 0);
  },

  fold: s => s.toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(),
  near(a, b) { // różnica najwyżej jednej litery na pięć
    const max = Math.floor(Math.max(a.length, b.length) / 5); if (Math.abs(a.length - b.length) > max) return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
    return row[b.length] <= max;
  },
  COMMON: new Set('bank muzeum museum kosciol church kirche restauracja restaurant hotel apteka apotheke pharmacy sklep shop store cafe bar pub the and und der die das pod przy nad dla swietego swietej saint sankt palac zamek dom kamienica pomnik galeria centrum filia oddzial pizzeria kawiarnia piekarnia'.split(' ')),
  KINDS: [[/^(muzeum|museum|musee|museo)$/, /^Muzeum/], [/^(apteka|apotheke|pharmacy)$/, /^Apteka/], [/^(hotel)$/, /^Hotel/], [/^(teatr|theater|theatre)$/, /^Teatr/], [/^(biblioteka|bibliothek|library|bucherei)$/, /^Biblioteka/], [/^(poczta)$/, /^Poczta/], [/^(kino|cinema)$/, /^Kino/]],

  /* Które miejsce z okolicy pasuje do napisu? */
  match(words, places) {
    const seen = words.flatMap(w => this.fold(w.text).split(' ')).filter(t => t.length >= 3), glued = seen.join('');
    let best = null, top = 0;
    for (const p of places) {
      const all = this.fold(p.name).split(' ').filter(t => t.length >= 3), own = all.filter(t => !this.COMMON.has(t)); if (!own.length) continue;
      const hit = own.filter(t => seen.some(s => this.near(s, t)) || t.length >= 6 && glued.includes(t)), got = hit.join('').length, score = got / own.join('').length;
      if (got < 3 || score < 0.5 || got < 4 && score < 1) continue;
      const value = score * 100 + Math.min(got, 20) - p.d / 20 - (p.atm ? 15 : 0);
      if (value > top) { top = value; best = p; }
    }
    if (best) return best;
    for (const [word, kind] of this.KINDS) if (seen.some(s => word.test(s))) { const fit = places.filter(p => kind.test(p.kind)); if (fit.length === 1) return fit[0]; }
    return null;
  },
  /* Najwyraźniejsze duże słowo, którym warto zapytać mapę. */
  query(words) { return words.find(w => w.conf >= 80 && w.text.length >= 5 && /^\p{L}+$/u.test(w.text) && !this.COMMON.has(this.fold(w.text)))?.text || ''; }
};
if (typeof module !== 'undefined') module.exports = Sign;
