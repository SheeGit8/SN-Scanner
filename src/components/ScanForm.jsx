import { useState } from 'react'
import { ArrowRightLeft, Check } from 'lucide-react'
import { Alert, Button, ConfirmDialog, Dialog, Field, Input } from './ui.jsx'
import PhotoView from './PhotoView.jsx'
import { CategorySelect } from './Category.jsx'
import { CheckField } from './ReplaceDialog.jsx'
import { formatDay, formatTime, itemName, loadPrefs, tidyCategory } from '../storage.js'
import { canReplaceItem, checkNewSerial, isDefective } from '../replacements.js'

/** "today at 7:06 AM", "yesterday at …" or "on Wed, Nov 18, 2026 at …" */
function scannedPhrase(iso) {
  const day = formatDay(iso)
  const when = day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : `on ${day}`
  return `${when} at ${formatTime(iso)}`
}

const COPY = {
  camera: {
    title: 'Check the serial number',
    description: 'Read from the label. Fix any character that doesn’t match.',
    serialLabel: 'Serial number read from the label',
    serialHint: 'Check it matches the label. Tap to fix.',
    save: 'Save scan',
    discardTitle: 'Discard this scan?',
    discardText: 'The serial number and the details you typed won’t be saved.',
    discardLabel: 'Discard scan',
  },
  manual: {
    title: 'Add item',
    description: 'Add the details now, or later in the spreadsheet.',
    serialLabel: 'Serial number',
    serialHint: 'Saved in capital letters.',
    save: 'Save scan',
    discardTitle: 'Discard this scan?',
    discardText: 'The serial number and the details you typed won’t be saved.',
    discardLabel: 'Discard scan',
  },
  photo: {
    title: 'Add item from photo',
    description: 'Type the serial number from the photo, then add the details.',
    serialLabel: 'Serial number',
    serialHint: 'Copy it from the photo, or leave it blank and add it later. Saved in capital letters.',
    save: 'Save item',
    discardTitle: 'Discard this photo?',
    discardText: 'The photo and the details you typed won’t be saved.',
    discardLabel: 'Discard photo',
  },
}

/**
 * What the fields start with: the scan, plus the category, name and location remembered from the last
 * save, or those of the item it replaces.
 */
function startValues(pending, prefs, old) {
  const from = old ? { ...old, name: itemName(old) } : prefs
  return {
    serial: pending.serial,
    category: tidyCategory(from.category),
    name: from.name ?? '',
    user: '',
    model: pending.model,
    color: pending.color,
    location: from.location ?? '',
    note: '',
    returned: false,
  }
}

/**
 * The item form shown after a scan, a typed serial or a photo. `pending` is
 * { serial, model, color, source: 'camera' | 'manual' | 'photo', photoUrl?, values?, replacingId? },
 * where `values` are fields restored from a draft and `replacingId` is the item this new one
 * replaces. The serial is required, except with a photo, which already holds it. `onSave(details)`
 * may return a promise; the form stays busy until it settles. `onChange(values)` runs on every edit, so the page can keep a draft. `onReplace(item, user)`
 * is offered when the serial is listed under someone.
 */
export default function ScanForm({ pending, scans, onSave, onDiscard, onChange, onReplace }) {
  const isReplacement = !!pending.replacingId
  const old = isReplacement ? scans.find((s) => s.id === pending.replacingId) : null
  const [prefs] = useState(loadPrefs)
  const [initial] = useState(() => startValues(pending, prefs, old))
  const [values, setValues] = useState(() => ({ ...initial, ...pending.values }))
  const { serial, category, name, user, model, color, location, note, returned } = values
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [saving, setSaving] = useState(false)

  const baseCopy = COPY[pending.source] ?? COPY.manual
  const copy = isReplacement
    ? {
        ...baseCopy,
        title: old?.user ? `New item for ${old.user}` : 'New item',
        description: `Replaces ${[old && itemName(old), old?.serial].filter(Boolean).join(' · ') || 'the old item'}, which is marked Defective.`,
        save: 'Save replacement',
      }
    : baseCopy
  const isPhoto = pending.source === 'photo'
  const serialRequired = !isPhoto
  const cleanSerial = serial.trim()
  const existing = !isReplacement && cleanSerial && scans.find((s) => s.serial?.toLowerCase() === cleanSerial.toLowerCase())
  // Someone else may have deleted or replaced the old item while this form was open.
  const { error: problem, stock } = !isReplacement
    ? {}
    : old && canReplaceItem(old)
      ? checkNewSerial(scans, old, cleanSerial)
      : { error: 'The old item was deleted or already replaced. Discard this and check the list.' }
  const dirty = isPhoto || Object.keys(initial).some((key) => values[key] !== initial[key])

  const set = (key) => (value) => {
    const next = { ...values, [key]: value }
    setValues(next)
    onChange?.(next)
  }

  // Esc, the X and a backdrop tap ask first once something was typed (or a photo taken). The Discard button doesn't.
  const requestClose = () => (dirty ? setConfirmDiscard(true) : onDiscard())

  async function submit(e) {
    e.preventDefault()
    if (saving || problem || (serialRequired && !cleanSerial)) return
    setSaving(true)
    try {
      await onSave({
        serial: cleanSerial,
        category: tidyCategory(category),
        name: name.trim(),
        user: user.trim(),
        model: model.trim(),
        color: color.trim(),
        location: location.trim(),
        note: note.trim(),
        ...(isReplacement && { returned, stock }),
      })
    } finally {
      setSaving(false)
    }
  }

  // A replacement starts from the old item instead, so it leaves the remembered values alone.
  const remembered = isReplacement ? undefined : 'Remembered on this device for the next scan.'

  const text = (key, props = {}) => (p) => (
    <Input {...p} value={values[key]} onChange={(e) => set(key)(e.target.value)} autoComplete="off" {...props} />
  )

  return (
    <>
      <Dialog
        open
        busy={saving}
        onClose={requestClose}
        onSubmit={submit}
        title={copy.title}
        description={copy.description}
        footer={
          <>
            <Button variant="outline" onClick={onDiscard} disabled={saving}>
              Discard
            </Button>
            <Button type="submit" disabled={!!problem || (serialRequired && !cleanSerial)} loading={saving}>
              {!saving && <Check aria-hidden="true" />}
              {copy.save}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {pending.photoUrl && <PhotoView src={pending.photoUrl} className="h-56 sm:h-64" />}

          <div className="rounded-lg border border-l-4 border-l-foreground bg-muted/40 p-4">
            <Field id="scan-serial" label={copy.serialLabel} required={serialRequired} optional={!serialRequired} hint={copy.serialHint}>
              {(p) => (
                <Input
                  {...p}
                  value={serial}
                  onChange={(e) => set('serial')(e.target.value.toUpperCase())}
                  className="h-12 font-mono text-xl font-semibold tracking-wide sm:text-xl pointer-coarse:h-12"
                  placeholder={isPhoto ? 'e.g. 5CG1234XYZ' : undefined}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck="false"
                  data-autofocus={isPhoto || undefined}
                />
              )}
            </Field>
          </div>

          {existing && (
            <Alert variant="warning" title={existing.user ? `Listed under ${existing.user}` : 'Already in the stock list'}>
              {isDefective(existing) && 'Marked Defective. '}
              Scanned {scannedPhrase(existing.scannedAt)}
              {existing.location ? ` · ${existing.location}` : ''}. Saving adds it again.
              {onReplace && canReplaceItem(existing) && (
                <div className="mt-2.5 grid justify-items-start gap-2">
                  <p>Does someone else have it now?</p>
                  <Button variant="outline" size="sm" className="text-foreground" onClick={() => onReplace(existing, user.trim())}>
                    <ArrowRightLeft aria-hidden="true" />
                    Replace
                  </Button>
                </div>
              )}
            </Alert>
          )}

          {problem && <Alert variant="danger">{problem}</Alert>}
          {stock && (
            <Alert variant="info" title="Already in stock">
              {itemName(stock) || 'This item'} will be given to {old.user}. Only its user and location change.
            </Alert>
          )}
          {isReplacement && (
            <CheckField checked={returned} onChange={set('returned')}>
              Defective one returned to IT
            </CheckField>
          )}

          {!stock && (
            <>
              <Field id="scan-category" label="Category" optional hint={remembered}>
                {(p) => <CategorySelect {...p} value={category ?? ''} onChange={set('category')} />}
              </Field>

              <Field id="scan-name" label="Name" hint={remembered}>
                {text('name', { placeholder: 'e.g. Dell Latitude laptop', 'data-autofocus': !isPhoto || undefined })}
              </Field>

              {!isReplacement && (
                <Field id="scan-user" label="User" optional hint="The person who uses this item. Leave it blank if it’s in stock.">
                  {text('user', { placeholder: 'e.g. Juan Dela Cruz' })}
                </Field>
              )}

              <div className="grid grid-cols-2 gap-3">
                <Field id="scan-model" label="Model">
                  {text('model', { placeholder: 'e.g. 5420' })}
                </Field>
                <Field id="scan-color" label="Color">
                  {text('color', { placeholder: 'e.g. Black' })}
                </Field>
              </div>
            </>
          )}

          <Field id="scan-location" label="Location" optional hint={remembered}>
            {text('location', { placeholder: 'e.g. Stockroom B, shelf 3' })}
          </Field>

          {!stock && (
            <Field id="scan-note" label="Note" optional>
              {text('note', { placeholder: 'e.g. Charger missing', autoComplete: 'off', spellCheck: true })}
            </Field>
          )}
        </div>
      </Dialog>

      <ConfirmDialog
        open={confirmDiscard}
        title={copy.discardTitle}
        description={copy.discardText}
        cancelLabel="Keep editing"
        confirmLabel={copy.discardLabel}
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={onDiscard}
      />
    </>
  )
}
