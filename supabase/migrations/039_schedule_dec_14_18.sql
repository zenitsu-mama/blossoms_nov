-- Timetable for 14-18 December 2026 (from the organisers' sheet). Times are PM, India time; each
-- session keeps its old end time on the new date (Creative Writing ends 2 PM, the screening 6 PM). Reel Making (11 Dec, online), Mime (15 Dec, KE Audi)
-- and Proscenium (18 Dec, KE Audi) already matched the sheet.
with plan(slot_id, d, t, venue, title, default_end) as (values
  -- 14 Dec, Monday
  ('4c9aa8d6-874e-55b8-b3fb-0bd79610c52e'::uuid, date '2026-12-14', time '15:45', 'Garden Street',  null::text, null::time), -- Street Play
  ('0c9c254f-7ed4-56b3-929a-2d7944088478'::uuid, date '2026-12-14', time '15:45', 'Birds Park',     null, null::time),       -- Duet Dance
  ('fa2c68f8-43db-56ee-99b9-9e24c7d7fb84'::uuid, date '2026-12-14', time '14:45', 'Room 911',       null, null::time),       -- Western Solo Singing
  ('9828cd13-f6ff-59de-9d3f-7ddf42e6fc59'::uuid, date '2026-12-14', time '14:45', 'Room 911',       null, null::time),       -- Indian Folk/Film Solo Singing
  -- 15 Dec, Tuesday
  ('a34ee294-ccb8-5230-b178-99afbe43e1aa'::uuid, date '2026-12-15', time '12:45', 'Classrooms',     null, null::time),       -- Collage
  -- 16 Dec, Wednesday
  ('7c067612-00cf-5015-8f85-eff66d0f3c50'::uuid, date '2026-12-16', time '12:45', 'Classrooms',     null, time '14:00'),     -- Creative Writing
  ('52983581-3bf1-5b71-b406-6eaf7c5fd3fc'::uuid, date '2026-12-16', time '15:45', 'Seminar Hall',   'Screening', time '18:00'), -- Short Film screening
  -- 18 Dec, Friday
  ('b2c98e1f-eaa7-578d-a401-6f28284ba8b7'::uuid, date '2026-12-18', time '12:45', 'Birds Park',     null, null::time)        -- Indian Classical Dance Group
)
update public.event_schedule_slots s set
  slot_date  = p.d,
  starts_at  = (p.d + p.t) at time zone 'Asia/Kolkata',
  ends_at    = (p.d + coalesce((s.ends_at at time zone 'Asia/Kolkata')::time, p.default_end)) at time zone 'Asia/Kolkata',
  status     = 'scheduled',
  venue_id   = (select id from public.venues where name = p.venue),
  slot_title = coalesce(p.title, s.slot_title)
from plan p
where s.id = p.slot_id;
