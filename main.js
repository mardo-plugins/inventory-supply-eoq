import {studio} from './lib/editor.js'
import {number, chart} from './lib/art.js'
import {planning} from './lib/planning.js'
import {sawtooth, pareto, equipment, serviceChart, schedule, pct} from './lib/charts.js'
import {report} from './lib/report.js'

export const examples = [
  ['Lots, discounts and replenishment', '```eoq\nD 12000\nS 48\nH 3\ndays 300\np 120\ntier 0 12\ntier 800 11.8\ntier 1400 11.4\nL 6\nsd 9\nsL 1\nservice .975\n```'],
  ['Single-period order', '```inventory\nmean 450\nsigma 85\ncu 8\nco 2\n```'],
  ['ABC and XYZ', '```inventory\nsku Bolt 1 100 90 120 110\nsku Bearing 14 20 22 18 21\nsku Cap 3 2 1 12 0\nsku Filter 9 0 12 0 0\nsku Seal 2 5 4 4 6\n```'],
  ['Equipment and takt', '```oee\nplanned 480\nrun 420\nideal .5\ntotal 760\ngood 735\ndemand 800\nstation Cut .48\nstation Assemble .67\nstation Pack .4\n```'],
  ['Shared-component MRP', '```bom\npart Kit 1 1\npart Frame 2 2\npart Bolt 10 1\nuse Kit Frame 2\nuse Kit Bolt 4\nuse Frame Bolt 3\nneed Kit 6 12\nreceipt Bolt 3 8\n```']
]

export function analyze(text, lang = 'inventory') {
  const plan = planning(text, lang)
  const charts = []
  const headline = []
  if (plan.eoq || plan.reorder?.Q) charts.push(chart('Inventory cycle', sawtooth, plan))
  if (plan.eoq) headline.push('EOQ ' + number(plan.eoq.q))
  if (plan.epq) headline.push('EPQ ' + number(plan.epq.q))
  if (plan.discount) headline.push('Best tier lot ' + number(plan.discount.best.q))
  if (plan.reorder) headline.push('Reorder at ' + number(plan.reorder.point))
  if (plan.news) headline.push('Single-period order ' + number(plan.news.quantity))
  if (plan.news || plan.reorder) charts.push(chart('Service probabilities', serviceChart, plan))
  if (plan.abc) {
    headline.push(plan.abc.rows.length + ' SKUs')
    charts.push(chart('Revenue Pareto', pareto, plan.abc))
  }
  if (plan.operations) {
    const {oee, line} = plan.operations
    if (oee) headline.push('OEE ' + pct(oee.overall))
    if (line) headline.push(line.bottlenecks.length > 3 ? line.bottlenecks.length + ' tied bottlenecks' :
      'Bottleneck ' + line.bottlenecks.join(', '))
    charts.push(chart('Equipment and takt', equipment, plan.operations))
  }
  if (plan.bom) {
    headline.push(plan.bom.releases.length + ' releases', plan.bom.overdue + ' to expedite')
    charts.push(chart('MRP calendar', schedule, plan.bom))
  }
  return {summary: headline.join(' · '), charts, get report() { return report(plan) }}
}

export function onLoad(context) {
  return studio(context, {prefix: 'supply', languages: ['inventory', 'eoq', 'bom', 'oee'], examples, analyze})
}
