-- seen-ready-made-vertical-task.md, phase 3: «ملابس جاهزة» opens for sign-up (readiness 'ready'), now that golden
-- path 46 is green -- in the same release as the site's card «متاح» and /ready-made-clothing-software.
UPDATE public.verticals SET readiness = 'ready' WHERE key = 'ready_made';
