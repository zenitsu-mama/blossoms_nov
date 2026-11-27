import { useEffect, useId, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Plus, Search, Trophy, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { getEventEntrants, getWinnersForEvent, setWinners, type Entrant } from '@/lib/api/admin'
import { EventSelect, Muted, PageHeader, Panel, selectClass, useEventAccess, ViewOnlyNote } from './AdminUI'

/** Events have a first and second place only (migration 029). */
const PLACES = [1, 2]
const PLACE_NAME = ['', 'First', 'Second']
const keyOf = (e: { team_id?: string | null; student_id?: string | null }) => (e.team_id ? `t:${e.team_id}` : e.student_id ? `s:${e.student_id}` : '')

/** Picks per place. A place can hold more than one entry when the judges declare a tie. */
type Picks = Record<number, string[]>

export default function AdminWinners() {
  const [eventId, setEventId] = useState('')
  const [picks, setPicks] = useState<Picks>({})
  const [notify, setNotify] = useState(true)
  const queryClient = useQueryClient()
  const canEdit = useEventAccess().canManage(eventId)

  const entrants = useQuery({ queryKey: ['admin-entrants', eventId], queryFn: () => getEventEntrants(eventId), enabled: Boolean(eventId) })
  const current = useQuery({ queryKey: ['admin-winners', eventId], queryFn: () => getWinnersForEvent(eventId), enabled: Boolean(eventId) })

  useEffect(() => {
    if (!current.data) return
    const next: Picks = {}
    for (const w of current.data) next[w.position] = [...(next[w.position] ?? []), keyOf(w)]
    setPicks(next)
  }, [current.data])

  const slotsFor = (p: number) => (picks[p]?.length ? picks[p] : [''])
  const setSlot = (p: number, i: number, value: string) =>
    setPicks((all) => ({ ...all, [p]: slotsFor(p).map((v, j) => (j === i ? value : v)) }))
  const addSlot = (p: number) => setPicks((all) => ({ ...all, [p]: [...slotsFor(p), ''] }))
  const removeSlot = (p: number, i: number) => setPicks((all) => ({ ...all, [p]: slotsFor(p).filter((_, j) => j !== i) }))

  const save = useMutation({
    mutationFn: () => {
      const winners = PLACES.flatMap((p) =>
        (picks[p] ?? []).filter(Boolean).map((key) => {
          const [kind, id] = key.split(':')
          return kind === 't' ? { position: p, team_id: id } : { position: p, student_id: id }
        })
      )
      return setWinners(eventId, winners, notify)
    },
    onSuccess: (res) => {
      if (res.success === false) return toast.error(res.message ?? 'Could not publish the results.')
      toast.success(res.count ? `${res.count} winners published` : 'Winners cleared')
      queryClient.invalidateQueries({ queryKey: ['admin-winners', eventId] })
      queryClient.invalidateQueries({ queryKey: ['public-winners'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const chosen = PLACES.flatMap((p) => picks[p] ?? []).filter(Boolean)
  const duplicate = new Set(chosen).size !== chosen.length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Winners"
        description="Declare first and second place. For a tie, add more than one winner to a place. Results appear on the public Results page and registered students are notified."
      />
      <div className="max-w-md">
        <EventSelect value={eventId} onChange={(id) => { setEventId(id); setPicks({}) }} />
      </div>

      {!eventId ? (
        <Muted>Choose an event.</Muted>
      ) : entrants.isLoading || current.isLoading ? (
        <Skeleton className="h-60 w-full max-w-2xl" />
      ) : !entrants.data?.length ? (
        <Muted>Nobody registered for this event, so there is nobody to declare.</Muted>
      ) : (
        <Panel className="max-w-2xl">
          {!canEdit && <div className="mb-4"><ViewOnlyNote /></div>}
          <fieldset disabled={!canEdit} className="min-w-0 border-0 p-0 m-0">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (duplicate) return toast.error('The same entry is picked more than once.')
              save.mutate()
            }}
            className="space-y-5"
          >
            {PLACES.map((p) => {
              const slots = slotsFor(p)
              return (
                <fieldset key={p} className="flex flex-col gap-1.5 text-sm font-semibold border-0 p-0 m-0 min-w-0">
                  <legend className="flex items-center gap-1.5 mb-1">
                    <Trophy className={p === 1 ? 'w-4 h-4 text-blossoms-yellow' : 'w-4 h-4 text-ink/40'} aria-hidden="true" />
                    {PLACE_NAME[p]} place
                    {slots.filter(Boolean).length > 1 && <span className="font-normal text-ink/60">· tie, {slots.filter(Boolean).length} winners</span>}
                  </legend>
                  {slots.map((value, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <EntrantPicker
                        entrants={entrants.data}
                        value={value}
                        onChange={(v) => setSlot(p, i, v)}
                        taken={chosen.filter((k) => k !== value)}
                        label={`${PLACE_NAME[p]} place${slots.length > 1 ? `, winner ${i + 1}` : ''}`}
                      />
                      {slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSlot(p, i)}
                          aria-label={`Remove this ${PLACE_NAME[p].toLowerCase()} place winner`}
                          className="p-1.5 text-ink/50 hover:text-comic-red-deep"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => addSlot(p)}
                      className="self-start inline-flex items-center gap-1 text-xs font-bold text-ink/70 hover:text-ink hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add another {PLACE_NAME[p].toLowerCase()} place winner (tie)
                    </button>
                  )}
                </fieldset>
              )
            })}
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="w-4 h-4 accent-[var(--color-primary)]" />
              Notify everyone registered for this event
            </label>
            {canEdit && (
              <Button type="submit" isLoading={save.isPending}>
                Publish results
              </Button>
            )}
          </form>
          </fieldset>
        </Panel>
      )}
    </div>
  )
}

const entrantName = (en: Entrant) => (en.kind === 'team' ? `Team ${en.label}` : en.label)

/**
 * Pick one entrant by typing any part of a team name, student name, class or member. A native select only jumps by
 * first letter (and every team starts with "Team"), so this searches the whole text instead.
 */
function EntrantPicker({
  entrants,
  value,
  onChange,
  taken,
  label,
}: {
  entrants: Entrant[]
  value: string
  onChange: (key: string) => void
  /** Entries already picked elsewhere; they stay in the list, marked. */
  taken: string[]
  label: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const selected = entrants.find((en) => keyOf(en) === value)

  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = entrants
    .filter((en) => {
      const text = `${en.label} ${en.detail ?? ''}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
    .slice(0, 50)

  function pick(en: Entrant) {
    onChange(keyOf(en))
    setQuery('')
    setOpen(false)
  }

  if (selected) {
    return (
      <div className={`${selectClass} flex-1 min-w-0 flex items-center justify-between gap-2`} aria-label={label}>
        <span className="min-w-0 truncate">
          <strong>{entrantName(selected)}</strong>
          {selected.detail && <span className="font-normal text-ink/60"> · {selected.detail}</span>}
        </span>
        <button
          type="button"
          onClick={() => onChange('')}
          className="shrink-0 text-xs font-bold text-ink/60 hover:text-ink hover:underline"
          aria-label={`Change ${label.toLowerCase()}`}
        >
          Change
        </button>
      </div>
    )
  }

  return (
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-ink/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={label}
        autoComplete="off"
        placeholder="Type a team, name, class or member…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((a) => Math.min(a + 1, matches.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (open && matches[active]) pick(matches[active])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
        className={`${selectClass} w-full pl-9`}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 left-0 right-0 max-h-72 overflow-y-auto rounded-xl border-2 border-ink bg-paper shadow-lg"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-sm font-normal text-ink/60">No entry matches “{query}”.</li>
          ) : (
            matches.map((en, i) => {
              const k = keyOf(en)
              return (
                <li
                  key={k}
                  role="option"
                  aria-selected={i === active}
                  // mousedown, not click: it fires before the input's blur closes the list.
                  onMouseDown={(e) => {
                    e.preventDefault()
                    pick(en)
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`px-3 py-2 text-sm cursor-pointer ${i === active ? 'bg-gutter' : ''}`}
                >
                  <span className="font-bold">{entrantName(en)}</span>
                  {taken.includes(k) && <span className="ml-1 text-xs font-bold text-comic-red-deep">(already picked)</span>}
                  {en.detail && <span className="block text-xs font-normal text-ink/60 truncate">{en.detail}</span>}
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}
