-- Carte de soutien liée à une enveloppe (29/12/2026, 70-cartes-enveloppes.js)
-- Même événement (naissance, deuil, mariage…) : en créant l'enveloppe, le bureau peut
-- ouvrir la carte en même temps ; au versement, la carte est remise avec l'enveloppe
-- (si au moins un membre a signé, sinon elle reste ouverte et se remet à la main).

-- 1. Circonstance de l'enveloppe (choix, plus fiable que le motif libre)
alter table public.dons add column if not exists circonstance text;
alter table public.dons drop constraint if exists dons_circonstance_ok;
alter table public.dons add constraint dons_circonstance_ok check (
  circonstance is null or circonstance in ('deuil','naissance','mariage','maladie','anniversaire','reussite','merci','autre'));

-- 2. Lien carte → enveloppe (une carte au plus par enveloppe)
alter table public.cartes_soutien add column if not exists don_id uuid references public.dons(id) on delete set null;
create unique index if not exists cartes_soutien_don_unique on public.cartes_soutien(don_id) where don_id is not null;

create or replace function public.carte_lien_don() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.don_id is not null and (tg_op = 'INSERT' or new.don_id is distinct from old.don_id) then
    if tg_op = 'UPDATE' and old.statut = 'remise' then
      raise exception 'Une carte remise ne change plus.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from dons d where d.id = new.don_id
                   and d.association_id = new.association_id and d.beneficiaire_id = new.beneficiaire_id) then
      raise exception 'Enveloppe introuvable pour ce bénéficiaire.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists carte_lien_don on public.cartes_soutien;
create trigger carte_lien_don before insert or update of don_id on public.cartes_soutien
  for each row execute function public.carte_lien_don();

-- 3. Versement de l'enveloppe → remise de la carte liée (si elle a au moins un mot).
-- carte_avant_ecriture met remise_le ; push_carte_remise prévient le bénéficiaire.
create or replace function public.dons_remettre_carte() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update cartes_soutien c set statut = 'remise'
   where c.don_id = new.id and c.statut = 'ouverte'
     and exists (select 1 from cartes_mots m where m.carte_id = c.id);
  return null;
end $$;
drop trigger if exists dons_remettre_carte on public.dons;
create trigger dons_remettre_carte after update of statut on public.dons
  for each row when (old.statut = 'a_verser' and new.statut = 'verse')
  execute function public.dons_remettre_carte();

revoke execute on function public.carte_lien_don() from public, anon;
revoke execute on function public.dons_remettre_carte() from public, anon;
