import { state, api, esc, money, go, $, $$, toast, modal, confirmBox, formData, withBusy, fmtDay, fmtLong, fmtShort, fmtMonth, fmtDateTime,
  addDays, mondayOf, weekday, DIETS, ALLERGENS, dietBadge, dot, allergenTags, minutesUntil, fmtRemaining, BILLING, USER_DIETS } from './core.js';
import { refreshMe } from './app.js';
import { invoiceView } from './company.js';

function dateNav(base, date, extra = '') {
  return `<div class="row no-print">${extra}<button class="btn btn-ghost btn-sm" data-date="${addDays(date, -1)}">←</button>
    <input type="date" value="${date}" class="date-input" style="width:auto"><button class="btn btn-ghost btn-sm" data-date="${addDays(date, 1)}">→</button></div>`;
}
function bindDateNav(root, base) {
  $$('[data-date]', root).forEach(b => b.onclick = () => go(`${base}?fecha=${b.dataset.date}`));
  const i = $('.date-input', root); if (i) i.onchange = () => go(`${base}?fecha=${i.value}`);
}

// =====================================================================
export async function production({ query }) {
  const d = await api('/api/admin/overview' + (query.fecha ? `?date=${query.fecha}` : ''));
  const s = state.me.settings;
  const p = d.production;
  const statusChip = !d.service ? '<span class="chip outline">Sin servicio</span>'
    : d.open ? `<span class="chip ok">Pedidos abiertos · cierran ${d.cutoff.date !== d.date ? fmtShort(d.cutoff.date) + ' ' : ''}${d.cutoff.time} (${fmtRemaining(minutesUntil(d.now, d.cutoff))})</span>`
    : '<span class="chip ink">Pedidos cerrados · cifras definitivas</span>';
  const block = (title, list) => `<div class="card"><h3>${title}</h3>${list.map(x => `<div class="prod-row"><div>${dietBadge(x.diet)}<div style="font-weight:700;margin-top:2px">${esc(x.name)}</div><div class="row" style="gap:4px;margin-top:4px">${allergenTags(x.allergens)}</div></div><span class="count-big">${x.count}</span></div>`).join('')}</div>`;
  const html = `
    <div class="page-head"><div><span class="eyebrow">Hoja de producción</span><h1>${fmtLong(d.date)}</h1><p>${statusChip}</p></div>
      ${dateNav('/cocina', d.date, '<button class="btn btn-ghost btn-sm" onclick="print()">Imprimir</button>')}</div>
    <div class="grid g5 no-print" style="margin-bottom:16px">
      <div class="card tight"><div class="kpi"><span>Empresas activas</span><b>${d.kpis.companies}</b></div></div>
      <a class="card tight" href="#/cocina/empresas" style="text-decoration:none;${d.kpis.pending ? 'border-color:var(--tomato)' : ''}"><div class="kpi"><span>Altas pendientes</span><b style="${d.kpis.pending ? 'color:var(--tomato)' : ''}">${d.kpis.pending}</b></div></a>
      <div class="card tight"><div class="kpi"><span>Personas</span><b>${d.kpis.people}</b></div></div>
      <div class="card tight"><div class="kpi"><span>Suscripciones activas</span><b>${d.kpis.subs}</b></div></div>
      <div class="card tight"><div class="kpi"><span>Ventas ${fmtMonth(d.date.slice(0, 7))}</span><b>${money(d.kpis.month.revenue).replace(/,\d\d/, '')}</b><span>${d.kpis.month.meals} menús</span></div></div>
    </div>
    ${p ? `
    <div class="grid g4" style="margin-bottom:16px">
      <div class="card card-ink"><div class="kpi"><span>Menús a preparar</span><b style="font-size:3rem;color:var(--lime)">${p.total}</b><span>${p.completo} completos · ${p.ligero} ligeros</span></div></div>
      <div class="card"><div class="kpi"><span>Elección del chef</span><b>${p.chef_picks}</b><span>de suscripción sin elegir</span></div></div>
      <div class="card"><h3 style="font-size:1rem">Extras</h3>${Object.entries(s.extras).map(([k, e]) => `<div class="sum-line"><span>${esc(e.label.split(' (')[0])}</span><b>${p.extras[k] || 0}</b></div>`).join('')}</div>
      <div class="card"><h3 style="font-size:1rem">Dietas</h3>${p.diets.map(x => `<div class="sum-line"><span>${USER_DIETS[x.diet]}</span><b>${x.n}</b></div>`).join('') || '<span class="muted small">—</span>'}</div>
    </div>
    <div class="grid g3" style="align-items:start">${block('Entrantes', p.starters)}${block('Principales', p.mains)}${block('Postres', p.desserts)}</div>
    <div class="card" style="margin-top:16px"><div class="row between"><h3 style="margin:0">Por empresa</h3><a class="btn btn-ink btn-sm no-print" href="#/cocina/ruta?fecha=${d.date}">Ver ruta de reparto</a></div>
      ${p.by_company.length ? `<table class="t" style="margin-top:10px">${p.by_company.map(c => `<tr><td>${esc(c.name)}</td><td class="right"><b>${c.meals}</b> ${c.meals < s.min_meals_route ? '<span class="chip warn">bajo mínimo</span>' : ''}</td></tr>`).join('')}</table>` : '<p class="muted">Sin pedidos.</p>'}</div>`
    : '<div class="card empty"><b>No hay servicio este día</b>Fin de semana o festivo.</div>'}`;
  return { html, mount: root => bindDateNav(root, '/cocina') };
}

// =====================================================================
export async function routePage({ query, rerender }) {
  const d = await api('/api/admin/route' + (query.fecha ? `?date=${query.fecha}` : ''));
  const total = d.stops.reduce((a, x) => a + x.meals, 0);
  const s = state.me.settings;
  const html = `
    <div class="page-head"><div><span class="eyebrow">Ruta de reparto · Parque Tecnológico</span><h1>${fmtLong(d.date)}</h1>
      <p>Salida ${esc(d.departure)} · entrega ${esc(d.window)} · ${d.stops.length} paradas · ${total} menús ${d.open ? '<span class="chip warn">Aún se pueden recibir pedidos</span>' : ''}</p></div>
      ${dateNav('/cocina/ruta', d.date, '<button class="btn btn-ghost btn-sm" id="labels">Imprimir etiquetas</button>')}</div>
    <div class="stack no-print">
      ${d.stops.map((st, i) => `<div class="card stop ${st.delivered_at ? 'done' : ''}">
        <div class="num">${st.delivered_at ? '✓' : i + 1}</div>
        <div>
          <h3 style="margin:0">${esc(st.company.name)}</h3>
          <p class="muted" style="margin:2px 0 6px">${esc(st.company.street)} ${esc(st.company.street_number || '')} · ${esc(st.company.building || '')}${st.company.phone ? ` · ${esc(st.company.phone)}` : ''}</p>
          ${st.company.delivery_notes ? `<p class="small" style="margin:0 0 6px"><b>Nota:</b> ${esc(st.company.delivery_notes)}</p>` : ''}
          <details><summary class="small" style="cursor:pointer;font-weight:700">${st.meals} menús · ver personas</summary>
            <table class="t" style="margin-top:8px">${st.orders.map(o => `<tr><td><b>${esc(o.user_name)}</b>${o.allergies ? `<br><span class="chip bad">${esc(o.allergies.replaceAll(',', ', '))}</span>` : ''}</td>
              <td class="small">${[o.starter, o.main, o.dessert].filter(Boolean).map(esc).join(' · ')}${Object.keys(o.extras).length ? ` + ${Object.entries(o.extras).map(([k, q]) => `${q}× ${esc(s.extras[k]?.label.split(' (')[0] || k)}`).join(', ')}` : ''}</td></tr>`).join('')}</table>
          </details>
        </div>
        <div class="right stack" style="--x:0">
          <span class="count-big">${st.meals}</span>
          ${st.below_min ? `<span class="chip warn">bajo mínimo (+${money(s.small_delivery_fee)})</span>` : ''}
          ${st.delivered_at ? `<span class="small muted">Entregado ${fmtDateTime(st.delivered_at)}</span><button class="btn btn-ghost btn-sm" data-undo="${st.company.id}">Deshacer</button>`
            : `<button class="btn btn-lime btn-sm" data-deliver="${st.company.id}">Marcar entregado</button>`}
        </div>
      </div>`).join('') || '<div class="card empty"><b>No hay entregas este día</b></div>'}
    </div>
    <div class="print-only" id="print-labels"></div>`;
  return {
    html,
    mount(root) {
      bindDateNav(root, '/cocina/ruta');
      const set = async (cid, delivered) => {
        try { await api('/api/admin/route/delivered', { method: 'POST', body: { company_id: cid, date: d.date, delivered } }); rerender(); } catch (e) { toast(e.message, 'err'); }
      };
      $$('[data-deliver]', root).forEach(b => b.onclick = () => set(Number(b.dataset.deliver), true));
      $$('[data-undo]', root).forEach(b => b.onclick = () => set(Number(b.dataset.undo), false));
      $('#labels', root).onclick = () => {
        $('#print-labels', root).innerHTML = `<div class="labels">${d.stops.flatMap((st, i) => st.orders.map(o => `<div class="label">
          <div class="row between"><b>${esc(o.user_name)}</b><span>#${i + 1}</span></div>
          <div>${esc(st.company.name)} · ${esc(st.company.building || '')}</div>
          <div style="margin-top:6px">${[o.starter, o.main, o.dessert].filter(Boolean).map(esc).join('<br>')}</div>
          ${o.allergies ? `<div style="margin-top:6px"><b>ALERGIAS: ${esc(o.allergies)}</b></div>` : ''}
          <div class="small" style="margin-top:6px">${fmtShort(d.date)} · consumir hoy</div></div>`)).join('')}</div>`;
        print();
      };
    },
  };
}

// =====================================================================
export async function menuPage({ query, rerender }) {
  const [d, cat] = await Promise.all([api('/api/admin/menu' + (query.semana ? `?start=${query.semana}` : '')), api('/api/admin/dishes')]);
  const html = `
    <div class="page-head"><div><h1>Menú semanal</h1><p>Se genera automáticamente por rotación. Puedes ajustar cualquier día; no se pueden quitar platos que ya tengan pedidos.</p></div>
      <div class="week-nav"><button class="btn btn-ghost btn-sm" data-week="${addDays(d.start, -7)}">←</button><b>Semana del ${fmtShort(d.start)}</b><button class="btn btn-ghost btn-sm" data-week="${addDays(d.start, 7)}">→</button></div></div>
    <div class="days">${d.days.map(day => `<div class="day ${day.service ? '' : 'is-holiday'}" style="min-height:0">
      <div class="day-head"><b>${['','Lun','Mar','Mié','Jue','Vie'][weekday(day.date)]} ${Number(day.date.slice(8,10))}</b><span>${fmtShort(day.date)}</span></div>
      ${day.service ? `<span class="chip">${day.orders} pedidos</span>
        ${[['Entrantes', day.menu.starters], ['Principales', day.menu.mains], ['Postres', day.menu.desserts]].map(([t, l]) => `<div><span class="eyebrow">${t}</span><ul style="margin-top:4px">${l.map(x => `<li>${dot(x.diet)}<span>${esc(x.name)}</span></li>`).join('')}</ul></div>`).join('')}
        <div class="foot"><button class="btn btn-ghost btn-sm" data-edit="${day.date}">Editar día</button></div>` : '<span class="chip outline">Sin servicio</span>'}
    </div>`).join('')}</div>`;
  return {
    html,
    mount(root) {
      $$('[data-week]', root).forEach(b => b.onclick = () => go('/cocina/menu?semana=' + b.dataset.week));
      $$('[data-edit]', root).forEach(b => b.onclick = () => {
        const day = d.days.find(x => x.date === b.dataset.edit);
        const sel = new Set([...day.menu.starters, ...day.menu.mains, ...day.menu.desserts].map(x => x.id));
        const groups = [['entrante', 'Entrantes'], ['principal', 'Principales'], ['postre', 'Postres']];
        const m = modal({
          title: `Menú del ${fmtLong(day.date)}`,
          body: groups.map(([k, t]) => `<div class="pick-group"><h4>${t}</h4><div class="pick">${cat.dishes.filter(x => x.category === k && (x.active || sel.has(x.id))).map(x => `
            <label class="opt"><input type="checkbox" value="${x.id}" ${sel.has(x.id) ? 'checked' : ''}>${dietBadge(x.diet)}<span class="t">${esc(x.name)}</span></label>`).join('')}</div></div>`).join(''),
          foot: `<span class="muted small">Recomendado: 2 entrantes, 4 principales (uno de cada dieta), 2 postres.</span><div class="row"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-ink" id="save">Guardar</button></div>`,
        });
        $('#save', m.el).onclick = async () => {
          const ids = $$('input[type=checkbox]:checked', m.el).map(x => Number(x.value));
          try { await api('/api/admin/menu/' + day.date, { method: 'PUT', body: { dish_ids: ids } }); toast('Menú actualizado'); m.close(); rerender(); }
          catch (e) { toast(e.message, 'err'); }
        };
      });
    },
  };
}

// =====================================================================
export async function dishes({ rerender }) {
  const d = await api('/api/admin/dishes');
  const html = `
    <div class="page-head"><div><h1>Platos</h1><p>${d.dishes.filter(x => x.active).length} platos activos en el catálogo.</p></div><button class="btn btn-lime" id="new">Nuevo plato</button></div>
    <div class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Plato</th><th>Categoría</th><th>Dieta</th><th>Alérgenos</th><th class="right">kcal</th><th></th></tr></thead>
      <tbody>${d.dishes.map(x => `<tr class="${x.active ? '' : 'off'}"><td><b>${esc(x.name)}</b><br><span class="muted small">${esc(x.description)}</span></td>
        <td>${esc(x.category)}</td><td>${dietBadge(x.diet)}</td><td><div class="row" style="gap:4px">${allergenTags(x.allergens)}</div></td><td class="right">${x.kcal || ''}</td>
        <td class="right"><button class="btn btn-ghost btn-sm" data-edit="${x.id}">Editar</button></td></tr>`).join('')}</tbody></table></div></div>`;
  const form = x => modal({
    title: x ? 'Editar plato' : 'Nuevo plato',
    body: `<form class="stack" id="f">
      <label class="f"><span>Nombre</span><input name="name" value="${esc(x?.name || '')}" required></label>
      <label class="f"><span>Descripción</span><textarea name="description">${esc(x?.description || '')}</textarea></label>
      <div class="grid g3">
        <label class="f"><span>Categoría</span><select name="category">${['entrante', 'principal', 'postre'].map(c => `<option ${x?.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="f"><span>Dieta</span><select name="diet">${Object.keys(DIETS).map(c => `<option ${x?.diet === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="f"><span>kcal</span><input name="kcal" type="number" value="${x?.kcal || ''}"></label>
      </div>
      <div><span style="font-weight:600;font-size:.86rem">Alérgenos</span><div class="row" style="gap:8px;margin-top:8px">${ALLERGENS.map(a => `<label class="chip outline check" style="padding:6px 12px"><input type="checkbox" data-al="${a}" ${x?.allergens.includes(a) ? 'checked' : ''}> ${a}</label>`).join('')}</div></div>
      <label class="f"><span>Etiquetas (separadas por comas)</span><input name="tags" value="${esc(x?.tags.join(', ') || '')}" placeholder="sin gluten, picante"></label>
      <label class="check"><input type="checkbox" name="active" ${!x || x.active ? 'checked' : ''}> Activo (disponible para los menús)</label>
    </form>`,
    foot: `<span></span><div class="row"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-ink" id="save">Guardar</button></div>`,
  });
  return {
    html,
    mount(root) {
      const open = x => {
        const m = form(x);
        $('#save', m.el).onclick = async () => {
          const f = $('#f', m.el);
          const body = { ...formData(f), allergens: $$('[data-al]', f).filter(i => i.checked).map(i => i.dataset.al) };
          try { await api(x ? `/api/admin/dishes/${x.id}` : '/api/admin/dishes', { method: x ? 'PUT' : 'POST', body }); toast('Plato guardado'); m.close(); rerender(); }
          catch (e) { toast(e.message, 'err'); }
        };
      };
      $('#new', root).onclick = () => open(null);
      $$('[data-edit]', root).forEach(b => b.onclick = () => open(d.dishes.find(x => x.id === Number(b.dataset.edit))));
    },
  };
}

// =====================================================================
export async function companies({ rerender }) {
  const d = await api('/api/admin/companies');
  const pending = d.companies.filter(c => c.status === 'pendiente');
  const rest = d.companies.filter(c => c.status !== 'pendiente');
  const html = `
    <div class="page-head"><div><h1>Empresas</h1><p>Solo empresas del Parque Tecnológico. Revisa y aprueba las altas.</p></div></div>
    ${pending.length ? `<h3>Pendientes de aprobación</h3><div class="grid g2" style="margin-bottom:24px">${pending.map(c => `<div class="card" style="border-color:var(--tomato)">
      <div class="row between"><h3 style="margin:0">${esc(c.name)}</h3><span class="chip warn">Pendiente</span></div>
      <p class="muted" style="margin:6px 0">CIF ${esc(c.cif)} · ${esc(c.street)} ${esc(c.street_number || '')} · ${esc(c.building || '')} · CP ${esc(c.postal_code)}</p>
      <p class="small" style="margin:0 0 12px">Declara <b>${c.declared_size}</b> personas · contacto: ${esc(c.admin || '—')}${c.phone ? ` · ${esc(c.phone)}` : ''}</p>
      <div class="row"><button class="btn btn-lime btn-sm" data-status="aprobada" data-id="${c.id}">Aprobar</button><button class="btn btn-danger btn-sm" data-status="rechazada" data-id="${c.id}">Rechazar</button></div>
    </div>`).join('')}</div>` : ''}
    <div class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Orden ruta</th><th>Empresa</th><th>Personas</th><th>Tarifa</th><th>Pago</th><th class="right">Menús mes</th><th>Estado</th><th></th></tr></thead>
      <tbody>${rest.map(c => `<tr class="${c.status === 'rechazada' ? 'off' : ''}">
        <td><input type="number" value="${c.route_order}" data-order="${c.id}" style="width:74px;padding:6px 8px"></td>
        <td><b>${esc(c.name)}</b><br><span class="muted small">${esc(c.street)} ${esc(c.street_number || '')} · ${esc(c.building || '')}</span></td>
        <td>${c.size}</td><td><span class="chip">${esc(c.tier)}</span></td>
        <td class="small">${BILLING[c.billing_mode].short}${c.billing_mode === 'split' ? ` (${money(c.subsidy_cents)})` : ''}</td>
        <td class="right"><b>${c.meals_month}</b></td>
        <td>${c.status === 'aprobada' ? '<span class="chip ok">Activa</span>' : '<span class="chip bad">Rechazada</span>'}</td>
        <td class="right">${c.status === 'aprobada' ? `<button class="btn btn-ghost btn-sm" data-status="rechazada" data-id="${c.id}">Suspender</button>` : `<button class="btn btn-ghost btn-sm" data-status="aprobada" data-id="${c.id}">Activar</button>`}</td>
      </tr>`).join('')}</tbody></table></div>
      <p class="muted small" style="margin:12px 0 0">El orden de ruta define en qué orden aparecen las paradas del reparto (menor = antes).</p></div>`;
  return {
    html,
    mount(root) {
      $$('[data-status]', root).forEach(b => b.onclick = async () => {
        if (b.dataset.status === 'rechazada' && !await confirmBox('¿Seguro?', 'La empresa y su equipo no podrán hacer pedidos nuevos.', 'Sí, continuar', true)) return;
        try { await api('/api/admin/companies/' + b.dataset.id, { method: 'POST', body: { status: b.dataset.status } }); toast('Empresa actualizada'); rerender(); } catch (e) { toast(e.message, 'err'); }
      });
      $$('[data-order]', root).forEach(i => i.onchange = async () => {
        try { await api('/api/admin/companies/' + i.dataset.order, { method: 'POST', body: { route_order: Number(i.value) } }); toast('Orden de ruta guardado'); } catch (e) { toast(e.message, 'err'); }
      });
    },
  };
}

// =====================================================================
export async function invoices({ query, rerender }) {
  const d = await api('/api/admin/invoices' + (query.periodo ? `?period=${query.periodo}` : ''));
  const html = `
    <div class="page-head"><div><h1>Facturas</h1><p>Facturación mensual a empresas por la parte que pagan ellas (más recargos de reparto).</p></div>
      <div class="row"><input type="month" value="${d.period}" id="period" style="width:auto"><button class="btn btn-lime" id="gen">Generar facturas de ${fmtMonth(d.period)}</button></div></div>
    ${d.pending.length ? `<div class="card card-lime" style="margin-bottom:16px"><b>${d.pending.length} empresa(s) con consumo sin facturar en ${fmtMonth(d.period)}:</b> ${d.pending.map(c => `${esc(c.name)} (${money(c.preview.total_cents)})`).join(', ')}
      ${d.period === d.current_period ? '<br><span class="small">Es el mes en curso: puedes generar una factura provisional y se recalculará si vuelves a generarla.</span>' : ''}</div>` : ''}
    <div class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Nº</th><th>Empresa</th><th>Periodo</th><th class="right">Menús</th><th class="right">Total</th><th>Estado</th><th></th></tr></thead>
      <tbody>${d.invoices.map(i => `<tr><td class="mono small">${esc(i.number)}</td><td>${esc(i.company_name)}</td><td>${fmtMonth(i.period)}</td><td class="right">${i.meals}</td><td class="right"><b>${money(i.total_cents)}</b></td>
        <td>${i.status === 'pagada' ? `<span class="chip ok">Pagada</span>` : '<span class="chip warn">Pendiente</span>'}</td>
        <td class="right nowrap"><a class="btn btn-ghost btn-sm" href="#/cocina/factura/${i.id}">Ver</a> <button class="btn btn-ghost btn-sm" data-paid="${i.id}" data-v="${i.status === 'pagada' ? 0 : 1}">${i.status === 'pagada' ? 'Marcar pendiente' : 'Marcar pagada'}</button></td></tr>`).join('')
        || '<tr><td colspan="7" class="empty">Sin facturas.</td></tr>'}</tbody></table></div></div>`;
  return {
    html,
    mount(root) {
      $('#period', root).onchange = e => go('/cocina/facturas?periodo=' + e.target.value);
      $('#gen', root).onclick = e => withBusy(e.currentTarget, async () => {
        try { const r = await api('/api/admin/invoices/generate', { method: 'POST', body: { period: d.period } }); toast(`${r.created} factura(s) generadas o actualizadas`); rerender(); } catch (err) { toast(err.message, 'err'); }
      });
      $$('[data-paid]', root).forEach(b => b.onclick = async () => { await api(`/api/admin/invoices/${b.dataset.paid}/status`, { method: 'POST', body: { paid: b.dataset.v === '1' } }); rerender(); });
    },
  };
}

export async function invoice({ params }) {
  const d = await api('/api/admin/invoices/' + params.id);
  return { html: invoiceView(d, '/cocina/facturas') };
}

// =====================================================================
export async function settings({ rerender }) {
  const d = await api('/api/admin/settings');
  const s = d.settings;
  const html = `
    <div class="page-head"><div><h1>Ajustes</h1><p>Horarios, precios y zona de reparto.</p></div></div>
    <div class="card card-lime stack" style="margin-bottom:16px">
      <div class="row between"><h3 style="margin:0">Reloj de demostración</h3>${s.clock_offset_min ? '<span class="chip ink">Activo</span>' : '<span class="chip">Hora real</span>'}</div>
      <p style="margin:0">Para probar el cierre de pedidos sin esperar: haz que la app crea que es otra fecha y hora (Madrid). Hora real: <b>${d.real_now.date} ${d.real_now.time}</b> · hora de la app: <b>${d.now.date} ${d.now.time}</b>.</p>
      <div class="row"><input type="datetime-local" id="clock" value="${d.now.date}T${d.now.time}" style="width:auto"><button class="btn btn-ink btn-sm" id="clock-set">Aplicar</button><button class="btn btn-ghost btn-sm" id="clock-reset">Volver a la hora real</button></div>
    </div>
    <form id="f" class="stack">
      <div class="card stack">
        <h3>Horarios</h3>
        <div class="grid g4">
          <label class="f"><span>Hora de cierre de pedidos</span><input type="time" name="cutoff_time" value="${s.cutoff_time}"></label>
          <label class="f"><span>El cierre aplica…</span><select name="cutoff_mode"><option value="same_day" ${s.cutoff_mode === 'same_day' ? 'selected' : ''}>el mismo día del reparto</option><option value="prev_day" ${s.cutoff_mode === 'prev_day' ? 'selected' : ''}>el día laborable anterior</option></select></label>
          <label class="f"><span>Salida de la ruta</span><input type="time" name="route_departure" value="${s.route_departure}"></label>
          <label class="f"><span>Ventana de entrega</span><input name="delivery_window" value="${esc(s.delivery_window)}"></label>
          <label class="f"><span>Días de antelación máx.</span><input type="number" name="max_days_ahead" value="${s.max_days_ahead}"></label>
          <label class="f"><span>Mínimo de menús por empresa/día</span><input type="number" name="min_meals_route" value="${s.min_meals_route}"></label>
          <label class="f"><span>Recargo si no se llega (€)</span><input type="number" step="0.10" name="small_delivery_fee" value="${(s.small_delivery_fee / 100).toFixed(2)}"></label>
        </div>
      </div>
      <div class="card stack">
        <h3>Tarifas por tamaño de empresa (IVA incl.)</h3>
        <table class="t"><thead><tr><th>Nombre</th><th>Desde (personas)</th><th>Menú completo (€)</th><th>Menú ligero (€)</th></tr></thead><tbody>
          ${s.tiers.map((t, i) => `<tr data-tier="${i}"><td><input data-k="name" value="${esc(t.name)}"></td><td><input type="number" data-k="min" value="${t.min}" ${i === 0 ? 'readonly' : ''}></td>
            <td><input type="number" step="0.05" data-k="completo" value="${(t.completo / 100).toFixed(2)}"></td><td><input type="number" step="0.05" data-k="ligero" value="${(t.ligero / 100).toFixed(2)}"></td></tr>`).join('')}
        </tbody></table>
        <div class="grid g2">
          <div><h4 style="font-family:var(--font);font-size:.9rem">Descuentos de suscripción</h4>
            ${['semanal', 'mensual'].map(k => `<div class="grid g2" style="gap:10px;margin-bottom:8px"><label class="f"><span>${s.plans[k].label}: descuento %</span><input type="number" data-plan="${k}" data-k="discount" value="${s.plans[k].discount}"></label>
              <label class="f"><span>Mínimo días/semana</span><input type="number" data-plan="${k}" data-k="min_days" value="${s.plans[k].min_days}"></label></div>`).join('')}</div>
          <div><h4 style="font-family:var(--font);font-size:.9rem">Extras (€)</h4>
            ${Object.entries(s.extras).map(([k, e]) => `<label class="f" style="margin-bottom:8px"><span>${esc(e.label)}</span><input type="number" step="0.05" data-extra="${k}" value="${(e.price / 100).toFixed(2)}"></label>`).join('')}</div>
        </div>
      </div>
      <div class="grid g2">
        <div class="card stack"><h3>Festivos (sin servicio)</h3><textarea name="holidays" style="min-height:200px" class="mono small">${s.holidays.join('\n')}</textarea><span class="muted small">Una fecha por línea (AAAA-MM-DD). Revisa el calendario laboral de Málaga de cada año.</span></div>
        <div class="card stack"><h3>Calles del Parque Tecnológico</h3><textarea name="pta_streets" style="min-height:200px">${s.pta_streets.join('\n')}</textarea><span class="muted small">Solo se aceptan altas de empresas en estas calles (CP ${esc(s.pta_postal_code)}).</span></div>
      </div>
      <div class="row" style="justify-content:flex-end"><button class="btn btn-lime btn-lg">Guardar ajustes</button></div>
    </form>`;
  return {
    html,
    mount(root) {
      const setClock = async stamp => { try { await api('/api/admin/clock', { method: 'POST', body: { stamp } }); await refreshMe(); toast(stamp ? 'Reloj de demo aplicado' : 'Hora real restaurada'); rerender(); } catch (e) { toast(e.message, 'err'); } };
      $('#clock-set', root).onclick = () => setClock($('#clock', root).value.slice(0, 16));
      $('#clock-reset', root).onclick = () => setClock(null);
      $('#f', root).onsubmit = async e => {
        e.preventDefault();
        const f = e.target;
        const v = formData(f);
        const cents = x => Math.round(Number(x) * 100);
        const body = {
          cutoff_time: v.cutoff_time, cutoff_mode: v.cutoff_mode, route_departure: v.route_departure, delivery_window: v.delivery_window,
          max_days_ahead: Number(v.max_days_ahead), min_meals_route: Number(v.min_meals_route), small_delivery_fee: cents(v.small_delivery_fee),
          holidays: v.holidays.split(/\s+/).filter(Boolean), pta_streets: v.pta_streets.split('\n').map(x => x.trim()).filter(Boolean),
          tiers: $$('[data-tier]', f).map(tr => { const g = k => $(`[data-k=${k}]`, tr).value; return { name: g('name'), min: Number(g('min')), completo: cents(g('completo')), ligero: cents(g('ligero')) }; }),
          plans: Object.fromEntries(['semanal', 'mensual'].map(k => [k, { discount: Number($(`[data-plan=${k}][data-k=discount]`, f).value), min_days: Number($(`[data-plan=${k}][data-k=min_days]`, f).value) }])),
          extras: Object.fromEntries($$('[data-extra]', f).map(i => [i.dataset.extra, { price: cents(i.value) }])),
        };
        try { await api('/api/admin/settings', { method: 'PUT', body }); await refreshMe(); toast('Ajustes guardados'); rerender(); } catch (err) { toast(err.message, 'err'); }
      };
    },
  };
}
