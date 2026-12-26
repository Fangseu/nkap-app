-- ================================================================
-- Réunions dont le jour n'est pas encore connu (26/12/2026)
-- Règle de récurrence « Jour à fixer plus tard » (config_recurrence.regle = 'a_fixer') :
-- « Générer » crée les réunions du rythme avec une date provisoire = dernier jour du mois
-- et date_a_confirmer = true. Tant que la date n'est pas fixée : aucun rappel ni annonce
-- (rappels-quotidiens, rappel-reunion-2h, notifications locales), affichage « mois · date à confirmer »,
-- tâche « date à fixer » pour le bureau un mois avant. « Fixer la date » remet la case à false.
-- ================================================================

alter table public.reunions
  add column if not exists date_a_confirmer boolean not null default false;

comment on column public.reunions.date_a_confirmer is
  'Jour pas encore fixé : date_reunion = dernier jour du mois prévu, provisoire. Aucun rappel tant que true.';

notify pgrst, 'reload schema';
