# Étape 16.2 — Retrait de l’interface historique

## Préconditions et sauvegarde

Les rapports 16, 16.1, 15.4 et les preuves des corrections P1/P2 ont été revus. L’étape 16.1 a validé 74 tests Angular, 42 tests Maven avec Chromium et neuf scénarios MySQL 8.4. Les quatre rôles et les deux modes locaux avaient été contrôlés. La liste des retards paginée ainsi que les trois indicateurs kilométriques sont effectivement présents dans Angular et consomment les contrats existants. Le fichier de travail de l’étape 16.1 était encore local et a été conservé.

Le badge de retard de la fiche repose encore sur un booléen historique plus permissif pour les échecs et retours. Ce défaut préexistant est distinct de la liste et du compteur opérationnels, dont la population a été vérifiée. La présente étape préserve ce contrat conformément à l’interdiction de modifier les règles métier.

L’état Git, le diff et les fichiers non suivis ont été sauvegardés avant modification. L’archive se trouve à côté du checkout, dans le dossier indiqué par `/tmp/162-backup`. Elle contient `status`, `tracked.patch`, `untracked.tar` et `application-before.tar`. La copie applicative porte uniquement sur `pom.xml`, `src` et les documents explicitement concernés. Aucun fichier d’environnement réel, de base ou d’identifiants n’est nécessaire à la restauration. Aucun changement d’historique, commit, push ou déploiement.

## Inventaire et décisions

| Groupe | Décision |
| --- | --- |
| `src/main/resources/templates/` | Supprimer les douze templates et fragments, y compris la page d’erreur historique. Angular couvre les écrans métier et les pages d’erreur dans son routeur. |
| `src/main/resources/static/css/`, `static/js/` | Supprimer le CSS, les scripts, polices, icônes et copies vendues de Bootstrap et Chart.js propres aux vues historiques. Le build Angular produit et embarque ses ressources indépendamment. |
| `messages.properties` | Supprimer les libellés d’énumérations utilisés par les templates. Les libellés Angular restent dans leur module. |
| Vues MVC | Supprimer `CommandeWebController`, `DashboardController`, `IncidentWebController`, `LivreurWebController`, `LoginController` et `StatistiquesWebController`. Conserver Spring MVC et `AngularController`. Ajouter `AngularNavigationRedirects` pour les liens GET. |
| Dépendances et profils | Supprimer `spring-boot-starter-thymeleaf`, `thymeleaf-extras-springsecurity6`, les propriétés `spring.thymeleaf.cache` et les références exécutables au profil `legacy-ui`. Conserver Spring Web, Security, JPA, Validation, MySQL, H2 et les profils de packaging et de démonstration. |
| Backend métier | Conserver les contrats REST, contrôleurs REST, DTO, entités, repositories, mappers, services, transactions, calculs, exports et générateur. Les agrégats statistiques historiques restent utilisés par Angular. |
| Sécurité | Retirer le formulaire et le logout de la chaîne Web historique. Conserver le quota et son code 429 sur `/api/auth/login`, la chaîne API, BCrypt, CSRF, session et la matrice des quatre rôles. |
| Tests | Adapter les assertions de rendu historique aux redirections, au refus des anciens POST et à la confidentialité des réponses REST. Conserver tous les scénarios métier et de protection. |

## Routage et sécurité finale

Le profil Spring `angular-ui` active le routage du JAR. La racine redirige vers `/app/`, `/login` vers `/app/connexion`. Les liens GET historiques utiles vers le dashboard, les commandes, les livreurs, les incidents et les statistiques redirigent vers les chemins Angular. Les paramètres des liens historiques sont transmis. Seuls les paramètres reconnus par la vue Angular cible sont interprétés dans celle-ci. Les chemins connus peuvent être rechargés. Les chemins d’application inconnus utilisent l’écran Angular lors d’une navigation cliente et retournent HTTP 404 lorsqu’ils sont inconnus du serveur au chargement direct.

La chaîne web autorise la coque et les ressources Angular et conserve les restrictions GET historiques. Elle dirige une navigation protégée anonyme vers la connexion Angular. Les anciens points d’écriture n’ont ni contrôleur ni traitement d’authentification web. La chaîne API garde sa politique de refus par défaut et les erreurs JSON pour les chemins inconnus, selon l’état de session. Elle ne transfère aucune erreur REST à l’index de la SPA. Le délai de session, la rotation à la connexion, les cookies, le logout, la limitation des tentatives, les rôles et les en-têtes restent en place.

## Adaptation des tests et procédure de restauration

`SessionSecurityTests` conserve les tests de quota, CSRF, autorisation, confidentialité et parité. L’ancien POST de connexion est désormais testé comme refusé, le 429 et son en-tête restent testés côté API. Les anciennes assertions de rendu de la fiche, de la liste et de l’accueil sont remplacées par des assertions sur la redirection et le contrat REST. Les statistiques temporelles restent testées via leur DTO et les vues Angular couvertes par Chromium. `LivraisonApplicationTests` vérifie le nouveau chemin de connexion des anciennes routes protégées et le forward SPA. Aucun scénario de métier n’a été retiré.

Extraire les archives dans un nouveau dossier et comparer avant restauration. Par exemple, si le cache temporaire de la session existe encore :

```sh
backup=$(cat /tmp/162-backup)
restore=$(mktemp -d)
tar -xf "$backup/application-before.tar" -C "$restore"
```

Récupérer seulement le fichier ou groupe voulu depuis ce dossier. Le patch et l’archive des fichiers non suivis permettent aussi de reconstituer la situation d’entrée sur un checkout séparé de `8792cd3`. Éviter d’écraser le checkout actif avec l’archive entière.

## Vérifications techniques et recette locale

La copie de travail isolée est issue des versions courantes des fichiers suivis et des sources Angular ajoutées à l’étape 16.1. Les chemins supprimés, les fichiers de configuration privée et les artefacts générés n’ont pas été recopiés. Le répertoire de recette comporte un espace. `npm ci` avec un cache accessible, `npm run typecheck`, `npm test` et `npm run build -- --configuration production --base-href /app/` réussissent. **74 tests Angular**, comme à l’étape 16.1. Le bundle initial est de 343,19 kB bruts.

Le Maven Wrapper a utilisé Java 21. Les neuf scénarios InnoDB ont réussi sur le catalogue dédié `livraison_test`. Le compte temporaire a été contrôlé par la garde intégrée avant test. L’analyse de dépendances Maven ne contient aucun artefact Thymeleaf. La liste du JAR confirme la présence de `BOOT-INF/classes/static/app/index.html` ainsi que l’absence des templates, des dossiers historiques de CSS/JS et des bibliothèques Thymeleaf.

Les premiers contrôles ont retrouvé deux particularités. La redirection Spring Security utilise un chemin relatif en MockMvc. Le test du quota, désormais indépendant de la fenêtre de l’heure réelle, utilise une horloge fixe en test. Sur le vrai JAR, la première navigation vers une URL inconnue a mis en évidence un HTTP 500 hérité du gestionnaire générique des exceptions Spring MVC. Un traitement ciblé de la ressource statique introuvable renvoie désormais HTTP 404, avec un test de non-forward.

Commandes de référence : `npm ci --cache /tmp/livraison-step16-npm-cache --fetch-retries=0`, `npm run typecheck`, `npm test`, `npm run build -- --configuration production --base-href /app/`, `./mvnw -v`, `./mvnw -o -B -Pangular verify` avec les suites Chromium activées, `mvn -o -B -Dtest=AssignmentConcurrencyTests surefire:test` avec `LIVRAISON_TEST_MYSQL=1` et les identifiants temporaires, `dependency:tree`, `jar tf` et `java -jar`. Les builds Maven hors ligne ont réutilisé le cache Maven de l’environnement.

## Exécution locale sur Ubuntu

Les commandes de développement et de compilation figurent dans le [README](README.md). Lancer Angular sur 4200 avec `npm start` et Spring sur 8083 avec `./mvnw spring-boot:run`. Le proxy versionné cible ces ports. Pour le JAR, conserver `--base-href /app/`, utiliser `./mvnw -Pangular clean package`, puis lancer `java -jar target/livraison-0.0.1-SNAPSHOT.jar --spring.profiles.active=angular-ui`. Les variables MySQL habituelles sont nécessaires. Le profil `demo` utilise exclusivement le catalogue local `livraison_demo` et la génération reste explicite. La recette Cloud a utilisé 4293 pour Spring afin d’éviter le port réservé à l’environnement et 4200 pour Angular avec un proxy temporaire.

La vérification réelle dans Chromium a réussi dans les huit combinaisons rôle et mode. Elle a couvert la connexion, les liens et détails de retard avec retour au filtre, les indicateurs kilométriques, les permissions de lecture et la confidentialité, une création de client synthétique avec jeton CSRF par rôle de gestion, le refus de la même opération pour OPERATOR et USER et la déconnexion avec invalidation. Le JAR seul servait l’UI compilée. Dans le mode séparé, le serveur Angular sur 4200 relayait les API au même backend isolé via le proxy temporaire. Le JAR a également répondu HTTP 404 pour un chemin Angular inconnu, et la racine, l’ancienne liste filtrée sur les retards et le refus du POST historique ont été vérifiés.

Pour une restauration complète du routage historique depuis la sauvegarde, écarter aussi le seul nouveau contrôleur `AngularNavigationRedirects.java` dans la copie de restauration avant démarrage, afin d’éviter des mappings en double. Le contrôle des références restantes distingue les rapports et le libellé descriptif d’un test d’arrondi des dépendances exécutables.

Le traitement des URL inconnues a modifié `GlobalExceptionHandler.java` uniquement pour préserver le statut HTTP des ressources manquantes. Les protections API, le cycle de session et les autres exceptions métier gardent leurs contrats.

## Manifeste des suppressions et adaptations

Les fichiers supprimés ci-dessous sont ceux de la surface historique, déjà présents dans l’archive de restauration.
- `src/main/java/com/example/livraison/controller/web/CommandeWebController.java`
- `src/main/java/com/example/livraison/controller/web/DashboardController.java`
- `src/main/java/com/example/livraison/controller/web/IncidentWebController.java`
- `src/main/java/com/example/livraison/controller/web/LivreurWebController.java`
- `src/main/java/com/example/livraison/controller/web/LoginController.java`
- `src/main/java/com/example/livraison/controller/web/StatistiquesWebController.java`
- `src/main/resources/messages.properties`
- `src/main/resources/static/css/style.css`
- `src/main/resources/static/css/vendor/bootstrap.min.css`
- `src/main/resources/static/css/vendor/fontawesome/all.min.css`
- `src/main/resources/static/css/vendor/fontawesome/webfonts/fa-regular-400.woff2`
- `src/main/resources/static/css/vendor/fontawesome/webfonts/fa-solid-900.woff2`
- `src/main/resources/static/css/vendor/fonts/plus-jakarta-sans-latin-wght-normal.woff2`
- `src/main/resources/static/css/vendor/fonts/plus-jakarta-sans.css`
- `src/main/resources/static/js/app.js`
- `src/main/resources/static/js/charts.js`
- `src/main/resources/static/js/vendor/bootstrap.bundle.min.js`
- `src/main/resources/static/js/vendor/chart.umd.min.js`
- `src/main/resources/templates/commandes/detail.html`
- `src/main/resources/templates/commandes/form.html`
- `src/main/resources/templates/commandes/list.html`
- `src/main/resources/templates/dashboard-limited.html`
- `src/main/resources/templates/dashboard.html`
- `src/main/resources/templates/error.html`
- `src/main/resources/templates/fragments.html`
- `src/main/resources/templates/incidents/list.html`
- `src/main/resources/templates/livreurs/form.html`
- `src/main/resources/templates/livreurs/list.html`
- `src/main/resources/templates/login.html`
- `src/main/resources/templates/statistiques.html`

Les principales adaptations portent sur `pom.xml`, `application.properties`, `application-production.properties`, `SecurityConfig.java`, `LoginAttemptFilter.java`, `AngularController.java`, `DemoDatabase.java`, `GlobalExceptionHandler.java` et les deux classes de test décrites plus haut. Le nouveau contrôleur de redirections est `AngularNavigationRedirects.java`. Les guides `README.md` et `docs/ARCHITECTURE.md` décrivent l’architecture finale. Les rapports précédents restent disponibles, avec le renvoi vers ce rapport dans `MIGRATION_STEP_16.md`.

## Bilan final et verdicts

Les 42 tests Maven ont été validés en deux passes sur le code final. La passe générale a réussi 41 tests et le scénario Chromium des commandes a expiré pendant le contrôle responsive. Le rejeu complet d’OrdersBrowserE2eTests a ensuite réussi en 87 secondes après avoir borné l’attente des frames Chromium dans `frontend/scripts/responsive.browser.mjs`. Toutes les assertions responsive ont été conservées. Le total reste identique à l’étape 16.1. Les 74 tests Angular et les neuf scénarios MySQL 8.4 isolés ont également réussi. Le JAR a été inspecté et testé dans les deux modes locaux avec les quatre rôles.

**MIGRATION TERMINÉE SOUS RÉSERVES.** Angular est l’unique interface utilisateur métier. La parité des retards et des indicateurs kilométriques, les permissions, les redirections et le packaging ont été vérifiés. Le badge de retard du détail conserve sa divergence préexistante pour certains statuts terminaux. Cet écart est documenté et reste à arbitrer indépendamment du retrait.

**Mise en production — NO-GO.** La rotation des anciens identifiants, l’audit complet des dépendances et les essais de charge mixte et de panne restent ouverts. Aucun commit, push ou déploiement effectué.
