import { ChevronRight, TriangleAlert, UserRound } from 'lucide-react'
import { Badge } from './ui.jsx'
import { CategoryBadge } from './Category.jsx'
import { formatTime, itemName, tidyCategory } from '../storage.js'
import { replacementBadge } from '../replacements.js'
import { cn } from '../lib/utils.js'

/**
 * One scanned item in a list. The main area opens the item; `children` holds row actions.
 * The category has a column of its own, so every row's category and name line up whatever
 * their lengths. On a phone the category sits on its own line above the name instead. `latest` is
 * latestByItem(replacements), for the Replaced and Defective badges.
 */
export default function ScanRow({ scan, latest, onOpen, children }) {
  const name = itemName(scan)
  const category = tidyCategory(scan.category)
  const badge = replacementBadge(scan, latest)
  const details = [scan.model, scan.color, scan.location].filter(Boolean)

  return (
    <li className="flex items-center gap-1 border-b last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen?.(scan.id)}
        className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3 text-left transition-colors duration-150 outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:items-center sm:gap-x-4">
          <div className={cn('flex min-w-0', !category && 'hidden sm:flex')}>
            {category ? (
              <CategoryBadge category={category} className="max-w-full" />
            ) : (
              <span className="rounded-md border border-dashed px-2 py-0.5 text-xs text-muted-foreground">No category</span>
            )}
          </div>
          <div className="grid min-w-0 gap-0.5">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={name ? 'text-sm font-medium' : 'text-sm text-muted-foreground italic'}>{name || 'Unnamed item'}</span>
              {scan.serial ? (
                <span className="font-mono text-[13px] break-all text-muted-foreground">{scan.serial}</span>
              ) : (
                <Badge variant="warning">
                  <TriangleAlert aria-hidden="true" />
                  No serial number
                </Badge>
              )}
              {badge && (
                <Badge variant={badge.variant} className="max-w-full shrink whitespace-normal">
                  {badge.text}
                </Badge>
              )}
            </p>
            {(scan.user || details.length > 0 || scan.note) && (
              <p className="truncate text-xs text-muted-foreground">
                {scan.user && (
                  <span className="font-medium text-foreground/80">
                    <UserRound className="mr-1 inline size-3.5 -translate-y-px" aria-hidden="true" />
                    <span className="sr-only">User: </span>
                    {scan.user}
                    {(details.length > 0 || scan.note) && ' · '}
                  </span>
                )}
                {details.join(' · ')}
                {details.length > 0 && scan.note ? ' · ' : ''}
                {scan.note && <span className="italic">{scan.note}</span>}
              </p>
            )}
          </div>
        </div>
        <time dateTime={scan.scannedAt} className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
          {formatTime(scan.scannedAt)}
        </time>
        {!children && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      </button>
      {children && <div className="shrink-0 pr-3">{children}</div>}
    </li>
  )
}
