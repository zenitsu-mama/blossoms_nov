-- 035: Two fixes for mandatory events.
--
-- 1. A postponed or cancelled session no longer makes an event count as held. Dumb Charades was postponed from
--    2 Dec but still counted as held, so every student was treated as having attended it (progress, the dashboard's
--    "Completed requirement", and participation points). Same function as 008, with the status check added.
--
-- 2. Winners can be declared for mandatory events. Nobody registers for them, so the winner picker had nobody to
--    choose from. For a mandatory event it now lists every active student who was not marked absent (attendance at
--    a mandatory event counts unless marked absent), plus anyone already declared a winner. Winners score for their
--    class, as mandatory events are class-wise. Other events are unchanged.
--
-- 3. "Completed requirement" counts mandatory events held so far: a student completes with enough chosen events
--    attended and no absence at any mandatory event held so far. It used to need every mandatory event, held or
--    not, so with Dumb Charades still to come nobody could complete. Same function as 008, with that one line changed.

create or replace function public.event_held(p_event_id uuid)
returns boolean language sql stable set search_path = public as $$
  select exists(select 1 from public.events e where e.id = p_event_id and e.status = 'completed')
      or exists(select 1 from public.event_attendance a where a.event_id = p_event_id)
      or exists(select 1 from public.event_schedule_slots sl
                 where sl.event_id = p_event_id
                   and sl.status not in ('rescheduled', 'cancelled')
                   and coalesce((sl.starts_at at time zone 'Asia/Kolkata')::date, sl.slot_date)
                       <= (now() at time zone 'Asia/Kolkata')::date)
$$;

create or replace function public.admin_event_entrants(p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_admin();
  if (select is_mandatory from public.events where id = p_event_id) then
    return (
      select coalesce(jsonb_agg(jsonb_build_object('kind', 'student', 'student_id', s.id, 'label', s.full_name,
               'detail', s.register_number || ' · ' || coalesce(s.class_name, '')) order by s.full_name), '[]'::jsonb)
        from public.students s
       where (s.student_status = 'active'
              and not exists (select 1 from public.event_attendance a
                               where a.event_id = p_event_id and a.student_id = s.id and a.status = 'absent'))
          or exists (select 1 from public.event_winners w where w.event_id = p_event_id and w.student_id = s.id)
    );
  end if;
  return (
    select coalesce(jsonb_agg(y.x order by y.x ->> 'label'), '[]'::jsonb) from (
      select distinct on (coalesce(er.team_id, er.student_id))
        case when t.id is not null
          then jsonb_build_object('kind', 'team', 'team_id', t.id, 'label', t.team_name,
                 'detail', (select string_agg(ms.full_name, ', ') from public.team_members tm join public.students ms on ms.id = tm.student_id where tm.team_id = t.id))
          else jsonb_build_object('kind', 'student', 'student_id', s.id, 'label', s.full_name,
                 'detail', s.register_number || ' · ' || coalesce(s.class_name, ''))
        end as x
      from public.event_registrations er
      join public.students s on s.id = er.student_id
      left join public.teams t on t.id = er.team_id
      where er.event_id = p_event_id and er.registration_status <> 'cancelled'
    ) y
  );
end $$;

create or replace function public.student_progress()
returns table (student_id uuid, class_name text, registered_chosen bigint, chosen_attended bigint,
               mandatory_attended bigint, mandatory_held bigint, mandatory_total bigint,
               min_chosen integer, completed boolean)
language sql stable security definer set search_path = public as $$
  with cfg as (select coalesce((select min_chosen_events from public.fest_settings limit 1), 2) as min_chosen),
  mand as (
    select e.id, public.event_held(e.id) as held
    from public.events e where e.is_mandatory and e.status in ('published', 'completed')
  ),
  chosen_present as (
    select a.student_id, count(*) as n
    from public.event_attendance a join public.events e on e.id = a.event_id
    where a.status = 'present' and not e.is_mandatory
    group by a.student_id
  ),
  chosen_reg as (
    select r.student_id, count(*) as n
    from public.event_registrations r join public.events e on e.id = r.event_id
    where r.registration_status <> 'cancelled' and not e.is_mandatory
    group by r.student_id
  ),
  mand_absent as (
    select a.student_id, count(*) as n
    from public.event_attendance a join mand m on m.id = a.event_id and m.held
    where a.status = 'absent'
    group by a.student_id
  ),
  mand_counts as (
    select count(*) filter (where held) as held, count(*) as total from mand
  )
  select s.id, s.class_name,
         coalesce(cr.n, 0), coalesce(cp.n, 0),
         mc.held - coalesce(ma.n, 0), mc.held, mc.total,
         cfg.min_chosen,
         coalesce(cp.n, 0) >= cfg.min_chosen and coalesce(ma.n, 0) = 0
  from public.students s
  cross join cfg cross join mand_counts mc
  left join chosen_present cp on cp.student_id = s.id
  left join chosen_reg cr on cr.student_id = s.id
  left join mand_absent ma on ma.student_id = s.id
  where s.student_status = 'active'
$$;

revoke execute on function public.student_progress() from public, anon, authenticated;
