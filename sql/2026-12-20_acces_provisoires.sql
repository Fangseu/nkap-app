-- ================================================================
-- Kit de démarrage : création des accès avec mot de passe provisoire
-- La création se fait côté serveur (fonction Netlify acces-provisoire, clé service).
-- Ces deux fonctions servent :
--   peut_gerer_acces(aid)    → le serveur vérifie, avec le jeton de l'utilisateur, qu'il a le droit
--                              (président, ou accès support ouvert en mode « démarrage ») ;
--   acces_etat_membres(aid)  → l'écran affiche l'état de chaque accès (sans aucun secret).
-- ================================================================

create or replace function public.peut_gerer_acces(p_aid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin_ecriture_of(p_aid, 'utilisateurs'), false) and (
    coalesce(public.est_president_de(p_aid), false)
    or (coalesce(auth.email(), '') = 'superadmin@mboa.app' and exists (
          select 1 from acces_support s
           where s.association_id = p_aid and s.termine_le is null and s.fin > now() and s.mode = 'demarrage'))
  );
$$;
revoke all on function public.peut_gerer_acces(uuid) from public, anon;
grant execute on function public.peut_gerer_acces(uuid) to authenticated;

-- État des accès : invite (pas de compte) · jamais (compte créé, jamais connecté) · connecte
create or replace function public.acces_etat_membres(p_aid uuid)
returns table(email text, role text, etat text, provisoire boolean)
language sql stable security definer set search_path = public, auth as $$
  select lower(trim(u.email)), u.role,
         case when u.auth_user_id is null then 'invite'
              when au.last_sign_in_at is null then 'jamais'
              else 'connecte' end,
         coalesce((au.raw_user_meta_data ->> 'mdp_provisoire')::boolean, false)
    from public.utilisateurs u
    left join auth.users au on au.id = u.auth_user_id
   where u.association_id = p_aid and u.support_jusqu_a is null and u.role in ('membre', 'admin')
     and coalesce(public.is_admin_of(p_aid), false);
$$;
revoke all on function public.acces_etat_membres(uuid) from public, anon;
grant execute on function public.acces_etat_membres(uuid) to authenticated;
