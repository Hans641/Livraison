# Étape 10 — Gestion des clients

## 1. Résumé

Le répertoire Clients et les fiches individuelles utilisent les données Spring Boot. ADMIN et MANAGER peuvent créer, modifier et supprimer un client lorsqu’aucune commande ne lui est liée. La fiche permet de créer une commande avec un client présélectionné. Le travail part de `7badc54` sur `Hans641/Livraison`, après consultation de l’audit et des rapports des étapes 2 à 9.

## 2. Architecture et réutilisation

`features/clients` contient trois pages standalone chargées à la demande pour la liste, la fiche et le formulaire commun. `ClientsApi` centralise les échanges, y compris ceux du sélecteur partagé avec Commandes. DataTable, Pagination, StatCard, FilterBar, FormField, DropdownMenu et ConfirmDialog proviennent du Design System. L’éditeur utilise des contrôles réactifs typés et une protection des saisies en cours via CanDeactivate. Le rendu reprend les surfaces, bordures, espacements et accents NexRoute.

## 3. Endpoints

| Méthode et chemin | Usage |
| --- | --- |
| `POST /api/clients/search?page&size&sort` | Lecture paginée. Corps contenant la recherche et les filtres. Tri par nom ou identifiant avec identifiant comme départage. |
| `GET /api/clients/summary` | Quatre agrégats globaux. |
| `GET /api/clients/{id}` | Identité et coordonnées du client. |
| `GET /api/clients/{id}/metrics` | Comptes par statut, dernière création datée, somme des montants réservée à la gestion. |
| `GET /api/clients/{id}/orders` | Historique paginé, statut et bornes inclusives sur la date de création, tri par numéro, date ou statut. |
| `POST /api/clients`, `PUT /api/clients/{id}`, `DELETE /api/clients/{id}` | Écritures existantes. Le serveur renvoie 409 si la suppression compromet une association. |
| `GET /api/clients` | Lecture REST historique conservée. Les parcours Angular de recherche utilisent le POST protégé par CSRF. |
| `POST /api/orders` | Création de commande via le formulaire et le contrat existants. |

Les routes SPA sont `/clients`, `/clients/nouveau`, `/clients/:id` et `/clients/:id/modifier`.

## 4. Données, formulaires et doublons

Les champs disponibles sont le nom complet et le téléphone obligatoires, l’adresse électronique et l’adresse principale facultatives. L’e-mail est validé s’il est présent. La limite de 255 caractères en base est reflétée par les DTO et les contrôles. Le téléphone accepte le format fourni par le client. Les formulaires n’effacent pas la saisie en cas d’erreur récupérable et bloquent les soumissions répétées.

Le modèle et le service existants ne définissent aucune unicité du nom, du téléphone ou de l’adresse électronique. L’identifiant est attribué par la base. Un conflit renvoyé par le serveur est affiché. Il n’existe aucune fusion automatique, aucun statut administratif et aucune création de compte utilisateur liée au formulaire.

## 5. Recherche et confidentialité

La recherche globale couvre le nom, le téléphone et l’e-mail. Elle est temporisée de 350 ms et annule les requêtes devenues obsolètes. Les filtres avec ou sans commande et avec ou sans e-mail se combinent. La liste propose 10, 20 ou 50 résultats par page. Les termes sont transmis dans le corps JSON et conservés dans la mémoire du composant. Ils ne figurent ni dans les URL Angular, ni dans les paramètres GET du parcours Angular, ni dans le stockage local.

Les réponses de liste enrichissent la page d’effectifs et de dates réelles avec une requête groupée. Le tableau ne déclenche pas de requête par ligne. Le nombre de commandes et la date de dernière commande correspondent aux commandes liées au client courant.

## 6. Statistiques globales et individuelles

- **Total clients** — nombre de lignes de la table Clients.
- **Clients avec commandes** — nombre d’identifiants client distincts associés à une commande.
- **Ont commandé sous 30 jours** — clients distincts ayant une commande créée au cours des 30 derniers jours glissants, selon l’heure serveur.
- **Commandes associées** — nombre de commandes. La relation client est obligatoire.
- **Fiche** — total par addition des comptes de statut. Livrées correspond à LIVREE, annulées à ANNULEE, et en cours à ASSIGNEE, PRISE_EN_CHARGE ou EN_TRANSIT. La dernière commande utilise le maximum de la date de création stockée.
- **Montant cumulé des commandes** — somme des prix renseignés, tous statuts confondus. Cette donnée ne représente pas un encaissement. La valeur est indisponible en l’absence de prix renseigné. Elle est réservée à ADMIN et MANAGER.
- **Graphique** — répartition cumulée des commandes liées par statut, avec valeurs textuelles. Aucune série temporelle fictive.

## 7. Historique et création de commande

L’historique affiche la référence, la date de création, la destination, le livreur, le statut et les montants autorisés. Les références ouvrent le détail existant. Le filtre de période s’appuie sur les seules dates de création renseignées. Les coordonnées modifiées ne changent pas les adresses de livraison déjà enregistrées.

Le bouton Nouvelle commande envoie uniquement l’identifiant du client au formulaire existant. Angular relit la fiche côté serveur avant de sélectionner le client. Si elle est indisponible, le sélecteur reste accessible. Le serveur vérifie de nouveau l’existence du client lors de la création. Les statistiques et l’historique sont relus à l’ouverture de la fiche suivante.

## 8. Permissions et intégrité

ADMIN, MANAGER et OPERATOR peuvent consulter les clients et l’historique. ADMIN et MANAGER disposent des écritures et des montants. USER est exclu. Les nouvelles routes appliquent le périmètre REST des lectures Clients. Les mutations et la recherche POST utilisent la session et CSRF. Les coordonnées restent dans les réponses limitées à ce périmètre. Il n’existe pas d’export dans le module historique de gestion Clients. Aucun export ni service de géocodage n’a été ajouté.

La suppression est explicite et reste interdite à un client lié à une commande. Aucune cascade de suppression n’a été ajoutée. Le modèle ne possède ni date d’inscription, ni historique complet des modifications de coordonnées, ni verrouillage optimiste.

## 9. Fichiers et commandes

- Angular — pages `features/clients`, routes, modèles, service API, présélection du client, sélecteur partagé et tests de navigateur.
- Spring — contrôleur REST Clients, fallback SPA, autorisations, DTO, service Clients, agrégations dans CommandeRepository, recherche paginée d’historique et tests.
- Aucun changement de schéma, de tarification ou d’algorithme d’attribution.

```sh
(cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/)
/workspace/.livraison-cloud/mvn -version
/workspace/.livraison-cloud/mvn -o -Dtest=SessionSecurityTests test
UI_CLIENTS_SCREENSHOTS_DIR="$PWD/docs/clients" LIVRAISON_ORDERS_BROWSER_TEST=1 \
  LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 \
  /workspace/.livraison-cloud/mvn -o -Pangular test
git diff --check
```

## 10. Vérifications

La compilation TypeScript stricte et le build Angular de production ont réussi. Maven 3.9.16 a compilé avec Java 21.0.13.1. Les suites finales comptent 60 tests Vitest et 19 tests Maven réussis.

Chromium a vérifié la création, la validation au premier champ, la recherche hors URL, les filtres, la modification, la présélection dans Commandes, le retour dans l’historique, le refus de suppression et la restriction OPERATOR. La liste a été vérifiée aux six largeurs de 390 à 1920 px. Axe n’a signalé aucune violation sur la liste inspectée. Les parcours Commandes, Suivi, Livreurs et Authentification ont également réussi.

Les tests Spring utilisent H2 en mémoire et couvrent la recherche privée, CSRF, les rôles, les agrégations, les montants, la suppression et la conservation de l’adresse d’une ancienne commande. Aucune donnée MySQL réelle n’a été modifiée.

## 11. Captures

Les captures utilisent uniquement des coordonnées et commandes de test.

- [Répertoire et compteurs](docs/clients/01-clients.png), [tablette](docs/clients/02-tablette.png), [mobile](docs/clients/03-mobile.png)
- [Création](docs/clients/04-creation.png), [recherche et filtres](docs/clients/05-filtres.png), [modification](docs/clients/06-modification.png)
- [Fiche et coordonnées](docs/clients/07-coordonnees.png), [présélection dans Commandes](docs/clients/08-client-preselectionne.png), [activité et historique](docs/clients/09-activite-historique.png)

## 12. Suite proposée

À l’étape 11, réutiliser les informations et filtres d’incident existants et appliquer la même séparation entre droits de lecture et de résolution.
