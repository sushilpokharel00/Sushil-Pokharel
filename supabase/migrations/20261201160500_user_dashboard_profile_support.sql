alter table public.profiles
  add column if not exists phone_number text not null default ''
    check (char_length(phone_number) <= 40),
  add column if not exists emergency_contact text not null default ''
    check (char_length(emergency_contact) <= 160),
  add column if not exists address text not null default ''
    check (char_length(address) <= 500);

grant insert (user_id, phone_number, emergency_contact, address) on public.profiles to authenticated;
grant update (phone_number, emergency_contact, address) on public.profiles to authenticated;

alter table public.support_requests
  add column if not exists category text not null default 'other',
  add column if not exists priority text not null default 'normal',
  add column if not exists status text not null default 'open',
  add column if not exists attachment_path text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'support_requests_category_check'
      and conrelid = 'public.support_requests'::regclass
  ) then
    alter table public.support_requests
      add constraint support_requests_category_check
      check (category in ('account', 'technical', 'content', 'other'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'support_requests_priority_check'
      and conrelid = 'public.support_requests'::regclass
  ) then
    alter table public.support_requests
      add constraint support_requests_priority_check
      check (priority in ('low', 'normal', 'high'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'support_requests_status_check'
      and conrelid = 'public.support_requests'::regclass
  ) then
    alter table public.support_requests
      add constraint support_requests_status_check
      check (status in ('open', 'in_progress', 'resolved'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'support_requests_attachment_path_check'
      and conrelid = 'public.support_requests'::regclass
  ) then
    alter table public.support_requests
      add constraint support_requests_attachment_path_check
      check (
        attachment_path is null
        or (
          char_length(attachment_path) between 1 and 200
          and attachment_path !~ '(^/|(^|/)\.\.(/|$))'
        )
      );
  end if;
end;
$$;

revoke insert, update on public.support_requests from authenticated;
grant insert (user_id, requester_email, subject, message, category, priority, attachment_path)
  on public.support_requests to authenticated;
grant update (admin_reply, replied_at, status) on public.support_requests to authenticated;

drop policy if exists "Users can create their own support requests" on public.support_requests;
create policy "Users can create their own support requests"
  on public.support_requests
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select auth.jwt() ->> 'email') = requester_email
    and status = 'open'
    and admin_reply is null
    and replied_at is null
    and (
      attachment_path is null
      or split_part(attachment_path, '/', 1) = (select auth.uid()::text)
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'support-attachments',
  'support-attachments',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Request owners and Super Admins read support attachments" on storage.objects;
create policy "Request owners and Super Admins read support attachments"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and (
      (storage.foldername(name))[1] = (select auth.uid()::text)
      or (
        (select auth.jwt() -> 'app_metadata' ->> 'role') = 'super_admin'
        and (select auth.jwt() ->> 'aal') = 'aal2'
      )
    )
  );

drop policy if exists "Users upload their own support attachments" on storage.objects;
create policy "Users upload their own support attachments"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'support-attachments'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );