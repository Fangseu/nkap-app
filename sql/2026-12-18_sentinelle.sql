-- ================================================================
-- Nkap. — Sentinelle (2026-12-18)
--  * table sentinelle_etat : mémoire de la Sentinelle (soldes de la veille,
--    alertes déjà envoyées, battements de cœur des fonctions planifiées).
--    RLS activé SANS politique : seule la clé service_role (fonctions Netlify) y accède.
--  * fonction sentinelle_etat_associations() : état de chaque association
--    (mêmes formules que le tableau de bord), réservée à service_role.
--  * historique : les fiches membres entrent dans le journal d'audit.
-- ================================================================

create table if not exists public.sentinelle_etat (
  cle        text primary key,
  valeur     jsonb not null default '{}'::jsonb,
  maj        timestamptz not null default now()
);
alter table public.sentinelle_etat enable row level security;
revoke all on public.sentinelle_etat from anon, authenticated;

-- Fiches membres dans l'historique des opérations (ajout, modification, suppression)
drop trigger if exists audit_membres on public.membres;
create trigger audit_membres after insert or update or delete on public.membres
  for each row execute function public.audit_trigger();

create or replace function public.sentinelle_etat_associations()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with a as (
  select id, nom, devise, plan, plan_expire_at, created_at
  from associations where coalesce(slug,'') not like 'demo-nkap%'
),
ouv as (
  select association_id,
         sum(montant) filter (where caisse='principale')  p,
         sum(montant) filter (where caisse='cotisations') c
  from soldes_ouverture group by 1
),
ret as (select association_id, sum(montant) s from retards  where statut='paye' group by 1),
ame as (select association_id, sum(montant) s from amendes  where statut='paye' group by 1),
sor as (select association_id, sum(montant) s from sorties_caisse group by 1),
cot as (select association_id, sum(montant) s from cotisations where statut='paye' group by 1),
vir as (select association_id, sum(montant) s from virements_cotisation group by 1),
tc  as (select association_id, sum(montant_du) s from tontine_cotisations where statut='valide' group by 1),
td  as (select association_id, sum(montant) s from tontine_distributions where statut='verse' group by 1),
tpr as (select association_id, sum(montant) s from tontine_primes_repartition where statut='verse' group by 1),
tpp as (select association_id,
               sum(montant)  filter (where statut in ('en_cours','retenu')) sortis,
               sum(interets) filter (where statut='rembourse') interets
        from tontine_prets_primes group by 1),
caisses as (
  select c.association_id,
         jsonb_agg(jsonb_build_object('id',c.id,'nom',c.nom,'solde',
           coalesce((select sum(case when o.type='entree' then o.montant else -o.montant end)
                     from caisse_operations o where o.caisse_id=c.id),0)) order by c.nom) l
  from caisses_perso c group by 1
),
fneg as (
  select f.association_id,
         jsonb_agg(jsonb_build_object('membre',trim(coalesce(m.prenom,'')||' '||coalesce(m.nom,'')),'solde',f.solde)) l
  from fonds_adhesion f left join membres m on m.id=f.membre_id
  where f.solde < -0.005 group by 1
),
-- Versements de gain tontine anormaux (doublon ou plus que le gain prévu).
-- Les doublons MBOA de mai 2026 sont connus et acceptés (Dany, 13/12/2026) :
-- seuls les tirages dont un versement date du 13/12/2026 ou après sont contrôlés.
vers as (
  select x.association_id,
         jsonb_agg(jsonb_build_object('tirage',t.id,'mois',t.mois_calendrier,
            'membre',trim(coalesce(m.prenom,'')||' '||coalesce(m.nom,'')),
            'nb',x.nb,'verse',x.total,'gain',t.montant_gain)) l
  from (select tirage_id, association_id, count(*) nb, sum(montant) total, max(created_at) dernier
        from tontine_distributions where statut='verse' and tirage_id is not null group by 1,2) x
  join tontine_tirage t on t.id=x.tirage_id
  left join membres m on m.id=t.membre_id
  where x.dernier >= '2026-12-13' and (x.nb > 1 or x.total > coalesce(t.montant_gain,0) + 0.01)
  group by 1
),
acc as (
  select m.association_id,
         count(*) filter (where m.statut='actif') actifs,
         count(*) filter (where m.statut='actif' and coalesce(trim(m.email),'')='') sans_email,
         count(*) filter (where m.statut='actif' and coalesce(trim(m.email),'')<>'' and u.id is null) jamais_invites,
         count(*) filter (where m.statut='actif' and u.id is not null and u.auth_user_id is null) invites_attente,
         count(*) filter (where m.statut='actif' and u.id is not null and u.auth_user_id is null and u.created_at < now()-interval '7 days') invites_7j,
         count(*) filter (where m.statut='actif' and u.auth_user_id is not null) actives,
         count(*) filter (where m.created_at > now()-interval '7 days') nouveaux_7j
  from membres m
  left join lateral (select uu.id, uu.auth_user_id, uu.created_at from utilisateurs uu
                     where uu.association_id=m.association_id and lower(trim(uu.email))=lower(trim(m.email))
                     order by uu.auth_user_id nulls last limit 1) u on coalesce(trim(m.email),'')<>''
  group by 1
),
val as (
  select association_id, count(*) nb, sum(montant) s from declarations_paiement
  where statut='valide' and validated_at > now()-interval '7 days' group by 1
),
act as (select association_id, count(*) nb from audit_log where created_at > now()-interval '7 days' group by 1)
select coalesce(jsonb_agg(jsonb_build_object(
  'id',a.id,'nom',a.nom,'devise',coalesce(a.devise,'EUR'),'plan',coalesce(a.plan,'gratuit'),
  'plan_expire_at',a.plan_expire_at,'created_at',a.created_at,
  'principale', coalesce(ouv.p,0)+coalesce(ret.s,0)+coalesce(ame.s,0)-coalesce(sor.s,0),
  'tontine',    coalesce(tc.s,0)-coalesce(td.s,0)-coalesce(tpr.s,0)-coalesce(tpp.sortis,0)+coalesce(tpp.interets,0),
  'cotisations',coalesce(ouv.c,0)+coalesce(cot.s,0)-coalesce(vir.s,0)
                +coalesce(tc.s,0)-coalesce(td.s,0)-coalesce(tpr.s,0)-coalesce(tpp.sortis,0)+coalesce(tpp.interets,0),
  'caisses',coalesce(caisses.l,'[]'::jsonb),
  'fonds_negatifs',coalesce(fneg.l,'[]'::jsonb),
  'versements_anormaux',coalesce(vers.l,'[]'::jsonb),
  'acces',jsonb_build_object('actifs',coalesce(acc.actifs,0),'sans_email',coalesce(acc.sans_email,0),
     'jamais_invites',coalesce(acc.jamais_invites,0),'invites_attente',coalesce(acc.invites_attente,0),
     'invites_7j',coalesce(acc.invites_7j,0),'actives',coalesce(acc.actives,0)),
  'semaine',jsonb_build_object('nouveaux_membres',coalesce(acc.nouveaux_7j,0),
     'declarations_validees',coalesce(val.nb,0),'montant_valide',coalesce(val.s,0),'operations',coalesce(act.nb,0))
) order by a.nom),'[]'::jsonb)
from a
left join ouv on ouv.association_id=a.id
left join ret on ret.association_id=a.id
left join ame on ame.association_id=a.id
left join sor on sor.association_id=a.id
left join cot on cot.association_id=a.id
left join vir on vir.association_id=a.id
left join tc  on tc.association_id=a.id
left join td  on td.association_id=a.id
left join tpr on tpr.association_id=a.id
left join tpp on tpp.association_id=a.id
left join caisses on caisses.association_id=a.id
left join fneg on fneg.association_id=a.id
left join vers on vers.association_id=a.id
left join acc on acc.association_id=a.id
left join val on val.association_id=a.id
left join act on act.association_id=a.id;
$$;

-- Erreurs des appels base → Netlify (notifications push) encore conservés par pg_net (~6 h)
create or replace function public.sentinelle_appels_serveur()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total', count(*),
    'erreurs', count(*) filter (where status_code is null or status_code >= 300),
    'exemples', coalesce((select jsonb_agg(x) from (
        select coalesce(status_code::text,'timeout') code, left(coalesce(error_msg, content::text,''),120) detail
        from net._http_response where status_code is null or status_code >= 300
        order by created desc limit 3) x),'[]'::jsonb))
  from net._http_response;
$$;

-- Opérations des dernières 24 h d'une association (explication d'une variation de solde)
create or replace function public.sentinelle_operations_24h(p_assoc uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(x order by x.quand desc),'[]'::jsonb) from (
    select created_at quand, table_name, operation, coalesce(user_email,'automatique') auteur,
           coalesce(new_data->>'montant', old_data->>'montant', new_data->>'montant_du', old_data->>'montant_du') montant
    from audit_log
    where association_id=p_assoc and created_at > now()-interval '24 hours'
      and table_name in ('retards','amendes','sorties_caisse','cotisations','virements_cotisation',
                         'tontine_cotisations','tontine_distributions','tontine_primes_repartition',
                         'tontine_prets_primes','caisse_operations','fonds_adhesion','soldes_ouverture')
    order by created_at desc limit 15) x;
$$;

revoke all on function public.sentinelle_etat_associations() from public, anon, authenticated;
revoke all on function public.sentinelle_appels_serveur() from public, anon, authenticated;
revoke all on function public.sentinelle_operations_24h(uuid) from public, anon, authenticated;
grant execute on function public.sentinelle_etat_associations() to service_role;
grant execute on function public.sentinelle_appels_serveur() to service_role;
grant execute on function public.sentinelle_operations_24h(uuid) to service_role;

-- Corrections d'argent des dernières 24 h : suppressions et modifications de montant
-- (les ajouts et validations normaux ne comptent pas). Montants lus sans jamais planter.
create or replace function public.sentinelle_num(t text)
returns numeric language sql immutable as $$
  select case when t ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then t::numeric else 0 end
$$;

create or replace function public.sentinelle_corrections_24h()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(x order by x.quand desc),'[]'::jsonb) from (
    select association_id, created_at quand, table_name, operation,
           coalesce(user_email,'automatique') auteur,
           case when operation='DELETE'
                then abs(sentinelle_num(coalesce(old_data->>'montant', old_data->>'montant_du')))
                else abs(sentinelle_num(coalesce(new_data->>'montant', new_data->>'montant_du'))
                       - sentinelle_num(coalesce(old_data->>'montant', old_data->>'montant_du'))) end impact
    from audit_log
    where created_at > now()-interval '24 hours'
      and operation in ('DELETE','UPDATE')
      and table_name not in ('fonds_adhesion','declarations_paiement','va_demandes_depot','va_demandes_retrait','membres')
  ) x where x.impact > 0.005;
$$;
revoke all on function public.sentinelle_corrections_24h() from public, anon, authenticated;
grant execute on function public.sentinelle_corrections_24h() to service_role;
