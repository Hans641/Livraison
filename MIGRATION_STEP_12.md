# Étape 12 — Tableau de bord principal

## Résumé, architecture et présentation

La route protégée `/app/dashboard` affiche une vue de pilotage des commandes, livraisons, livreurs, clients et incidents. Elle reprend le layout partagé, les surfaces du Design System, les icônes Lucide, les cartes StatCard, les champs de période, les Skeleton, les Alert, les badges de commande et la DataTable. La page opte pour quatre KPI sur grand écran, un graphique d’activité plus large que le graphique de répartition, des panneaux compacts et un tableau à défilement interne.

Le module Angular se trouve dans `frontend/src/app/features/dashboard`. `DashboardPage` coordonne le formulaire et les signaux. `DashboardChart` gère les graphiques et leurs alternatives textuelles. `DashboardOperations` affiche les commandes et incidents. `DashboardApi` et les types `DashboardActivity`, `DashboardPulse`, `ActivityDay` et `DateFilter` décrivent les deux réponses et les périodes.

Le dashboard Thymeleaf reste disponible selon sa configuration historique. Les statistiques historiques par date de création restent intactes. La vue Angular compte aussi les livraisons par date effective, ce qui explique les écarts avec les écrans historiques lorsqu’ils comparent des cohortes de création.

## Endpoints et indicateurs

| API ou source | Définition et périmètre |
| --- | --- |
| `GET /api/dashboard/activity` · `DashboardActivity` | Période sélectionnée, bornes de comparaison, séries journalières, statuts de la cohorte, KPI et montants autorisés. |
| Commandes créées | Nombre dont `dateCreation` appartient à la période. Série orange et premier KPI. |
| Livraisons terminées | Nombre de commandes au statut `LIVREE` avec `dateLivraisonEffective` dans la période. Une commande peut avoir été créée avant cette période. Série bleue et deuxième KPI. |
| Répartition des statuts | Statut actuel de chaque commande créée sur la période. Pourcentage = effectif du statut ÷ total de cette cohorte × 100. Arrondi au dixième et état vide si le total vaut zéro. |
| Montants | Cumul des prix renseignés et moyenne sur le nombre de prix renseignés pour la cohorte de création. Affichage en Ar. Une cohorte sans prix affiche un montant indisponible. Aucun encaissement ni bénéfice n’est mesuré. |
| `GET /api/dashboard/pulse` · `DashboardPulse` | État opérationnel courant et listes courtes, indépendants de la période. |
| En attente d’attribution | Nombre de commandes `CREEE` selon le résumé du module Commandes. Troisième KPI. |
| En cours | Résumé Commandes et Suivi. Inclut `ASSIGNEE`, `PRISE_EN_CHARGE` et `EN_TRANSIT`. |
| En retard | Commandes dans les statuts suivis dont `datePrevue` précède l’heure serveur. Les dates absentes sont exclues par la comparaison SQL. |
| Livreurs | Total et répartition par statut existant. Disponible, en livraison, indisponible, en pause. Une alerte s’affiche lorsque des commandes attendent une attribution et qu’aucun statut ne vaut `DISPONIBLE`. L’éligibilité individuelle reste évaluée dans le workflow d’attribution. |
| Clients | Nombre de fiches. Le modèle ne fournit pas d’indicateur d’activité ou de statut client sur ce dashboard. |
| Incidents ouverts | Signalements sans résolution selon le module Incidents. Quatrième KPI. Jusqu’à quatre incidents ouverts, du plus ancien au plus récent. |
| Commandes récentes | Cinq dernières créations par date puis identifiant décroissants, toutes dates. Chaque référence donne accès au détail. Le tableau montre la zone opérationnelle et écarte l’adresse détaillée. |

Aucun incident n’est classé selon un score local. Le modèle actuel fournit un type et une résolution, avec une date de signalement. Les livraisons en retard utilisent la même liste de statuts que le service historique. La capacité globale et la saturation restent absentes car les indicateurs disponibles ne définissent pas de seuil ni de taux global opérationnel.

## Périodes, comparaisons et graphiques

Aujourd’hui, 7 derniers jours, 30 derniers jours, ce mois jusqu’à aujourd’hui, mois civil précédent et intervalle personnalisé de 1 à 93 jours. Les deux dates choisies sont incluses. Le serveur utilise les dates civiles et les `LocalDateTime` de sa zone par défaut, comme le modèle existant. La requête utilise `>= début à 00:00` et `< lendemain de fin à 00:00`. Le navigateur échange des dates ISO sans conversion UTC sur les bornes. La journée courante peut être partielle.

La période précédente se termine la veille du début sélectionné et contient le même nombre de jours civils. La variation des créations et livraisons est `(courant - précédent) / précédent × 100`. Quand le dénominateur vaut zéro, la variation est indisponible. Les valeurs sont affichées avec leur signe et une présentation neutre, sans interprétation automatique de la performance.

Chart.js, déjà installé, est chargé à la demande. Les barres présentent dates et quantités, avec une légende et des infobulles. Le tableau quotidien accessible au clavier fournit les mêmes nombres. L’anneau fournit la répartition accompagnée d’une liste textuelle. Les couleurs reprennent les tokens du thème et les graphiques restent statiques pendant le rendu. Le système ne conserve pas d’horodatage d’annulation exploitable pour une série d’événements, ni de données horaires historiques pour une courbe fiable par heure.

## Permissions, sécurité et actions

`ADMIN` et `MANAGER` accèdent à l’activité, aux ressources et aux montants. `OPERATOR` accède aux données opérationnelles avec les opérations déjà autorisées et reçoit un JSON sans `finance` ni prix des commandes récentes. `USER` garde une page d’accueil avec son identifiant de session et reçoit 403 aux deux endpoints agrégés. Les endpoints exigent une session. Les réponses utilisent les DTO et les contrôles existants, et écartent les adresses détaillées, téléphones et descriptions d’incident. Les protections de session et CSRF restent applicables.

Les raccourcis respectent les permissions de création de commande, création de livreur, création de client et signalement d’incident. L’attribution ouvre le suivi filtré sur les commandes à attribuer. La confirmation de l’attribution reste dans le workflow existant. Les liens vers les commandes récentes et incidents passent par leurs routes avec les guards habituels.

## Performances, erreurs et intégration backend

Deux lectures en parallèle au chargement et à l’actualisation manuelle. Un changement de dates actualise la seule activité. `switchMap` annule les lectures obsolètes. Les panneaux ont des états de chargement et d’erreur indépendants, avec un bouton de nouvelle tentative. La requête de période agrège par jour les créations et livraisons sur la période choisie et sa comparaison. Le serveur agrège également les effectifs de statut et lance la requête financière pour les seuls rôles autorisés. Les listes utilisent une pagination limitée et les services de projection existants. Aucune donnée de session ou d’activité n’est mise en cache entre utilisateurs.

Le backend ajoute le contrôleur, les deux DTO, `DashboardService`, les agrégations de `CommandeRepository` et les deux matchers Spring Security. La règle de retard existante est partagée via `StatutCommande.A_SUIVRE`. Les algorithmes d’attribution et de tarification, le schéma MySQL et les migrations de données restent intacts.

## Fichiers

- Frontend · `features/dashboard/dashboard-{page.ts,page.html,operations.ts,operations.html,chart.ts,data.ts,data.spec.ts}`, `features/dashboard/dashboard.css`, `core/navigation/workspace-routes.ts` sous `frontend/src/app`.
- Backend · `DashboardRestController`, `DashboardActivity`, `DashboardPulse`, `DashboardService`, `CommandeRepository`, `StatutCommande`, `CommandeServiceImpl`, `SecurityConfig`.
- Tests · `SessionSecurityTests`, `OrdersBrowserE2eTests`, `frontend/scripts/{dashboard,auth,layout}.browser.mjs`.
- Documentation · ce rapport et les captures sous `docs/dashboard`.

## Vérifications

- `cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/` · TypeScript et build de production réussis. Vitest · 64 tests, 14 fichiers.
- Bundle initial · 337,03 à 337,42 ko, transfert estimé 94,19 à 94,73 ko. Page lazy · 26,49 ko. Chart.js lazy · 219,22 ko bruts, 65,16 ko estimés en transfert.
- `/workspace/.livraison-cloud/mvn -o -Dtest=SessionSecurityTests test` · Java 21.0.13.1, 17 tests réussis. Comparaisons de cohortes, bornes de dates, rôle sans accès financier, rôle sans accès au dashboard, session anonyme et intervalle sans données vérifiés.
- `UI_DASHBOARD_SCREENSHOTS_DIR="$PWD/docs/dashboard" LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test` · 21 tests Maven réussis, dont les deux suites Chromium. Base H2 en mémoire, fixtures de test et serveur sur loopback. Les scénarios historiques et le dashboard utilisent la session et le build livrés par Spring. Le scénario dashboard contrôle le rendu des deux graphiques, le filtre, la période vide, l’erreur partielle et sa reprise, l’actualisation, les liens et les restrictions financières. Axe couvre le contenu principal au format desktop, avec réduction du mouvement activée. Le débordement global est vérifié à 1920, 1440, 1366, 1024, 768 et 390 px.

## Captures et limites

Captures Chromium issues de données H2 isolées. [1920 px](docs/dashboard/dashboard-1920.png) · [1440 px](docs/dashboard/dashboard-1440.png) · [1366 px](docs/dashboard/dashboard-1366.png) · [768 px](docs/dashboard/dashboard-768.png) · [390 px](docs/dashboard/dashboard-390.png) · [Opérateur](docs/dashboard/dashboard-operateur.png) · [Période vide](docs/dashboard/dashboard-periode-vide.png) · [Erreur partielle](docs/dashboard/dashboard-erreur-partielle.png).

La référence fournie illustre la palette, la typographie, les boutons et les badges. Le dashboard reprend ces éléments pour composer ses sections. Les captures déplient le conteneur de défilement interne pour rendre visibles toutes les sections dans un même fichier. Les temps et plans de requêtes sur un volume MySQL de production restent à mesurer. Les tests navigateur reposent sur Chromium et l’analyse Axe automatisée ne remplace pas une vérification complète par lecteur d’écran.

## Recommandations pour l’étape 13

Réutiliser les définitions de période, de date effective et de cohorte de création dans les futurs rapports. Définir le fuseau métier explicite lors du cadrage des rapports si les environnements peuvent utiliser des fuseaux différents. Valider la politique de reporting financier et les preuves d’encaissement avant de proposer des indicateurs de revenus. Mesurer les plans d’exécution sur un jeu de données représentatif avant d’étendre les fenêtres d’agrégation.
