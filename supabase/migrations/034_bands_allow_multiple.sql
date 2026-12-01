-- 034: Let students join more than one band event. The two Battle of Bands groups and Western Acoustic Music Group
-- all run 9 Dec 3:45-5:45 PM, but band members often play in more than one group. Same switch as 033 used for the
-- solo singing events: session_clash skips events whose conflict_policy is 'ignore'.
update public.events set conflict_policy = 'ignore'
 where id in ('57cfd1ca-bec8-50e6-8fec-16b73b275ab8',   -- Battle of Bands (Indian Electric Group)
              '4fa91a9b-0b64-5d01-9c12-5fb366b338f2',   -- Battle of Bands (Western Electric Group)
              '8d552e7a-2ba6-56e2-ad19-34507e688b96');  -- Western Acoustic Music Group
