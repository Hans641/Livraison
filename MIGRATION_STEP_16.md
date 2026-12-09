# Étape 16 — Contrôle de finalisation Angular

## Résumé exécutif

Angular couvre les principaux parcours métier et dispose d’un mode développement ainsi que d’un packaging Spring Boot. La condition de retrait de Thymeleaf échoue sur deux fonctions de consultation. Le nettoyage destructif est suspendu, conformément au seuil de parité demandé.

## État initial et préconditions

Branche `main` synchronisée avec `origin/main`, commit `8792cd3`, arbre initial propre. Les rapports de migration sont conservés. La révision de départ a été exportée avec `git archive HEAD` vers un répertoire temporaire sans historique Git, environnement local ni artefacts générés.

Les rapports 15, 15.1, 15.1.1, 15.2, 15.3 et 15.4 établissent les corrections de conflit horaire P1 et d’annulation après retour P2, 71 tests Angular, 40 tests Maven avec Chromium et neuf tests InnoDB à l’étape 15.4. Les verdicts précédents distinguent la recette locale de la mise en production. Le code, les références des vues et les suites exécutables ont été revus pour vérifier ce périmètre.

### Écarts bloquant le retrait

| Fonction disponible dans Thymeleaf | Vérification Angular | Correction requise pour la parité |
| --- | --- | --- |
| Liste opérationnelle des commandes en retard avec liens individuels dans le dashboard | Le dashboard expose le compteur `snapshot.delayed`. Le détail expose l’état en retard, mais aucune vue Angular ne consomme la liste `GET /api/orders/delayed`. | Donner accès depuis le compteur ou le suivi à la population de commandes en retard calculée par le serveur, avec lien vers le détail et états de chargement, d’erreur et liste vide. Valider le périmètre de chaque rôle. |
| Statistiques historiques filtrées par période de création et zone, avec distance totale, distance moyenne et revenu par km | Les rapports Angular ont leur propre sémantique, notamment la date effective de livraison. Ils n’affichent pas ces trois mesures. Le DTO `StatistiquesResponse` et les deux endpoints dédiés exposent les données nécessaires. | Reprendre les agrégats historiques avec une définition clairement nommée et les filtres correspondants. Préserver les deux sémantiques et réserver les montants aux rôles de gestion. Comparer sous deux jeux de dates et couvrir les dénominateurs nuls. |

Sources directes : [dashboard historique](src/main/resources/templates/dashboard.html), [dashboard Angular](frontend/src/app/features/dashboard/dashboard-page.html), [endpoint commandes](src/main/java/com/example/livraison/controller/rest/CommandeRestController.java), [statistiques historiques](src/main/resources/templates/statistiques.html), [rapports Angular](frontend/src/app/features/statistiques/analytics-page.html) et [service statistique](src/main/java/com/example/livraison/service/impl/StatistiquesServiceImpl.java).

## Inventaire Thymeleaf et impact du retrait

| Groupe | Contenu et dépendances | Équivalent ou décision |
| --- | --- | --- |
| Templates et fragments | `templates/login.html`, `dashboard*.html`, `commandes/{list,form,detail}.html`, `livreurs/{list,form}.html`, `incidents/list.html`, `statistiques.html`, `error.html` et `fragments.html` | Angular dispose des principales pages métier, du layout et d’écrans d’erreur. Conserver les vues historiques jusqu’à la recette des deux écarts. Le template d’erreur sert aussi aux réponses Web hors SPA. |
| Styles, scripts et polices | `static/css/style.css`, `static/js/{app,charts}.js`, Bootstrap, Chart.js historique, Font Awesome, Plus Jakarta Sans | Angular utilise son Design System et ses propres packages npm. Les ressources historiques peuvent être retirées avec leurs derniers consommateurs, après contrôle dans le JAR. |
| Contrôleurs MVC | `CommandeWebController`, `DashboardController`, `IncidentWebController`, `LivreurWebController`, `LoginController`, `StatistiquesWebController` | Les mutations ont des équivalents REST. Les listes et indicateurs historiques ci-dessus justifient le maintien temporaire du rendu MVC. Conserver `AngularController` et `DemoIndexController`. |
| Configuration et sécurité | Chaîne Web pour les routes historiques et le formulaire `/login`, formulaires POST, redirections, `angular-ui`, `legacy-ui` et `spring.thymeleaf.cache` | Maintenir les deux chaînes à ce stade. Au retrait, garder la chaîne API intacte et mapper uniquement les anciennes navigations GET utiles. Réserver les réponses SPA à leurs routes et conserver les erreurs API. |
| Maven | `spring-boot-starter-thymeleaf` et `thymeleaf-extras-springsecurity6` | Conserver jusqu’au retrait des vues et des références serveur. Le profil Maven `angular` reste nécessaire pour embarquer le build. |
| Tests | Sections MVC de `SessionSecurityTests` et `LivraisonApplicationTests` | Conserver les assertions. Lors du retrait, les remplacer par des garanties équivalentes sur Angular, les redirections et les contrats REST. |
| Ressources serveur partagées | DTO et service d’agrégats historiques, ressources Angular, configurations MySQL, sécurité et génération de démonstration | `StatistiquesRestController` dépend des agrégats historiques. Préserver ces contrats et le modèle métier. |

## Changements et restauration

Aucun fichier d’application, test, dépendance, profil ou contrat n’a été supprimé. Les changements portent sur `README.md`, `docs/ARCHITECTURE.md`, ce rapport et `.gitignore` pour les sauvegardes locales compressées, les dumps et fichiers temporaires. Les diagrammes couvrent les couches, les composants, les classes principales, les séquences d’authentification et d’affectation, les états et les relations SQL. La référence de restauration est le commit `8792cd3`. Pour revoir le contenu initial, utiliser `git show 8792cd3:README.md` ou exporter ce commit vers un autre répertoire. Aucun reset, commit ou push effectué.

Les règles tarifaires, les pondérations du score, les contraintes de capacité et de créneau, les statuts, les verrouillages, les contrats REST et la matrice de rôles restent ceux de la révision validée à l’étape 15.4. La réattribution d’une commande sortie de `CREEE` est rejetée par la règle existante. Aucun accès ou changement de schéma sur `livraison_db`.

## Architecture et modes locaux

L’architecture cible reste Angular standalone par domaine, Spring Boot par couches et MySQL, avec les contrats API actuels. L’état livré conserve aussi la surface historique. En développement, utiliser Angular sur 4200, Spring sur 8083 et le proxy `/api`. Pour le mode compilé, générer Angular avec `--base-href /app/`, exécuter Maven avec `-Pangular` puis lancer le JAR avec le profil Spring `angular-ui`. Le [README](README.md) donne les commandes de lancement et les variables requises. Le profil `demo` contrôle l’URL et le catalogue avant initialisation et demande une activation explicite pour générer le jeu de données. Aucun script de démarrage supplémentaire.

Les règles d’ignorance des fichiers `.env`, des artefacts Maven, des dépendances npm, des rapports de couverture et du cache Angular sont séparées entre la racine et le frontend. Les exemples et fichiers de verrouillage restent versionnés. Les anciennes valeurs signalées en historique dépendent toujours d’une rotation attestée.

## Validation d’une copie isolée

Archive de `8792cd3` extraite sous `/tmp`. Node.js 24.22.3, npm 11.19.1, Java 21.0.13.1 et Maven Wrapper 3.9.16. La première tentative npm a échoué car son répertoire de cache par défaut n’était pas accessible dans l’environnement Cloud. Le second passage a installé 451 paquets via `npm ci --cache /tmp/livraison-step16-npm-cache --fetch-retries=0`. Aucun verrou de dépendances modifié.

| Contrôle | Comparaison avec 15.4 |
| --- | --- |
| TypeScript, Vitest et build Angular de production | TypeScript réussi, 71/71 tests Vitest. Bundle initial identique de 343,19 kB, transfert estimé de 96,89 kB. |
| Concurrence MySQL 8.4 | 9/9 sur le conteneur isolé `livraison_test`. Même couverture de scénarios, dont un verrou InnoDB restitué en HTTP 409. |

Rejeu des garanties P1 et P2 vérifié par `SessionSecurityTests`, notamment le conflit horaire sans réservation possible et l’annulation d’une commande retournée avec conservation des associations. Le test de tarification vérifie que le prix de création correspond à l’estimation serveur. Les tests de contrat contrôlent les autorisations API pour les quatre rôles.

Commandes principales utilisées depuis les copies archivées :

- `npm ci --cache /tmp/livraison-step16-npm-cache --fetch-retries=0`, `npm run typecheck`, `npm test`, `npm run build -- --configuration production --base-href /app/`.
- `./mvnw -v` avec Java 21 et le cache Maven Cloud.
- `LIVRAISON_TEST_MYSQL=1 ./mvnw -o -B -Dmaven.repo.local=/workspace/.livraison-cloud/maven/repository -Dtest=AssignmentConcurrencyTests test` avec mot de passe fourni hors du dépôt.
- `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 ./mvnw -o -B -Dmaven.repo.local=/workspace/.livraison-cloud/maven/repository -Pangular verify` depuis la copie propre. Les 40 tests Maven ont réussi, sans échec ni test ignoré, dont les suites Chromium autorisées. Le total est identique à 15.4.
- `jar tf target/livraison-0.0.1-SNAPSHOT.jar` confirme la présence de `BOOT-INF/classes/static/app/index.html` et des vues historiques. Le packaging Spring Boot a réussi. Une première invocation du lanceur Cloud a exécuté Maven dans le checkout habituel. La validation finale a utilisé directement le Maven Wrapper de la copie propre et le JAR produit dans cette copie.
- `java -jar target/livraison-0.0.1-SNAPSHOT.jar --server.port=4286 --spring.profiles.active=demo,angular-ui` sur MySQL 8.4 isolé. Le catalogue et les droits SQL ont été vérifiés au préalable. La génération explicite PETIT a produit 100 commandes, 20 clients, 8 livreurs, 10 incidents, 76 preuves et quatre comptes de test.
- `npm start -- --port 4287 --proxy-config /tmp/livraison-step16-proxy.json` avec un proxy temporaire vers le port 4286. Le projet conserve les ports locaux habituels 4200 et 8083. Les ports de test évitent les collisions de l’environnement Cloud.

### Contrôles Chromium et captures

Sur le JAR et le serveur Angular de développement, les huit combinaisons de mode et de rôle ont réussi. Les contrôles ont couvert la connexion, la session et le refus API anonyme, les restrictions des ressources et de l’export financier, ainsi que la redirection du rôle USER vers l’écran d’accès refusé. En ADMIN, ouverture des six modules, navigation directe vers une commande et actualisation de cette route profonde dans les deux modes. La consultation du tableau des statistiques historiques sur le JAR a confirmé la présence de la distance totale. Les scénarios de mutation, de déconnexion et d’expiration continuent d’être couverts par la suite Chromium H2, indépendamment de ce contrôle MySQL en lecture.

Captures sur le JAR avec les données synthétiques du profil PETIT : [dashboard desktop](docs/finalisation-angular/dashboard-1440.png) et [détail de commande mobile](docs/finalisation-angular/commande-390.png). Elles vérifient la présentation dans les deux dimensions capturées. Le contrôle ne constitue pas un nouvel audit visuel exhaustif ni une mesure de performance de production.

## Verdict et suites

**MIGRATION NON TERMINÉE.** Les builds, les suites et les deux modes de lancement sont vérifiés. La liste des retards et les mesures kilométriques de la vue historique restent des écarts de parité. Après leur recette Angular, reprendre le retrait par groupes, tester les redirections GET et les erreurs API, puis vérifier l’absence de Thymeleaf et de ses ressources dans le JAR. La suppression reste suspendue en attendant validation.

**Préparation à la mise en production — NO-GO.** La rotation attestée des anciens identifiants, l’audit complet des dépendances, le volume PERFORMANCE sous charge mixte et les scénarios de panne restent à traiter. Ces points sont distincts des deux écarts qui bloquent le retrait local. Aucun déploiement, commit, push ni accès de test à `livraison_db`.

## Suite de la migration

Les corrections de parité figurent à [l’étape 16.1](MIGRATION_STEP_16_1.md). Le retrait des composants historiques et sa recette figurent dans le [rapport de clôture de l’étape 16.2](MIGRATION_STEP_16_2.md).
