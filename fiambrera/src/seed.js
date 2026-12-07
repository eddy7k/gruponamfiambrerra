// Datos de demostración. Se cargan solo la primera vez (base de datos vacía).
const { db, getSettings, tx } = require('./db');
const cal = require('./calendar');
const S = require('./services');
const { DISHES, FIRST, LAST } = require('./data');

let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pickOne = arr => arr[Math.floor(rnd() * arr.length)];
const slug = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

function seedAll() {
  const s = getSettings();
  const n = S.clock(s);
  const ts = S.nowIso();
  const demoPass = S.hashPassword('demo1234');

  tx(() => {
    const insDish = db.prepare('INSERT INTO dishes(name, description, category, diet, allergens, tags, kcal) VALUES (?,?,?,?,?,?,?)');
    for (const d of DISHES) insDish.run(...d);

    const insUser = db.prepare('INSERT INTO users(email, pass, name, role, company_id, diet, allergies, balance_cents, created_at) VALUES (?,?,?,?,?,?,?,?,?)');
    insUser.run('admin@fiambrera.local', S.hashPassword('admin1234'), 'Cocina Fiambrera', 'admin', null, 'omni', '', 0, ts);

    const insCompany = db.prepare(`INSERT INTO companies(name, cif, street, street_number, building, postal_code, phone, email_domain, declared_size,
      status, billing_mode, subsidy_cents, cover_extras, join_code, delivery_notes, route_order, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

    const companies = [
      { name: 'Orbital Sistemas S.L.', cif: 'B93481726', street: 'C/ Severo Ochoa', num: '27', building: 'Edif. Nimbo, planta 2', domain: 'orbital.demo', size: 40, status: 'aprobada', billing: 'company', subsidy: 0, cover: 0, code: 'ORB7K2', notes: 'Dejar en recepción, preguntar por Raquel.', order: 10, people: 32, admin: ['Raquel Ortega', 'rrhh'], named: [['Lucía Moreno', 'lucia', 'omni', ''], ['Hugo Serrano', 'hugo', 'vegetariano', 'lactosa']] },
      { name: 'Verdial Software S.L.', cif: 'B29573014', street: 'C/ Marie Curie', num: '10', building: 'Edif. Alfa, bajo B', domain: 'verdial.demo', size: 20, status: 'aprobada', billing: 'employee', subsidy: 0, cover: 0, code: 'VRD4P9', notes: 'Entrada por la puerta lateral del parking.', order: 20, people: 18, admin: ['Marta Delgado', 'marta'], named: [['Diego Castro', 'diego', 'vegano', '']] },
      { name: 'Brisa Data Analytics S.L.', cif: 'B56219837', street: 'Av. Juan López de Peñalver', num: '21', building: 'Centro de Empresas, of. 14', domain: 'brisa.demo', size: 10, status: 'aprobada', billing: 'split', subsidy: 500, cover: 0, code: 'BRS3M8', notes: '', order: 30, people: 9, admin: ['Ana Ruiz', 'ana'], named: [['Pablo Gil', 'pablo', 'omni', 'marisco']] },
      { name: 'Kraken Robotics S.A.', cif: 'A93716240', street: 'C/ Charles Darwin', num: '5', building: 'Nave 3', domain: 'krakenrobotics.demo', size: 65, status: 'pendiente', billing: 'company', subsidy: 0, cover: 0, code: 'KRK6T1', notes: '', order: 40, people: 0, admin: ['Iván Medina', 'ivan'], named: [] },
    ];

    const userIdsByCompany = {};
    for (const c of companies) {
      const r = insCompany.run(c.name, c.cif, c.street, c.num, c.building, s.pta_postal_code, '952 00 00 00', c.domain, c.size,
        c.status, c.billing, c.subsidy, c.cover, c.code, c.notes, c.order, ts);
      const cid = Number(r.lastInsertRowid);
      c.id = cid;
      const ids = [];
      ids.push(Number(insUser.run(`${c.admin[1]}@${c.domain}`, demoPass, c.admin[0], 'company_admin', cid, 'omni', '', 0, ts).lastInsertRowid));
      for (const [name, user, diet, allergies] of c.named) {
        ids.push(Number(insUser.run(`${user}@${c.domain}`, demoPass, name, 'employee', cid, diet, allergies, user === 'pablo' ? 450 : 0, ts).lastInsertRowid));
      }
      const used = new Set();
      while (ids.length < c.people) {
        const f = pickOne(FIRST), l = pickOne(LAST);
        const email = `${slug(f)}.${slug(l)}@${c.domain}`;
        if (used.has(email)) continue;
        used.add(email);
        const diet = rnd() < 0.12 ? 'vegetariano' : rnd() < 0.06 ? 'vegano' : 'omni';
        try { ids.push(Number(insUser.run(email, demoPass, `${f} ${l}`, 'employee', cid, diet, '', 0, ts).lastInsertRowid)); } catch { /* email repetido */ }
      }
      userIdsByCompany[cid] = ids;
    }

    // Pedidos: histórico desde el día 1 del mes pasado hasta hoy + próximos días abiertos
    const first = cal.addDays(n.date.slice(0, 7) + '-01', -1).slice(0, 7) + '-01';
    const until = cal.addDays(n.date, 4);
    const getUser = db.prepare('SELECT * FROM users WHERE id = ?');
    const insDelivery = db.prepare('INSERT OR IGNORE INTO deliveries(company_id, date, delivered_at) VALUES (?,?,?)');
    for (let d = first; d <= until; d = cal.addDays(d, 1)) {
      if (!cal.isServiceDay(d, s)) continue;
      const past = d < n.date || (d === n.date && !cal.isOpen(d, s, n) && n.time >= s.delivery_window.slice(-5));
      const future = cal.isOpen(d, s, n);
      if (!past && !future && d > n.date) continue;
      const menu = S.getMenu(d, s);
      for (const c of companies.filter(x => x.status === 'aprobada')) {
        const company = S.getCompany(c.id);
        const size = S.companySize(c.id);
        const rate = future ? 0.45 : 0.7;
        let any = false;
        for (const uid of userIdsByCompany[c.id]) {
          if (rnd() > rate) continue;
          if (['lucia', 'hugo'].some(x => (getUser.get(uid).email || '').startsWith(x + '@')) && future) continue; // se los dejamos libres para probar
          const user = getUser.get(uid);
          const menuType = rnd() < 0.78 ? 'completo' : 'ligero';
          const pick = S.chefPick(menu, user, menuType, Math.floor(rnd() * 100));
          const extras = rnd() < 0.35 ? { bebida: 1 } : rnd() < 0.1 ? { pan: 1, postre_extra: 1 } : {};
          const o = S.createOrder({ user, company, size, s, date: d, menuType, ...pick, extras, status: past ? 'entregado' : 'confirmado', createdAt: `${cal.addDays(d, -1)}T09:30:00.000Z` });
          if (o.price.employee > 0) {
            db.prepare("INSERT INTO payments(user_id, amount_cents, method, concept, card_last4, created_at) VALUES (?,?,?,?,?,?)")
              .run(uid, o.price.employee, 'tarjeta', `Pedido ${d}`, '4242', `${cal.addDays(d, -1)}T09:30:00.000Z`);
          }
          any = true;
        }
        if (any && past) insDelivery.run(c.id, d, `${d}T12:20:00.000Z`);
      }
    }

    // Facturas del mes pasado
    const prev = first.slice(0, 7);
    for (const c of companies.filter(x => x.status === 'aprobada')) {
      const inv = S.computeInvoice(c.id, prev, s);
      if (!inv.meals || !inv.total_cents) continue;
      const paid = c.billing === 'company';
      db.prepare(`INSERT INTO invoices(company_id, period, number, meals, meals_cents, delivery_fee_cents, base_cents, vat_cents, total_cents, status, created_at, paid_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(c.id, prev, `FB-${prev.replace('-', '')}-${String(c.id).padStart(4, '0')}`, inv.meals, inv.meals_cents,
        inv.delivery_fee_cents, inv.base_cents, inv.vat_cents, inv.total_cents, paid ? 'pagada' : 'emitida', ts, paid ? ts : null);
    }
  });
}

module.exports = { seedAll };
