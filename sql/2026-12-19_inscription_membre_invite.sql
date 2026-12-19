-- ================================================================
-- Inscription d'un membre invité (19/12/2026)
-- Avant de créer son compte, la personne n'est pas connectée : la protection des données
-- l'empêche de lire « utilisateurs », donc l'application ne voyait jamais son invitation,
-- lui demandait le nom d'une association et pouvait en créer une vide par erreur.
-- Cette fonction répond seulement oui/non (aucune autre information) pour un e-mail.
-- ================================================================
create or replace function public.invitation_en_attente(p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from utilisateurs u
    where lower(trim(u.email)) = lower(trim(coalesce(p_email, '')))
      and u.auth_user_id is null
      and u.role in ('membre','admin')   -- membres et bureau invités
      and (u.support_jusqu_a is null)
  );
$$;
revoke all on function public.invitation_en_attente(text) from public;
grant execute on function public.invitation_en_attente(text) to anon, authenticated;
