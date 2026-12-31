import {requireValue, value} from './values.js'

// libm exp/log may differ by an ulp between JS engines. Reduce to a short
// interval and use fixed arithmetic so even unrounded audits are portable.
const ln2High = 0.6931471803691238
const ln2Low = 1.9082149292705877e-10

function density(x) {
  if (Math.abs(x) >= 39) return 0
  const exponent = -0.5 * x * x
  const power = Math.round(exponent / Math.LN2)
  const t = (exponent - power * ln2High) - power * ln2Low
  let exp = 1
  for (let k = 17; k >= 1; k--) exp = 1 + t * exp / k
  return exp / Math.sqrt(2 * Math.PI) * (2 ** power)
}

function logProbability(p) {
  let power = 0
  while (p < Math.SQRT1_2) {
    p *= 2
    power--
  }
  const t = (p - 1) / (p + 1)
  let series = 0
  for (let k = 25; k >= 1; k -= 2) series = 1 / k + t * t * series
  return power * ln2High + (power * ln2Low + 2 * t * series)
}

// Compute the small tail directly. In the center integrate using the positive
// series for (Phi(x) - 1/2) / phi(x). In the tail use Laplace's continued fraction.
export function normalCDF(x) {
  requireValue(Number.isFinite(x), 'Expected a finite normal deviate.')
  const a = Math.abs(x)
  let tail
  if (a < 1.6) {
    let term = a
    let sum = term
    for (let k = 3; k <= 101; k += 2) {
      term *= a * a / k
      if (sum + term === sum) break
      sum += term
    }
    tail = 0.5 - density(a) * sum
  } else {
    let ratio = 0
    for (let k = 160; k > 0; k--) ratio = k / (a + ratio)
    tail = density(a) / (a + ratio)
  }
  return x < 0 ? tail : 1 - tail
}

function horner(coefficients, x) {
  return coefficients.reduce((sum, coefficient) => sum * x + coefficient)
}

// Acklam's rational initial estimate, refined on the smaller tail by Halley.
export function quantile(p) {
  requireValue(p > 0 && p < 1 && Number.isFinite(p), 'Probability must be strictly between zero and one.')
  const tail = Math.min(p, 1 - p)
  let x
  if (tail < 0.02425) {
    const t = Math.sqrt(-2 * logProbability(tail))
    x = horner([-0.007784894002430293, -0.3223964580411365, -2.400758277161838,
      -2.549732539343734, 4.374664141464968, 2.938163982698783], t) /
      horner([0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416, 1], t)
  } else {
    const t = tail - 0.5
    const s = t * t
    x = t * horner([-39.69683028665376, 220.9460984245205, -275.9285104469687,
      138.357751867269, -30.66479806614716, 2.506628277459239], s) /
      horner([-54.47609879822406, 161.5858368580409, -155.6989798598866,
        66.80131188771972, -13.28068155288572, 1], s)
  }
  const error = (normalCDF(x) - tail) / density(x)
  x -= error / (1 + 0.5 * x * error)
  return p > 0.5 ? -x : x
}

export function reorder({d, L, sd = 0, sL = 0, service = 0.95, Q}) {
  value(d, 'daily demand', true)
  value(L, 'lead time')
  value(sd, 'daily demand deviation')
  value(sL, 'lead time deviation')
  if (Q !== undefined) requireValue(Number.isFinite(Q) && Q > 0, 'Use a positive order quantity.')
  const z = quantile(service)
  const deviation = Math.sqrt(L * sd * sd + d * d * sL * sL)
  const safety = z * deviation
  const point = d * L + safety
  const shortage = deviation * (density(z) - z * normalCDF(-z))
  const fillRate = Q === undefined ? null : Math.max(0, 1 - shortage / Q)
  return {d, L, deviation, z, safety, point, shortage, target: service, cycleService: deviation ? service : 1,
    fillRate, Q: Q ?? null}
}

export function newsvendor({mean, sigma, cu, co}) {
  value(mean, 'mean')
  value(sigma, 'sigma')
  value(cu, 'underage cost', true)
  value(co, 'overage cost', true)
  const fractile = cu / (cu + co)
  // Use symmetry when the upper tail is very small.
  const z = cu > co ? -quantile(co / (cu + co)) : quantile(fractile)
  const raw = mean + sigma * z
  const quantity = Math.max(0, raw)
  const achieved = sigma === 0 ? 1 : normalCDF((quantity - mean) / sigma)
  return {mean, sigma, fractile, z, raw, quantity, achieved}
}
