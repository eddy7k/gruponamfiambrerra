const crypto = require('node:crypto');
const { db, getSettings } = require('./db');
const cal = require('./calendar');
const { priceMeal, cleanExtras } = require('./pricing');

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, msg) => { throw new ApiError(status, msg); };

const nowIso = () => new Date().toISOString();
function clock(s = getSettings()) { return cal.now(s.clock_offset_min || 0); }

// ---------- contraseñas ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(pw, salt, 32);
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}
function randomCode(len = 6) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (const b of crypto.randomBytes(len)) out += abc[b % abc.length];
  return out;
}

// ---------- empresa ----------
function companySize(companyId) {
  return db.prepare("SELECT COUNT(*) n FROM users WHERE company_id = ? AND active = 1 AND role IN ('employee','company_admin')").get(companyId).n;
}
function getCompany(id) { return db.prepare('SELECT * FROM companies WHERE id = ?').get(id); }

// ---------- menú ----------
const parseDish = d => d && ({ ...d, allergens: d.allergens ? d.allergens.split(',') : [], tags: d.tags ? d.tags.split(',') : [] });

function generateMenuIds(date) {
  const all = db.prepare('SELECT id, category, diet FROM dishes WHERE active = 1 ORDER BY id').all();
  const by = (cat, pred) => all.filter(d => d.category === cat && pred(d)).map(d => d.id);
  const week = Math.floor(cal.daysBetween('2026-01-05', cal.mondayOf(date)) / 7);
  const k = week * 5 + cal.weekday(date) - 1;
  const pick = (arr, step = 1, off = 0) => arr.length ? arr[(((k * step + off) % arr.length) + arr.length) % arr.length] : null;
  const ids = [
    pick(by('entrante', d => d.diet === 'vegano')),
    pick(by('entrante', d => d.diet !== 'vegano'), 1, 2),
    pick(by('principal', d => d.diet === 'carne'), 3),
    pick(by('principal', d => d.diet === 'pescado'), 2),
    pick(by('principal', d => d.diet === 'vegetariano'), 1),
    pick(by('principal', d => d.diet === 'vegano'), 5, 1),
    pick(by('postre', d => d.diet === 'vegano')),
    pick(by('postre', d => d.diet !== 'vegano'), 3),
  ];
  return [...new Set(ids.filter(Boolean))];
}

function getMenu(date, s = getSettings()) {
  if (!cal.isServiceDay(date, s)) return null;
  let rows = db.prepare('SELECT d.* FROM menu_days m JOIN dishes d ON d.id = m.dish_id WHERE m.date = ? ORDER BY d.category, d.diet, d.id').all(date);
  if (!rows.length) {
    const ins = db.prepare('INSERT OR IGNORE INTO menu_days(date, dish_id) VALUES(?, ?)');
    for (const id of generateMenuIds(date)) ins.run(date, id);
    rows = db.prepare('SELECT d.* FROM menu_days m JOIN dishes d ON d.id = m.dish_id WHERE m.date = ? ORDER BY d.category, d.diet, d.id').all(date);
  }
  const order = { carne: 0, pescado: 1, vegetariano: 2, vegano: 3 };
  const dishes = rows.map(parseDish).sort((a, b) => order[a.diet] - order[b.diet]);
  return {
    starters: dishes.filter(d => d.category === 'entrante'),
    mains: dishes.filter(d => d.category === 'principal'),
    desserts: dishes.filter(d => d.category === 'postre'),
  };
}

function dishFits(d, user) {
  if (user.diet === 'vegano' && d.diet !== 'vegano') return false;
  if (user.diet === 'vegetariano' && !['vegano', 'vegetariano'].includes(d.diet)) return false;
  const allergies = (user.allergies || '').split(',').filter(Boolean);
  return !d.allergens.some(a => allergies.includes(a));
}

/** Elección automática del chef para suscripciones, según dieta y alergias. */
function chefPick(menu, user, menuType, seed) {
  const choose = (list) => {
    if (!list.length) return null;
    const ok = list.filter(d => dishFits(d, user));
    const pool = ok.length ? ok : list;
    return pool[seed % pool.length].id;
  };
  return {
    starterId: menuType === 'completo' ? choose(menu.starters) : null,
    mainId: choose(menu.mains),
    dessertId: choose(menu.desserts),
  };
}

function validateChoice(menu, menuType, starterId, mainId, dessertId) {
  if (!menu) fail(400, 'Ese día no hay servicio.');
  if (!['completo', 'ligero'].includes(menuType)) fail(400, 'Tipo de menú no válido.');
  const has = (list, id) => list.some(d => d.id === Number(id));
  if (!has(menu.mains, mainId)) fail(400, 'Elige un plato principal del menú de ese día.');
  if (!has(menu.desserts, dessertId)) fail(400, 'Elige un postre del menú de ese día.');
  if (menuType === 'completo' && !has(menu.starters, starterId)) fail(400, 'Elige un entrante del menú de ese día.');
}

// ---------- pedidos ----------
const insertOrder = db.prepare(`INSERT INTO orders
  (user_id, company_id, date, menu_type, starter_id, main_id, dessert_id, extras, plan, subscription_id, tier,
   unit_cents, extras_cents, total_cents, company_cents, employee_cents, chef_pick, status, created_at, updated_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

function createOrder({ user, company, size, s, date, menuType, starterId, mainId, dessertId, extras, plan = 'dia', subscriptionId = null, isChefPick = false, status = 'confirmado', createdAt }) {
  const ex = cleanExtras(extras, s);
  const p = priceMeal({ company, size, s, plan, menuType, extras: ex });
  const ts = createdAt || nowIso();
  const r = insertOrder.run(user.id, company.id, date, menuType, menuType === 'completo' ? Number(starterId) : null, Number(mainId), Number(dessertId),
    JSON.stringify(ex), plan, subscriptionId, p.tier, p.unit, p.extras, p.total, p.company, p.employee, isChefPick ? 1 : 0, status, ts, ts);
  return { id: Number(r.lastInsertRowid), price: p };
}

function luhn(num) {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = Number(num[i]);
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n; alt = !alt;
  }
  return sum % 10 === 0;
}
function validateCard(card, n) {
  if (!card) fail(400, 'Faltan los datos de la tarjeta.');
  const num = String(card.number || '').replace(/\s+/g, '');
  if (!/^\d{13,19}$/.test(num) || !luhn(num)) fail(400, 'El número de tarjeta no es válido.');
  const m = String(card.exp || '').match(/^(\d{2})\s*\/\s*(\d{2})$/);
  if (!m || +m[1] < 1 || +m[1] > 12) fail(400, 'Caducidad no válida (MM/AA).');
  const exp = `20${m[2]}-${m[1]}`;
  if (exp < n.date.slice(0, 7)) fail(400, 'La tarjeta está caducada.');
  if (!/^\d{3,4}$/.test(String(card.cvc || ''))) fail(400, 'CVC no válido.');
  return num.slice(-4);
}

/** Cobra a una persona: primero tira de saldo y el resto a tarjeta (simulada). */
function chargeUser(userId, amount, concept, card, n) {
  if (amount <= 0) return { balance: 0, card: 0 };
  const u = db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(userId);
  const fromBalance = Math.min(u.balance_cents, amount);
  const fromCard = amount - fromBalance;
  let last4 = null;
  if (fromCard > 0) last4 = validateCard(card, n);
  const ts = nowIso();
  if (fromBalance > 0) {
    db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(fromBalance, userId);
    db.prepare("INSERT INTO payments(user_id, amount_cents, method, concept, created_at) VALUES (?,?,?,?,?)").run(userId, fromBalance, 'saldo', concept, ts);
  }
  if (fromCard > 0) {
    db.prepare("INSERT INTO payments(user_id, amount_cents, method, concept, card_last4, created_at) VALUES (?,?,?,?,?,?)").run(userId, fromCard, 'tarjeta', concept, last4, ts);
  }
  return { balance: fromBalance, card: fromCard, last4 };
}

function refundToBalance(userId, amount, concept) {
  if (amount <= 0) return;
  db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amount, userId);
  db.prepare("INSERT INTO payments(user_id, amount_cents, method, concept, created_at) VALUES (?,?,?,?,?)").run(userId, -amount, 'devolucion', concept, nowIso());
}

// ---------- suscripciones ----------
function subscriptionRange(plan, start, s, n) {
  let from;
  if (start === 'next') from = cal.addDays(cal.mondayOf(n.date), 7);
  else from = cal.nextOpenDay(s, n) || cal.addDays(cal.mondayOf(n.date), 7);
  const weeks = plan === 'mensual' ? 4 : 1;
  const to = cal.addDays(cal.mondayOf(from), weeks * 7 - 3); // viernes de la última semana
  return { from, to };
}

function subscriptionDates({ plan, weekdays, start, s: base, n, userId }) {
  const s = { ...base, max_days_ahead: Math.max(base.max_days_ahead, 40) }; // una mensual puede ir más allá del límite de antelación
  const { from, to } = subscriptionRange(plan, start, s, n);
  const taken = new Set(db.prepare("SELECT date FROM orders WHERE user_id = ? AND status != 'cancelado' AND date BETWEEN ? AND ?").all(userId, from, to).map(r => r.date));
  const dates = [], skipped = [];
  for (let d = from; d <= to; d = cal.addDays(d, 1)) {
    if (!weekdays.includes(cal.weekday(d))) continue;
    if (!cal.isServiceDay(d, s)) { skipped.push({ date: d, reason: 'festivo' }); continue; }
    if (!cal.isOpen(d, s, n)) { skipped.push({ date: d, reason: 'cerrado' }); continue; }
    if (taken.has(d)) { skipped.push({ date: d, reason: 'ya tienes pedido' }); continue; }
    dates.push(d);
  }
  return { from, to, dates, skipped };
}

// ---------- facturación ----------
function computeInvoice(companyId, period, s = getSettings()) {
  const rows = db.prepare(`SELECT date, COUNT(*) meals, SUM(company_cents) company_cents, SUM(total_cents) total_cents
    FROM orders WHERE company_id = ? AND status != 'cancelado' AND substr(date, 1, 7) = ? GROUP BY date ORDER BY date`).all(companyId, period);
  let meals = 0, mealsCents = 0, fee = 0;
  const lines = rows.map(r => {
    const dayFee = r.meals < s.min_meals_route ? s.small_delivery_fee : 0;
    meals += r.meals; mealsCents += r.company_cents; fee += dayFee;
    return { date: r.date, meals: r.meals, company_cents: r.company_cents, total_cents: r.total_cents, delivery_fee_cents: dayFee };
  });
  const total = mealsCents + fee;
  const base = Math.round(total / (1 + s.vat / 100));
  return { period, meals, meals_cents: mealsCents, delivery_fee_cents: fee, base_cents: base, vat_cents: total - base, total_cents: total, lines };
}

// ---------- vistas ----------
function orderView(o) {
  if (!o) return null;
  const name = id => id ? (db.prepare('SELECT name FROM dishes WHERE id = ?').get(id) || {}).name : null;
  return {
    ...o, extras: JSON.parse(o.extras || '{}'),
    starter: name(o.starter_id), main: name(o.main_id), dessert: name(o.dessert_id),
  };
}

module.exports = {
  ApiError, fail, nowIso, clock, hashPassword, verifyPassword, randomCode,
  companySize, getCompany, getMenu, generateMenuIds, chefPick, dishFits, validateChoice, parseDish,
  createOrder, chargeUser, refundToBalance, validateCard, subscriptionRange, subscriptionDates, computeInvoice, orderView,
};
