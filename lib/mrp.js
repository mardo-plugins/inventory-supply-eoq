import {lines, requireValue, integer, id} from './values.js'

function safe(quantity) {
  requireValue(Number.isSafeInteger(quantity), 'BOM quantities exceed safe integer precision.')
  return quantity
}

export function explode(source) {
  const parts = new Map()
  const events = []
  const links = []
  let buckets = 0
  function part(name) {
    requireValue(parts.has(name), 'Unknown part ' + name + '.')
    return parts.get(name)
  }
  function schedule(item, period, key, quantity) {
    if (!item.flow.has(period)) {
      requireValue(++buckets <= 2400, 'Split the planning horizon into fewer part-periods.')
      item.flow.set(period, {period, gross: 0, scheduled: 0})
    }
    const bucket = item.flow.get(period)
    bucket[key] = safe(bucket[key] + quantity)
  }
  lines(source, (key, args) => {
    requireValue(args.length === 3, 'Each BOM row needs exactly three arguments.')
    const [a, b, c] = args
    const name = id(a)
    if (key === 'part') {
      requireValue(!parts.has(name) && parts.size < 256, 'Use up to 256 distinct parts.')
      parts.set(name, {name, stock: integer(b, 'stock'), lead: integer(c, 'lead', 0, 10000),
        children: new Map(), flow: new Map(), level: 0, state: 0})
    } else if (key === 'use') {
      requireValue(links.length < 1024, 'At most 1,024 component links.')
      links.push({parent: name, child: id(b), units: integer(c, 'usage', 1)})
    } else {
      requireValue(key === 'need' || key === 'receipt', 'Use part, use, need or receipt.')
      events.push({key: key === 'need' ? 'gross' : 'scheduled', name,
        period: integer(b, 'period', 0, 1000000), quantity: integer(c, 'quantity', 1)})
    }
  })
  for (const {parent, child, units} of links) {
    const item = part(parent)
    part(child)
    requireValue(!item.children.has(child), 'Duplicate component link ' + parent + ' → ' + child + '.')
    item.children.set(child, units)
  }

  // Visit disconnected components too. Reverse postorder puts every parent
  // before its children, even when an item has paths of different lengths.
  const stack = []
  const order = []
  function visit(item) {
    if (item.state === 2) return
    if (item.state === 1) {
      throw new Error('BOM cycle · ' + stack.slice(stack.indexOf(item.name)).concat(item.name).join(' → '))
    }
    item.state = 1
    stack.push(item.name)
    for (const child of item.children.keys()) visit(part(child))
    stack.pop()
    item.state = 2
    order.push(item)
  }
  for (const item of parts.values()) visit(item)
  order.reverse()
  for (const item of order) {
    for (const child of item.children.keys()) {
      const component = part(child)
      component.level = Math.max(component.level, item.level + 1)
    }
  }
  requireValue(events.some(e => e.key === 'gross'), 'Supply at least one independent need.')
  for (const e of events) schedule(part(e.name), e.period, e.key, e.quantity)

  const plan = []
  const releases = []
  for (const item of order) {
    const {name, stock, lead, level} = item
    let balance = stock
    const periods = Array.from(item.flow.values()).sort((a, b) => a.period - b.period)
    for (const b of periods) {
      b.opening = balance
      const available = safe(balance + b.scheduled)
      b.net = Math.max(0, b.gross - available)
      balance = Math.max(0, available - b.gross)
      b.ending = balance
      b.release = b.net ? b.period - lead : null
      if (b.net) {
        releases.push({name, period: b.release, due: b.period, quantity: b.net})
        for (const [child, units] of item.children) {
          schedule(part(child), b.release, 'gross', safe(units * b.net))
        }
      }
    }
    plan.push({name, level, stock, lead, periods, balance})
  }
  const byName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  plan.sort((a, b) => a.level - b.level || byName(a, b))
  releases.sort((a, b) => a.period - b.period || byName(a, b))
  return {plan, links, releases, overdue: releases.filter(r => r.period < 0).length}
}
