import { state, api, esc, money, go, $, $$, LOGO, toast, formData, withBusy, fmtDay, fmtShort, DIETS, dietBadge, plateArt, allergenTags, addDays } from './core.js';
import { refreshMe, homeFor } from './app.js';

function pubNav(solid = false) {
  const me = state.me?.user;
  return `<header class="pub-nav ${solid ? 'solid' : ''}"><div class="wrap">
    <a class="logo" href="#/">${LOGO}<span>fiambrera</span></a>
    <nav>
      <a href="#/" data-scroll="como">Cómo funciona</a>
      <a href="#/" data-scroll="menu">Menú</a>
      <a href="#/" data-scroll="tarifas">Tarifas</a>
      <a href="#/" data-scroll="pago">Quién paga</a>
      <a href="#/" data-scroll="zona">Zona de reparto</a>
    </nav>
    <div class="row">
      ${me ? `<a class="btn btn-lime btn-sm" href="#${homeFor(me)}">Ir a mi panel</a>`
        : `<a class="btn btn-ghost btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" href="#/login">Entrar</a>
           <a class="btn btn-lime btn-sm" href="#/alta">Alta de empresa</a>`}
    </div>
  </div></header>`;
}

function bindScroll(root) {
  $$('[data-scroll]', root).forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const el = document.getElementById('sec-' + a.dataset.scroll);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
    else go('/');
  }));
}

const BENTO = `<svg viewBox="0 0 420 340" aria-hidden="true">
  <rect x="10" y="30" width="400" height="300" rx="46" fill="#0A211B"/>
  <rect x="22" y="20" width="400" height="300" rx="46" fill="#D4F44A" stroke="#0E2B23" stroke-width="4" transform="translate(-12,0)"/>
  <rect x="34" y="40" width="200" height="260" rx="30" fill="#fff" stroke="#0E2B23" stroke-width="4"/>
  <g>
    <circle cx="90" cy="110" r="34" fill="#F6D365"/><circle cx="160" cy="95" r="26" fill="#FF8A5B"/>
    <circle cx="130" cy="160" r="40" fill="#FF5A36"/><circle cx="80" cy="200" r="22" fill="#1F9D61"/>
    <circle cx="180" cy="215" r="30" fill="#86B300"/><circle cx="110" cy="250" r="20" fill="#F6D365"/>
    <circle cx="175" cy="150" r="9" fill="#0E2B23"/><circle cx="70" cy="150" r="7" fill="#0E2B23"/><circle cx="150" cy="260" r="8" fill="#0E2B23"/>
  </g>
  <rect x="248" y="40" width="150" height="120" rx="26" fill="#FF5A36" stroke="#0E2B23" stroke-width="4"/>
  <g fill="#fff" opacity=".9"><circle cx="290" cy="85" r="14"/><circle cx="335" cy="110" r="18"/><circle cx="360" cy="75" r="10"/></g>
  <rect x="248" y="176" width="150" height="124" rx="26" fill="#fff" stroke="#0E2B23" stroke-width="4"/>
  <path d="M272 250c20-40 70-40 102 0" stroke="#1F9D61" stroke-width="12" fill="none" stroke-linecap="round"/>
  <circle cx="300" cy="215" r="12" fill="#86B300"/><circle cx="345" cy="222" r="9" fill="#F6D365"/>
</svg>`;

export async function landing() {
  const [info, menu] = await Promise.all([api('/api/public/info'), api('/api/public/menu')]);
  state.info = info;
  const s = info.settings;
  const tiers = [...s.tiers].sort((a, b) => a.min - b.min);
  const serviceDays = menu.days.filter(d => d.service);
  const firstDay = serviceDays.find(d => d.date >= info.now.date) || serviceDays[0];

  const marquee = ['Cocinado esta misma mañana', 'Solo en el Parque Tecnológico', 'Una factura al mes para tu empresa', 'Opción vegana todos los días', `Pide hasta las ${s.cutoff_time}`, 'Sin mínimo por persona'];
  const html = `
  ${pubNav()}
  <section class="hero">
    <div class="wrap">
      <div>
        <span class="chip lime">Solo empresas del Parque Tecnológico de Andalucía · Málaga</span>
        <h1 style="margin-top:22px">La comida de tu equipo, <em>recién hecha</em> y en la puerta de la oficina.</h1>
        <p class="lead">Cocinamos cada mañana en Málaga y salimos de ruta por el PTA a las ${esc(s.route_departure)}. Tu empresa decide quién paga: ella, cada persona o a medias. Cuantos más seáis, mejor precio.</p>
        <div class="row">
          <a class="btn btn-lime btn-lg" href="#/alta">Dar de alta mi empresa</a>
          <a class="btn btn-ghost btn-lg" href="#/" data-scroll="tarifas">Ver tarifas</a>
        </div>
        <div class="hero-facts">
          <div><b>${esc(s.cutoff_time)}</b><span>cierre de pedidos ${s.cutoff_mode === 'prev_day' ? 'del día anterior' : 'del mismo día'}</span></div>
          <div><b>${esc(s.delivery_window)}</b><span>ventana de entrega</span></div>
          <div><b>desde ${money(tiers[tiers.length - 1].completo)}</b><span>menú completo, IVA incl.</span></div>
        </div>
      </div>
      <div class="hero-art">
        ${BENTO}
        <div class="sticker">Hecho hoy<br>a las 7:30</div>
        <div class="ticket"><span class="muted">Ruta de hoy</span><b>${esc(s.route_departure)} → PTA</b>Entrega ${esc(s.delivery_window)}</div>
      </div>
    </div>
  </section>
  <div class="marquee"><div>${[...marquee, ...marquee].map(m => `<span>${esc(m)}</span>`).join('')}</div></div>

  <section class="section" id="sec-como"><div class="wrap">
    <div class="section-head"><span class="eyebrow">Cómo funciona</span><h2>Cuatro pasos y a comer</h2><p>Pensado para equipos: una cuenta para la empresa y una para cada persona.</p></div>
    <div class="grid g4">
      <div class="step"><span class="n">1</span><h3>La empresa se da de alta</h3><p class="muted">Comprobamos que estáis en el PTA y os incluimos en la ruta. Elegís cómo se paga.</p></div>
      <div class="step"><span class="n">2</span><h3>El equipo se une</h3><p class="muted">Cada persona crea su usuario con el código de la empresa, con su dieta y alergias.</p></div>
      <div class="step"><span class="n">3</span><h3>Pedís antes de las ${esc(s.cutoff_time)}</h3><p class="muted">Por días sueltos o con suscripción semanal o mensual (más barata). Se puede cambiar hasta el cierre.</p></div>
      <div class="step"><span class="n">4</span><h3>Repartimos por el parque</h3><p class="muted">Llegamos entre las ${esc(s.delivery_window)} con cada menú etiquetado con su nombre.</p></div>
    </div>
  </div></section>

  <section class="section" id="sec-menu" style="background:#fff;border-block:1px solid var(--line)"><div class="wrap">
    <div class="row between" style="align-items:flex-end;margin-bottom:30px">
      <div class="section-head" style="margin:0"><span class="eyebrow">Menú de la semana</span><h2>Cambia cada día. Siempre hay opción vegana.</h2><p>Cada día: 2 entrantes, 4 principales (carne, pescado, vegetariano y vegano) y 2 postres.</p></div>
      <div class="seg" id="menu-tabs">${serviceDays.map(d => `<button data-date="${d.date}" class="${d.date === firstDay?.date ? 'on' : ''}">${fmtDay(d.date)}</button>`).join('')}</div>
    </div>
    <div id="menu-view"></div>
  </div></section>

  <section class="section" id="sec-tarifas"><div class="wrap">
    <div class="section-head"><span class="eyebrow">Tarifas</span><h2>El precio baja según el tamaño de tu equipo</h2><p>La tarifa se calcula con las personas activas de tu empresa en Fiambrera y se actualiza sola. Precios por menú, IVA incluido, sin cuotas de alta.</p></div>
    <div class="row" style="margin-bottom:20px"><div class="seg" id="plan-seg">${Object.entries(s.plans).map(([k, p]) => `<button data-plan="${k}" class="${k === 'dia' ? 'on' : ''}">${p.label}${p.discount ? ` · −${p.discount}%` : ''}</button>`).join('')}</div></div>
    <div class="grid g4" id="tier-cards"></div>
    <div class="card" style="margin-top:22px">
      <div class="calc">
        <div>
          <h3>¿Cuántas personas sois?</h3>
          <input type="range" min="3" max="300" value="25" id="calc-size">
          <div class="row between"><span class="muted">3</span><b id="calc-size-label" style="font-size:1.3rem">25 personas</b><span class="muted">300</span></div>
          <p class="muted small" style="margin-top:12px">Ejemplo calculado con el plan seleccionado, si todo el equipo come 4 días por semana (≈ 17 menús al mes por persona).</p>
        </div>
        <div class="grid g2" id="calc-out"></div>
      </div>
    </div>
    <div class="grid g2" style="margin-top:22px">
      <div class="card flat"><h3>Planes</h3>
        <p class="muted"><b>Por día:</b> sin compromiso, pides los días que quieras. <b>Semanal (−${s.plans.semanal.discount}%):</b> eliges los días de la semana (mínimo ${s.plans.semanal.min_days}). <b>Mensual (−${s.plans.mensual.discount}%):</b> lo mismo durante 4 semanas.</p>
        <p class="muted" style="margin:0">Con suscripción, si no eliges plato antes del cierre, el chef te asigna uno según tu dieta y alergias. Si un día no vienes, cancélalo antes de las ${esc(s.cutoff_time)} y te lo devolvemos como saldo.</p></div>
      <div class="card flat"><h3>Extras</h3>
        <table class="t">${Object.values(s.extras).map(e => `<tr><td>${esc(e.label)}</td><td class="right"><b>${money(e.price)}</b></td></tr>`).join('')}</table>
        <p class="muted small" style="margin:10px 0 0">Reparto incluido a partir de ${s.min_meals_route} menús por empresa y día. Por debajo, ${money(s.small_delivery_fee)} de reparto en la factura de la empresa.</p></div>
    </div>
  </div></section>

  <section class="section" id="sec-pago" style="background:var(--ink);color:#fff"><div class="wrap">
    <div class="section-head"><span class="eyebrow" style="color:var(--lime)">Quién paga</span><h2>Tú decides cómo se paga en tu empresa</h2><p style="color:#A9C2B7">Se puede cambiar en cualquier momento desde el panel de empresa.</p></div>
    <div class="grid g3">
      <div class="card"><span class="chip ink">Beneficio completo</span><h3 style="margin-top:12px">La empresa paga todo</h3><p class="muted">Una factura mensual con todos los menús del equipo. Las personas solo eligen y comen. Opcionalmente, la empresa también cubre los extras.</p></div>
      <div class="card card-lime"><span class="chip ink">El más popular</span><h3 style="margin-top:12px">A medias</h3><p>La empresa subvenciona una cantidad fija por menú (por ejemplo 5 €) y cada persona paga la diferencia con tarjeta o saldo.</p></div>
      <div class="card"><span class="chip ink">Sin coste para la empresa</span><h3 style="margin-top:12px">Cada persona paga lo suyo</h3><p class="muted">La empresa solo da acceso a su equipo para que disfrute de la tarifa por volumen. Cada persona paga sus pedidos.</p></div>
    </div>
  </div></section>

  <section class="section" id="sec-zona"><div class="wrap">
    <div class="grid g2" style="align-items:center;gap:50px">
      <div>
        <span class="eyebrow">Zona de reparto</span>
        <h2>Solo el Parque Tecnológico de Andalucía</h2>
        <p class="muted" style="font-size:1.07rem">Hacemos una única ruta, así la comida llega recién hecha y a su hora. Por eso solo trabajamos con empresas con sede en el PTA (CP ${esc(s.pta_postal_code)}, Campanillas, Málaga).</p>
        <div class="row" style="gap:8px">${s.pta_streets.map(x => `<span class="chip outline">${esc(x)}</span>`).join('')}</div>
      </div>
      <div class="card card-ink" style="padding:0;overflow:hidden">
        <svg viewBox="0 0 500 340" aria-label="Esquema de la ruta">
          <rect width="500" height="340" fill="#0E2B23"/>
          <path d="M40 300 C 120 250, 90 160, 190 150 S 330 60, 460 70" stroke="#2A5A4A" stroke-width="26" fill="none" stroke-linecap="round"/>
          <path d="M40 300 C 120 250, 90 160, 190 150 S 330 60, 460 70" stroke="#D4F44A" stroke-width="4" stroke-dasharray="10 10" fill="none"/>
          <path d="M190 150 L 230 290 M 330 95 L 360 250 M 110 230 L 260 220" stroke="#2A5A4A" stroke-width="14" stroke-linecap="round"/>
          ${[[40, 300, 'Cocina'], [120, 238, ''], [190, 150, ''], [262, 120, ''], [330, 95, ''], [460, 70, ''], [230, 285, ''], [355, 245, '']].map(([x, y, l], i) => `<circle cx="${x}" cy="${y}" r="${i ? 10 : 16}" fill="${i ? '#fff' : '#FF5A36'}" stroke="#0E2B23" stroke-width="3"/>${l ? `<text x="${x + 22}" y="${y + 5}" fill="#fff" font-size="15" font-weight="700" font-family="system-ui">${l} · salida ${esc(s.route_departure)}</text>` : ''}`).join('')}
        </svg>
      </div>
    </div>
  </div></section>

  <section class="section" style="background:#fff;border-top:1px solid var(--line)"><div class="wrap faq">
    <div class="section-head"><span class="eyebrow">Preguntas frecuentes</span><h2>Lo que nos suelen preguntar</h2></div>
    <details><summary>¿Hasta qué hora se puede pedir?</summary><p>Hasta las ${esc(s.cutoff_time)} ${s.cutoff_mode === 'prev_day' ? 'del día laborable anterior' : 'del mismo día'}. A partir de ahí cerramos para terminar de cocinar, etiquetar y salir de ruta a las ${esc(s.route_departure)}. Hasta el cierre puedes cambiar platos o cancelar.</p></details>
    <details><summary>¿Puedo pedir solo para mí, sin empresa?</summary><p>No. Fiambrera es un servicio solo para empresas del Parque Tecnológico. Si tu empresa todavía no está, pide a la persona de RR. HH. u oficina que la dé de alta: tarda dos minutos.</p></details>
    <details><summary>¿Cómo se calcula el precio de mi empresa?</summary><p>Según las personas activas de tu empresa en Fiambrera: ${tiers.map((t, i) => `${t.name} (${t.min}${tiers[i + 1] ? '–' + (tiers[i + 1].min - 1) : '+'} personas)`).join(', ')}. Al pasar de tramo, el precio nuevo se aplica a los pedidos siguientes.</p></details>
    <details><summary>¿Qué pasa con las alergias?</summary><p>Cada plato indica sus alérgenos. Si los indicas en tu perfil, te avisamos al elegir y el chef no te asignará platos con ellos en las suscripciones.</p></details>
    <details><summary>¿Cómo se factura?</summary><p>La parte que paga la empresa se agrupa en una factura mensual. La parte de cada persona se paga al hacer el pedido con tarjeta o con saldo de cancelaciones.</p></details>
  </div></section>

  <footer class="footer"><div class="wrap row between">
    <a class="logo" href="#/">${LOGO}<span>fiambrera</span></a>
    <span>Comida fresca para equipos del Parque Tecnológico de Andalucía · Proyecto local de demostración</span>
  </div></footer>`;

  return {
    html,
    mount(root) {
      bindScroll(root);
      const renderMenu = date => {
        const d = menu.days.find(x => x.date === date);
        const all = d?.menu ? [...d.menu.starters.map(x => [x, 'Entrante']), ...d.menu.mains.map(x => [x, 'Principal']), ...d.menu.desserts.map(x => [x, 'Postre'])] : [];
        $('#menu-view', root).innerHTML = all.length ? `<div class="menu-day">${all.map(([x, cat]) => `
          <div class="dish"><div class="plate">${plateArt(x)}</div>
            <div class="row between"><span class="eyebrow">${cat}</span>${dietBadge(x.diet)}</div>
            <h4>${esc(x.name)}</h4><p>${esc(x.description)}</p>
            <div class="row" style="gap:4px;margin-top:auto">${allergenTags(x.allergens)}${x.kcal ? `<span class="allergen">${x.kcal} kcal</span>` : ''}</div>
          </div>`).join('')}</div>` : '<div class="empty">No hay menú publicado para ese día.</div>';
      };
      if (firstDay) renderMenu(firstDay.date);
      $$('#menu-tabs button', root).forEach(b => b.onclick = () => { $$('#menu-tabs button', root).forEach(x => x.classList.toggle('on', x === b)); renderMenu(b.dataset.date); });

      let plan = 'dia';
      const disc = () => s.plans[plan].discount;
      const p = cents => Math.round(cents * (100 - disc()) / 100);
      const renderTiers = () => {
        $('#tier-cards', root).innerHTML = tiers.map((t, i) => `
          <div class="card price-card ${i === 1 ? 'hl' : ''}">
            <div class="row between"><h3 style="margin:0">${esc(t.name)}</h3><span class="chip ${i === 1 ? 'lime' : ''}">${t.min}${tiers[i + 1] ? '–' + (tiers[i + 1].min - 1) : '+'} personas</span></div>
            <div><span class="big">${money(p(t.completo))}</span><div class="muted small">menú completo</div></div>
            <div><b>${money(p(t.ligero))}</b> <span class="muted small">menú ligero (principal + postre)</span></div>
          </div>`).join('');
      };
      const renderCalc = () => {
        const n = Number($('#calc-size', root).value);
        $('#calc-size-label', root).textContent = `${n} personas`;
        let t = tiers[0]; for (const x of tiers) if (n >= x.min) t = x;
        const month = n * 17 * p(t.completo);
        $('#calc-out', root).innerHTML = `
          <div class="card card-ink tight kpi"><span>Tarifa</span><b>${esc(t.name)}</b><span>${money(p(t.completo))} / menú completo</span></div>
          <div class="card card-lime tight kpi"><span>Estimación mensual</span><b>${money(month).replace(/,\d\d/, '')}</b><span>${(n * 17).toLocaleString('es-ES')} menús al mes</span></div>`;
      };
      renderTiers(); renderCalc();
      $('#calc-size', root).oninput = renderCalc;
      $$('#plan-seg button', root).forEach(b => b.onclick = () => { plan = b.dataset.plan; $$('#plan-seg button', root).forEach(x => x.classList.toggle('on', x === b)); renderTiers(); renderCalc(); });
    },
  };
}

// ---------------------------------------------------------------------
export async function login() {
  if (state.me) { go(homeFor(state.me.user)); return { html: '' }; }
  const demo = [
    ['lucia@orbital.demo', 'Lucía · empleada (paga la empresa)'],
    ['pablo@brisa.demo', 'Pablo · empleado (a medias, alérgico al marisco)'],
    ['diego@verdial.demo', 'Diego · empleado vegano (paga él)'],
    ['rrhh@orbital.demo', 'Raquel · responsable de Orbital'],
    ['ana@brisa.demo', 'Ana · responsable de Brisa'],
    ['admin@fiambrera.local', 'Cocina · administración'],
  ];
  return {
    html: `${pubNav(true)}
    <div class="auth"><div class="card">
      <h2>Entrar</h2>
      <p class="muted">Accede con tu usuario personal o el de tu empresa.</p>
      <form id="f" class="stack">
        <label class="f"><span>Email</span><input name="email" type="email" autocomplete="username" required></label>
        <label class="f"><span>Contraseña</span><input name="password" type="password" autocomplete="current-password" required></label>
        <div class="form-error" id="err"></div>
        <button class="btn btn-ink btn-block btn-lg">Entrar</button>
      </form>
      <p class="muted small center" style="margin-top:16px">¿Tu empresa no está? <a href="#/alta">Dala de alta</a> · ¿Tienes un código de empresa? <a href="#/unirse">Únete</a></p>
      <hr>
      <div class="demo-users stack">
        <span class="eyebrow">Usuarios de prueba (contraseña demo1234 · admin1234 para cocina)</span>
        ${demo.map(([e, l]) => `<button type="button" data-email="${e}"><span>${l}</span><span class="muted mono small">${e}</span></button>`).join('')}
      </div>
    </div></div>`,
    mount(root) {
      bindScroll(root);
      const f = $('#f', root);
      const submit = async () => {
        $('#err', root).textContent = '';
        try {
          const r = await api('/api/auth/login', { method: 'POST', body: formData(f) });
          await refreshMe();
          go(homeFor(r.user));
        } catch (e) { $('#err', root).textContent = e.message; }
      };
      f.onsubmit = e => { e.preventDefault(); withBusy(f.querySelector('button'), submit); };
      $$('[data-email]', root).forEach(b => b.onclick = () => {
        f.email.value = b.dataset.email;
        f.password.value = b.dataset.email.startsWith('admin') ? 'admin1234' : 'demo1234';
        submit();
      });
    },
  };
}

// ---------------------------------------------------------------------
export async function signupCompany() {
  const info = state.info || await api('/api/public/info');
  const s = info.settings;
  return {
    html: `${pubNav(true)}
    <div class="auth wide"><div class="card">
      <span class="eyebrow">Alta de empresa</span>
      <h2>Trae Fiambrera a tu oficina del PTA</h2>
      <p class="muted">Solo empresas con sede en el Parque Tecnológico de Andalucía (CP ${esc(s.pta_postal_code)}). Revisamos cada alta antes de activarla.</p>
      <form id="f" class="stack">
        <div class="grid g2">
          <label class="f"><span>Nombre de la empresa</span><input name="name" required placeholder="Mi Empresa S.L."></label>
          <label class="f"><span>CIF</span><input name="cif" required placeholder="B12345678"></label>
          <label class="f"><span>Calle (Parque Tecnológico)</span><select name="street" required><option value="">Elige la calle…</option>${s.pta_streets.map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
          <div class="grid g2" style="gap:12px">
            <label class="f"><span>Número</span><input name="street_number" placeholder="12"></label>
            <label class="f"><span>Código postal</span><input name="postal_code" value="${esc(s.pta_postal_code)}" required></label>
          </div>
          <label class="f"><span>Edificio, planta, oficina</span><input name="building" placeholder="Edif. Centauro, planta 1"></label>
          <label class="f"><span>Teléfono de recepción</span><input name="phone" placeholder="952 000 000"></label>
          <label class="f"><span>¿Cuántas personas sois en la oficina?</span><input name="declared_size" type="number" min="3" value="20" required><em>Mínimo 3. La tarifa se calcula con las personas que se den de alta.</em></label>
          <label class="f"><span>Dominio de email corporativo (opcional)</span><input name="email_domain" placeholder="miempresa.com"><em>Si lo indicas, solo se podrán unir emails de ese dominio.</em></label>
        </div>
        <hr>
        <h3>Persona responsable</h3>
        <div class="grid g3">
          <label class="f"><span>Nombre</span><input name="admin_name" required></label>
          <label class="f"><span>Email</span><input name="admin_email" type="email" required></label>
          <label class="f"><span>Contraseña</span><input name="admin_password" type="password" minlength="8" required></label>
        </div>
        <div class="form-error" id="err"></div>
        <div class="row between"><span class="muted small">Al enviar, la empresa queda pendiente de aprobación.</span><button class="btn btn-lime btn-lg">Solicitar alta</button></div>
      </form>
    </div></div>`,
    mount(root) {
      bindScroll(root);
      const f = $('#f', root);
      f.onsubmit = e => {
        e.preventDefault();
        withBusy(f.querySelector('button.btn-lime'), async () => {
          $('#err', root).textContent = '';
          const d = formData(f);
          try {
            await api('/api/auth/register-company', { method: 'POST', body: {
              company: { name: d.name, cif: d.cif, street: d.street, street_number: d.street_number, postal_code: d.postal_code, building: d.building, phone: d.phone, declared_size: d.declared_size, email_domain: d.email_domain },
              admin: { name: d.admin_name, email: d.admin_email, password: d.admin_password },
            } });
            await refreshMe();
            toast('Solicitud enviada. Te avisaremos al aprobarla.');
            go('/empresa');
          } catch (err) { $('#err', root).textContent = err.message; window.scrollTo({ top: 0, behavior: 'smooth' }); }
        });
      };
    },
  };
}

// ---------------------------------------------------------------------
export async function join({ params }) {
  let company = null, error = '';
  if (params.code) {
    try { company = await api('/api/public/join/' + encodeURIComponent(params.code)); }
    catch (e) { error = e.message; }
  }
  const html = `${pubNav(true)}
    <div class="auth"><div class="card">
      <span class="eyebrow">Únete a tu equipo</span>
      ${company ? `<h2>Únete a ${esc(company.name)}</h2>
        <p class="muted">Crea tu usuario personal para pedir tu menú cada día.${company.email_domain ? ` Usa tu email <b>@${esc(company.email_domain)}</b>.` : ''}</p>
        <form id="f" class="stack">
          <label class="f"><span>Nombre y apellidos</span><input name="name" required></label>
          <label class="f"><span>Email</span><input name="email" type="email" required placeholder="${company.email_domain ? 'nombre@' + esc(company.email_domain) : ''}"></label>
          <label class="f"><span>Contraseña</span><input name="password" type="password" minlength="8" required></label>
          <label class="f"><span>Alimentación</span><select name="diet"><option value="omni">Como de todo</option><option value="vegetariano">Vegetariana</option><option value="vegano">Vegana</option></select></label>
          <div class="form-error" id="err"></div>
          <button class="btn btn-lime btn-block btn-lg">Crear mi usuario</button>
        </form>`
      : `<h2>Introduce el código de tu empresa</h2>
        <p class="muted">Te lo da la persona responsable de Fiambrera en tu empresa (6 caracteres).</p>
        <form id="code" class="stack">
          <input name="code" required maxlength="6" style="font:800 1.6rem var(--mono);letter-spacing:.3em;text-transform:uppercase;text-align:center" placeholder="ABC123">
          <div class="form-error">${esc(error)}</div>
          <button class="btn btn-ink btn-block btn-lg">Continuar</button>
          <p class="muted small center">Prueba con <b class="mono">ORB7K2</b> (Orbital Sistemas)</p>
        </form>`}
    </div></div>`;
  return {
    html,
    mount(root) {
      bindScroll(root);
      const c = $('#code', root);
      if (c) c.onsubmit = e => { e.preventDefault(); go('/unirse/' + c.code.value.trim().toUpperCase()); };
      const f = $('#f', root);
      if (f) f.onsubmit = e => {
        e.preventDefault();
        withBusy(f.querySelector('button'), async () => {
          try {
            await api('/api/auth/join', { method: 'POST', body: { ...formData(f), code: params.code } });
            await refreshMe();
            toast('¡Bienvenida/o! Ya puedes pedir.');
            go('/pedir');
          } catch (err) { $('#err', root).textContent = err.message; }
        });
      };
    },
  };
}
