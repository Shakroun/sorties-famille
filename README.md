# Sorties en famille

Application qui propose aux familles les événements temporaires et locaux (ateliers de mairie, animations en médiathèque, fêtes…) près de chez elles.

- `collector/` : collecte automatique (OpenAgenda, DATAtourisme), lundi et mercredi.
- `notifier/` : sélection envoyée le jeudi.
- `supabase/` : base de données.
- `app/` : application (web installable en phase 1, iOS/Android en phase 2).

Conception : `docs/superpowers/specs/` · Plan : `docs/superpowers/plans/`.
Les secrets ne vont jamais dans le dépôt : voir `.env.example`.
