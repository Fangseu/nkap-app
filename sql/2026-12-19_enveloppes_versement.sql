-- ================================================================
-- Enveloppes : création, puis versement séparé, puis confirmation du bénéficiaire
--   statut 'a_verser' : enveloppe décidée, rien n'est débité, aucun remboursement
--   statut 'verse'    : remise au bénéficiaire (verser_enveloppe) → débit du fonds
--                       d'adhésion de chaque autre membre actif + remboursements
--                       (échéance comptée depuis la date de versement)
--   confirme_par_beneficiaire : NULL = enveloppe d'avant cette règle, false = en attente,
--                               true = le bénéficiaire a confirmé (date_confirmation)
-- Défaut 'verse' : une ancienne page encore ouverte (création + débit immédiat) reste cohérente.
-- + synchronisation du nom de l'accès (utilisateurs) quand on renomme une fiche membre.
-- ================================================================

alter table public.dons add column if not exists statut text;
alter table public.dons add column if not exists date_versement date;
alter table public.dons add column if not exists verse_par text;
alter table public.dons add column if not exists confirme_par_beneficiaire boolean;
alter table public.dons add column if not exists date_confirmation timestamptz;

update public.dons set statut = 'verse', date_versement = coalesce(date_versement, date_don)
 where statut is null;
alter table public.dons alter column statut set default 'verse';
alter table public.dons alter column statut set not null;
alter table public.dons drop constraint if exists dons_statut_check;
alter table public.dons add constraint dons_statut_check check (statut in ('a_verser', 'verse'));
alter table public.dons alter column confirme_par_beneficiaire set default false;

-- Protection : le versement passe par verser_enveloppe, la confirmation par le bénéficiaire
create or replace function public.dons_protege()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('nkap.don_ecriture', true), '') = '1'
     or coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.confirme_par_beneficiaire := false;
    new.date_confirmation := null;
    if new.statut = 'verse' then
      new.date_versement := coalesce(new.date_versement, new.date_don, current_date);
    else
      new.date_versement := null;
      new.verse_par := null;
    end if;
    return new;
  end if;
  if new.confirme_par_beneficiaire is distinct from old.confirme_par_beneficiaire
     or new.date_confirmation is distinct from old.date_confirmation then
    raise exception 'Seul le bénéficiaire peut confirmer la réception (depuis son espace).' using errcode = '42501';
  end if;
  if new.statut is distinct from old.statut or new.date_versement is distinct from old.date_versement
     or new.verse_par is distinct from old.verse_par then
    raise exception 'Le versement d''une enveloppe se fait avec le bouton « Verser ».' using errcode = '42501';
  end if;
  if old.statut = 'verse' and (new.montant is distinct from old.montant
     or new.beneficiaire_id is distinct from old.beneficiaire_id) then
    raise exception 'Enveloppe déjà versée : montant et bénéficiaire ne peuvent plus changer.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists dons_protection on public.dons;
create trigger dons_protection before insert or update on public.dons
  for each row execute function public.dons_protege();

-- Versement : une seule transaction, enveloppe verrouillée, soldes relus et verrouillés
create or replace function public.verser_enveloppe(p_don uuid, p_date date default current_date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d dons%rowtype;
  v_n int; v_part numeric; v_ech date; v_duree int; v_manque text; v_nb_manque int; v_email text;
begin
  select * into d from dons where id = p_don for update;
  if not found then raise exception 'Enveloppe introuvable' using errcode = 'P0002'; end if;
  if not coalesce(public.is_admin_ecriture_of(d.association_id), false)
     or coalesce(public.est_secretaire_de(d.association_id), false)
     or coalesce(public.est_commissaire_de(d.association_id), false) then
    raise exception 'Seuls le président et le trésorier peuvent verser une enveloppe.' using errcode = '42501';
  end if;
  if d.statut = 'verse' then
    raise exception 'Cette enveloppe a déjà été versée (le %).', to_char(d.date_versement, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if p_date is null or p_date > current_date + 1 then
    raise exception 'Date de versement invalide (pas dans le futur).' using errcode = '22023';
  end if;
  if coalesce(d.montant, 0) <= 0 then raise exception 'Montant invalide' using errcode = '22023'; end if;

  create temp table if not exists _env_contrib (membre_id uuid primary key, nom text, solde numeric) on commit drop;
  truncate _env_contrib;
  insert into _env_contrib
    select m.id, trim(coalesce(m.prenom, '') || ' ' || coalesce(m.nom, '')), coalesce(f.solde, 0)
      from membres m left join fonds_adhesion f on f.association_id = m.association_id and f.membre_id = m.id
     where m.association_id = d.association_id and m.statut = 'actif'
       and m.id is distinct from d.beneficiaire_id;
  perform 1 from fonds_adhesion f join _env_contrib c on c.membre_id = f.membre_id
   where f.association_id = d.association_id for update of f;
  -- soldes relus après verrouillage
  update _env_contrib c set solde = coalesce(f.solde, 0)
    from fonds_adhesion f where f.association_id = d.association_id and f.membre_id = c.membre_id;

  select count(*) into v_n from _env_contrib;
  if v_n = 0 then raise exception 'Pas assez de membres actifs.' using errcode = 'P0001'; end if;
  v_part := round(d.montant / v_n, 2);

  select count(*), string_agg(nom || ' : ' || replace(to_char(solde, 'FM999999990.00'), '.', ','), E'\n' order by nom)
    into v_nb_manque, v_manque
    from (select * from _env_contrib where solde + 0.004 < v_part order by nom limit 15) x;
  if v_nb_manque > 0 then
    select count(*) into v_nb_manque from _env_contrib where solde + 0.004 < v_part;
    raise exception 'Solde insuffisant : chaque membre doit avoir au moins % sur son fonds d''adhésion. % membre(s) n''ont pas assez :%',
      replace(to_char(v_part, 'FM999999990.00'), '.', ','), v_nb_manque, E'\n' || v_manque using errcode = 'P0001';
  end if;

  select coalesce(duree_remboursement, 3) into v_duree from associations where id = d.association_id;
  v_ech := (p_date + make_interval(months => greatest(coalesce(v_duree, 3), 0)))::date;

  insert into remboursements (association_id, membre_id, type, reference_id, montant, echeance, statut)
    select d.association_id, membre_id, 'don', d.id, v_part, v_ech, 'en attente' from _env_contrib;
  update fonds_adhesion f set solde = round(f.solde - v_part, 2)
    from _env_contrib c where f.association_id = d.association_id and f.membre_id = c.membre_id;

  v_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  perform set_config('nkap.don_ecriture', '1', true);
  update dons set statut = 'verse', date_versement = p_date, date_don = p_date, verse_par = nullif(v_email, ''),
                  confirme_par_beneficiaire = false, date_confirmation = null
   where id = d.id;
  perform set_config('nkap.don_ecriture', '', true);
  return jsonb_build_object('ok', true, 'contributeurs', v_n, 'part', v_part, 'echeance', v_ech);
end $$;
revoke all on function public.verser_enveloppe(uuid, date) from public, anon;
grant execute on function public.verser_enveloppe(uuid, date) to authenticated;

-- Confirmation par le bénéficiaire lui-même
create or replace function public.don_confirmer_reception(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_assoc uuid; v_membre uuid; v_conf boolean; v_statut text;
begin
  select association_id, beneficiaire_id, confirme_par_beneficiaire, statut
    into v_assoc, v_membre, v_conf, v_statut from dons where id = p_id for update;
  if v_assoc is null then raise exception 'Enveloppe introuvable' using errcode = 'P0002'; end if;
  if v_membre is null or v_membre is distinct from public.mon_membre_actif(v_assoc) then
    raise exception 'Seul le bénéficiaire peut confirmer cette réception.' using errcode = '42501';
  end if;
  if v_statut <> 'verse' then
    raise exception 'Cette enveloppe n''a pas encore été versée.' using errcode = 'P0001';
  end if;
  if v_conf is not false then return jsonb_build_object('deja', true); end if;
  perform set_config('nkap.don_ecriture', '1', true);
  update dons set confirme_par_beneficiaire = true, date_confirmation = now() where id = p_id;
  perform set_config('nkap.don_ecriture', '', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.don_confirmer_reception(uuid) from public, anon;
grant execute on function public.don_confirmer_reception(uuid) to authenticated;

-- Notification au bénéficiaire : au versement (plus à la création d'une enveloppe « à verser »)
drop trigger if exists push_don_ins on public.dons;
create trigger push_don_ins after insert on public.dons
  for each row when (new.statut = 'verse') execute function public.notifier_push();
drop trigger if exists push_don_verse on public.dons;
create trigger push_don_verse after update of statut on public.dons
  for each row when (old.statut = 'a_verser' and new.statut = 'verse') execute function public.notifier_push();

-- Nom de l'accès aligné sur la fiche membre (cas Brice NGO NDE, 19/12/2026)
create or replace function public.membres_sync_nom_acces()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(new.email), '') <> '' then
    update utilisateurs set nom = new.nom, prenom = new.prenom
     where association_id = new.association_id and lower(email) = lower(trim(new.email))
       and support_jusqu_a is null
       and (nom is distinct from new.nom or prenom is distinct from new.prenom);
  end if;
  return null;
end $$;
drop trigger if exists membres_sync_nom on public.membres;
create trigger membres_sync_nom after update of nom, prenom on public.membres
  for each row when (old.nom is distinct from new.nom or old.prenom is distinct from new.prenom)
  execute function public.membres_sync_nom_acces();
