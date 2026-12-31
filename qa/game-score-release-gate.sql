-- 3/A Dijital Derslik | Oyun puanı yayın öncesi denetimi
-- Read-only. Run before every game release, including before class_games.published=true.
-- New games: enter the verified maximum from the actual client and scoring function;
-- update the database bound in the same release, test correct/incorrect/incomplete payloads,
-- the exact maximum, over-limit, duplicate, closed hours and old-period practice.
-- Never weaken authentication, eligibility, unique(student,game) or individual game limits.
-- Every returned row must be ok=true. Unknown eligible game = FAIL, not a 30 point default.
WITH expected(game_id, expected_max) AS (VALUES
    ('mat-kutle-kasifleri-v1', 150),
    ('mat-kronometre-sampiyonu-v1', 150),
    ('mat-roma-yeniceri-v1', 300),
    ('fosil-avcilari', 200),
    ('yuvarlama-koprusu', 100),
    ('hb-trafik-helikopter-v1', 100),
    ('tr-kelime-galaksisi-15-v1', 300),
    ('tr-sebep-sonuc-ekspresi-v1', 100),
    ('fen-madde-avi-v1', 150),
    ('hb-trafik-kasifleri-seyirce-v1', 150),
    ('tr-metin-postanesi-seyirce-v1', 150),
    ('mat-olcum-kasifleri-v1', 150),
    ('tr-noktalama-kupasi-v1', 150),
    ('hb-mahalle-kasifleri-v1', 40),
    ('hb-dogruyu-vur-v1', 150),
    ('hb-engelsiz-okul-v1', 120),
    ('tr-hikaye-dedektifleri-v1', 120),
    ('mat-minik-kasiyer-v1', 150)
), constraint_text AS (
 SELECT pg_get_constraintdef(oid) AS def, convalidated FROM pg_constraint
 WHERE conrelid='public.class_game_scores'::regclass AND conname='class_game_scores_score_check'
), actual AS (
 SELECT match[1] AS game_id, match[2]::int AS actual_max
 FROM constraint_text CROSS JOIN LATERAL regexp_matches(def, $$WHEN '([^']+)'::text THEN ([0-9]+)$$, 'g') AS match
), ids AS (
 SELECT game_id FROM expected
 UNION SELECT id FROM public.class_games WHERE published AND league_private.eligible_v2('game',id)
)
SELECT ids.game_id, e.expected_max, a.actual_max, COALESCE(g.published,false) AS published,
 COALESCE(league_private.eligible_v2('game',ids.game_id),false) AS eligible,
 COALESCE(e.expected_max=a.actual_max,false)
 AND COALESCE((SELECT convalidated FROM constraint_text),false) AS ok
FROM ids LEFT JOIN expected e USING(game_id) LEFT JOIN actual a USING(game_id)
LEFT JOIN public.class_games g ON g.id=ids.game_id
UNION ALL
SELECT '__unique_game_student__',NULL,NULL,false,false,EXISTS(
 SELECT 1 FROM pg_constraint WHERE conrelid='public.class_game_scores'::regclass
 AND contype='u' AND convalidated AND pg_get_constraintdef(oid)='UNIQUE (game_id, student_id)')
UNION ALL
SELECT '__league_filter_trigger__',NULL,NULL,false,false,EXISTS(
 SELECT 1 FROM pg_trigger WHERE tgrelid='public.class_game_scores'::regclass
 AND tgname='league_filter_insert_v1' AND tgenabled IN ('O','A'))
ORDER BY game_id;
