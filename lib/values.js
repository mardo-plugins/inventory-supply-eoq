export function requireValue(ok, message) {
  if (!ok) throw new Error(message)
}

export function value(input, field, positive = false) {
  if (typeof input === 'string') {
    requireValue(/^([0-9]+(\.[0-9]+)?|\.[0-9]+)$/.test(input), 'Expected a nonnegative decimal for ' + field + '.')
    input = Number(input)
  }
  requireValue(Number.isFinite(input) && input <= 1e12 && (input >= 1e-9 || !positive && input === 0),
    'Check ' + field + '. Use ' + (positive ? 'a positive' : 'a nonnegative') + ' value up to 10¹².')
  return input
}

export function integer(input, field, min = 0, max = 1000000000) {
  const x = value(input, field)
  const fractional = typeof input === 'string' && /\.[0-9]*[1-9]/.test(input)
  requireValue(!fractional && Number.isSafeInteger(x) && x >= min && x <= max,
    field + ' must be an integer from ' + min + ' to ' + max + '.')
  return x
}

// Align validated decimals before comparing products, sums or thresholds.
// String(number) may use scientific notation even for ordinary decimal input.
export function decimalUnits(values) {
  if (values.every(Number.isSafeInteger)) return {scale: 1n, units: values.map(BigInt)}
  const parts = values.map(v => {
    const [mantissa, exponent = 0] = String(v).split('e')
    const [whole, decimal = ''] = mantissa.split('.')
    return {digits: BigInt(whole + decimal), places: decimal.length - Number(exponent)}
  })
  const places = parts.reduce((max, p) => Math.max(max, p.places), 0)
  return {scale: 10n ** BigInt(places),
    units: parts.map(p => p.digits * 10n ** BigInt(places - p.places))}
}

export function id(text) {
  requireValue(typeof text === 'string' && /^[\p{L}\p{N}][\p{L}\p{M}\p{N}_.&-]{0,17}$/u.test(text),
    'Use an identifier of 1–18 letters, numbers, dots, underscores, hyphens or &.')
  return text
}

export function lines(source, apply) {
  requireValue(source.length <= 96000, 'Split this study into smaller blocks.')
  const all = source.split('\n')
  for (let i = 0; i < all.length; i++) {
    const row = all[i].trim()
    if (!row || row.startsWith('#')) continue
    const [key, ...args] = row.split(/\s+/)
    try { apply(key, args) } catch (error) { throw new Error('Line ' + (i + 1) + ' · ' + error.message) }
  }
}
