-- همزة وصل: private storage for client logos/backgrounds. Idempotent.
-- Bucket is private. Anon can read only objects referenced by an ACTIVE profile.
-- No anon insert/update/delete policy is created. Uploads must happen through
-- Supabase Dashboard or a trusted server using service_role; never put service_role in frontend.

alter table public.link_profiles add column if not exists logo_path text;
alter table public.link_profiles add column if not exists background_path text;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('link-assets','link-assets',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=2097152,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];

-- Keep public JSON aware of storage paths without exposing secrets.
create or replace function public.link_public_json(p public.link_profiles) returns jsonb
language sql stable as $$
  select jsonb_build_object('slug',p.slug,'business_name',p.business_name,'template',p.template,
    'plan',p.plan,'status',p.status,'colors',p.colors,'logo_url',p.logo_url,
    'logo_path',p.logo_path,'background_path',p.background_path,'data',p.data,
    'buttons',p.buttons,'custom_domain',p.custom_domain,'updated_at',p.updated_at)
$$;

drop policy if exists link_assets_active_select on storage.objects;
create policy link_assets_active_select on storage.objects
for select to anon, authenticated
using (
  bucket_id='link-assets'
  and exists (
    select 1 from public.link_profiles p
    where p.status='active'
      and storage.objects.name in (p.logo_path,p.background_path)
  )
);

-- Deliberately no INSERT/UPDATE/DELETE policies for anon/authenticated.
-- Recommended object names: <slug>/logo-<random>.webp and <slug>/background-<random>.webp
-- Limits: 2 MB max, JPEG/PNG/WebP only. Compress logos to <=512px and backgrounds to <=1600px before upload.
