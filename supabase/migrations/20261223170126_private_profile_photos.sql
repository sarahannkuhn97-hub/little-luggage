begin;
create table public.ll_profile_photos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  photo text check (length(photo) <= 48000 and photo ~ '^data:image/jpeg;base64,[a-zA-Z0-9+/]+=*$')
);
alter table public.ll_profile_photos enable row level security;
revoke all on public.ll_profile_photos from public, anon, authenticated;
grant select, insert, update on public.ll_profile_photos to authenticated;
create policy ll_own_photo on public.ll_profile_photos for all to authenticated
 using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
notify pgrst, 'reload schema';
commit;
