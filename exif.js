// Odczyt miejsca i czasu ze zdjęcia (JPEG i HEIC) oraz dopasowanie zdjęcia do trasy. Bez dostępu do ekranu i internetu.
const Exif = {
  NEAR: 5 * 60e3, // ms; tyle najwyżej może dzielić zdjęcie od najbliższego punktu trasy

  // Zwraca {lat, lng, t, sub}; brakujące pola to null. Blok EXIF zaczyna się tak samo w JPEG i HEIC, więc szukamy jego nagłówka.
  read(buffer) {
    const b = new Uint8Array(buffer), none = { lat: null, lng: null, t: null, sub: '' };
    for (let i = b.indexOf(0x45); i >= 0 && i < b.length - 14; i = b.indexOf(0x45, i + 1)) {
      if (b[i + 1] !== 0x78 || b[i + 2] !== 0x69 || b[i + 3] !== 0x66 || b[i + 4] || b[i + 5]) continue;
      try { const r = this.tiff(new DataView(buffer, i + 6)); if (r && (r.t !== null || r.lat !== null)) return r; } catch { /* to nie był EXIF, szukamy dalej */ }
    }
    return none;
  },

  tiff(v) {
    const order = v.getUint16(0), le = order === 0x4949;
    if (!le && order !== 0x4d4d || v.getUint16(2, le) !== 42) return null;
    const ifd = at => {
      const tags = {}, n = v.getUint16(at, le);
      for (let i = 0; i < n; i++) { const e = at + 2 + i * 12; tags[v.getUint16(e, le)] = { type: v.getUint16(e + 2, le), count: v.getUint32(e + 4, le), at: e + 8 }; }
      return tags;
    };
    const text = e => { if (!e || e.type !== 2) return ''; const at = e.count > 4 ? v.getUint32(e.at, le) : e.at; let s = ''; for (let i = 0; i < Math.min(e.count, 64); i++) { const c = v.getUint8(at + i); if (!c) break; s += String.fromCharCode(c); } return s; };
    const angle = e => { if (!e || e.type !== 5 || e.count !== 3) return NaN; const at = v.getUint32(e.at, le), q = i => { const d = v.getUint32(at + i * 8 + 4, le), n = v.getUint32(at + i * 8, le); return d ? n / d : n ? NaN : 0; }; return q(0) + q(1) / 60 + q(2) / 3600; };
    const root = ifd(v.getUint32(4, le)), out = { lat: null, lng: null, t: null, sub: '' };
    if (root[0x8769]) {
      const x = ifd(v.getUint32(root[0x8769].at, le)), m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text(x[0x9003]) || text(x[0x9004]));
      if (m) {
        const zone = /^([+-])(\d\d):(\d\d)/.exec(text(x[0x9011]) || text(x[0x9010])), n = m.slice(1).map(Number);
        out.t = zone ? Date.UTC(n[0], n[1] - 1, n[2], n[3], n[4], n[5]) - (zone[1] === '-' ? -1 : 1) * (zone[2] * 60 + +zone[3]) * 60e3
          : new Date(n[0], n[1] - 1, n[2], n[3], n[4], n[5]).getTime();
        out.sub = text(x[0x9291]).replace(/\D/g, '');
      }
    }
    if (root[0x8825]) {
      const g = ifd(v.getUint32(root[0x8825].at, le)), lat = angle(g[2]), lng = angle(g[4]);
      if (lat <= 90 && lng <= 180 && (lat || lng)) { out.lat = text(g[1]) === 'S' ? -lat : lat; out.lng = text(g[3]) === 'W' ? -lng : lng; }
    }
    return out;
  },

  // Gdzie byłaś o tej godzinie według nagranych tras? Zwraca [lat, lng] albo null.
  locate(walks, t) {
    let best = null, gap = this.NEAR;
    for (const w of walks) for (const s of w.segs) for (let i = 0; i < s.length; i++) {
      const a = s[i], c = s[i + 1];
      if (c && a[2] <= t && t <= c[2]) { const k = c[2] > a[2] ? (t - a[2]) / (c[2] - a[2]) : 0; return [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k]; }
      if (Math.abs(a[2] - t) <= gap) { gap = Math.abs(a[2] - t); best = [a[0], a[1]]; }
    }
    return best;
  }
};
if (typeof module !== 'undefined') module.exports = Exif;
