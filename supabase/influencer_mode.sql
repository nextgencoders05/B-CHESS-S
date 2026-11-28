begin;
create table if not exists public.influencer_pieces(slot text primary key check(slot ~ '^[a-h][78]$'), character_id text not null, png text not null check(length(png)<4000000 and png like 'data:image/png;base64,%'));
alter table public.influencer_pieces enable row level security;
revoke all on public.influencer_pieces from public,anon,authenticated;
grant select on public.influencer_pieces to anon,authenticated;
grant insert,update on public.influencer_pieces to authenticated;
drop policy if exists inf_read on public.influencer_pieces;
create policy inf_read on public.influencer_pieces for select using(true);
drop policy if exists inf_admin on public.influencer_pieces;
create policy inf_admin on public.influencer_pieces for all to authenticated using(public.is_admin()) with check(public.is_admin());
alter table public.influencer_pieces drop constraint if exists influencer_pieces_slot_check;
alter table public.influencer_pieces add constraint influencer_pieces_slot_check check(slot ~ '^[a-h][1278]$');
create table if not exists public.influencer_music(id integer primary key check(id=1),name text not null,path text not null check(path ~ '^[a-f0-9-]+[.]mp3$'));
alter table public.influencer_music enable row level security;
revoke all on public.influencer_music from public,anon,authenticated;
grant select on public.influencer_music to anon,authenticated;
grant insert,update on public.influencer_music to authenticated;
drop policy if exists inf_music_read on public.influencer_music;
create policy inf_music_read on public.influencer_music for select using(true);
drop policy if exists inf_music_admin on public.influencer_music;
create policy inf_music_admin on public.influencer_music for all to authenticated using(public.is_admin()) with check(public.is_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('influencer-bgm','influencer-bgm',true,52428800,array['audio/mpeg']) on conflict(id) do nothing;
drop policy if exists inf_music_upload on storage.objects;
create policy inf_music_upload on storage.objects for insert to authenticated with check(bucket_id='influencer-bgm' and public.is_admin());

drop policy if exists inf_guard_insert on storage.objects;
create policy inf_guard_insert on storage.objects as restrictive for insert to anon,authenticated  with check (bucket_id <> 'influencer-bgm' or public.is_admin());
drop policy if exists inf_guard_update on storage.objects;
create policy inf_guard_update on storage.objects as restrictive for update to anon,authenticated using (bucket_id <> 'influencer-bgm' or public.is_admin()) with check (bucket_id <> 'influencer-bgm' or public.is_admin());
drop policy if exists inf_guard_delete on storage.objects;
create policy inf_guard_delete on storage.objects as restrictive for delete to anon,authenticated using (bucket_id <> 'influencer-bgm' or public.is_admin());

create table if not exists public.influencer_voice_rules (
 id text primary key, side text not null check(side in ('w','b')), speaker text not null,
 event text not null check(event in ('first','move','capture','check','mate','taken','forkmajor','forkcheck','kingmate','kingcheck')),
 targets text not null default '', clips jsonb not null check(jsonb_typeof(clips)='array'),
 playback text not null check(playback in ('random','ordered')), cooldown numeric not null check(cooldown>=0),
 revision integer not null default 1, unique(side,speaker,event,targets)
);
alter table public.influencer_voice_rules enable row level security;
revoke all on public.influencer_voice_rules from public,anon,authenticated;
grant select on public.influencer_voice_rules to authenticated,anon;
grant insert,update on public.influencer_voice_rules to authenticated;
drop policy if exists voice_read on public.influencer_voice_rules;
create policy voice_read on public.influencer_voice_rules for select using(true);
drop policy if exists voice_admin on public.influencer_voice_rules;
create policy voice_admin on public.influencer_voice_rules for all to authenticated using(public.is_admin()) with check(public.is_admin());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('influencer-dialogue','influencer-dialogue',true,8388608,array['audio/mpeg']) on conflict(id) do nothing;
drop policy if exists inf_audio_insert on storage.objects;
create policy inf_audio_insert on storage.objects for insert to authenticated with check(bucket_id='influencer-dialogue' and public.is_admin());
drop policy if exists inf_audio_guard on storage.objects;
create policy inf_audio_guard on storage.objects as restrictive for all to authenticated,anon using(bucket_id<>'influencer-dialogue' or public.is_admin()) with check(bucket_id<>'influencer-dialogue' or public.is_admin());

notify pgrst,'reload schema';
commit;
