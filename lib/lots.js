import {requireValue, value, decimalUnits} from './values.js'

// Relative to the analytic minimum, the two variable costs are C/r and C*r.
// Sharing C keeps their equality exact even when the optimal lot is irrational.
export function costAt(model, q) {
  requireValue(Number.isFinite(q) && q > 0, 'Use a positive lot size.')
  const ratio = q / model.optimum
  const ordering = model.component / ratio
  const holding = model.component * ratio
  const purchase = model.D * model.price
  return {ordering, holding, purchase, total: ordering + holding + purchase}
}

export function lot({D, S, H, d, p, days = 250, price = 0}, minimum = 0) {
  value(D, 'annual demand D', true)
  value(S, 'order cost S', true)
  value(H, 'unit holding cost H', true)
  value(price, 'unit price')
  value(minimum, 'tier minimum')
  let buildup = 1
  if (p !== undefined) {
    if (d === undefined) value(days, 'working days', true)
    else value(d, 'daily demand d', true)
    value(p, 'production rate p', true)
    // Compare production and demand over the same interval. Rounding D/days
    // first can make equality look like a very small positive margin.
    const {scale, units: [rate, duration, demand]} = decimalUnits([p, d === undefined ? days : 1, d ?? D])
    const output = rate * duration
    const margin = output - demand * scale
    requireValue(margin > 0n, 'Production rate p must exceed demand d.')
    buildup = Number(margin) / Number(output)
  }
  const effective = H * buildup
  const optimum = Math.sqrt(2 * D * S / effective)
  const component = Math.sqrt(D * S * effective / 2)
  const q = Math.max(minimum, optimum)
  const model = {D, S, H, price, minimum, buildup, optimum, component, q,
    orders: D / q, peak: q * buildup, average: q * buildup / 2}
  return {...model, cost: costAt(model, q)}
}

export function discounts({D, S, H, carry}, tiers) {
  requireValue(tiers.length > 0 && tiers.length <= 64, 'Use 1–64 price tiers.')
  requireValue((H === undefined) !== (carry === undefined), 'Choose H or a carrying rate for tiers.')
  if (carry !== undefined) value(carry, 'carrying rate', true)
  requireValue(tiers[0].minimum === 0, 'Start price tiers at zero.')
  for (let i = 0; i < tiers.length; i++) {
    const {minimum, price} = tiers[i]
    value(minimum, 'minimum')
    value(price, 'price', true)
    if (i) requireValue(minimum > tiers[i - 1].minimum && price <= tiers[i - 1].price,
      'Tier minimums must increase and unit prices cannot rise.')
  }
  const candidates = []
  for (let i = 0; i < tiers.length; i++) {
    const {minimum, price} = tiers[i]
    const plan = lot({D, S, H: H ?? carry * price, price}, minimum)
    // The upper bound belongs to the next tier. Compare 2DS with H × bound²
    // before taking a square root so equal decimal breakpoints stay exclusive.
    if (i + 1 < tiers.length) {
      const upper = tiers[i + 1].minimum
      const {scale, units: [annual, fixed, rate, unit, bound]} =
        decimalUnits([D, S, H ?? carry, H === undefined ? price : 1, upper])
      if (2n * annual * fixed * scale * scale >= rate * unit * bound * bound || plan.q >= upper) continue
    }
    candidates.push(plan)
  }
  const best = candidates.reduce((a, b) => b.cost.total < a.cost.total ? b : a)
  return {best, candidates}
}
