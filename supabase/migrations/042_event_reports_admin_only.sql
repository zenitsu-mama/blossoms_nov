-- Event reports are for the admin console only, not the public site.
-- The bucket becomes private (files open through short-lived signed URLs) and only admins can list or read reports.
-- Uploading, replacing and removing stay limited to admins who can manage the event (migration 041).

update storage.buckets set public = false where id = 'event-reports';

revoke select on public.event_reports from anon;

drop policy if exists event_reports_read on public.event_reports;
create policy event_reports_read on public.event_reports for select to authenticated
  using (public.is_admin());

drop policy if exists "event reports: managers read" on storage.objects;
drop policy if exists "event reports: admins read" on storage.objects;
create policy "event reports: admins read" on storage.objects for select to authenticated
  using (bucket_id = 'event-reports' and public.is_admin());
