# Étape 11 — Gestion des incidents logistiques

## 1. Résumé

Le module Angular couvre la consultation, le signalement d’un incident associé à une commande, la résolution, les filtres et les statistiques. Il s’intègre aux commandes, au suivi et aux fiches Clients et Livreurs. Le travail part de `937db96` sur `Hans641/Livraison`, après vérification de l’audit et des rapports des étapes 2 à 10.

## 2. Architecture, modèles et composants

`features/incidents` contient les pages standalone `IncidentList`, `IncidentReport` et `IncidentDetail` et la représentation commune des catégories, statuts et identifiants. `IncidentsApi`, `OrdersApi`, `IncidentSearch` et `IncidentSummary` portent les contrats et les lectures réactives. Les écrans utilisent DataTable, Pagination, StatCard, FilterBar, DropdownMenu, StatusBadge, FormField, Modal, ConfirmDialog et OrderStatusBadge. Les listes associées réutilisent le composant déjà présent sur la fiche Commandes et le suivi.

## 3. Endpoints

| Méthode et chemin | Usage |
| --- | --- |
| `GET /api/incidents` | Lecture paginée historique. |
| `POST /api/incidents/search` | Filtres combinables, pagination et tri par date, identifiant ou catégorie. Le corps contient la référence et les critères. |
| `GET /api/incidents/{id}` | Fiche d’un incident. |
| `GET /api/incidents/summary` | Agrégations globales. |
| `GET /api/orders/{id}/incidents` | Page des incidents d’une commande. |
| `POST /api/orders/{id}/incidents` | Création selon le contrat existant. |
| `PUT /api/incidents/{id}/resolve` | Résolution Angular avec corps JSON. Le contrat historique avec le paramètre `resolution` reste disponible pour les intégrations existantes. |

Les routes SPA sont `/incidents`, `/incidents/nouveau` et `/incidents/:id`.

## 4. Catégories et gravité

Les catégories sont CLIENT_ABSENT, ADRESSE_INCORRECTE, COLIS_ENDOMMAGE, VEHICULE_EN_PANNE et REFUS_CLIENT. Le modèle ne possède aucun champ de gravité. Les badges représentent la présence ou l’absence d’un texte de résolution significatif. L’absence de gravité empêche son filtrage et ses agrégations.

## 5. Formulaire et résolution

Le signalement exige une commande existante et une catégorie. Sa description est facultative, avec une limite de 1 000 caractères. Le sélecteur utilise l’API Commandes, par référence et sur cinq résultats, après 350 ms. Toutes les commandes accessibles peuvent recevoir un incident selon la règle existante. La fiche d’une commande transmet son identifiant à la même page et le formulaire relit la commande avant de la présélectionner. Le serveur associe le livreur courant au signalement et attribue la date. Le CanDeactivate protège les modifications en mémoire.

La résolution Angular demande un texte non blanc jusqu’à 255 caractères, conformément à la longueur de la colonne. Une mise à jour conditionnelle atomique conserve la première résolution en cas de demandes simultanées. Le serveur renvoie 409 lorsque l’incident a déjà été résolu par ce parcours. Le texte de résolution se trouve dans le corps JSON. Aucune mutation n’est rejouée automatiquement.

## 6. Cycle de vie et historique

| État initial | Action | Résultat | Rôles |
| --- | --- | --- | --- |
| Commande existante | Signalement | Incident ouvert dans le formulaire Angular | ADMIN, MANAGER, OPERATOR |
| Ouvert | Enregistrement de la résolution | Incident résolu | ADMIN, MANAGER |
| Résolu | Nouvelle résolution via JSON | 409, résolution conservée | ADMIN, MANAGER |

Le service historique accepte toujours le texte facultatif à la création et la mise à jour de sa résolution selon son contrat d’origine. La fiche Angular montre la date de signalement et le texte de résolution si présent. Le modèle ne fournit ni auteur, ni date de résolution, ni journal horodaté des modifications. Les actions d’édition générale, d’affectation, de réouverture, de suppression et d’ajout de pièces jointes ne sont pas disponibles. L’API historique ne publie aucun état « en traitement ». La création et la résolution ne modifient ni la commande, ni le livreur, ni le prix.

## 7. Intégrations

- **Commandes et suivi** — formulaire prérempli, liste associée avec liens vers chaque incident et badge « Incident ouvert » dans le suivi. Le badge est calculé en une requête groupée pour la page de commandes. Il disparaît après relecture lorsque le dernier incident ouvert est résolu.
- **Clients** — incidents des commandes du client, filtrés par association, avec liens vers les détails.
- **Livreurs** — incidents associés au livreur enregistré lors du signalement. Cette association ne constitue pas une attribution de responsabilité.
- **Fiche incident** — liens vers la commande, le client et le livreur accessibles dans le périmètre opérationnel.

## 8. Statistiques et recherche

Le total est la somme des effectifs par catégorie. Ouverts compte les résolutions nulles ou vides après suppression des espaces. Résolus est le complément. Commandes concernées compte les identifiants de commandes distincts. Le graphique donne les effectifs cumulés par catégorie et leurs valeurs textuelles. Faute de date de résolution, aucune durée de traitement n’est calculée.

La recherche temporisée porte sur `INC-{id}` et la référence de commande. Les filtres combinent catégorie, traitement, ressource associée et période de signalement. Le tri est effectué en base avec l’identifiant comme départage et des pages de 10, 20 ou 50 lignes. Les descriptions sont affichées par interpolation Angular et ne sont pas recherchées ni placées dans les URL.

## 9. Permissions, données et backend

ADMIN, MANAGER et OPERATOR lisent et signalent. ADMIN et MANAGER résolvent. USER ne peut ni ouvrir la fiche par identifiant ni appeler les lectures métier. Le serveur applique la protection CSRF aux écritures et à la recherche POST. Le backend charge les associations utiles à la page pour éviter les requêtes par ligne. La résolution JSON ajoute un contrôle d’écriture concurrente, avec préservation du contrat historique. Aucun schéma, tarif, algorithme d’attribution, accès à MySQL ou canal d’alerte externe n’a été ajouté ou modifié.

## 10. Fichiers

- Angular — `features/incidents`, routes, modèles, IncidentsApi, fiches Commandes, Suivi, Clients et Livreurs.
- Spring — `IncidentRestController`, IncidentService et IncidentRepository, DTO IncidentSearch et IncidentSummary, autorisations, fallback Angular et agrégat d’ouverture sur la page Commandes.
- Vérifications — tests Vitest, SessionSecurityTests, script Chromium et captures d’écran de test.

## 11. Commandes et vérifications

```sh
(cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/)
/workspace/.livraison-cloud/mvn -version
UI_INCIDENTS_SCREENSHOTS_DIR="$PWD/docs/incidents" LIVRAISON_ORDERS_BROWSER_TEST=1 \
  LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 \
  /workspace/.livraison-cloud/mvn -o -Pangular test
git diff --check
```

La compilation TypeScript et le build Angular de production réussissent. Maven 3.9.16 utilise Java 21.0.13.1. Les suites comptent 62 tests Vitest et 20 tests Maven réussis.

Chromium vérifie la recherche d’une commande, la validation du formulaire, la protection contre le double clic, la présélection, la consultation dans Commandes, Suivi, Clients et Livreurs, les filtres, la résolution, l’actualisation du badge, les statistiques et les restrictions OPERATOR et USER. La liste a été vérifiée aux six largeurs de 390 à 1920 px. Axe n’a signalé aucune violation sur la liste testée. Les parcours des étapes précédentes font partie de la même suite.

Les tests Spring utilisent H2 en mémoire. Les tests fonctionnels de résolution couvrent les rôles, CSRF, les données invalides, la préservation du statut d’une commande annulée et le rejet d’une deuxième résolution. Aucune donnée MySQL réelle n’a été utilisée.

## 12. Captures et limites

Les captures utilisent uniquement les données de test. Les cartes, tableaux, badges et surfaces du rendu reprennent les espacements et l’accent NexRoute.

- [Signalement](docs/incidents/01-signalement.png), [fiche et historique](docs/incidents/02-fiche-historique.png), [incident dans Commandes](docs/incidents/03-incident-dans-commande.png)
- [Liste et filtres](docs/incidents/04-liste-filtres.png), [tablette](docs/incidents/05-tablette.png), [mobile](docs/incidents/06-mobile.png)
- [Résolution](docs/incidents/07-resolution.png), [fiche résolue](docs/incidents/08-resolu.png), [statistiques](docs/incidents/09-statistiques.png)

La gravité, la prise en charge, l’édition générale, la réouverture, les pièces justificatives et un historique complet n’ont pas de support dans le modèle existant.

## 13. Étape 12

Le tableau de bord pourra réutiliser les agrégats serveur disponibles. Les indicateurs de gravité et de délai de résolution doivent rester absents tant que le modèle ne contient pas les données correspondantes.
