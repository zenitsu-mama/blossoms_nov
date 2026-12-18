import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

/** Supabase Storage bucket for event report PDFs (migration 041). */
export const REPORTS_BUCKET = 'event-reports'
/** Same cap as the bucket: 10 MB per PDF. */
export const MAX_REPORT_BYTES = 10 * 1024 * 1024

export interface EventReport {
  event_id: string
  storage_path: string
  file_name: string
  file_size: number
  updated_at: string
  event: {
    id: string
    title: string
    slug: string
    category: { name: string; slug: string } | null
  } | null
}

const SELECT = 'event_id, storage_path, file_name, file_size, updated_at, event:events(id, title, slug, category:event_categories(name, slug))'

/**
 * The bucket is private (migration 042): files open through a signed link that works for one hour.
 * Only signed-in admins can make one. Pass a file name to get a link that downloads instead of opening.
 */
export async function signedReportUrl(path: string, downloadAs?: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(REPORTS_BUCKET)
    .createSignedUrl(path, 60 * 60, downloadAs ? { download: downloadAs } : undefined)
  if (error || !data) throw new Error(error?.message ?? 'Could not open the report.')
  return data.signedUrl
}

export function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/** Every uploaded report with its event. Admins only: anyone else gets an empty list. */
export async function listReports(): Promise<EventReport[]> {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase.from('event_reports').select(SELECT)
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as EventReport[]
}

/**
 * Upload a PDF as the report for an event, replacing any earlier one. Each upload gets a new path so the
 * CDN can cache files for a long time without ever serving an old copy; the old file is removed afterwards.
 */
export async function uploadReport(eventId: string, file: File, adminId?: string | null): Promise<void> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF file.')
  if (file.size > MAX_REPORT_BYTES) throw new Error(`That PDF is ${formatBytes(file.size)}. The limit is 10 MB; compress it and try again.`)

  const { data: old } = await supabase.from('event_reports').select('storage_path').eq('event_id', eventId).maybeSingle()

  const path = `${eventId}/${Date.now()}.pdf`
  const bucket = supabase.storage.from(REPORTS_BUCKET)
  const up = await bucket.upload(path, file, { contentType: 'application/pdf', cacheControl: '31536000', upsert: false })
  if (up.error) throw new Error(up.error.message)

  const { error } = await supabase.from('event_reports').upsert(
    {
      event_id: eventId,
      storage_path: path,
      file_name: file.name,
      file_size: file.size,
      uploaded_by: adminId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'event_id' }
  )
  if (error) {
    await bucket.remove([path])
    throw new Error(error.message)
  }
  if (old?.storage_path && old.storage_path !== path) await bucket.remove([old.storage_path])
}

export async function deleteReport(eventId: string, storagePath: string): Promise<void> {
  const { error } = await supabase.from('event_reports').delete().eq('event_id', eventId)
  if (error) throw new Error(error.message)
  await supabase.storage.from(REPORTS_BUCKET).remove([storagePath])
}
