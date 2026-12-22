-- Sauvegarde hors Supabase (22/12/2026) : le 1er de chaque mois, chaque association reçoit par e-mail
-- son export Excel complet (fonction Netlify sauvegarde-mensuelle). Active d'office (choix de Dany),
-- désactivable par l'association dans Configuration → Outils.

alter table public.associations add column if not exists sauvegarde_mensuelle boolean not null default true;
comment on column public.associations.sauvegarde_mensuelle is 'Envoi mensuel de l''export Excel complet au président et au trésorier (true par défaut)';

-- Destinataires : président et trésorier du bureau (e-mail de leur fiche) ; pour un rôle vide,
-- le délégué actif de ce rôle ; si personne, les administrateurs du compte (hors accès support).
create or replace function public.sauvegarde_destinataires(p_assoc uuid)
returns table(email text, role text) language sql stable security definer set search_path = public as $$
  with b as (select president_id, tresorier_id from bureau where association_id = p_assoc limit 1),
  roles as (
    select 'president'::text r, (select president_id from b) mid
    union all select 'tresorier', (select tresorier_id from b)
  ),
  deleg as (
    select d.role_delegue r, d.membre_id mid from delegations_bureau d
    where d.association_id = p_assoc and d.role_delegue in ('president','tresorier')
      and d.date_debut <= current_date and (d.date_fin is null or d.date_fin >= current_date)
  ),
  choix as (
    select r, mid from roles where mid is not null
    union select d.r, d.mid from deleg d where not exists (select 1 from roles x where x.r = d.r and x.mid is not null)
  ),
  mails as (
    select distinct on (lower(btrim(m.email))) lower(btrim(m.email)) email, c.r role
    from choix c join membres m on m.id = c.mid and m.association_id = p_assoc
    where coalesce(btrim(m.email),'') <> ''
  )
  select email, role from mails
  union all
  select distinct lower(btrim(u.email)), 'admin' from utilisateurs u
   where not exists (select 1 from mails)
     and u.association_id = p_assoc and u.role = 'admin' and u.support_jusqu_a is null
     and u.auth_user_id is not null and coalesce(btrim(u.email),'') <> ''
     and lower(u.email) <> 'superadmin@mboa.app';
$$;
revoke all on function public.sauvegarde_destinataires(uuid) from public, anon, authenticated;
grant execute on function public.sauvegarde_destinataires(uuid) to service_role;

notify pgrst, 'reload schema';
