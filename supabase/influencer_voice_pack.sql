alter table public.influencer_voice_rules drop constraint influencer_voice_rules_event_check;
alter table public.influencer_voice_rules add constraint influencer_voice_rules_event_check
check(event in ('first','move','capture','check','mate','taken','forkmajor','forkcheck','kingmate','kingcheck',
'threatened','piececheck','queenlost','fork','majorfork','majororcheck','firstpromotion','repeatcheck','kingreply','win'));

-- Private queue for transferring this pack through the project's authenticated
-- Storage API. Clients can read queued audio only with verified admin access.
create table public.influencer_voice_import (
  path text primary key check(path ~ '^[0-9a-f]{64}[.]mp3$'),
  rule jsonb not null,
  audio_base64 text not null
);
alter table public.influencer_voice_import enable row level security;
revoke all on public.influencer_voice_import from public,anon,authenticated;
grant select,delete on public.influencer_voice_import to authenticated;
create policy admin_read_import on public.influencer_voice_import for select to authenticated using(public.is_admin());
create policy admin_finish_import on public.influencer_voice_import for delete to authenticated using(public.is_admin());

create function public.finish_influencer_voice_import(p_path text) returns void
language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
 if not public.is_admin() then raise exception 'Admin access required'; end if;
 delete from public.influencer_voice_import where path=p_path returning rule into r;
 if not found then return; end if;
 if not exists(select from storage.objects where bucket_id='influencer-dialogue' and name=p_path)
 then raise exception 'Audio upload incomplete'; end if;
 insert into public.influencer_voice_rules(id,side,speaker,event,targets,clips,playback,cooldown)
 values(r->>'id',r->>'side',r->>'speaker',r->>'event',r->>'targets',r->'clips',r->>'playback',(r->>'cooldown')::numeric)
 on conflict do nothing;
end $$;
revoke all on function public.finish_influencer_voice_import(text) from public,anon;
grant execute on function public.finish_influencer_voice_import(text) to authenticated;
