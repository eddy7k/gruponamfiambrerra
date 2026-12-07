// Cálculo de precios. Todos los importes en céntimos e IVA (10%) incluido.

function tierFor(size, tiers) {
  const sorted = [...tiers].sort((a, b) => a.min - b.min);
  let t = sorted[0];
  for (const x of sorted) if (size >= x.min) t = x;
  const idx = sorted.indexOf(t);
  return { ...t, next: sorted[idx + 1] || null };
}

function extrasTotal(extras, s) {
  let total = 0;
  for (const [k, qty] of Object.entries(extras || {})) {
    const e = s.extras[k];
    const q = Math.max(0, Math.min(5, parseInt(qty, 10) || 0));
    if (e && q) total += e.price * q;
  }
  return total;
}

function cleanExtras(extras, s) {
  const out = {};
  for (const [k, qty] of Object.entries(extras || {})) {
    const q = Math.max(0, Math.min(5, parseInt(qty, 10) || 0));
    if (s.extras[k] && q) out[k] = q;
  }
  return out;
}

/**
 * Precio de un menú para una persona de una empresa.
 * plan: dia | semanal | mensual   menuType: completo | ligero
 */
function priceMeal({ company, size, s, plan, menuType, extras }) {
  const tier = tierFor(size, s.tiers);
  const base = menuType === 'ligero' ? tier.ligero : tier.completo;
  const discount = (s.plans[plan] && s.plans[plan].discount) || 0;
  const unit = Math.round(base * (100 - discount) / 100);
  const ex = extrasTotal(extras, s);
  let companyCents = 0;
  if (company.billing_mode === 'company') companyCents = unit + (company.cover_extras ? ex : 0);
  else if (company.billing_mode === 'split') companyCents = Math.min(company.subsidy_cents || 0, unit) + (company.cover_extras ? ex : 0);
  const total = unit + ex;
  return {
    tier: tier.id, tierName: tier.name, base, discount, unit,
    extras: ex, total, company: companyCents, employee: total - companyCents,
  };
}

module.exports = { tierFor, priceMeal, extrasTotal, cleanExtras };
