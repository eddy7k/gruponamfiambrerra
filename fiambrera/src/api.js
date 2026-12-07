const crypto = require('node:crypto');
const { db, getSettings, setSetting, tx, DEFAULT_SETTINGS } = require('./db');
const cal = require('./calendar');
const S = require('./services');
const { tierFor, priceMeal } = require('./pricing');
const { fail } = S;

const routes = [];
function route(method, pattern, auth, fn) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, auth, fn });
}

// ---------- helpers ----------
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const int = v => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };

function publicUser(u) {
  if (!u) return null;
  const { pass, ...rest } = u;
  return rest;
}

// Sesión firmada en la cookie (sin estado en servidor): funciona igual en local
// y en Vercel, donde cada petición puede ir a una instancia distinta.
function sign(payload) { return crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url'); }
function newSession(res, userId) {
  const payload = `${userId}.${Date.now()}`;
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `fb_session=${payload}.${sign(payload)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`);
}
function sessionUserId(token) {
  const m = String(token || '').match(/^(\d+)\.(\d+)\.([\w-]+)$/);
  if (!m) return null;
  const expected = Buffer.from(sign(`${m[1]}.${m[2]}`));
  const given = Buffer.from(m[3]);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  if (Date.now() - Number(m[2]) > 1000 * 60 * 60 * 24 * 30) return null;
  return Number(m[1]);
}
let cachedSecret = null;
function sessionSecret() {
  if (cachedSecret) return cachedSecret;
  if (process.env.SESSION_SECRET) return (cachedSecret = process.env.SESSION_SECRET);
  let row = db.prepare("SELECT value FROM secrets WHERE key = 'session'").get();
  if (!row) { db.prepare("INSERT INTO secrets(key, value) VALUES ('session', ?)").run(crypto.randomBytes(32).toString('hex')); row = db.prepare("SELECT value FROM secrets WHERE key = 'session'").get(); }
  return (cachedSecret = row.value);
}

function publicSettings(s) {
  const { clock_offset_min, ...rest } = s;
  return { ...rest, demo_clock: clock_offset_min !== 0 };
}

function memberContext(user) {
  const company = S.getCompany(user.company_id);
  if (!company || company.status !== 'aprobada') fail(403, 'Tu empresa todavía no está aprobada.');
  return { company, size: S.companySize(company.id) };
}

// =====================================================================
// PÚBLICO
// =====================================================================
route('GET', '/api/public/info', null, () => {
  const s = getSettings();
  const n = S.clock(s);
  return { settings: publicSettings(s), now: n, next_open_day: cal.nextOpenDay(s, n) };
});

route('GET', '/api/public/menu', null, ({ query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const start = cal.isDate(query.start) ? cal.mondayOf(query.start) : cal.mondayOf(cal.weekday(n.date) > 5 ? cal.addDays(n.date, 3) : n.date);
  const days = [];
  for (let i = 0; i < 5; i++) {
    const date = cal.addDays(start, i);
    days.push({ date, service: cal.isServiceDay(date, s), menu: S.getMenu(date, s) });
  }
  return { start, days };
});

route('GET', '/api/public/join/:code', null, ({ params }) => {
  const c = db.prepare("SELECT name, email_domain, status FROM companies WHERE join_code = ?").get(params.code.toUpperCase());
  if (!c || c.status !== 'aprobada') fail(404, 'Código no válido o empresa aún no aprobada.');
  return { name: c.name, email_domain: c.email_domain };
});

// =====================================================================
// AUTENTICACIÓN
// =====================================================================
route('POST', '/api/auth/login', null, ({ body, res }) => {
  const email = str(body.email).toLowerCase();
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!u || !S.verifyPassword(str(body.password), u.pass)) fail(401, 'Email o contraseña incorrectos.');
  if (!u.active) fail(403, 'Tu usuario está desactivado. Habla con la persona responsable de tu empresa.');
  newSession(res, u.id);
  return { user: publicUser(u) };
});

route('POST', '/api/auth/logout', 'user', ({ req, res }) => {
  res.setHeader('Set-Cookie', 'fb_session=; HttpOnly; Path=/; Max-Age=0');
  return { ok: true };
});

route('POST', '/api/auth/register-company', null, ({ body, res }) => {
  const s = getSettings();
  const c = body.company || {}, a = body.admin || {};
  const company = {
    name: str(c.name, 120), cif: str(c.cif, 12).toUpperCase().replace(/[\s-]/g, ''), street: str(c.street, 120),
    street_number: str(c.street_number, 20), building: str(c.building, 120), postal_code: str(c.postal_code, 10),
    phone: str(c.phone, 30), declared_size: int(c.declared_size), email_domain: str(c.email_domain, 80).toLowerCase().replace(/^@/, ''),
  };
  const admin = { name: str(a.name, 120), email: str(a.email, 160).toLowerCase(), password: String(a.password || '') };
  if (company.name.length < 2) fail(400, 'Indica el nombre de la empresa.');
  if (!/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(company.cif)) fail(400, 'El CIF no tiene un formato válido (ej. B12345678).');
  if (company.postal_code !== s.pta_postal_code) fail(400, `Solo damos servicio en el Parque Tecnológico de Andalucía (CP ${s.pta_postal_code}).`);
  if (!s.pta_streets.includes(company.street)) fail(400, 'Selecciona una calle del Parque Tecnológico.');
  if (company.declared_size < 3) fail(400, 'El servicio es para equipos de al menos 3 personas.');
  if (admin.name.length < 2) fail(400, 'Indica tu nombre.');
  if (!emailOk(admin.email)) fail(400, 'Email no válido.');
  if (admin.password.length < 8) fail(400, 'La contraseña debe tener al menos 8 caracteres.');
  if (db.prepare('SELECT 1 FROM companies WHERE cif = ?').get(company.cif)) fail(409, 'Ya existe una empresa registrada con ese CIF.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(admin.email)) fail(409, 'Ya existe un usuario con ese email.');

  const userId = tx(() => {
    const ts = S.nowIso();
    let code; do { code = S.randomCode(); } while (db.prepare('SELECT 1 FROM companies WHERE join_code = ?').get(code));
    const r = db.prepare(`INSERT INTO companies(name, cif, street, street_number, building, postal_code, phone, email_domain, declared_size, join_code, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(company.name, company.cif, company.street, company.street_number, company.building, company.postal_code,
      company.phone, company.email_domain || null, company.declared_size, code, ts);
    return Number(db.prepare("INSERT INTO users(email, pass, name, role, company_id, created_at) VALUES (?,?,?,?,?,?)")
      .run(admin.email, S.hashPassword(admin.password), admin.name, 'company_admin', Number(r.lastInsertRowid), ts).lastInsertRowid);
  });
  newSession(res, userId);
  return { ok: true };
});

route('POST', '/api/auth/join', null, ({ body, res }) => {
  const c = db.prepare('SELECT * FROM companies WHERE join_code = ?').get(str(body.code).toUpperCase());
  if (!c || c.status !== 'aprobada') fail(404, 'Código de empresa no válido.');
  const name = str(body.name, 120), email = str(body.email, 160).toLowerCase(), pw = String(body.password || '');
  if (name.length < 2) fail(400, 'Indica tu nombre.');
  if (!emailOk(email)) fail(400, 'Email no válido.');
  if (c.email_domain && !email.endsWith('@' + c.email_domain)) fail(400, `Usa tu email corporativo (@${c.email_domain}).`);
  if (pw.length < 8) fail(400, 'La contraseña debe tener al menos 8 caracteres.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'Ya existe un usuario con ese email.');
  const diet = ['omni', 'vegetariano', 'vegano'].includes(body.diet) ? body.diet : 'omni';
  const id = Number(db.prepare("INSERT INTO users(email, pass, name, role, company_id, diet, created_at) VALUES (?,?,?,?,?,?,?)")
    .run(email, S.hashPassword(pw), name, 'employee', c.id, diet, S.nowIso()).lastInsertRowid);
  newSession(res, id);
  return { ok: true };
});

route('GET', '/api/me', 'user', ({ user }) => {
  const s = getSettings();
  const out = { user: publicUser(user), now: S.clock(s), settings: publicSettings(s) };
  if (user.company_id) {
    const c = S.getCompany(user.company_id);
    const size = S.companySize(c.id);
    const t = tierFor(size, s.tiers);
    out.company = { id: c.id, name: c.name, status: c.status, billing_mode: c.billing_mode, subsidy_cents: c.subsidy_cents, cover_extras: c.cover_extras, size, tier: { id: t.id, name: t.name } };
  }
  return out;
});

route('PUT', '/api/me', 'user', ({ user, body }) => {
  const diet = ['omni', 'vegetariano', 'vegano'].includes(body.diet) ? body.diet : user.diet;
  const allowed = ['gluten', 'lactosa', 'huevo', 'frutos secos', 'pescado', 'marisco', 'soja', 'sesamo', 'apio', 'mostaza', 'sulfitos'];
  const allergies = Array.isArray(body.allergies) ? body.allergies.filter(a => allowed.includes(a)).join(',') : user.allergies;
  const name = str(body.name, 120) || user.name;
  db.prepare('UPDATE users SET name = ?, diet = ?, allergies = ? WHERE id = ?').run(name, diet, allergies, user.id);
  if (body.new_password) {
    if (!S.verifyPassword(String(body.current_password || ''), user.pass)) fail(400, 'La contraseña actual no es correcta.');
    if (String(body.new_password).length < 8) fail(400, 'La nueva contraseña debe tener al menos 8 caracteres.');
    db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(S.hashPassword(String(body.new_password)), user.id);
  }
  return { ok: true };
});

// =====================================================================
// PERSONAS (empleados y responsables de empresa)
// =====================================================================
route('GET', '/api/week', 'member', ({ user, query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const { company, size } = memberContext(user);
  const base = cal.weekday(n.date) > 5 ? cal.addDays(n.date, 3) : n.date;
  const start = cal.isDate(query.start) ? cal.mondayOf(query.start) : cal.mondayOf(base);
  const orders = db.prepare("SELECT * FROM orders WHERE user_id = ? AND status != 'cancelado' AND date BETWEEN ? AND ?").all(user.id, start, cal.addDays(start, 4));
  const days = [];
  for (let i = 0; i < 5; i++) {
    const date = cal.addDays(start, i);
    const service = cal.isServiceDay(date, s);
    days.push({
      date, service,
      holiday: !service,
      open: cal.isOpen(date, s, n),
      past: date < n.date,
      cutoff: service ? cal.cutoffFor(date, s) : null,
      menu: service ? S.getMenu(date, s) : null,
      order: S.orderView(orders.find(o => o.date === date)),
    });
  }
  const prices = {};
  for (const plan of Object.keys(s.plans)) {
    prices[plan] = {
      completo: priceMeal({ company, size, s, plan, menuType: 'completo', extras: {} }),
      ligero: priceMeal({ company, size, s, plan, menuType: 'ligero', extras: {} }),
    };
  }
  return { start, now: n, days, prices, balance_cents: user.balance_cents, next_open_day: cal.nextOpenDay(s, n) };
});

route('POST', '/api/quote', 'member', ({ user, body }) => {
  const s = getSettings();
  const { company, size } = memberContext(user);
  const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  const lines = items.map(it => ({ date: it.date, ...priceMeal({ company, size, s, plan: 'dia', menuType: it.menu_type, extras: it.extras }) }));
  const sum = k => lines.reduce((a, l) => a + l[k], 0);
  const employee = sum('employee');
  return { lines, total: sum('total'), company: sum('company'), employee, balance_cents: user.balance_cents, from_balance: Math.min(user.balance_cents, employee), to_card: Math.max(0, employee - user.balance_cents) };
});

route('POST', '/api/checkout', 'member', ({ user, body }) => {
  const s = getSettings();
  const n = S.clock(s);
  const { company, size } = memberContext(user);
  const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
  if (!items.length) fail(400, 'La cesta está vacía.');
  const dates = new Set();
  for (const it of items) {
    if (!cal.isDate(it.date)) fail(400, 'Fecha no válida.');
    if (dates.has(it.date)) fail(400, 'Solo puedes tener un menú por día.');
    dates.add(it.date);
    if (!cal.isOpen(it.date, s, n)) fail(400, `Los pedidos para el ${it.date} ya están cerrados.`);
    S.validateChoice(S.getMenu(it.date, s), it.menu_type, it.starter_id, it.main_id, it.dessert_id);
    if (db.prepare("SELECT 1 FROM orders WHERE user_id = ? AND date = ? AND status != 'cancelado'").get(user.id, it.date)) fail(409, `Ya tienes un pedido para el ${it.date}.`);
  }
  return tx(() => {
    const created = [];
    let employee = 0;
    for (const it of items) {
      const o = S.createOrder({ user, company, size, s, date: it.date, menuType: it.menu_type, starterId: it.starter_id, mainId: it.main_id, dessertId: it.dessert_id, extras: it.extras });
      created.push(o.id); employee += o.price.employee;
    }
    const charge = S.chargeUser(user.id, employee, `Pedido de ${items.length} menú${items.length > 1 ? 's' : ''} (${[...dates].sort().join(', ')})`, body.card, n);
    return { ok: true, orders: created, charged: charge };
  });
});

route('GET', '/api/orders/mine', 'member', ({ user, query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const upcoming = query.scope !== 'past';
  const rows = db.prepare(`SELECT * FROM orders WHERE user_id = ? AND ${upcoming ? 'date >= ?' : 'date < ?'} ORDER BY date ${upcoming ? 'ASC' : 'DESC'} LIMIT 60`).all(user.id, n.date);
  return { now: n, orders: rows.map(o => ({ ...S.orderView(o), open: o.status === 'confirmado' && cal.isOpen(o.date, s, n), cutoff: cal.cutoffFor(o.date, s) })) };
});

route('PUT', '/api/orders/:id', 'member', ({ user, params, body }) => {
  const s = getSettings();
  const n = S.clock(s);
  const o = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(int(params.id), user.id);
  if (!o || o.status !== 'confirmado') fail(404, 'Pedido no encontrado.');
  if (!cal.isOpen(o.date, s, n)) fail(400, 'El plazo para modificar este pedido ya ha cerrado.');
  S.validateChoice(S.getMenu(o.date, s), o.menu_type, body.starter_id, body.main_id, body.dessert_id);
  db.prepare('UPDATE orders SET starter_id = ?, main_id = ?, dessert_id = ?, chef_pick = 0, updated_at = ? WHERE id = ?')
    .run(o.menu_type === 'completo' ? int(body.starter_id) : null, int(body.main_id), int(body.dessert_id), S.nowIso(), o.id);
  return { ok: true };
});

route('POST', '/api/orders/:id/cancel', 'member', ({ user, params }) => {
  const s = getSettings();
  const n = S.clock(s);
  const o = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(int(params.id), user.id);
  if (!o || o.status !== 'confirmado') fail(404, 'Pedido no encontrado.');
  if (!cal.isOpen(o.date, s, n)) fail(400, 'El plazo para cancelar este pedido ya ha cerrado.');
  tx(() => {
    db.prepare("UPDATE orders SET status = 'cancelado', updated_at = ? WHERE id = ?").run(S.nowIso(), o.id);
    S.refundToBalance(user.id, o.employee_cents, `Cancelación pedido ${o.date}`);
  });
  return { ok: true, refunded: o.employee_cents };
});

route('GET', '/api/payments/mine', 'member', ({ user }) => {
  return {
    balance_cents: db.prepare('SELECT balance_cents FROM users WHERE id = ?').get(user.id).balance_cents,
    payments: db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(user.id),
  };
});

// ---------- suscripciones ----------
function parseSubBody(body, s) {
  const plan = body.plan;
  if (!['semanal', 'mensual'].includes(plan)) fail(400, 'Plan no válido.');
  const weekdays = [...new Set((Array.isArray(body.weekdays) ? body.weekdays : []).map(Number).filter(d => d >= 1 && d <= 5))].sort();
  if (weekdays.length < (s.plans[plan].min_days || 1)) fail(400, `El plan ${s.plans[plan].label.toLowerCase()} requiere al menos ${s.plans[plan].min_days} días por semana.`);
  const menuType = body.menu_type === 'ligero' ? 'ligero' : 'completo';
  const start = body.start === 'next' ? 'next' : 'this';
  return { plan, weekdays, menuType, start };
}

route('POST', '/api/subscriptions/quote', 'member', ({ user, body }) => {
  const s = getSettings();
  const n = S.clock(s);
  const { company, size } = memberContext(user);
  const p = parseSubBody(body, s);
  const r = S.subscriptionDates({ ...p, s, n, userId: user.id });
  const unit = priceMeal({ company, size, s, plan: p.plan, menuType: p.menuType, extras: {} });
  const list = priceMeal({ company, size, s, plan: 'dia', menuType: p.menuType, extras: {} });
  const employee = unit.employee * r.dates.length;
  return { ...r, unit, list, meals: r.dates.length, total: unit.total * r.dates.length, company: unit.company * r.dates.length, employee,
    savings: (list.total - unit.total) * r.dates.length, balance_cents: user.balance_cents, to_card: Math.max(0, employee - user.balance_cents) };
});

route('POST', '/api/subscriptions', 'member', ({ user, body }) => {
  const s = getSettings();
  const n = S.clock(s);
  const { company, size } = memberContext(user);
  const p = parseSubBody(body, s);
  const r = S.subscriptionDates({ ...p, s, n, userId: user.id });
  if (!r.dates.length) fail(400, 'No hay días disponibles en ese periodo con los días elegidos.');
  if (db.prepare("SELECT 1 FROM subscriptions WHERE user_id = ? AND status = 'activa' AND end_date >= ? AND start_date <= ?").get(user.id, r.from, r.to)) {
    fail(409, 'Ya tienes una suscripción activa que se solapa con ese periodo.');
  }
  return tx(() => {
    const unit = priceMeal({ company, size, s, plan: p.plan, menuType: p.menuType, extras: {} });
    const k = r.dates.length;
    const subId = Number(db.prepare(`INSERT INTO subscriptions(user_id, company_id, plan, weekdays, menu_type, start_date, end_date, meals, total_cents, company_cents, employee_cents, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(user.id, company.id, p.plan, p.weekdays.join(','), p.menuType, r.from, r.to, k, unit.total * k, unit.company * k, unit.employee * k, S.nowIso()).lastInsertRowid);
    for (const date of r.dates) {
      const menu = S.getMenu(date, s);
      const pick = S.chefPick(menu, user, p.menuType, user.id + cal.daysBetween('2026-01-01', date));
      S.createOrder({ user, company, size, s, date, menuType: p.menuType, ...pick, extras: {}, plan: p.plan, subscriptionId: subId, isChefPick: true });
    }
    const charge = S.chargeUser(user.id, unit.employee * k, `Suscripción ${s.plans[p.plan].label.toLowerCase()} · ${k} menús (${r.from} → ${r.to})`, body.card, n);
    return { ok: true, id: subId, meals: k, charged: charge };
  });
});

route('GET', '/api/subscriptions/mine', 'member', ({ user }) => {
  const s = getSettings();
  const n = S.clock(s);
  const subs = db.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(user.id);
  return {
    subscriptions: subs.map(x => {
      const o = db.prepare("SELECT COUNT(*) total, SUM(status = 'cancelado') cancelled, SUM(status = 'entregado') delivered, SUM(status = 'confirmado' AND chef_pick = 1) chef FROM orders WHERE subscription_id = ?").get(x.id);
      return { ...x, active: x.status === 'activa' && x.end_date >= n.date, stats: o };
    }),
  };
});

route('POST', '/api/subscriptions/:id/cancel', 'member', ({ user, params }) => {
  const s = getSettings();
  const n = S.clock(s);
  const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ? AND user_id = ?').get(int(params.id), user.id);
  if (!sub || sub.status !== 'activa') fail(404, 'Suscripción no encontrada.');
  let refunded = 0, cancelled = 0;
  tx(() => {
    for (const o of db.prepare("SELECT * FROM orders WHERE subscription_id = ? AND status = 'confirmado'").all(sub.id)) {
      if (!cal.isOpen(o.date, s, n)) continue;
      db.prepare("UPDATE orders SET status = 'cancelado', updated_at = ? WHERE id = ?").run(S.nowIso(), o.id);
      refunded += o.employee_cents; cancelled++;
    }
    S.refundToBalance(user.id, refunded, `Cancelación suscripción (${cancelled} menús)`);
    db.prepare("UPDATE subscriptions SET status = 'cancelada' WHERE id = ?").run(sub.id);
  });
  return { ok: true, refunded, cancelled };
});

// =====================================================================
// RESPONSABLE DE EMPRESA
// =====================================================================
route('GET', '/api/company/overview', 'company_admin', ({ user }) => {
  const s = getSettings();
  const n = S.clock(s);
  const c = S.getCompany(user.company_id);
  const size = S.companySize(c.id);
  const t = tierFor(size, s.tiers);
  const month = n.date.slice(0, 7);
  const m = db.prepare("SELECT COUNT(*) meals, COALESCE(SUM(company_cents),0) company_cents, COALESCE(SUM(employee_cents),0) employee_cents, COUNT(DISTINCT user_id) people FROM orders WHERE company_id = ? AND status != 'cancelado' AND substr(date,1,7) = ?").get(c.id, month);
  const today = cal.nextOpenDay(s, n) && cal.isServiceDay(n.date, s) ? n.date : null;
  const todayCount = today ? db.prepare("SELECT COUNT(*) n FROM orders WHERE company_id = ? AND date = ? AND status != 'cancelado'").get(c.id, today).n : 0;
  const prices = { completo: priceMeal({ company: c, size, s, plan: 'dia', menuType: 'completo', extras: {} }), ligero: priceMeal({ company: c, size, s, plan: 'dia', menuType: 'ligero', extras: {} }) };
  return {
    company: c, size, now: n,
    tier: { id: t.id, name: t.name, completo: t.completo, ligero: t.ligero, next: t.next ? { name: t.next.name, min: t.next.min, missing: t.next.min - size, completo: t.next.completo } : null },
    month: { period: month, ...m, accrued: S.computeInvoice(c.id, month, s) },
    today: { date: n.date, service: cal.isServiceDay(n.date, s), meals: todayCount, open: cal.isOpen(n.date, s, n) },
    prices,
  };
});

route('PUT', '/api/company/settings', 'company_admin', ({ user, body }) => {
  const c = S.getCompany(user.company_id);
  const mode = ['company', 'employee', 'split'].includes(body.billing_mode) ? body.billing_mode : c.billing_mode;
  const subsidy = Math.max(0, Math.min(2000, int(body.subsidy_cents ?? c.subsidy_cents)));
  if (mode === 'split' && subsidy <= 0) fail(400, 'Indica cuánto subvenciona la empresa por menú.');
  db.prepare('UPDATE companies SET billing_mode = ?, subsidy_cents = ?, cover_extras = ?, delivery_notes = ?, building = ?, phone = ?, email_domain = ? WHERE id = ?').run(
    mode, subsidy, body.cover_extras ? 1 : 0, str(body.delivery_notes ?? c.delivery_notes, 300), str(body.building ?? c.building, 120),
    str(body.phone ?? c.phone, 30), str(body.email_domain ?? c.email_domain ?? '', 80).toLowerCase().replace(/^@/, '') || null, c.id);
  return { ok: true, note: 'Los cambios de facturación se aplican a los pedidos nuevos.' };
});

route('GET', '/api/company/employees', 'company_admin', ({ user }) => {
  const s = getSettings();
  const month = S.clock(s).date.slice(0, 7);
  const rows = db.prepare(`SELECT u.id, u.name, u.email, u.role, u.diet, u.allergies, u.active, u.created_at,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.status != 'cancelado' AND substr(o.date,1,7) = ?) meals_month,
      (SELECT COUNT(*) FROM subscriptions x WHERE x.user_id = u.id AND x.status = 'activa' AND x.end_date >= date('now')) subs
    FROM users u WHERE u.company_id = ? ORDER BY u.active DESC, u.role, u.name`).all(month, user.company_id);
  const c = S.getCompany(user.company_id);
  return { employees: rows, join_code: c.join_code, email_domain: c.email_domain };
});

route('POST', '/api/company/employees', 'company_admin', ({ user, body }) => {
  const c = S.getCompany(user.company_id);
  const name = str(body.name, 120), email = str(body.email, 160).toLowerCase();
  if (name.length < 2) fail(400, 'Indica el nombre.');
  if (!emailOk(email)) fail(400, 'Email no válido.');
  if (c.email_domain && !email.endsWith('@' + c.email_domain)) fail(400, `El email debe ser @${c.email_domain}.`);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'Ya existe un usuario con ese email.');
  const temp = 'fb-' + S.randomCode(6).toLowerCase();
  const role = body.role === 'company_admin' ? 'company_admin' : 'employee';
  db.prepare('INSERT INTO users(email, pass, name, role, company_id, created_at) VALUES (?,?,?,?,?,?)').run(email, S.hashPassword(temp), name, role, c.id, S.nowIso());
  return { ok: true, temp_password: temp };
});

route('POST', '/api/company/employees/:id/toggle', 'company_admin', ({ user, params }) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ? AND company_id = ?').get(int(params.id), user.company_id);
  if (!u) fail(404, 'Persona no encontrada.');
  if (u.id === user.id) fail(400, 'No puedes desactivarte a ti mismo.');
  db.prepare('UPDATE users SET active = ? WHERE id = ?').run(u.active ? 0 : 1, u.id);
  return { ok: true };
});

route('POST', '/api/company/join-code', 'company_admin', ({ user }) => {
  let code; do { code = S.randomCode(); } while (db.prepare('SELECT 1 FROM companies WHERE join_code = ?').get(code));
  db.prepare('UPDATE companies SET join_code = ? WHERE id = ?').run(code, user.company_id);
  return { join_code: code };
});

route('GET', '/api/company/orders', 'company_admin', ({ user, query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const date = cal.isDate(query.date) ? query.date : n.date;
  const rows = db.prepare(`SELECT o.*, u.name user_name FROM orders o JOIN users u ON u.id = o.user_id
    WHERE o.company_id = ? AND o.date = ? AND o.status != 'cancelado' ORDER BY u.name`).all(user.company_id, date);
  const month = date.slice(0, 7);
  const days = db.prepare(`SELECT date, COUNT(*) meals, SUM(company_cents) company_cents, SUM(employee_cents) employee_cents FROM orders
    WHERE company_id = ? AND status != 'cancelado' AND substr(date,1,7) = ? GROUP BY date ORDER BY date`).all(user.company_id, month);
  return { date, open: cal.isOpen(date, s, n), cutoff: cal.cutoffFor(date, s), orders: rows.map(o => ({ ...S.orderView(o), user_name: o.user_name })), days };
});

route('GET', '/api/company/invoices', 'company_admin', ({ user }) => {
  const s = getSettings();
  const n = S.clock(s);
  return {
    invoices: db.prepare('SELECT * FROM invoices WHERE company_id = ? ORDER BY period DESC').all(user.company_id),
    current: S.computeInvoice(user.company_id, n.date.slice(0, 7), s),
  };
});

function invoiceDetail(id, companyId) {
  const inv = companyId
    ? db.prepare('SELECT * FROM invoices WHERE id = ? AND company_id = ?').get(id, companyId)
    : db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
  if (!inv) fail(404, 'Factura no encontrada.');
  const s = getSettings();
  return { invoice: inv, company: S.getCompany(inv.company_id), detail: S.computeInvoice(inv.company_id, inv.period, s), vat: s.vat };
}
route('GET', '/api/company/invoices/:id', 'company_admin', ({ user, params }) => invoiceDetail(int(params.id), user.company_id));

// =====================================================================
// COCINA (administración)
// =====================================================================
route('GET', '/api/admin/overview', 'admin', ({ query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const date = cal.isDate(query.date) ? query.date : n.date;
  const month = date.slice(0, 7);
  const k = {
    companies: db.prepare("SELECT COUNT(*) n FROM companies WHERE status = 'aprobada'").get().n,
    pending: db.prepare("SELECT COUNT(*) n FROM companies WHERE status = 'pendiente'").get().n,
    people: db.prepare("SELECT COUNT(*) n FROM users u JOIN companies c ON c.id = u.company_id WHERE u.active = 1 AND c.status = 'aprobada'").get().n,
    month: db.prepare("SELECT COUNT(*) meals, COALESCE(SUM(total_cents),0) revenue FROM orders WHERE status != 'cancelado' AND substr(date,1,7) = ?").get(month),
    subs: db.prepare("SELECT COUNT(*) n FROM subscriptions WHERE status = 'activa' AND end_date >= ?").get(n.date).n,
  };
  const orders = db.prepare("SELECT * FROM orders WHERE date = ? AND status != 'cancelado'").all(date);
  const menu = S.getMenu(date, s);
  const count = id => orders.filter(o => o.starter_id === id || o.main_id === id || o.dessert_id === id).length;
  const extras = {};
  for (const o of orders) for (const [key, q] of Object.entries(JSON.parse(o.extras))) extras[key] = (extras[key] || 0) + q;
  const byCompany = db.prepare(`SELECT c.id, c.name, COUNT(o.id) meals FROM orders o JOIN companies c ON c.id = o.company_id
    WHERE o.date = ? AND o.status != 'cancelado' GROUP BY c.id ORDER BY c.route_order, c.name`).all(date);
  const diets = db.prepare("SELECT u.diet, COUNT(*) n FROM orders o JOIN users u ON u.id = o.user_id WHERE o.date = ? AND o.status != 'cancelado' GROUP BY u.diet").all(date);
  return {
    now: n, date, kpis: k,
    service: cal.isServiceDay(date, s), open: cal.isOpen(date, s, n), cutoff: cal.isServiceDay(date, s) ? cal.cutoffFor(date, s) : null,
    production: menu ? {
      total: orders.length,
      completo: orders.filter(o => o.menu_type === 'completo').length,
      ligero: orders.filter(o => o.menu_type === 'ligero').length,
      chef_picks: orders.filter(o => o.chef_pick).length,
      starters: menu.starters.map(d => ({ ...d, count: count(d.id) })),
      mains: menu.mains.map(d => ({ ...d, count: count(d.id) })),
      desserts: menu.desserts.map(d => ({ ...d, count: count(d.id) })),
      extras, by_company: byCompany, diets,
    } : null,
  };
});

route('GET', '/api/admin/route', 'admin', ({ query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const date = cal.isDate(query.date) ? query.date : n.date;
  const companies = db.prepare(`SELECT c.*, COUNT(o.id) meals FROM companies c JOIN orders o ON o.company_id = c.id
    WHERE o.date = ? AND o.status != 'cancelado' GROUP BY c.id ORDER BY c.route_order, c.name`).all(date);
  const stops = companies.map(c => {
    const orders = db.prepare(`SELECT o.*, u.name user_name, u.diet, u.allergies FROM orders o JOIN users u ON u.id = o.user_id
      WHERE o.company_id = ? AND o.date = ? AND o.status != 'cancelado' ORDER BY u.name`).all(c.id, date);
    const d = db.prepare('SELECT delivered_at FROM deliveries WHERE company_id = ? AND date = ?').get(c.id, date);
    return {
      company: { id: c.id, name: c.name, street: c.street, street_number: c.street_number, building: c.building, phone: c.phone, delivery_notes: c.delivery_notes, route_order: c.route_order },
      meals: c.meals, delivered_at: d ? d.delivered_at : null,
      below_min: c.meals < s.min_meals_route,
      orders: orders.map(o => ({ ...S.orderView(o), user_name: o.user_name, diet: o.diet, allergies: o.allergies })),
    };
  });
  return { date, now: n, departure: s.route_departure, window: s.delivery_window, open: cal.isOpen(date, s, n), stops };
});

route('POST', '/api/admin/route/delivered', 'admin', ({ body }) => {
  if (!cal.isDate(body.date)) fail(400, 'Fecha no válida.');
  const cid = int(body.company_id);
  tx(() => {
    if (body.delivered) {
      db.prepare('INSERT OR REPLACE INTO deliveries(company_id, date, delivered_at) VALUES (?,?,?)').run(cid, body.date, S.nowIso());
      db.prepare("UPDATE orders SET status = 'entregado', updated_at = ? WHERE company_id = ? AND date = ? AND status = 'confirmado'").run(S.nowIso(), cid, body.date);
    } else {
      db.prepare('DELETE FROM deliveries WHERE company_id = ? AND date = ?').run(cid, body.date);
      db.prepare("UPDATE orders SET status = 'confirmado', updated_at = ? WHERE company_id = ? AND date = ? AND status = 'entregado'").run(S.nowIso(), cid, body.date);
    }
  });
  return { ok: true };
});

route('GET', '/api/admin/companies', 'admin', () => {
  const s = getSettings();
  const month = S.clock(s).date.slice(0, 7);
  const rows = db.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM users u WHERE u.company_id = c.id AND u.active = 1) size,
      (SELECT name || ' · ' || email FROM users u WHERE u.company_id = c.id AND u.role = 'company_admin' ORDER BY id LIMIT 1) admin,
      (SELECT COUNT(*) FROM orders o WHERE o.company_id = c.id AND o.status != 'cancelado' AND substr(o.date,1,7) = ?) meals_month
    FROM companies c ORDER BY CASE c.status WHEN 'pendiente' THEN 0 WHEN 'aprobada' THEN 1 ELSE 2 END, c.route_order, c.name`).all(month);
  return { companies: rows.map(c => ({ ...c, tier: tierFor(c.size, s.tiers).name })) };
});

route('POST', '/api/admin/companies/:id', 'admin', ({ params, body }) => {
  const c = S.getCompany(int(params.id));
  if (!c) fail(404, 'Empresa no encontrada.');
  const status = ['pendiente', 'aprobada', 'rechazada'].includes(body.status) ? body.status : c.status;
  const order = body.route_order !== undefined ? int(body.route_order) : c.route_order;
  db.prepare('UPDATE companies SET status = ?, route_order = ? WHERE id = ?').run(status, order, c.id);
  return { ok: true };
});

route('GET', '/api/admin/dishes', 'admin', () => ({ dishes: db.prepare('SELECT * FROM dishes ORDER BY category, diet, name').all().map(S.parseDish) }));

function dishFromBody(body) {
  const d = {
    name: str(body.name, 120), description: str(body.description, 300),
    category: ['entrante', 'principal', 'postre'].includes(body.category) ? body.category : null,
    diet: ['carne', 'pescado', 'vegetariano', 'vegano'].includes(body.diet) ? body.diet : null,
    allergens: (Array.isArray(body.allergens) ? body.allergens : String(body.allergens || '').split(',')).map(x => str(x, 30).toLowerCase()).filter(Boolean).join(','),
    tags: (Array.isArray(body.tags) ? body.tags : String(body.tags || '').split(',')).map(x => str(x, 30).toLowerCase()).filter(Boolean).join(','),
    kcal: int(body.kcal) || null, active: body.active === false ? 0 : 1,
  };
  if (d.name.length < 2 || !d.category || !d.diet) fail(400, 'Faltan datos del plato (nombre, categoría y dieta).');
  return d;
}
route('POST', '/api/admin/dishes', 'admin', ({ body }) => {
  const d = dishFromBody(body);
  const r = db.prepare('INSERT INTO dishes(name, description, category, diet, allergens, tags, kcal, active) VALUES (?,?,?,?,?,?,?,?)').run(d.name, d.description, d.category, d.diet, d.allergens, d.tags, d.kcal, d.active);
  return { id: Number(r.lastInsertRowid) };
});
route('PUT', '/api/admin/dishes/:id', 'admin', ({ params, body }) => {
  const d = dishFromBody(body);
  db.prepare('UPDATE dishes SET name = ?, description = ?, category = ?, diet = ?, allergens = ?, tags = ?, kcal = ?, active = ? WHERE id = ?').run(d.name, d.description, d.category, d.diet, d.allergens, d.tags, d.kcal, d.active, int(params.id));
  return { ok: true };
});

route('GET', '/api/admin/menu', 'admin', ({ query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const start = cal.isDate(query.start) ? cal.mondayOf(query.start) : cal.mondayOf(cal.weekday(n.date) > 5 ? cal.addDays(n.date, 3) : n.date);
  const days = [];
  for (let i = 0; i < 5; i++) {
    const date = cal.addDays(start, i);
    const menu = S.getMenu(date, s);
    const orders = db.prepare("SELECT COUNT(*) n FROM orders WHERE date = ? AND status != 'cancelado'").get(date).n;
    days.push({ date, service: !!menu, menu, orders });
  }
  return { start, days };
});

route('PUT', '/api/admin/menu/:date', 'admin', ({ params, body }) => {
  const date = params.date;
  if (!cal.isDate(date)) fail(400, 'Fecha no válida.');
  const ids = [...new Set((body.dish_ids || []).map(Number))];
  const dishes = ids.map(id => db.prepare('SELECT * FROM dishes WHERE id = ?').get(id)).filter(Boolean);
  for (const cat of ['principal', 'postre']) if (!dishes.some(d => d.category === cat)) fail(400, `El menú necesita al menos un ${cat}.`);
  if (!dishes.some(d => d.category === 'entrante')) fail(400, 'El menú necesita al menos un entrante.');
  const used = db.prepare("SELECT DISTINCT starter_id a, main_id b, dessert_id c FROM orders WHERE date = ? AND status != 'cancelado'").all(date);
  const usedIds = new Set(used.flatMap(u => [u.a, u.b, u.c]).filter(Boolean));
  const missing = [...usedIds].filter(id => !ids.includes(id));
  if (missing.length) fail(409, 'No puedes quitar platos que ya tienen pedidos ese día.');
  tx(() => {
    db.prepare('DELETE FROM menu_days WHERE date = ?').run(date);
    const ins = db.prepare('INSERT INTO menu_days(date, dish_id) VALUES (?,?)');
    for (const d of dishes) ins.run(date, d.id);
  });
  return { ok: true };
});

route('GET', '/api/admin/invoices', 'admin', ({ query }) => {
  const s = getSettings();
  const n = S.clock(s);
  const period = /^\d{4}-\d{2}$/.test(query.period || '') ? query.period : cal.addDays(n.date.slice(0, 7) + '-01', -1).slice(0, 7);
  const rows = db.prepare('SELECT i.*, c.name company_name FROM invoices i JOIN companies c ON c.id = i.company_id ORDER BY i.period DESC, c.name').all();
  const pendingCompanies = db.prepare(`SELECT c.id, c.name FROM companies c WHERE c.status = 'aprobada'
    AND EXISTS (SELECT 1 FROM orders o WHERE o.company_id = c.id AND o.status != 'cancelado' AND substr(o.date,1,7) = ?)
    AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.company_id = c.id AND i.period = ?)`).all(period, period)
    .map(c => ({ ...c, preview: S.computeInvoice(c.id, period, s) })).filter(c => c.preview.total_cents > 0);
  return { period, invoices: rows, pending: pendingCompanies, current_period: n.date.slice(0, 7) };
});

route('POST', '/api/admin/invoices/generate', 'admin', ({ body }) => {
  const s = getSettings();
  const period = String(body.period || '');
  if (!/^\d{4}-\d{2}$/.test(period)) fail(400, 'Periodo no válido.');
  let created = 0;
  tx(() => {
    const companies = db.prepare("SELECT id FROM companies WHERE status = 'aprobada'").all();
    for (const c of companies) {
      const inv = S.computeInvoice(c.id, period, s);
      if (!inv.meals || !inv.total_cents) continue; // si pagan las personas y no hay recargos, no hay factura
      const existing = db.prepare('SELECT * FROM invoices WHERE company_id = ? AND period = ?').get(c.id, period);
      if (existing && existing.status === 'pagada') continue;
      if (existing) {
        db.prepare('UPDATE invoices SET meals = ?, meals_cents = ?, delivery_fee_cents = ?, base_cents = ?, vat_cents = ?, total_cents = ? WHERE id = ?')
          .run(inv.meals, inv.meals_cents, inv.delivery_fee_cents, inv.base_cents, inv.vat_cents, inv.total_cents, existing.id);
      } else {
        db.prepare(`INSERT INTO invoices(company_id, period, number, meals, meals_cents, delivery_fee_cents, base_cents, vat_cents, total_cents, created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?)`).run(c.id, period, `FB-${period.replace('-', '')}-${String(c.id).padStart(4, '0')}`, inv.meals, inv.meals_cents, inv.delivery_fee_cents, inv.base_cents, inv.vat_cents, inv.total_cents, S.nowIso());
      }
      created++;
    }
  });
  return { ok: true, created };
});

route('POST', '/api/admin/invoices/:id/status', 'admin', ({ params, body }) => {
  const paid = !!body.paid;
  db.prepare('UPDATE invoices SET status = ?, paid_at = ? WHERE id = ?').run(paid ? 'pagada' : 'emitida', paid ? S.nowIso() : null, int(params.id));
  return { ok: true };
});
route('GET', '/api/admin/invoices/:id', 'admin', ({ params }) => invoiceDetail(int(params.id)));

route('GET', '/api/admin/settings', 'admin', () => {
  const s = getSettings();
  return { settings: s, now: S.clock(s), real_now: cal.now(0) };
});

route('PUT', '/api/admin/settings', 'admin', ({ body }) => {
  const s = getSettings();
  const timeOk = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if (body.cutoff_time !== undefined) { if (!timeOk(body.cutoff_time)) fail(400, 'Hora de cierre no válida.'); setSetting('cutoff_time', body.cutoff_time); }
  if (body.route_departure !== undefined) { if (!timeOk(body.route_departure)) fail(400, 'Hora de salida no válida.'); setSetting('route_departure', body.route_departure); }
  if (body.cutoff_mode !== undefined) setSetting('cutoff_mode', body.cutoff_mode === 'prev_day' ? 'prev_day' : 'same_day');
  if (body.delivery_window !== undefined) setSetting('delivery_window', str(body.delivery_window, 40));
  if (body.max_days_ahead !== undefined) setSetting('max_days_ahead', Math.max(1, Math.min(60, int(body.max_days_ahead))));
  if (body.min_meals_route !== undefined) setSetting('min_meals_route', Math.max(0, int(body.min_meals_route)));
  if (body.small_delivery_fee !== undefined) setSetting('small_delivery_fee', Math.max(0, int(body.small_delivery_fee)));
  if (Array.isArray(body.holidays)) setSetting('holidays', body.holidays.filter(cal.isDate).sort());
  if (Array.isArray(body.pta_streets)) setSetting('pta_streets', body.pta_streets.map(x => str(x, 120)).filter(Boolean));
  if (Array.isArray(body.tiers)) {
    const tiers = body.tiers.map((t, i) => ({ id: s.tiers[i] ? s.tiers[i].id : 'tier' + i, name: str(t.name, 30) || 'Tramo', min: Math.max(1, int(t.min)), completo: Math.max(0, int(t.completo)), ligero: Math.max(0, int(t.ligero)) }));
    if (!tiers.length) fail(400, 'Debe haber al menos un tramo.');
    tiers.sort((a, b) => a.min - b.min); tiers[0].min = 1;
    setSetting('tiers', tiers);
  }
  if (body.plans && typeof body.plans === 'object') {
    const plans = { ...s.plans };
    for (const k of Object.keys(plans)) if (body.plans[k]) {
      plans[k] = { ...plans[k], discount: Math.max(0, Math.min(50, int(body.plans[k].discount))), min_days: Math.max(1, Math.min(5, int(body.plans[k].min_days) || plans[k].min_days)) };
    }
    plans.dia.discount = 0;
    setSetting('plans', plans);
  }
  if (body.extras && typeof body.extras === 'object') {
    const extras = { ...s.extras };
    for (const k of Object.keys(extras)) if (body.extras[k]) extras[k] = { ...extras[k], price: Math.max(0, int(body.extras[k].price)) };
    setSetting('extras', extras);
  }
  return { ok: true };
});

route('POST', '/api/admin/clock', 'admin', ({ body }) => {
  if (!body.stamp) { setSetting('clock_offset_min', 0); return { ok: true }; }
  const m = String(body.stamp).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  if (!m) fail(400, 'Fecha y hora no válidas.');
  const real = cal.now(0);
  const toMin = (date, hh, mm) => cal.daysBetween('2026-01-01', date) * 1440 + hh * 60 + mm;
  const [rh, rm] = real.time.split(':').map(Number);
  const offset = toMin(m[1], +m[2], +m[3]) - toMin(real.date, rh, rm);
  setSetting('clock_offset_min', offset);
  return { ok: true, offset };
});

route('POST', '/api/admin/reset-defaults', 'admin', ({ body }) => {
  const keys = Array.isArray(body.keys) ? body.keys : [];
  for (const k of keys) if (k in DEFAULT_SETTINGS) db.prepare('DELETE FROM settings WHERE key = ?').run(k);
  return { ok: true };
});

// =====================================================================
// DISPATCH
// =====================================================================
function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function readBody(req) {
  if (process.env.VERCEL && 'body' in req) {
    try {
      const b = req.body;
      if (b == null || b === '') return Promise.resolve({});
      if (Buffer.isBuffer(b)) return Promise.resolve(b.length ? JSON.parse(b.toString('utf8')) : {});
      if (typeof b === 'string') return Promise.resolve(JSON.parse(b));
      return Promise.resolve(b);
    } catch { return Promise.reject(new S.ApiError(400, 'JSON no válido.')); }
  }
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 1e6) { reject(new S.ApiError(413, 'Petición demasiado grande.')); req.destroy(); } });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new S.ApiError(400, 'JSON no válido.')); }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  const send = (status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  try {
    const r = routes.find(x => x.method === req.method && x.re.test(url.pathname));
    if (!r) return send(404, { error: 'No encontrado.' });
    const m = url.pathname.match(r.re);
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const token = parseCookies(req.headers.cookie).fb_session;
    req.sessionToken = token;
    let user = null;
    const uid = sessionUserId(token);
    if (uid) user = db.prepare('SELECT * FROM users WHERE id = ? AND active = 1').get(uid) || null;
    if (r.auth) {
      if (!user) fail(401, 'Inicia sesión para continuar.');
      if (r.auth === 'admin' && user.role !== 'admin') fail(403, 'Solo para el equipo de cocina.');
      if (r.auth === 'company_admin' && user.role !== 'company_admin') fail(403, 'Solo para responsables de empresa.');
      if (r.auth === 'member' && !['employee', 'company_admin'].includes(user.role)) fail(403, 'Solo para personas de empresas cliente.');
    }
    const body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
    const query = Object.fromEntries(url.searchParams);
    const out = await r.fn({ req, res, url, params, body, query, user });
    send(200, out ?? { ok: true });
  } catch (e) {
    if (e instanceof S.ApiError) return send(e.status, { error: e.message });
    console.error(e);
    send(500, { error: 'Error interno del servidor.' });
  }
}

module.exports = { handleApi };
