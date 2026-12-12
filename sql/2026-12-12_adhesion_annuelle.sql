-- ================================================================
-- Nkap. — Augmentation annuelle du fonds d'adhésion (2026-12-12)
-- 1) associations.regle_adhesion (jsonb, NULL = aucune règle, défaut pour toutes les associations)
--    ex. LE MBOA : {"mode":"annuelle","montant":50,"delai_mois":3,"taux":10,"depuis":2027}
--    Appliquée par la fonction programmée rappels-quotidiens (création des adhésions « à payer »,
--    rappels, amendes « Intérêts de retard » à intérêt simple par mois de retard).
-- 2) declarations_paiement.adhesion_id : le membre déclare le paiement D'UNE adhésion précise
-- 3) valider_declaration : une déclaration « adhesion » marque aussi l'adhésion payée
-- ================================================================
alter table public.associations add column if not exists regle_adhesion jsonb;
alter table public.declarations_paiement add column if not exists adhesion_id uuid references public.adhesions(id) on delete set null;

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
  end if;

  update declarations_paiement set statut='validee', validated_at=now() where id=d.id;
  return jsonb_build_object('type', d.type, 'montant', d.montant, 'membre_id', d.membre_id);
end $function$;

-- 4) Tontine : le gagnant reçoit une notification dès que son gain est enregistré comme versé
--    et doit confirmer la réception dans son espace (rappel quotidien : rappels-quotidiens).
drop trigger if exists push_tontine_versement on public.tontine_distributions;
create trigger push_tontine_versement after insert on public.tontine_distributions
  for each row when (new.confirme_par_beneficiaire is not true) execute function public.notifier_push();
