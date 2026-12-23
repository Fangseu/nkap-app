-- ================================================================
-- Changement de tour de tontine fait par le bureau (23/12/2026)
-- Avant : l'échange direct par le bureau (tontine_echanges inséré avec statut « accepte »)
-- ne prévenait personne et n'apparaissait dans l'Historique que comme deux modifications
-- de « Tirages tontine ».
-- 1. Journal d'audit sur tontine_echanges (page Historique : « Échanges de tours »).
-- 2. Notification push aux deux membres (push-evenement, branche tontine_echanges).
--    Seuls les échanges faits par le bureau sont insérés directement « accepte » ;
--    une demande de membre est insérée « en_attente » (elle a déjà ses e-mails).
-- ================================================================

drop trigger if exists audit_tontine_echanges on public.tontine_echanges;
create trigger audit_tontine_echanges
  after insert or update or delete on public.tontine_echanges
  for each row execute function audit_trigger();

drop trigger if exists push_tontine_echange on public.tontine_echanges;
create trigger push_tontine_echange
  after insert on public.tontine_echanges
  for each row when (new.statut = 'accepte')
  execute function notifier_push();
