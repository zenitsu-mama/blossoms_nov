import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Download, ExternalLink, FileText } from 'lucide-react'
import { DisplayText, ComicPanel, ComicCaptionBox } from '@/components/comic/ComicPrimitives'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatBytes, listReports, reportUrl, type EventReport } from '@/lib/api/reports'

type ShownReport = EventReport & { event: NonNullable<EventReport['event']> }

function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

/** One report open on the page. Phones can't show a PDF inside a page, so they get the buttons only. */
function ReportViewer({ report, onBack }: { report: ShownReport; onBack: () => void }) {
  const url = reportUrl(report.storage_path)
  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink/70 hover:text-ink">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> All reports
      </button>

      <ComicPanel className="bg-paper p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-display text-3xl text-ink leading-tight">{report.event.title}</h2>
            <p className="text-sm text-ink/60 mt-1">
              {report.event.category?.name ?? 'Event'} report · {formatBytes(report.file_size)} · updated {dateLabel(report.updated_at)}
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border-2 border-ink bg-primary text-white font-semibold"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" /> Open PDF
            </a>
            <a
              href={`${url}?download=${encodeURIComponent(report.file_name)}`}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border-2 border-ink bg-paper text-ink font-semibold"
            >
              <Download className="w-4 h-4" aria-hidden="true" /> Download
            </a>
          </div>
        </div>
      </ComicPanel>

      <div className="hidden md:block rounded-2xl border-2 border-ink overflow-hidden bg-white">
        <iframe title={`${report.event.title} report`} src={`${url}#view=FitH`} className="w-full h-[85vh]" />
      </div>
      <p className="md:hidden text-sm text-ink/60">Tap Open PDF to read the report on your phone.</p>
    </div>
  )
}

function ReportCard({ report, onOpen }: { report: ShownReport; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group text-left rounded-2xl border-2 border-ink bg-paper p-4 shadow-[4px_4px_0_0_#111] hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_#111] transition-transform min-h-[44px]"
    >
      <div className="flex items-start gap-3">
        <span className="shrink-0 grid place-items-center w-11 h-11 rounded-xl border-2 border-ink bg-blossoms-yellow">
          <FileText className="w-5 h-5 text-ink" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block font-display text-xl text-ink leading-tight group-hover:text-primary">{report.event.title}</span>
          <span className="block text-xs text-ink/60 mt-1">
            {formatBytes(report.file_size)} · {dateLabel(report.updated_at)}
          </span>
        </span>
      </div>
    </button>
  )
}

export default function ReportsPage() {
  const { data = [], isLoading, isError } = useQuery({ queryKey: ['event-reports'], queryFn: listReports })
  const [searchParams, setSearchParams] = useSearchParams()

  const reports = data.filter((r): r is ShownReport => r.event !== null)
  const openSlug = searchParams.get('event')
  const open = openSlug ? reports.find((r) => r.event.slug === openSlug) : undefined

  const setOpen = (slug: string | null) => {
    const next = new URLSearchParams(searchParams)
    if (slug) next.set('event', slug)
    else next.delete('event')
    setSearchParams(next)
    window.scrollTo({ top: 0 })
  }

  const groups = new Map<string, ShownReport[]>()
  for (const r of reports) {
    const key = r.event.category?.name ?? 'Other'
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  const sortedGroups = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, list]) => [name, list.sort((a, b) => a.event.title.localeCompare(b.event.title))] as const)

  return (
    <div className="mx-auto max-w-[1240px] px-4 py-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <DisplayText as="h1" className="text-4xl sm:text-5xl text-ink">Reports</DisplayText>
          <p className="text-ink/70 text-sm mt-1">Event reports from Blossoms 2026-27, Department of Commerce.</p>
        </div>
        <ComicCaptionBox>BLOSSOMS 2026–27</ComicCaptionBox>
      </div>

      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : open ? (
        <ReportViewer report={open} onBack={() => setOpen(null)} />
      ) : isError || reports.length === 0 ? (
        <ComicPanel className="p-6 text-center bg-paper">
          <FileText className="w-8 h-8 text-primary mx-auto mb-2" aria-hidden="true" />
          <p className="font-display text-2xl text-ink">{isError ? 'Reports could not load' : 'No reports yet'}</p>
          <p className="text-sm text-ink/60 mt-1 max-w-xl mx-auto">
            {isError ? 'Check your connection and refresh the page.' : 'Event reports are posted here after each event.'}
          </p>
        </ComicPanel>
      ) : (
        <div className="space-y-8">
          {sortedGroups.map(([name, list]) => (
            <section key={name} aria-labelledby={`reports-${name}`}>
              <h2 id={`reports-${name}`} className="font-display text-2xl text-ink uppercase mb-3">
                {name} <span className="text-ink/40 text-lg">({list.length})</span>
              </h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {list.map((r) => (
                  <ReportCard key={r.event_id} report={r} onOpen={() => setOpen(r.event.slug)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
