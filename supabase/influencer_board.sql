begin;
create table if not exists public.influencer_board (
 id integer primary key check (id=1),
 png text not null check (png like 'data:image/png;base64,%' and length(png)<=11200000),
 l numeric not null, t numeric not null, r numeric not null, b numeric not null,
 check (0<=l and l<r and r<=100 and 0<=t and t<b and b<=100)
);
alter table public.influencer_board enable row level security;
revoke all on public.influencer_board from public, anon, authenticated;
grant select on public.influencer_board to anon, authenticated;
grant insert, update on public.influencer_board to authenticated;
drop policy if exists board_read on public.influencer_board;
create policy board_read on public.influencer_board for select using
 (public.is_admin() or exists(select 1 from public.influencer_visibility where id=1 and published));
drop policy if exists board_admin on public.influencer_board;
create policy board_admin on public.influencer_board for all to authenticated
 using(public.is_admin()) with check(public.is_admin());
notify pgrst,'reload schema';
commit;
