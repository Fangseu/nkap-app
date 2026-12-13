-- ================================================================
-- Tontine aux enchères (methode_calcul = 'enchere')
-- À chaque séance, le pot (total des parts × part) est remporté par le membre qui
-- accepte le plus petit montant. La différence = « prime d'enchère » (nom choisi pour
-- ne pas la confondre avec les intérêts Vente Argent ni les « Intérêts de retard »).
-- En fin de cycle, les primes sont réparties au prorata des parts.
-- ================================================================

-- Réglages du cycle : {"prime_min":20,"pas":5,"min_si_seul":false} (NULL = aucun réglage)
alter table public.tontines add column if not exists regle_enchere jsonb;

-- Résultat de chaque séance : la ligne de tirage est créée au moment de l'enchère
alter table public.tontine_tirage add column if not exists prime_enchere numeric;
alter table public.tontine_tirage add column if not exists montant_pot numeric;

-- Une seule enchère par séance (protège contre deux saisies simultanées)
create unique index if not exists tontine_tirage_enchere_seance
  on public.tontine_tirage (tontine_id, mois_num) where prime_enchere is not null;

-- Répartition des primes d'enchère en fin de cycle
create table if not exists public.tontine_primes_repartition (
  id uuid primary key default gen_random_uuid(),
  tontine_id uuid not null references public.tontines(id) on delete cascade,
  association_id uuid not null references public.associations(id) on delete cascade,
  membre_id uuid not null references public.membres(id) on delete cascade,
  nb_parts numeric not null,
  montant numeric not null check (montant >= 0),
  statut text not null default 'a_verser' check (statut in ('a_verser','verse')),
  date_versement date,
  verse_par uuid,
  created_at timestamptz not null default now(),
  unique (tontine_id, membre_id)
);
create index if not exists tontine_primes_repartition_assoc on public.tontine_primes_repartition (association_id);

alter table public.tontine_primes_repartition enable row level security;

drop policy if exists tontine_primes_repartition_select on public.tontine_primes_repartition;
create policy tontine_primes_repartition_select on public.tontine_primes_repartition
  for select using (is_member_of(association_id));
drop policy if exists tontine_primes_repartition_write on public.tontine_primes_repartition;
create policy tontine_primes_repartition_write on public.tontine_primes_repartition
  for all using (is_admin_of(association_id)) with check (is_admin_of(association_id));

-- Argent : ni le secrétaire ni le commissaire aux comptes n'écrivent ici (trésorier / président)
drop policy if exists sec_secretaire_ins on public.tontine_primes_repartition;
create policy sec_secretaire_ins on public.tontine_primes_repartition as restrictive for insert to authenticated
  with check (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists sec_secretaire_upd on public.tontine_primes_repartition;
create policy sec_secretaire_upd on public.tontine_primes_repartition as restrictive for update to authenticated
  using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists sec_secretaire_del on public.tontine_primes_repartition;
create policy sec_secretaire_del on public.tontine_primes_repartition as restrictive for delete to authenticated
  using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists commissaire_ro_ins on public.tontine_primes_repartition;
create policy commissaire_ro_ins on public.tontine_primes_repartition as restrictive for insert to authenticated
  with check (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_upd on public.tontine_primes_repartition;
create policy commissaire_ro_upd on public.tontine_primes_repartition as restrictive for update to authenticated
  using (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_del on public.tontine_primes_repartition;
create policy commissaire_ro_del on public.tontine_primes_repartition as restrictive for delete to authenticated
  using (not coalesce(est_commissaire_de(association_id), false));

drop trigger if exists audit_tontine_primes_repartition on public.tontine_primes_repartition;
create trigger audit_tontine_primes_repartition after insert or update or delete
  on public.tontine_primes_repartition for each row execute function audit_trigger();

-- Historique aussi sur les résultats d'enchère (ils fixent des montants versés)
drop trigger if exists audit_tontine_tirage on public.tontine_tirage;
create trigger audit_tontine_tirage after insert or update or delete
  on public.tontine_tirage for each row execute function audit_trigger();
