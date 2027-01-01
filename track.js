// Zasady zapisywania punktów GPS. Bez dostępu do ekranu, żeby dało się to łatwo sprawdzić.
// Spacer: {id, start, end, segs: [[[lat, lng, czas], ...], ...]}. Przerwa w nagrywaniu zaczyna nowy odcinek.
const Track = {
  MAX_ACCURACY: 40,      // m; gorsze odczyty pomijamy
  MIN_STEP: 5,           // m; mniejsze ruchy to zwykle drganie GPS
  MAX_SPEED: 12,         // m/s; szybciej niż na rowerze to skok GPS
  GAP: 45000,            // ms; po takiej ciszy nie łączymy punktów prostą kreską...
  GAP_DIST: 60,          // m; ...o ile w tym czasie powstała duża odległość
  RESUME: 2 * 3600e3,    // ms; wznowienie w tym czasie dopisuje do tego samego spaceru

  dist(a, b) {
    const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2), y = Math.sin((b[1] - a[1]) * r / 2);
    return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a[0] * r) * Math.cos(b[0] * r) * y * y));
  },

  // Zwraca true, gdy punkt został dopisany.
  add(walk, lat, lng, accuracy, t) {
    if (accuracy > this.MAX_ACCURACY) return false;
    const seg = walk.segs[walk.segs.length - 1], p = [+lat.toFixed(6), +lng.toFixed(6), t], last = seg[seg.length - 1];
    if (last) {
      const d = this.dist(last, p), dt = t - last[2];
      if (d < Math.max(this.MIN_STEP, accuracy / 3)) return false;
      if (dt > this.GAP && d > this.GAP_DIST) { walk.segs.push([p]); walk.end = t; return true; }
      if (d / Math.max(dt / 1000, 0.001) > this.MAX_SPEED) return false;
    }
    seg.push(p); walk.end = t;
    return true;
  },

  length(walk) {
    let m = 0;
    for (const s of walk.segs) for (let i = 1; i < s.length; i++) m += this.dist(s[i - 1], s[i]);
    return m;
  },

  valid(w) {
    return !!w && typeof w.id === 'string' && Number.isFinite(w.start) && Number.isFinite(w.end) && Array.isArray(w.segs) &&
      w.segs.every(s => Array.isArray(s) && s.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180));
  }
};
if (typeof module !== 'undefined') module.exports = Track;
