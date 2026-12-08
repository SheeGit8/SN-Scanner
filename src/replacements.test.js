import { describe, it, expect } from 'vitest'
import {
  canReplaceItem,
  checkNewSerial,
  describeReplacement,
  isDefective,
  itemReplacements,
  latestByItem,
  newItemChange,
  repairChange,
  replacementBadge,
  returnChange,
  swapChange,
  swapProblem,
} from './replacements.js'

const mouse = { id: 'old1', serial: '2219LZ0X', category: 'Mouse', name: 'Logitech mouse', user: 'Juan Dela Cruz', location: 'Office', condition: '' }
const meta = { id: 'log1', at: '2026-12-07T02:15:00.000Z' }
const badge = (scan, log) => replacementBadge(scan, latestByItem(log))

describe('which items can be replaced', () => {
  it('needs a user, and an item that works', () => {
    expect(canReplaceItem(mouse)).toBe(true)
    expect(canReplaceItem({ ...mouse, user: ' ' })).toBe(false)
    expect(canReplaceItem({ ...mouse, condition: 'Defective' })).toBe(false)
  })

  it('reads a condition typed into the sheet by hand', () => expect(isDefective({ condition: ' defective ' })).toBe(true))
})

describe('went to another employee', () => {
  it('needs a name that isn’t the current user', () => {
    expect(swapProblem(mouse, '  ')).toBeTruthy()
    expect(swapProblem(mouse, 'juan  dela cruz')).toBeTruthy()
    expect(swapProblem(mouse, 'Maria Santos')).toBe('')
  })

  it('moves the item and keeps who it came from', () => {
    expect(swapChange(mouse, { to: ' Maria Santos ', informed: false }, meta)).toEqual({
      updates: [{ id: 'old1', patch: { user: 'Maria Santos' } }],
      entry: {
        ...meta,
        kind: 'swap',
        item: 'Logitech mouse',
        from: 'Juan Dela Cruz',
        to: 'Maria Santos',
        oldSerial: '2219LZ0X',
        newSerial: '',
        informed: 'no',
        returnedAt: '',
        itemId: 'old1',
        newItemId: '',
      },
    })
  })
})

describe('the new item’s serial', () => {
  const others = [
    mouse,
    { id: 's1', serial: 'STOCK1', user: '' },
    { id: 's2', serial: 'PEDRO1', user: 'Pedro Reyes' },
    { id: 's3', serial: 'BROKEN1', user: '', condition: 'Defective' },
  ]

  it('may be one the list doesn’t have', () => expect(checkNewSerial(others, mouse, 'NEW1')).toEqual({}))
  it('may be an item in stock, in any case', () => expect(checkNewSerial(others, mouse, ' stock1 ').stock.id).toBe('s1'))
  it('can’t be the item being replaced', () => expect(checkNewSerial(others, mouse, '2219lz0x').error).toMatch(/being replaced/))
  it('can’t be someone else’s item', () => expect(checkNewSerial(others, mouse, 'PEDRO1').error).toMatch(/Pedro Reyes/))
  it('can’t be defective', () => expect(checkNewSerial(others, mouse, 'BROKEN1').error).toMatch(/Defective/))
  it('checks every row when a serial is listed twice', () =>
    expect(checkNewSerial([...others, { id: 's4', serial: 'STOCK1', user: 'Ana' }], mouse, 'STOCK1').error).toMatch(/Ana/))
})

describe('replaced with a new item', () => {
  const details = { id: 'new1', serial: '2301AB7K', name: 'Logitech M90', location: 'Office', source: 'camera', scannedAt: meta.at }

  it('adds the new one under the same user and takes the returned one back', () => {
    const change = newItemChange(mouse, { details, returned: true }, meta)
    expect(change.add).toEqual({ ...details, user: 'Juan Dela Cruz', condition: '' })
    expect(change.updates).toEqual([{ id: 'old1', patch: { condition: 'Defective', user: '' } }])
    expect(change.entry).toMatchObject({
      kind: 'new', from: 'Juan Dela Cruz', to: 'Juan Dela Cruz', oldSerial: '2219LZ0X', newSerial: '2301AB7K',
      informed: 'yes', returnedAt: meta.at, itemId: 'old1', newItemId: 'new1',
    })
  })

  it('keeps the old one under its user until it is returned', () => {
    const change = newItemChange(mouse, { details, returned: false }, meta)
    expect(change.updates).toEqual([{ id: 'old1', patch: { condition: 'Defective' } }])
    expect(change.entry.returnedAt).toBe('')
  })

  it('gives out an item from stock without adding it again or changing its details', () => {
    const stock = { id: 's1', serial: 'STOCK1', name: 'HP mouse', user: '' }
    const change = newItemChange(mouse, { details: { ...details, serial: 'stock1' }, stock, returned: true }, meta)
    expect(change.add).toBeUndefined()
    expect(change.updates[0]).toEqual({ id: 's1', patch: { user: 'Juan Dela Cruz', location: 'Office' } })
    expect(change.entry).toMatchObject({ newSerial: 'STOCK1', newItemId: 's1' })
  })
})

describe('returned and repaired', () => {
  const broken = { ...mouse, condition: 'Defective' }
  const line = newItemChange(mouse, { details: { id: 'new1', serial: 'N' }, returned: false }, meta).entry

  it('clears the user and dates the open line', () => {
    expect(returnChange(broken, [line], '2026-12-09T00:00:00.000Z')).toEqual({
      updates: [{ id: 'old1', patch: { user: '' } }],
      entry: { id: 'log1', returnedAt: '2026-12-09T00:00:00.000Z' },
    })
  })

  it('works for an item marked defective by hand, with no line', () =>
    expect(returnChange(broken, [])).toEqual({ updates: [{ id: 'old1', patch: { user: '' } }] }))

  it('repaired clears the mark', () => expect(repairChange(broken)).toEqual({ updates: [{ id: 'old1', patch: { condition: '' } }] }))
})

describe('badges and history', () => {
  const swap = swapChange(mouse, { to: 'Maria Santos', informed: false }, meta).entry
  const maria = { ...mouse, user: 'Maria Santos' }

  it('says who a swapped item came from, and that IT was not informed', () => {
    expect(badge(maria, [swap])).toEqual({ variant: 'warning', text: 'Replaced · from Juan Dela Cruz · IT not informed' })
    expect(badge(maria, [{ ...swap, informed: 'yes' }])).toEqual({ variant: 'secondary', text: 'Replaced · from Juan Dela Cruz' })
  })

  it('uses the latest swap, whatever order the lines are in', () => {
    const later = swapChange(maria, { to: 'Pedro Reyes', informed: true }, { id: 'log2', at: '2026-12-08T00:00:00.000Z' }).entry
    const pedro = { ...mouse, user: 'Pedro Reyes' }
    expect(badge(pedro, [later, swap]).text).toBe('Replaced · from Maria Santos')
    expect(badge(pedro, [swap, later]).text).toBe('Replaced · from Maria Santos')
  })

  it('goes away when the item is no longer with that person', () => {
    expect(badge({ ...mouse, user: '' }, [swap])).toBeNull()
    expect(badge(mouse, [])).toBeNull()
  })

  it('marks the new item and the defective one', () => {
    const line = newItemChange(mouse, { details: { id: 'new1', serial: 'N' }, returned: false }, meta).entry
    expect(badge({ id: 'new1', user: 'Juan Dela Cruz' }, [line]).text).toBe('Replacement for 2219LZ0X')
    expect(badge({ ...mouse, condition: 'Defective' }, [line]).text).toBe('Defective · not returned by Juan Dela Cruz')
    expect(badge({ ...mouse, condition: 'Defective', user: '' }, [line])).toEqual({ variant: 'danger', text: 'Defective · returned to IT' })
  })

  it('lists an item’s replacements newest first, from its point of view', () => {
    const line = newItemChange(maria, { details: { id: 'new1', serial: '2301AB7K' }, returned: false }, { id: 'log2', at: '2026-12-08T00:00:00.000Z' }).entry
    expect(itemReplacements('old1', [swap, line]).map((e) => e.id)).toEqual(['log2', 'log1'])
    expect(itemReplacements('new1', [swap, line]).map((e) => e.id)).toEqual(['log2'])
    expect(describeReplacement(swap, 'old1')).toEqual({ title: 'Juan Dela Cruz → Maria Santos', detail: 'IT not informed', warn: true })
    expect(describeReplacement(line, 'old1')).toEqual({ title: 'Replaced with 2301AB7K for Maria Santos', detail: 'Defective one not returned yet', warn: true })
    expect(describeReplacement(line, 'new1').title).toBe('Given to Maria Santos to replace 2219LZ0X')
    expect(describeReplacement({ ...line, returnedAt: meta.at }, 'old1')).toMatchObject({ detail: 'Defective one returned to IT', warn: false })
  })
})
