-- ================================================================
-- Tontine aux enchères — prêts sur la caisse des primes d'enchère
-- Les primes encaissées (séances versées) forment la caisse du cycle. Le trésorier peut
-- la prêter aux membres du cycle, à rembourser avant la fin du cycle ; les intérêts
-- s'ajoutent aux primes réparties en fin de cycle (prorata des parts). Un prêt encore
-- ouvert à la répartition est retenu sur la part de l'emprunteur.
-- ================================================================

create table if not exists public.tontine_prets_primes (
  id uuid primary key default gen_random_uuid(),
  tontine_id uuid not null references public.tontines(id) on delete cascade,
  association_id uuid not null references public.associations(id) on delete cascade,
  membre_id uuid not null references public.membres(id) on delete cascade,
  montant numeric not null check (montant > 0),
  interets numeric not null default 0 check (interets >= 0),
  date_pret date not null default current_date,
  date_echeance date not null,
  statut text not null default 'en_cours' check (statut in ('en_cours','rembourse','retenu')),
  date_remboursement date,
  note text,
  cree_par uuid,
  created_at timestamptz not null default now()
);
create index if not exists tontine_prets_primes_tontine on public.tontine_prets_primes (tontine_id);
create index if not exists tontine_prets_primes_assoc on public.tontine_prets_primes (association_id);

alter table public.tontine_primes_repartition add column if not exists montant_brut numeric;
alter table public.tontine_primes_repartition add column if not exists retenue_prets numeric not null default 0;

alter table public.declarations_paiement add column if not exists tontine_pret_id uuid
  references public.tontine_prets_primes(id) on delete set null;

-- Dernier jour du cycle (mois de début + durée − 1)
create or replace function public.tontine_fin_cycle(p_tontine uuid) returns date
language sql stable security definer set search_path = public as $$
  select (make_date(t.annee_debut, t.mois_debut, 1) + (t.duree_mois * interval '1 month') - interval '1 day')::date
  from tontines t where t.id = p_tontine;
$$;

-- Disponible dans la caisse des primes d'un cycle
create or replace function public.tontine_primes_disponible(p_tontine uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select round(
      coalesce((select sum(tt.prime_enchere) from tontine_tirage tt
                where tt.tontine_id = p_tontine and tt.prime_enchere is not null
                  and exists (select 1 from tontine_distributions d where d.tirage_id = tt.id and d.statut = 'verse')), 0)
    + coalesce((select sum(p.interets) from tontine_prets_primes p where p.tontine_id = p_tontine and p.statut = 'rembourse'), 0)
    - coalesce((select sum(p.montant) from tontine_prets_primes p where p.tontine_id = p_tontine and p.statut in ('en_cours','retenu')), 0)
    - coalesce((select sum(r.montant) from tontine_primes_repartition r where r.tontine_id = p_tontine and r.statut = 'verse'), 0)
  , 2);
$$;

-- Contrôles à l'octroi (verrou sur le cycle : deux prêts simultanés ne peuvent pas dépasser la caisse)
create or replace function public.tontine_pret_controle() returns trigger
language plpgsql security definer set search_path = public as $$
declare t tontines%rowtype; v_dispo numeric; v_fin date;
begin
  if tg_op = 'UPDATE' then
    if new.montant is distinct from old.montant or new.interets is distinct from old.interets
       or new.membre_id is distinct from old.membre_id or new.tontine_id is distinct from old.tontine_id then
      raise exception 'Un prêt accordé ne peut pas être modifié : annulez-le et refaites-le.' using errcode = 'P0001';
    end if;
    if old.statut <> 'en_cours' and new.statut is distinct from old.statut then
      raise exception 'Ce prêt est déjà clôturé (%).', old.statut using errcode = 'P0001';
    end if;
    return new;
  end if;
  select * into t from tontines where id = new.tontine_id for update;
  if not found or t.methode_calcul is distinct from 'enchere' then
    raise exception 'Prêts réservés aux tontines aux enchères.' using errcode = 'P0001';
  end if;
  if new.association_id is distinct from t.association_id then
    raise exception 'Association incohérente.' using errcode = 'P0001';
  end if;
  if t.statut not in ('verrouille','en_cours') then
    raise exception 'Le cycle n''est pas en cours.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from tontine_membres m where m.tontine_id = t.id and m.membre_id = new.membre_id) then
    raise exception 'L''emprunteur doit être membre du cycle.' using errcode = 'P0001';
  end if;
  if exists (select 1 from tontine_primes_repartition r where r.tontine_id = t.id) then
    raise exception 'Les primes de ce cycle sont déjà réparties.' using errcode = 'P0001';
  end if;
  v_fin := tontine_fin_cycle(t.id);
  if new.date_echeance < new.date_pret or new.date_echeance > v_fin then
    raise exception 'Le remboursement doit être prévu avant la fin du cycle (au plus tard le %).', to_char(v_fin, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  v_dispo := tontine_primes_disponible(t.id);
  if new.montant > v_dispo then
    raise exception 'Caisse des primes insuffisante : % disponible.', v_dispo using errcode = 'P0001';
  end if;
  new.statut := 'en_cours';
  new.date_remboursement := null;
  return new;
end $$;

drop trigger if exists tontine_pret_controle on public.tontine_prets_primes;
create trigger tontine_pret_controle before insert or update on public.tontine_prets_primes
  for each row execute function public.tontine_pret_controle();

-- Droits : lecture membres, écriture admin ; ni secrétaire ni commissaire (argent) ; historique
alter table public.tontine_prets_primes enable row level security;
drop policy if exists tontine_prets_primes_select on public.tontine_prets_primes;
create policy tontine_prets_primes_select on public.tontine_prets_primes for select using (is_member_of(association_id));
drop policy if exists tontine_prets_primes_write on public.tontine_prets_primes;
create policy tontine_prets_primes_write on public.tontine_prets_primes for all
  using (is_admin_of(association_id)) with check (is_admin_of(association_id));
drop policy if exists sec_secretaire_ins on public.tontine_prets_primes;
create policy sec_secretaire_ins on public.tontine_prets_primes as restrictive for insert to authenticated
  with check (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists sec_secretaire_upd on public.tontine_prets_primes;
create policy sec_secretaire_upd on public.tontine_prets_primes as restrictive for update to authenticated
  using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists sec_secretaire_del on public.tontine_prets_primes;
create policy sec_secretaire_del on public.tontine_prets_primes as restrictive for delete to authenticated
  using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists commissaire_ro_ins on public.tontine_prets_primes;
create policy commissaire_ro_ins on public.tontine_prets_primes as restrictive for insert to authenticated
  with check (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_upd on public.tontine_prets_primes;
create policy commissaire_ro_upd on public.tontine_prets_primes as restrictive for update to authenticated
  using (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_del on public.tontine_prets_primes;
create policy commissaire_ro_del on public.tontine_prets_primes as restrictive for delete to authenticated
  using (not coalesce(est_commissaire_de(association_id), false));
drop trigger if exists audit_tontine_prets_primes on public.tontine_prets_primes;
create trigger audit_tontine_prets_primes after insert or update or delete on public.tontine_prets_primes
  for each row execute function audit_trigger();

-- Répartition de fin de cycle en une seule transaction :
-- total = primes d'enchère + intérêts des prêts (remboursés ou retenus), prorata des parts
-- (centime inférieur), prêts encore ouverts retenus sur la part de l'emprunteur.
create or replace function public.repartir_primes_enchere(p_tontine uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tontines%rowtype; v_n numeric; v_seances int; v_non_verses int; v_total numeric; v_base numeric;
  m record; v_brut numeric; v_ret numeric; v_reparti numeric := 0;
begin
  select * into t from tontines where id = p_tontine for update;
  if not found or t.methode_calcul is distinct from 'enchere' then
    raise exception 'Cycle aux enchères introuvable.' using errcode = 'P0002';
  end if;
  if not (is_admin_of(t.association_id) or coalesce(auth.email(),'') = 'superadmin@mboa.app')
     or est_secretaire_de(t.association_id) or est_commissaire_de(t.association_id) then
    raise exception 'Seuls le président et le trésorier peuvent répartir les primes.' using errcode = '42501';
  end if;
  if exists (select 1 from tontine_primes_repartition where tontine_id = p_tontine) then
    raise exception 'La répartition de ce cycle est déjà enregistrée.' using errcode = 'P0001';
  end if;
  select coalesce(sum(nb_parts),0) into v_n from tontine_membres where tontine_id = p_tontine;
  select count(*), count(*) filter (where not exists (select 1 from tontine_distributions d where d.tirage_id = tt.id and d.statut = 'verse'))
    into v_seances, v_non_verses
    from tontine_tirage tt where tt.tontine_id = p_tontine and tt.prime_enchere is not null;
  if v_n <= 0 or v_seances < v_n then
    raise exception 'Toutes les séances ne sont pas encore jouées (% sur %).', v_seances, trim_scale(v_n) using errcode = 'P0001';
  end if;
  if v_non_verses > 0 then
    raise exception '% gain(s) de séance pas encore versé(s) : versez-les avant la répartition.', v_non_verses using errcode = 'P0001';
  end if;
  v_total := coalesce((select sum(prime_enchere) from tontine_tirage where tontine_id = p_tontine and prime_enchere is not null), 0)
           + coalesce((select sum(interets) from tontine_prets_primes where tontine_id = p_tontine and statut in ('rembourse','en_cours')), 0);
  v_base := v_total / v_n;
  for m in select tm.membre_id, tm.nb_parts, coalesce(mb.prenom||' '||mb.nom, '?') as nom
             from tontine_membres tm left join membres mb on mb.id = tm.membre_id
            where tm.tontine_id = p_tontine and tm.nb_parts > 0 loop
    v_brut := round(floor(v_base * m.nb_parts * 100 + 0.000001) / 100, 2);
    v_ret := coalesce((select sum(montant + interets) from tontine_prets_primes
                        where tontine_id = p_tontine and membre_id = m.membre_id and statut = 'en_cours'), 0);
    if v_ret > v_brut then
      raise exception 'Le prêt non remboursé de % (% avec intérêts) dépasse sa part (%) : il doit d''abord rembourser.', m.nom, v_ret, v_brut using errcode = 'P0001';
    end if;
    insert into tontine_primes_repartition(tontine_id, association_id, membre_id, nb_parts, montant_brut, retenue_prets, montant, statut, date_versement, verse_par)
    values (p_tontine, t.association_id, m.membre_id, m.nb_parts, v_brut, v_ret, v_brut - v_ret,
            case when v_brut - v_ret <= 0 then 'verse' else 'a_verser' end,
            case when v_brut - v_ret <= 0 then current_date end,
            case when v_brut - v_ret <= 0 then auth.uid() end);
    v_reparti := v_reparti + v_brut;
  end loop;
  update tontine_prets_primes set statut = 'retenu', date_remboursement = current_date
   where tontine_id = p_tontine and statut = 'en_cours';
  return jsonb_build_object('total', v_total, 'base', round(v_base, 4), 'reparti', round(v_reparti, 2), 'reste', round(v_total - v_reparti, 2));
end $$;
revoke all on function public.repartir_primes_enchere(uuid) from public, anon;
grant execute on function public.repartir_primes_enchere(uuid) to authenticated;
grant execute on function public.tontine_primes_disponible(uuid) to authenticated;
grant execute on function public.tontine_fin_cycle(uuid) to authenticated;

-- valider_declaration : + remboursement de prêt sur la caisse des primes (type pret_tontine)
CREATE OR REPLACE FUNCTION public.valider_declaration(p_decl_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d declarations_paiement%rowtype;
  v_id uuid; v_solde numeric; v_pp record; v_nv numeric;
begin
  select * into d from declarations_paiement where id = p_decl_id for update;
  if not found then raise exception 'Déclaration introuvable' using errcode = 'P0002'; end if;
  if not (public.is_admin_of(d.association_id) or coalesce(auth.email(),'') = 'superadmin@mboa.app')
     or public.est_secretaire_de(d.association_id) or public.est_commissaire_de(d.association_id) then
    raise exception 'Seuls le président et le trésorier peuvent valider un paiement.' using errcode = '42501';
  end if;
  if coalesce(d.statut,'en_attente') <> 'en_attente' then
    raise exception 'Cette déclaration a déjà été traitée (%).', d.statut using errcode = 'P0001';
  end if;

  if d.type = 'cotisation' and d.cotisation_id is not null then
    update cotisations set statut='paye', date_paiement=d.date_paiement
      where id=d.cotisation_id and association_id=d.association_id;

  elsif d.type in ('retard','amende') then
    if d.type = 'retard' then
      v_id := coalesce(d.retard_id, (select id from retards where association_id=d.association_id and membre_id=d.membre_id
                                       and statut='impaye' order by date_infraction desc nulls last limit 1));
      if v_id is not null then update retards set statut='paye', date_paiement=d.date_paiement where id=v_id and association_id=d.association_id; end if;
    else
      v_id := coalesce(d.amende_id, (select id from amendes where association_id=d.association_id and membre_id=d.membre_id
                                       and statut='impaye' order by date_infraction desc nulls last limit 1));
      if v_id is not null then update amendes set statut='paye', date_paiement=d.date_paiement where id=v_id and association_id=d.association_id; end if;
    end if;

  elsif d.type = 'remboursement' and d.remboursement_id is not null then
    update remboursements set statut='paye', date_paiement=d.date_paiement
      where id=d.remboursement_id and association_id=d.association_id;

  elsif d.type = 'adhesion' then
    -- Adhésion précise (ex. appel annuel +50 €) marquée payée ; sans lien, la plus ancienne
    -- adhésion impayée du même montant (sinon les intérêts de retard continueraient de courir).
    v_id := coalesce(d.adhesion_id, (select id from adhesions where association_id=d.association_id and membre_id=d.membre_id
              and statut in ('impaye','impayé') and montant = d.montant order by annee, created_at limit 1));
    if v_id is not null then
      update adhesions set statut='paye', date_paiement=coalesce(d.date_paiement, current_date)
        where id=v_id and association_id=d.association_id and membre_id=d.membre_id and statut in ('impaye','impayé');
    end if;
    select solde into v_solde from fonds_adhesion where association_id=d.association_id and membre_id=d.membre_id for update;
    if found then
      update fonds_adhesion set solde = coalesce(v_solde,0) + d.montant where association_id=d.association_id and membre_id=d.membre_id;
    else
      insert into fonds_adhesion(association_id, membre_id, solde) values (d.association_id, d.membre_id, d.montant);
    end if;

  elsif d.type = 'tontine_cotisation' and d.tontine_cotisation_id is not null then
    update tontine_cotisations set statut='valide', mode_paiement='virement', date_paiement=d.date_paiement,
           valide_par=auth.uid(), date_validation=now()
      where id=d.tontine_cotisation_id and association_id=d.association_id;

  elsif d.type = 'projet' and d.projet_participant_id is not null then
    select pp.id, pp.solde_restant, p.nom, p.caisse_id into v_pp
      from projets_participants pp left join projets p on p.id = pp.projet_id
      where pp.id = d.projet_participant_id and pp.association_id = d.association_id for update of pp;
    if found then
      v_nv := round(greatest(0, coalesce(v_pp.solde_restant,0) - d.montant), 2);
      update projets_participants set solde_restant = v_nv where id = v_pp.id;
      if v_pp.caisse_id is not null then
        insert into caisse_operations(caisse_id, association_id, type, source, membre_id, montant, description, date_operation)
        values (v_pp.caisse_id, d.association_id, 'entree', 'Contribution projet', d.membre_id, d.montant,
                'Versement projet « '||coalesce(v_pp.nom,'')||' » (déclaration membre)'||case when v_nv<=0 then ' (solde soldé)' else '' end,
                coalesce(d.date_paiement, current_date));
      end if;
    end if;

  elsif d.type = 'pret_tontine' and d.tontine_pret_id is not null then
    -- Remboursement d'un prêt sur la caisse des primes d'enchère (capital + intérêts)
    update tontine_prets_primes set statut='rembourse', date_remboursement=coalesce(d.date_paiement, current_date)
      where id=d.tontine_pret_id and association_id=d.association_id and membre_id=d.membre_id and statut='en_cours';
  end if;

  update declarations_paiement set statut='validee', validated_at=now() where id=d.id;
  return jsonb_build_object('type', d.type, 'montant', d.montant, 'membre_id', d.membre_id);
end $function$;
