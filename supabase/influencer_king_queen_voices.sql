alter table public.influencer_voice_rules drop constraint influencer_voice_rules_event_check;
alter table public.influencer_voice_rules add constraint influencer_voice_rules_event_check
check(event in ('first','move','capture','check','mate','taken','forkmajor','forkcheck','kingmate','kingcheck',
'threatened','piececheck','queenlost','fork','majorfork','majororcheck','firstpromotion','repeatcheck','kingreply','win','kingcheckorcapture','queenimmobile'));

create or replace function public.finish_influencer_voice_import(p_path text) returns void
language plpgsql security invoker set search_path='' as $$
declare r jsonb; embedded_clip jsonb;
begin
 if not public.is_admin() then raise exception 'Admin access required'; end if;
 delete from public.influencer_voice_import where path=p_path returning rule,jsonb_build_object('name',rule->'clips'->0->>'name','embedded','data:audio/mpeg;base64,'||audio_base64) into r,embedded_clip;
 if not found then return; end if;
 if not exists(select from storage.objects where bucket_id='influencer-dialogue' and name=p_path)
 then raise exception 'Audio upload incomplete'; end if;
 insert into public.influencer_voice_rules(id,side,speaker,event,targets,clips,playback,cooldown)
 values(r->>'id',r->>'side',r->>'speaker',r->>'event',r->>'targets',r->'clips',r->>'playback',(r->>'cooldown')::numeric)
 on conflict do nothing;
 -- Replace the inline copy after the verified storage upload, preserving edits.
 update public.influencer_voice_rules v set clips=(
   select jsonb_agg(case when clip=embedded_clip then r->'clips'->0 else clip end order by n)
   from jsonb_array_elements(v.clips) with ordinality as parts(clip,n)
 ),revision=revision+1 where id=r->>'id' and clips @> jsonb_build_array(embedded_clip);
end $$;
revoke all on function public.finish_influencer_voice_import(text) from public,anon;
grant execute on function public.finish_influencer_voice_import(text) to authenticated;
