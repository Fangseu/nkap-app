-- Apparence choisie par l'association (29/12/2026, 69-visuels.js) :
-- bannière de l'espace membre, style de la scène « C'est ton tour » (tontine),
-- style des cartes de soutien. NULL = valeurs par défaut de l'application.
-- Exemple : {"banniere":"m_degrade","tour":"papier","cartes":"luxe"}
alter table public.associations add column if not exists apparence jsonb;

alter table public.associations drop constraint if exists associations_apparence_ok;
alter table public.associations add constraint associations_apparence_ok check (
  apparence is null or (
    jsonb_typeof(apparence) = 'object'
    and pg_column_size(apparence) < 400
    and coalesce(apparence->>'banniere','') ~ '^([bm]_[a-z0-9]{2,15})?$'
    and coalesce(apparence->>'tour','') in ('','papier','3d','photo','cercle')
    and coalesce(apparence->>'cartes','') in ('','dessin','papier','luxe')
  )
);

comment on column public.associations.apparence is
  'Apparence (69-visuels.js) : {banniere, tour, cartes}. NULL = défauts.';
