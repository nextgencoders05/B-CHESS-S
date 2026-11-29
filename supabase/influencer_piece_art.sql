begin;
create table public.influencer_piece_art (
 id uuid primary key default gen_random_uuid(),
 png text not null check (length(png)<=11200000 and starts_with(png,'data:image/png;base64,'))
);
alter table public.influencer_piece_art enable row level security;
revoke all on public.influencer_piece_art from public,anon,authenticated;
grant select,insert on public.influencer_piece_art to authenticated;
grant select on public.influencer_piece_art to anon;
create policy art_admin_insert on public.influencer_piece_art for insert to authenticated with check(public.is_admin());
alter table public.influencer_pieces add column art_id uuid references public.influencer_piece_art;
alter table public.influencer_pieces alter column png drop not null;
alter table public.influencer_pieces add constraint inf_has_art check (png is not null or art_id is not null);
-- Keep legacy payloads for older readers. Group exact PNGs once during migration.
insert into public.influencer_piece_art(png) select distinct png from public.influencer_pieces;
update public.influencer_pieces p set art_id=a.id from public.influencer_piece_art a where p.png=a.png;
create policy art_read on public.influencer_piece_art for select using
 (public.is_admin() or exists(select from public.influencer_pieces p where p.art_id=influencer_piece_art.id));
-- Older clients may still write inline images; prefer those on the next read.
create function public.inf_inline_piece_changed() returns trigger language plpgsql set search_path='' as $$
begin
 if new.png is not null and new.png is distinct from old.png then new.art_id=null; end if;
 return new;
end $$;
create trigger inf_inline_piece_changed before update on public.influencer_pieces
 for each row execute function public.inf_inline_piece_changed();
create function public.save_influencer_piece(p_slots text[],p_name text,p_png text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare artwork uuid;
begin
 if not public.is_admin() then raise exception 'Admin access required'; end if;
 if coalesce(cardinality(p_slots),0) not between 1 and 8 then raise exception 'Choose 1 to 8 slots'; end if;
 insert into public.influencer_piece_art(png) values(p_png) returning id into artwork;
 insert into public.influencer_pieces(slot,character_id,art_id,png)
 select distinct s,p_name,artwork,null from unnest(p_slots) s
 on conflict(slot) do update set character_id=excluded.character_id,art_id=excluded.art_id,png=null;
 return artwork;
end $$;
revoke all on function public.save_influencer_piece(text[],text,text) from public,anon;
grant execute on function public.save_influencer_piece(text[],text,text) to authenticated;
notify pgrst,'reload schema';
commit;
