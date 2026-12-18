-- =====================================================================
-- Nkap. — Abonnements (18/12/2026)
-- Offres : essai 30 jours · mensuel 10 € · annuel 100 € · à vie 200 € · offert
-- Règle : pas de date de fin (plan_expire_at NULL) = aucune limite.
--         Date dépassée : 7 jours de grâce, puis lecture seule pour les admins
--         (le portail des membres reste ouvert).
-- Le plan, la date de fin et les champs Stripe ne sont modifiables que par
-- le serveur (webhook Stripe, service_role) ou le superadmin.
-- =====================================================================

-- 1. Colonnes
alter table associations add column if not exists stripe_statut text;
alter table associations alter column plan set default 'essai';
comment on column associations.stripe_statut is 'actif | annule_fin | annule | impaye | paye (à vie) — tenu par le webhook Stripe';

-- 2. L'association peut-elle encore écrire ? (date de fin + 7 jours de grâce)
create or replace function abonnement_ecriture_ok(aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select a.plan_expire_at is null or a.plan_expire_at + interval '7 days' > now()
                   from associations a where a.id = aid), true);
$$;
revoke all on function abonnement_ecriture_ok(uuid) from public;
grant execute on function abonnement_ecriture_ok(uuid) to authenticated, service_role;

-- 3. Protection des champs d'abonnement
create or replace function associations_protege_abonnement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_confiance boolean := coalesce(auth.role(), '') <> 'authenticated'
                         or lower(coalesce(auth.email(), '')) = 'superadmin@mboa.app';
begin
  if v_confiance then
    if tg_op = 'INSERT' and coalesce(new.plan, 'essai') = 'essai' and new.plan_expire_at is null then
      new.plan := 'essai';
      new.plan_expire_at := now() + interval '30 days';
    end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.plan := 'essai';
    new.plan_expire_at := now() + interval '30 days';
    new.stripe_customer_id := null;
    new.stripe_subscription_id := null;
    new.stripe_statut := null;
    new.membre_limit := 0;
  else
    new.plan := old.plan;
    new.plan_expire_at := old.plan_expire_at;
    new.stripe_customer_id := old.stripe_customer_id;
    new.stripe_subscription_id := old.stripe_subscription_id;
    new.stripe_statut := old.stripe_statut;
    new.membre_limit := old.membre_limit;
  end if;
  return new;
end $$;
drop trigger if exists associations_protege_abonnement on associations;
create trigger associations_protege_abonnement before insert or update on associations
  for each row execute function associations_protege_abonnement();

-- 4. Les RPC d'argent (valider_declaration, importer_membres, enchères, élections…)
--    passent par is_admin_ecriture_of : on y ajoute la règle d'abonnement.
create or replace function is_admin_ecriture_of(aid uuid, quoi text default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(is_admin_of(aid), false)
     and not coalesce(support_bloque(aid, quoi), false)
     and coalesce(abonnement_ecriture_ok(aid), true);
$$;

-- 5. Lecture seule en base : sur chaque table qui a association_id, un admin d'une
--    association expirée (grâce passée) n'écrit plus. Les membres ne sont pas concernés.
--    Tables libres : messages, abonnements push, comptes (connexion), support, audit.
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c
    join information_schema.columns col on col.table_schema = 'public' and col.table_name = c.relname and col.column_name = 'association_id'
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('acces_support','audit_log','messages','push_subscriptions','utilisateurs','abonnement_paiements')
  loop
    execute format('drop policy if exists abo_ro_ins on public.%I', r.relname);
    execute format('drop policy if exists abo_ro_upd on public.%I', r.relname);
    execute format('drop policy if exists abo_ro_del on public.%I', r.relname);
    execute format('create policy abo_ro_ins on public.%I as restrictive for insert with check (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true))', r.relname);
    execute format('create policy abo_ro_upd on public.%I as restrictive for update using (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true)) with check (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true))', r.relname);
    execute format('create policy abo_ro_del on public.%I as restrictive for delete using (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true))', r.relname);
  end loop;
end $$;

-- 6. Trou bouché : le support (consultation comme démarrage) ne modifie pas les réglages
drop policy if exists support_ro_upd on associations;
create policy support_ro_upd on associations as restrictive for update
  using (not coalesce(support_bloque(id, 'associations'), false))
  with check (not coalesce(support_bloque(id, 'associations'), false));

-- 7. Journal des paiements Stripe (écrit par le webhook seulement)
create table if not exists abonnement_paiements (
  id uuid primary key default gen_random_uuid(),
  association_id uuid references associations(id) on delete set null,
  stripe_event_id text unique not null,
  type text not null,                 -- paiement | echec
  offre text,
  montant numeric(10,2),
  devise text,
  periode_fin timestamptz,
  facture_url text,
  created_at timestamptz not null default now()
);
alter table abonnement_paiements enable row level security;
drop policy if exists abo_paiements_lecture on abonnement_paiements;
create policy abo_paiements_lecture on abonnement_paiements for select
  using (coalesce(is_admin_of(association_id), false) or lower(coalesce(auth.email(), '')) = 'superadmin@mboa.app');

-- 8. La Sentinelle connaît l'état Stripe (pas de rappel J-7 si le renouvellement est automatique)
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.sentinelle_etat_associations()'::regprocedure);
  if position('stripe_statut' in d) > 0 then return; end if;
  n := replace(d, 'select id, nom, devise, plan, plan_expire_at, created_at', 'select id, nom, devise, plan, plan_expire_at, created_at, stripe_statut');
  n := replace(n, '''plan_expire_at'',a.plan_expire_at,', '''plan_expire_at'',a.plan_expire_at,''stripe_statut'',a.stripe_statut,');
  if n = d or position('a.stripe_statut' in n) = 0 or position('created_at, stripe_statut' in n) = 0 then
    raise exception 'sentinelle_etat_associations : texte attendu introuvable';
  end if;
  execute n;
end $$;
