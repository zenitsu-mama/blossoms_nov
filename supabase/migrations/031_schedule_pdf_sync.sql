-- 031: Match the site's schedule to the DOC SCHEDULE 2026 PDF (upcoming events, plus postponed sessions).
--
-- Postponed sessions get their new dates. The time of day each session already had is kept, and so is the
-- slot id, so existing registrations stay on it. Past events and the 3:45 PM evening starts are unchanged.

insert into public.venues (id, name)
values ('3f6b1a52-8c1e-5d0a-9b7e-2a4c6d8e0f11', 'Gazebo')
on conflict (id) do nothing;

-- Debate: 24 Nov, Classrooms (both sessions).
update public.event_schedule_slots set status = 'scheduled', slot_date = '2026-11-24',
  starts_at = '2026-11-24T12:45:00+05:30', ends_at = '2026-11-24T15:30:00+05:30',
  venue_id = '7e27b443-ecee-57d2-aca2-4ceb908e801d'
where id = '0631cc0a-8ad1-587b-8139-3b058bd1dd30';
update public.event_schedule_slots set status = 'scheduled', slot_date = '2026-11-24',
  starts_at = '2026-11-24T15:45:00+05:30', ends_at = '2026-11-24T19:00:00+05:30',
  venue_id = '7e27b443-ecee-57d2-aca2-4ceb908e801d'
where id = 'a9e88981-19dc-82a4-2f9d-31bb22ee7af6';

-- Pot Pourri: 30 Nov, 12:45, Classrooms.
update public.event_schedule_slots set status = 'scheduled', slot_date = '2026-11-30',
  starts_at = '2026-11-30T12:45:00+05:30', ends_at = '2026-11-30T15:30:00+05:30',
  venue_id = '7e27b443-ecee-57d2-aca2-4ceb908e801d'
where id = 'aaebd1ca-60c0-5f36-818e-469d19ce8f47';

-- Air Crash/Ship-Wreck: 1 Dec, 12:45, Classrooms.
update public.event_schedule_slots set status = 'scheduled', slot_date = '2026-12-01',
  starts_at = '2026-12-01T12:45:00+05:30', ends_at = '2026-12-01T18:00:00+05:30',
  venue_id = '7e27b443-ecee-57d2-aca2-4ceb908e801d'
where id = '1b5c9e3b-5791-5bb5-833b-53f940cbcb77';

-- Mono Acting: held 18 Nov, evening, Gazebo.
update public.event_schedule_slots set status = 'scheduled', slot_date = '2026-11-18',
  starts_at = '2026-11-18T15:45:00+05:30', ends_at = '2026-11-18T19:00:00+05:30',
  venue_id = '3f6b1a52-8c1e-5d0a-9b7e-2a4c6d8e0f11'
where id = '65ff2584-4a4e-0da6-93aa-4c4a26b92613';

-- Short Film Making: 8 Dec (online, timing TBD).
update public.event_schedule_slots set slot_date = '2026-12-08'
where id = '52983581-3bf1-5b71-b406-6eaf7c5fd3fc';

-- Collage: Gazebo / Classrooms.
update public.event_schedule_slots set venue_id = '6ed61981-82b6-598b-8b1f-95d582f1732e'
where id = 'a34ee294-ccb8-5230-b178-99afbe43e1aa';

-- JAM: Classrooms / Seminar Hall (both sessions).
update public.event_schedule_slots set venue_id = '97459620-1779-5ae0-ae22-29c22ad3d2c3'
where id in ('9a66d278-173f-5bdb-ad38-da1b2a25f7d2', '39595eb9-b7b3-31b6-e9a1-3626843544e8');
