import {requireValue, value, integer, id, decimalUnits} from './values.js'

export function classify(skus) {
  requireValue(skus.length > 0 && skus.length <= 1000, 'Use 1–1,000 SKUs.')
  const seen = new Set()
  const {units, scale} = decimalUnits(skus.flatMap(({name, price, demand}) => {
    id(name)
    requireValue(!seen.has(name), 'Duplicate SKU ' + name + '.')
    seen.add(name)
    requireValue(demand.length >= 2 && demand.length <= 120 && demand.length === skus[0].demand.length,
      'Use the same 2–120 demand periods for every SKU.')
    return [value(price, 'price'), ...demand.map(x => value(x, 'period demand'))]
  }))
  const periods = BigInt(skus[0].demand.length)
  let cursor = 0
  const rows = skus.map(({name, demand}) => {
    const price = units[cursor++]
    let sum = 0n
    let squares = 0n
    for (let i = 0; i < demand.length; i++) {
      const x = units[cursor++]
      sum += x
      squares += x * x
    }
    // Population CV² = (n Σx² − (Σx)²) / (Σx)². Compare before rounding.
    const squared = sum * sum
    const spread = periods * squares - squared
    const mean = Number(sum) / Number(periods * scale)
    const cv = sum ? Math.sqrt(Number(spread) / Number(squared)) : null
    const xyz = !sum || spread > squared ? 'Z' : 4n * spread > squared ? 'Y' : 'X'
    return {name, revenue: sum * price, mean, cv, xyz}
  })
  rows.sort((a, b) => a.revenue === b.revenue ? (a.name < b.name ? -1 : 1) : a.revenue > b.revenue ? -1 : 1)
  const total = rows.reduce((s, row) => s + row.revenue, 0n)
  requireValue(total > 0n, 'At least one SKU needs sales.')
  const matrix = {AX: [], AY: [], AZ: [], BX: [], BY: [], BZ: [], CX: [], CY: [], CZ: []}
  const moneyScale = Number(scale * scale)
  let running = 0n
  for (const row of rows) {
    row.abc = 5n * running < 4n * total ? 'A' : 20n * running < 19n * total ? 'B' : 'C'
    running += row.revenue
    row.share = Number(row.revenue) / Number(total) * 100
    row.cumulative = Number(running) / Number(total) * 100
    row.revenue = Number(row.revenue) / moneyScale
    matrix[row.abc + row.xyz].push(row.name)
  }
  return {rows, total: Number(total) / moneyScale, matrix}
}

export function linePlan({planned, run, ideal, total, good, available = planned, demand}, stations) {
  const metrics = {}
  if ([planned, run, ideal, total, good].some(v => v !== undefined)) {
    value(planned, 'planned time', true)
    value(run, 'run time')
    value(ideal, 'ideal time per unit', true)
    integer(total, 'total units')
    integer(good, 'good units')
    const {units: [standard, runtime]} = decimalUnits([ideal, run])
    requireValue(run <= planned && good <= total && standard * BigInt(total) <= runtime,
      'Check run time, good count and ideal speed. OEE factors cannot exceed one.')
    const availability = run / planned
    const performance = run === 0 ? 0 : Number(standard * BigInt(total)) / Number(runtime)
    const quality = total === 0 ? 0 : good / total
    metrics.oee = {availability, performance, quality, overall: availability * performance * quality}
  }
  if (stations.length || demand !== undefined || available !== undefined && planned === undefined) {
    value(available, 'available time', true)
    integer(demand, 'target demand', 1)
    requireValue(stations.length > 0 && stations.length <= 64, 'Supply 1–64 station times.')
    const seen = new Set()
    for (const station of stations) {
      id(station.name)
      requireValue(!seen.has(station.name), 'Duplicate station name.')
      seen.add(station.name)
      value(station.time, 'station time', true)
    }
    const cycle = Math.max(...stations.map(s => s.time))
    const bottlenecks = stations.filter(s => s.time === cycle).map(s => s.name)
    const {scale, units: [windowTime, slowest, ...times]} = decimalUnits([available, cycle, ...stations.map(s => s.time)])
    const takt = Number(windowTime) / Number(scale * BigInt(demand))
    const workTime = times.reduce((sum, t) => sum + t, 0n)
    const work = Number(workTime) / Number(scale)
    const required = workTime * BigInt(demand)
    const minimum = Number((required + windowTime - 1n) / windowTime)
    const capacity = Number(windowTime / slowest)
    requireValue(Number.isSafeInteger(minimum) && Number.isSafeInteger(capacity), 'Scale time units or demand to keep counts exact.')
    const loads = stations.map((s, i) => {
      const needed = times[i] * BigInt(demand)
      return {...s, load: Number(needed) / Number(windowTime), overloaded: needed > windowTime}
    })
    metrics.line = {takt, work, cycle, bottlenecks, minimum, capacity, demand, stations: loads,
      balance: Number(workTime) / Number(slowest * BigInt(stations.length)), meetsDemand: capacity >= demand}
  }
  requireValue(metrics.oee || metrics.line, 'Add OEE inputs or a line with a demand target.')
  return metrics
}
