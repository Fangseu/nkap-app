-- ================================================================
-- Fonds d'adhésion négatif = dette du membre (23/12/2026)
-- Le portail membre affiche un solde négatif comme une somme à régulariser, que le membre
-- déclare (type « adhesion », regularisation = true, montant libre : il peut payer en plusieurs fois).
-- À la validation, valider_declaration crédite le fonds sans marquer payée une autre adhésion
-- impayée du même montant (le repli « plus ancienne adhésion impayée du même montant »
-- ne doit pas s'appliquer à une régularisation).
-- ================================================================

alter table public.declarations_paiement
  add column if not exists regularisation boolean not null default false;

comment on column public.declarations_paiement.regularisation is
  'Paiement qui régularise un fonds d''adhésion négatif (type adhesion) : crédite le fonds sans marquer d''adhésion payée.';

do $$
declare v_def text; v_nouv text;
  v_ancre text := E'    if v_id is not null then\n      update adhesions set statut=''paye''';
begin
  select pg_get_functiondef('public.valider_declaration'::regproc) into v_def;
  if position('d.regularisation' in v_def) > 0 then
    raise notice 'valider_declaration déjà à jour';
    return;
  end if;
  if (length(v_def) - length(replace(v_def, v_ancre, ''))) / length(v_ancre) <> 1 then
    raise exception 'Ancre introuvable ou multiple dans valider_declaration : rien modifié';
  end if;
  v_nouv := replace(v_def, v_ancre,
    E'    if coalesce(d.regularisation,false) then v_id := null; end if; -- régularisation d''un fonds négatif\n' || v_ancre);
  execute v_nouv;
end $$;

notify pgrst, 'reload schema';
