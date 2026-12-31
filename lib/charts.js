import {sheet, rect, path, label, number, ink, muted, teal, orange, pale} from './art.js'
import {decimalUnits} from './values.js'

export const pct = x => number(x * 100, 2) + '%'

function dots(x, y, color) {
  return `<circle cx="${number(x)}" cy="${number(y)}" r="5" fill="${color}" stroke="#FCFDFD" stroke-width="2"/>`
}

function stats(values) {
  const body = []
  values.forEach(([name, value], i) => {
    const x = 36 + i * 210
    const size = Math.min(22, Math.floor(278 / String(value).length))
    body.push(rect(x, 126, 198, 69, '#EDF4F5', 6), label(x + 14, 149, name, 12, muted),
      label(x + 14, 180, value, size, ink, 'start', 700))
  })
  return body
}

export function sawtooth(plan) {
  const policy = plan.reorder
  const q = policy?.Q ?? plan.discount?.best.q ?? plan.eoq.q
  const safety = policy?.safety ?? 0
  let multiple = false
  let fraction = 0
  if (policy && policy.L > 0) {
    // Remove open lots before plotting on-hand stock. At a whole number of
    // cycles, mark the order just after receipt, even for decimal quantities.
    const {scale, units: [days, daily, quantity]} = decimalUnits([policy.L, policy.d, q])
    const lead = days * daily
    const lot = quantity * scale
    multiple = lead > lot
    fraction = Number(lead % lot || lot) / Number(lot)
  }
  const body = stats([['ORDER QUANTITY', number(q)], ['SAFETY STOCK', number(safety)],
    ['REORDER POINT', policy ? number(policy.point) : '—'], ['CYCLE DAYS', policy ? number(q / policy.d) : '—']])
  const x0 = 82
  const period = 250
  const base = 435
  const top = 234
  const yOrder = base - (base - top) * fraction
  body.push(label(x0, 219, 'ON HAND  /  UNITS', 11, muted),
    path('M82 234H832 M82 435H832', pale, 1.5),
    label(82, 464, 'Receipt 1', 13, muted), label(332, 464, 'Receipt 2', 13, muted, 'middle'),
    label(582, 464, 'Receipt 3', 13, muted, 'middle'), label(832, 464, 'Receipt 4', 13, muted, 'end'))
  if (policy) body.push(path('M82 ' + number(yOrder) + 'H832', orange, 1.8, '7 5'))
  for (let i = 0; i < 3; i++) {
    const left = x0 + period * i
    body.push(path(`M${left} ${top}L${left + period} ${base}V${top}`, teal, 3))
    if (policy) body.push(dots(left + period * (1 - fraction), yOrder, orange))
  }
  const note = !policy ? 'Add L and demand variability to show when to reorder.' :
    multiple ? 'Orange marks the order after allowing for open lots. The reorder point uses inventory position.' :
      'Orange marks the reorder point. The model assumes constant mean demand and instantaneous receipts.'
  return sheet('SUPPLY    /    REPLENISHMENT', 'Inventory cycle',
    'Peak ' + number(safety + q) + ' units   ·   Trough ' + number(safety) +
    (policy ? '   ·   Lead time ' + number(policy.L) + ' days' : '   ·   Base purchase model'), 548, body, note)
}

export function pareto({rows, total}) {
  const counts = ['A', 'B', 'C'].map(group => rows.filter(r => r.abc === group).length)
  const body = stats([['CLASS A', counts[0]], ['CLASS B', counts[1]], ['CLASS C', counts[2]], ['SKUS', rows.length]])
  const width = 748 / rows.length
  const base = 456
  let boundary = 92
  for (let i = 0; i < counts.length; i++) {
    const w = counts[i] * width
    body.push(rect(boundary, 226, w, 230, ['#E1F1ED', '#FCF0DA', '#E9EAF6'][i]))
    if (w > 26) body.push(label(boundary + w / 2, 482, 'ABC'[i], 15, muted, 'middle', 700))
    boundary += w
  }
  for (const y of [0, 25, 50, 80, 95, 100]) {
    const level = base - y * 2.3
    body.push(path('M92 ' + number(level) + 'H840', y === 80 || y === 95 ? orange : '#C1CFD4', 1, '5 4'),
      label(79, level + 4, y + '%', 11, muted, 'end'))
  }
  let curve = 'M92 456'
  rows.forEach((r, i) => {
    const h = r.share * 2.3
    body.push(rect(92 + i * width, base - h, width * 0.82, h, '#8DA8B4'))
    curve += `L${number(92 + (i + 1) * width)} ${number(base - r.cumulative * 2.3)}`
  })
  body.push(path(curve, teal, 3), dots(840, 226, teal))
  return sheet('SUPPLY    /    ABC × XYZ', 'Revenue concentration',
    'Total revenue ' + number(total) + '   ·   Leading SKU ' + rows[0].name + '   ·   ' + number(rows[0].share) + '%',
    563, body, 'SKUs descend by revenue. Bars show individual shares and the line shows cumulative share.')
}

function bars(title, subtitle, data, foot) {
  const body = []
  const peak = Math.max(1, ...data.map(r => r[1]))
  data.forEach(([name, value, text, alert], i) => {
    const y = 137 + 46 * i
    body.push(label(36, y + 17, name, 14, ink, 'start', 600, 202), rect(253, y, 464, 23, pale, 4),
      rect(253, y, 464 * value / peak, 23, alert ? orange : teal, 4),
      label(864, y + 17, text, 15, muted, 'end', 700, 132))
  })
  return sheet('SUPPLY    /    PLAN REVIEW', title, subtitle, 214 + data.length * 46, body, foot)
}

export function serviceChart({reorder, news}) {
  const points = []
  if (reorder) {
    points.push(['Cycle service', reorder.cycleService, pct(reorder.cycleService)])
    if (reorder.fillRate !== null) points.push(['Unit fill rate', reorder.fillRate, pct(reorder.fillRate)])
  }
  if (news) points.push(['Critical fractile', news.fractile, pct(news.fractile)],
    ['Demand covered (CDF)', news.achieved, pct(news.achieved)])
  return bars('Service probabilities', [
    reorder ? 'Reorder at ' + number(reorder.point) + ' units' : '',
    news ? 'Single-period order ' + number(news.quantity) + ' units' : ''
  ].filter(Boolean).join('   ·   '), points, 'Cycle service measures stockout-free cycles. Fill rate measures the expected share of units filled.')
}

export function equipment({oee, line}) {
  const data = []
  if (oee) for (const [name, key] of [['Availability', 'availability'], ['Performance', 'performance'],
    ['Quality', 'quality'], ['OEE', 'overall']]) data.push([name, oee[key], pct(oee[key])])
  if (line) {
    const ordered = line.stations.slice().sort((a, b) => b.time - a.time)
    for (const station of ordered.slice(0, 10)) {
      data.push([station.name, station.load, pct(station.load), station.overloaded])
    }
  }
  const subtitle = line ? 'Takt ' + number(line.takt, 4) + '   ·   Cycle ' + number(line.cycle, 4) +
    '   ·   Capacity ' + line.capacity + '   ·   Minimum stations ' + line.minimum : 'Equipment effectiveness and loss factors'
  return bars('Line performance', subtitle, data, line ?
    'Station times as a share of takt, longest ten shown. Orange indicates overload. All bars share one scale.' :
    'OEE multiplies availability, performance and first-pass quality.')
}

export function schedule({plan, releases, overdue}) {
  const body = []
  const earliest = releases.slice(0, 14)
  const first = Math.min(0, ...earliest.map(r => r.period))
  const last = Math.max(1, ...earliest.map(r => r.due))
  const x = p => 241 + (p - first) / (last - first) * 487
  const bottom = 157 + 34 * earliest.length
  body.push(label(36, 134, 'PART', 12, muted),
    label(241, 134, 'PERIOD ' + first, 12, muted), label(728, 134, 'PERIOD ' + last, 12, muted, 'end'),
    label(864, 134, 'QUANTITY', 12, muted, 'end'), rect(x(0), 146, 1, bottom - 146, '#A1B9C2'))
  if (!earliest.length) body.push(label(36, 176, 'All requirements covered by stock and receipts.', 15))
  earliest.forEach((r, i) => {
    const y = 164 + 34 * i
    const color = r.period < 0 ? orange : teal
    body.push(label(36, y + 5, r.name, 14, ink, 'start', 600, 190), rect(241, y - 1, 487, 2, pale),
      rect(x(r.period), y - 4, x(r.due) - x(r.period), 8, color, 4),
      dots(x(r.period), y, color), label(864, y + 5, r.quantity, 14, ink, 'end', 500, 120))
  })
  return sheet('SUPPLY    /    MRP', 'Release schedule', plan.length + ' parts   ·   ' +
    releases.length + ' orders   ·   ' + overdue + ' before period zero', Math.max(202, bottom) + 72, body,
    'First 14 releases. Dots mark starts and bars extend to due dates. Orange orders need expediting.')
}
