// Zasady zapisywania punktów GPS. Bez dostępu do ekranu, żeby dało się to łatwo sprawdzić.
// Trasa: {id, mode, start, end, segs: [[[lat, lng, czas], ...], ...]}. Przerwa w nagrywaniu zaczyna nowy odcinek.
const Track = {
  // accuracy: gorsze odczyty pomijamy (m); step: mniejsze ruchy to zwykle drganie GPS (m); speed: szybciej to skok GPS (m/s).
  // bridge: pod ziemią nie ma GPS, więc przerwę łączymy prostą kreską. reveal: czy przejazd odsłania mapę.
  MODES: {
    walk:  { name: 'Pieszo',   color: '#e0245e', accuracy: 40, step: 5,  speed: 12, bridge: false, reveal: true },
    bus:   { name: 'Autobus',  color: '#1f7ae0', accuracy: 60, step: 10, speed: 36, bridge: false, reveal: true },
    // Klucz „tram” zostaje, bo mają go trasy zapisane, zanim tramwaj zmienił nazwę na pociąg.
    tram:  { name: 'Pociąg',   color: '#f5a300', accuracy: 100, step: 10, speed: 70, bridge: false, reveal: true },
    metro: { name: 'Metro',    color: '#8b3ff0', accuracy: 100, step: 20, speed: 36, bridge: true, reveal: false }
  },
  modeOf(w) { return Object.hasOwn(this.MODES, w.mode) ? w.mode : 'walk'; }, // starsze trasy nie mają pola mode
  GAP: 45000,            // ms; po takiej ciszy nie łączymy punktów prostą kreską...
  GAP_DIST: 60,          // m; ...o ile w tym czasie powstała duża odległość
  RESUME: 2 * 3600e3,    // ms; wznowienie w tym czasie dopisuje do tej samej trasy

  dist(a, b) {
    const r = Math.PI / 180, x = Math.sin((b[0] - a[0]) * r / 2), y = Math.sin((b[1] - a[1]) * r / 2);
    return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(a[0] * r) * Math.cos(b[0] * r) * y * y));
  },

  // Zwraca true, gdy punkt został dopisany.
  add(walk, lat, lng, accuracy, t) {
    const rule = this.MODES[this.modeOf(walk)];
    if (accuracy > rule.accuracy) return false;
    const seg = walk.segs[walk.segs.length - 1], p = [+lat.toFixed(6), +lng.toFixed(6), t], last = seg[seg.length - 1];
    if (last) {
      const d = this.dist(last, p), dt = t - last[2];
      if (d < Math.max(rule.step, accuracy / 3)) return false;
      if (!rule.bridge && dt > this.GAP && d > this.GAP_DIST) { walk.segs.push([p]); walk.end = t; return true; }
      if (d / Math.max(dt / 1000, 0.001) > rule.speed) return false;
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
      (w.mode === undefined || Object.hasOwn(this.MODES, w.mode)) &&
      w.segs.every(s => Array.isArray(s) && s.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180));
  }
};
if (typeof module !== 'undefined') module.exports = Track;
