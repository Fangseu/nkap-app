-- Cartes de soutien : une vraie carte illustrée selon la circonstance (28/12/2026)
-- Les cartes existantes prennent « autre ».
alter table public.cartes_soutien add column if not exists circonstance text not null default 'autre';
alter table public.cartes_soutien drop constraint if exists cartes_soutien_circonstance_check;
alter table public.cartes_soutien add constraint cartes_soutien_circonstance_check
  check (circonstance in ('deuil','naissance','mariage','maladie','anniversaire','reussite','merci','autre'));

create or replace function public.carte_avant_ecriture()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    if public.nk_disc(new.association_id,'soutien') = 'false' then
      raise exception 'Les cartes de soutien ne sont pas activées.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from membres m where m.id = new.beneficiaire_id and m.association_id = new.association_id) then
      raise exception 'Bénéficiaire introuvable.' using errcode = 'P0001';
    end if;
    new.statut := 'ouverte'; new.remise_le := null; new.cree_par := auth.uid(); new.created_at := now();
    new.titre := btrim(new.titre);
  else
    if new.beneficiaire_id is distinct from old.beneficiaire_id or new.association_id is distinct from old.association_id then
      raise exception 'Le bénéficiaire ne change pas.' using errcode = 'P0001';
    end if;
    if old.statut = 'remise' and new.statut <> 'remise' then
      raise exception 'Une carte remise le reste.' using errcode = 'P0001';
    end if;
    if old.statut = 'remise' and (new.circonstance is distinct from old.circonstance or new.titre is distinct from old.titre) then
      raise exception 'Une carte remise ne change plus.' using errcode = 'P0001';
    end if;
    if new.statut = 'remise' and old.statut = 'ouverte' then new.remise_le := now(); end if;
  end if;
  return new;
end $$;
