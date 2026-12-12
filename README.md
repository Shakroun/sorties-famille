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

## Connexion : « Se connecter avec Google »

L'application n'envoie **aucun e-mail**. Réglages nécessaires :
1. **Google Cloud Console** : créer un identifiant OAuth « Application Web » avec l'URI de redirection `https://<projet>.supabase.co/auth/v1/callback`.
2. **Supabase → Authentication → Sign In / Providers → Google** : activer, coller l'ID client et le code secret.
3. **Supabase → Authentication → URL Configuration** : *Site URL* = `https://shakroun.github.io/sorties-famille/`, et ajouter `https://shakroun.github.io/sorties-famille/compte` dans *Redirect URLs*.
4. **SQL Editor** : exécuter dans l'ordre les fichiers de `supabase/migrations/`.

La sélection du jeudi est envoyée **uniquement en notification**. Une fois connecté, on reste connecté sur l'appareil.

## Prochaines étapes envisagées

- **Nom de domaine** (ex. `sortiesenfamille.fr`, ~7-15 €/an) : adresse du site plus courte, et si besoin un jour d'envoyer des e-mails, depuis `noreply@…`.
- **Connexion par code e-mail en secours** si « Se connecter avec Google » pose problème sur iPhone (application installée).
- **Play Store** : compte développeur (25 $), vérification d'identité, test fermé avec 12 testeurs pendant 14 jours.

## Limites connues (phase de test privée)

- Les signalements ne sont pas protégés contre les abus : n'importe qui peut masquer un événement avec 3 signalements. Acceptable entre proches ; à durcir (limite par IP ou validation par le porteur) avant toute ouverture au public.
