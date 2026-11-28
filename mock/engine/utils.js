const TODAY = '2026-11-28';

function parse(d) {
  const [y, m, dd] = String(d).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd || 1));
}
function fmt(dt) {
  return dt.toISOString().slice(0, 10);
}
function addDays(d, n) {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
}
function diffDays(a, b) {
  return Math.round((parse(a) - parse(b)) / 86400000);
}
function dayIndex(p) {
  return p && p.d0 ? diffDays(TODAY, p.d0) : null;
}
function md(d) {
  return d ? String(d).slice(5) : '—';
}
function nowTime() {
  const s = new Date().toTimeString();
  return s ? s.slice(0, 5) : '09:30';
}
function stamp() {
  return `${TODAY} ${nowTime()}`;
}

let seed = 0;
function uid(prefix = 'id') {
  seed += 1;
  return `${prefix}${Date.now().toString(36)}${seed}${Math.random().toString(36).slice(2, 5)}`;
}

function num(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}
function avg(arr) {
  const a = (arr || []).filter(x => Number.isFinite(x));
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
}
function round(v, k = 1) {
  return Number.isFinite(v) ? Math.round(v * 10 ** k) / 10 ** k : null;
}
function pct(v) {
  return Number.isFinite(v) ? `${(v * 100).toFixed(1)}%` : '—';
}
function wilson(x, n) {
  if (!n) return null;
  const z = 1.96;
  const p = x / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
function ageOf(birth) {
  return birth ? Math.floor(diffDays(TODAY, birth) / 365.25) : null;
}
function mask(name) {
  return name ? `${name[0]}${'*'.repeat(Math.max(1, name.length - 1))}` : '';
}

module.exports = {
  TODAY,
  parse,
  fmt,
  addDays,
  diffDays,
  dayIndex,
  md,
  nowTime,
  stamp,
  uid,
  num,
  avg,
  round,
  pct,
  wilson,
  ageOf,
  mask,
};
