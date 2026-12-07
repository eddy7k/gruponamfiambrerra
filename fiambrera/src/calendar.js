// Utilidades de fecha/hora. Todo se calcula en hora de Madrid,
// que es donde está la cocina y el Parque Tecnológico.

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
});

/** Hora actual en Madrid (con el desplazamiento del "reloj de demo" si lo hay). */
function now(offsetMin = 0) {
  const d = new Date(Date.now() + offsetMin * 60000);
  const p = Object.fromEntries(fmt.formatToParts(d).map(x => [x.type, x.value]));
  const hour = String(Number(p.hour) % 24).padStart(2, '0');
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${hour}:${p.minute}`,
    stamp: `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}:${p.second}`,
    ms: d.getTime(),
  };
}

function parse(date) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function toStr(dt) { return dt.toISOString().slice(0, 10); }
function addDays(date, n) { const d = parse(date); d.setUTCDate(d.getUTCDate() + n); return toStr(d); }
/** 1 = lunes ... 7 = domingo */
function weekday(date) { const w = parse(date).getUTCDay(); return w === 0 ? 7 : w; }
function mondayOf(date) { return addDays(date, 1 - weekday(date)); }
function isDate(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parse(s)); }
function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }

function isServiceDay(date, s) {
  return weekday(date) <= 5 && !(s.holidays || []).includes(date);
}
function prevServiceDay(date, s) {
  let d = addDays(date, -1);
  for (let i = 0; i < 15 && !isServiceDay(d, s); i++) d = addDays(d, -1);
  return d;
}

/** Momento de cierre de pedidos para un día de reparto. */
function cutoffFor(date, s) {
  const cdate = s.cutoff_mode === 'prev_day' ? prevServiceDay(date, s) : date;
  return { date: cdate, time: s.cutoff_time };
}

/** ¿Se puede pedir / modificar / cancelar todavía para ese día? */
function isOpen(date, s, n) {
  if (!isServiceDay(date, s)) return false;
  if (daysBetween(n.date, date) > s.max_days_ahead) return false;
  const c = cutoffFor(date, s);
  return `${n.date}T${n.time}` < `${c.date}T${c.time}`;
}

/** Primer día de reparto con pedidos abiertos a partir de hoy. */
function nextOpenDay(s, n) {
  let d = n.date;
  for (let i = 0; i < 30; i++) { if (isOpen(d, s, n)) return d; d = addDays(d, 1); }
  return null;
}

module.exports = { now, addDays, weekday, mondayOf, isDate, daysBetween, isServiceDay, prevServiceDay, cutoffFor, isOpen, nextOpenDay };
