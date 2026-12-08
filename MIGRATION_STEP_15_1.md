# Étape 15.1 — Audit fonctionnel local de Livraison

## Résumé exécutif

**GO CONDITIONNEL pour les finitions UI/UX locales.** Les parcours de référence sont couverts par des assertions Angular, des contrats Spring avec H2 et des scénarios Chromium. L’attribution manuelle et automatique divergent sur un conflit d’horaire dans un état où le livreur est déclaré disponible malgré une mission. Une annulation autorisée par le service est absente du menu Angular pour le statut `RETOURNEE`. Ces écarts méritent un arbitrage métier avant de déclarer une parité fonctionnelle complète. Les finitions peuvent avancer sur les parcours établis après validation de l’utilisateur. Le verdict de mise en production de l’étape 15 reste distinct.

Le point de départ est `fdeb643` sur `main`. L’arbre de travail était propre. Les conclusions de `MIGRATION_STEP_15.md` ont servi de référence pour les verrous, la séparation des rôles et les limites MySQL. Les rapports 5 à 14 ont servi à repérer les contrats d’authentification, les écrans métier, la sémantique des statistiques et les parcours responsive. Le présent audit reste local. Le code, les tests existants, les comptes et le schéma sont conservés.

Ports relevés dans la configuration du projet : Angular 4200, proxy de même origine vers Spring sur 8083. Aucun écouteur n’a été observé sur ces deux ports au début de l’audit Cloud. Les tests utilisent un build Angular servi par Spring sur une adresse de boucle locale et un port éphémère, avec des bases H2 préconfigurées dans les classes de test. La base métier MySQL et les comptes locaux de l’utilisateur ne sont pas utilisés.

## État fonctionnel par scénario

**PASS** signifie que l’assertion a réussi dans le périmètre indiqué. **FAIL** qualifie un écart constaté par rapport à un contrat fonctionnel attendu, même lorsqu’un test existant documente explicitement le comportement actuel. **NON TESTÉ** qualifie une vérification d’exécution absente. Les scénarios de type « inspection » comparent le code et les contrats ; ils ne constituent pas des essais en production.

| Module · rôle | Préconditions et action | Attendu | Observé | Statut |
| --- | --- | --- | --- | --- |
| Auth · anonyme puis OPERATOR | Session absente, ouvrir une commande protégée, saisir des identifiants invalides puis valides, actualiser, attendre l’expiration de test, se reconnecter puis se déconnecter. | Retour à la destination autorisée, session restaurée, invalidation après expiration ou sortie. | Chromium contrôle la redirection, les cookies, l’identité restaurée, l’expiration courte et l’impossibilité de réutiliser la session après sortie. | PASS |
| Auth · quatre rôles | Comptes de test isolés, ouvrir une commande et demander un export par session. | Lecture métier pour les trois rôles opérationnels, export pour les deux rôles de gestion. | MockMvc observe 200 pour les rôles autorisés et 403 pour les autres. ADMIN est testé par contrat, sans parcours navigateur complet dédié. | PASS |
| CSRF · OPERATOR / MANAGER | Session de test valide, requêtes de mutation du parcours avec et sans jeton. | Rejet sans jeton, authentification et mutations autorisées avec jeton valide. | Contrats 403 et succès vérifiés. Rotation du jeton et cookies vérifiés par la suite d’authentification. | PASS |
| Comptes de démonstration · anonyme | Base de test vide, démarrage de l’application puis consultation du code d’initialisation. | Inventorier le provisionnement sans toucher aux comptes existants. | La base de test ne contient aucun compte au démarrage. Le profil `demo-data` concerne des clients et des livreurs de démonstration hors production. Les comptes présents sur le poste de l’utilisateur restent inconnus. | PASS, périmètre H2 |
| Tableau de bord · MANAGER | Commandes et incidents datés, changer de période et actualiser. | KPI et graphiques liés à la période, listes opérationnelles consultables, reprise après erreur. | MockMvc distingue création et date effective aux bornes. Chromium vérifie la présence de pixels dans les graphiques, les commandes et incidents récents, une période vide et la reprise après un échec partiel injecté de lecture. | PASS |
| Tableau de bord · OPERATOR / USER | Deux sessions, ouvrir le dashboard et lire les réponses autorisées. | Pas de données financières pour OPERATOR, accueil limité et agrégats refusés à USER. | Les champs de montant sont absents des réponses opérateur contrôlées. L’accès aux agrégats est refusé à USER. | PASS |
| Commandes · MANAGER | Client synthétique, créer, modifier, estimer, rechercher, filtrer et paginer. | Valeurs et statut enregistrés, tarif calculé serveur, modification sous contraintes, contexte de liste exploitable. | Contrats et Chromium couvrent création, détail, modification, formulaire, évaluation tarifaire, recherche, tri et pagination. Un montant hors plage est rejeté. | PASS |
| Commandes · MANAGER | Commande de test éligible, annuler via le contrat REST. | Statut final et données rechargées, contrôle côté serveur. | MockMvc observe 200 à l’annulation et confirme que la modification ultérieure est refusée. L’annulation dans le navigateur est NON TESTÉE. La parité pour `RETOURNEE` présente un écart distinct, voir F02. | PASS, cas ordinaire |
| Attribution / suivi · OPERATOR | Commandes créées et livreurs synthétiques, assigner automatiquement puis manuellement des commandes différentes, prendre en charge, démarrer et livrer. | Attribution et transitions dans l’ordre, preuve enregistrée, livreur libéré en fin de mission. | Chromium et les contrats vérifient le parcours, les dates et la preuve. Le service refuse une transition prématurée et une seconde confirmation. | PASS |
| Attribution · OPERATOR | Aucun livreur répondant au poids ou commande déjà assignée. | Refuser l’attribution et la réattribution d’une commande hors état `CREEE`. | Réponse 422 sans candidat et 400 sur demande de candidats pour une commande déjà assignée. Le produit n’expose aucun parcours général de réattribution. | PASS |
| Attribution · OPERATOR | Fixture H2 avec un livreur disponible et une mission au même horaire. Comparer les deux modes. | Vérifier la cohérence de la contrainte horaire entre modes. | Le test existant observe 422 en manuel et une affectation réussie avec ce même livreur en automatique sur une autre commande au même horaire. Voir F01. | FAIL, parité |
| Concurrence · invocations de service | Deux transactions H2 simultanées, deux commandes pour un livreur puis deux livreurs pour une commande. | Une seule réservation par collision. | Les deux tests H2 vérifient que la réservation est unique et que les états correspondants sont cohérents. | PASS sur H2 |
| Livreurs · MANAGER / OPERATOR | Créer puis modifier une fiche de test, filtrer, affecter une commande, vérifier charge et historique, tenter une suppression avec historique. | Profil et historique cohérents, restrictions de modification et de suppression. | Chromium et MockMvc vérifient la création, l’édition, la charge, les performances, la suppression refusée et les actions réservées à la gestion. | PASS |
| Clients · MANAGER / OPERATOR | Créer et modifier une fiche synthétique, rechercher et créer une commande liée, consulter l’historique. | Association correcte, historique réel, double soumission évitée et droits appliqués. | Cas nominaux et refus vérifiés par Chromium et MockMvc, dont la suppression d’un client lié et la lecture opérateur. | PASS |
| Incidents · OPERATOR / MANAGER | Commande de test existante, signaler, rechercher et résoudre. | Incident lié, traitement visible, résolution réservée à la gestion. | Parcours navigateur et contrats vérifient le signalement, la fiche, les filtres, les droits et le conflit sur une nouvelle résolution. | PASS |
| Statistiques et CSV · MANAGER, OPERATOR, USER | Données datées puis intervalle vide, scénario du 29 février, sélectionner un rapport et exporter. | Bons périmètres et unités, export utilisable pour le gestionnaire et refus pour les autres. | Tests de dates, agrégats et décimales, rendu graphique, heatmap et téléchargement. Authentification requise et restrictions 403 vérifiées. | PASS |
| Responsive · MANAGER | Build de production, navigation tactile simulée, vues de 320 à 2560 px et paysage. | Aucun débordement global, menus et filtres utilisables, retour du focus à la fermeture. | Le scénario mesure le débordement sur neuf vues, teste les commandes clavier et applique Axe à une vue ciblée. Il ne remplace pas un essai sur téléphone physique. | PASS |
| Routes et erreurs · session valide | Ouvrir une route Angular connue directement, puis comparer la page inconnue à la navigation Angular. | Routes métier chargées avec garde, page d’erreur cohérente. | Le transfert SPA fonctionne pour les routes déclarées. Test Spring confirme que le chemin inconnu n’est pas transféré vers la page Angular, voir F04. | FAIL, homogénéité |
| MySQL · quatre rôles et écritures | Instance distincte contenant uniquement des données synthétiques. | Contrats et verrous validés avec le vrai dialecte, les index, le fuseau et l’isolation. | Aucune instance MySQL d’audit utilisée et aucune écriture dans `livraison_db`. | NON TESTÉ |
| Poste utilisateur · comptes locaux | Services habituels, sessions et identifiants attribués à l’utilisateur. | Port 4200, proxy, accès par rôle réel et vérification des comptes existants. | Les identifiants, les comptes existants et la configuration de cette instance ne sont pas inspectés. | NON TESTÉ |

## Matrice des permissions

La matrice résume les règles Angular et Spring examinées. Les contrôles essentiels sont exercés côté Spring. Pour ADMIN et MANAGER, les droits ci-dessous coïncident ; le détail de chaque mutation n’a pas été rejoué dans un navigateur pour les deux rôles.

| Action | ADMIN | MANAGER | OPERATOR | USER |
| --- | --- | --- | --- | --- |
| Accueil et session | Oui | Oui | Oui | Accueil limité |
| Dashboard opérationnel, listes et fiches métier | Oui | Oui | Oui, montants masqués | Non |
| Écrire une commande, gérer clients et livreurs | Oui | Oui | Non | Non |
| Affecter, prendre en charge, démarrer, confirmer, annuler selon l’état | Oui | Oui | Oui | Non |
| Déclarer un échec ou retourner une commande | Oui | Oui | Non | Non |
| Consulter et signaler un incident | Oui | Oui | Oui | Non |
| Résoudre un incident | Oui | Oui | Non | Non |
| Statistiques avancées, montants et export | Oui | Oui | Non | Non |

## Attribution et parité historique

- L’affectation conserve l’état initial `CREEE`, la disponibilité requise, la capacité maximale comparée au poids, la mise au statut `ASSIGNEE`, la date d’attribution et le passage du livreur en livraison. Le mode manuel et ses candidats vérifient aussi les missions actives planifiées exactement au même horaire. Ce contrôle n’est pas un calcul de chevauchement de durées.
- Le score automatique combine un bonus de zone, l’inverse de la charge active et la priorité de la commande. Le fichier `ScoreCalculator.java` correspond à la révision historique examinée. La « distance » du score représente l’égalité de zone. Les kilomètres saisis servent au tarif. Pour une même commande, le terme de priorité est constant entre candidats. Ni coefficients ni stratégie de sélection n’ont été modifiés dans cet audit.
- La migration a exposé un sélecteur de candidats et des contrôles serveur paginés. L’étape 15 a remplacé les lectures de charge individuelles par un agrégat et prend des verrous ; les candidats automatiques sont lus dans l’ordre des identifiants. Un départage strictement identique dans tous les cas d’égalité n’est pas attesté par un test comparatif sur l’ancien moteur.
- La charge est un nombre de missions actives pour le score et les kg constituent la capacité déclarée. Le code compare le poids de la commande au maximum du livreur. Il ne calcule pas une réservation de poids cumulée définie par un nouveau modèle. Les refus et la remise en disponibilité sont contrôlés par les règles existantes.

## Contrats HTTP, synchronisation et dépendances historiques

`OrdersApi` orchestre les lectures et transitions REST. `DashboardApi` distingue l’activité filtrée et la situation actuelle. `AnalyticsApi` lit un rapport agrégé et reçoit un blob CSV. Les modèles TypeScript et les DTO Java ont été rapprochés sur les champs exercés : identifiant, statut, dates, preuve, montants conditionnels, pagination et erreurs. L’API utilise l’origine du frontend via le proxy en développement. Les lectures de recherche et de périodes annulent les requêtes devenues obsolètes et les écrans rafraîchissent les données après succès observable. Aucun comptage réseau exhaustif n’a été réalisé. Les appels de synthèse et de liste ne mesurent pas le même périmètre.

| Code | Vérification |
| --- | --- |
| 400 | PASS sur transitions désordonnées, validation et estimation hors plage. |
| 401 | PASS sur absence ou expiration de session. |
| 403 | PASS sur droits et absence de CSRF dans les mutations testées. |
| 404 | PASS pour ressource métier inconnue. Le rendu d’une URL SPA inconnue dépend du point d’entrée. |
| 409 | PASS pour les conflits métier couverts, notamment résolution répétée. Un timeout de verrou MySQL reste NON TESTÉ. |
| 429 | PASS pour le message de repli Vitest. La génération effective de ce code par une limite de débit est NON TESTÉE. |
| 500 | PASS sur normalisation Vitest et sur un échec de lecture simulé côté navigateur. Une panne réelle du backend n’a pas été provoquée. |

Thymeleaf reste une surface parallèle. Les routes `/login`, `/`, `/dashboard`, `/commandes`, `/livreurs`, `/incidents` et `/statistiques` hors préfixe SPA disposent encore de contrôleurs, templates et ressources statiques historiques. Elles portent notamment le formulaire de session Web, les messages flash, les formulaires de livraison et la présentation historique des statistiques. Les écrans Angular testés consomment les routes `/api` pour ces parcours ; aucune dépendance obligatoire à un template historique n’a été observée dans leur chaîne de requêtes. La sémantique des anciennes statistiques par date de création reste distincte des vues par date de livraison effective. Aucun retrait n’est autorisé à ce stade.

## Anomalies et risques classés

Aucun P0 nouveau confirmé sur les scénarios exécutés. Les problèmes ouverts de l’étape 15 restent suivis, en particulier la limitation de connexion, la rotation des anciens identifiants et l’audit Maven incomplet. Ils relèvent du passage en production.

| ID · Priorité | Reproduction et constat | Fichiers et cause probable | Impact et recommandation |
| --- | --- | --- | --- |
| F01 · P1 | Rejouer en H2 le test `suiviFiltreLesCandidatsEtConserveLesDeuxReglesDAttribution`. Avec une mission active au même horaire et le livreur marqué disponible, le manuel refuse ce livreur, l’automatique l’attribue. La préparation est synthétique. | `CommandeServiceImpl.java`, `LivreurRepository.java`. La vérification de l’horaire intervient pour les candidats et la validation manuelle. L’automatique classe les livreurs disponibles qui respectent le poids. | Deux modes affichent des résultats incompatibles sur ce cas. Faire confirmer si la règle horaire doit être partagée ou si ce mode de sélection est intentionnel. Définir un cas comparatif manuellement validé avant de changer l’algorithme. |
| F02 · P2 | Inspection sur une commande de test au statut `RETOURNEE`, sous un rôle opérationnel. Comparer les statuts affichés dans le menu à la précondition de la méthode d’annulation. | `order-action-policy.ts`, `CommandeServiceImpl.java`, `SecurityConfig.java`. Angular exclut les états terminaux retourné et annulé. La méthode d’annulation interdit explicitement le seul état livré. | Le service accepte un périmètre d’états plus large que l’interface. Faire trancher le contrat attendu pour les états terminaux avant d’aligner les deux côtés. Cette divergence est établie par lecture, sans essai d’écriture de ce cas. |
| F03 · P2 | Inspection de la déclaration d’échec. La signature REST accepte un motif et le transmet au service, qui n’en fait aucun usage. L’action Angular déclenche l’échec sans saisir de motif. | `CommandeRestController.java`, `CommandeServiceImpl.java`, `order-actions.ts`, `orders.api.ts`. Le paramètre historique est optionnel et son stockage est absent du flux. | Le motif n’est pas traçable via ce contrat. Clarifier s’il doit être conservé ou si la description d’un incident est le canal officiel. L’absence d’usage existait déjà dans la révision de référence du moteur. |
| F04 · P2 | Rejouer `spaForwardsDirectRoutesOnly` ou comparer en local une route SPA déclarée à une URL comme `/app/missing`. La seconde ne charge pas le routeur Angular en accès direct sur Spring. | `AngularController.java`, `app.routes.ts`. Liste explicite de routes transférées au build, et page de secours Angular seulement après chargement de la SPA. | Le rendu de l’erreur varie selon l’entrée. Définir une réponse 404 homogène au packaging en conservant la distinction API, fichiers statiques et pages. |

Les boutons et liens principaux parcourus répondent. Les contrôles responsive couvrent un échantillon nommé dans la suite, pas chaque combinaison de formulaire, d’état, de rôle et de taille. Pour l’étape 15.2, clarifier les messages « aucun livreur éligible » et « filtre actif », harmoniser les pages d’erreur et afficher explicitement la différence entre une période statistique et une situation actuelle. Conserver la grille, les styles de focus et la réduction du mouvement de NexRoute. Traiter F01 et F02 dans une décision métier distincte des finitions.

## Dépendances et avertissements

Le registre npm signale 18 alertes sur l’arbre complet : 13 modérées et 5 élevées. Les cinq entrées élevées concernent `@angular/cli`, `@npmcli/run-script`, `node-gyp`, `pacote` et `tar`. Le scan avec dépendances de développement exclues signale zéro alerte. Le résultat npm caractérise l’arbre de dépendances interrogé. Il ne certifie pas l’absence de vulnérabilité de l’application ou des outils de build. Aucun paquet, lockfile ou artefact suivi n’a été modifié. Les avis npm de nouvelle version et les avertissements Spring sur l’attachement dynamique de l’agent Mockito et la sérialisation directe de `PageImpl` n’ont pas fait échouer les tests. La sérialisation de pagination mérite un test de contrat avant une future mise à niveau. L’audit de vulnérabilités Maven de l’étape 15 reste incomplet et n’a pas été rouvert dans ce diagnostic.

## Vérifications locales à réaliser sur le poste utilisateur

1. Démarrer la configuration locale habituelle conformément au README et exposer uniquement les ports nécessaires. Vérifier `http://localhost:4200`, puis constater dans les outils réseau que les requêtes `/api` passent par le proxy. Éviter d’afficher le contenu du fichier `.env` ou les cookies dans les captures.
2. Avec les comptes déjà provisionnés, vérifier pour chaque rôle la connexion, une actualisation, un accès direct contrôlé, puis la déconnexion. Dans la base courante, se limiter aux consultations et opérations de session. Laisser expirer une session inoccupée dans sa durée configurée et vérifier le retour à la page autorisée.
3. Comparer en lecture les cartes, périodes, fiches, historiques et montants à des données connues. Garder les mêmes dates civiles et distinguer création et livraison effective. Vérifier un rapport sans données et la visibilité du menu par rôle.
4. Pour les écritures de test, utiliser d’abord la commande H2 ci-dessous. Pour qualifier MySQL, obtenir l’autorisation de préparer une instance distincte, avec nom, URL et compte dédiés et données synthétiques. Vérifier la datasource effective et exclure explicitement `livraison_db` avant toute mutation. Rejouer dans cette instance les créations, modifications, livraisons, incidents, doubles soumissions, collisions et séries temporelles.
5. Vérifier clavier et téléphone physique. Contrôler les champs de date, le drawer, les tableaux scrollables, les états vides et la page 404. Firefox, Safari, Edge, appareils physiques, validation de la concurrence sur MySQL, chronologie de toutes les commandes historiques et comparaison de tous les exports restent NON TESTÉS.

## Commandes réellement exécutées et résultats

| Commande | Résultat |
| --- | --- |
| `git status -sb`, `git log -3 --oneline`, `git remote -v`, `ss -ltn` | Contrôles locaux uniquement. Départ propre sur `fdeb643`, aucun écouteur relevé sur 4200 et 8083. |
| `cd frontend && npm run typecheck && npm test && npm run build -- --configuration production --base-href /app/` | Code 0. 68 tests Vitest réussis. Build Angular production réussi, bundle initial brut de 341,84 ko. |
| `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test` | Code 0. **26 tests Maven** réussis, zéro échec et zéro ignoré. Deux tests de contexte, vingt contrats Spring, deux transactions concurrentes H2 et deux suites d’orchestration Chromium. |
| `npm audit --json` et `npm audit --omit=dev --json` dans `frontend` | Codes 1 et 0 respectivement. Dix-huit alertes sur l’arbre complet, zéro sur le périmètre hors développement. |
| `npm start -- --host 127.0.0.1 --port 4264`, puis `UI_BASE_URL=http://127.0.0.1:4264 CHROMIUM_NO_SANDBOX=1 npm run test:layout` et la même commande avec `test:ui` | Tests de catalogue et de layout réussis, codes 0. Réponses de session simulées par les scripts. Navigation clavier, focus, thème, 404 du routeur et contrôles Axe ciblés. |
| `git diff 85d9ec6 HEAD -- src/main/java/com/example/livraison/util/ScoreCalculator.java` | Aucun diff dans le calcul du score. |

Les suites Chromium assemblées dans Maven exécutent Auth, Commandes, Formulaires, Suivi, Livreurs, Clients, Incidents, Dashboard, Statistiques et Responsive. Les bases H2 sont en mémoire, séparées entre classes, et leurs écritures se limitent aux fixtures de test. Le serveur Chrome et Spring communiquent en boucle locale. Pour reproduire hors Cloud, remplacer le lanceur Cloud par `./mvnw` avec Java 21 et indiquer `CHROMIUM_PATH` si Chromium n’est pas au chemin par défaut. Garder le build Angular produit avant le lancement Maven.

**Verdict final : GO CONDITIONNEL pour poursuivre les finitions locales.** Les parcours principaux réussissent avec H2 et Chromium. La parité totale de l’attribution et des annulations reste à décider, et les garanties SQL et concurrentes de MySQL restent hors de ce verdict. L’audit n’engage aucune correction ni mise en production.
