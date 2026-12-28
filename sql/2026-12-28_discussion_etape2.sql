-- 28/12/2026 — Discussion, étape 2 : annonce officielle du bureau, points pour l'ordre du jour,
-- carte de soutien. Les trois sont désactivées par défaut (choix A) : regle_discussion.annonces / odj / soutien.

create or replace function public.nk_disc(p_assoc uuid, p_cle text)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select a.regle_discussion->>p_cle from associations a where a.id = p_assoc),
    case p_cle when 'wizz' then 'non' when 'annonces' then 'false' when 'odj' then 'false' when 'soutien' then 'false' else 'true' end)
$$;

-- Bureau de l'association (admin sans rôle, président, trésorier, secrétaire… ou délégué)
create or replace function public.nk_est_bureau(p_assoc uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(is_admin_of(p_assoc),false) or coalesce(est_bureau_de(p_assoc),false)
$$;
revoke all on function public.nk_est_bureau(uuid) from public, anon;
grant execute on function public.nk_est_bureau(uuid) to authenticated, service_role;

-- Auteur courant dans une association : (fiche membre, nom affiché)
create or replace function public.nk_auteur(p_assoc uuid, out membre_id uuid, out nom text)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  select m.id, btrim(coalesce(m.prenom,'') || ' ' || coalesce(m.nom,'')) into membre_id, nom
    from membres m where m.association_id = p_assoc and lower(m.email) = lower(auth.email()) limit 1;
  if coalesce(nom,'') = '' then
    select btrim(coalesce(u.prenom,'') || ' ' || coalesce(u.nom,'')) into nom
      from utilisateurs u where u.auth_user_id = auth.uid() and u.association_id = p_assoc limit 1;
  end if;
  nom := coalesce(nullif(nom,''), split_part(auth.email(), '@', 1));
end $$;
revoke all on function public.nk_auteur(uuid) from public, anon;
grant execute on function public.nk_auteur(uuid) to authenticated;

-- ═════ 1. Annonce officielle ═════
alter table public.messages drop constraint if exists messages_genre_check;
alter table public.messages add constraint messages_genre_check check (genre in ('message','wizz','annonce'));
alter table public.messages add column if not exists epingle boolean not null default false;
alter table public.messages add column if not exists relance_le timestamptz;

create or replace function public.messages_avant_insert()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_id uuid; v_nom text; b record; v_bureau boolean; v_wizz text;
begin
  if public.nk_disc(new.association_id,'actif') = 'false' then
    raise exception 'La Discussion est désactivée dans cette association.' using errcode = 'P0001';
  end if;
  new.auth_user_id := auth.uid();
  new.created_at := now();
  new.genre := coalesce(new.genre,'message');
  new.epingle := false;
  new.relance_le := null;
  select m.id, btrim(coalesce(m.prenom,'') || ' ' || coalesce(m.nom,'')) into v_id, v_nom
    from membres m where m.association_id = new.association_id and lower(m.email) = lower(auth.email()) limit 1;
  if coalesce(v_nom,'') = '' then
    select btrim(coalesce(u.prenom,'') || ' ' || coalesce(u.nom,'')) into v_nom
      from utilisateurs u where u.auth_user_id = auth.uid() and u.association_id = new.association_id limit 1;
  end if;
  new.membre_id := v_id;
  new.auteur_nom := coalesce(nullif(v_nom,''), split_part(auth.email(), '@', 1));
  select * into b from bureau where association_id = new.association_id limit 1;
  new.auteur_role := case
    when v_id is not null and v_id = b.president_id  then 'président'
    when v_id is not null and v_id = b.tresorier_id  then 'trésorier'
    when v_id is not null and v_id = b.secretaire_id then 'secrétaire'
    when is_admin_of(new.association_id) then 'admin'
    else 'membre' end;
  v_bureau := public.nk_est_bureau(new.association_id);

  if new.reponse_a is not null and (new.genre <> 'message' or public.nk_disc(new.association_id,'reponses') = 'false' or not exists (
       select 1 from messages o where o.id = new.reponse_a and o.association_id = new.association_id)) then
    new.reponse_a := null;
  end if;
  if new.cibles is not null then
    select array_agg(distinct m.id) into new.cibles from membres m
     where m.association_id = new.association_id and m.id = any(new.cibles) and coalesce(m.statut,'actif') = 'actif';
  end if;

  if new.genre = 'message' then
    new.contenu := btrim(new.contenu);
    if public.nk_disc(new.association_id,'mentions') = 'false' then new.cibles := null; end if;
  elsif new.genre = 'annonce' then
    if public.nk_disc(new.association_id,'annonces') = 'false' or not v_bureau then
      raise exception 'Seul le bureau peut publier une annonce, si l''association l''a activée.' using errcode = 'P0001';
    end if;
    new.contenu := btrim(new.contenu);
    new.cibles := null;
    new.epingle := true;
    -- une seule annonce épinglée à la fois
    update messages set epingle = false where association_id = new.association_id and epingle;
  else
    -- Wizz
    v_wizz := public.nk_disc(new.association_id,'wizz');
    if v_wizz = 'non' or (v_wizz = 'bureau' and not v_bureau) then
      raise exception 'Le wizz n''est pas activé pour vous dans cette association.' using errcode = 'P0001';
    end if;
    select array_agg(m.id) into new.cibles from membres m
     where m.id = any(new.cibles) and (v_id is null or m.id <> v_id)
       and not exists (select 1 from utilisateurs u where u.association_id = new.association_id
                        and lower(u.email) = lower(m.email) and u.wizz_refuse);
    if coalesce(array_length(new.cibles,1),0) = 0 then
      raise exception 'Personne ne peut recevoir ce wizz (il a peut-être coupé les wizz).' using errcode = 'P0001';
    end if;
    if array_length(new.cibles,1) > 1 and not v_bureau then
      raise exception 'Seul le bureau peut envoyer un wizz à plusieurs membres.' using errcode = 'P0001';
    end if;
    if exists (select 1 from messages w where w.association_id = new.association_id and w.genre = 'wizz'
                and w.auth_user_id = auth.uid() and w.created_at > now() - interval '10 minutes' and w.cibles && new.cibles) then
      raise exception 'Patience : un seul wizz toutes les 10 minutes à la même personne.' using errcode = 'P0001';
    end if;
    if (select count(*) from messages w where w.association_id = new.association_id and w.genre = 'wizz'
         and w.auth_user_id = auth.uid() and w.created_at > now() - interval '1 day') >= 5 then
      raise exception 'Vous avez déjà envoyé 5 wizz aujourd''hui.' using errcode = 'P0001';
    end if;
    new.contenu := 'wizz';
  end if;
  return new;
end $function$;

create or replace function public.desepingler_annonce(p_msg uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_aid uuid;
begin
  select association_id into v_aid from messages where id = p_msg and genre = 'annonce';
  if v_aid is null or not public.nk_est_bureau(v_aid) or coalesce(support_bloque(v_aid,'messages'),false) then
    raise exception 'Réservé au bureau.' using errcode = 'P0001';
  end if;
  update messages set epingle = false where id = p_msg;
  return true;
end $$;
revoke all on function public.desepingler_annonce(uuid) from public, anon;
grant execute on function public.desepingler_annonce(uuid) to authenticated;

-- Accusés de lecture
create table if not exists public.message_lectures (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  auth_user_id uuid not null default auth.uid(),
  lu_le timestamptz not null default now(),
  unique (message_id, auth_user_id)
);
alter table public.message_lectures enable row level security;
drop policy if exists message_lectures_lire on public.message_lectures;
create policy message_lectures_lire on public.message_lectures for select
  using (auth_user_id = auth.uid() or public.nk_est_bureau(association_id));
drop policy if exists message_lectures_ajouter on public.message_lectures;
create policy message_lectures_ajouter on public.message_lectures for insert
  with check (auth_user_id = auth.uid() and coalesce(is_member_of(association_id),false)
    and exists (select 1 from public.messages m where m.id = message_id and m.association_id = message_lectures.association_id and m.genre = 'annonce'));
grant select, insert on public.message_lectures to authenticated;

-- Qui a lu (bureau) : membres actifs, lu ou non
create or replace function public.annonce_lecteurs(p_msg uuid)
returns table (membre_id uuid, nom text, a_un_compte boolean, lu boolean)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_aid uuid;
begin
  select association_id into v_aid from messages where id = p_msg and genre = 'annonce';
  if v_aid is null or not public.nk_est_bureau(v_aid) then raise exception 'Réservé au bureau.' using errcode = 'P0001'; end if;
  return query
    select m.id, btrim(coalesce(m.prenom,'') || ' ' || coalesce(m.nom,'')),
      exists (select 1 from utilisateurs u where u.association_id = v_aid and lower(u.email) = lower(m.email) and u.auth_user_id is not null),
      exists (select 1 from utilisateurs u join message_lectures l on l.auth_user_id = u.auth_user_id and l.message_id = p_msg
               where u.association_id = v_aid and lower(u.email) = lower(m.email))
    from membres m where m.association_id = v_aid and coalesce(m.statut,'actif') = 'actif'
    order by 2;
end $$;
revoke all on function public.annonce_lecteurs(uuid) from public, anon;
grant execute on function public.annonce_lecteurs(uuid) to authenticated;

-- Relancer ceux qui n'ont pas lu : une fois toutes les 6 heures ; la notification part du déclencheur
create or replace function public.relancer_annonce(p_msg uuid)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_aid uuid; v_rel timestamptz;
begin
  select association_id, relance_le into v_aid, v_rel from messages where id = p_msg and genre = 'annonce';
  if v_aid is null or not public.nk_est_bureau(v_aid) or coalesce(support_bloque(v_aid,'messages'),false) then
    raise exception 'Réservé au bureau.' using errcode = 'P0001';
  end if;
  if v_rel is not null and v_rel > now() - interval '6 hours' then
    raise exception 'Une relance a déjà été envoyée il y a moins de 6 heures.' using errcode = 'P0001';
  end if;
  update messages set relance_le = now() where id = p_msg;
  return true;
end $$;
revoke all on function public.relancer_annonce(uuid) from public, anon;
grant execute on function public.relancer_annonce(uuid) to authenticated;

drop trigger if exists push_annonce_relance on public.messages;
create trigger push_annonce_relance after update of relance_le on public.messages
  for each row when (new.genre = 'annonce' and new.relance_le is not null and new.relance_le is distinct from old.relance_le)
  execute function notifier_push();

-- ═════ 2. Points pour l'ordre du jour ═════
create table if not exists public.odj_propositions (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  reunion_id uuid not null references public.reunions(id) on delete cascade,
  texte text not null check (char_length(btrim(texte)) between 3 and 200),
  auth_user_id uuid default auth.uid(),
  membre_id uuid references public.membres(id) on delete set null,
  auteur_nom text,
  statut text not null default 'propose' check (statut in ('propose','retenu','ecarte')),
  created_at timestamptz not null default now()
);
create index if not exists odj_propositions_reu_idx on public.odj_propositions(reunion_id);
create table if not exists public.odj_soutiens (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  proposition_id uuid not null references public.odj_propositions(id) on delete cascade,
  auth_user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (proposition_id, auth_user_id)
);

create or replace function public.odj_avant_insert()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  if public.nk_disc(new.association_id,'odj') = 'false' then
    raise exception 'Les propositions pour l''ordre du jour ne sont pas activées.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from reunions r where r.id = new.reunion_id and r.association_id = new.association_id) then
    raise exception 'Réunion introuvable.' using errcode = 'P0001';
  end if;
  select * into a from public.nk_auteur(new.association_id);
  new.auth_user_id := auth.uid(); new.membre_id := a.membre_id; new.auteur_nom := a.nom;
  new.texte := btrim(new.texte); new.statut := 'propose'; new.created_at := now();
  return new;
end $$;
drop trigger if exists odj_avant_insert on public.odj_propositions;
create trigger odj_avant_insert before insert on public.odj_propositions for each row execute function odj_avant_insert();
-- Seul le statut change ensuite (bureau)
create or replace function public.odj_avant_update()
returns trigger language plpgsql as $$
begin
  if new.texte is distinct from old.texte or new.reunion_id is distinct from old.reunion_id or new.auth_user_id is distinct from old.auth_user_id
     or new.membre_id is distinct from old.membre_id or new.auteur_nom is distinct from old.auteur_nom or new.association_id is distinct from old.association_id then
    raise exception 'Seul le statut d''une proposition peut changer.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists odj_avant_update on public.odj_propositions;
create trigger odj_avant_update before update on public.odj_propositions for each row execute function odj_avant_update();

alter table public.odj_propositions enable row level security;
alter table public.odj_soutiens enable row level security;
drop policy if exists odj_lire on public.odj_propositions;
create policy odj_lire on public.odj_propositions for select using (coalesce(is_member_of(association_id),false));
drop policy if exists odj_ajouter on public.odj_propositions;
create policy odj_ajouter on public.odj_propositions for insert with check (coalesce(is_member_of(association_id),false));
drop policy if exists odj_statut on public.odj_propositions;
create policy odj_statut on public.odj_propositions for update using (public.nk_est_bureau(association_id)) with check (public.nk_est_bureau(association_id));
drop policy if exists odj_retirer on public.odj_propositions;
create policy odj_retirer on public.odj_propositions for delete
  using ((auth_user_id = auth.uid() and statut = 'propose') or public.nk_est_bureau(association_id));
drop policy if exists odj_soutiens_lire on public.odj_soutiens;
create policy odj_soutiens_lire on public.odj_soutiens for select using (coalesce(is_member_of(association_id),false));
drop policy if exists odj_soutiens_ajouter on public.odj_soutiens;
create policy odj_soutiens_ajouter on public.odj_soutiens for insert
  with check (auth_user_id = auth.uid() and coalesce(is_member_of(association_id),false)
    and exists (select 1 from public.odj_propositions p where p.id = proposition_id and p.association_id = odj_soutiens.association_id));
drop policy if exists odj_soutiens_retirer on public.odj_soutiens;
create policy odj_soutiens_retirer on public.odj_soutiens for delete using (auth_user_id = auth.uid());
grant select, insert, update, delete on public.odj_propositions to authenticated;
grant select, insert, delete on public.odj_soutiens to authenticated;

-- ═════ 3. Carte de soutien ═════
create table if not exists public.cartes_soutien (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  beneficiaire_id uuid not null references public.membres(id) on delete cascade,
  titre text not null check (char_length(btrim(titre)) between 3 and 120),
  statut text not null default 'ouverte' check (statut in ('ouverte','remise')),
  cree_par uuid default auth.uid(),
  created_at timestamptz not null default now(),
  remise_le timestamptz
);
create table if not exists public.cartes_mots (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  carte_id uuid not null references public.cartes_soutien(id) on delete cascade,
  auth_user_id uuid not null default auth.uid(),
  auteur_nom text,
  texte text not null check (char_length(btrim(texte)) between 1 and 300),
  created_at timestamptz not null default now(),
  unique (carte_id, auth_user_id)
);

-- La carte est une surprise : le bénéficiaire ne la voit qu'une fois remise
create or replace function public.carte_visible(p_carte uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from cartes_soutien c where c.id = p_carte and coalesce(is_member_of(c.association_id),false)
                  and (c.statut = 'remise' or not coalesce(est_ma_fiche(c.beneficiaire_id::text),false)))
$$;
revoke all on function public.carte_visible(uuid) from public, anon;
grant execute on function public.carte_visible(uuid) to authenticated;

create or replace function public.carte_avant_ecriture()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then
    if public.nk_disc(new.association_id,'soutien') = 'false' then
      raise exception 'Les cartes de soutien ne sont pas activées.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from membres m where m.id = new.beneficiaire_id and m.association_id = new.association_id) then
      raise exception 'Bénéficiaire introuvable.' using errcode = 'P0001';
    end if;
    new.statut := 'ouverte'; new.remise_le := null; new.cree_par := auth.uid(); new.created_at := now();
    new.titre := btrim(new.titre);
  else
    if new.beneficiaire_id is distinct from old.beneficiaire_id or new.association_id is distinct from old.association_id then
      raise exception 'Le bénéficiaire ne change pas.' using errcode = 'P0001';
    end if;
    if old.statut = 'remise' and new.statut <> 'remise' then
      raise exception 'Une carte remise le reste.' using errcode = 'P0001';
    end if;
    if new.statut = 'remise' and old.statut = 'ouverte' then new.remise_le := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists carte_avant_ecriture on public.cartes_soutien;
create trigger carte_avant_ecriture before insert or update on public.cartes_soutien for each row execute function carte_avant_ecriture();

create or replace function public.carte_mot_avant_ecriture()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare c record; a record;
begin
  select * into c from cartes_soutien where id = new.carte_id;
  if c.id is null or c.association_id <> new.association_id then raise exception 'Carte introuvable.' using errcode = 'P0001'; end if;
  if c.statut <> 'ouverte' then raise exception 'Cette carte a déjà été remise.' using errcode = 'P0001'; end if;
  if coalesce(est_ma_fiche(c.beneficiaire_id::text),false) then raise exception 'C''est votre carte : vous la découvrirez une fois remise.' using errcode = 'P0001'; end if;
  if tg_op = 'INSERT' then
    select * into a from public.nk_auteur(new.association_id);
    new.auth_user_id := auth.uid(); new.auteur_nom := a.nom; new.created_at := now();
  else
    new.auth_user_id := old.auth_user_id; new.auteur_nom := old.auteur_nom; new.carte_id := old.carte_id;
  end if;
  new.texte := btrim(new.texte);
  return new;
end $$;
drop trigger if exists carte_mot_avant_ecriture on public.cartes_mots;
create trigger carte_mot_avant_ecriture before insert or update on public.cartes_mots for each row execute function carte_mot_avant_ecriture();

alter table public.cartes_soutien enable row level security;
alter table public.cartes_mots enable row level security;
drop policy if exists cartes_lire on public.cartes_soutien;
create policy cartes_lire on public.cartes_soutien for select
  using (coalesce(is_member_of(association_id),false) and (statut = 'remise' or not coalesce(est_ma_fiche(beneficiaire_id::text),false)));
drop policy if exists cartes_creer on public.cartes_soutien;
create policy cartes_creer on public.cartes_soutien for insert with check (public.nk_est_bureau(association_id));
drop policy if exists cartes_remettre on public.cartes_soutien;
create policy cartes_remettre on public.cartes_soutien for update using (public.nk_est_bureau(association_id)) with check (public.nk_est_bureau(association_id));
drop policy if exists cartes_supprimer on public.cartes_soutien;
create policy cartes_supprimer on public.cartes_soutien for delete using (public.nk_est_bureau(association_id));
drop policy if exists cartes_mots_lire on public.cartes_mots;
create policy cartes_mots_lire on public.cartes_mots for select using (public.carte_visible(carte_id));
drop policy if exists cartes_mots_ecrire on public.cartes_mots;
create policy cartes_mots_ecrire on public.cartes_mots for insert with check (auth_user_id = auth.uid() and coalesce(is_member_of(association_id),false));
drop policy if exists cartes_mots_modifier on public.cartes_mots;
create policy cartes_mots_modifier on public.cartes_mots for update using (auth_user_id = auth.uid()) with check (auth_user_id = auth.uid());
drop policy if exists cartes_mots_retirer on public.cartes_mots;
create policy cartes_mots_retirer on public.cartes_mots for delete using (auth_user_id = auth.uid() or public.nk_est_bureau(association_id));
grant select, insert, update, delete on public.cartes_soutien to authenticated;
grant select, insert, update, delete on public.cartes_mots to authenticated;

drop trigger if exists push_carte_ins on public.cartes_soutien;
create trigger push_carte_ins after insert on public.cartes_soutien for each row execute function notifier_push();
drop trigger if exists push_carte_remise on public.cartes_soutien;
create trigger push_carte_remise after update of statut on public.cartes_soutien
  for each row when (new.statut = 'remise' and old.statut = 'ouverte') execute function notifier_push();

-- ═════ Communs : accès support en lecture seule, balises neutralisées ═════
do $$ declare t text; begin
  foreach t in array array['message_lectures','odj_propositions','odj_soutiens','cartes_soutien','cartes_mots'] loop
    execute format('drop policy if exists support_ro_ins on public.%I', t);
    execute format('create policy support_ro_ins on public.%I as restrictive for insert with check (not coalesce(support_bloque(association_id,%L),false))', t, t);
    execute format('drop policy if exists support_ro_upd on public.%I', t);
    execute format('create policy support_ro_upd on public.%I as restrictive for update using (not coalesce(support_bloque(association_id,%L),false))', t, t);
    execute format('drop policy if exists support_ro_del on public.%I', t);
    execute format('create policy support_ro_del on public.%I as restrictive for delete using (not coalesce(support_bloque(association_id,%L),false))', t, t);
  end loop;
  foreach t in array array['odj_propositions','cartes_soutien','cartes_mots'] loop
    execute format('drop trigger if exists zz_sans_balises on public.%I', t);
    execute format('create trigger zz_sans_balises before insert or update on public.%I for each row execute function nk_sans_balises()', t);
  end loop;
end $$;
