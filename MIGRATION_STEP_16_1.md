# Étape 16.1 — Parité des retards et statistiques kilométriques

## Diagnostic et implémentations historiques

Le rapport 16 et les rapports 15.1 à 15.4 documentent les parcours de référence, les corrections P1/P2 et la réserve de retrait de Thymeleaf. Deux contrats historiques étaient disponibles mais leurs résultats n’étaient pas entièrement exposés dans Angular.

- `DashboardController` alimente `dashboard.html` par `CommandeServiceImpl.listerEnRetard()`. La vue historique présente les commandes concernées et les liens vers les fiches. Angular utilisait le nombre `DashboardPulse.delayed` sans navigation ni filtre dédié.
- `StatistiquesWebController` alimente `statistiques.html` par `StatistiquesService.calculer`. Angular utilisait le contrat d’analyse avancée et ses dates métier. Le contrat historique existant `GET /api/statistics/deliveries` fournissait les agrégats nécessaires aux trois indicateurs manquants.

## Retards, filtre, liste et navigation

Le tableau de bord propose « Voir les commandes en retard ». Il ouvre la liste existante avec `?delayed=true`. Ce filtre se combine aux filtres existants et participe au contexte des liens, du tri et de la pagination. La fiche et son lien de retour reprennent ce contexte, y compris après actualisation. Le tableau conserve la référence, le client, la destination, le livreur et le statut, affiche l’heure prévue et ajoute un badge de retard sur le périmètre filtré. Les états de chargement, erreur, nouvelle tentative et résultat vide réutilisent ceux de la liste.

`GET /api/orders` accepte le paramètre facultatif `delayed=true`. Il fallait l’ajouter car le contrat historique `GET /api/orders/delayed` retourne la liste entière sans pagination ni recherche combinée. Les anciens clients gardent leur contrat. `OrderQueryService` applique les critères avant pagination et comptage, avec un même seuil pour les deux requêtes SQL. Le compteur et la liste historique restent sur leurs contrats existants.

Définition de retard : `CREEE`, `ASSIGNEE`, `PRISE_EN_CHARGE` ou `EN_TRANSIT`, avec `datePrevue` strictement antérieure à `LocalDateTime.now()` côté serveur. Le seuil est exprimé dans le fuseau civil par défaut de la JVM, sans conversion par le navigateur. Les commandes livrées, annulées, échouées ou retournées sont exclues. Le compteur et le total **sans filtre supplémentaire** désignent la même population pour un même instant et un état stable. Des transitions ou le dépassement du seuil entre les deux lectures peuvent faire varier le total.

L’inspection a révélé un écart préexistant hors de ce parcours. Le badge du détail repose sur un booléen de DTO qui exclut uniquement LIVREE et ANNULEE. Il peut donc marquer un échec ou un retour passé comme en retard. Le nouveau filtre s’appuie sur la population historique du dashboard et ne modifie pas ce contrat de fiche.

## Statistiques et arrondis

Les trois cartes réutilisent la grille KPI du module Statistiques et les bornes `from` / `to` calculées par son endpoint pour la période sélectionnée. La requête historique reprend ces bornes sous `debut` / `fin`, avec la zone et le livreur éventuels. Les lectures obsolètes sont désabonnées lors d’un changement de sélection. Les autres KPI, la comparaison, les séries et le CSV avancé restent sur leurs contrats actuels.

Le service historique sélectionne sur la **date de création**, de 00:00:00 au premier jour à 23:59:59 au dernier jour inclus. Il agrège uniquement les commandes dont le statut courant est `LIVREE`. Les autres KPI d’Angular peuvent utiliser la date effective de livraison. Le libellé des nouvelles cartes précise cette différence.

| Indicateur | Formule et affichage |
| --- | --- |
| Distance totale | Somme des distances des commandes livrées, arrondie à deux décimales par le serveur, puis affichée au km entier comme dans la carte historique. |
| Distance moyenne | Distance totale agrégée / nombre de commandes livrées. Affichage à une décimale. |
| Revenu par kilomètre | Somme des prix des commandes livrées, arrondie à deux décimales par le serveur, divisée par la distance totale agrégée. Affichage en Ar/km entier. La somme représente la valeur enregistrée des commandes, sans présumer un encaissement. |

Le format d’affichage suit l’arrondi au pair du `DecimalFormat` historique. Le cas d’une population vide ou d’un dénominateur nul produit le zéro historique. Une distance individuelle à zéro reste comptée dans le nombre de livraisons. La colonne de distance est non nullable et le formulaire exige une distance positive. Une valeur agrégée indisponible ou non finie est affichée par un tiret. Les cartes ne chargent aucune liste de commandes à des fins de calcul.

## Permissions et contrôle de parité

| Scénario | Rôle et période | Historique | Angular et verdict |
| --- | --- | --- | --- |
| Jeu de statuts synthétiques autour d’un seuil fixe, dont une date égale au seuil | ADMIN, MANAGER, OPERATOR. Seuil serveur courant pour les appels HTTP | Quatre commandes avant le seuil fixe. Cinq au moment des requêtes, avec la commande qui avait exactement le seuil fixe | Même total paginé et même compteur. Trois pages à deux lignes maximum. OK |
| Commandes retournées ou non arrivées à échéance | ADMIN, MANAGER, OPERATOR | Exclues de la population | Exclues, filtre explicite retournée vide. OK |
| 12,5 km + 0 km + 8 km et 300 Ar, livraisons effectives trois jours plus tard | ADMIN, MANAGER. Jour de création uniquement | 20,5 km agrégés, affichage 20 km, 6,8 km et 15 Ar/km. La commande retournée n’est pas comptée | Mêmes valeurs, API vérifiée à ces bornes et rendu couvert par les tests Angular. OK |
| Même jeu, période limitée à la date effective | ADMIN, MANAGER | 0 km, 0,0 km, 0 Ar/km en sélection par création | Même agrégat historique. Les autres séries Angular gardent leur définition propre. OK |
| Accès direct aux deux familles REST | USER pour les retards, OPERATOR et USER pour les agrégats financiers | Accès refusé selon la matrice existante | HTTP 403. OPERATOR conserve les retards avec montant neutralisé. OK |

## Fichiers de l’étape

Backend : `CommandeRestController.java` et `OrderQueryService.java`. Contrats historiques et configuration de sécurité conservés.

Angular : `api.models.ts`, `order-view.ts`, `orders-list.ts`, `orders-list.html`, `dashboard-page.html`, `analytics-api.ts`, `analytics-data.ts`, `analytics-page.ts` et `analytics-page.html`. Tests : `SessionSecurityTests.java`, `order-view.spec.ts`, `historical-distance.spec.ts`, `dashboard.browser.mjs` et `analytics.browser.mjs`. Les modifications locales documentaires de l’étape 16 sont préservées.

## Validation reproductible et modes locaux

- TypeScript, Vitest et compilation Angular de production avec `--base-href /app/` réussis. La suite Angular passe de 71 à **74 tests**. Le bundle initial brut est de 343,19 kB, comme à l’étape 16. Les cartes kilométriques et le lien ont été ajoutés sans dépendance.
- `AssignmentConcurrencyTests` sur un conteneur isolé MySQL 8.4 et le catalogue `livraison_test` a réussi **9/9**. Le test confirme le catalogue et les privilèges du compte avant initialisation. Le jeu de démonstration PETIT a été généré séparément dans `livraison_demo` pour les essais navigateur.
- Packaging Spring Boot via Maven Wrapper Java 21, `-Pangular package` sur une copie temporaire, réussi. Chromium a exercé chaque rôle sur le JAR avec UI intégrée et sur le serveur de développement Angular avec proxy vers Spring Boot. Les ports éphémères de test étaient 4291 et 4292. Pour ADMIN et MANAGER, les trois cartes concordent avec les agrégats JSON du périmètre. Les rôles autorisés ont aussi passé les contrôles liste filtrée, total et détail avec retour. Un test supplémentaire a retenu une réponse de période ancienne, changé de filtre puis libéré la réponse pour vérifier que l’affichage courant restait intact. Le lien direct d’un filtre sans correspondance a affiché l’état vide.
- Commandes utilisées : `npm run typecheck`, `npm test`, `npm run build -- --configuration production --base-href /app/`, `npm start -- --port 4292 --proxy-config /tmp/161-proxy.json`, `mvn -o -B -Pangular verify` avec les suites Chromium activées, `LIVRAISON_TEST_MYSQL=1 mvn -o -B -Dtest=AssignmentConcurrencyTests surefire:test` et `java -jar … --server.port=4291 --spring.profiles.active=demo,angular-ui`.

Captures Chromium avec les données synthétiques du profil PETIT : [indicateurs kilométriques sur desktop](docs/parite-angular/kilometres-1440.png), [retards sur mobile](docs/parite-angular/retards-390.png).

## Conditions de retrait et limites

Conserver Thymeleaf jusqu’à autorisation expresse. Le retrait devra préserver les routes GET utiles sous forme de redirections autorisées, les contrôles CSRF et le quota de connexion API, les erreurs REST et les agrégats servant aux nouvelles cartes. Rejouer la recette sur le JAR après le retrait et vérifier que seules les dépendances propres au rendu historique disparaissent. L’écart préexistant du badge de détail doit être traité séparément avant d’en faire une source de vérité du retard.

L’agrégat historique matérialise encore les commandes côté serveur dans son implémentation actuelle. L’intégration ne change pas ce service ni sa sémantique. Les chiffres de charge antérieurs ne valident pas le nouvel usage à 20 000 commandes. Aucun schéma, tarif, score, droit, compte réel ou donnée de `livraison_db` modifié.

## Résultat final et verdicts

La passe finale Maven `verify` réussit avec **42 tests, zéro échec, zéro ignoré**, contre 40 à l’étape 16. Les suites Chromium ont rejoué le parcours de retard depuis le dashboard au clavier, la pagination, l’erreur réseau et la reprise, le retour après actualisation, les filtres temporels des statistiques et la récupération d’une erreur kilométrique. Les tests existants de permissions, P1, P2, attribution, tarification, session et démonstration passent dans la suite. Les conteneurs et serveurs de recette ont été arrêtés.

**Retrait de Thymeleaf — GO CONDITIONNEL.** Les deux écarts de l’étape 16 sont corrigés. Le retrait peut être préparé après autorisation, avec une recette finale des redirections et du JAR. Le badge historique du détail et sa définition de retard divergente restent à arbitrer séparément.

**Mise en production — NO-GO.** La rotation des anciens identifiants, l’audit complet des dépendances et les essais de charge mixte et de panne restent ouverts. Aucun retrait de Thymeleaf, aucun commit, aucun push et aucun déploiement.
