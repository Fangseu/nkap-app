-- ================================================================
-- Vente Argent : le membre déclare le remboursement de sa vente depuis son espace
-- (en une fois : capital, + intérêts s'ils n'ont pas été précomptés). Le trésorier
-- valide via valider_declaration, qui solde la vente dans la même transaction.
-- ================================================================
alter table public.declarations_paiement add column if not exists va_pret_id uuid
  references public.va_prets(id) on delete set null;

-- Une seule déclaration en attente par vente (pas de double remboursement déclaré)
create unique index if not exists declarations_va_pret_en_attente
  on public.declarations_paiement(va_pret_id) where va_pret_id is not null and statut = 'en_attente';

CREATE OR REPLACE FUNCTION public.valider_declaration(p_decl_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  d declarations_paiement%rowtype;
  v_id uuid; v_solde numeric; v_pp record; v_nv numeric; v_va va_prets%rowtype; v_du numeric;
begin
  select * into d from declarations_paiement where id = p_decl_id for update;
  if not found then raise exception 'Déclaration introuvable' using errcode = 'P0002'; end if;
  if not (public.is_admin_ecriture_of(d.association_id))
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

  elsif d.type = 'va_remboursement' and d.va_pret_id is not null then
    -- Vente Argent remboursée en une fois par le membre (capital, + intérêts si non précomptés)
    select * into v_va from va_prets where id = d.va_pret_id and association_id = d.association_id for update;
    if not found or v_va.emprunteur_id is distinct from d.membre_id then
      raise exception 'Cette vente d''argent ne correspond pas au membre de la déclaration.' using errcode = 'P0001';
    end if;
    if v_va.statut <> 'en cours' then
      raise exception 'Cette vente d''argent est déjà remboursée.' using errcode = 'P0001';
    end if;
    v_du := round(coalesce(v_va.capital,0) + case when coalesce(v_va.precompte,false) or v_va.type_taux = 'precompte' then 0 else coalesce(v_va.interets,0) end, 2);
    if d.montant < v_du then
      raise exception 'Montant déclaré (%) inférieur au montant à rembourser (%) : refusez la déclaration ou demandez le complément.', d.montant, v_du using errcode = 'P0001';
    end if;
    update va_prets set statut = 'rembourse', date_remboursement = coalesce(d.date_paiement, current_date) where id = v_va.id;

  elsif d.type = 'pret_tontine' and d.tontine_pret_id is not null then
    -- Remboursement d'un prêt sur la caisse des primes d'enchère (capital + intérêts)
    update tontine_prets_primes set statut='rembourse', date_remboursement=coalesce(d.date_paiement, current_date)
      where id=d.tontine_pret_id and association_id=d.association_id and membre_id=d.membre_id and statut='en_cours';
  end if;

  update declarations_paiement set statut='validee', validated_at=now() where id=d.id;
  return jsonb_build_object('type', d.type, 'montant', d.montant, 'membre_id', d.membre_id);
end $function$;
