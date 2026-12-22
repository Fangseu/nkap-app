-- Test d'intrusion du 22/12/2026 : corrections côté base.
-- 1. Délégations : un administrateur ne gère que celles de SA propre association
-- 2. Fonctions appelables sans connexion : accès retiré (sauf ce que l'inscription utilise)
-- 3. Dossier des photos : plus de liste des fichiers pour les visiteurs
-- 4. E-mails : destinataires limités aux associations de l'expéditeur + quota journalier
-- 5. Invitations : rattachement d'un compte seulement avec le code secret reçu par e-mail
-- 6. Textes : les caractères < > " (servant à injecter du code dans les pages) sont neutralisés à l'enregistrement

------------------------------------------------------------------------------
-- 1. Délégations du bureau
------------------------------------------------------------------------------
drop policy if exists admins_gerent_delegations on public.delegations_bureau;
create policy admins_gerent_delegations on public.delegations_bureau for all
  using (coalesce(is_admin_of(association_id), false))
  with check (coalesce(is_admin_of(association_id), false)
              and exists (select 1 from membres m where m.id = membre_id and m.association_id = delegations_bureau.association_id));

------------------------------------------------------------------------------
-- 2. Fonctions : plus d'appel anonyme pour celles qui ne servent qu'aux comptes connectés
--    (les fonctions utilisées par les règles d'accès restent appelables : sinon erreurs)
------------------------------------------------------------------------------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in (
      'lier_compte_membre','cloturer_vote_election','saisir_votes_seance','resultats_election','voter_election',
      'nouveau_tour_election','tontine_primes_disponible','va_octroyer_pret','tontine_fin_cycle',
      'get_my_association_id','get_my_role','mboa_get_association_id','mboa_get_role','mboa_is_admin')
  loop
    execute format('revoke execute on function %s from anon, public', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;

------------------------------------------------------------------------------
-- 3. Photos : lecture des fichiers (liste) réservée au bureau et au membre lui-même.
--    Les photos restent affichables par leur adresse (dossier public).
------------------------------------------------------------------------------
drop policy if exists membres_photos_read on storage.objects;
drop policy if exists membres_photos_lecture on storage.objects;
create policy membres_photos_lecture on storage.objects for select to authenticated
  using (bucket_id = 'membres-photos' and (
    exists (select 1 from membres m join utilisateurs u on u.association_id = m.association_id
            where m.id::text = split_part(split_part(objects.name,'/',2),'.',1)
              and u.auth_user_id = auth.uid() and u.role = 'admin')
    or public.est_ma_fiche(split_part(split_part(name,'/',2),'.',1))));

------------------------------------------------------------------------------
-- 4. E-mails envoyés par un compte connecté (fonction send-email)
------------------------------------------------------------------------------
create table if not exists public.email_quota (
  user_id uuid not null, jour date not null, n int not null default 0,
  primary key (user_id, jour));
alter table public.email_quota enable row level security;   -- aucune règle : service seulement
revoke all on public.email_quota from anon, authenticated;

-- Renvoie {ok, raison, code} : destinataire autorisé (membre ou compte d'une association de l'expéditeur,
-- ou lui-même), quota du jour (500 pour un administrateur, 30 sinon). Pour « bienvenue », renvoie aussi
-- le code d'invitation du destinataire (lien « Rejoindre » construit par le serveur).
create or replace function public.email_autoriser(p_user uuid, p_to text, p_template text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_to text := lower(btrim(coalesce(p_to,'')));
  v_moi text; v_admin boolean; v_max int; v_n int; v_code text;
begin
  if v_to = '' or v_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok',false,'raison','adresse'); end if;
  select lower(email) into v_moi from auth.users where id = p_user;
  if v_to is distinct from v_moi and not exists (
      select 1 from utilisateurs u where u.auth_user_id = p_user and (u.support_jusqu_a is null or u.support_jusqu_a > now())
        and (exists (select 1 from membres m where m.association_id = u.association_id and lower(btrim(m.email)) = v_to)
          or exists (select 1 from utilisateurs u2 where u2.association_id = u.association_id and lower(btrim(u2.email)) = v_to)))
  then return jsonb_build_object('ok',false,'raison','destinataire'); end if;
  v_admin := exists (select 1 from utilisateurs where auth_user_id = p_user and role = 'admin');
  v_max := case when v_admin then 500 else 30 end;
  insert into email_quota(user_id, jour, n) values (p_user, current_date, 1)
    on conflict (user_id, jour) do update set n = email_quota.n + 1 returning n into v_n;
  if v_n > v_max then return jsonb_build_object('ok',false,'raison','quota'); end if;
  if p_template = 'bienvenue' then
    select u2.code_invitation into v_code from utilisateurs u2
     where lower(btrim(u2.email)) = v_to and u2.auth_user_id is null and u2.code_invitation is not null
       and u2.association_id in (select association_id from utilisateurs where auth_user_id = p_user and role = 'admin')
     order by u2.created_at desc limit 1;
  end if;
  delete from email_quota where jour < current_date - 7;
  return jsonb_build_object('ok',true,'code',v_code);
end $$;
revoke all on function public.email_autoriser(uuid, text, text) from public, anon, authenticated;
grant execute on function public.email_autoriser(uuid, text, text) to service_role;

------------------------------------------------------------------------------
-- 5. Invitations : code secret
------------------------------------------------------------------------------
alter table public.utilisateurs add column if not exists code_invitation text;
alter table public.utilisateurs alter column code_invitation set default replace(gen_random_uuid()::text, '-', '');
update public.utilisateurs set code_invitation = replace(gen_random_uuid()::text, '-', '')
 where auth_user_id is null and code_invitation is null;
comment on column public.utilisateurs.code_invitation is 'Code secret du lien « Rejoindre » de l''e-mail de bienvenue ; exigé pour rattacher un compte à cette invitation ; effacé au rattachement';

-- Le code disparaît dès que l'invitation est rattachée à un compte
create or replace function public.utilisateurs_code_invitation() returns trigger language plpgsql as $$
begin
  if new.auth_user_id is not null then new.code_invitation := null; end if;
  return new;
end $$;
drop trigger if exists utilisateurs_code_invitation on public.utilisateurs;
create trigger utilisateurs_code_invitation before insert or update on public.utilisateurs
  for each row execute function public.utilisateurs_code_invitation();

-- Rattache au compte connecté les invitations à son e-mail qui portent ce code
create or replace function public.lier_mes_invitations(p_code text) returns int
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_email text := lower(btrim(coalesce(auth.email(),''))); v_n int;
begin
  if v_uid is null or v_email = '' or coalesce(p_code,'') !~ '^[0-9a-f]{32}$' then return 0; end if;
  update utilisateurs set auth_user_id = v_uid
   where auth_user_id is null and lower(btrim(email)) = v_email and code_invitation = p_code;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.lier_mes_invitations(text) from public, anon;
grant execute on function public.lier_mes_invitations(text) to authenticated;

-- L'ancienne fonction rattachait sur le seul e-mail (non vérifié) : désactivée
create or replace function public.lier_compte_membre() returns void
language plpgsql security definer set search_path = public as $$ begin return; end $$;

-- Plus de lecture ni de modification d'une ligne d'accès sur la seule base de l'e-mail
drop policy if exists "Lier son compte" on public.utilisateurs;
drop policy if exists "Voir ses propres lignes" on public.utilisateurs;
create policy "Voir ses propres lignes" on public.utilisateurs for select using (auth_user_id = auth.uid());

------------------------------------------------------------------------------
-- 6. Neutraliser < > " dans les textes enregistrés (noms, motifs, lieux, titres…)
--    Remplacés par ‹ › ” : même sens à l'écran, mais plus d'injection de code possible.
--    Exclus : champs techniques (*_json, *_url, logo, photo, endpoint, clés, code, slug)
--    et les messages de la discussion (déjà protégés à l'affichage, texte gardé intact).
------------------------------------------------------------------------------
create or replace function public.nk_sans_balises() returns trigger language plpgsql as $$
declare j jsonb := to_jsonb(new); k text; v jsonb; chg boolean := false;
begin
  for k, v in select * from jsonb_each(j) loop
    if jsonb_typeof(v) = 'string'
       and k !~ '^(.*_json|.*url|logo.*|photo.*|endpoint|p256dh|auth|cle_.*|.*_key|key|code_invitation|slug|signature|token.*)$'
       and (v #>> '{}') ~ '[<>"]' then
      j := jsonb_set(j, array[k], to_jsonb(translate(v #>> '{}', '<>"', '‹›”')));
      chg := true;
    end if;
  end loop;
  if chg then new := jsonb_populate_record(new, j); end if;
  return new;
end $$;

do $$ declare t record; begin
  for t in select c.table_name from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = 'public' and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'association_id'
      and c.table_name not in ('audit_log','messages','push_subscriptions','email_quota')
    union select 'associations'
  loop
    execute format('drop trigger if exists zz_sans_balises on public.%I', t.table_name);
    execute format('create trigger zz_sans_balises before insert or update on public.%I for each row execute function public.nk_sans_balises()', t.table_name);
  end loop;
end $$;

notify pgrst, 'reload schema';
