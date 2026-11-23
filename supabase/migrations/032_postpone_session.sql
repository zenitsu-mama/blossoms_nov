-- 032: Postpone a session from the admin event editor.
--
-- A postponed session (status 'rescheduled', migration 017) keeps its slot and its registrations, and every page shows
-- it as "new date soon". Saving a new date or start time for it puts it back on the schedule (slot_clear_postponed).
create or replace function public.admin_postpone_event_slot(p_slot_id uuid, p_notify boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_admin    uuid := public.current_admin_profile_id();
  v_slot     public.event_schedule_slots%rowtype;
  v_title    text;
  v_single   boolean;
  v_notified integer := 0;
begin
  select * into v_slot from public.event_schedule_slots where id = p_slot_id for update;
  if not found then
    return jsonb_build_object('success', false, 'error_code', 'SLOT_NOT_FOUND', 'message', 'That session no longer exists. Reload the page.');
  end if;
  if v_admin is null or not public.can_manage_event(v_slot.event_id) then
    raise exception 'FORBIDDEN: you cannot edit this event' using errcode = '42501';
  end if;
  if v_slot.status = 'rescheduled' then
    return jsonb_build_object('success', false, 'error_code', 'ALREADY_POSTPONED', 'message', 'This session is already postponed.');
  end if;

  update public.event_schedule_slots set status = 'rescheduled' where id = p_slot_id;
  select title into v_title from public.events where id = v_slot.event_id;

  if p_notify then
    select count(*) = 1 into v_single from public.event_schedule_slots where event_id = v_slot.event_id;
    insert into public.notifications (title, body, link, audience, student_id)
    select v_title || ': postponed',
           v_title || ' has been postponed. The new date will be announced soon. Your registration stays.',
           '/app/my-events', 'student', r.student_id
      from public.event_registrations r
     where r.event_id = v_slot.event_id
       and r.registration_status in ('confirmed', 'waitlisted')
       and (r.slot_id = p_slot_id or (r.slot_id is null and v_single));
    get diagnostics v_notified = row_count;
  end if;

  insert into public.audit_logs (actor_id, actor_role, action, resource, resource_id, detail)
  values (v_admin, public.current_admin_role()::text, 'slot_postpone', 'event_schedule_slots', p_slot_id,
          jsonb_build_object('event_id', v_slot.event_id, 'title', v_title, 'date', v_slot.slot_date,
                             'starts_at', v_slot.starts_at, 'notified', v_notified));

  return jsonb_build_object('success', true, 'notified', v_notified,
    'message', case when v_notified > 0 then 'Session postponed. ' || v_notified || ' registered students were told.'
                    else 'Session postponed.' end);
end $$;

revoke execute on function public.admin_postpone_event_slot(uuid, boolean) from public, anon;
grant execute on function public.admin_postpone_event_slot(uuid, boolean) to authenticated;
