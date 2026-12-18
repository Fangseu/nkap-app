-- ================================================================
-- Nkap. — Accès support (2026-12-18)
-- Le superadmin ne voit RIEN d'une association, sauf si son président lui ouvre
-- un accès support : durée 24 h / 48 h / 7 jours, mode « consultation » (lecture
-- seule, vérifiée par la base) ou « demarrage » (consultation + import des membres,
-- fonds d'adhésion, soldes d'ouverture, invitations). Le président peut couper à
-- tout moment ; l'accès expire tout seul (exactement à l'heure : is_admin_of,
-- is_member_of et la lecture d'utilisateurs ignorent une ligne support expirée).
-- Mécanisme : une ligne utilisateurs (role admin, prénom « Support ») marquée
-- support_jusqu_a, que toutes les règles existantes reconnaissent.
-- Chaque autorisation reste dans acces_support (preuve d'instruction RGPD).
-- ================================================================

-- 1. Ligne d'accès temporaire
alter table public.utilisateurs add column if not exists support_jusqu_a timestamptz;

create or replace function public.is_admin_of(target_association_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from utilisateurs
    where auth_user_id = auth.uid() and association_id = target_association_id and role = 'admin'
      and (support_jusqu_a is null or support_jusqu_a > now())
  );
$$;
create or replace function public.is_member_of(target_association_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from utilisateurs
    where auth_user_id = auth.uid() and association_id = target_association_id
      and (support_jusqu_a is null or support_jusqu_a > now())
  );
$$;
-- Les règles qui lisent utilisateurs directement (ex. membres) ne voient plus une ligne support expirée
drop policy if exists support_expire on public.utilisateurs;
create policy support_expire on public.utilisateurs as restrictive for select
  using (support_jusqu_a is null or support_jusqu_a > now());

-- 2. Journal des autorisations
create table if not exists public.acces_support (
  id               uuid primary key default gen_random_uuid(),
  association_id   uuid not null references public.associations(id) on delete cascade,
  mode             text not null check (mode in ('consultation','demarrage')),
  motif            text,
  debut            timestamptz not null default now(),
  fin              timestamptz not null,
  ouvert_par       uuid,
  ouvert_par_email text,
  termine_le       timestamptz,
  termine_par      text,          -- president:<email> | support | expiration | remplace
  created_at       timestamptz not null default now()
);
create unique index if not exists acces_support_un_ouvert on public.acces_support(association_id) where termine_le is null;
alter table public.acces_support enable row level security;
drop policy if exists acces_support_lecture on public.acces_support;
create policy acces_support_lecture on public.acces_support for select
  using (coalesce(is_admin_of(association_id), false) or coalesce(auth.email(),'') = 'superadmin@mboa.app');
-- Aucune écriture directe : uniquement par les fonctions ci-dessous
revoke insert, update, delete on public.acces_support from anon, authenticated;

-- 3. Qui est président (même logique que detecterRoleBureau : président direct ou délégué,
--    ou admin sans aucun rôle de bureau). Jamais le superadmin.
create or replace function public.est_president_de(aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  with moi as (
    select id from membres where association_id = aid and lower(trim(email)) = lower(trim(coalesce(auth.email(),'')))
  ), b as (select * from bureau where association_id = aid limit 1),
  deleg as (
    select role_delegue from delegations_bureau d
    where d.association_id = aid and d.membre_id in (select id from moi)
      and d.date_debut <= current_date and (d.date_fin is null or d.date_fin >= current_date)
  )
  select coalesce(auth.email(),'') <> 'superadmin@mboa.app' and coalesce(is_admin_of(aid), false) and (
    exists (select 1 from b where b.president_id in (select id from moi))
    or exists (select 1 from deleg where role_delegue = 'president')
    or (not exists (select 1 from b where b.tresorier_id in (select id from moi) or b.secretaire_id in (select id from moi)
                                       or b.commissaire_id in (select id from moi) or b.censeur_id in (select id from moi))
        and not exists (select 1 from deleg))
  );
$$;

-- 4. Le support est-il bloqué pour écrire ici ? (quoi = table visée, null = action d'argent)
create or replace function public.support_bloque(aid uuid, quoi text default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.email(),'') = 'superadmin@mboa.app' and exists (
    select 1 from acces_support s
    where s.association_id = aid and s.termine_le is null and s.fin > now()
      and (s.mode = 'consultation' or quoi is null
           or not (quoi = any (array['membres','fonds_adhesion','soldes_ouverture','caisse_operations','utilisateurs'])))
  );
$$;
-- Admin qui a le droit d'agir (pas un accès support, sauf Démarrage pour « quoi »)
create or replace function public.is_admin_ecriture_of(aid uuid, quoi text default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(is_admin_of(aid), false) and not coalesce(support_bloque(aid, quoi), false);
$$;

-- 5. Règles d'écriture : le support en consultation ne modifie rien, en démarrage
--    seulement les tables du démarrage. Sur toutes les tables qui ont association_id.
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c
    join information_schema.columns col on col.table_schema = 'public' and col.table_name = c.relname and col.column_name = 'association_id'
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('acces_support','audit_log')
  loop
    execute format('drop policy if exists support_ro_ins on public.%I', r.relname);
    execute format('drop policy if exists support_ro_upd on public.%I', r.relname);
    execute format('drop policy if exists support_ro_del on public.%I', r.relname);
    execute format('create policy support_ro_ins on public.%I as restrictive for insert with check (not coalesce(support_bloque(association_id, %L), false))', r.relname, r.relname);
    execute format('create policy support_ro_upd on public.%I as restrictive for update using (not coalesce(support_bloque(association_id, %L), false)) with check (not coalesce(support_bloque(association_id, %L), false))', r.relname, r.relname, r.relname);
    execute format('create policy support_ro_del on public.%I as restrictive for delete using (not coalesce(support_bloque(association_id, %L), false))', r.relname, r.relname);
  end loop;
end $$;

-- 6. Fonctions d'argent : plus de passe-droit superadmin, et un accès support ne peut pas les utiliser
do $$
declare
  f record; def text; neuf text;
  -- (fonction, ancien texte, nouveau texte) — chaque remplacement doit trouver son texte
  remplacements text[][] := array[
    ['valider_declaration', 'public.is_admin_of(d.association_id) or coalesce(auth.email(),'''') = ''superadmin@mboa.app''', 'public.is_admin_ecriture_of(d.association_id)'],
    ['repartir_primes_enchere', 'is_admin_of(t.association_id) or coalesce(auth.email(),'''') = ''superadmin@mboa.app''', 'is_admin_ecriture_of(t.association_id)'],
    ['importer_membres', 'v_sa boolean := coalesce(auth.email(),'''') = ''superadmin@mboa.app'';', 'v_sa boolean := false;'],
    ['importer_membres', 'is_admin_of(p_assoc) or v_sa', 'is_admin_ecriture_of(p_assoc, ''membres'')'],
    ['cloturer_vote_election', 'not is_admin_of(e.association_id)', 'not is_admin_ecriture_of(e.association_id)'],
    ['nouveau_tour_election', 'not is_admin_of(p.association_id)', 'not is_admin_ecriture_of(p.association_id)'],
    ['saisir_votes_seance', 'not is_admin_of(p.association_id)', 'not is_admin_ecriture_of(p.association_id)'],
    ['resultats_election', ' or auth.email() = ''superadmin@mboa.app''', '']
  ];
  i int;
begin
  for i in 1 .. array_length(remplacements, 1) loop
    select p.oid, pg_get_functiondef(p.oid) d into f from pg_proc p
      where p.proname = remplacements[i][1] and p.pronamespace = 'public'::regnamespace;
    def := f.d;
    neuf := replace(def, remplacements[i][2], remplacements[i][3]);
    if neuf = def then
      raise exception 'Texte introuvable dans % : %', remplacements[i][1], remplacements[i][2];
    end if;
    execute neuf;
  end loop;
end $$;

-- 7. Plus de lecture superadmin sur les données des associations (élections, soldes d'ouverture)
drop policy if exists elections_select on public.elections;
create policy elections_select on public.elections for select using (is_member_of(association_id));
drop policy if exists election_postes_select on public.election_postes;
create policy election_postes_select on public.election_postes for select using (is_member_of(association_id));
drop policy if exists election_candidats_select on public.election_candidats;
create policy election_candidats_select on public.election_candidats for select using (is_member_of(association_id));
drop policy if exists election_emargements_select on public.election_emargements;
create policy election_emargements_select on public.election_emargements for select using (is_member_of(association_id));
drop policy if exists soldes_ouverture_select on public.soldes_ouverture;
create policy soldes_ouverture_select on public.soldes_ouverture for select using (is_member_of(association_id));
drop policy if exists soldes_ouverture_write on public.soldes_ouverture;
create policy soldes_ouverture_write on public.soldes_ouverture for all
  using (is_admin_of(association_id)) with check (is_admin_of(association_id));

-- 8. Ouvrir / couper / nettoyer
create or replace function public.ouvrir_acces_support(p_assoc uuid, p_heures int, p_mode text, p_motif text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_sa uuid; v_fin timestamptz; v_row acces_support;
begin
  if not coalesce(est_president_de(p_assoc), false) then
    raise exception 'Seul le président peut ouvrir un accès support.';
  end if;
  if p_heures not in (24, 48, 168) then raise exception 'Durée non prévue.'; end if;
  if p_mode not in ('consultation','demarrage') then raise exception 'Type d''accès non prévu.'; end if;
  select id into v_sa from auth.users where lower(email) = 'superadmin@mboa.app' limit 1;
  if v_sa is null then raise exception 'Compte support introuvable.'; end if;
  if exists (select 1 from utilisateurs where association_id = p_assoc and auth_user_id = v_sa and support_jusqu_a is null) then
    raise exception 'Le support est déjà admin de cette association.';
  end if;
  v_fin := now() + make_interval(hours => p_heures);
  update acces_support set termine_le = now(), termine_par = 'remplace' where association_id = p_assoc and termine_le is null;
  delete from utilisateurs where association_id = p_assoc and auth_user_id = v_sa and support_jusqu_a is not null;
  insert into acces_support(association_id, mode, motif, fin, ouvert_par, ouvert_par_email)
    values (p_assoc, p_mode, nullif(left(trim(coalesce(p_motif,'')), 300), ''), v_fin, auth.uid(), auth.email())
    returning * into v_row;
  insert into utilisateurs(association_id, auth_user_id, email, prenom, nom, role, support_jusqu_a)
    values (p_assoc, v_sa, 'superadmin@mboa.app', 'Support', 'Nkap.', 'admin', v_fin)
    on conflict (email, association_id) do update set auth_user_id = excluded.auth_user_id, role = 'admin', support_jusqu_a = excluded.support_jusqu_a;
  return to_jsonb(v_row);
end $$;

create or replace function public.couper_acces_support(p_assoc uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_par text; v_sa uuid;
begin
  if coalesce(est_president_de(p_assoc), false) then v_par := 'president:' || coalesce(auth.email(),'');
  elsif coalesce(auth.email(),'') = 'superadmin@mboa.app' then v_par := 'support';
  else raise exception 'Seul le président (ou le support lui-même) peut couper l''accès.';
  end if;
  select id into v_sa from auth.users where lower(email) = 'superadmin@mboa.app' limit 1;
  update acces_support set termine_le = now(), termine_par = v_par where association_id = p_assoc and termine_le is null;
  delete from utilisateurs where association_id = p_assoc and auth_user_id = v_sa and support_jusqu_a is not null;
  return found;
end $$;

-- Appelée toutes les 15 minutes (fonction rappel-reunion-2h) : accès arrivés à échéance
create or replace function public.nettoyer_acces_support()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update acces_support set termine_le = fin, termine_par = 'expiration' where termine_le is null and fin <= now();
  get diagnostics n = row_count;
  delete from utilisateurs where support_jusqu_a is not null and support_jusqu_a <= now();
  return n;
end $$;

revoke all on function public.ouvrir_acces_support(uuid,int,text,text) from public, anon;
revoke all on function public.couper_acces_support(uuid) from public, anon;
revoke all on function public.nettoyer_acces_support() from public, anon, authenticated;
grant execute on function public.ouvrir_acces_support(uuid,int,text,text) to authenticated;
grant execute on function public.couper_acces_support(uuid) to authenticated;
grant execute on function public.nettoyer_acces_support() to service_role;

-- 9. Notifications : ouverture → le support ; fin (coupé / expiré) → le président (et le support)
drop trigger if exists push_acces_support_ouvert on public.acces_support;
create trigger push_acces_support_ouvert after insert on public.acces_support
  for each row execute function public.notifier_push();
drop trigger if exists push_acces_support_fin on public.acces_support;
create trigger push_acces_support_fin after update of termine_le on public.acces_support
  for each row when (old.termine_le is null and new.termine_le is not null and new.termine_par <> 'remplace')
  execute function public.notifier_push();

-- 10. Traçabilité
drop trigger if exists audit_acces_support on public.acces_support;
create trigger audit_acces_support after insert or update or delete on public.acces_support
  for each row execute function public.audit_trigger();
