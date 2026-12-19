-- =====================================================================
-- Nkap. — Vente Argent : demandes depuis l'espace membre + frais de garantie (19/12/2026)
-- * associations.regle_va (jsonb, NULL = pas de règle) :
--     {type: precompte|annuel|mensuel|fixe, taux, duree_max, frais_pct, demandes_membres: bool}
-- * va_demandes_pret : le membre demande (montant, durée, motif) ; conditions = celles de la règle.
-- * va_octroyer_pret() : UNE transaction pour accorder une vente (demande acceptée ou saisie
--   par le trésorier) : contrôle du disponible, prêt, intérêts au fonds des déposants,
--   frais de garantie (frais_pct % des intérêts) dans la caisse perso « Frais Vente Argent ».
-- =====================================================================

alter table associations add column if not exists regle_va jsonb;
comment on column associations.regle_va is 'Vente Argent : {type,taux,duree_max,frais_pct,demandes_membres}';

-- Caisse perso tenue par l'application (role) : retrouvée même si elle est renommée
alter table caisses_perso add column if not exists role text;
create unique index if not exists caisses_perso_role_unique on caisses_perso(association_id, role) where role is not null;
-- Frais rattachés au prêt : supprimer le prêt supprime ses frais
alter table caisse_operations add column if not exists va_pret_id uuid references va_prets(id) on delete cascade;

-- 1. Demandes de vente d'argent
create table if not exists va_demandes_pret (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references associations(id) on delete cascade,
  membre_id uuid not null references membres(id) on delete cascade,
  montant numeric(12,2) not null check (montant > 0),
  duree_mois integer not null check (duree_mois between 1 and 120),
  motif text check (motif is null or length(motif) <= 300),
  statut text not null default 'en_attente' check (statut in ('en_attente','accepte','refuse','annule')),
  reponse text check (reponse is null or length(reponse) <= 300),
  pret_id uuid references va_prets(id) on delete set null,
  traite_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists va_demandes_pret_assoc on va_demandes_pret(association_id, statut);
alter table va_demandes_pret enable row level security;

drop policy if exists va_dp_select on va_demandes_pret;
create policy va_dp_select on va_demandes_pret for select
  using (coalesce(is_admin_of(association_id), false) or membre_id = mon_membre_actif(association_id));
-- Le membre demande pour lui-même, si l'association l'autorise
drop policy if exists va_dp_insert on va_demandes_pret;
create policy va_dp_insert on va_demandes_pret for insert
  with check (membre_id = mon_membre_actif(association_id) and statut = 'en_attente' and pret_id is null and traite_le is null and reponse is null
              and coalesce((select (a.regle_va->>'demandes_membres')::boolean from associations a where a.id = association_id), false));
-- Le membre peut annuler sa demande en attente ; le bureau la traite
drop policy if exists va_dp_update on va_demandes_pret;
create policy va_dp_update on va_demandes_pret for update
  using (coalesce(is_admin_of(association_id), false) or (membre_id = mon_membre_actif(association_id) and statut = 'en_attente'))
  with check (coalesce(is_admin_of(association_id), false) or (membre_id = mon_membre_actif(association_id) and statut = 'annule'));
-- Rôles du bureau : le secrétaire ne traite pas l'argent, le commissaire consulte
drop policy if exists sec_secretaire_upd on va_demandes_pret;
create policy sec_secretaire_upd on va_demandes_pret as restrictive for update using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists commissaire_ro_upd on va_demandes_pret;
create policy commissaire_ro_upd on va_demandes_pret as restrictive for update
  using (not coalesce(est_commissaire_de(association_id), false)) with check (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_ins on va_demandes_pret;
create policy commissaire_ro_ins on va_demandes_pret as restrictive for insert with check (not coalesce(est_commissaire_de(association_id), false) or membre_id = mon_membre_actif(association_id));
-- Accès support et abonnement (mêmes règles que les autres tables)
drop policy if exists support_ro_ins on va_demandes_pret;
drop policy if exists support_ro_upd on va_demandes_pret;
drop policy if exists support_ro_del on va_demandes_pret;
create policy support_ro_ins on va_demandes_pret as restrictive for insert with check (not coalesce(support_bloque(association_id, 'va_demandes_pret'), false));
create policy support_ro_upd on va_demandes_pret as restrictive for update using (not coalesce(support_bloque(association_id, 'va_demandes_pret'), false)) with check (not coalesce(support_bloque(association_id, 'va_demandes_pret'), false));
create policy support_ro_del on va_demandes_pret as restrictive for delete using (not coalesce(support_bloque(association_id, 'va_demandes_pret'), false));
drop policy if exists abo_ro_ins on va_demandes_pret;
drop policy if exists abo_ro_upd on va_demandes_pret;
drop policy if exists abo_ro_del on va_demandes_pret;
create policy abo_ro_ins on va_demandes_pret as restrictive for insert with check (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true));
create policy abo_ro_upd on va_demandes_pret as restrictive for update using (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true)) with check (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true));
create policy abo_ro_del on va_demandes_pret as restrictive for delete using (coalesce(abonnement_ecriture_ok(association_id) or not is_admin_of(association_id), true));

drop trigger if exists audit_va_demandes_pret on va_demandes_pret;
create trigger audit_va_demandes_pret after insert or update or delete on va_demandes_pret for each row execute function audit_trigger();

-- Notifications : nouvelle demande → trésorier/président ; réponse → le membre
drop trigger if exists push_va_demande_pret_ins on va_demandes_pret;
create trigger push_va_demande_pret_ins after insert on va_demandes_pret
  for each row when (new.statut = 'en_attente') execute function notifier_push();
drop trigger if exists push_va_demande_pret_statut on va_demandes_pret;
create trigger push_va_demande_pret_statut after update of statut on va_demandes_pret
  for each row when (new.statut is distinct from old.statut and new.statut in ('accepte','refuse')) execute function notifier_push();

-- 2. Calcul (même formule que calcInt côté navigateur)
create or replace function va_calcul(p_cap numeric, p_type text, p_taux numeric, p_duree integer)
returns jsonb language sql immutable as $$
  with i as (
    select round(case
      when p_type in ('annuel','precompte') then p_cap * p_taux / 100 * p_duree / 12.0
      when p_type = 'mensuel' then p_cap * p_taux / 100 * p_duree
      else p_taux end, 2) as interets
  )
  select jsonb_build_object(
    'interets', i.interets,
    'net', case when p_type = 'precompte' then round(p_cap - i.interets, 2) else p_cap end,
    'mensualite', case when p_type = 'precompte' then round(p_cap / p_duree, 2) else round((p_cap + i.interets) / p_duree, 2) end)
  from i;
$$;

-- 3. Accorder une vente d'argent (demande d'un membre ou saisie du trésorier)
create or replace function va_octroyer_pret(
  p_assoc uuid, p_membre uuid default null, p_capital numeric default null, p_duree integer default null,
  p_type text default null, p_taux numeric default null, p_date date default null, p_motif text default null,
  p_demande uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_regle jsonb; d record; v_type text; v_taux numeric; v_calc jsonb; v_int numeric; v_dispo numeric;
  v_pct numeric; v_frais numeric; v_pret uuid; v_caisse uuid; v_date date := coalesce(p_date, current_date); v_ech date;
begin
  if not coalesce(is_admin_ecriture_of(p_assoc, 'va_prets'), false)
     or coalesce(est_secretaire_de(p_assoc), false) or coalesce(est_commissaire_de(p_assoc), false) then
    raise exception 'Seuls le trésorier et le président peuvent accorder une vente d''argent.';
  end if;
  perform pg_advisory_xact_lock(hashtext('va_octroi:' || p_assoc::text));
  select regle_va into v_regle from associations where id = p_assoc;

  if p_demande is not null then
    select * into d from va_demandes_pret where id = p_demande and association_id = p_assoc for update;
    if not found then raise exception 'Demande introuvable.'; end if;
    if d.statut <> 'en_attente' then raise exception 'Cette demande a déjà été traitée.'; end if;
    p_membre := d.membre_id; p_capital := d.montant; p_duree := d.duree_mois; p_motif := coalesce(p_motif, d.motif);
    v_type := coalesce(p_type, v_regle->>'type');
    v_taux := coalesce(p_taux, (v_regle->>'taux')::numeric);
  else
    v_type := p_type; v_taux := p_taux;
  end if;

  if v_type not in ('precompte','annuel','mensuel','fixe') then raise exception 'Formule de vente inconnue : %', coalesce(v_type, 'aucune (réglez les conditions dans Configuration)'); end if;
  if v_taux is null or v_taux < 0 then raise exception 'Taux manquant : réglez les conditions de vente dans Configuration.'; end if;
  if p_capital is null or p_capital <= 0 then raise exception 'Montant invalide.'; end if;
  if p_duree is null or p_duree < 1 then raise exception 'Durée invalide.'; end if;
  if not exists (select 1 from membres where id = p_membre and association_id = p_assoc) then raise exception 'Membre inconnu.'; end if;

  v_calc := va_calcul(p_capital, v_type, v_taux, p_duree);
  v_int := (v_calc->>'interets')::numeric;
  if v_type = 'precompte' and v_int >= p_capital then raise exception 'Les intérêts dépassent le montant vendu.'; end if;

  select coalesce((select sum(montant) from va_depots where association_id = p_assoc), 0)
       - coalesce((select sum(montant) from va_retraits where association_id = p_assoc), 0)
       - coalesce((select sum(capital) from va_prets where association_id = p_assoc and statut = 'en cours'), 0)
    into v_dispo;
  if p_capital > v_dispo then
    raise exception 'Caisse Vente Argent insuffisante : disponible % , demandé %.', round(v_dispo, 2), p_capital;
  end if;

  v_pct := least(greatest(coalesce((v_regle->>'frais_pct')::numeric, 0), 0), 100);
  v_frais := round(v_int * v_pct / 100, 2);
  v_ech := (v_date + make_interval(months => p_duree))::date;

  insert into va_prets(association_id, emprunteur_id, capital, interets, net_recu, taux_annuel, duree_mois, mensualite,
                       date_octroi, date_echeance, motif, statut, type_taux, precompte)
  values (p_assoc, p_membre, p_capital, v_int, (v_calc->>'net')::numeric, v_taux, p_duree, (v_calc->>'mensualite')::numeric,
          v_date, v_ech, nullif(btrim(coalesce(p_motif, '')), ''), 'en cours', v_type, v_type = 'precompte')
  returning id into v_pret;

  insert into va_fond_interets(association_id, montant, date_entree, source, pret_id, description)
  values (p_assoc, v_int - v_frais, v_date, 'pret', v_pret,
          'Intérêts ' || v_type || ' – vente d''argent' || case when v_frais > 0 then ' (après frais de garantie ' || v_pct || ' %)' else '' end);

  if v_frais > 0 then
    select id into v_caisse from caisses_perso where association_id = p_assoc and role = 'va_frais';
    if v_caisse is null then
      insert into caisses_perso(association_id, nom, description, couleur, sources_json, role)
      values (p_assoc, 'Frais Vente Argent',
              'Frais de garantie prélevés sur les intérêts des ventes d''argent : l''association reste l''intermédiaire de la transaction.',
              '#9b72e8', '["Frais de garantie Vente Argent"]', 'va_frais')
      returning id into v_caisse;
    end if;
    insert into caisse_operations(caisse_id, association_id, type, source, membre_id, montant, description, date_operation, va_pret_id)
    values (v_caisse, p_assoc, 'entree', 'Frais de garantie Vente Argent', p_membre, v_frais,
            'Frais de garantie ' || v_pct || ' % des intérêts – vente d''argent', v_date, v_pret);
  end if;

  if p_demande is not null then
    update va_demandes_pret set statut = 'accepte', pret_id = v_pret, traite_le = now() where id = p_demande;
  end if;

  return jsonb_build_object('pret_id', v_pret, 'interets', v_int, 'frais', v_frais, 'fonds', v_int - v_frais,
    'net', (v_calc->>'net')::numeric, 'mensualite', (v_calc->>'mensualite')::numeric, 'echeance', v_ech, 'disponible_avant', round(v_dispo, 2));
end $$;
revoke all on function va_octroyer_pret(uuid,uuid,numeric,integer,text,numeric,date,text,uuid) from public;
grant execute on function va_octroyer_pret(uuid,uuid,numeric,integer,text,numeric,date,text,uuid) to authenticated;
grant execute on function va_calcul(numeric,text,numeric,integer) to authenticated;

-- ================================================================
-- Rapport hebdomadaire Vente Argent (envoyé le lundi par rappels-quotidiens)
-- au commissaire aux comptes, sinon au président. service_role seulement.
-- ================================================================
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
  select r.date_retrait, 'Retrait', m.n, -r.montant, coalesce(r.motif,''), 2 from va_retraits r left join nom m on m.id = r.membre_id
   where r.association_id = p_assoc and r.date_retrait between p_debut and p_fin
  union all
  select p.date_octroi, 'Vente accordée', m.n, -coalesce(p.net_recu, p.capital),
         'capital '||replace(p.capital::text,'.',',')||' · intérêts '||replace(coalesce(p.interets,0)::text,'.',',')||' · '||p.duree_mois||' mois · échéance '||to_char(p.date_echeance,'DD/MM/YYYY'), 3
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
         (select coalesce(sum(montant),0) from va_fond_interets where association_id = p_assoc and not coalesce(cloture,false)) fond
)
select jsonb_build_object(
  'destinataire', (select jsonb_build_object('role', role, 'email', lower(trim(email))) from dest limit 1),
  'operations', coalesce((select jsonb_agg(jsonb_build_object('date', dt, 'type', t, 'membre', n, 'montant', montant, 'detail', detail) order by dt, o) from ops), '[]'),
  'corrections', coalesce((select jsonb_agg(jsonb_build_object('quand', created_at, 'table', table_name, 'operation', operation, 'par', user_email, 'avant', avant, 'apres', apres) order by created_at) from corr), '[]'),
  'epargne', tot.dep - tot.ret, 'en_cours', tot.enc, 'disponible', tot.dep - tot.ret - tot.enc,
  'nb_en_cours', tot.nb_enc, 'nb_retard', tot.nb_retard, 'fond_interets', tot.fond)
from tot;
$$;
revoke all on function public.va_rapport_hebdo(uuid, date, date) from public, anon, authenticated;
grant execute on function public.va_rapport_hebdo(uuid, date, date) to service_role;
