-- Historique des opérations : le superadmin ne lit plus l'historique des associations
-- dont il n'est pas admin (Dany, 18/12/2026 : vie privée des associations).
-- La Sentinelle n'est pas concernée (clé service_role, et elle n'envoie ni montant ni nom).
drop policy if exists audit_log_lecture on public.audit_log;
create policy audit_log_lecture on public.audit_log for select
  using (coalesce(is_admin_of(association_id), false));
