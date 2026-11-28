# Application « Sorties en famille » : document de conception

Date : 28/11/2026 · Statut : validé le 28/11/2026. Forfait du porteur : Pro (pas de crédits API inclus), donc la phase 1 se fait entièrement sans IA dans la collecte.

## 1. Intention et raison d'être

Les applications et moteurs de recherche proposent toujours les mêmes sorties classiques : parcs, musées, cinéma. Tout le monde connaît déjà ces lieux et n'a pas besoin d'une application pour y penser. En revanche, les **programmes temporaires organisés localement** passent inaperçus parce que l'information est éparpillée (sites de mairies, Facebook, bulletins municipaux). Ce sont par exemple un atelier en médiathèque, une animation de mairie un samedi précis, une fête de quartier ou un spectacle pour enfants d'un jour.

L'application montre aux **familles avec enfants** ces programmes temporaires près de chez elles, filtrés selon leurs préférences, sans qu'elles aient à chercher.

**Règle d'or :** une suggestion n'a de valeur que si elle a une date précise et que la famille n'y aurait pas pensé seule.

**Pourquoi maintenant :** le porteur du projet a déjà construit un agent personnel qui fait une partie de ce travail pour lui seul (voir § 4). L'objectif est d'en faire un produit grand public qui génère un revenu, petit au départ puis croissant.

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Couvrir **toute la France** dès le lancement.
- Proposer en priorité des **événements datés et temporaires**, surtout ceux organisés par les **mairies** et les structures municipales (médiathèques, centres culturels, maisons de quartier).
- Permettre à chaque utilisateur de régler ses préférences une fois, puis recevoir une sélection adaptée.
- **Phase 1 (test) :** une application web installable (PWA), sans publicité, pour valider l'idée.
- **Phase 2 :** publier le **même code** sur l'App Store et Google Play, avec des bannières publicitaires (AdMob).
- Concevoir l'architecture pour qu'elle puisse s'étendre plus tard à d'autres pays et à d'autres profils (couples, amis), sans tout réécrire.

**Non-objectifs (pas dans la première version)**
- Profils autres que « famille avec enfants ».
- Pays autres que la France.
- Espace où les mairies publient elles-mêmes leurs événements (prévu pour une version suivante).
- Mise en avant payante d'organisateurs privés (piste de revenu pour plus tard).
- Réservation ou billetterie dans l'application : on renvoie vers la source.
- Suivi de la position en continu, en arrière-plan.

**Anti-objectifs (ce qui serait un échec, même si l'application fonctionne)**
- Proposer surtout des lieux permanents (parcs, musées en visite libre) : c'est exactement ce qu'on veut éviter.
- Proposer des événements passés, sans date, inventés ou mal localisés : la confiance disparaît dès les premières erreurs.
- Proposer des activités qui ne conviennent pas à l'âge des enfants indiqué.
- Une publicité envahissante qui gâche l'expérience.

## 3. Contraintes

- **Personnes :** le porteur du projet n'est pas développeur. Le code est écrit par Claude, et le porteur l'exécute en suivant des étapes. Les choix techniques doivent rester simples à déployer et à maintenir.
- **Budget phase 1 : 0 € par mois** (décision du porteur). Uniquement des services en offre gratuite. Un abonnement Claude (claude.ai) ne donne pas accès à l'API Claude, facturée à part ; seuls les forfaits Max et Team incluent des crédits API mensuels. Donc : **pas d'IA payante dans la collecte automatique en phase 1**, sauf si le porteur dispose de crédits API inclus dans son forfait (voir § 6.3).
- **RGPD :** l'application traite des données personnelles (position, âge des enfants, e-mail). Il faut un consentement explicite pour la position, une politique de confidentialité, la possibilité de supprimer son compte, et le minimum de données conservées. On stocke l'**âge** des enfants (ou leur année de naissance), jamais leur nom.
- **Langue :** interface en français. Le code et la structure des données sont prêts pour d'autres langues.
- **Sécurité :** aucune clé API ne doit être placée dans le dépôt Git, ni dans le code envoyé au navigateur ou au téléphone. Voir aussi le § 4 sur les clés de l'ancien agent.

## 4. L'existant : l'agent personnel

Dépôt : `github.com/Shakroun/agent-activites-famille` (Python). Fonctionnement actuel :
- Il récupère la position GPS depuis le téléphone (avec une détection par IP en secours) et en déduit le pays.
- Il fait une recherche web via **Tavily**, en français ou en arabe selon le pays, avec des sites locaux supplémentaires pour la Tunisie.
- Une IA analyse les résultats et extrait des activités au format `Nom | Type | Date | Lieu + distance | Prix/personne | Description`.
- Filtres : 15 € maximum par personne, rayon de 30 km en France et de 150 km en Tunisie.
- Il produit un fichier Excel avec des liens cliquables, envoyé par e-mail via **SendGrid**.
- Il tourne sur **GitHub Actions** le lundi et le jeudi.

Ce qu'on réutilise : le principe de collecte planifiée, la recherche web avec Tavily en complément, le tri par l'IA et l'envoi d'e-mails par SendGrid. Ce qu'on abandonne : le fichier Excel, la configuration écrite dans le code et l'utilisateur unique.

⚠️ **À faire avant de commencer :** un fichier `.env` a été envoyé une fois sur GitHub (commit `c6f62de`). Il faut régénérer toutes les clés concernées (Tavily, IA, SendGrid) et ne plus jamais utiliser les anciennes.

## 5. Approches envisagées

| | Approche | Avantages | Inconvénients |
|---|---|---|---|
| A | Collecte en Python, base Supabase, application React Native avec Expo publiée directement sur les stores | Contrôle total, coût faible, peut grandir, réutilise l'agent | Plus long avant un premier test, frais des stores dès le départ |
| B | Outil sans code (FlutterFlow, par exemple) avec la collecte en Python | Premiers écrans rapides, modifiables sans coder | Abonnement mensuel, limites rapides, difficile d'en sortir |
| C | Site web installable (PWA) seul, puis une application séparée | Test rapide et peu cher | Notifications limitées sur iPhone, pas d'AdMob, et l'application serait à refaire |

**Choix retenu : un mélange de C puis A.** On construit une seule fois avec **Expo** (React Native), qui produit à la fois un site web installable et les applications iOS et Android. La phase 1 sort uniquement la version web, pour tester. La phase 2 publie le même code sur les stores et ajoute AdMob. La collecte, la base de données et les comptes sont communs aux deux phases, donc rien n'est jeté. B est écarté à cause de la dépendance à l'outil et de son coût. Un C « pur » est écarté parce qu'il faudrait réécrire l'application pour la phase 2.

## 6. Ce qui est décidé

### 6.1 Architecture d'ensemble

```
[Sources] → [Collecteur Python planifié] → [Base Supabase/PostgreSQL + PostGIS] → [App Expo : web (phase 1), iOS/Android (phase 2)]
                       ↓
                [IA : tri/enrichissement]          [Envoi hebdo : notification + e-mail de secours]
```

### 6.2 Sources d'événements (toute la France)
**Phase 1 (0 €) : sources 1 et 2 uniquement.** La source 3 est activée plus tard, quand un budget existera, et seulement autour des communes où il y a des utilisateurs (mon choix, à cause du coût).

1. **OpenAgenda** (API v2) : agendas de mairies, médiathèques et lieux culturels. C'est la source prioritaire, car c'est là que publient beaucoup de mairies.
2. **DATAtourisme** (API ou export quotidien des « fêtes et manifestations ») : données des offices de tourisme, départements et régions.
3. **Sites des mairies**, en complément : recherche web (Tavily) et lecture par l'IA, comme le fait l'agent actuel, pour les mairies qui ne publient ni sur OpenAgenda ni sur DATAtourisme.

L'architecture des sources est **modulaire** : chaque source est un connecteur indépendant, et on doit pouvoir en ajouter un (une source d'un autre pays, par exemple) sans toucher au reste.

### 6.3 Traitement de chaque événement
- **Normalisation** dans un format commun : titre, description, dates et horaires de début et de fin, adresse, coordonnées GPS, commune, prix (gratuit, montant, ou inconnu), âge conseillé, catégorie, organisateur, lien vers la source, image si elle existe.
- **Filtres automatiques :** on écarte les événements sans date précise, passés, ou qui correspondent à un lieu permanent plutôt qu'à un événement. On écarte aussi ce qui n'est pas adapté aux enfants.
- **Phase 1, sans IA payante :** classement par règles et mots-clés à partir des champs fournis par les sources (catégories, mots-clés, âge, tarifs). Par exemple, « atelier », « enfant », « jeune public », « conte » ou « dès 4 ans » font remonter un événement, tandis que « visite libre », « exposition permanente » ou « horaires d'ouverture » le font écarter. Si le porteur dispose de crédits API inclus dans un forfait Max ou Team, on ajoute l'IA en enrichissement, en traitant chaque événement une seule fois.
- **IA (quand elle est disponible) :** elle classe l'événement (atelier, spectacle, fête, sport, nature, culture…), estime l'âge conseillé s'il n'est pas indiqué, et indique s'il est organisé par une mairie ou une structure municipale (pour le mettre en avant).
- **Doublons :** le même événement venant de deux sources est fusionné.
- **Prix ou âge inconnus :** l'événement est affiché avec la mention « non précisé », plus bas dans la liste (mon choix). Avec plusieurs enfants, il suffit que l'événement convienne à l'un d'eux (mon choix).
- **Contenu repris :** on stocke un résumé court et le lien vers la source. Les images ne sont reprises que si la licence de la source le permet (mon choix).
- **Mise en avant :** les événements municipaux et gratuits ou peu chers remontent en priorité.

### 6.4 Préférences utilisateur
- Âge de chaque enfant (année de naissance).
- Budget maximum par personne : 15 € par défaut, comme dans l'agent actuel.
- Distance maximale : 30 km par défaut.
- Types d'activités souhaités.
- Jours disponibles (week-end, mercredi, vacances scolaires…).
- Point de recherche : la **position actuelle** au moment de l'ouverture, ou une **adresse enregistrée** (domicile). Pas de suivi en arrière-plan.

### 6.5 Expérience utilisateur
- **Accueil :** « Ce week-end près de chez vous », une liste d'événements filtrée par les préférences. On peut aussi voir les jours suivants.
- **Fiche événement :** date et horaires, lieu (avec un lien vers la carte), prix, âge conseillé, organisateur, description, lien vers la source.
- **Bouton « Signaler »** sur chaque fiche (erreur, événement annulé, pas pour les enfants). Un événement signalé 3 fois est masqué automatiquement, et le porteur reçoit un récapitulatif des signalements par e-mail. Pas d'écran d'administration en phase 1 (mon choix).
- **Envoi hebdomadaire :** il utilise l'**adresse enregistrée**, stockée au niveau de la commune (centre de la commune), pas de l'adresse exacte (mon choix, pour le RGPD). Chaque **jeudi**, la sélection du week-end. En phase 1, par notification web quand le navigateur le permet, sinon par e-mail (SendGrid). En phase 2, par notification mobile.
- **Plan de secours :** si aucun événement ne correspond près de l'utilisateur, on peut afficher quelques lieux, clairement présentés comme une alternative, jamais mélangés aux événements.
- **Sans compte :** on peut consulter les événements autour de sa position du moment, avec des préférences gardées sur l'appareil (mon choix).
- **Compte :** création de compte simple (e-mail), nécessaire seulement pour recevoir l'envoi hebdomadaire et retrouver ses préférences sur un autre appareil.

### 6.6 Revenus
- Phase 1 : aucune publicité.
- Phase 2 : bannières **AdMob**, discrètes, jamais au milieu d'une fiche événement.

### 6.7 Fréquence de collecte
Plusieurs fois par semaine, au minimum avant l'envoi du jeudi et au milieu de la semaine. C'est sur le modèle de l'agent, qui tournait le lundi et le jeudi.

### 6.8 Phase de test
- **Testeurs :** le porteur et son entourage proche. Les retours se font de vive voix ; pas de formulaire dans l'application.
- **Signaux de réussite :** des familles qui reviennent chaque semaine, et des sorties réellement faites.
- **Mesure (mon choix) :** des compteurs simples côté serveur, sans cookie publicitaire ni outil de suivi tiers : visites hebdomadaires par compte, ouvertures de l'envoi du jeudi, clics vers la source. Un bouton « J'y suis allé » sur la fiche mesure les sorties réellement faites.
- **Éditeur et responsable des données :** décision reportée par le porteur. Pour le test privé, la politique de confidentialité nomme le porteur à titre personnel ; à revoir avant toute ouverture au public et avant la phase 2.

## 7. Laissé au constructeur

- L'hébergement exact du collecteur (GitHub Actions, comme aujourd'hui, ou une fonction planifiée chez Supabase), en restant dans les offres gratuites si possible.
- Le modèle d'IA utilisé et la façon de limiter son coût (traiter un événement une seule fois, ne pas retraiter ce qui n'a pas changé…).
- Le schéma détaillé de la base et la méthode de détection des doublons.
- Le design visuel, dans l'esprit simple et familial de la maquette ci-dessous.
- Le choix de la méthode de connexion (lien magique par e-mail, ou mot de passe).

Maquette indicative de l'accueil :
```
┌──────────────────────────────┐
│ Ce week-end près de chez vous │
│ 📍 Sartrouville · 30 km       │
├──────────────────────────────┤
│ 🎨 Atelier peinture 4-8 ans    │
│ Sam. 6 déc · Médiathèque ·    │
│ Gratuit                       │
├──────────────────────────────┤
│ 🎄 Marché de Noël + contes     │
│ Dim. 7 déc · Mairie de Houilles│
└──────────────────────────────┘
```
