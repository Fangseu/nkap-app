-- ================================================================
-- Nkap. — Notifications push immédiates (2026-12-10)
-- À chaque événement, la base appelle la fonction Netlify push-evenement (pg_net, asynchrone :
-- l'écriture n'attend jamais l'envoi et n'échoue jamais à cause de lui).
-- Secret partagé : coffre Supabase « nkap_push_webhook_secret » = variable Netlify PUSH_WEBHOOK_SECRET.
-- ================================================================
create extension if not exists pg_net with schema extensions;

create or replace function public.notifier_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_secret text;
begin
  if tg_op = 'UPDATE' and tg_table_name = 'declarations_paiement'
     and new.statut is not distinct from old.statut then
    return new;
  end if;
  begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'nkap_push_webhook_secret';
    if v_secret is null then return new; end if;
    perform net.http_post(
      url := 'https://nkap-app.be/.netlify/functions/push-evenement',
      body := jsonb_build_object('table', tg_table_name, 'op', tg_op, 'record', to_jsonb(new)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-nkap-secret', v_secret),
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'notifier_push: %', sqlerrm;   -- jamais bloquant
  end;
  return new;
end $$;

revoke all on function public.notifier_push() from public, anon, authenticated;

drop trigger if exists push_declaration_ins on public.declarations_paiement;
create trigger push_declaration_ins after insert on public.declarations_paiement
  for each row execute function public.notifier_push();

drop trigger if exists push_declaration_statut on public.declarations_paiement;
create trigger push_declaration_statut after update of statut on public.declarations_paiement
  for each row execute function public.notifier_push();

drop trigger if exists push_retard_ins on public.retards;
create trigger push_retard_ins after insert on public.retards
  for each row execute function public.notifier_push();

drop trigger if exists push_amende_ins on public.amendes;
create trigger push_amende_ins after insert on public.amendes
  for each row execute function public.notifier_push();

drop trigger if exists push_message_ins on public.messages;
create trigger push_message_ins after insert on public.messages
  for each row execute function public.notifier_push();
