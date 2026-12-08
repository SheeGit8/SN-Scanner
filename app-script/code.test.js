// Runs code.gs against a small in-memory stand-in for Google Sheets.
import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('./code.gs', import.meta.url), 'utf8')

function fakeSheet(name, grid = []) {
  const at = (r, c) => grid[r - 1]?.[c - 1] ?? ''
  const filled = (row) => row.some((v) => v !== '' && v != null)
  const sh = {
    grid,
    getName: () => name,
    getLastRow: () => grid.findLastIndex(filled) + 1,
    getLastColumn: () => Math.max(0, ...grid.map((row) => row.findLastIndex((v) => v !== '' && v != null) + 1)),
    getMaxRows: () => Math.max(1000, grid.length),
    getFrozenRows: () => 1,
    setFrozenRows() {},
    setColumnWidth() {},
    insertRowsAfter() {},
    deleteRows: (row, n) => grid.splice(row - 1, n),
    insertColumnAfter: (col) => grid.forEach((row) => row.splice(col, 0, '')),
    insertColumnBefore: (col) => grid.forEach((row) => row.splice(col - 1, 0, '')),
    getRange(row, col, rows = 1, cols = 1) {
      const read = (fn) => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => fn(row + i, col + j)))
      const range = {
        getValues: () => read(at),
        getFormulas: () => read(() => ''),
        setValues(values) {
          values.forEach((line, i) =>
            line.forEach((v, j) => {
              while (grid.length < row + i) grid.push([])
              const target = grid[row + i - 1]
              while (target.length < col + j) target.push('')
              target[col + j - 1] = v
            }),
          )
          return range
        },
      }
      for (const fn of ['setFontWeight', 'setBackground', 'setFontColor', 'setNumberFormat', 'setDataValidation']) range[fn] = () => range
      return range
    },
  }
  return sh
}

function load(sheets = []) {
  const props = new Map()
  const ss = {
    getSheetByName: (name) => sheets.find((s) => s.getName() === name) ?? null,
    getSheets: () => sheets,
    insertSheet(name, index = 0) {
      const sh = fakeSheet(name)
      sheets.splice(index, 0, sh)
      return sh
    },
  }
  const rule = { requireValueInList: () => rule, setAllowInvalid: () => rule, setHelpText: () => rule, build: () => rule }
  let held = false
  const lock = {
    waitLock() {
      if (held) throw new Error('Waiting for a lock this request already holds.')
      held = true
    },
    releaseLock: () => (held = false),
  }
  const google = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {}, newDataValidation: () => rule },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    LockService: { getScriptLock: () => lock },
    Utilities: {
      DigestAlgorithm: {},
      Charset: {},
      computeDigest: (_, text) => createHash('md5').update(text).digest(),
      base64EncodeWebSafe: (bytes) => bytes.toString('base64url'),
      getUuid: () => crypto.randomUUID(),
    },
  }
  const api = new Function(...Object.keys(google), `${source}\nreturn { getItems, getVersion, applyChanges }`)(...Object.values(google))
  return { ...api, sheets, sheet: (name) => ss.getSheetByName(name).grid }
}

const item = { serial: '00123', name: 'Logitech mouse', user: 'Juan Dela Cruz', scannedAt: '2026-12-01T00:00:00.000Z', source: 'camera' }
const entry = {
  id: 'log1', at: '2026-12-07T02:15:00.000Z', kind: 'new', item: 'Logitech mouse', from: 'Juan Dela Cruz', to: 'Juan Dela Cruz',
  oldSerial: '00123', newSerial: 'N1', informed: 'yes', returnedAt: '', itemId: 'item1', newItemId: 'item2',
}

describe('code.gs', () => {
  it('adds Condition and the Replacements tab to an older sheet, and keeps its rows', () => {
    const headers = ['Serial number', 'Category', 'Name', 'User', 'Model', 'Color', 'Location', 'Note', 'Method', 'Scanned at', 'Photo', 'Updated at', 'ID']
    const row = ['S1', 'Mouse', 'M90', 'Ana', 'M', 'Black', 'Office', 'n', 'Camera', new Date(item.scannedAt), '', '', 'item1']
    const gs = load([fakeSheet('Items', [headers, row])])
    const res = gs.getItems()
    expect(gs.sheet('Items')[0].slice(3, 6)).toEqual(['User', 'Condition', 'Model'])
    expect(res.items).toMatchObject([{ id: 'item1', serial: 'S1', user: 'Ana', condition: '', model: 'M', note: 'n' }])
    expect(res.replacements).toEqual([])
    expect(gs.sheets.map((s) => s.getName())).toEqual(['Items', 'Replacements'])
    expect(gs.sheet('Replacements')[0]).toContain('IT informed')
    gs.getItems()
    expect(gs.sheet('Items')[0].filter((h) => h === 'Condition')).toHaveLength(1)
  })

  it('saves a replacement once, then its Returned date', () => {
    const gs = load()
    const ops = [
      { op: 'add', id: 'item1', item },
      { op: 'update', id: 'item1', patch: { condition: 'Defective' } },
      { op: 'replace', id: 'log1', entry },
    ]
    const before = gs.getVersion()
    gs.applyChanges(ops)
    const res = gs.applyChanges(ops) // sent again after a lost connection
    expect(res.items).toMatchObject([{ id: 'item1', condition: 'Defective' }])
    expect(res.replacements).toEqual([entry])
    expect(res.skipped).toEqual([])
    expect(res.version).not.toBe(before)
    expect(gs.sheet('Replacements')[1]).toEqual(expect.arrayContaining(['New item', 'Yes', '00123']))

    const returnedAt = '2026-12-09T00:00:00.000Z'
    const after = gs.applyChanges([{ op: 'replace', id: 'log1', entry: { id: 'log1', returnedAt } }])
    expect(after.replacements).toEqual([{ ...entry, returnedAt }])
    expect(after.version).not.toBe(res.version)
    expect(gs.getVersion()).toBe(after.version)
  })

  it('skips part of a line that was deleted from the sheet', () => {
    const res = load().applyChanges([{ op: 'replace', id: 'gone1', entry: { id: 'gone1', returnedAt: entry.at } }])
    expect(res).toMatchObject({ replacements: [], skipped: ['gone1'] })
  })
})
