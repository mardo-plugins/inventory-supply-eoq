import {lines, requireValue, value, integer, decimalUnits} from './values.js'
import {lot, discounts} from './lots.js'
import {reorder, newsvendor} from './normal.js'
import {classify, linePlan} from './operations.js'
import {explode} from './mrp.js'

export function planning(source, lang = 'inventory') {
  if (lang === 'bom') return {bom: explode(source)}
  const machine = lang === 'oee'
  const allowed = machine ? ['planned', 'run', 'ideal', 'total', 'good', 'available', 'demand'] :
    ['D', 'S', 'H', 'price', 'carry', 'p', 'days', 'd', 'L', 'sd', 'sL', 'service', 'Q', 'mean', 'sigma', 'cu', 'co']
  const fields = Object.create(null)
  const stations = []
  const tiers = []
  const skus = []
  lines(source, (key, args) => {
    if (key === 'station' && machine) {
      requireValue(args.length === 2, 'Use station name time.')
      stations.push({name: args[0], time: value(args[1], 'station time', true)})
    } else if (key === 'sku' && !machine) {
      requireValue(args.length >= 4, 'Use sku name price demand1 demand2 …')
      skus.push({name: args[0], price: value(args[1], 'price'),
        demand: args.slice(2).map(x => value(x, 'demand'))})
    } else if (key === 'tier' && !machine) {
      requireValue(args.length === 2, 'Use tier minimum price.')
      tiers.push({minimum: value(args[0], 'minimum'), price: value(args[1], 'price', true)})
    } else {
      requireValue(allowed.includes(key), 'Unknown field ' + key.slice(0, 40) + '.')
      requireValue(fields[key] === undefined && args.length === 1, 'Supply ' + key + ' once with one value.')
      fields[key] = machine && ['total', 'good', 'demand'].includes(key) ?
        integer(args[0], key, key === 'demand' ? 1 : 0) : value(args[0], key)
    }
  })
  if (machine) {
    requireValue(fields.available === undefined || fields.demand !== undefined, 'Supply demand for a takt study.')
    return {operations: linePlan(fields, stations)}
  }
  const result = {}
  const has = keys => keys.some(key => fields[key] !== undefined)
  const {D, S, H, carry, p, price, days = 250} = fields
  if (has(['days'])) {
    value(days, 'working days', true)
    requireValue(D !== undefined && fields.d === undefined, 'Use days with annual D and omit daily d.')
  }
  if (tiers.length) {
    requireValue(price === undefined, 'The first tier defines the base price. Omit price.')
    result.discount = discounts({D, S, H, carry}, tiers)
  } else requireValue(carry === undefined, 'A carrying rate requires price tiers.')
  if (has(['D', 'S', 'H', 'price', 'p']) || tiers.length) {
    const base = {D, S, H: H ?? carry * tiers[0]?.price, price: price ?? tiers[0]?.price}
    result.eoq = lot(base)
    if (p !== undefined) result.epq = lot({...base, d: fields.d, days, p})
  }
  if (has(['L', 'sd', 'sL', 'service', 'Q']) || has(['d']) && p === undefined) {
    let d = fields.d
    if (d === undefined && D !== undefined) {
      const {units: [annual, working]} = decimalUnits([D, days])
      d = Number(annual) / Number(working)
    }
    result.reorder = reorder({...fields, d, Q: fields.Q ?? result.discount?.best.q ?? result.eoq?.q})
  }
  if (has(['mean', 'sigma', 'cu', 'co'])) result.news = newsvendor(fields)
  if (skus.length) result.abc = classify(skus)
  requireValue(Object.keys(result).length > 0, 'Add lot, reorder, single-period or SKU data.')
  return result
}
