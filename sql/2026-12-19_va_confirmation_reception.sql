-- ================================================================
-- Vente Argent : le membre confirme avoir reçu l'argent (comme les gains de tontine)
-- Concerne les sommes remises par la caisse : ventes accordées (va_prets, montant net remis)
-- et retraits (va_retraits).
--   confirme_par_beneficiaire : NULL = opération d'avant cette règle (rien à confirmer)
--                               false = en attente de la confirmation du membre
--                               true  = le membre a confirmé (date_confirmation)
-- Seul le membre concerné peut confirmer, via la fonction va_confirmer_reception :
-- le bureau ne peut pas confirmer à sa place (déclencheur va_confirmation_protegee).
-- ================================================================

alter table public.va_prets    add column if not exists confirme_par_beneficiaire boolean;
alter table public.va_prets    add column if not exists date_confirmation timestamptz;
alter table public.va_retraits add column if not exists confirme_par_beneficiaire boolean;
alter table public.va_retraits add column if not exists date_confirmation timestamptz;
alter table public.va_prets    alter column confirme_par_beneficiaire set default false;
alter table public.va_retraits alter column confirme_par_beneficiaire set default false;

-- Protection : à l'insertion, toujours « en attente » ; ensuite, seuls la fonction de
-- confirmation (ou le serveur / postgres) peuvent changer ces deux colonnes.
create or replace function public.va_confirmation_protegee()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('nkap.va_confirmation', true), '') = '1'
     or coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.confirme_par_beneficiaire := false;
    new.date_confirmation := null;
  elsif new.confirme_par_beneficiaire is distinct from old.confirme_par_beneficiaire
     or new.date_confirmation is distinct from old.date_confirmation then
    raise exception 'Seul le membre concerné peut confirmer la réception (depuis son espace).' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists va_prets_confirmation on public.va_prets;
create trigger va_prets_confirmation before insert or update on public.va_prets
  for each row execute function public.va_confirmation_protegee();
drop trigger if exists va_retraits_confirmation on public.va_retraits;
create trigger va_retraits_confirmation before insert or update on public.va_retraits
  for each row execute function public.va_confirmation_protegee();

-- Confirmation par le membre lui-même (fiche membre active liée à son e-mail)
create or replace function public.va_confirmer_reception(p_table text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_assoc uuid; v_membre uuid; v_conf boolean;
begin
  if p_table = 'va_prets' then
    select association_id, emprunteur_id, confirme_par_beneficiaire into v_assoc, v_membre, v_conf
      from va_prets where id = p_id for update;
  elsif p_table = 'va_retraits' then
    select association_id, membre_id, confirme_par_beneficiaire into v_assoc, v_membre, v_conf
      from va_retraits where id = p_id for update;
  else
    raise exception 'Type d''opération inconnu' using errcode = '22023';
  end if;
  if v_assoc is null then raise exception 'Opération introuvable' using errcode = 'P0002'; end if;
  if v_membre is null or v_membre is distinct from public.mon_membre_actif(v_assoc) then
    raise exception 'Seul le membre concerné peut confirmer cette réception.' using errcode = '42501';
  end if;
  if v_conf is not false then
    return jsonb_build_object('deja', true);
  end if;
  perform set_config('nkap.va_confirmation', '1', true);
  if p_table = 'va_prets' then
    update va_prets set confirme_par_beneficiaire = true, date_confirmation = now() where id = p_id;
  else
    update va_retraits set confirme_par_beneficiaire = true, date_confirmation = now() where id = p_id;
  end if;
  perform set_config('nkap.va_confirmation', '', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.va_confirmer_reception(text, uuid) from public, anon;
grant execute on function public.va_confirmer_reception(text, uuid) to authenticated;

-- Notification immédiate au membre (même mécanisme que les gains de tontine)
drop trigger if exists push_va_prets_reception on public.va_prets;
create trigger push_va_prets_reception after insert on public.va_prets
  for each row when (new.confirme_par_beneficiaire is false) execute function public.notifier_push();
drop trigger if exists push_va_retraits_reception on public.va_retraits;
create trigger push_va_retraits_reception after insert on public.va_retraits
  for each row when (new.confirme_par_beneficiaire is false) execute function public.notifier_push();

-- Rapport hebdomadaire : état de confirmation dans le détail + nombre de remises non confirmées
create or replace function public.va_rapport_hebdo(p_assoc uuid, p_debut date, p_fin date)
returns jsonb language sql stable security definer set search_path = public as $$
with nom as (select id, trim(coalesce(prenom,'')||' '||coalesce(nom,'')) n, email from membres where association_id = p_assoc),
bur as (select * from bureau where association_id = p_assoc limit 1),
deleg as (select membre_id from delegations_bureau where association_id = p_assoc and role_delegue = 'president'
            and date_debut <= p_fin + 1 and (date_fin is null or date_fin >= p_fin + 1) order by created_at desc limit 1),
dest as (
  select 'commissaire' role, m.email from bur join nom m on m.id = bur.commissaire_id where coalesce(trim(m.email),'') <> ''
  union all
  select 'president', m.email from bur join nom m on m.id = bur.president_id where coalesce(trim(m.email),'') <> ''
  union all
  select 'president', m.email from deleg join nom m on m.id = deleg.membre_id where coalesce(trim(m.email),'') <> ''
),
ops as (
  select d.date_depot dt, 'Dépôt' t, m.n, d.montant, coalesce(d.mois,'') detail, 1 o from va_depots d left join nom m on m.id = d.membre_id
   where d.association_id = p_assoc and d.date_depot between p_debut and p_fin
  union all
  select r.date_retrait, 'Retrait', m.n, -r.montant, concat_ws(' · ', nullif(r.motif,''), case r.confirme_par_beneficiaire when true then 'réception confirmée' when false then 'réception NON confirmée' end), 2 from va_retraits r left join nom m on m.id = r.membre_id
   where r.association_id = p_assoc and r.date_retrait between p_debut and p_fin
  union all
  select p.date_octroi, 'Vente accordée', m.n, -coalesce(p.net_recu, p.capital),
         'capital '||replace(p.capital::text,'.',',')||' · intérêts '||replace(coalesce(p.interets,0)::text,'.',',')||' · '||p.duree_mois||' mois · échéance '||to_char(p.date_echeance,'DD/MM/YYYY')
           ||case p.confirme_par_beneficiaire when true then ' · réception confirmée' when false then ' · réception NON confirmée' else '' end, 3
    from va_prets p left join nom m on m.id = p.emprunteur_id
   where p.association_id = p_assoc and p.date_octroi between p_debut and p_fin
  union all
  select p.date_remboursement, 'Remboursement', m.n, p.capital + case when coalesce(p.precompte,false) or p.type_taux='precompte' then 0 else coalesce(p.interets,0) end, '', 4
    from va_prets p left join nom m on m.id = p.emprunteur_id
   where p.association_id = p_assoc and p.statut = 'rembourse' and p.date_remboursement between p_debut and p_fin
  union all
  select o.date_operation, 'Frais de garantie', m.n, o.montant, 'caisse Frais Vente Argent', 5
    from caisse_operations o join va_prets p on p.id = o.va_pret_id left join nom m on m.id = p.emprunteur_id
   where o.association_id = p_assoc and o.date_operation between p_debut and p_fin
  union all
  select i.date_distribution, 'Intérêts distribués', m.n, -i.montant_interets, '', 6 from va_interets_membres i left join nom m on m.id = i.membre_id
   where i.association_id = p_assoc and i.date_distribution between p_debut and p_fin and coalesce(i.montant_interets,0) <> 0
),
corr as (
  select a.created_at, a.table_name, a.operation, a.user_email,
         coalesce((a.old_data->>'montant'),(a.old_data->>'capital')) avant, coalesce((a.new_data->>'montant'),(a.new_data->>'capital')) apres
    from audit_log a
   where a.association_id = p_assoc and a.created_at >= p_debut and a.created_at < p_fin + 1
     and a.table_name in ('va_depots','va_retraits','va_prets','va_fond_interets','va_interets_membres')
     and (a.operation = 'DELETE' or (a.operation = 'UPDATE' and (a.old_data->'montant' is distinct from a.new_data->'montant'
          or a.old_data->'capital' is distinct from a.new_data->'capital' or a.old_data->'interets' is distinct from a.new_data->'interets'
          or a.old_data->'membre_id' is distinct from a.new_data->'membre_id' or a.old_data->'emprunteur_id' is distinct from a.new_data->'emprunteur_id')))
),
tot as (
  select (select coalesce(sum(montant),0) from va_depots where association_id = p_assoc) dep,
         (select coalesce(sum(montant),0) from va_retraits where association_id = p_assoc) ret,
         (select coalesce(sum(capital),0) from va_prets where association_id = p_assoc and statut = 'en cours') enc,
         (select count(*) from va_prets where association_id = p_assoc and statut = 'en cours') nb_enc,
         (select count(*) from va_prets where association_id = p_assoc and statut = 'en cours' and date_echeance < p_fin + 1) nb_retard,
         (select coalesce(sum(montant),0) from va_fond_interets where association_id = p_assoc and not coalesce(cloture,false)) fond,
         (select count(*) from va_prets where association_id = p_assoc and confirme_par_beneficiaire is false)
           + (select count(*) from va_retraits where association_id = p_assoc and confirme_par_beneficiaire is false) nb_nc
)
select jsonb_build_object(
  'destinataire', (select jsonb_build_object('role', role, 'email', lower(trim(email))) from dest limit 1),
  'operations', coalesce((select jsonb_agg(jsonb_build_object('date', dt, 'type', t, 'membre', n, 'montant', montant, 'detail', detail) order by dt, o) from ops), '[]'),
  'corrections', coalesce((select jsonb_agg(jsonb_build_object('quand', created_at, 'table', table_name, 'operation', operation, 'par', user_email, 'avant', avant, 'apres', apres) order by created_at) from corr), '[]'),
  'epargne', tot.dep - tot.ret, 'en_cours', tot.enc, 'disponible', tot.dep - tot.ret - tot.enc,
  'nb_en_cours', tot.nb_enc, 'nb_retard', tot.nb_retard, 'fond_interets', tot.fond, 'nb_non_confirmes', tot.nb_nc)
from tot;
$$;
revoke all on function public.va_rapport_hebdo(uuid, date, date) from public, anon, authenticated;
grant execute on function public.va_rapport_hebdo(uuid, date, date) to service_role;
