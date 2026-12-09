-- 037: Two live totals for the front page and the admin Overview, worked out in one place.
--
--   registrations: every registration that is not cancelled, plus every active student once for each mandatory event
--                  (everyone is on its list), except Non Theme (each class sends one team) and Photography.
--   participants:  every present mark, added up over every event (a student at 3 events counts 3 times).
--
-- Only these two counts are returned, so anyone (signed in or not) may call it.
create or replace function public.public_fest_totals()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'registrations',
      (select count(*) from public.event_registrations r
         join public.events e on e.id = r.event_id
        where r.registration_status <> 'cancelled' and e.status in ('published', 'completed'))
      + (select count(*) from public.students where student_status = 'active')
        * (select count(*) from public.events
            where is_mandatory and status in ('published', 'completed')
              and slug not in ('non-theme', 'photography')),
    'participants',
      (select count(*) from public.event_attendance a
         join public.events e on e.id = a.event_id
        where a.status = 'present' and e.status in ('published', 'completed'))
  )
$$;

revoke all on function public.public_fest_totals() from public;
grant execute on function public.public_fest_totals() to anon, authenticated;
