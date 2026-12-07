import { state, api, esc, go, LOGO, toast } from './core.js';
import * as pub from './public.js';
import * as member from './member.js';
import * as company from './company.js';
import * as kitchen from './kitchen.js';

// [ruta, página, quién puede verla]
const ROUTES = [
  ['/', pub.landing, 'public'],
  ['/login', pub.login, 'public'],
  ['/alta', pub.signupCompany, 'public'],
  ['/unirse', pub.join, 'public'],
  ['/unirse/:code', pub.join, 'public'],

  ['/pedir', member.orderPage, 'member'],
  ['/pedidos', member.myOrders, 'member'],
  ['/suscripcion', member.subscription, 'member'],
  ['/cuenta', member.account, 'member'],

  ['/empresa', company.overview, 'company_admin'],
  ['/empresa/equipo', company.team, 'company_admin'],
  ['/empresa/pedidos', company.orders, 'company_admin'],
  ['/empresa/facturacion', company.billing, 'company_admin'],
  ['/empresa/factura/:id', company.invoice, 'company_admin'],

  ['/cocina', kitchen.production, 'admin'],
  ['/cocina/ruta', kitchen.routePage, 'admin'],
  ['/cocina/menu', kitchen.menuPage, 'admin'],
  ['/cocina/platos', kitchen.dishes, 'admin'],
  ['/cocina/empresas', kitchen.companies, 'admin'],
  ['/cocina/facturas', kitchen.invoices, 'admin'],
  ['/cocina/factura/:id', kitchen.invoice, 'admin'],
  ['/cocina/ajustes', kitchen.settings, 'admin'],
];

const NAV = {
  employee: [['/pedir', 'Pedir'], ['/pedidos', 'Mis pedidos'], ['/suscripcion', 'Suscripción'], ['/cuenta', 'Mi cuenta']],
  company_admin: [['/empresa', 'Panel'], ['/empresa/equipo', 'Equipo'], ['/empresa/pedidos', 'Pedidos del equipo'], ['/empresa/facturacion', 'Facturación'], ['/pedir', 'Pedir mi menú'], ['/suscripcion', 'Suscripción'], ['/cuenta', 'Mi cuenta']],
  admin: [['/cocina', 'Producción'], ['/cocina/ruta', 'Ruta'], ['/cocina/menu', 'Menú'], ['/cocina/platos', 'Platos'], ['/cocina/empresas', 'Empresas'], ['/cocina/facturas', 'Facturas'], ['/cocina/ajustes', 'Ajustes']],
};

export function homeFor(user) {
  if (!user) return '/';
  if (user.role === 'admin') return '/cocina';
  if (user.role === 'company_admin') return '/empresa';
  return '/pedir';
}

export async function refreshMe() {
  try { state.me = await api('/api/me'); }
  catch { state.me = null; }
  return state.me;
}

function match(path) {
  for (const [pattern, page, access] of ROUTES) {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    const m = path.match(re);
    if (m) return { page, access, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}

function shell(path) {
  const { user, company: c, settings, now } = state.me;
  const links = NAV[user.role] || [];
  const active = links.map(l => l[0]).filter(l => path === l || path.startsWith(l + '/')).sort((a, b) => b.length - a.length)[0];
  return `
    ${settings.demo_clock ? `<div class="demo-banner">Reloj de demostración activo · la app cree que es ${esc(now.date)} a las ${esc(now.time)} · cámbialo en Cocina → Ajustes</div>` : ''}
    <header class="topbar">
      <div class="wrap">
        <a class="logo" href="#${homeFor(user)}">${LOGO}<span>fiambrera</span></a>
        <nav class="nav">${links.map(([href, label]) => `<a href="#${href}" class="${href === active ? 'on' : ''}">${label}</a>`).join('')}</nav>
        <div class="who">
          <div class="name"><b>${esc(user.name)}</b><small>${c ? esc(c.name) : 'Equipo de cocina'}</small></div>
          <button class="btn btn-ghost btn-sm" id="logout">Salir</button>
        </div>
      </div>
    </header>
    <main class="page"><div class="wrap" id="view"></div></main>`;
}

function pendingCompany() {
  const c = state.me.company;
  return `<div class="card" style="max-width:640px;margin:40px auto;text-align:center">
    <span class="chip warn">Pendiente de aprobación</span>
    <h2 style="margin-top:14px">Estamos revisando ${esc(c.name)}</h2>
    <p class="muted">Comprobamos que la empresa está en el Parque Tecnológico de Andalucía y que podemos incluirla en la ruta de reparto. Normalmente lo hacemos en menos de 24 horas laborables.</p>
    <p class="muted">Cuando esté aprobada podrás invitar a tu equipo con un código y empezar a pedir.</p>
  </div>`;
}

let renderToken = 0;
async function render() {
  const token = ++renderToken;
  const path = (location.hash.slice(1) || '/').split('?')[0];
  const query = Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
  const route = match(path);
  const app = document.getElementById('app');
  if (!route) { go(homeFor(state.me?.user)); return; }

  if (route.access !== 'public') {
    if (!state.me) await refreshMe();
    if (!state.me) { go('/login'); return; }
    const role = state.me.user.role;
    const ok = route.access === role || (route.access === 'member' && ['employee', 'company_admin'].includes(role));
    if (!ok) { go(homeFor(state.me.user)); return; }
  }

  try {
    if (route.access === 'public') {
      const out = await route.page({ params: route.params, query });
      if (token !== renderToken) return;
      app.innerHTML = out.html;
      out.mount?.(app);
    } else {
      app.innerHTML = shell(path);
      document.getElementById('logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); state.me = null; go('/'); };
      const view = document.getElementById('view');
      if (state.me.company && state.me.company.status !== 'aprobada') { view.innerHTML = pendingCompany(); return; }
      view.innerHTML = '<div class="empty">Cargando…</div>';
      const out = await route.page({ params: route.params, query, rerender: render });
      if (token !== renderToken) return;
      view.innerHTML = out.html;
      out.mount?.(view);
    }
    if (!location.hash.includes('#sec-')) window.scrollTo({ top: 0 });
  } catch (e) {
    if (e.status === 401) { state.me = null; go('/login'); return; }
    console.error(e);
    (document.getElementById('view') || app).innerHTML = `<div class="card empty"><b>No se ha podido cargar</b>${esc(e.message)}</div>`;
    toast(e.message, 'err');
  }
}

window.addEventListener('hashchange', render);
refreshMe().then(render);
export { render };
