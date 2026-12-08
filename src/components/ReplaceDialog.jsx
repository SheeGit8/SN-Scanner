import { useState } from 'react'
import { ArrowRightLeft, Check, ChevronRight, Plus } from 'lucide-react'
import { Alert, Button, Dialog, Field, Input } from './ui.jsx'
import { itemName } from '../storage.js'
import { swapProblem } from '../replacements.js'
import { cn, focusRing } from '../lib/utils.js'

export const OLD_SCRIPT_TEXT = 'Update code.gs in Apps Script to use this.'

/** A tick box with its label, as one large tap target. */
export function CheckField({ checked, onChange, children }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium hover:bg-muted/50">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className={cn('size-4 shrink-0 accent-primary', focusRing)} />
      {children}
    </label>
  )
}

function Choice({ icon: Icon, title, text, ...props }) {
  return (
    <button
      type="button"
      className={cn(
        'flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors duration-150 hover:bg-muted/50 disabled:pointer-events-none disabled:opacity-50',
        focusRing,
      )}
      {...props}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{text}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  )
}

/**
 * Replace an item someone uses: it went to another employee, or they get a new one. `start` is
 * { to, fromScan } when it was opened by scanning the item at someone's desk: then "IT was not
 * informed" starts ticked, and `to` is the user typed in the scan form.
 */
export default function ReplaceDialog({ item, start, canReplace, onSwap, onNewItem, onClose }) {
  const [swapping, setSwapping] = useState(false)
  const [to, setTo] = useState(start?.to ?? '')
  const [notInformed, setNotInformed] = useState(!!start?.fromScan)
  const [tried, setTried] = useState(false)
  const problem = swapProblem(item, to)

  function submit(e) {
    e.preventDefault()
    if (!swapping) return
    setTried(true)
    if (!problem) onSwap({ to, informed: !notInformed })
  }

  return (
    <Dialog
      open
      onClose={onClose}
      onSubmit={submit}
      eyebrow="Replace"
      title={[itemName(item) || 'Unnamed item', item.serial].filter(Boolean).join(' · ')}
      description={`Now with ${item.user}`}
      footer={
        swapping && (
          <>
            <Button variant="outline" onClick={() => setSwapping(false)}>
              Back
            </Button>
            <Button type="submit">
              <Check aria-hidden="true" />
              Save replacement
            </Button>
          </>
        )
      }
    >
      {swapping ? (
        <div className="grid gap-4">
          <Field id="replace-to" label="Now used by" required error={tried ? problem : ''}>
            {(p) => <Input {...p} autoFocus value={to} onChange={(e) => setTo(e.target.value)} placeholder="e.g. Maria Santos" autoComplete="off" />}
          </Field>
          <CheckField checked={notInformed} onChange={setNotInformed}>
            IT was not informed
          </CheckField>
        </div>
      ) : (
        <div className="grid gap-3">
          {!canReplace && <Alert variant="warning">{OLD_SCRIPT_TEXT}</Alert>}
          <Choice
            icon={ArrowRightLeft}
            title="Went to another employee"
            text={`Someone else has it now. ${item.user} stays on record.`}
            disabled={!canReplace}
            onClick={() => setSwapping(true)}
          />
          <Choice
            icon={Plus}
            title="New item"
            text={`Scan a new one for ${item.user}. This one is marked Defective.`}
            disabled={!canReplace}
            onClick={onNewItem}
          />
        </div>
      )}
    </Dialog>
  )
}
