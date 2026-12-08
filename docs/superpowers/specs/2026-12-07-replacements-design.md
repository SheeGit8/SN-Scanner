# Replacements: design

Status: approved 2026-12-07 ("build so i can see").

"(my call)" marks what Claude decided. Everything else comes from the user.

## Intent
Employees pass their items to each other without telling IT. Other items break, and the employee
gets a new one and returns the defective one. Both need a record of their own, separate from
remarks (the Note field): what was replaced, and who it came from.

## Current state
- An item has one `user`. Changing it overwrites the old name.
- Scanning a serial that is already listed warns "Already in the stock list" without naming the
  user, and saving adds a duplicate.
- Nothing marks an item as defective.

## Goals
- Record that an item went from one employee to another, and whether IT was informed.
- Record that an item was replaced with a new one, through a **New item** button, and whether the
  defective one came back.
- Catch an unreported swap when the item is rescanned at someone else's desk.
- Keep every replacement, so a later one doesn't erase an earlier one.

## Non-goals (my call)
- A Replacements page in the app. The full list is a tab in the Google Sheet.
- Undoing or editing a replacement in the app. Fix mistakes in the Google Sheet.
- Approvals, notifications or employee accounts.
- Replacements through the Photo page.

## Anti-goals
- Duplicate items after a replacement.
- A replacement that looks saved but never reaches the sheet.
- Slower normal scanning: no extra steps for an item that isn't listed yet.

## Approaches
| | Approach | Verdict |
|---|---|---|
| 1 | A Replacements tab, one line per replacement, plus a Condition column on items | **Recommended (my call; the user approved the design with it).** If a swapped item later breaks and is returned, the swap is still on record. |
| 2 | Extra columns on each item, latest replacement only | Quicker to build, but the return overwrites the swap. |
| 3 | Write it into Note | Rejected. The user wants it separate from remarks. |

## Design

### What people see
**Item details** get a **Replace** button when the item has a user and isn't defective:

    Replace Logitech mouse · 2219LZ0X
    Now with Juan Dela Cruz

    [ Went to another employee ]
    [ + New item ]

**Went to another employee:** asks "Now used by" (required, must differ from the current user) and
has a tick box "IT was not informed". Saving changes the item's user and adds a line to the log.
The box starts ticked after a rescan and unticked from item details (my call).

**New item:** opens the Scanner page with a banner, "Scan or type the new item for Juan Dela Cruz.
Replacing 2219LZ0X", and a Cancel button. After a scan or a typed serial, the usual item form opens
with category, name, user and location copied from the old item, plus a tick box "Defective one
returned to IT". Saving does all of this together:
- The new item is added under Juan.
- The old item is marked Defective. Its user is cleared if it was returned, and kept if not.
- A line is added to the log.

The serial typed or scanned for the new item may already be in the list (my call):

| The serial belongs to | What happens |
|---|---|
| An item in stock (no user, not defective) | That item is given to Juan. No duplicate is added. |
| An item with another user | Can't save: "Listed under Pedro. Use Replace on that item first." |
| A defective item, or the item being replaced | Can't save, and the form says why. |

**Rescanning a listed item that has a user:** the warning becomes "Listed under Juan Dela Cruz" with
a **Replace** button. It closes the scan form and opens Replace for the listed item. Saving a
duplicate stays possible, as today.

**Defective items (my call):**
- Defective with a user means not returned: badge "Defective · not returned by Juan Dela Cruz", and a
  **Mark returned** button that clears the user and fills in the log line's Returned date.
- Defective without a user means IT has it: badge "Defective · returned to IT", and a **Mark repaired** button that
  clears the mark.

**Lists** show "Replaced · from Juan Dela Cruz" for a swap, in the warning color when IT was not
informed, and "Replacement for 2219LZ0X" for a new item. The badge comes from the item's latest log
line and shows while that line's "To" is still the item's user.

**Item details** also list the item's replacements, newest first.

**The User field** can still be edited to fix a name, and adds nothing to the log. Its hint says
"Went to someone else? Use Replace, so the old user is kept."

### What is stored
**Items:** one new field, `condition` ('' or 'Defective'), as a Condition column after User in the
Google Sheet, the app's spreadsheet (read-only there) and the CSV. Search finds it.

**Replacements:** a new tab in the same Google Sheet, made automatically like Items:

| Column | Example (swap) | Example (new item) |
|---|---|---|
| Date | 2026-12-07 10:15 | 2026-12-07 11:40 |
| Type | Employee swap | New item |
| Item | Logitech mouse | Logitech mouse |
| From | Juan Dela Cruz | Maria Santos |
| To | Maria Santos | Maria Santos |
| Old serial | 2219LZ0X | 2219LZ0X |
| New serial | (blank) | 2301AB7K |
| IT informed | No | Yes |
| Returned | (blank) | 2026-12-07 11:40 |
| Item ID, New item ID, ID | used by the app | used by the app |

Names and serials are copied into the line, so it still reads correctly after an item is deleted.

### Syncing
- New change type `{ op: 'replace', id, entry }`: adds the log line, or updates it when the ID is
  already there, so a retry is harmless. Mark returned sends the same line again with its date.
- `stock.replace(...)` queues the log line and the item changes in one go, so they work offline and
  are sent together.
- `getItems` and `applyChanges` also return `replacements`, and the list version covers that tab, so
  other devices pick up changes.
- **An older `code.gs` skips change types it doesn't know, and the app then drops them.** So when the
  sheet's last answer has no `replacements`, Replace, Mark returned and Mark repaired are disabled
  with the text "Update code.gs to use this."
- Development mode (no sheet) keeps the log in this browser.
- A replacement in progress on the Scanner page is kept on the device like other drafts, so a refresh
  doesn't lose it. Cancel and Save end it, and so does leaving the Scanner page with no form open.
  Discard only drops that scan, so a misread label can be scanned again.

### What changes where
| File | Change |
|---|---|
| `app-script/code.gs` | Condition column, Replacements tab, `replace` change, version |
| `src/replacements.js` (new) | The rules: build the changes for a swap, a new item and a return; check the new serial; pick the badge |
| `src/sync.js`, `src/stock.js` | The `replace` change, `stock.replace`, `replacements` in the snapshot |
| `src/storage.js` | `condition` in search and CSV |
| `src/components/ReplaceDialog.jsx` (new) | The Replace dialog |
| `ItemDrawer`, `ScanForm`, `Scanner`, `ScanRow`, `Spreadsheet`, `App` | Buttons, banner, badges, history |
| `README.md` | How replacements work |

## Rollout
Paste the new `code.gs` into Apps Script and deploy a new version first, then deploy the app.
Existing rows are kept.

## Testing
- Unit tests for `replacements.js`: a swap, a new item (returned and not returned), each row of the
  serial table, a later return, and the badge rules.
- Unit tests for syncing: sending twice adds one line, order is kept offline, and nothing is sent to
  an older `code.gs`.
- By hand on a phone against a copy of the sheet: rescan and swap, New item by camera and by typing,
  mark returned, mark repaired.

## Left to the builder
Exact wording, spacing and icons, following the app's existing components.
