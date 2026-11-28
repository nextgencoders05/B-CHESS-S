begin;
create table if not exists public.influencer_visibility (
 id integer primary key check (id=1), published boolean not null default false
);
insert into public.influencer_visibility values (1,false) on conflict (id) do nothing;
alter table public.influencer_visibility enable row level security;
revoke all on public.influencer_visibility from public,anon,authenticated;
grant select on public.influencer_visibility to authenticated,anon;
grant update(published) on public.influencer_visibility to authenticated;
drop policy if exists visibility_read on public.influencer_visibility;
create policy visibility_read on public.influencer_visibility for select using(true);
drop policy if exists visibility_admin on public.influencer_visibility;
create policy visibility_admin on public.influencer_visibility for update to authenticated
 using(public.is_admin()) with check(public.is_admin());

create or replace function public.influencer_access() returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('published',published,'admin',public.is_admin(),'uid',auth.uid()) from public.influencer_visibility where id=1
$$;
revoke all on function public.influencer_access() from public;
grant execute on function public.influencer_access() to authenticated,anon;

do $$
declare tbl text;
begin
 foreach tbl in array array['influencer_pieces','influencer_voice_rules','influencer_music'] loop
  execute format('drop policy if exists influencer_access_guard on public.%I',tbl);
  execute format('create policy influencer_access_guard on public.%I as restrictive for select using(public.is_admin() or exists(select 1 from public.influencer_visibility where id=1 and published))',tbl);
 end loop;
end $$;

update storage.buckets set public=false where id in ('influencer-dialogue','influencer-bgm');
-- The original dialogue guard covered SELECT as well as writes. Preserve the write restrictions.
drop policy if exists inf_audio_guard on storage.objects;
do $$
declare cmd text;
begin
 foreach cmd in array array['insert','update','delete'] loop
  execute format('drop policy if exists %I on storage.objects','inf_dialogue_guard_'||cmd);
  execute format('create policy %I on storage.objects as restrictive for %s to authenticated,anon %s %s',
   'inf_dialogue_guard_'||cmd,cmd,
   case when cmd<>'insert' then 'using(bucket_id<>''influencer-dialogue'' or public.is_admin())' else '' end,
   case when cmd<>'delete' then 'with check(bucket_id<>''influencer-dialogue'' or public.is_admin())' else '' end);
 end loop;
end $$;
drop policy if exists influencer_audio_read on storage.objects;
create policy influencer_audio_read on storage.objects for select to authenticated using
 (bucket_id in ('influencer-dialogue','influencer-bgm') and (public.is_admin() or exists(select 1 from public.influencer_visibility where published)));
drop policy if exists influencer_audio_read_guard on storage.objects;
create policy influencer_audio_read_guard on storage.objects as restrictive for select to authenticated,anon using
 (bucket_id not in ('influencer-dialogue','influencer-bgm') or public.is_admin() or exists(select 1 from public.influencer_visibility where published));
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime'
                and schemaname='public' and tablename='influencer_visibility') then
  alter publication supabase_realtime add table public.influencer_visibility;
 end if;
end $$;
notify pgrst,'reload schema';
commit;
