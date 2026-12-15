-- Photo storage (security plan, "Photos"). All three buckets are private.
--
-- uploads: the app may only add files to its own folder ({uid}/{photoId}.jpg),
--          JPEG only, under 8 MB. Nobody can read them; the api function
--          checks each one and deletes it.
-- photos:  clean, checked photos. No app access at all; the api function
--          hands out 15-minute signed links to the owner and their matches.
-- exports: "Download my data" archives, reached only through a 7-day signed link.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('uploads', 'uploads', false, 8388608, array['image/jpeg']),
  ('photos', 'photos', false, 8388608, array['image/jpeg']),
  ('exports', 'exports', false, 209715200, array['application/zip'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "upload own photos" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{8,40}\.jpg$'
  );
