const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.FIAMBRERA_DB || path.join(__dirname, '..', 'data', 'fiambrera.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  cif TEXT NOT NULL UNIQUE,
  street TEXT NOT NULL,
  street_number TEXT,
  building TEXT,
  postal_code TEXT,
  phone TEXT,
  email_domain TEXT,
  declared_size INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendiente',        -- pendiente | aprobada | rechazada
  billing_mode TEXT NOT NULL DEFAULT 'company',    -- company | employee | split
  subsidy_cents INTEGER NOT NULL DEFAULT 0,
  cover_extras INTEGER NOT NULL DEFAULT 0,
  join_code TEXT UNIQUE,
  delivery_notes TEXT,
  route_order INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  pass TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,                              -- admin | company_admin | employee
  company_id INTEGER REFERENCES companies(id),
  diet TEXT NOT NULL DEFAULT 'omni',               -- omni | vegetariano | vegano
  allergies TEXT NOT NULL DEFAULT '',
  balance_cents INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,                          -- entrante | principal | postre
  diet TEXT NOT NULL,                              -- carne | pescado | vegetariano | vegano
  allergens TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  kcal INTEGER,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS menu_days (
  date TEXT NOT NULL,
  dish_id INTEGER NOT NULL REFERENCES dishes(id),
  PRIMARY KEY (date, dish_id)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  plan TEXT NOT NULL,                              -- semanal | mensual
  weekdays TEXT NOT NULL,
  menu_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'activa',           -- activa | cancelada
  meals INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  company_cents INTEGER NOT NULL,
  employee_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER NOT NULL REFERENCES companies(id),
  date TEXT NOT NULL,
  menu_type TEXT NOT NULL,
  starter_id INTEGER REFERENCES dishes(id),
  main_id INTEGER NOT NULL REFERENCES dishes(id),
  dessert_id INTEGER REFERENCES dishes(id),
  extras TEXT NOT NULL DEFAULT '{}',
  plan TEXT NOT NULL DEFAULT 'dia',
  subscription_id INTEGER REFERENCES subscriptions(id),
  tier TEXT NOT NULL,
  unit_cents INTEGER NOT NULL,
  extras_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL,
  company_cents INTEGER NOT NULL,
  employee_cents INTEGER NOT NULL,
  chef_pick INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'confirmado',       -- confirmado | entregado | cancelado
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS orders_one_per_day ON orders(user_id, date) WHERE status != 'cancelado';
CREATE INDEX IF NOT EXISTS orders_date ON orders(date);
CREATE INDEX IF NOT EXISTS orders_company ON orders(company_id, date);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount_cents INTEGER NOT NULL,                   -- positivo = cobro, negativo = devolución a saldo
  method TEXT NOT NULL,                            -- tarjeta | saldo | devolucion
  concept TEXT NOT NULL,
  card_last4 TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id),
  period TEXT NOT NULL,
  number TEXT NOT NULL,
  meals INTEGER NOT NULL,
  meals_cents INTEGER NOT NULL,
  delivery_fee_cents INTEGER NOT NULL,
  base_cents INTEGER NOT NULL,
  vat_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'emitida',          -- emitida | pagada
  created_at TEXT NOT NULL,
  paid_at TEXT,
  UNIQUE (company_id, period)
);

CREATE TABLE IF NOT EXISTS deliveries (
  company_id INTEGER NOT NULL REFERENCES companies(id),
  date TEXT NOT NULL,
  delivered_at TEXT NOT NULL,
  PRIMARY KEY (company_id, date)
);
`);

const DEFAULT_SETTINGS = {
  cutoff_time: '12:00',
  cutoff_mode: 'same_day',            // same_day | prev_day
  route_departure: '12:40',
  delivery_window: '13:15 – 14:30',
  max_days_ahead: 21,
  min_meals_route: 3,
  small_delivery_fee: 350,
  vat: 10,
  pta_postal_code: '29590',
  pta_streets: [
    'Av. Juan López de Peñalver', 'C/ Severo Ochoa', 'C/ Marie Curie', 'C/ Charles Darwin',
    'C/ Louis Pasteur', 'C/ Isaac Newton', 'C/ Graham Bell', 'C/ Albert Einstein',
    'C/ Thomas Alva Edison', 'C/ Ada Lovelace',
  ],
  holidays: [
    '2026-12-08', '2026-12-25', '2027-01-01', '2027-01-06', '2027-03-25', '2027-03-26',
    '2027-05-01', '2027-08-19', '2027-09-08', '2027-10-12', '2027-11-01', '2027-12-06',
    '2027-12-08', '2027-12-25',
  ],
  tiers: [
    { id: 'starter', name: 'Starter', min: 1, completo: 895, ligero: 745 },
    { id: 'team', name: 'Team', min: 15, completo: 795, ligero: 660 },
    { id: 'scale', name: 'Scale', min: 50, completo: 725, ligero: 595 },
    { id: 'campus', name: 'Campus', min: 150, completo: 660, ligero: 540 },
  ],
  plans: {
    dia: { label: 'Por día', discount: 0, min_days: 1 },
    semanal: { label: 'Semanal', discount: 6, min_days: 3 },
    mensual: { label: 'Mensual', discount: 12, min_days: 3 },
  },
  extras: {
    bebida: { label: 'Bebida (agua, refresco o kombucha)', price: 120 },
    pan: { label: 'Pan de masa madre', price: 60 },
    fruta: { label: 'Pieza de fruta extra', price: 90 },
    postre_extra: { label: 'Postre extra', price: 220 },
  },
  clock_offset_min: 0,
};

const getSettingStmt = db.prepare('SELECT key, value FROM settings');
const setSettingStmt = db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

function getSettings() {
  const s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  for (const row of getSettingStmt.all()) s[row.key] = JSON.parse(row.value);
  return s;
}
function setSetting(key, value) { setSettingStmt.run(key, JSON.stringify(value)); }

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, DB_PATH, getSettings, setSetting, tx, DEFAULT_SETTINGS };
