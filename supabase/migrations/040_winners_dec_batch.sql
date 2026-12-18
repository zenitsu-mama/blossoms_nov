-- Winners announced in the results group (18 Nov - 9 Dec) that were not on the site yet: Quiz, Digital
-- Poster Making, Greeting Card, Pencil Sketching, Non Theme, Extempore. 1st and 2nd place only (the site
-- shows no third place). Quiz 1st place were three students from different registered teams, so they are
-- listed individually. Non Theme had no teams on the site, so its two winning teams are created here.
do $$
declare
  v_event uuid;
  v_team uuid;
  w record;
begin
  -- Non Theme teams
  select id into v_event from public.events where slug = 'non-theme';
  for w in select * from (values
    ('Team Arangam', array['2411109','2410122','2410124','2411143','2411121','2511406','2510340','2510343',
                           '2510210','2610217','2610141','2610170','2610122','2610261','2611136']),
    ('Rhythm of Dance', array['2411401','2611311','2610368','2511028','2411144','2617036','2511570','2617035','2410358'])
  ) v(team_name, regs)
  loop
    if not exists (select 1 from public.teams where event_id = v_event and lower(team_name) = lower(w.team_name)) then
      insert into public.teams (event_id, team_name, leader_student_id, slot_id)
      values (v_event, w.team_name,
              (select id from public.students where register_number = w.regs[1]),
              (select id from public.event_schedule_slots where event_id = v_event order by slot_date limit 1))
      returning id into v_team;
      insert into public.team_members (team_id, student_id, is_leader)
      select v_team, s.id, s.register_number = w.regs[1]
      from public.students s where s.register_number = any (w.regs);
    end if;
  end loop;

  -- Winners: (event slug, place, register number or team name)
  for w in select * from (values
    ('quiz',                  1, '2410527', null),          -- Libin James
    ('quiz',                  1, '2311507', null),          -- Andrew Puttam
    ('quiz',                  1, '2311380', null),          -- Yuvraj Kumar
    ('quiz',                  2, null, '3 Braincells left'),
    ('digital-poster-making', 1, '2411172', null),          -- Sreesh S
    ('digital-poster-making', 2, '2411556', null),          -- Sriya Mathur
    ('greeting-card',         1, '2611171', null),          -- Sandhya Sujai
    ('greeting-card',         2, '2610229', null),          -- Haashini I
    ('pencil-sketching',      1, '2411172', null),          -- Sreesh S
    ('pencil-sketching',      2, '2611167', null),          -- S R Harshini Shreeya
    ('non-theme',             1, null, 'Team Arangam'),
    ('non-theme',             2, null, 'Rhythm of Dance'),
    ('extempore',             1, '2510435', null),          -- Manasi Patra
    ('extempore',             2, '2611135', null)           -- Juana Jaison
  ) v(slug, place, reg, team_name)
  loop
    select id into v_event from public.events where slug = w.slug;
    insert into public.event_winners (event_id, position, student_id, team_id, is_approved)
    select v_event, w.place,
           (select id from public.students where register_number = w.reg),
           (select id from public.teams where event_id = v_event and lower(team_name) = lower(w.team_name)),
           true
    where not exists (
      select 1 from public.event_winners ew where ew.event_id = v_event and ew.position = w.place
        and ew.student_id is not distinct from (select id from public.students where register_number = w.reg)
        and ew.team_id is not distinct from (select id from public.teams where event_id = v_event and lower(team_name) = lower(w.team_name)));
  end loop;

  -- Same notice the admin screen sends when results are declared.
  insert into public.notifications (title, body, link, audience, event_id)
  select 'Results: ' || e.title, 'Winners for ' || e.title || ' have been announced.', '/winners', 'event', e.id
  from public.events e
  where e.slug in ('quiz','digital-poster-making','greeting-card','pencil-sketching','non-theme','extempore')
    and not exists (select 1 from public.notifications n where n.event_id = e.id and n.title = 'Results: ' || e.title);
end $$;
