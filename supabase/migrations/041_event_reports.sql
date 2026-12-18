-- Event reports: one PDF per event, stored in Supabase Storage and shown on the public /reports page.
-- Files live at event-reports/<event_id>/<timestamp>.pdf. A new upload gets a new path (so no stale CDN copy)
-- and the old file is removed by the app. Anyone may read; only admins who can manage the event may change it.

create table if not exists public.event_reports (
  event_id     uuid primary key references public.events(id) on delete cascade,
  storage_path text not null,
  file_name    text not null,
  file_size    bigint not null check (file_size > 0 and file_size <= 10485760),
  uploaded_by  uuid references public.admin_profiles(id) on delete set null,
  updated_at   timestamptz not null default now()
);

alter table public.event_reports enable row level security;

grant select on public.event_reports to anon, authenticated;
grant insert, update, delete on public.event_reports to authenticated;

drop policy if exists event_reports_read on public.event_reports;
create policy event_reports_read on public.event_reports for select using (true);

drop policy if exists event_reports_insert on public.event_reports;
create policy event_reports_insert on public.event_reports for insert to authenticated
  with check (public.can_manage_event(event_id));

drop policy if exists event_reports_update on public.event_reports;
create policy event_reports_update on public.event_reports for update to authenticated
  using (public.can_manage_event(event_id)) with check (public.can_manage_event(event_id));

drop policy if exists event_reports_delete on public.event_reports;
create policy event_reports_delete on public.event_reports for delete to authenticated
  using (public.can_manage_event(event_id));

-- Public bucket: PDFs only, 10 MB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-reports', 'event-reports', true, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The first folder of the object name is the event id.
create or replace function public.can_manage_report_object(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_event uuid;
begin
  begin
    v_event := split_part(p_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  return public.can_manage_event(v_event);
end $$;

grant execute on function public.can_manage_report_object(text) to authenticated;

drop policy if exists "event reports: managers read" on storage.objects;
create policy "event reports: managers read" on storage.objects for select to authenticated
  using (bucket_id = 'event-reports' and public.can_manage_report_object(name));

drop policy if exists "event reports: managers upload" on storage.objects;
create policy "event reports: managers upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-reports' and public.can_manage_report_object(name));

drop policy if exists "event reports: managers update" on storage.objects;
create policy "event reports: managers update" on storage.objects for update to authenticated
  using (bucket_id = 'event-reports' and public.can_manage_report_object(name))
  with check (bucket_id = 'event-reports' and public.can_manage_report_object(name));

drop policy if exists "event reports: managers delete" on storage.objects;
create policy "event reports: managers delete" on storage.objects for delete to authenticated
  using (bucket_id = 'event-reports' and public.can_manage_report_object(name));
