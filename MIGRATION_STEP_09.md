# Étape 9 — Gestion des livreurs

## 1. Résumé

Le module Livreurs ajoute la consultation de l’équipe, la création, la modification, la gestion de la disponibilité et la suppression conditionnelle. La fiche contient le profil opérationnel, la charge, les commandes actives, l’historique et des indicateurs calculés en base. L’étape part de `a084bc0` sur `Hans641/Livraison`, après consultation de l’audit et des étapes 2 à 8.

## 2. Architecture

Les routes `/livreurs`, `/livreurs/nouveau`, `/livreurs/:id` et `/livreurs/:id/modifier` chargent des composants Angular standalone. `DeliverersApi` regroupe les opérations. Les écrans utilisent les Signals, RxJS et les formulaires réactifs typés. Le serveur valide la pagination, le tri et les écritures.

## 3. Endpoints

| Méthode et chemin | Usage |
| --- | --- |
| `GET /api/deliverers` | Page avec `recherche` par nom, `zone`, `vehicule`, `statut`, `page`, `size` et `sort`. Le tri stable utilise l’identifiant en complément. |
| `GET /api/deliverers/summary` | Totaux globaux par statut exclusif. La carte « Indisponibles ou en pause » additionne ces deux états. |
| `GET /api/deliverers/{id}` | Fiche et nombre de commandes actives. |
| `GET /api/deliverers/{id}/orders` | Page des commandes associées, actives ou historiques. Filtre `status`, `from` et `to` sur la date effective de livraison, bornes incluses. |
| `GET /api/deliverers/{id}/performance` | Répartition des commandes, poids cumulé actif et compteurs de ponctualité. |
| `POST /api/deliverers`, `PUT /api/deliverers/{id}`, `DELETE /api/deliverers/{id}` | Écritures existantes, sous la protection CSRF. |
| `GET /api/deliverers/available` | Contrat existant conservé. Le sélecteur d’attribution réutilise la lecture des candidats propre à la commande de l’étape 8. |

## 4. Modèles TypeScript

`DelivererRequest` contient nom, téléphone, véhicule, zone d’activité, statut et capacité maximale. `Deliverer` comprend l’identifiant, la charge en nombre de commandes actives et tolère une capacité absente à l’affichage. `DelivererSummary` et `DelivererPerformance` décrivent les lectures d’agrégats. Les listes de commandes réutilisent `Order` et `Page<T>`.

## 5. Composants

La liste, le formulaire partagé et la fiche réutilisent PageHeading, DataTable, FilterBar, Pagination, StatCard, FormField, StatusBadge, Tabs, Alert, Skeleton et ConfirmDialog. Les initiales sont dérivées du nom. La recherche par nom est temporisée de 350 ms, annule les requêtes obsolètes et reprend à la première page. Le tri, le statut, la zone, le véhicule et la pagination sont conservés dans l’URL. Le téléphone est présenté dans la fiche aux rôles autorisés à le lire par le contrat en place.

## 6. Formulaires

Les six champs du DTO sont obligatoires. Les textes doivent être non vides et respecter 255 caractères, la capacité doit être strictement positive. Le formulaire met en évidence les erreurs et place le focus sur le premier champ invalide. La soumission bloque les déclenchements répétés. La confirmation de sortie protège une saisie non enregistrée, et le navigateur peut avertir avant le rechargement. Après succès, la fiche est rechargée. Aucun compte utilisateur n’est créé par ce processus.

## 7. Disponibilité et suppression

Les valeurs sont DISPONIBLE, EN_LIVRAISON, INDISPONIBLE et PAUSE. Le service interdit EN_LIVRAISON → INDISPONIBLE. Angular reprend ce contrôle et demande une confirmation lors d’un changement de statut. Les autres transitions prévues par le service restent inchangées. L’attribution existante place le livreur en livraison et le libère lorsque ses commandes actives sont terminées selon les règles actuelles.

La suppression physique est autorisée uniquement sans commande ou incident associé. Le contrôle donne un message métier avant l’échec d’intégrité, et les clés étrangères restent la dernière protection. Une mise en pause ou en indisponibilité se fait en modifiant le statut métier.

## 8. Capacité

La capacité maximale est exprimée en kg **par colis**. La charge est le nombre de commandes ASSIGNEE, PRISE_EN_CHARGE ou EN_TRANSIT. Le poids cumulé de ces colis est indiqué séparément. Son rapport à la capacité de référence est descriptif et peut dépasser 100 %. La barre visuelle est bornée à 100 %, la valeur textuelle ne l’est pas. Une capacité inférieure ou égale à zéro ou absente rend le ratio indisponible. Le backend conserve ses critères existants d’attribution.

## 9. Commandes attribuées

L’onglet Commandes actives utilise une requête paginée dédiée au livreur et affiche la référence, la destination, la priorité, la date et le statut. Le lien mène à la fiche Commandes existante. La liste livreurs charge les comptes actifs en une requête groupée pour la page.

## 10. Historique

L’historique présente les commandes associées hors des statuts actifs, y compris celles sans date effective. Une période filtre uniquement sur les dates effectives persistées. Une annulation ou un échec sans date effective reste consultable sans filtre de période. Aucune date n’est reconstruite à partir de la date prévue.

## 11. Indicateurs de performance

- **Livrées** — nombre de commandes associées dont le statut est LIVREE.
- **Ponctualité** — livraisons LIVREE dont la date effective est antérieure ou égale à la date prévue, divisées par les LIVREE disposant des deux dates. Un dénominateur nul donne « indisponible ».
- **Répartition** — effectifs par statut pour les commandes actuellement liées au livreur, sur toute la période disponible. Le graphique utilise des barres et des valeurs textuelles.
- **Poids actif** — somme des poids des colis des commandes actives. Aucune série de charge historique n’est disponible.

## 12. Permissions

ADMIN, MANAGER et OPERATOR peuvent consulter la liste, les coordonnées retournées par l’API, les commandes associées et les indicateurs opérationnels. ADMIN et MANAGER disposent des écritures. USER est exclu du module. Les nouveaux endpoints appliquent le périmètre opérationnel. La navigation Angular utilise désormais la permission de lecture pour la liste et la fiche, comme l’API existante. Les routes d’écriture restent réservées à la gestion. Le masquage financier des commandes pour OPERATOR est conservé par le mapper existant.

## 13. Compatibilité et limites

Les algorithmes, pondérations, tarifs et règles de capacité sont inchangés. La disponibilité et la capacité mises à jour sont utilisées par le sélecteur de l’étape 8 lors des affectations suivantes. Le modèle ne contient pas de coordonnées GPS ni d’état administratif séparé. Le téléphone est une chaîne obligatoire sans règle de format ou d’unicité existante. Le backend ne possède pas de verrou optimiste sur le profil. Le statut peut être modifié par une autre session entre la lecture et l’écriture.

## 14. Fichiers et modifications backend

- Angular — `features/livreurs`, `DeliverersApi`, modèles, routes, fil d’Ariane et script navigateur.
- Spring — contrôleurs REST et SPA, DTO, autorisations GET, repositories et services de lecture des livreurs et commandes. La suppression vérifie les associations et les validations reflètent la longueur des colonnes existantes.
- Vérifications — scénarios `SessionSecurityTests`, `OrdersBrowserE2eTests` et tests Vitest.
- Aucune migration de schéma ni opération sur la base MySQL.

## 15. Commandes

```sh
(cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/)
/workspace/.livraison-cloud/mvn -version
/workspace/.livraison-cloud/mvn -o -Dtest=SessionSecurityTests test
UI_DELIVERERS_SCREENSHOTS_DIR="$PWD/docs/livreurs" LIVRAISON_ORDERS_BROWSER_TEST=1 \
  LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test
(cd frontend && UI_BASE_URL=http://127.0.0.1:4217 CHROMIUM_NO_SANDBOX=1 npm run test:layout)
git diff --check
```

## 16. Résultats et captures

TypeScript strict et build Angular de production réussis. Maven 3.9.16 a compilé sous Java 21.0.13.1.

58 tests Vitest vérifient le module et les régressions, dont le filtrage, les dénominateurs et la séparation des droits de lecture et de gestion. Le scénario Chromium du layout a également réussi avec un serveur statique local et les fixtures d’authentification du test.

Le parcours Chromium Livreurs a vérifié la création, la protection contre le double clic, les filtres, la modification, la confirmation de disponibilité, l’abandon de saisie, l’attribution, la charge, l’historique après livraison, le refus de suppression et le contrôle des droits OPERATOR. La liste a été vérifiée de 390 à 1920 px sur les six largeurs demandées, sans débordement global. Axe n’a signalé aucune violation sur la liste inspectée.

Le test de déconnexion Chromium vérifie la réponse effective de Spring, les en-têtes d’expiration sous les formes `Expires` et `Max-Age`, l’invalidation de l’ancien identifiant de session auprès du serveur et le renouvellement du jeton CSRF. Chromium conserve parfois un cookie dans son inventaire juste après la navigation. Le test vérifie la réponse 401 avec l’identifiant précédent, en plus de l’expiration ordonnée par le serveur. Les règles de déconnexion restent inchangées.

La suite Maven finale passe ses 18 tests, dont les parcours navigateur. Les tests Spring utilisent H2 en mémoire. La suite de contrats vérifie la création, la validation, CSRF, la mise en pause, la compatibilité de l’attribution, les restrictions de suppression, les filtres, la charge, l’historique daté et la ponctualité.

Les captures suivantes ne contiennent que des données de test.

- [Liste et statistiques](docs/livreurs/01-equipe.png), [tablette](docs/livreurs/02-tablette.png), [mobile](docs/livreurs/03-mobile.png)
- [Création](docs/livreurs/04-creation.png), [recherche et filtres](docs/livreurs/05-filtres.png), [modification](docs/livreurs/06-modification.png)
- [Fiche et capacité](docs/livreurs/07-fiche-capacite.png), [historique](docs/livreurs/08-historique.png), [performances](docs/livreurs/09-performances.png)

## 17. Recommandations pour l’étape 10

Réutiliser les formulaires, la pagination et les autorisations existantes. Pour chaque suppression client, vérifier les relations historiques et afficher les motifs de refus fournis par le serveur.
