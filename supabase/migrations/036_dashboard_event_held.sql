-- 036: The dashboard's per-event list says whether each event has been held (event_held), so the admin Overview can
-- count mandatory events: everyone counts as a participant there once it is held, unless marked absent.
-- Same function as 008, with 'held' added to by_event.
create or replace function public.admin_dashboard_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public.require_admin();

  with active_regs as (
    select * from public.event_registrations where registration_status <> 'cancelled'
  ),
  present as (
    select * from public.event_attendance where status = 'present'
  ),
  progress as (select * from public.student_progress()),
  first_slot as (
    select distinct on (event_id) event_id, coalesce(starts_at::date, slot_date) as event_date,
           coalesce(starts_at, slot_date::timestamptz) as sort_at
    from public.event_schedule_slots order by event_id, coalesce(starts_at, slot_date::timestamptz)
  )
  select jsonb_build_object(
    'totals', jsonb_build_object(
      'students',            (select count(*) from public.students where student_status = 'active'),
      'accounts_linked',     (select count(*) from public.students where auth_user_id is not null),
      'profiles_complete',   (select count(*) from public.students where profile_complete),
      'registrations',       (select count(*) from active_regs),
      'students_registered', (select count(distinct student_id) from active_regs),
      'teams',               (select count(distinct team_id) from active_regs where team_id is not null),
      'attendance_marked',   (select count(*) from public.event_attendance),
      'students_present',    (select count(distinct student_id) from present),
      'events',              (select count(*) from public.events where status = 'published' and registration_enabled),
      'students_completed',  (select count(*) from progress where completed)
    ),
    'rules', jsonb_build_object(
      'min_chosen',      coalesce((select min_chosen_events from public.fest_settings limit 1), 2),
      'mandatory_total', (select count(*) from public.events where is_mandatory and status in ('published', 'completed')),
      'mandatory_held',  (select count(*) from public.events e where e.is_mandatory and e.status in ('published', 'completed') and public.event_held(e.id))
    ),
    'by_category', (
      select coalesce(jsonb_agg(jsonb_build_object('category', c.name, 'slug', c.slug,
        'registrations', (select count(*) from active_regs r join public.events e on e.id = r.event_id where e.category_id = c.id),
        'present', (select count(*) from present p join public.events e on e.id = p.event_id where e.category_id = c.id)
      ) order by c.display_order), '[]'::jsonb)
      from public.event_categories c
    ),
    'by_event', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'event_id', e.id, 'slug', e.slug, 'title', e.title, 'category', c.slug,
        'event_format', e.event_format, 'event_date', fs.event_date, 'is_mandatory', e.is_mandatory, 'held', public.event_held(e.id),
        'registration_closed', e.registration_closed, 'registration_enabled', e.registration_enabled,
        'registrations', (select count(*) from active_regs r where r.event_id = e.id),
        'teams', (select count(distinct r.team_id) from active_regs r where r.event_id = e.id and r.team_id is not null),
        'present', (select count(*) from public.event_attendance a where a.event_id = e.id and a.status = 'present'),
        'absent',  (select count(*) from public.event_attendance a where a.event_id = e.id and a.status = 'absent')
      ) order by fs.sort_at nulls last, e.title), '[]'::jsonb)
      from public.events e
      join public.event_categories c on c.id = e.category_id
      left join first_slot fs on fs.event_id = e.id
      where e.status in ('published', 'completed')
    ),
    'by_class', (
      select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.class_name), '[]'::jsonb) from (
        select s.class_name,
               count(*) as students,
               count(*) filter (where s.auth_user_id is not null) as linked,
               count(*) filter (where p.registered_chosen > 0) as registered,
               count(*) filter (where p.chosen_attended > 0) as attended,
               count(*) filter (where p.completed) as completed
        from public.students s join progress p on p.student_id = s.id
        where s.student_status = 'active'
        group by s.class_name
      ) x
    )
  ) into v;
  return v;
end $$;
