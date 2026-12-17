-- ════════════════════════════════════════════════════════════════
-- Kit de démarrage (2026-12-17)
--  1) soldes_ouverture : solde de départ de la caisse principale et du
--     fond cotisations (une ligne par caisse, datée). Les caisses perso.
--     reçoivent leur solde de départ comme une opération « entree »
--     (source 'ouverture') dans caisse_operations : rien à changer ici.
--  2) importer_membres(p_assoc, p_membres) : import en masse des fiches
--     membres + fond d'adhésion de départ, en une seule transaction.
-- ════════════════════════════════════════════════════════════════
begin;

create table if not exists public.soldes_ouverture (
  id uuid primary key default gen_random_uuid(),
  association_id uuid not null references public.associations(id) on delete cascade,
  caisse text not null check (caisse in ('principale','cotisations')),
  montant numeric not null check (montant >= 0),
  date_solde date not null default current_date,
  note text,
  cree_par uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (association_id, caisse)
);

alter table public.soldes_ouverture enable row level security;

drop policy if exists soldes_ouverture_select on public.soldes_ouverture;
create policy soldes_ouverture_select on public.soldes_ouverture for select
  using (is_member_of(association_id) or coalesce(auth.email(),'') = 'superadmin@mboa.app');
drop policy if exists soldes_ouverture_write on public.soldes_ouverture;
create policy soldes_ouverture_write on public.soldes_ouverture for all
  using (is_admin_of(association_id) or coalesce(auth.email(),'') = 'superadmin@mboa.app')
  with check (is_admin_of(association_id) or coalesce(auth.email(),'') = 'superadmin@mboa.app');
drop policy if exists sec_secretaire_ins on public.soldes_ouverture;
create policy sec_secretaire_ins on public.soldes_ouverture as restrictive for insert to authenticated
  with check (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists sec_secretaire_upd on public.soldes_ouverture;
create policy sec_secretaire_upd on public.soldes_ouverture as restrictive for update to authenticated
  using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists sec_secretaire_del on public.soldes_ouverture;
create policy sec_secretaire_del on public.soldes_ouverture as restrictive for delete to authenticated
  using (not coalesce(est_secretaire_de(association_id), false));
drop policy if exists commissaire_ro_ins on public.soldes_ouverture;
create policy commissaire_ro_ins on public.soldes_ouverture as restrictive for insert to authenticated
  with check (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_upd on public.soldes_ouverture;
create policy commissaire_ro_upd on public.soldes_ouverture as restrictive for update to authenticated
  using (not coalesce(est_commissaire_de(association_id), false));
drop policy if exists commissaire_ro_del on public.soldes_ouverture;
create policy commissaire_ro_del on public.soldes_ouverture as restrictive for delete to authenticated
  using (not coalesce(est_commissaire_de(association_id), false));

drop trigger if exists audit_soldes_ouverture on public.soldes_ouverture;
create trigger audit_soldes_ouverture after insert or update or delete on public.soldes_ouverture
  for each row execute function audit_trigger();

-- ── Import en masse des membres
-- p_membres : tableau JSON [{ligne, prenom, nom, email, tel, date_adhesion (AAAA-MM-JJ), fonds}]
-- Ignore (sans erreur) les lignes incomplètes, les emails invalides et les doublons
-- (même email, ou mêmes prénom + nom, déjà dans l'association ou plus haut dans le fichier).
create or replace function public.importer_membres(p_assoc uuid, p_membres jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_sa boolean := coalesce(auth.email(),'') = 'superadmin@mboa.app';
  r jsonb;
  v_id uuid;
  v_prenom text; v_nom text; v_email text; v_tel text; v_date date; v_fonds numeric;
  v_crees int := 0;
  v_fonds_total numeric := 0;
  v_ign jsonb := '[]'::jsonb;
begin
  if not (is_admin_of(p_assoc) or v_sa) or coalesce(est_commissaire_de(p_assoc), false) then
    raise exception 'Seul le bureau de l''association peut importer des membres.' using errcode = '42501';
  end if;
  if p_membres is null or jsonb_typeof(p_membres) <> 'array' or jsonb_array_length(p_membres) = 0 then
    raise exception 'Aucun membre à importer.';
  end if;
  if jsonb_array_length(p_membres) > 500 then
    raise exception 'Import limité à 500 membres à la fois.';
  end if;
  if coalesce(est_secretaire_de(p_assoc), false) and exists (
       select 1 from jsonb_array_elements(p_membres) e
       where coalesce(nullif(e->>'fonds','')::numeric, 0) <> 0) then
    raise exception 'Le fond d''adhésion de départ est réservé au président ou au trésorier.' using errcode = '42501';
  end if;

  for r in select value from jsonb_array_elements(p_membres) loop
    v_prenom := nullif(trim(r->>'prenom'), '');
    v_nom := nullif(trim(r->>'nom'), '');
    v_email := nullif(lower(regexp_replace(coalesce(r->>'email',''), '\s', '', 'g')), '');
    v_tel := nullif(trim(r->>'tel'), '');
    if v_prenom is null or v_nom is null then
      v_ign := v_ign || jsonb_build_object('ligne', r->'ligne', 'nom', concat_ws(' ', v_prenom, v_nom), 'raison', 'prénom ou nom manquant');
      continue;
    end if;
    if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then
      v_ign := v_ign || jsonb_build_object('ligne', r->'ligne', 'nom', v_prenom||' '||v_nom, 'raison', 'email invalide');
      continue;
    end if;
    begin
      v_date := nullif(r->>'date_adhesion', '')::date;
      v_fonds := coalesce(nullif(r->>'fonds', '')::numeric, 0);
    exception when others then
      v_ign := v_ign || jsonb_build_object('ligne', r->'ligne', 'nom', v_prenom||' '||v_nom, 'raison', 'date ou montant illisible');
      continue;
    end;
    if v_fonds < 0 then
      v_ign := v_ign || jsonb_build_object('ligne', r->'ligne', 'nom', v_prenom||' '||v_nom, 'raison', 'fond d''adhésion négatif');
      continue;
    end if;
    if exists (select 1 from membres m where m.association_id = p_assoc and (
         (v_email is not null and lower(m.email) = v_email)
         or (lower(trim(m.prenom)) = lower(v_prenom) and lower(trim(m.nom)) = lower(v_nom)))) then
      v_ign := v_ign || jsonb_build_object('ligne', r->'ligne', 'nom', v_prenom||' '||v_nom, 'raison', 'déjà présent');
      continue;
    end if;

    insert into membres (association_id, prenom, nom, email, tel, date_adhesion, statut)
      values (p_assoc, v_prenom, v_nom, v_email, v_tel, v_date, 'actif')
      returning id into v_id;
    insert into fonds_adhesion (association_id, membre_id, solde)
      values (p_assoc, v_id, round(v_fonds, 2))
      on conflict (association_id, membre_id) do update set solde = excluded.solde, updated_at = now();
    v_crees := v_crees + 1;
    v_fonds_total := v_fonds_total + round(v_fonds, 2);
  end loop;

  return jsonb_build_object('crees', v_crees, 'fonds_total', v_fonds_total, 'ignores', v_ign);
end;
$$;

revoke all on function public.importer_membres(uuid, jsonb) from public, anon;
grant execute on function public.importer_membres(uuid, jsonb) to authenticated;

commit;
