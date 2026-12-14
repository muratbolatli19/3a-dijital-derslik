begin;
create or replace function private.league_homework_replay_v1(p_assignment_id uuid,p_action text,p_answers jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a record; n int; matched int;
begin
 if p_action not in ('status','open','grade') or p_action is null then return null;end if;
 select h.created_at,h.test_id,t.questions,exists(select 1 from public.lesson_homework_submissions s where s.assignment_id=h.id) as done
 into a from public.lesson_homework_assignments h
 join public.profiles p on p.id=h.student_id and p.active and p.role='student'
 join public.lesson_homework_tests t on t.id=h.test_id
 where h.id=p_assignment_id and h.student_id=auth.uid() and not h.cancelled;
 if not found then return null;end if;
 if p_action='status' then
  return jsonb_build_object('repeat',a.done or not league_private.eligible_v2('homework',a.test_id::text)
   or exists(select 1 from league_private.period_v2 v where a.created_at<v.started_at));
 end if;
 if not a.done or jsonb_typeof(a.questions) is distinct from 'array' then return null;end if;
 n:=jsonb_array_length(a.questions);
 if n<1 then return null;end if;
 if p_action='open' then
  return (select jsonb_build_object('questions',jsonb_agg(jsonb_build_object('prompt',q.v->'prompt','options',q.v->'options') order by q.i))
   from jsonb_array_elements(a.questions) with ordinality q(v,i));
 end if;
 if jsonb_typeof(p_answers) is distinct from 'array' then return null;end if;
 if jsonb_array_length(p_answers)<>n then return null;end if;
 if exists(select 1 from jsonb_array_elements(a.questions) with ordinality q(v,i)
  where case when coalesce((p_answers->(q.i-1)::int)::text,'') ~ '^[0-9]{1,2}$'
   then (p_answers->>(q.i-1)::int)::int >= jsonb_array_length(q.v->'options') else true end) then return null;end if;
 select count(*) into matched from jsonb_array_elements(a.questions) with ordinality q(v,i)
 where p_answers->(q.i-1)::int = q.v->'correct_index';
 return jsonb_build_object('correct',matched,'total',n);
end $$;
create or replace function public.league_homework_replay_v1(p_assignment_id uuid,p_action text,p_answers jsonb default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select private.league_homework_replay_v1(p_assignment_id,p_action,p_answers);
$$;
revoke all on function private.league_homework_replay_v1(uuid,text,jsonb),public.league_homework_replay_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function private.league_homework_replay_v1(uuid,text,jsonb),public.league_homework_replay_v1(uuid,text,jsonb) to authenticated;
commit;
