# Replacements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. The user said "build so i can see", so this is built in one session, without commits until they ask.

**Goal:** A Replace button that records employee swaps and new-for-defective replacements, in a log separate from Note.

**Architecture:** Pure rules in `src/replacements.js` turn an action into a change `{ add?, updates, entry? }`. `stock.replace(change)` queues it through the existing outbox. `code.gs` stores `condition` on items and the log in a Replacements tab.

**Tech Stack:** React 19, Vite, Tailwind 4, Vitest, Google Apps Script. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-replacements-design.md`

## Global Constraints
- `condition` is '' or 'Defective'. Defective with a user means not returned.
- Log entry: `{ id, at, kind: 'swap' | 'new', item, from, to, oldSerial, newSerial, informed: 'yes' | 'no', returnedAt, itemId, newItemId }`.
- Every change can be sent twice without harm.
- Badges always include words, not just a color.

## Review Focus
1. `code.gs` updated before the app: a device's saved list has the new version but no `replacements`. It must reload the list, not disable Replace. (Task 2)
2. Two phones reach the new `code.gs` at once: Condition and the Replacements tab are added once. (Task 3)
3. Item details are open during a swap: their old User value must not be saved back. (Task 4)
4. The live scanner must not open a form on top of the Replace dialog. (Task 4)
5. The new serial belongs to a stock item: its own name and model must not be overwritten. (Task 1)

## Task 1: Rules
**Files:** create `src/replacements.js`, `src/replacements.test.js`; modify `src/storage.js` and its test (`condition` in search, and in the CSV after User).

**Produces:** `isDefective(scan)`, `canReplaceItem(scan)`, `swapProblem(item, to)`, `swapChange(item, { to, informed })`, `checkNewSerial(scans, old, serial)` → `{ error }`, `{ stock }` or `{}`, `newItemChange(old, { details, stock, returned })`, `returnChange(item, replacements)`, `repairChange(item)`, `latestByItem(replacements)` → Map, `replacementBadge(scan, latest)` → `{ variant, text }` or null, `itemReplacements(id, replacements)`, `describeReplacement(entry, id)`.

- [ ] Failing tests for each rule in the spec, then the code. `npx vitest run src/replacements.test.js src/storage.test.js` passes.

## Task 2: Syncing
**Files:** modify `src/sync.js`, `src/stock.js` and their tests.

**Produces:** `applyReplacements(list, ops)`; `stock.replace(change)` → boolean; snapshot fields `replacements` (array) and `canReplace` (boolean).

- [ ] Failing tests: a swap works offline and reaches the sheet; sending twice leaves one line; an older Code.gs gives `canReplace: false` and nothing is queued; Review Focus 1. Then the code. `npm test` passes.

## Task 3: The sheet
**Files:** modify `app-script/code.gs`; create `app-script/code.test.js`, which runs it against an in-memory spreadsheet.

- [ ] Failing tests: an older sheet gains Condition after User and keeps its rows; `replace` adds then updates one line; a partial update to a deleted line is skipped; `getVersion` changes when the tab changes. Then the code.

## Task 4: Screens
**Files:** create `src/components/ReplaceDialog.jsx`; modify `App`, `ItemDrawer`, `ScanForm`, `Scanner`, `ScanRow`, `History`, `Home`, `Spreadsheet`, `README.md`.

- [ ] Build the screens in the spec. Leaving the Scanner page ends a replacement unless its form is open. Discard goes back to scanning for the same replacement; Cancel ends it.
- [ ] Drive swap, New item, rescan, Mark returned and Mark repaired in a real browser with Playwright, with screenshots on desktop and phone. `npm test`, `npm run lint` and `npm run build` pass.
