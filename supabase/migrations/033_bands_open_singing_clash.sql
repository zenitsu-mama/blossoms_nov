-- 033: Open Battle of Bands registrations, and let students take both solo singing events.
--
-- Time clashes now skip any event whose conflict_policy is 'ignore' (it was never read before). Western Solo Singing
-- and Indian Folk and film solo singing run at the same time in the same room, but students may enter both.
-- Same function as 018, with the conflict_policy check added.
create or replace function public.session_clash(p_student_id uuid, p_slot_id uuid, p_event_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select e.title || ' at ' || to_char(theirs.starts_at at time zone 'Asia/Kolkata', 'FMHH12:MI AM, DD Mon')
    from public.event_schedule_slots mine
    join public.event_registrations er
      on er.student_id = p_student_id and er.event_id <> p_event_id and er.registration_status <> 'cancelled'
    join public.event_schedule_slots theirs
      on theirs.id = er.slot_id or (er.slot_id is null and theirs.event_id = er.event_id)
    join public.events e on e.id = er.event_id
   where mine.id = p_slot_id
     and mine.status not in ('rescheduled', 'cancelled')
     and theirs.status not in ('rescheduled', 'cancelled')
     and e.conflict_policy <> 'ignore'
     and not exists (select 1 from public.events me where me.id = p_event_id and me.conflict_policy = 'ignore')
     and mine.starts_at is not null and theirs.starts_at is not null
     and mine.starts_at < coalesce(theirs.ends_at, theirs.starts_at + interval '1 hour')
     and theirs.starts_at < coalesce(mine.ends_at, mine.starts_at + interval '1 hour')
   order by theirs.starts_at
   limit 1
$$;
revoke all on function public.session_clash(uuid, uuid, uuid) from public, anon, authenticated;

update public.events set conflict_policy = 'ignore'
 where id in ('2e880692-fc50-5a9b-b610-b96c536bf9d8',   -- Western Solo Singing
              'a5dbf9fb-6deb-59ac-a402-45b247d5b806');  -- Indian Folk and film solo singing

-- Battle of Bands (Indian Electric Group, Western Electric Group) were drafts, hidden from students.
update public.events set status = 'published'
 where id in ('57cfd1ca-bec8-50e6-8fec-16b73b275ab8', '4fa91a9b-0b64-5d01-9c12-5fb366b338f2')
   and status = 'draft';
