-- Un membre change lui-même sa photo de profil depuis son espace (22/12/2026).
-- Seulement SA fiche (même e-mail que son compte, dans une association dont il est membre),
-- seulement la photo : fichier « membres/<id fiche>.<ext> » du dossier membres-photos,
-- puis membres.photo_url via la fonction changer_ma_photo (la table membres reste en écriture admin).

-- Vrai si la fiche p_membre (texte, venant d'un nom de fichier) est celle du compte connecté
create or replace function public.est_ma_fiche(p_membre text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when coalesce(p_membre,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then false
  else exists (
    select 1 from membres m
    where m.id = p_membre::uuid
      and coalesce(m.email,'') <> ''
      and lower(m.email) = lower(coalesce(auth.email(),''))
      and coalesce(is_member_of(m.association_id), false)
  ) end
$$;
revoke all on function public.est_ma_fiche(text) from public, anon;
grant execute on function public.est_ma_fiche(text) to authenticated;

-- Fichiers : le membre peut déposer / remplacer / retirer la photo de sa propre fiche
drop policy if exists membres_photos_insert_moi on storage.objects;
create policy membres_photos_insert_moi on storage.objects for insert to authenticated
  with check (bucket_id = 'membres-photos' and split_part(name,'/',1) = 'membres'
              and public.est_ma_fiche(split_part(split_part(name,'/',2),'.',1)));
drop policy if exists membres_photos_update_moi on storage.objects;
create policy membres_photos_update_moi on storage.objects for update to authenticated
  using (bucket_id = 'membres-photos' and split_part(name,'/',1) = 'membres'
         and public.est_ma_fiche(split_part(split_part(name,'/',2),'.',1)))
  with check (bucket_id = 'membres-photos' and split_part(name,'/',1) = 'membres'
              and public.est_ma_fiche(split_part(split_part(name,'/',2),'.',1)));
drop policy if exists membres_photos_delete_moi on storage.objects;
create policy membres_photos_delete_moi on storage.objects for delete to authenticated
  using (bucket_id = 'membres-photos' and split_part(name,'/',1) = 'membres'
         and public.est_ma_fiche(split_part(split_part(name,'/',2),'.',1)));

-- Dossier des photos : images seulement, 5 Mo maximum (avant : tout fichier, sans limite)
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif']
 where id = 'membres-photos';

-- Enregistre (ou retire avec NULL) la photo de sa propre fiche. L'adresse doit être celle
-- du fichier de cette fiche dans le dossier membres-photos du projet : pas de lien extérieur.
create or replace function public.changer_ma_photo(p_membre uuid, p_url text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_url text := nullif(btrim(coalesce(p_url,'')),'');
  v_pref text := 'https://nkfzmzbteqrdbyjtgwsh.supabase.co/storage/v1/object/public/membres-photos/membres/' || p_membre::text || '.';
begin
  if not public.est_ma_fiche(p_membre::text) then
    raise exception 'Vous ne pouvez changer que votre propre photo.';
  end if;
  -- adresse exacte : le fichier de CETTE fiche (jpg/png/webp/gif), suivi au plus de « ?t=chiffres »
  -- (sinon un guillemet glissé dans l'adresse injecterait du code dans les pages du bureau)
  if v_url is not null and (left(v_url, length(v_pref)) <> v_pref
       or substr(v_url, length(v_pref) + 1) !~ '^(jpe?g|png|webp|gif)(\?t=[0-9]{1,15})?$') then
    raise exception 'Adresse de photo refusée.';
  end if;
  update membres set photo_url = v_url where id = p_membre;
end $$;
revoke all on function public.changer_ma_photo(uuid, text) from public, anon;
grant execute on function public.changer_ma_photo(uuid, text) to authenticated;

notify pgrst, 'reload schema';
