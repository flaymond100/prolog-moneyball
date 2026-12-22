-- Kit design preview (TODO 15.4, KB §5, §12): pictures of the new kit on the
-- riders' Kit page. Private: the app shows them through short-lived signed
-- URLs. Nobody writes from the app: the
-- pictures are uploaded in the Supabase dashboard (runbook §20).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kit-design', 'kit-design', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Coach and riders read the kit design"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'kit-design'
    and ((select public.has_role('coach')) or (select public.is_rider()))
  );
