import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Download, Eye, ExternalLink, FileUp, Trash2, X } from 'lucide-react'
import { confirmDialog } from '@/components/ui/ConfirmDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import {
  deleteReport,
  formatBytes,
  listReports,
  MAX_REPORT_BYTES,
  signedReportUrl,
  uploadReport,
  type EventReport,
} from '@/lib/api/reports'
import { useAuth } from '@/lib/auth/authStore'
import { Muted, PageHeader, Panel, SearchBox, useAdminEvents, useEventAccess } from './AdminUI'

function dateLabel(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
}

/** The open report. The bucket is private, so it loads through signed links that last an hour. */
function ReportViewer({ report, title, onClose }: { report: EventReport; title: string; onClose: () => void }) {
  const links = useQuery({
    queryKey: ['report-links', report.storage_path],
    queryFn: async () => ({
      view: await signedReportUrl(report.storage_path),
      download: await signedReportUrl(report.storage_path, report.file_name),
    }),
    staleTime: 50 * 60 * 1000,
  })

  const linkClass = 'inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border-2 border-ink text-sm font-semibold'

  return (
    <Panel
      title={title}
      actions={
        <button type="button" onClick={onClose} aria-label="Close report" className="p-2 text-ink/60 hover:text-ink">
          <X className="w-5 h-5" />
        </button>
      }
    >
      <div className="flex items-center justify-between gap-3 flex-wrap -mt-2 mb-4">
        <p className="text-sm text-ink/60 break-all">
          {report.file_name} · {formatBytes(report.file_size)} · uploaded {dateLabel(report.updated_at)}
        </p>
        {links.data && (
          <div className="flex gap-2">
            <a href={links.data.view} target="_blank" rel="noopener noreferrer" className={`${linkClass} bg-primary text-white`}>
              <ExternalLink className="w-4 h-4" aria-hidden="true" /> Open in new tab
            </a>
            <a href={links.data.download} className={`${linkClass} bg-paper`}>
              <Download className="w-4 h-4" aria-hidden="true" /> Download
            </a>
          </div>
        )}
      </div>

      {links.isLoading ? (
        <Skeleton className="h-[60vh]" />
      ) : links.isError ? (
        <Muted>{(links.error as Error).message}</Muted>
      ) : (
        <>
          <div className="hidden md:block rounded-xl border-2 border-ink overflow-hidden bg-white">
            <iframe title={`${title} report`} src={`${links.data!.view}#view=FitH`} className="w-full h-[80vh]" />
          </div>
          <p className="md:hidden text-sm text-ink/60">Tap Open in new tab to read the report on your phone.</p>
        </>
      )}
    </Panel>
  )
}

export default function AdminReports() {
  const { admin } = useAuth()
  const access = useEventAccess()
  const queryClient = useQueryClient()
  const events = useAdminEvents()
  const reports = useQuery({ queryKey: ['event-reports'], queryFn: listReports })
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)

  const byEvent = new Map<string, EventReport>((reports.data ?? []).map((r) => [r.event_id, r]))
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['event-reports'] })

  const upload = useMutation({
    mutationFn: ({ eventId, file }: { eventId: string; file: File }) => uploadReport(eventId, file, admin?.id),
    onMutate: ({ eventId }) => setBusy(eventId),
    onSuccess: () => {
      toast.success('Report uploaded')
      refresh()
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setBusy(null),
  })
  const remove = useMutation({
    mutationFn: (r: EventReport) => deleteReport(r.event_id, r.storage_path),
    onMutate: (r) => setBusy(r.event_id),
    onSuccess: (_, r) => {
      toast.success('Report removed')
      if (viewing === r.event_id) setViewing(null)
      refresh()
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setBusy(null),
  })

  const q = search.trim().toLowerCase()
  const list = (events.data ?? []).filter((e) => !q || e.title.toLowerCase().includes(q))
  const groups = new Map<string, typeof list>()
  for (const e of list) {
    const key = e.category?.name ?? 'Other'
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const uploaded = (events.data ?? []).filter((e) => byEvent.has(e.id)).length
  const totalBytes = (reports.data ?? []).reduce((sum, r) => sum + r.file_size, 0)

  const openReport = viewing ? byEvent.get(viewing) : undefined
  const openTitle = (events.data ?? []).find((e) => e.id === viewing)?.title ?? openReport?.event?.title ?? 'Report'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description={`One PDF report per event (up to ${formatBytes(MAX_REPORT_BYTES)}). Only admins can see reports. Uploading again replaces the old file.`}
      />

      {openReport && <ReportViewer key={openReport.storage_path} report={openReport} title={openTitle} onClose={() => setViewing(null)} />}

      <Panel
        title={`${uploaded} of ${events.data?.length ?? 0} events have a report`}
        actions={<span className="text-sm text-ink/60">{totalBytes ? formatBytes(totalBytes) : '0 KB'} stored</span>}
      >
        <div className="mb-4 max-w-sm">
          <SearchBox value={search} onChange={setSearch} placeholder="Search events" id="reports-search" />
        </div>

        {events.isLoading || reports.isLoading ? (
          <Skeleton className="h-64" />
        ) : list.length === 0 ? (
          <Muted>No events match.</Muted>
        ) : (
          <div className="space-y-6">
            {[...groups.entries()].map(([cat, evs]) => (
              <section key={cat}>
                <h3 className="font-display text-xl uppercase text-ink mb-2">{cat}</h3>
                <ul className="divide-y-2 divide-ink/10 rounded-xl border-2 border-ink bg-paper">
                  {evs.map((e) => {
                    const r = byEvent.get(e.id)
                    const canEdit = access.canManage(e.id)
                    const working = busy === e.id
                    return (
                      <li key={e.id} className={`flex items-center justify-between gap-3 px-3 py-2.5 flex-wrap ${viewing === e.id ? 'bg-blossoms-yellow/30' : ''}`}>
                        <div className="min-w-0">
                          <p className="font-semibold text-ink">{e.title}</p>
                          <p className="text-xs text-ink/60 break-all">
                            {r ? `${r.file_name} · ${formatBytes(r.file_size)}` : 'No report yet'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {r && (
                            <button
                              type="button"
                              onClick={() => {
                                setViewing(e.id)
                                window.scrollTo({ top: 0, behavior: 'smooth' })
                              }}
                              className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border-2 border-ink text-sm font-semibold"
                            >
                              <Eye className="w-4 h-4" aria-hidden="true" /> View
                            </button>
                          )}
                          {canEdit && (
                            <label
                              className={`inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border-2 border-ink text-sm font-semibold cursor-pointer ${
                                working ? 'opacity-50 pointer-events-none' : r ? 'bg-paper' : 'bg-blossoms-yellow'
                              }`}
                            >
                              <FileUp className="w-4 h-4" aria-hidden="true" />
                              {working ? 'Working…' : r ? 'Replace' : 'Upload PDF'}
                              <input
                                type="file"
                                accept="application/pdf,.pdf"
                                className="sr-only"
                                disabled={working}
                                onChange={(ev) => {
                                  const file = ev.target.files?.[0]
                                  ev.target.value = ''
                                  if (file) upload.mutate({ eventId: e.id, file })
                                }}
                              />
                            </label>
                          )}
                          {canEdit && r && (
                            <button
                              type="button"
                              disabled={working}
                              aria-label={`Remove report for ${e.title}`}
                              onClick={async () => {
                                const ok = await confirmDialog(`The PDF for ${e.title} will be deleted.`, {
                                  title: 'Remove this report?',
                                  confirmLabel: 'Remove',
                                  danger: true,
                                })
                                if (ok) remove.mutate(r)
                              }}
                              className="p-2 text-ink/50 hover:text-comic-red-deep disabled:opacity-30"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
