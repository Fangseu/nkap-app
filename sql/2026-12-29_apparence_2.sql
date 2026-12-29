-- Apparence, 2e lot (29/12/2026, 69-visuels.js) : cartes « vert » (vert et or,
-- avec personnages) et « aquarelle » ; scène du tour « sac » (sac doré, version
-- sans euro pour les associations dans une autre devise).
alter table public.associations drop constraint if exists associations_apparence_ok;
alter table public.associations add constraint associations_apparence_ok check (
  apparence is null or (
    jsonb_typeof(apparence) = 'object'
    and pg_column_size(apparence) < 400
    and coalesce(apparence->>'banniere','') ~ '^([bm]_[a-z0-9]{2,15})?$'
    and coalesce(apparence->>'tour','') in ('','papier','3d','photo','cercle','sac')
    and coalesce(apparence->>'cartes','') in ('','dessin','papier','luxe','vert','aquarelle')
  )
);
