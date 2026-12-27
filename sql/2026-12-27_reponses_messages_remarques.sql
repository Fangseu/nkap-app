-- 27/12/2026
-- 1) Discussion : répondre à un message (comme WhatsApp).
--    messages.reponse_a = message cité ; effacer l'original garde la réponse (set null).
-- 2) Présence aux réunions : remarque facultative (« j'arriverai en retard »…).

alter table public.messages
  add column if not exists reponse_a uuid references public.messages(id) on delete set null;
create index if not exists messages_reponse_a_idx on public.messages(reponse_a) where reponse_a is not null;

-- La réponse doit citer un message de la MÊME association.
create or replace function public.messages_avant_insert()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_id uuid; v_nom text; b record;
begin
  new.auth_user_id := auth.uid();
  new.created_at := now();
  new.contenu := btrim(new.contenu);
  if new.reponse_a is not null and not exists (
       select 1 from messages o where o.id = new.reponse_a and o.association_id = new.association_id) then
    new.reponse_a := null;
  end if;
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
  return new;
end $function$;

alter table public.reunion_reponses
  add column if not exists remarque text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'reunion_reponses_remarque_longueur') then
    alter table public.reunion_reponses
      add constraint reunion_reponses_remarque_longueur check (remarque is null or char_length(remarque) <= 120);
  end if;
end $$;
