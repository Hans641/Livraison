# Étape 8 — Suivi des livraisons et attribution des livreurs

## 1. Résumé

Le module Suivi présente les commandes et leurs jalons opérationnels dans le layout NexRoute. Les rôles opérationnels disposent de l’attribution individuelle automatique et manuelle, des transitions autorisées et de la confirmation de livraison. Les écrans Commandes et Suivi partagent les actions et le détail. Le travail part de `9aa3de1` sur `Hans641/Livraison`, après consultation de l’audit et des rapports des étapes 2 à 7.

## 2. Architecture

Les routes `/suivi` et `/suivi/:id` chargent la liste et le détail existants en mode Suivi. Ce mode affiche la priorité, l’attribution et le dernier jalon, avec des liens qui conservent l’état de recherche et de pagination. La recherche par référence et les filtres de statut, priorité et dates prévues sont exécutés par Spring. Le dernier jalon correspond au dernier des événements horodatés exposés par le serveur. La synthèse conserve le contrat des Commandes et ajoute deux compteurs. Le Suivi affiche les commandes créées, attribuées, prises en charge ou en transit, et livrées. Les actualisations sont déclenchées par l’utilisateur ou par une réponse de mutation.

`AssignmentDialog`, `DeliveryTimeline`, `DeliveryIncidents` et les fonctions de jalons se trouvent dans `features/suivi/components`. Ils utilisent le DataTable, les badges, la modale CDK, les alertes et les notifications existantes.

## 3. Endpoints

| Méthode et chemin | Usage |
| --- | --- |
| `GET /api/orders` | Page des commandes, filtrée et triée côté serveur. |
| `GET /api/orders/summary` | Agrégation globale des statuts, avec `assigned` et `moving` en plus du contrat existant. |
| `GET /api/orders/{id}/tracking` | Détail et horodatages disponibles dans le contrat de commande. |
| `GET /api/orders/{id}/assignment-candidates` | Candidats à l’attribution manuelle. Recherche par nom, page de cinq par défaut, maximum 50, tri stable nom puis ID. |
| `GET /api/orders/{id}/incidents` | Incidents de la commande, paginés, du plus récent au plus ancien. |
| `POST /api/orders/{id}/assign` | Automatique sans corps ou manuel avec `{ "livreurId": id }`. |
| `POST /api/orders/{id}/pickup`, `/start`, `/cancel`, `/fail`, `/return` | Transitions validées côté serveur. Le contrat d’échec accepte un motif facultatif. |
| `POST /api/orders/{id}/deliver` | Confirmation. Reçoit le nom du réceptionnaire et un commentaire facultatif. Retourne la preuve. |

## 4. Algorithme réel

`CommandeServiceImpl.trouverMeilleurLivreur` parcourt les livreurs `DISPONIBLE` dont la capacité maximale est au moins égale au poids de la commande. Il sélectionne le maximum du score Java existant. La zone vaut 1 pour une égalité insensible à la casse et 0,3 sinon. La charge vaut `1 / (1 + nombre de commandes actives)`. La priorité vaut 1, 0,6 ou 0,3 selon sa valeur. Les pondérations de configuration sont respectivement 0,5, 0,3 et 0,2 par défaut. La priorité est constante entre les candidats d’une même commande et ne change donc pas leur ordre relatif. Le calcul ne consulte ni coordonnées, ni itinéraire. Les égalités dépendent de l’ordre de parcours de la requête existante.

## 5. Critères de sélection

Disponible et capacité suffisante dans les deux modes. Le mode manuel exclut également un livreur ayant une commande attribuée, prise en charge ou en transit à la même date et heure prévues. La zone renseigne le choix manuel sans l’interdire. Le mode automatique conserve son contrôle historique, qui ne vérifie pas cette collision. Le tableau des candidats expose le nom, le véhicule, la zone, le statut et la capacité maximale en kg. La capacité restante ne fait pas partie du modèle.

## 6. Attribution automatique

Le menu d’une commande créée ouvre une confirmation qui identifie sa référence. Après un appel unique au serveur, la notification affiche le livreur retourné ou la cause d’échec communiquée par Spring. La liste et ses compteurs sont actualisés. Le backend expose une attribution individuelle.

## 7. Attribution manuelle

La modale charge les candidats de la commande courante. La saisie par nom déclenche une requête temporisée de 350 ms et annule la lecture précédente. La pagination et les boutons radio permettent le choix au clavier. La confirmation transmet l’identifiant choisi à la mutation commune. En cas de rejet métier, la modale affiche l’erreur et recharge les candidats. Une réattribution est refusée par la règle exigeant le statut `CREEE`.

## 8. Résultats et erreurs

Les succès utilisent le livreur renvoyé par le serveur. Le cas « aucun livreur éligible » provient du message métier de l’API. Les réponses 400, 404, 409 et 422 peuvent signaler une situation modifiée entre la lecture et la demande. Les lectures sont relancées selon le contexte. Les mutations ne sont jamais rejouées. Le succès partiel et les totaux traités correspondent à des opérations de lot que l’API ne fournit pas.

## 9. Transitions

| Action | Origine | Destination | Rôles |
| --- | --- | --- | --- |
| Attribuer | CREEE | ASSIGNEE | ADMIN, MANAGER, OPERATOR |
| Prendre en charge | ASSIGNEE | PRISE_EN_CHARGE | ADMIN, MANAGER, OPERATOR |
| Démarrer | PRISE_EN_CHARGE | EN_TRANSIT | ADMIN, MANAGER, OPERATOR |
| Confirmer | EN_TRANSIT | LIVREE | ADMIN, MANAGER, OPERATOR |
| Déclarer l’échec | EN_TRANSIT | ECHEC_LIVRAISON | ADMIN, MANAGER |
| Retourner | ECHEC_LIVRAISON | RETOURNEE | ADMIN, MANAGER |
| Annuler | CREEE, ASSIGNEE, PRISE_EN_CHARGE, EN_TRANSIT, ECHEC_LIVRAISON dans Angular | ANNULEE | ADMIN, MANAGER, OPERATOR |

Le service d’annulation interdit explicitement LIVREE. Angular conserve sa liste plus restrictive sur les statuts terminaux. La commande affectée passe à ASSIGNEE et le livreur à EN_LIVRAISON. La livraison, l’annulation ou l’échec libèrent le livreur si sa charge active tombe à zéro et si son statut est EN_LIVRAISON.

## 10. Timeline et incidents

La timeline affiche le statut courant et les dates persistées de création, attribution, prise en charge, départ et livraison. Annulation, échec et retour n’ont pas de jalon horodaté dans le DTO. Les incidents ont leur propre liste paginée avec date, type, description et résolution si présente. Le module complet Incidents est prévu à l’étape 11.

## 11. Confirmation de livraison

Le dialogue exige un nom de réceptionnaire non vide et accepte un commentaire. La confirmation enregistre la preuve, marque la commande livrée et enregistre la date effective. Le code de confirmation retourné apparaît dans la notification. Le compteur des livraisons est rafraîchi à la lecture suivante. La confirmation ne recalcule pas le tarif. La preuve est unique par commande dans le modèle existant.

## 12. Permissions

La consultation et les opérations restent sous la matrice de l’étape 5, avec l’intercepteur et la protection CSRF existants. USER n’a pas accès aux commandes, aux candidats ou au suivi. OPERATOR ne reçoit aucun montant. Les montants du détail restent visibles aux rôles autorisés. La liste opérationnelle n’affiche que les colonnes de suivi.

## 13. Concurrence

Les mutations conservent leurs transactions. L’interface empêche la double soumission depuis un même formulaire et revalide les données après une réponse de conflit. Le service vérifie l’état au moment de la mutation. Aucun verrou optimiste ou pessimiste n’est configuré pour l’attribution, donc plusieurs transactions peuvent encore prendre leur décision sur le même état avant que l’une se termine. La contrainte d’unicité de la preuve limite les confirmations concurrentes. Aucun changement de schéma n’a été introduit.

## 14. Backend

Ajout de deux lectures sous la permission opérationnelle existante, d’une projection minimale de candidat et de deux compteurs dérivés de l’agrégation existante. Les lectures paginent en base. La lecture d’incidents charge les relations du DTO avec la page. La liste n’émet aucun appel individuel par ligne. Le même ensemble de statuts actifs sert au contrôle d’horaire existant et à la lecture des candidats. Le score, la tarification et les règles de mutation restent ceux du projet. Le fallback Spring accepte `/app/suivi/{id}`.

## 15. Fichiers

- **Frontend** — modèles, API et tests HTTP OrdersApi, routes et fil d’Ariane, liste et détail Commandes, cartes et menus existants, styles des en-têtes du tableau, nouveaux composants et tests sous `features/suivi`, script `tracking.browser.mjs`.
- **Backend** — `CommandeRestController`, `AngularController`, `SecurityConfig`, DTO `AssignmentCandidate` et `OrderSummary`, repositories Livreur et Incident, services Commande, Incident et OrderQuery, tests Spring et Chromium.
- **Documentation** — ce rapport et les captures sous `docs/suivi`.

## 16. Commandes

```sh
(cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/)
/workspace/.livraison-cloud/mvn -version
/workspace/.livraison-cloud/mvn -o -Dtest=SessionSecurityTests test
UI_TRACKING_SCREENSHOTS_DIR="$PWD/docs/suivi" LIVRAISON_ORDERS_BROWSER_TEST=1 \
  LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test
git diff --check
```

## 17. Compilations

Compilation TypeScript et build Angular de production réussis. Compilation Java avec Maven 3.9.16 et JDK 21.0.13.1.

## 18. Tests

55 tests Vitest et 16 tests Maven ont réussi. Le parcours Chromium Suivi enchaîne la commande créée par le scénario Formulaires, la pagination, la recherche, les deux modes d’attribution, le rejet en l’absence de candidat, les jalons, la confirmation, l’actualisation des compteurs et l’accès refusé à USER. Il vérifie la sélection clavier, l’absence de double requête manuelle, l’absence de débordement global aux six largeurs de 390 à 1920 px et une modale à 390 px. Axe n’a signalé aucune violation sur la liste dans l’état testé. Les parcours Commandes, Formulaires et Authentification ont également réussi.

Les tests Spring utilisent H2 en mémoire. Les tests d’intégration couvrent l’exclusion d’un livreur indisponible ou trop léger, la collision d’horaire en mode manuel, le classement automatique existant, l’absence de candidat, les protections de session et CSRF, les transitions, la preuve et la lecture des incidents. Aucune donnée MySQL réelle n’a été utilisée.

## 19. Captures

Les captures utilisent exclusivement les fixtures du serveur de test. Les surfaces, les badges et les boutons reprennent les couleurs et espacements du Design System NexRoute.

- [Suivi sur bureau](docs/suivi/01-suivi-des-livraisons.png), [tablette](docs/suivi/02-suivi-tablette.png), [mobile](docs/suivi/03-suivi-mobile.png)
- [Attribution manuelle](docs/suivi/04-attribution-manuelle.png), [modale mobile](docs/suivi/09-attribution-mobile.png), [attribution automatique](docs/suivi/05-attribution-automatique.png), [résultat serveur](docs/suivi/06-resultat-attribution.png)
- [Jalons enregistrés](docs/suivi/07-chronologie.png), [confirmation de livraison](docs/suivi/08-confirmation-livraison.png)

## 20. Limitations

L’attribution globale et la réattribution ne sont pas exposées. Le suivi repose sur les statuts et les dates enregistrées. Le projet ne fournit ni télémétrie temps réel, ni coordonnées GPS, ni itinéraire. Le dernier jalon peut précéder une annulation ou un échec dont la date n’est pas enregistrée. Le calcul automatique historique effectue ses lectures de charge par candidat. Les garanties de concurrence de l’attribution et le contrôle horaire différent selon le mode sont à arbitrer avant toute modification métier.

## 21. Recommandations pour l’étape 9

Réutiliser les jalons et agrégations serveur, ainsi que la distinction entre attribution, prise en charge et transit. Si une vue agrège la performance, confirmer son périmètre par rôle et tester les dates ou statuts absents.
