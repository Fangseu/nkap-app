-- Conditions générales d'utilisation (/cgu.html) acceptées à la création d'une association (22/12/2026).
-- Trace : version, date et compte qui a accepté. Écrite seulement par creer_mon_association ;
-- un utilisateur ne peut ni la poser ni la modifier lui-même (trigger associations_protege_cgu).
-- Les associations créées avant cette date restent sans acceptation (choix de Dany).

alter table public.associations
  add column if not exists cgu_version text,
  add column if not exists cgu_acceptees_le timestamptz,
  add column if not exists cgu_acceptees_par uuid;

comment on column public.associations.cgu_version is 'Version des CGU (/cgu.html) acceptée à la création de l''association (date de la page), NULL = créée avant les CGU';
comment on column public.associations.cgu_acceptees_le is 'Date d''acceptation des CGU';
comment on column public.associations.cgu_acceptees_par is 'auth.users.id du compte qui a accepté les CGU au nom de l''association';

create or replace function public.associations_protege_cgu() returns trigger
language plpgsql as $$
begin
  -- creer_mon_association (security definer, propriétaire postgres) et le service peuvent écrire ; personne d'autre.
  if current_user in ('postgres','service_role','supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.cgu_version := null; new.cgu_acceptees_le := null; new.cgu_acceptees_par := null;
  else
    new.cgu_version := old.cgu_version; new.cgu_acceptees_le := old.cgu_acceptees_le; new.cgu_acceptees_par := old.cgu_acceptees_par;
  end if;
  return new;
end $$;

drop trigger if exists associations_protege_cgu on public.associations;
create trigger associations_protege_cgu before insert or update on public.associations
  for each row execute function public.associations_protege_cgu();

-- Nouvelle signature (p_cgu) : l'ancienne est supprimée pour éviter toute ambiguïté côté PostgREST.
-- p_cgu reste facultatif pour ne pas casser une page restée ouverte sur l'ancienne version.
drop function if exists public.creer_mon_association(text, text, text, boolean);

create or replace function public.creer_mon_association(
  p_nom text, p_prenom text default null, p_nom_famille text default null,
  p_nouvelle boolean default false, p_cgu text default null)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(coalesce(auth.email(), ''));
  v_nom   text := btrim(coalesce(p_nom, ''));
  v_cgu   text := nullif(left(btrim(coalesce(p_cgu, '')), 20), '');
  v_id    uuid;
begin
  if v_uid is null then
    raise exception 'Connexion requise pour créer une association';
  end if;
  if length(v_nom) < 2 or length(v_nom) > 80 then
    raise exception 'Nom d''association invalide (2 à 80 caractères)';
  end if;
  -- à l'inscription : un compte qui administre déjà une association la retrouve (pas de doublon si on relance)
  if not p_nouvelle then
    select association_id into v_id from utilisateurs where auth_user_id = v_uid and role = 'admin' limit 1;
    if v_id is not null then
      return v_id;
    end if;
  end if;
  insert into associations (nom, slug, plan, cgu_version, cgu_acceptees_le, cgu_acceptees_par)
  values (v_nom,
          left(trim(both '-' from regexp_replace(lower(v_nom), '[^a-z0-9]+', '-', 'g')), 40) || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS'),
          'gratuit',
          v_cgu,
          case when v_cgu is not null then now() end,
          case when v_cgu is not null then v_uid end)
  returning id into v_id;
  insert into utilisateurs (association_id, auth_user_id, email, prenom, nom, role)
  values (v_id, v_uid, v_email, nullif(btrim(coalesce(p_prenom, '')), ''), nullif(btrim(coalesce(p_nom_famille, '')), ''), 'admin');
  return v_id;
end;
$function$;

revoke all on function public.creer_mon_association(text, text, text, boolean, text) from public, anon;
grant execute on function public.creer_mon_association(text, text, text, boolean, text) to authenticated, service_role;

notify pgrst, 'reload schema';
