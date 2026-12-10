-- ================================================================
-- Nkap. — Notifications push, étape 2 (2026-12-10)
-- 1) Table reunion_reponses : « Je viens / Je ne viens pas » avant une réunion
-- 2) Nouveaux déclencheurs push (fonction notifier_push() de l'étape 1) :
--    vote ouvert, résultat de vote, PV validé, tirage de tontine verrouillé, enveloppe attribuée
-- ================================================================

create table if not exists public.reunion_reponses (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  reunion_id uuid not null references public.reunions(id) on delete cascade,
  membre_id uuid not null references public.membres(id) on delete cascade,
  reponse text not null check (reponse in ('oui', 'non')),
  updated_at timestamptz not null default now(),
  unique (reunion_id, membre_id)
);
create index if not exists reunion_reponses_asso_idx on public.reunion_reponses (association_id);

alter table public.reunion_reponses enable row level security;

-- Lecture : tous les comptes de l'association (le nombre de présents est utile à l'hôte)
drop policy if exists reunion_reponses_select on public.reunion_reponses;
create policy reunion_reponses_select on public.reunion_reponses for select using (
  exists (select 1 from public.utilisateurs u where u.auth_user_id = auth.uid() and u.association_id = reunion_reponses.association_id)
);
-- Écriture : le membre pour lui-même, ou un admin de l'association
drop policy if exists reunion_reponses_insert on public.reunion_reponses;
create policy reunion_reponses_insert on public.reunion_reponses for insert with check (
  coalesce(is_admin_of(association_id), false) or membre_id = mon_membre_actif(association_id)
);
drop policy if exists reunion_reponses_update on public.reunion_reponses;
create policy reunion_reponses_update on public.reunion_reponses for update
  using (coalesce(is_admin_of(association_id), false) or membre_id = mon_membre_actif(association_id))
  with check (coalesce(is_admin_of(association_id), false) or membre_id = mon_membre_actif(association_id));
drop policy if exists reunion_reponses_delete on public.reunion_reponses;
create policy reunion_reponses_delete on public.reunion_reponses for delete using (coalesce(is_admin_of(association_id), false));

grant select, insert, update, delete on public.reunion_reponses to authenticated;

-- La réunion doit appartenir à la même association que la réponse
create or replace function public.reunion_reponses_coherence() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.reunions r where r.id = new.reunion_id and r.association_id = new.association_id)
     or not exists (select 1 from public.membres m where m.id = new.membre_id and m.association_id = new.association_id) then
    raise exception 'Réunion ou membre hors de l''association';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists reunion_reponses_coherence on public.reunion_reponses;
create trigger reunion_reponses_coherence before insert or update on public.reunion_reponses
  for each row execute function public.reunion_reponses_coherence();

-- ── Déclencheurs push ────────────────────────────────────────────
-- notifier_push() redevient générique : l'étape 1 y lisait new.statut, champ absent de
-- reunions / dons (→ erreur, l'écriture aurait échoué). Le filtre « statut changé »
-- passe dans la condition WHEN du déclencheur des déclarations.
create or replace function public.notifier_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_secret text;
begin
  begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'nkap_push_webhook_secret';
    if v_secret is null then return new; end if;
    perform net.http_post(
      url := 'https://nkap-app.be/.netlify/functions/push-evenement',
      body := jsonb_build_object('table', tg_table_name, 'op', tg_op, 'record', to_jsonb(new)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-nkap-secret', v_secret),
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'notifier_push: %', sqlerrm;   -- jamais bloquant
  end;
  return new;
end $$;
revoke all on function public.notifier_push() from public, anon, authenticated;

drop trigger if exists push_declaration_statut on public.declarations_paiement;
create trigger push_declaration_statut after update of statut on public.declarations_paiement
  for each row when (new.statut is distinct from old.statut) execute function public.notifier_push();

drop trigger if exists push_vote_ins on public.votes;
create trigger push_vote_ins after insert on public.votes
  for each row when (new.statut = 'ouvert') execute function public.notifier_push();

drop trigger if exists push_vote_resultat on public.votes;
create trigger push_vote_resultat after update of statut on public.votes
  for each row when (new.statut = 'valide' and old.statut is distinct from 'valide') execute function public.notifier_push();

drop trigger if exists push_pv_valide on public.reunions;
create trigger push_pv_valide after update of pv_valide on public.reunions
  for each row when (new.pv_valide is true and old.pv_valide is distinct from true) execute function public.notifier_push();

drop trigger if exists push_tontine_verrou on public.tontines;
create trigger push_tontine_verrou after update of statut on public.tontines
  for each row when (new.statut = 'verrouille' and old.statut is distinct from 'verrouille') execute function public.notifier_push();

drop trigger if exists push_don_ins on public.dons;
create trigger push_don_ins after insert on public.dons
  for each row execute function public.notifier_push();
