/*
 * The rules for replacements: an item that went from one employee to another, or that was replaced
 * with a new one because it is defective. They are kept in a log of their own (the sheet's
 * Replacements tab), apart from an item's note.
 *
 * The functions ending in Change return what stock.replace() saves:
 *   { add?: new item, updates: [{ id, patch }], entry?: log line }
 * An entry with only some fields changes the line that already has its id.
 *
 * Log line: { id, at, kind: 'swap' | 'new', item, from, to, oldSerial, newSerial,
 *             informed: 'yes' | 'no', returnedAt, itemId, newItemId }
 */
import { itemName, makeId } from './storage.js'

export const DEFECTIVE = 'Defective'

const tidy = (text) => String(text ?? '').trim().replace(/\s+/g, ' ')
const same = (a, b) => tidy(a).toLowerCase() === tidy(b).toLowerCase()

/** Marked defective. With a user, it hasn't been returned to IT yet. */
export const isDefective = (scan) => same(scan.condition, DEFECTIVE)

/** Only a working item that someone uses can be replaced. */
export const canReplaceItem = (scan) => !!tidy(scan.user) && !isDefective(scan)

const stamp = () => ({ id: makeId(), at: new Date().toISOString() })

const line = (item, meta, fields) => ({
  ...meta,
  item: itemName(item),
  from: tidy(item.user),
  oldSerial: item.serial ?? '',
  newSerial: '',
  returnedAt: '',
  itemId: item.id,
  newItemId: '',
  ...fields,
})

/* ---------- Went to another employee ---------- */

/** Why `to` can't be the item's new user, or ''. */
export function swapProblem(item, to) {
  if (!tidy(to)) return 'Type who has the item now.'
  return same(item.user, to) ? `It’s already listed under ${tidy(item.user)}.` : ''
}

export function swapChange(item, { to, informed }, meta = stamp()) {
  return {
    updates: [{ id: item.id, patch: { user: tidy(to) } }],
    entry: line(item, meta, { kind: 'swap', to: tidy(to), informed: informed ? 'yes' : 'no' }),
  }
}

/* ---------- Replaced with a new item ---------- */

/**
 * Looks up the new item's serial in the list: { error } when it can't be given out, { stock } when
 * it is an item in stock (that one is used, so it isn't added twice), or {} when it isn't listed.
 */
export function checkNewSerial(scans, old, serial) {
  if (!tidy(serial)) return {}
  if (same(serial, old.serial)) return { error: 'That’s the item being replaced. Scan the new one.' }
  const listed = scans.filter((s) => same(s.serial, serial))
  if (listed.some(isDefective)) return { error: 'That item is marked Defective, so it can’t be given out.' }
  const used = listed.find((s) => tidy(s.user))
  if (used) return { error: `That item is listed under ${tidy(used.user)}. Use Replace on that item first.` }
  return listed.length ? { stock: listed[0] } : {}
}

/**
 * `details` is the new item as a full scan record; `stock` the listed item to give out instead of
 * adding it. A stock item keeps its own details: only its user and location change.
 */
export function newItemChange(old, { details, stock, returned }, meta = stamp()) {
  const user = tidy(old.user)
  const oldItem = { id: old.id, patch: returned ? { condition: DEFECTIVE, user: '' } : { condition: DEFECTIVE } }
  const entry = line(old, meta, {
    kind: 'new',
    to: user,
    newSerial: (stock ?? details).serial ?? '',
    informed: 'yes',
    returnedAt: returned ? meta.at : '',
    newItemId: (stock ?? details).id,
  })
  return stock
    ? { updates: [{ id: stock.id, patch: { user, location: details.location ?? '' } }, oldItem], entry }
    : { add: { ...details, user, condition: '' }, updates: [oldItem], entry }
}

/** IT has the defective item back. */
export function returnChange(item, replacements, at = new Date().toISOString()) {
  const open = itemReplacements(item.id, replacements).find((e) => e.id && e.kind === 'new' && e.itemId === item.id && !e.returnedAt)
  const updates = [{ id: item.id, patch: { user: '' } }]
  return open ? { updates, entry: { id: open.id, returnedAt: at } } : { updates }
}

/** The defective item works again. */
export const repairChange = (item) => ({ updates: [{ id: item.id, patch: { condition: '' } }] })

/* ---------- Showing them ---------- */

const newestFirst = (a, b) => String(b.at ?? '').localeCompare(String(a.at ?? ''))

/** Every line about an item, newest first. */
export const itemReplacements = (id, replacements) =>
  replacements.filter((e) => e.itemId === id || e.newItemId === id).sort(newestFirst)

/** The latest line that gave each item to its user: Map of item id to line. For replacementBadge. */
export function latestByItem(replacements) {
  const latest = new Map()
  for (const e of [...replacements].sort(newestFirst)) {
    const id = e.kind === 'new' ? e.newItemId : e.itemId
    if (id && !latest.has(id)) latest.set(id, e)
  }
  return latest
}

/** The badge for an item in a list: { variant, text }, or null. */
export function replacementBadge(scan, latest) {
  const user = tidy(scan.user)
  if (isDefective(scan)) return { variant: 'danger', text: user ? `Defective · not returned by ${user}` : 'Defective · returned to IT' }
  const e = latest.get(scan.id)
  if (!e || !user || !same(e.to, user)) return null
  if (e.kind === 'new') return { variant: 'secondary', text: `Replacement for ${e.oldSerial || e.item || 'a defective item'}` }
  const text = `Replaced · from ${e.from}`
  return e.informed === 'no' ? { variant: 'warning', text: `${text} · IT not informed` } : { variant: 'secondary', text }
}

/** A log line in words, as seen from item `id`: { title, detail, warn }. */
export function describeReplacement(e, id) {
  if (e.kind === 'swap') {
    const informed = e.informed !== 'no'
    return { title: `${e.from} → ${e.to}`, detail: informed ? 'IT informed' : 'IT not informed', warn: !informed }
  }
  return {
    title:
      e.newItemId === id
        ? `Given to ${e.to} to replace ${e.oldSerial || e.item || 'a defective item'}`
        : `Replaced with ${e.newSerial || 'a new item'} for ${e.to}`,
    detail: e.returnedAt ? 'Defective one returned to IT' : 'Defective one not returned yet',
    warn: !e.returnedAt,
  }
}
