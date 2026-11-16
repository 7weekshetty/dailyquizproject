-- DEVELOPMENT SEED ONLY. Never run against production.
-- Inserts clearly-labelled sample questions as UNVERIFIED drafts. An admin must submit and verify them
-- (and may replace the sources) before they can enter a quiz. No fake users, scores or leaderboard rows.

insert into public.questions (category_id, prompt, options, correct_index, explanation, difficulty, source_reference)
select c.id, v.prompt,
       (select jsonb_agg(jsonb_build_object('text', o)) from unnest(v.opts) o),
       v.correct, v.expl, v.diff, v.src
from (values
  ('general-knowledge', '[SAMPLE] What is the capital city of India?', array['Mumbai','New Delhi','Kolkata','Chennai'], 1, 'New Delhi is the capital of India.', 'easy', 'https://en.wikipedia.org/wiki/New_Delhi'),
  ('indian-geography', '[SAMPLE] Which river is the longest within India''s borders?', array['Yamuna','Godavari','Ganga','Narmada'], 2, 'The Ganga is the longest river flowing through India.', 'medium', 'https://en.wikipedia.org/wiki/Ganges'),
  ('science-and-technology', '[SAMPLE] Which planet is known as the Red Planet?', array['Venus','Mars','Jupiter','Mercury'], 1, 'Iron oxide on its surface gives Mars a reddish colour.', 'easy', 'https://en.wikipedia.org/wiki/Mars'),
  ('general-knowledge', '[SAMPLE] How many days are there in a leap year?', array['365','364','366','367'], 2, 'A leap year has an extra day, 29 February, making 366 days.', 'easy', 'https://en.wikipedia.org/wiki/Leap_year'),
  ('indian-polity-and-constitution', '[SAMPLE] In which year did the Constitution of India come into effect?', array['1947','1949','1950','1952'], 2, 'It came into effect on 26 January 1950.', 'medium', 'https://en.wikipedia.org/wiki/Constitution_of_India'),
  ('science-and-technology', '[SAMPLE] What is the chemical symbol for water?', array['O2','H2O','CO2','HO'], 1, 'Each water molecule has two hydrogen atoms and one oxygen atom.', 'easy', 'https://en.wikipedia.org/wiki/Water'),
  ('sports', '[SAMPLE] How many players are on the field for one team in a standard cricket match?', array['9','10','11','12'], 2, 'Each cricket team fields eleven players.', 'easy', 'https://en.wikipedia.org/wiki/Cricket'),
  ('space-and-astronomy', '[SAMPLE] What is the name of the galaxy that contains our Solar System?', array['Andromeda','Milky Way','Triangulum','Whirlpool'], 1, 'Our Solar System is in the Milky Way galaxy.', 'easy', 'https://en.wikipedia.org/wiki/Milky_Way'),
  ('indian-history', '[SAMPLE] Who is known as the Father of the Nation in India?', array['Jawaharlal Nehru','Sardar Patel','Mahatma Gandhi','B. R. Ambedkar'], 2, 'Mahatma Gandhi is widely called the Father of the Nation.', 'easy', 'https://en.wikipedia.org/wiki/Mahatma_Gandhi'),
  ('computer-awareness', '[SAMPLE] What does CPU stand for?', array['Central Processing Unit','Core Program Utility','Computer Personal Unit','Central Program Usage'], 0, 'CPU stands for Central Processing Unit.', 'easy', 'https://en.wikipedia.org/wiki/Central_processing_unit')
) as v(slug, prompt, opts, correct, expl, diff, src)
join public.categories c on c.slug = v.slug
where not exists (select 1 from public.questions q where q.prompt = v.prompt);
