-- Vente Argent : transparence au choix de l'association (21/12/2026)
-- * associations.regle_va.detail_nominatif (bool, absent = false) :
--     false → les membres ne voient que les totaux de la caisse (fonctionnement d'avant) ;
--     true  → ils voient aussi qui a déposé / retiré / emprunté, avec les montants et échéances.
-- * Jusqu'ici le secret n'était tenu que par l'écran : la base laissait tout membre lire toutes les
--   lignes VA de son association. Désormais un membre (compte non admin) ne lit que SES lignes,
--   sauf si l'association a choisi le détail nominatif. Les admins (bureau) lisent tout comme avant.
-- * Les totaux de la caisse passent par va_caisse_totaux(aid) (security definer, membres de l'asso).

create or replace function public.va_detail_visible(p_aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (regle_va->>'detail_nominatif')::boolean from associations where id = p_aid), false);
$$;

-- Fiches membres liées au compte connecté (même inactives : on garde l'accès à son propre historique)
create or replace function public.mes_fiches_membre(p_aid uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select m.id from membres m
  where m.association_id = p_aid and m.email is not null and lower(m.email) = lower(auth.email());
$$;

-- Lecture : admin de l'asso (politiques « Admin : gérer … » inchangées) OU ses propres lignes OU détail ouvert
drop policy if exists "Voir les dépôts VA de son asso" on public.va_depots;
drop policy if exists va_depots_lecture_membre on public.va_depots;
create policy va_depots_lecture_membre on public.va_depots for select using (
  coalesce(is_member_of(association_id), false) and (
    membre_id in (select mes_fiches_membre(association_id)) or coalesce(va_detail_visible(association_id), false)));

drop policy if exists "Voir les retraits VA de son asso" on public.va_retraits;
drop policy if exists va_retraits_lecture_membre on public.va_retraits;
create policy va_retraits_lecture_membre on public.va_retraits for select using (
  coalesce(is_member_of(association_id), false) and (
    membre_id in (select mes_fiches_membre(association_id)) or coalesce(va_detail_visible(association_id), false)));

drop policy if exists "Voir les prêts VA de son asso" on public.va_prets;
drop policy if exists va_prets_lecture_membre on public.va_prets;
create policy va_prets_lecture_membre on public.va_prets for select using (
  coalesce(is_member_of(association_id), false) and (
    emprunteur_id in (select mes_fiches_membre(association_id)) or coalesce(va_detail_visible(association_id), false)));

-- Le fonds des intérêts porte le nom de l'emprunteur dans sa description : admins, ou détail ouvert
drop policy if exists "Voir les intérêts VA de son asso" on public.va_fond_interets;
drop policy if exists va_fond_interets_lecture_membre on public.va_fond_interets;
create policy va_fond_interets_lecture_membre on public.va_fond_interets for select using (
  coalesce(is_member_of(association_id), false) and coalesce(va_detail_visible(association_id), false));

-- Intérêts distribués à chaque déposant : les siens, ou tout le monde si détail ouvert
drop policy if exists va_interets_membres_select on public.va_interets_membres;
drop policy if exists va_interets_membres_lecture_membre on public.va_interets_membres;
create policy va_interets_membres_lecture_membre on public.va_interets_membres for select using (
  coalesce(is_member_of(association_id), false) and (
    membre_id in (select mes_fiches_membre(association_id)) or coalesce(va_detail_visible(association_id), false)));

-- Totaux de la caisse, pour tout membre de l'association (jamais de nom)
create or replace function public.va_caisse_totaux(p_aid uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_dep numeric; v_ret numeric; v_enc numeric; v_int numeric;
begin
  if not coalesce(is_member_of(p_aid), false) then raise exception 'Accès refusé.'; end if;
  select coalesce(sum(montant), 0) into v_dep from va_depots where association_id = p_aid;
  select coalesce(sum(montant), 0) into v_ret from va_retraits where association_id = p_aid;
  select coalesce(sum(capital), 0) into v_enc from va_prets where association_id = p_aid and statut = 'en cours';
  select coalesce(sum(montant), 0) into v_int from va_fond_interets where association_id = p_aid and not coalesce(cloture, false);
  return jsonb_build_object('epargne', round(v_dep - v_ret, 2), 'encours', round(v_enc, 2),
    'dispo', round(v_dep - v_ret - v_enc, 2), 'interets_cycle', round(v_int, 2),
    'detail', va_detail_visible(p_aid));
end $$;
revoke all on function public.va_caisse_totaux(uuid) from public, anon;
grant execute on function public.va_caisse_totaux(uuid) to authenticated;
revoke all on function public.va_detail_visible(uuid) from public, anon;
grant execute on function public.va_detail_visible(uuid) to authenticated;
revoke all on function public.mes_fiches_membre(uuid) from public, anon;
grant execute on function public.mes_fiches_membre(uuid) to authenticated;

comment on column associations.regle_va is 'Vente Argent : {type,taux,duree_max,frais_pct,demandes_membres,detail_nominatif}';
