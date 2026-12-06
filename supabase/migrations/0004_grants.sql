-- Les projets Supabase récents ne donnent plus automatiquement les droits sur les nouvelles tables
-- au rôle service (utilisé par la collecte et l'envoi du jeudi). On les accorde explicitement.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
