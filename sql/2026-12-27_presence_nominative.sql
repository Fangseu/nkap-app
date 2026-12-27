-- Réunions : les membres voient-ils QUI vient ? (27/12/2026)
-- false (défaut) : le portail membre ne montre que les totaux « X viennent · Y excusés ».
-- true : il montre aussi les noms (viennent / excusés / pas encore répondu). L'hôte voit toujours les noms.
-- La lecture de reunion_reponses par les membres de l'association était déjà permise (policy reunion_reponses_select) :
-- ce réglage ne change que l'affichage.
alter table public.associations add column if not exists presence_nominative boolean not null default false;
comment on column public.associations.presence_nominative is 'Portail membre : afficher les noms des réponses de présence (sinon totaux seulement ; l''hôte voit toujours les noms)';
notify pgrst, 'reload schema';
