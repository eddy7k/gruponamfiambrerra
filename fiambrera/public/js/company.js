import { state, api, esc, money, go, $, $$, toast, modal, confirmBox, formData, withBusy, fmtDay, fmtLong, fmtShort, fmtMonth, fmtDateTime, addDays, BILLING, USER_DIETS, LOGO } from './core.js';
import { refreshMe } from './app.js';

export async function overview() {
  const d = await api('/api/company/overview');
  const c = d.company;
  const s = state.me.settings;
  const joinUrl = `${location.origin}/#/unirse/${c.join_code}`;
  const progress = d.tier.next ? Math.round(100 * (d.size - 0) / d.tier.next.min) : 100;
  const html = `
    <div class="page-head"><div><span class="eyebrow">Panel de empresa</span><h1>${esc(c.name)}</h1><p>${esc(c.street)} ${esc(c.street_number || '')} · ${esc(c.building || '')}</p></div>
      <div class="row"><a class="btn btn-ghost" href="#/empresa/equipo">Gestionar equipo</a><a class="btn btn-lime" href="#/pedir">Pedir mi menú</a></div></div>
    <div class="grid g4">
      <div class="card card-ink">
        <div class="kpi"><span>Tarifa actual</span><b>${esc(d.tier.name)}</b><span>${money(d.tier.completo)} menú completo · ${money(d.tier.ligero)} ligero</span></div>
        ${d.tier.next ? `<div style="margin-top:14px"><div class="progress"><div style="width:${Math.min(100, progress)}%"></div></div>
          <p class="small" style="margin:8px 0 0;color:#C9DBD3">Con <b style="color:var(--lime)">${d.tier.next.missing} persona${d.tier.next.missing === 1 ? '' : 's'} más</b> pasáis a ${esc(d.tier.next.name)} (${money(d.tier.next.completo)}).</p></div>` : '<p class="small" style="color:var(--lime);margin-top:10px">Tenéis la mejor tarifa.</p>'}
      </div>
      <div class="card"><div class="kpi"><span>Personas activas</span><b>${d.size}</b><span>${d.month.people} han pedido este mes</span></div></div>
      <div class="card"><div class="kpi"><span>Menús en ${fmtMonth(d.month.period)}</span><b>${d.month.meals}</b><span>${d.today.service ? `${d.today.meals} para hoy` : 'Hoy no hay servicio'}</span></div></div>
      <div class="card card-lime"><div class="kpi"><span>A facturar a la empresa (mes en curso)</span><b>${money(d.month.accrued.total_cents)}</b><span>${d.month.accrued.delivery_fee_cents ? `incluye ${money(d.month.accrued.delivery_fee_cents)} de reparto` : 'IVA incluido'}</span></div></div>
    </div>
    <div class="grid g2" style="margin-top:16px;align-items:start">
      <div class="card stack">
        <h3>Invita a tu equipo</h3>
        <p class="muted">Comparte este enlace o el código. Cada persona crea su propio usuario${c.email_domain ? ` con su email @${esc(c.email_domain)}` : ''}.</p>
        <div class="row"><span class="mono" style="font-size:1.8rem;font-weight:800;letter-spacing:.2em;background:var(--lime);padding:4px 14px;border-radius:12px;border:2px solid var(--ink)">${esc(c.join_code)}</span>
          <button class="btn btn-ghost btn-sm" id="copy">Copiar enlace</button></div>
        <input readonly value="${esc(joinUrl)}" id="join-url" class="mono small">
      </div>
      <div class="card stack">
        <div class="row between"><h3 style="margin:0">Cómo pagáis</h3><a class="link small" href="#/empresa/facturacion">Cambiar</a></div>
        <p style="font-size:1.1rem;margin:0"><b>${BILLING[c.billing_mode].title}</b></p>
        <p class="muted" style="margin:0">${c.billing_mode === 'company' ? `La empresa paga cada menú${c.cover_extras ? ' y los extras' : ' (los extras los paga cada persona)'}.`
          : c.billing_mode === 'split' ? `La empresa pone ${money(c.subsidy_cents)} por menú. Hoy un menú completo cuesta ${money(d.prices.completo.total)}: la persona paga ${money(d.prices.completo.employee)}.`
          : 'Cada persona paga sus menús con tarjeta. La empresa solo recibe factura si hay recargos de reparto.'}</p>
        <div class="sum-line"><span>Cierre de pedidos</span><b>${esc(s.cutoff_time)} ${s.cutoff_mode === 'prev_day' ? '(día anterior)' : ''}</b></div>
        <div class="sum-line"><span>Entrega</span><b>${esc(s.delivery_window)}</b></div>
        <div class="sum-line"><span>Mínimo para reparto gratis</span><b>${s.min_meals_route} menús/día</b></div>
      </div>
    </div>`;
  return {
    html,
    mount(root) {
      $('#copy', root).onclick = async () => {
        try { await navigator.clipboard.writeText(joinUrl); toast('Enlace copiado'); }
        catch { $('#join-url', root).select(); document.execCommand('copy'); toast('Enlace copiado'); }
      };
    },
  };
}

export async function team({ rerender }) {
  const d = await api('/api/company/employees');
  const active = d.employees.filter(e => e.active).length;
  const html = `
    <div class="page-head"><div><h1>Equipo</h1><p>${active} personas activas · la tarifa se calcula con las personas activas.</p></div>
      <button class="btn btn-lime" id="add">Añadir persona</button></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 320px;align-items:start" id="team-grid">
      <div class="card"><div class="table-wrap"><table class="t">
        <thead><tr><th>Persona</th><th>Rol</th><th>Alimentación</th><th class="right">Menús este mes</th><th></th></tr></thead>
        <tbody>${d.employees.map(e => `<tr class="${e.active ? '' : 'off'}">
          <td><b>${esc(e.name)}</b><br><span class="muted small">${esc(e.email)}</span></td>
          <td>${e.role === 'company_admin' ? '<span class="chip ink">Responsable</span>' : '<span class="chip outline">Persona</span>'}</td>
          <td class="small">${USER_DIETS[e.diet]}${e.allergies ? `<br><span class="muted">${esc(e.allergies.replaceAll(',', ', '))}</span>` : ''}</td>
          <td class="right"><b>${e.meals_month}</b>${e.subs ? '<br><span class="chip lime">suscrita/o</span>' : ''}</td>
          <td class="right">${e.id === state.me.user.id ? '<span class="muted small">Tú</span>' : `<button class="btn ${e.active ? 'btn-danger' : 'btn-ghost'} btn-sm" data-toggle="${e.id}" data-active="${e.active}">${e.active ? 'Desactivar' : 'Reactivar'}</button>`}</td>
        </tr>`).join('')}</tbody></table></div></div>
      <aside class="card stack">
        <h3>Código de empresa</h3>
        <span class="mono" style="font-size:1.8rem;font-weight:800;letter-spacing:.2em">${esc(d.join_code)}</span>
        <p class="muted small">Con este código cualquiera puede unirse${d.email_domain ? ` (solo emails @${esc(d.email_domain)})` : ''}. Si se ha compartido donde no debía, genera uno nuevo.</p>
        <button class="btn btn-ghost btn-sm" id="regen">Generar código nuevo</button>
      </aside>
    </div>
    <style>@media (max-width: 960px){#team-grid{grid-template-columns:1fr !important}}</style>`;
  return {
    html,
    mount(root) {
      $('#add', root).onclick = () => {
        const m = modal({
          title: 'Añadir persona', size: 'sm',
          body: `<form class="stack" id="f">
            <label class="f"><span>Nombre</span><input name="name" required></label>
            <label class="f"><span>Email</span><input name="email" type="email" required ${d.email_domain ? `placeholder="nombre@${esc(d.email_domain)}"` : ''}></label>
            <label class="f"><span>Rol</span><select name="role"><option value="employee">Persona del equipo</option><option value="company_admin">Responsable (gestiona la empresa)</option></select></label>
            <div class="form-error" id="err"></div></form>`,
          foot: `<button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-ink" id="ok">Crear usuario</button>`,
        });
        $('#ok', m.el).onclick = e => withBusy(e.currentTarget, async () => {
          try {
            const body = formData($('#f', m.el));
            const r = await api('/api/company/employees', { method: 'POST', body });
            $('.modal-body', m.el).innerHTML = `<p>Usuario creado. Pásale estos datos (la contraseña temporal solo se muestra ahora):</p>
              <div class="card flat tight mono">Email: ${esc(body.email)}<br>Contraseña: <b>${esc(r.temp_password)}</b></div>`;
            $('.modal-foot', m.el).innerHTML = '<span></span><button class="btn btn-lime" data-close>Hecho</button>';
            m.el.addEventListener('click', ev => { if (ev.target.closest('[data-close]')) rerender(); });
          } catch (err) { $('#err', m.el).textContent = err.message; }
        });
      };
      $$('[data-toggle]', root).forEach(b => b.onclick = async () => {
        if (b.dataset.active === '1' && !await confirmBox('¿Desactivar a esta persona?', 'No podrá entrar ni pedir. Sus pedidos ya confirmados se mantienen. Puedes reactivarla cuando quieras.', 'Desactivar', true)) return;
        try { await api(`/api/company/employees/${b.dataset.toggle}/toggle`, { method: 'POST' }); rerender(); } catch (e) { toast(e.message, 'err'); }
      });
      $('#regen', root).onclick = async () => {
        if (!await confirmBox('¿Generar un código nuevo?', 'El código actual dejará de funcionar. Las personas ya dadas de alta no se ven afectadas.')) return;
        await api('/api/company/join-code', { method: 'POST' }); toast('Código nuevo generado'); rerender();
      };
    },
  };
}

export async function orders({ query }) {
  const d = await api('/api/company/orders' + (query.fecha ? `?date=${query.fecha}` : ''));
  const s = state.me.settings;
  const max = Math.max(1, ...d.days.map(x => x.meals));
  const counts = {};
  for (const o of d.orders) counts[o.main] = (counts[o.main] || 0) + 1;
  const html = `
    <div class="page-head"><div><h1>Pedidos del equipo</h1><p>${fmtLong(d.date)} · ${d.orders.length} menús · ${d.open ? `abierto hasta las ${esc(d.cutoff.time)}` : 'pedidos cerrados'}</p></div>
      <div class="row"><button class="btn btn-ghost btn-sm" data-go="${addDays(d.date, -1)}">←</button><input type="date" value="${d.date}" id="date" style="width:auto"><button class="btn btn-ghost btn-sm" data-go="${addDays(d.date, 1)}">→</button></div></div>
    <div class="card" style="margin-bottom:16px">
      <div class="row between"><h3 style="margin:0">${fmtMonth(d.date.slice(0, 7))}</h3><span class="muted small">${d.days.reduce((a, x) => a + x.meals, 0)} menús · empresa ${money(d.days.reduce((a, x) => a + x.company_cents, 0))}</span></div>
      <div class="bars" style="margin-top:14px">${d.days.map(x => `<div class="${x.date === d.date ? 'sel' : ''}" style="height:${Math.round(100 * x.meals / max)}%" data-tip="${fmtShort(x.date)} · ${x.meals} menús" data-go="${x.date}"></div>`).join('') || '<span class="muted small">Sin pedidos este mes</span>'}</div>
    </div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 300px;align-items:start" id="co-grid">
      <div class="card">${d.orders.length ? `<div class="table-wrap"><table class="t">
        <thead><tr><th>Persona</th><th>Menú</th><th class="right">Empresa</th><th class="right">Persona</th></tr></thead>
        <tbody>${d.orders.map(o => `<tr><td><b>${esc(o.user_name)}</b><br><span class="muted small">${o.menu_type} · ${o.plan}</span></td>
          <td class="small">${[o.starter, o.main, o.dessert].filter(Boolean).map(esc).join(' · ')}${Object.keys(o.extras).length ? `<br><span class="muted">+ ${Object.entries(o.extras).map(([k, q]) => `${q}× ${esc(s.extras[k]?.label || k)}`).join(', ')}</span>` : ''}</td>
          <td class="right">${money(o.company_cents)}</td><td class="right">${money(o.employee_cents)}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty"><b>Nadie ha pedido para este día</b>Recuerda al equipo que el cierre es a las ' + esc(s.cutoff_time) + '.</div>'}</div>
      <aside class="card"><h3>Platos principales</h3>${Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([n, c]) => `<div class="prod-row"><span class="small">${esc(n)}</span><b>${c}</b></div>`).join('') || '<p class="muted small">—</p>'}</aside>
    </div>
    <style>@media (max-width: 960px){#co-grid{grid-template-columns:1fr !important}}</style>`;
  return {
    html,
    mount(root) {
      $('#date', root).onchange = e => go('/empresa/pedidos?fecha=' + e.target.value);
      $$('[data-go]', root).forEach(b => b.onclick = () => go('/empresa/pedidos?fecha=' + b.dataset.go));
    },
  };
}

export async function billing({ rerender }) {
  const [ov, inv] = await Promise.all([api('/api/company/overview'), api('/api/company/invoices')]);
  const c = ov.company;
  const html = `
    <div class="page-head"><div><h1>Facturación</h1><p>Elige quién paga los menús y consulta vuestras facturas.</p></div></div>
    <form class="card stack" id="f">
      <h3>¿Quién paga?</h3>
      <div class="grid g3">
        ${Object.entries(BILLING).map(([k, b]) => `<label class="opt" style="padding:18px"><input type="radio" name="billing_mode" value="${k}" ${c.billing_mode === k ? 'checked' : ''}>
          <span class="t" style="font-size:1.05rem">${b.title}</span>
          <span class="d">${k === 'company' ? 'Todo va a la factura mensual de la empresa.' : k === 'employee' ? 'Cada persona paga sus pedidos con tarjeta.' : 'La empresa pone una cantidad fija por menú y la persona paga el resto.'}</span></label>`).join('')}
      </div>
      <div class="grid g3">
        <label class="f" id="subsidy-box"><span>Subvención por menú (€)</span><input name="subsidy" type="number" step="0.10" min="0" max="20" value="${(c.subsidy_cents / 100).toFixed(2)}"><em>Menú completo hoy: ${money(ov.prices.completo.total)} · ligero: ${money(ov.prices.ligero.total)}</em></label>
        <label class="f"><span>Extras (bebida, pan…)</span><select name="cover_extras"><option value="0" ${!c.cover_extras ? 'selected' : ''}>Los paga cada persona</option><option value="1" ${c.cover_extras ? 'selected' : ''}>Los paga la empresa</option></select></label>
        <label class="f"><span>Dominio de email permitido</span><input name="email_domain" value="${esc(c.email_domain || '')}" placeholder="opcional"></label>
      </div>
      <div class="grid g2">
        <label class="f"><span>Edificio, planta, oficina</span><input name="building" value="${esc(c.building || '')}"></label>
        <label class="f"><span>Teléfono de recepción</span><input name="phone" value="${esc(c.phone || '')}"></label>
      </div>
      <label class="f"><span>Indicaciones para el reparto</span><textarea name="delivery_notes" placeholder="Dónde dejamos la comida, a quién preguntar…">${esc(c.delivery_notes || '')}</textarea></label>
      <div class="row between"><span class="muted small">Los cambios se aplican a los pedidos nuevos. Los ya confirmados mantienen su precio.</span><button class="btn btn-ink">Guardar</button></div>
    </form>
    <div class="grid g2" style="margin-top:16px;align-items:start">
      <div class="card card-lime">
        <span class="eyebrow">Mes en curso · ${fmtMonth(inv.current.period)}</span>
        <h2 style="margin:6px 0">${money(inv.current.total_cents)}</h2>
        <p style="margin:0">${inv.current.meals} menús · base ${money(inv.current.base_cents)} + IVA ${money(inv.current.vat_cents)}${inv.current.delivery_fee_cents ? ` · reparto ${money(inv.current.delivery_fee_cents)}` : ''}</p>
        <p class="small" style="margin:8px 0 0">Se factura a principios del mes siguiente.</p>
      </div>
      <div class="card">
        <h3>Facturas</h3>
        ${inv.invoices.length ? `<table class="t"><thead><tr><th>Nº</th><th>Periodo</th><th class="right">Total</th><th>Estado</th><th></th></tr></thead><tbody>
          ${inv.invoices.map(i => `<tr><td class="mono small">${esc(i.number)}</td><td>${fmtMonth(i.period)}</td><td class="right"><b>${money(i.total_cents)}</b></td>
            <td>${i.status === 'pagada' ? '<span class="chip ok">Pagada</span>' : '<span class="chip warn">Pendiente</span>'}</td><td class="right"><a class="btn btn-ghost btn-sm" href="#/empresa/factura/${i.id}">Ver</a></td></tr>`).join('')}
        </tbody></table>` : '<p class="muted">Todavía no hay facturas.</p>'}
      </div>
    </div>`;
  return {
    html,
    mount(root) {
      const f = $('#f', root);
      const sync = () => { $('#subsidy-box', root).style.opacity = f.querySelector('[name=billing_mode]:checked').value === 'split' ? 1 : .4; };
      f.addEventListener('change', sync); sync();
      f.onsubmit = async e => {
        e.preventDefault();
        const d = formData(f);
        try {
          const r = await api('/api/company/settings', { method: 'PUT', body: { ...d, subsidy_cents: Math.round(Number(d.subsidy || 0) * 100), cover_extras: d.cover_extras === '1' } });
          toast(r.note || 'Guardado'); await refreshMe(); rerender();
        } catch (err) { toast(err.message, 'err'); }
      };
    },
  };
}

export function invoiceView(d, back) {
  const { invoice: i, company: c, detail } = d;
  return `
    <div class="row between no-print" style="margin-bottom:16px"><a class="btn btn-ghost btn-sm" href="#${back}">← Volver</a><button class="btn btn-ink btn-sm" onclick="print()">Imprimir / PDF</button></div>
    <div class="invoice">
      <div class="row between" style="align-items:flex-start">
        <div><div class="logo" style="color:var(--ink)">${LOGO}<span>fiambrera</span></div><p class="muted small" style="margin-top:8px">Fiambrera Cocina S.L. (datos de ejemplo)<br>CIF B00000000 · Málaga</p></div>
        <div class="right"><h2 style="margin:0">Factura</h2><p class="mono">${esc(i.number)}</p><p class="small muted">Emitida ${fmtDateTime(i.created_at)}</p>
          ${i.status === 'pagada' ? '<span class="chip ok">Pagada</span>' : '<span class="chip warn">Pendiente de pago</span>'}</div>
      </div>
      <hr>
      <div class="grid g2"><div><span class="eyebrow">Cliente</span><p><b>${esc(c.name)}</b><br>CIF ${esc(c.cif)}<br>${esc(c.street)} ${esc(c.street_number || '')}, ${esc(c.building || '')}<br>${esc(c.postal_code)} Málaga</p></div>
        <div><span class="eyebrow">Periodo</span><p><b>${fmtMonth(i.period)}</b><br>${detail.meals} menús en ${detail.lines.length} días de servicio</p></div></div>
      <table class="t" style="margin-top:10px"><thead><tr><th>Día</th><th class="right">Menús</th><th class="right">Importe empresa</th><th class="right">Reparto</th></tr></thead><tbody>
        ${detail.lines.map(l => `<tr><td>${fmtLong(l.date)}</td><td class="right">${l.meals}</td><td class="right">${money(l.company_cents)}</td><td class="right">${l.delivery_fee_cents ? money(l.delivery_fee_cents) : '—'}</td></tr>`).join('')}
      </tbody></table>
      <div style="max-width:320px;margin:20px 0 0 auto">
        <div class="sum-line"><span>Base imponible</span><span>${money(detail.base_cents)}</span></div>
        <div class="sum-line"><span>IVA (${d.vat}%)</span><span>${money(detail.vat_cents)}</span></div>
        <div class="sum-line total"><span>Total</span><span>${money(detail.total_cents)}</span></div>
      </div>
      <p class="muted small" style="margin-top:30px">Documento generado por un proyecto local de demostración. No es una factura real.</p>
    </div>`;
}

export async function invoice({ params }) {
  const d = await api('/api/company/invoices/' + params.id);
  return { html: invoiceView(d, '/empresa/facturacion') };
}
