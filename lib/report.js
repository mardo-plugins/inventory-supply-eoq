import {table, number} from './art.js'
import {pct} from './charts.js'

function lotRow(name, model) {
  return [name, number(model.price, 4), number(model.q, 4), number(model.peak), number(model.orders),
    number(model.cost.ordering), number(model.cost.holding), number(model.cost.purchase), number(model.cost.total)]
}

function bill({plan, releases, overdue}) {
  return ['## Material requirements',
    `${plan.length} parts · ${releases.length} planned orders · **${overdue} before period zero**`,
    '### Release calendar',
    releases.length ? table(['Release', 'Part', 'Quantity', 'Due', 'Action'], releases.map(r =>
      [r.period, r.name, r.quantity, r.due, r.period < 0 ? 'Expedite' : 'Release'])) : 'No releases required.',
    '### Low-level codes and stock',
    table(['Part', 'Level', 'Lead', 'Initial', 'Ending'], plan.map(p => [p.name, p.level, p.lead, p.stock, p.balance])),
    '### Gross to net',
    table(['Part', 'Period', 'Opening', 'Gross', 'Scheduled', 'Net / planned receipt', 'Ending', 'Release'],
      plan.flatMap(p => p.periods.map(b => [p.name, b.period, b.opening, b.gross, b.scheduled, b.net, b.ending, b.release ?? '—']))),
    'Lot for lot. Each component is required when its parent order starts.'].join('\n\n')
}

function equipmentReport({oee, line}) {
  const sections = ['## Line performance']
  if (oee) sections.push(table(['Availability', 'Performance', 'Quality', 'OEE'],
    [[pct(oee.availability), pct(oee.performance), pct(oee.quality), pct(oee.overall)]]))
  if (line) sections.push(
    `Demand **${line.demand}** · Capacity **${line.capacity}** · ${line.meetsDemand ? 'On target' : 'Below target'}`,
    `Bottleneck **${line.bottlenecks.join(', ')}** · Takt ${number(line.takt, 4)} · Cycle ${number(line.cycle, 4)}`,
    `Total work ${number(line.work, 4)} · Minimum stations ${line.minimum} with divisible work · Line balance ${pct(line.balance)}`,
    table(['Station', 'Time', 'Load vs takt', 'Slack'], line.stations.map(s =>
      [s.name, s.time, pct(s.load), number(line.takt - s.time, 4)])))
  return sections.join('\n\n')
}

export function report(plan) {
  const {bom, operations, eoq, epq, discount, reorder, news, abc} = plan
  if (bom) return bill(bom)
  if (operations) return equipmentReport(operations)
  const sections = ['## Inventory plan']
  if (eoq) {
    const rows = [lotRow('EOQ', eoq)]
    if (epq) rows.push(lotRow('EPQ', epq))
    if (discount) {
      for (const candidate of discount.candidates) {
        rows.push(lotRow('Tier ≥ ' + candidate.minimum + (candidate === discount.best ? ' ✓' : ''), candidate))
      }
    }
    sections.push('### Lot sizes and annual costs',
      table(['Model', 'Price', 'Lot', 'Peak', 'Runs/yr', 'Ordering', 'Holding', 'Purchase', 'Total'], rows))
    if (discount) sections.push(`Best all-units purchase **${number(discount.best.q, 4)}** at ${discount.best.price} per unit. Base models use the first price. Only feasible tier minima appear.`)
  }
  if (reorder) {
    const r = reorder
    sections.push('### Replenishment',
      `Reorder point **${number(r.point, 4)}** · Safety stock ${number(r.safety, 4)} · Lead-time demand SD ${number(r.deviation, 4)}`,
      table(['Target', 'z', 'Cycle service', 'Order size', 'Shortage/cycle', 'Fill rate'],
        [[pct(r.target), number(r.z, 6), pct(r.cycleService), r.Q === null ? '—' : number(r.Q, 4),
          number(r.shortage, 5), r.fillRate === null ? 'Supply Q' : pct(r.fillRate)]]))
  }
  if (news) sections.push('### Single-period order',
    table(['Underage fractile', 'z', 'Unconstrained', 'Order', 'CDF at order'],
      [[pct(news.fractile), number(news.z, 6), number(news.raw, 4), number(news.quantity, 4), pct(news.achieved)]]))
  if (abc) {
    const names = key => abc.matrix[key].join(', ') || '—'
    sections.push('### ABC × XYZ',
      table(['Revenue class', 'X · steady', 'Y · variable', 'Z · erratic or idle'], ['A','B','C'].map(k =>
        [k, names(k + 'X'), names(k + 'Y'), names(k + 'Z')])),
      'Total revenue **' + number(abc.total) + '**',
      table(['SKU', 'Revenue', 'Share', 'Cumulative', 'Mean demand', 'CV', 'Class'],
        abc.rows.map(r => [r.name, number(r.revenue), number(r.share) + '%', number(r.cumulative) + '%',
          number(r.mean), r.cv === null ? '—' : number(r.cv, 4), r.abc + r.xyz])))
  }
  return sections.join('\n\n')
}
