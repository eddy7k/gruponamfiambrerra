// Utilidades compartidas del frontend.

export const state = { me: null, info: null };

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = {};
  try { data = await res.json(); } catch { /* sin cuerpo */ }
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = c => ((c || 0) / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
export const go = path => { location.hash = '#' + path; };
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- fechas ----------
export const DOW = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DOW_SHORT = ['', 'L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MON3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const parse = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
export const weekday = d => { const w = parse(d).getUTCDay(); return w === 0 ? 7 : w; };
export const addDays = (d, n) => { const x = parse(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const mondayOf = d => addDays(d, 1 - weekday(d));
export const dayNum = d => Number(d.slice(8, 10));
export const fmtShort = d => `${dayNum(d)} ${MON3[Number(d.slice(5, 7)) - 1]}`;
export const fmtLong = d => `${DOW[weekday(d)].toLowerCase()} ${dayNum(d)} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
export const fmtDay = d => `${DOW[weekday(d)]} ${dayNum(d)}`;
export const fmtMonth = p => { const [y, m] = p.split('-'); return `${MONTHS[Number(m) - 1]} ${y}`; };
export const fmtDateTime = iso => iso ? new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

/** Minutos que faltan entre el "ahora" del servidor y un cierre {date,time}. */
export function minutesUntil(now, cutoff) {
  const toMin = (date, time) => parse(date).getTime() / 60000 + Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return toMin(cutoff.date, cutoff.time) - toMin(now.date, now.time);
}
export function fmtRemaining(min) {
  if (min <= 0) return 'cerrado';
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = Math.floor(min % 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  return `${m} min`;
}

// ---------- dietas / alérgenos ----------
export const DIETS = {
  carne: { label: 'Carne', color: 'var(--d-carne)' },
  pescado: { label: 'Pescado', color: 'var(--d-pescado)' },
  vegetariano: { label: 'Vegetariano', color: 'var(--d-vegetariano)' },
  vegano: { label: 'Vegano', color: 'var(--d-vegano)' },
};
export const USER_DIETS = { omni: 'Como de todo', vegetariano: 'Vegetariana', vegano: 'Vegana' };
export const ALLERGENS = ['gluten', 'lactosa', 'huevo', 'frutos secos', 'pescado', 'marisco', 'soja', 'sesamo', 'apio', 'mostaza', 'sulfitos'];
export const dietBadge = d => `<span class="diet" style="color:${DIETS[d]?.color}"><i class="dot" style="background:${DIETS[d]?.color}"></i>${DIETS[d]?.label || d}</span>`;
export const dot = d => `<i class="dot" style="background:${DIETS[d]?.color}" title="${DIETS[d]?.label}"></i>`;

export function allergenTags(list, mine = []) {
  return (list || []).map(a => `<span class="allergen ${mine.includes(a) ? 'hit' : ''}">${esc(a)}</span>`).join('');
}

export const BILLING = {
  company: { title: 'La empresa paga todo', short: 'Paga la empresa' },
  employee: { title: 'Cada persona paga lo suyo', short: 'Paga cada persona' },
  split: { title: 'A medias: la empresa subvenciona', short: 'Subvención por menú' },
};

// ---------- UI ----------
export function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), type === 'err' ? 5000 : 3200);
}

export function modal({ title, body, foot = '', size = '' }) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true">
    <div class="modal-head"><h3>${title}</h3><button class="x" data-close aria-label="Cerrar">×</button></div>
    <div class="modal-body">${body}</div>
    ${foot ? `<div class="modal-foot">${foot}</div>` : ''}
  </div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  return { el: bg, close };
}

export function confirmBox(title, text, okLabel = 'Confirmar', danger = false) {
  return new Promise(resolve => {
    const m = modal({
      title, size: 'sm', body: `<p>${text}</p>`,
      foot: `<button class="btn btn-ghost" data-close>Volver</button><button class="btn ${danger ? 'btn-danger' : 'btn-ink'}" data-ok>${okLabel}</button>`,
    });
    m.el.querySelector('[data-ok]').onclick = () => { m.close(); resolve(true); };
    m.el.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === m.el) resolve(false); });
  });
}

/** Lee los campos con name de un contenedor en un objeto. */
export function formData(root) {
  const out = {};
  for (const el of root.querySelectorAll('[name]')) {
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  }
  return out;
}

export async function withBusy(btn, fn) {
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = 'Un momento…';
  try { return await fn(); }
  finally { btn.disabled = false; btn.innerHTML = old; }
}

export const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="14" width="56" height="40" rx="12" fill="#D4F44A"/><rect x="10" y="20" width="26" height="28" rx="6" fill="#0E2B23"/><rect x="40" y="20" width="14" height="12" rx="4" fill="#FF5A36"/><rect x="40" y="35" width="14" height="13" rx="4" fill="#fff"/><rect x="22" y="8" width="20" height="8" rx="4" fill="#D4F44A"/></svg>`;

/** Ilustración generada de un plato (no hay fotos: es un proyecto local). */
export function plateArt(dish) {
  const palettes = {
    carne: ['#FFB199', '#FF5A36', '#8C3A1F', '#F6D365'],
    pescado: ['#BFE0FF', '#3B8BEB', '#F6D365', '#FFFFFF'],
    vegetariano: ['#CDEFD9', '#1F9D61', '#F6D365', '#FF8A5B'],
    vegano: ['#E8F7B5', '#86B300', '#D4F44A', '#FF5A36'],
  };
  const p = palettes[dish.diet] || palettes.vegano;
  let h = 0; for (const ch of dish.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = i => ((h >> (i * 3)) & 7) / 7;
  const blobs = [0, 1, 2, 3, 4].map(i => `<circle cx="${30 + r(i) * 140}" cy="${18 + r(i + 5) * 56}" r="${10 + r(i + 2) * 16}" fill="${p[1 + (i % 3)]}" opacity="${.75 + r(i) * .25}"/>`).join('');
  return `<svg viewBox="0 0 200 92" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;background:${p[0]}">${blobs}<circle cx="${100 + r(9) * 60}" cy="46" r="34" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/></svg>`;
}
