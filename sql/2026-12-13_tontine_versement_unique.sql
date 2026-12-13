-- ================================================================
-- Nkap. — Un gain de tontine (tontine_tirage) ne peut être versé qu'une fois (2026-12-13)
-- LE MBOA, réunion du 12/12 : « Verser » cliqué deux fois → gains de Joël enregistrés 2×,
-- fonds tontine à −24 000 € (avec deux doublons d'Aubry et Zifried du 10/12).
-- Déclencheur plutôt qu'index unique : d'anciens doublons à éclaircir existent encore
-- (un index unique refuserait d'être créé). Les lignes existantes ne sont pas touchées.
-- ================================================================
create or replace function public.tontine_versement_unique() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.tirage_id is not null and exists (
       select 1 from tontine_distributions d where d.tirage_id = new.tirage_id and d.id <> new.id) then
    raise exception 'Ce gain de tontine est déjà enregistré comme versé.' using errcode = '23505';
  end if;
  -- deux enregistrements simultanés : verrou sur la ligne du tirage
  perform 1 from tontine_tirage where id = new.tirage_id for update;
  if new.tirage_id is not null and exists (
       select 1 from tontine_distributions d where d.tirage_id = new.tirage_id and d.id <> new.id) then
    raise exception 'Ce gain de tontine est déjà enregistré comme versé.' using errcode = '23505';
  end if;
  return new;
end $$;

drop trigger if exists tontine_versement_unique on public.tontine_distributions;
create trigger tontine_versement_unique before insert or update of tirage_id on public.tontine_distributions
  for each row execute function public.tontine_versement_unique();
