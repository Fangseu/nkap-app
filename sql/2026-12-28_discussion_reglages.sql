-- 28/12/2026 — Discussion, étape 1 : réglages par association, réactions, @mention, wizz.
-- associations.regle_discussion (NULL = réglages par défaut, choix A de Dany) :
--   {actif:true, reponses:true, reactions:true, mentions:true, wizz:'non'|'bureau'|'tous' (défaut 'non')}

alter table public.associations add column if not exists regle_discussion jsonb;

-- Lecture d'un réglage avec sa valeur par défaut
create or replace function public.nk_disc(p_assoc uuid, p_cle text)
returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select a.regle_discussion->>p_cle from associations a where a.id = p_assoc),
    case p_cle when 'wizz' then 'non' else 'true' end)
$$;
revoke all on function public.nk_disc(uuid,text) from public, anon;
grant execute on function public.nk_disc(uuid,text) to authenticated, service_role;

-- Messages : genre (message | wizz) et cibles (membres mentionnés, ou membres « wizzés »)
alter table public.messages add column if not exists genre text not null default 'message';
alter table public.messages add column if not exists cibles uuid[];
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'messages_genre_check') then
    alter table public.messages add constraint messages_genre_check check (genre in ('message','wizz'));
  end if;
end $$;
create index if not exists messages_wizz_idx on public.messages(association_id, auth_user_id, created_at) where genre = 'wizz';

-- Chacun peut refuser de recevoir des wizz (par association)
alter table public.utilisateurs add column if not exists wizz_refuse boolean not null default false;
create or replace function public.regler_wizz(p_assoc uuid, p_refuse boolean)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  update utilisateurs set wizz_refuse = coalesce(p_refuse,false)
   where auth_user_id = auth.uid() and association_id = p_assoc;
  return found;
end $$;
revoke all on function public.regler_wizz(uuid,boolean) from public, anon;
grant execute on function public.regler_wizz(uuid,boolean) to authenticated;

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

  -- Réponse : message de la même association, et seulement si l'association l'a gardée
  if new.reponse_a is not null and (public.nk_disc(new.association_id,'reponses') = 'false' or not exists (
       select 1 from messages o where o.id = new.reponse_a and o.association_id = new.association_id)) then
    new.reponse_a := null;
  end if;
  -- Cibles : uniquement des membres actifs de cette association, sans doublon
  if new.cibles is not null then
    select array_agg(distinct m.id) into new.cibles from membres m
     where m.association_id = new.association_id and m.id = any(new.cibles) and coalesce(m.statut,'actif') = 'actif';
  end if;

  if new.genre = 'message' then
    new.contenu := btrim(new.contenu);
    if public.nk_disc(new.association_id,'mentions') = 'false' then new.cibles := null; end if;
  else
    -- Wizz
    v_wizz := public.nk_disc(new.association_id,'wizz');
    v_bureau := coalesce(is_admin_of(new.association_id),false) or coalesce(est_bureau_de(new.association_id),false);
    if v_wizz = 'non' or (v_wizz = 'bureau' and not v_bureau) then
      raise exception 'Le wizz n''est pas activé pour vous dans cette association.' using errcode = 'P0001';
    end if;
    -- jamais à soi-même, jamais à quelqu'un qui refuse les wizz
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
    new.reponse_a := null;
  end if;
  return new;
end $function$;

-- Réactions
create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  auth_user_id uuid not null default auth.uid(),
  emoji text not null check (emoji in ('👍','🙏','👏','❤️','😂')),
  created_at timestamptz not null default now(),
  unique (message_id, auth_user_id, emoji)
);
create index if not exists message_reactions_assoc_idx on public.message_reactions(association_id, created_at);
alter table public.message_reactions enable row level security;
alter table public.message_reactions replica identity full;

drop policy if exists message_reactions_lire on public.message_reactions;
create policy message_reactions_lire on public.message_reactions for select
  using (coalesce(is_member_of(association_id),false));
drop policy if exists message_reactions_ajouter on public.message_reactions;
create policy message_reactions_ajouter on public.message_reactions for insert
  with check (auth_user_id = auth.uid() and coalesce(is_member_of(association_id),false)
    and public.nk_disc(association_id,'reactions') <> 'false'
    and exists (select 1 from public.messages m where m.id = message_id and m.association_id = message_reactions.association_id));
drop policy if exists message_reactions_retirer on public.message_reactions;
create policy message_reactions_retirer on public.message_reactions for delete
  using (auth_user_id = auth.uid());
-- Accès support : lecture seule (comme messages)
drop policy if exists support_ro_ins on public.message_reactions;
create policy support_ro_ins on public.message_reactions as restrictive for insert
  with check (not coalesce(support_bloque(association_id,'message_reactions'),false));
drop policy if exists support_ro_upd on public.message_reactions;
create policy support_ro_upd on public.message_reactions as restrictive for update
  using (not coalesce(support_bloque(association_id,'message_reactions'),false));
drop policy if exists support_ro_del on public.message_reactions;
create policy support_ro_del on public.message_reactions as restrictive for delete
  using (not coalesce(support_bloque(association_id,'message_reactions'),false));

grant select, insert, delete on public.message_reactions to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'message_reactions') then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end $$;
