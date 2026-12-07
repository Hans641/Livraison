# Étape 7 — Création et modification des commandes

## 1. Résumé

Depuis la liste Commandes, un gestionnaire peut ouvrir le formulaire de création. Le menu d’une commande au statut « Créée » donne accès au même formulaire prérempli. Le formulaire charge et enregistre les données via Spring Boot, calcule un aperçu des frais sur le serveur et revient au détail après confirmation.

Le travail part de `3094e32` sur `Hans641/Livraison`, après consultation de l’audit et des rapports des étapes 2 à 6.

## 2. Architecture des formulaires

`OrderEditorPage` charge paresseusement la page pour les deux routes, récupère la commande existante et relie le formulaire au routeur. `OrderEditor` contient le formulaire réactif typé et la soumission. `ClientSelector` isole la recherche et `OrderRecap` présente le récapitulatif. `order-form-model.ts` centralise les validations, les valeurs initiales et la conversion vers les DTO. Le layout, le fil d’Ariane, les composants de formulaire, les boutons, les alertes et le dialogue de confirmation proviennent du Design System existant.

## 3. Champs implémentés

| Groupe | Champs | Règles |
| --- | --- | --- |
| Client | Identifiant du client existant | Obligatoire à la création, affiché en lecture seule à la modification. |
| Livraison | Adresses d’enlèvement et de livraison, zone, distance en km, date et heure prévues, priorité | Tous obligatoires. Date locale transmise comme `LocalDateTime`. Priorité normale initialisée à la création, comme dans l’interface historique. |
| Colis | Poids en kg, volume en m³ | Valeurs strictement positives. |

Le numéro, le statut, le prix et l’attribution sont déterminés par le serveur. Les DTO ne prennent pas en charge la quantité, les dimensions séparées, la nature du colis ou des instructions libres.

## 4. Endpoints

| Méthode et chemin | Rôle |
| --- | --- |
| `GET /api/clients?recherche=…&page=…&size=5` | Recherche par nom ou téléphone auprès de l’API de clients, avec tri stable par nom et identifiant. |
| `GET /api/orders/{id}` | Préremplissage et vérification du statut courant. |
| `POST /api/orders/estimate` | Estimation non persistée. Reçoit distance, poids, volume et priorité. Répond avec `estimation`. |
| `POST /api/orders` | Création de la commande. Statut HTTP 201. |
| `PUT /api/orders/{id}` | Enregistrement des champs modifiables. Statut HTTP 200. |

Les appels Angular utilisent des URL relatives. Les POST et le PUT exigent la protection CSRF existante.

## 5. DTO et modèles TypeScript

`CreateOrderRequest` ajoute `clientId` à `UpdateOrderRequest`. Le formulaire utilise un modèle local dont les champs numériques non renseignés valent `null`. La conversion en DTO se fait après validation. `OrderEstimateRequest` reprend les quatre propriétés nécessaires au calcul. `Order` reste le modèle de lecture.

## 6. Gestion des clients

La recherche est temporisée de 350 ms, chargée par pages de cinq puis annulée si une saisie plus récente la remplace. Les résultats sont des boutons utilisables au clavier. Le formulaire affiche le nom du client choisi et son adresse par défaut si elle est disponible. Le choix est réversible à la création. Les recherches ne sont pas enregistrées dans l’URL Angular ni dans le stockage local.

## 7. Tarification

L’aperçu utilise `PrixCalculator.calculer`, également appelé par les workflows existants de création et de modification. Le calcul, les coefficients et l’arrondi sont inchangés. Le récapitulatif sépare le montant enregistré de l’estimation, qui suit les quatre valeurs tarifaires. Une estimation indisponible peut être relancée et ne conditionne pas l’enregistrement. Le backend recalcule le montant définitif à chaque enregistrement.

## 8. Création

Le formulaire annule les lectures devenues obsolètes, valide les champs puis envoie un POST unique. Après succès, il affiche une notification et ouvre le détail nouvellement créé. Spring crée la commande au statut `CREEE` avec son numéro et sans attribution automatique.

## 9. Modification

Le détail et le menu de ligne transmettent la commande au formulaire. Le chargement est refait par identifiant. L’éditeur est disponible uniquement au statut `CREEE`, conformément à `CommandeServiceImpl`. Le client reste inchangé. L’enregistrement n’est possible qu’après une modification et le retour au détail conserve le contexte de liste. La date exacte stockée est conservée si la minute affichée n’a pas été modifiée.

Les modifications restent en mémoire. Le guard de sortie ouvre un dialogue interne et le navigateur peut signaler un rafraîchissement ou une fermeture avec des changements en cours. Le dialogue est levé après confirmation serveur. Une expiration de session peut rediriger vers la connexion.

## 10. Validations et erreurs

Les champs texte obligatoires rejettent les espaces seuls et respectent la limite de 255 caractères des colonnes. Le poids, le volume et la distance exigent des nombres finis strictement positifs. La date est vérifiée au format local sans conversion de fuseau. Les erreurs sont affichées après interaction ou soumission et la première erreur reçoit le focus. Les détails Bean Validation au format `champ : message` sont associés aux champs. Les erreurs 400, 403, 404, 409, 422 et serveur restent visibles sans effacer la saisie. Le code 401 suit le mécanisme de session de l’étape 5. Les mutations ne sont jamais rejouées automatiquement.

## 11. Permissions

Création, modification et estimation restent accessibles à ADMIN et MANAGER. OPERATOR conserve la consultation existante des commandes et clients, sans accès à ces formulaires ni à l’estimation. USER conserve les restrictions de l’étape 5. Les routes utilisent les guards existants et Spring contrôle séparément les requêtes.

## 12. Modifications backend

Ajout de l’endpoint d’estimation et de son DTO, avec accès limité aux rôles de gestion. La validation des adresses et de la zone reflète les longueurs des colonnes. Les corps JSON illisibles ou contenant une date impossible à désérialiser reçoivent un 400. Les services métier, la tarification, l’attribution et le schéma MySQL sont inchangés.

## 13. Fichiers

- **Créés** — `order-editor-page.ts`, `order-editor.ts/html/css`, `client-selector.ts`, `order-recap.ts`, `order-form-model.ts` et son test, `order-editor.browser.mjs`, `OrderEstimateRequest.java` et le présent rapport.
- **Modifiés côté Angular** — routes, modèles API, service OrdersApi, menu d’actions, pages de liste et de détail.
- **Modifiés côté Spring** — `CommandeRestController`, `SecurityConfig`, DTO de création et modification, `GlobalExceptionHandler` et suites de tests REST et navigateur.

## 14. Commandes

```sh
(cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/)
/workspace/.livraison-cloud/mvn -version
/workspace/.livraison-cloud/mvn -o test
LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 \
  UI_FORM_SCREENSHOTS_DIR="$PWD/docs/formulaires-commandes" \
  /workspace/.livraison-cloud/mvn -o -Pangular test
git diff --check
```

## 15. Compilations

Compilation TypeScript stricte et build Angular de production réussis. Maven 3.9.16 utilise Java 21.0.13.1 et la compilation Java aboutit avec `release 21`.

## 16. Tests

- 53 tests Vitest, incluant les contrôles obligatoires, les valeurs positives, la date, l’immuabilité du client et la préparation des DTO.
- 12 tests Java dans la suite ordinaire, dont 10 scénarios MockMvc. Les tests couvrent notamment la création, l’égalité avec l’estimation, la modification, la validation, CSRF et les interdictions liées au rôle et au statut.
- Les parcours Chromium Commandes, Formulaires et Authentification utilisent Spring Boot sur la boucle locale. Le formulaire vérifie la recherche et la sélection clavier, le focus à la première erreur, la conservation de la saisie, le prix, la protection contre la double soumission, la création, la modification et le refus de la route pour OPERATOR.
- Six largeurs vérifiées de 390 à 1920 px. Aucune violation axe sur l’état rempli testé. Aucun échec JavaScript bloquant dans le scénario de formulaire.
- Les tests Spring isolent la base H2 en mémoire. Ils ne contactent pas MySQL.

## 17. Captures

Les captures sont produites à partir des clients et commandes réservés aux tests. Sur desktop, les panneaux blancs, les bordures fines et l’action orange reprennent les tokens NexRoute. Sur mobile, les champs s’empilent avec le récapitulatif sous le formulaire.

- [Création sur desktop](docs/formulaires-commandes/01-creation-desktop.png), [validation](docs/formulaires-commandes/02-validation.png), [choix du client](docs/formulaires-commandes/03-selection-client.png)
- [Formulaire rempli et estimation](docs/formulaires-commandes/04-formulaire-et-recapitulatif.png), [tablette](docs/formulaires-commandes/05-creation-tablette.png), [mobile](docs/formulaires-commandes/06-creation-mobile.png)
- [Confirmation d’abandon](docs/formulaires-commandes/07-confirmation-abandon.png), [modification](docs/formulaires-commandes/08-modification.png)

## 18. Limitations

L’entité et le contrat ne possèdent ni version optimiste ni ETag. Deux gestionnaires qui éditent simultanément une commande encore au statut « Créée » peuvent s’écraser mutuellement. Les conflits signalés par le serveur restent visibles et n’entraînent pas de nouvelle soumission. La disponibilité d’une confirmation au rafraîchissement dépend des règles du navigateur. La vérification utilise Chromium et H2. Une validation multi-navigateurs et sur MySQL reste à faire.

## 19. Suite proposée

À l’étape 8, réutiliser le statut et les permissions existantes pour les actions de suivi et d’attribution. Conserver le contexte de liste et les protections contre les modifications concurrentes de statut.
