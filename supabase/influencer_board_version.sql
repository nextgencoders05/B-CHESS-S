begin;
-- Existing rows stay at version 1. New admin saves explicitly write version 2.
alter table public.influencer_board add column if not exists design_version integer not null default 1;
alter table public.influencer_pieces drop constraint if exists influencer_pieces_png_check;
alter table public.influencer_pieces add constraint influencer_pieces_png_check
  check (length(png)<=11200000 and png like 'data:image/png;base64,%');
notify pgrst, 'reload schema';
commit;
