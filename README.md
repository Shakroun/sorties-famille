# Sorties en famille

Application qui propose aux familles les événements temporaires et locaux (ateliers de mairie, animations en médiathèque, fêtes…) près de chez elles.

- `collector/` : collecte automatique (OpenAgenda, DATAtourisme), lundi et mercredi.
- `notifier/` : sélection envoyée le jeudi.
- `supabase/` : base de données.
- `app/` : application (web installable en phase 1, iOS/Android en phase 2).

Conception : `docs/superpowers/specs/` · Plan : `docs/superpowers/plans/`.
Les secrets ne vont jamais dans le dépôt : voir `.env.example`.

## Installer l'application sur son téléphone (phase de test)

1. Ouvrez l'adresse du site (GitHub Pages) dans le navigateur du téléphone.
2. **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil ».
   **Android (Chrome)** : menu ⋮ → « Installer l'application » ou « Ajouter à l'écran d'accueil ».
3. L'icône « Sorties » apparaît comme une application.

## Secrets GitHub nécessaires

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `OPENAGENDA_KEY`, `DATATOURISME_CSV_URL`,
`SENDGRID_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL`, `CONTACT_EMAIL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `APP_URL`.
