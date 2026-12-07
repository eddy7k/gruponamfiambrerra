import { state, api, esc, money, go, $, $$, toast, modal, confirmBox, formData, withBusy, fmtDay, fmtLong, fmtShort, fmtDateTime,
  addDays, mondayOf, weekday, DOW_SHORT, DIETS, USER_DIETS, ALLERGENS, dietBadge, dot, allergenTags, minutesUntil, fmtRemaining, BILLING } from './core.js';
import { refreshMe } from './app.js';

const DAYS3 = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dayLabel = d => `${DAYS3[weekday(d)]} ${Number(d.slice(8, 10))}`;

// ---------- cesta (localStorage, por usuario) ----------
const cartKey = () => `fb_cart_${state.me.user.id}`;
const getCart = () => { try { return JSON.parse(localStorage.getItem(cartKey())) || []; } catch { return []; } };
const setCart = c => localStorage.setItem(cartKey(), JSON.stringify(c));

function whoPays(prices) {
  const c = state.me.company;
  const p = prices.dia.completo;
  if (c.billing_mode === 'company') return `<b>${esc(c.name)}</b> paga tu menú${c.cover_extras ? ' y los extras' : ''}.`;
  if (c.billing_mode === 'split') return `${esc(c.name)} pone <b>${money(c.subsidy_cents)}</b> por menú; tú pagas el resto (${money(p.employee)} en un menú completo).`;
  return `Pagas tú tu menú con la tarifa <b>${esc(c.tier.name)}</b> de tu empresa.`;
}

function cardForm() {
  return `<div class="card flat tight stack" style="background:#fff">
    <div class="row between"><b>Tarjeta</b><span class="chip warn">Pago simulado · no se cobra nada</span></div>
    <label class="f"><span>Número</span><input name="number" inputmode="numeric" value="4242 4242 4242 4242"></label>
    <div class="grid g2" style="gap:12px">
      <label class="f"><span>Caducidad</span><input name="exp" placeholder="MM/AA" value="12/29"></label>
      <label class="f"><span>CVC</span><input name="cvc" inputmode="numeric" value="123"></label>
    </div>
  </div>`;
}

// ---------- modal de elección de menú ----------
function dishOptions(name, list, selected, allergies) {
  return `<div class="pick">${list.map(d => {
    const hit = d.allergens.some(a => allergies.includes(a));
    return `<label class="opt ${hit ? 'warn' : ''}">
      <input type="radio" name="${name}" value="${d.id}" ${Number(selected) === d.id ? 'checked' : ''}>
      ${dietBadge(d.diet)}
      <span class="t">${esc(d.name)}</span>
      <span class="d">${esc(d.description)}</span>
      <span class="meta">${allergenTags(d.allergens, allergies)}${d.kcal ? `<span class="allergen">${d.kcal} kcal</span>` : ''}${hit ? '<span class="chip bad">Contiene alérgenos tuyos</span>' : ''}</span>
    </label>`;
  }).join('')}</div>`;
}

function defaultChoice(menu, user) {
  const allergies = (user.allergies || '').split(',').filter(Boolean);
  const fits = d => (user.diet === 'vegano' ? d.diet === 'vegano' : user.diet === 'vegetariano' ? ['vegano', 'vegetariano'].includes(d.diet) : true) && !d.allergens.some(a => allergies.includes(a));
  const first = list => (list.find(fits) || {}).id;
  return { starter_id: first(menu.starters), main_id: first(menu.mains), dessert_id: first(menu.desserts) };
}

function openMenuPicker({ day, prices, initial, editOrder, settings, onDone }) {
  const user = state.me.user;
  const allergies = (user.allergies || '').split(',').filter(Boolean);
  const sel = { menu_type: 'completo', extras: {}, ...defaultChoice(day.menu, user), ...initial };
  const lock = !!editOrder; // al editar solo se cambian los platos
  const extras = settings.extras;

  const m = modal({
    title: `${editOrder ? 'Cambiar platos' : 'Tu menú'} · ${fmtLong(day.date)}`,
    body: `<div id="picker"></div>`,
    foot: `<div id="pick-sum"></div><div class="row"><button class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-lime" id="pick-ok">${editOrder ? 'Guardar cambios' : 'Añadir a la cesta'}</button></div>`,
  });
  const body = $('#picker', m.el);

  const price = () => {
    const base = prices.dia[sel.menu_type];
    let ex = 0; for (const [k, q] of Object.entries(sel.extras)) ex += (extras[k]?.price || 0) * q;
    const c = state.me.company;
    const exCompany = c.cover_extras && c.billing_mode !== 'employee' ? ex : 0;
    return { total: base.total + ex, company: base.company + exCompany, employee: base.employee + ex - exCompany };
  };

  const draw = () => {
    body.innerHTML = `
      ${lock ? `<p class="muted">Puedes cambiar los platos hasta el cierre. Para cambiar el tipo de menú o los extras, cancela el pedido y vuelve a pedir.</p>` : `
      <div class="pick-group"><h4>Tipo de menú</h4>
        <div class="pick" style="grid-template-columns:1fr 1fr">
          <label class="opt"><input type="radio" name="menu_type" value="completo" ${sel.menu_type === 'completo' ? 'checked' : ''}><span class="t">Completo · ${money(prices.dia.completo.total)}</span><span class="d">Entrante + principal + postre</span></label>
          <label class="opt"><input type="radio" name="menu_type" value="ligero" ${sel.menu_type === 'ligero' ? 'checked' : ''}><span class="t">Ligero · ${money(prices.dia.ligero.total)}</span><span class="d">Principal + postre</span></label>
        </div></div>`}
      ${sel.menu_type === 'completo' ? `<div class="pick-group"><h4>Entrante</h4>${dishOptions('starter_id', day.menu.starters, sel.starter_id, allergies)}</div>` : ''}
      <div class="pick-group"><h4>Principal</h4>${dishOptions('main_id', day.menu.mains, sel.main_id, allergies)}</div>
      <div class="pick-group"><h4>Postre</h4>${dishOptions('dessert_id', day.menu.desserts, sel.dessert_id, allergies)}</div>
      ${lock ? '' : `<div class="pick-group"><h4>Extras</h4>${Object.entries(extras).map(([k, e]) => `
        <div class="extra-row"><span>${esc(e.label)} <span class="muted">· ${money(e.price)}</span></span>
          <span class="stepper"><button type="button" data-ex="${k}" data-d="-1">−</button><span>${sel.extras[k] || 0}</span><button type="button" data-ex="${k}" data-d="1">+</button></span></div>`).join('')}</div>`}`;
    const p = price();
    $('#pick-sum', m.el).innerHTML = lock ? '' : `<div><b style="font-size:1.15rem">${money(p.total)}</b> <span class="muted small">${p.company ? `· empresa ${money(p.company)} · tú ${money(p.employee)}` : ''}</span></div>`;
  };
  draw();

  body.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'menu_type') { sel.menu_type = t.value; draw(); }
    else if (t.name) sel[t.name] = Number(t.value);
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-ex]');
    if (!b) return;
    const k = b.dataset.ex;
    sel.extras[k] = Math.max(0, Math.min(5, (sel.extras[k] || 0) + Number(b.dataset.d)));
    if (!sel.extras[k]) delete sel.extras[k];
    draw();
  });
  $('#pick-ok', m.el).onclick = async e => {
    if (sel.menu_type === 'completo' && !sel.starter_id) return toast('Elige un entrante', 'err');
    if (!sel.main_id || !sel.dessert_id) return toast('Elige principal y postre', 'err');
    if (editOrder) {
      await withBusy(e.currentTarget, async () => {
        try {
          await api(`/api/orders/${editOrder.id}`, { method: 'PUT', body: sel });
          toast('Platos actualizados'); m.close(); onDone();
        } catch (err) { toast(err.message, 'err'); }
      });
      return;
    }
    const cart = getCart().filter(i => i.date !== day.date);
    const names = id => [...day.menu.starters, ...day.menu.mains, ...day.menu.desserts].find(d => d.id === id)?.name;
    cart.push({ date: day.date, menu_type: sel.menu_type, starter_id: sel.menu_type === 'completo' ? sel.starter_id : null, main_id: sel.main_id, dessert_id: sel.dessert_id, extras: sel.extras,
      labels: { starter: sel.menu_type === 'completo' ? names(sel.starter_id) : null, main: names(sel.main_id), dessert: names(sel.dessert_id) }, price: price() });
    cart.sort((a, b) => a.date.localeCompare(b.date));
    setCart(cart);
    toast(`Añadido a la cesta: ${fmtDay(day.date)}`);
    m.close(); onDone();
  };
}

// ---------- checkout ----------
async function checkout(onDone) {
  const cart = getCart();
  if (!cart.length) return;
  const q = await api('/api/quote', { method: 'POST', body: { items: cart } });
  const m = modal({
    title: 'Confirmar pedido', size: 'sm',
    body: `<div class="stack">
      <div>${cart.map(i => `<div class="cart-item"><span><b>${fmtDay(i.date)}</b><br><span class="muted">${esc(i.labels.main)}</span></span><span>${money(q.lines.find(l => l.date === i.date)?.total)}</span></div>`).join('')}</div>
      <div>
        <div class="sum-line"><span>Total</span><span>${money(q.total)}</span></div>
        ${q.company ? `<div class="sum-line"><span>Paga ${esc(state.me.company.name)}</span><span>− ${money(q.company)}</span></div>` : ''}
        ${q.from_balance ? `<div class="sum-line"><span>Tu saldo</span><span>− ${money(q.from_balance)}</span></div>` : ''}
        <div class="sum-line total"><span>${q.to_card ? 'A pagar con tarjeta' : 'Pagas ahora'}</span><span>${money(q.to_card)}</span></div>
      </div>
      ${q.to_card ? cardForm() : ''}
      <div class="form-error" id="err"></div>
    </div>`,
    foot: `<button class="btn btn-ghost" data-close>Volver</button><button class="btn btn-lime" id="pay">${q.to_card ? `Pagar ${money(q.to_card)}` : 'Confirmar pedido'}</button>`,
  });
  $('#pay', m.el).onclick = e => withBusy(e.currentTarget, async () => {
    try {
      const card = q.to_card ? formData(m.el.querySelector('.modal-body')) : null;
      await api('/api/checkout', { method: 'POST', body: { items: cart, card } });
      setCart([]);
      m.close();
      toast(cart.length > 1 ? `¡Hecho! ${cart.length} menús confirmados` : '¡Hecho! Menú confirmado');
      await refreshMe();
      onDone();
    } catch (err) { $('#err', m.el).textContent = err.message; }
  });
}

// =====================================================================
export async function orderPage({ query, rerender }) {
  const data = await api('/api/week' + (query.semana ? `?start=${query.semana}` : ''));
  const settings = state.me.settings;
  const now = data.now;
  const user = state.me.user;
  // limpiar de la cesta días que ya no se pueden pedir
  const cart = getCart().filter(i => i.date >= now.date);
  setCart(cart);
  const thisMonday = mondayOf(weekday(now.date) > 5 ? addDays(now.date, 3) : now.date);
  const maxMonday = mondayOf(addDays(now.date, settings.max_days_ahead));
  const prevW = addDays(data.start, -7), nextW = addDays(data.start, 7);

  const nextOpen = data.next_open_day;
  const cutoffNext = nextOpen ? { date: settings.cutoff_mode === 'prev_day' ? null : nextOpen, time: settings.cutoff_time } : null;
  const nextDayInfo = data.days.find(d => d.date === nextOpen);
  const cutoff = nextDayInfo?.cutoff || (cutoffNext?.date ? cutoffNext : null);

  const dayCard = d => {
    const inCart = cart.find(i => i.date === d.date);
    if (d.holiday) return `<div class="day is-holiday"><div class="day-head"><b>${dayLabel(d.date)}</b><span>${fmtShort(d.date)}</span></div><span class="chip outline">Festivo · sin servicio</span></div>`;
    if (d.order) {
      const o = d.order;
      return `<div class="day has-order">
        <div class="day-head"><b>${dayLabel(d.date)}</b><span>${fmtShort(d.date)}</span></div>
        <div class="row" style="gap:6px"><span class="chip lime">${o.status === 'entregado' ? 'Entregado' : 'Pedido confirmado'}</span>${o.plan !== 'dia' ? `<span class="chip ink">${esc(o.plan)}</span>` : ''}</div>
        ${o.chef_pick && d.open ? `<span class="small" style="color:var(--lime)">Elegido por el chef según tus preferencias. Puedes cambiarlo.</span>` : ''}
        <ul class="order-dishes">${[o.starter, o.main, o.dessert].filter(Boolean).map(n => `<li>${esc(n)}</li>`).join('')}${Object.entries(o.extras).map(([k, q]) => `<li>${q}× ${esc(settings.extras[k]?.label || k)}</li>`).join('')}</ul>
        <div class="foot">${d.open ? `<button class="btn btn-lime btn-sm" data-edit="${d.date}">Cambiar platos</button><button class="btn btn-on-dark btn-sm" data-cancel="${o.id}">Cancelar</button>
          <span class="small muted center">Hasta ${d.cutoff.date !== d.date ? fmtShort(d.cutoff.date) + ' a las ' : 'las '}${d.cutoff.time}</span>` : `<span class="small muted">${money(o.employee_cents)} pagado por ti</span>`}</div>
      </div>`;
    }
    const preview = `<ul>${d.menu.mains.map(x => `<li>${dot(x.diet)}<span>${esc(x.name)}</span></li>`).join('')}</ul>`;
    if (!d.open) return `<div class="day is-closed"><div class="day-head"><b>${dayLabel(d.date)}</b><span>${fmtShort(d.date)}</span></div>
      <span class="chip outline">${d.past || d.date < now.date ? 'Pasado' : d.date === now.date ? 'Pedidos cerrados' : 'Aún no disponible'}</span>${preview}</div>`;
    return `<div class="day is-open ${inCart ? 'in-cart' : ''}">
      <div class="day-head"><b>${dayLabel(d.date)}</b><span>${fmtShort(d.date)}</span></div>
      ${inCart ? `<span class="chip lime">En la cesta</span><ul class="order-dishes">${[inCart.labels.starter, inCart.labels.main, inCart.labels.dessert].filter(Boolean).map(n => `<li>${esc(n)}</li>`).join('')}</ul>`
        : `<span class="chip ok">Abierto hasta ${d.cutoff.date !== d.date ? fmtShort(d.cutoff.date) + ' ' : ''}${d.cutoff.time}</span>${preview}`}
      <div class="foot"><button class="btn ${inCart ? 'btn-ghost' : 'btn-ink'} btn-sm" data-pick="${d.date}">${inCart ? 'Cambiar' : 'Elegir menú'}</button>
        ${inCart ? `<button class="link small" data-uncart="${d.date}">Quitar de la cesta</button>` : ''}</div>
    </div>`;
  };

  const cartTotal = cart.reduce((a, i) => a + i.price.total, 0);
  const cartEmployee = cart.reduce((a, i) => a + i.price.employee, 0);
  const html = `
    <div class="page-head">
      <div><h1>Hola, ${esc(user.name.split(' ')[0])}</h1><p>${whoPays(data.prices)}</p></div>
      <div id="countdown"></div>
    </div>
    <div class="order-layout">
      <div>
        <div class="row between" style="margin-bottom:14px">
          <div class="week-nav">
            <button class="btn btn-ghost btn-sm" ${data.start <= thisMonday ? 'disabled' : ''} data-week="${prevW}">←</button>
            <b>Semana del ${fmtShort(data.start)} al ${fmtShort(addDays(data.start, 4))}</b>
            <button class="btn btn-ghost btn-sm" ${nextW > maxMonday ? 'disabled' : ''} data-week="${nextW}">→</button>
          </div>
          <div class="row small muted">${Object.entries(DIETS).map(([k, v]) => `<span class="row" style="gap:5px">${dot(k)}${v.label}</span>`).join('')}</div>
        </div>
        <div class="days">${data.days.map(dayCard).join('')}</div>
      </div>
      <aside class="card cart">
        <div class="row between"><h3 style="margin:0">Tu cesta</h3><span class="chip">${cart.length} menú${cart.length === 1 ? '' : 's'}</span></div>
        ${cart.length ? `<div style="margin:10px 0">${cart.map(i => `<div class="cart-item"><span><b>${fmtDay(i.date)}</b> · ${i.menu_type}<br><span class="muted">${esc(i.labels.main)}</span></span><span class="nowrap">${money(i.price.total)}</span></div>`).join('')}</div>
          <div class="sum-line"><span>Total</span><span>${money(cartTotal)}</span></div>
          ${cartTotal !== cartEmployee ? `<div class="sum-line"><span>Paga tu empresa</span><span>− ${money(cartTotal - cartEmployee)}</span></div>` : ''}
          <div class="sum-line total"><span>Pagas tú</span><span>${money(cartEmployee)}</span></div>
          <button class="btn btn-lime btn-block" style="margin-top:14px" id="checkout">Confirmar pedido</button>`
        : `<p class="muted small" style="margin:12px 0 0">Elige un día abierto para añadir tu menú. Puedes pedir varios días a la vez, hasta ${settings.max_days_ahead} días vista.</p>`}
        <hr>
        <div class="small muted stack" style="--gap:6px">
          <div class="row between"><span>Tu tarifa</span><b style="color:var(--ink)">${esc(state.me.company.tier.name)} · ${money(data.prices.dia.completo.total)}</b></div>
          <div class="row between"><span>Saldo disponible</span><b style="color:var(--ink)">${money(data.balance_cents)}</b></div>
          <div class="row between"><span>Entrega</span><b style="color:var(--ink)">${esc(settings.delivery_window)}</b></div>
        </div>
        <a class="btn btn-ghost btn-block btn-sm" style="margin-top:14px" href="#/suscripcion">Ahorra hasta un ${settings.plans.mensual.discount}% con suscripción</a>
      </aside>
    </div>`;

  return {
    html,
    mount(root) {
      // cuenta atrás
      const cd = $('#countdown', root);
      const startMs = Date.now();
      const tick = () => {
        if (!document.body.contains(cd)) return clearInterval(timer);
        if (!cutoff) { cd.innerHTML = `<span class="countdown closed"><i class="pulse"></i>No hay días abiertos ahora mismo</span>`; return; }
        const elapsed = (Date.now() - startMs) / 60000;
        const left = minutesUntil(now, cutoff) - elapsed;
        cd.innerHTML = left > 0
          ? `<span class="countdown"><i class="pulse"></i>Pedidos para el ${fmtLong(nextOpen)}: cierran en ${fmtRemaining(left)}</span>`
          : `<span class="countdown closed"><i class="pulse"></i>Pedidos cerrados · recarga la página</span>`;
      };
      const timer = setInterval(tick, 20000); tick();

      root.addEventListener('click', async e => {
        const t = e.target.closest('button');
        if (!t) return;
        if (t.dataset.week) go('/pedir?semana=' + t.dataset.week);
        if (t.dataset.pick) {
          const day = data.days.find(d => d.date === t.dataset.pick);
          const inCart = getCart().find(i => i.date === day.date);
          openMenuPicker({ day, prices: data.prices, settings, initial: inCart ? { ...inCart, extras: { ...inCart.extras } } : {}, onDone: rerender });
        }
        if (t.dataset.uncart) { setCart(getCart().filter(i => i.date !== t.dataset.uncart)); rerender(); }
        if (t.dataset.edit) {
          const day = data.days.find(d => d.date === t.dataset.edit);
          const o = day.order;
          openMenuPicker({ day, prices: data.prices, settings, editOrder: o, initial: { menu_type: o.menu_type, starter_id: o.starter_id, main_id: o.main_id, dessert_id: o.dessert_id }, onDone: rerender });
        }
        if (t.dataset.cancel) {
          const o = data.days.find(d => d.order?.id === Number(t.dataset.cancel)).order;
          if (!await confirmBox('¿Cancelar este pedido?', `Se anulará tu menú del ${fmtLong(o.date)}.${o.employee_cents ? ` Te devolvemos ${money(o.employee_cents)} como saldo para próximos pedidos.` : ''}`, 'Cancelar pedido', true)) return;
          try { await api(`/api/orders/${o.id}/cancel`, { method: 'POST' }); toast('Pedido cancelado'); rerender(); } catch (err) { toast(err.message, 'err'); }
        }
        if (t.id === 'checkout') checkout(rerender);
      });
    },
  };
}

// =====================================================================
export async function myOrders({ query, rerender }) {
  const scope = query.ver === 'historial' ? 'past' : 'upcoming';
  const [data, pay] = await Promise.all([api('/api/orders/mine?scope=' + scope), api('/api/payments/mine')]);
  const settings = state.me.settings;
  const statusChip = o => o.status === 'cancelado' ? '<span class="chip bad">Cancelado</span>' : o.status === 'entregado' ? '<span class="chip ok">Entregado</span>' : '<span class="chip lime">Confirmado</span>';
  const html = `
    <div class="page-head"><div><h1>Mis pedidos</h1><p>Puedes cambiar o cancelar hasta las ${esc(settings.cutoff_time)}${settings.cutoff_mode === 'prev_day' ? ' del día anterior' : ' del mismo día'}.</p></div>
      <div class="seg"><button data-scope="" class="${scope === 'upcoming' ? 'on' : ''}">Próximos</button><button data-scope="historial" class="${scope === 'past' ? 'on' : ''}">Historial</button></div></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start" id="ord-grid">
      <div class="card">
        ${data.orders.length ? `<div class="table-wrap"><table class="t">
          <thead><tr><th>Día</th><th>Menú</th><th>Plan</th><th class="right">Pagas tú</th><th>Estado</th><th></th></tr></thead>
          <tbody>${data.orders.map(o => `<tr class="${o.status === 'cancelado' ? 'off' : ''}">
            <td class="nowrap"><b>${fmtDay(o.date)}</b><br><span class="muted small">${fmtShort(o.date)}</span></td>
            <td>${[o.starter, o.main, o.dessert].filter(Boolean).map(esc).join(' · ')}${Object.keys(o.extras).length ? `<br><span class="muted small">+ ${Object.entries(o.extras).map(([k, q]) => `${q}× ${esc(settings.extras[k]?.label || k)}`).join(', ')}</span>` : ''}${o.chef_pick ? '<br><span class="chip warn">Elección del chef</span>' : ''}</td>
            <td><span class="chip outline">${esc(o.plan)}</span></td>
            <td class="right nowrap">${money(o.employee_cents)}${o.company_cents ? `<br><span class="muted small">empresa ${money(o.company_cents)}</span>` : ''}</td>
            <td>${statusChip(o)}</td>
            <td class="right nowrap">${o.open ? `<a class="btn btn-ghost btn-sm" href="#/pedir?semana=${mondayOf(o.date)}">Cambiar</a> <button class="btn btn-danger btn-sm" data-cancel="${o.id}" data-amount="${o.employee_cents}" data-date="${o.date}">Cancelar</button>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`
        : `<div class="empty"><b>${scope === 'past' ? 'Aún no hay historial' : 'No tienes pedidos próximos'}</b>${scope === 'past' ? '' : '<a class="btn btn-lime" style="margin-top:12px" href="#/pedir">Pedir ahora</a>'}</div>`}
      </div>
      <aside class="card">
        <div class="kpi"><span>Saldo disponible</span><b>${money(pay.balance_cents)}</b><span>Se usa automáticamente en tu próximo pago.</span></div>
        <hr>
        <h3>Movimientos</h3>
        ${pay.payments.length ? pay.payments.slice(0, 15).map(p => `<div class="cart-item"><span>${esc(p.concept)}<br><span class="muted small">${fmtDateTime(p.created_at)} · ${p.method === 'tarjeta' ? `tarjeta ···${esc(p.card_last4)}` : p.method === 'saldo' ? 'saldo' : 'devuelto a saldo'}</span></span>
          <b class="nowrap" style="color:${p.amount_cents < 0 ? 'var(--ok)' : 'inherit'}">${p.amount_cents < 0 ? '+ ' + money(-p.amount_cents) : money(p.amount_cents)}</b></div>`).join('')
        : '<p class="muted small">Sin movimientos. Si paga tu empresa, no verás cargos aquí.</p>'}
      </aside>
    </div>
    <style>@media (max-width: 960px){#ord-grid{grid-template-columns:1fr !important}}</style>`;
  return {
    html,
    mount(root) {
      $$('[data-scope]', root).forEach(b => b.onclick = () => go('/pedidos' + (b.dataset.scope ? '?ver=' + b.dataset.scope : '')));
      $$('[data-cancel]', root).forEach(b => b.onclick = async () => {
        const amount = Number(b.dataset.amount);
        if (!await confirmBox('¿Cancelar este pedido?', `Se anulará tu menú del ${fmtLong(b.dataset.date)}.${amount ? ` Te devolvemos ${money(amount)} como saldo.` : ''}`, 'Cancelar pedido', true)) return;
        try { await api(`/api/orders/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Pedido cancelado'); rerender(); } catch (e) { toast(e.message, 'err'); }
      });
    },
  };
}

// =====================================================================
export async function subscription({ rerender }) {
  const [subs, week] = await Promise.all([api('/api/subscriptions/mine'), api('/api/week')]);
  const settings = state.me.settings;
  const plans = settings.plans;
  const sel = { plan: 'semanal', weekdays: [1, 2, 3, 4, 5], menu_type: 'completo', start: 'this' };
  const active = subs.subscriptions.filter(x => x.active);

  const html = `
    <div class="page-head"><div><h1>Suscripción</h1><p>Reserva tus días y olvídate. Más barato que pedir día a día.</p></div></div>
    ${active.length ? `<div class="card card-ink" style="margin-bottom:22px">
      <span class="eyebrow" style="color:var(--lime)">Tus suscripciones activas</span>
      ${active.map(x => `<div class="row between" style="margin-top:12px;gap:20px">
        <div><h3 style="margin:0">${esc(plans[x.plan]?.label || x.plan)} · ${x.menu_type}</h3>
          <span class="muted">${fmtShort(x.start_date)} → ${fmtShort(x.end_date)} · ${x.weekdays.split(',').map(d => DOW_SHORT[d]).join(' ')} · ${x.meals} menús · ${x.stats.delivered || 0} entregados${x.stats.cancelled ? ` · ${x.stats.cancelled} saltados` : ''}</span>
          ${x.stats.chef ? `<br><span class="small" style="color:var(--lime)">${x.stats.chef} día(s) con plato elegido por el chef. <a href="#/pedir" style="color:var(--lime)">Revísalos</a></span>` : ''}</div>
        <div class="row"><a class="btn btn-lime btn-sm" href="#/pedir">Elegir platos</a><button class="btn btn-on-dark btn-sm" data-cancel-sub="${x.id}">Cancelar</button></div>
      </div>`).join('')}
    </div>` : ''}
    <div class="grid g3" id="plans">
      <div class="card plan-card" data-plan="dia">
        <span class="eyebrow">Sin compromiso</span><h3>Por día</h3>
        <div class="price">${money(week.prices.dia.completo.total)}</div><p class="muted small">por menú completo</p>
        <p class="muted">Pides los días que quieras desde la pantalla de pedidos.</p>
      </div>
      ${['semanal', 'mensual'].map(k => `<div class="card plan-card" data-plan="${k}">
        <span class="chip lime save">−${plans[k].discount}%</span>
        <span class="eyebrow">${k === 'semanal' ? '1 semana' : '4 semanas'}</span><h3>${plans[k].label}</h3>
        <div class="price">${money(week.prices[k].completo.total)}</div><p class="muted small">por menú completo · antes ${money(week.prices.dia.completo.total)}</p>
        <p class="muted">Eliges los días de la semana (mínimo ${plans[k].min_days}). Plato elegible cada día.</p>
      </div>`).join('')}
    </div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 380px;margin-top:22px;align-items:start" id="sub-grid">
      <div class="card stack" id="config"></div>
      <aside class="card" id="quote"></aside>
    </div>
    <div class="card flat" style="margin-top:22px">
      <h3>Cómo funciona</h3>
      <div class="grid g3 small muted">
        <p>Al suscribirte reservamos tu menú en los días elegidos. ${state.me.company.billing_mode === 'company' ? 'Tu empresa lo paga, tú no pagas nada.' : 'Pagas la parte que te corresponde al suscribirte.'}</p>
        <p>Cada día el chef te asigna un plato según tu dieta y alergias. Puedes cambiarlo en "Pedir" hasta las ${esc(settings.cutoff_time)}.</p>
        <p>¿Un día no vienes? Cancélalo antes del cierre y te devolvemos su importe como saldo. Los festivos se saltan solos.</p>
      </div>
    </div>
    <style>@media (max-width: 960px){#sub-grid{grid-template-columns:1fr !important}}</style>`;

  return {
    html,
    mount(root) {
      const drawPlans = () => $$('.plan-card', root).forEach(c => c.classList.toggle('on', c.dataset.plan === sel.plan));
      const drawConfig = () => {
        const cfg = $('#config', root);
        if (sel.plan === 'dia') {
          cfg.innerHTML = `<h3>Por día</h3><p class="muted">No necesitas suscribirte: pide los días que quieras hasta las ${esc(settings.cutoff_time)}.</p><div><a class="btn btn-ink" href="#/pedir">Ir a pedir</a></div>`;
          $('#quote', root).innerHTML = `<div class="kpi"><span>Precio por menú</span><b>${money(week.prices.dia.completo.total)}</b><span>Ligero: ${money(week.prices.dia.ligero.total)}</span></div>`;
          return;
        }
        cfg.innerHTML = `
          <h3>Configura tu plan ${plans[sel.plan].label.toLowerCase()}</h3>
          <div><span class="eyebrow">Días de la semana</span><div class="daychips" style="margin-top:8px">${[1, 2, 3, 4, 5].map(d => `<button class="daychip ${sel.weekdays.includes(d) ? 'on' : ''}" data-wd="${d}">${DOW_SHORT[d]}</button>`).join('')}</div></div>
          <div><span class="eyebrow">Tipo de menú</span><div style="margin-top:8px" class="seg">
            <button data-mt="completo" class="${sel.menu_type === 'completo' ? 'on' : ''}">Completo</button><button data-mt="ligero" class="${sel.menu_type === 'ligero' ? 'on' : ''}">Ligero</button></div></div>
          <div><span class="eyebrow">Empieza</span><div style="margin-top:8px" class="seg">
            <button data-st="this" class="${sel.start === 'this' ? 'on' : ''}">${sel.plan === 'semanal' ? 'Esta semana' : 'Ya (desde el próximo día abierto)'}</button><button data-st="next" class="${sel.start === 'next' ? 'on' : ''}">El lunes que viene</button></div></div>
          <p class="muted small" style="margin:0">Tu dieta: <b>${USER_DIETS[state.me.user.diet]}</b>${state.me.user.allergies ? ` · alergias: <b>${esc(state.me.user.allergies.replaceAll(',', ', '))}</b>` : ''} · <a href="#/cuenta">cambiar</a></p>`;
        loadQuote();
      };
      let qToken = 0;
      const loadQuote = async () => {
        const my = ++qToken;
        const box = $('#quote', root);
        box.innerHTML = '<div class="empty">Calculando…</div>';
        try {
          const q = await api('/api/subscriptions/quote', { method: 'POST', body: sel });
          if (my !== qToken) return;
          box.innerHTML = `
            <span class="eyebrow">Resumen</span>
            <h3>${q.meals} menús · ${fmtShort(q.from)} → ${fmtShort(q.to)}</h3>
            <div class="row" style="gap:6px;margin-bottom:12px">${q.dates.map(d => `<span class="chip">${fmtDay(d).slice(0, 2)} ${fmtShort(d)}</span>`).join('')}</div>
            ${q.skipped.length ? `<p class="muted small">No incluidos: ${q.skipped.map(x => `${fmtShort(x.date)} (${x.reason})`).join(', ')}</p>` : ''}
            <div class="sum-line"><span>Precio por menú</span><span><s class="muted">${money(q.list.total)}</s> ${money(q.unit.total)}</span></div>
            <div class="sum-line"><span>Total ${q.meals} menús</span><span>${money(q.total)}</span></div>
            ${q.company ? `<div class="sum-line"><span>Paga tu empresa</span><span>− ${money(q.company)}</span></div>` : ''}
            ${q.employee && q.balance_cents ? `<div class="sum-line"><span>Tu saldo</span><span>− ${money(Math.min(q.balance_cents, q.employee))}</span></div>` : ''}
            <div class="sum-line total"><span>Pagas ahora</span><span>${money(q.to_card)}</span></div>
            <p class="small" style="color:var(--ok);font-weight:700;margin:8px 0 0">Ahorras ${money(q.savings)} frente a pedir por días.</p>
            <div id="card-box" style="margin-top:12px">${q.to_card ? cardForm() : ''}</div>
            <div class="form-error" id="err" style="margin-top:10px"></div>
            <button class="btn btn-lime btn-block" style="margin-top:12px" id="subscribe" ${q.meals ? '' : 'disabled'}>${q.to_card ? `Pagar ${money(q.to_card)} y suscribirme` : 'Suscribirme'}</button>`;
          $('#subscribe', box).onclick = e => withBusy(e.currentTarget, async () => {
            try {
              const card = q.to_card ? formData($('#card-box', box)) : null;
              const r = await api('/api/subscriptions', { method: 'POST', body: { ...sel, card } });
              toast(`Suscripción activada: ${r.meals} menús reservados`);
              await refreshMe(); rerender();
            } catch (err) { $('#err', box).textContent = err.message; }
          });
        } catch (err) {
          if (my !== qToken) return;
          box.innerHTML = `<div class="form-error">${esc(err.message)}</div>`;
        }
      };
      drawPlans(); drawConfig();
      $$('.plan-card', root).forEach(c => c.onclick = () => { sel.plan = c.dataset.plan; drawPlans(); drawConfig(); });
      $('#config', root).addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.wd) { const d = Number(b.dataset.wd); sel.weekdays = sel.weekdays.includes(d) ? sel.weekdays.filter(x => x !== d) : [...sel.weekdays, d].sort(); }
        if (b.dataset.mt) sel.menu_type = b.dataset.mt;
        if (b.dataset.st) sel.start = b.dataset.st;
        drawConfig();
      });
      $$('[data-cancel-sub]', root).forEach(b => b.onclick = async () => {
        if (!await confirmBox('¿Cancelar la suscripción?', 'Se anularán los menús de los días que aún estén abiertos y su importe pagado por ti vuelve como saldo. Los días ya cerrados se mantienen.', 'Cancelar suscripción', true)) return;
        try { const r = await api(`/api/subscriptions/${b.dataset.cancelSub}/cancel`, { method: 'POST' }); toast(`Cancelada · ${r.cancelled} menús anulados${r.refunded ? ', ' + money(r.refunded) + ' a tu saldo' : ''}`); await refreshMe(); rerender(); }
        catch (e) { toast(e.message, 'err'); }
      });
    },
  };
}

// =====================================================================
export async function account({ rerender }) {
  await refreshMe();
  const u = state.me.user;
  const mine = (u.allergies || '').split(',').filter(Boolean);
  const html = `
    <div class="page-head"><div><h1>Mi cuenta</h1><p>${esc(u.email)} · ${esc(state.me.company.name)}</p></div></div>
    <div class="grid g2" style="align-items:start">
      <form class="card stack" id="profile">
        <h3>Perfil y alimentación</h3>
        <label class="f"><span>Nombre</span><input name="name" value="${esc(u.name)}"></label>
        <label class="f"><span>Alimentación</span><select name="diet">${Object.entries(USER_DIETS).map(([k, v]) => `<option value="${k}" ${u.diet === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <em>Se usa para que el chef te asigne platos en las suscripciones.</em></label>
        <div><span style="font-weight:600;font-size:.86rem">Alergias e intolerancias</span>
          <div class="row" style="gap:8px;margin-top:8px">${ALLERGENS.map(a => `<label class="chip outline check" style="padding:6px 12px"><input type="checkbox" data-al="${a}" ${mine.includes(a) ? 'checked' : ''}> ${a}</label>`).join('')}</div>
          <p class="muted small" style="margin-top:8px">Te avisamos al elegir un plato que las contenga. Cocinamos en un obrador donde se manipulan todos los alérgenos.</p></div>
        <div><button class="btn btn-ink">Guardar</button></div>
      </form>
      <form class="card stack" id="pw">
        <h3>Cambiar contraseña</h3>
        <label class="f"><span>Contraseña actual</span><input type="password" name="current_password" required></label>
        <label class="f"><span>Nueva contraseña</span><input type="password" name="new_password" minlength="8" required></label>
        <div class="form-error" id="pw-err"></div>
        <div><button class="btn btn-ghost">Cambiar contraseña</button></div>
      </form>
    </div>`;
  return {
    html,
    mount(root) {
      $('#profile', root).onsubmit = async e => {
        e.preventDefault();
        const d = formData(e.target);
        const allergies = $$('[data-al]', root).filter(x => x.checked).map(x => x.dataset.al);
        try { await api('/api/me', { method: 'PUT', body: { name: d.name, diet: d.diet, allergies } }); toast('Perfil guardado'); await refreshMe(); rerender(); }
        catch (err) { toast(err.message, 'err'); }
      };
      $('#pw', root).onsubmit = async e => {
        e.preventDefault();
        const d = formData(e.target);
        try { await api('/api/me', { method: 'PUT', body: d }); toast('Contraseña cambiada'); e.target.reset(); $('#pw-err', root).textContent = ''; }
        catch (err) { $('#pw-err', root).textContent = err.message; }
      };
    },
  };
}
