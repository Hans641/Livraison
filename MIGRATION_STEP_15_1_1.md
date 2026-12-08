# Étape 15.1.1 — Écarts d’attribution et d’annulation

## Décision et causes

- **P1 / F01 — Attribution.** La recherche des candidats manuels excluait déjà un livreur si une commande active lui était affectée à la même date et heure prévues. La sélection automatique chargeait uniquement les livreurs disponibles dont la capacité était suffisante, puis calculait le score. Le candidat manuellement inéligible pouvait donc gagner le classement automatique.
- **P2 / F02 — Annulation.** Le service et le formulaire Thymeleaf historiques autorisaient l’annulation depuis `RETOURNEE`. Le menu Angular omettait cet état. L’utilisateur a confirmé la règle historique. Angular propose désormais l’action aux rôles ADMIN, MANAGER et OPERATOR, via la politique partagée. Le contrat REST, Thymeleaf et les autorisations serveur restent identiques.

## Correction P1

Le prédicat JPQL de conflit est partagé par la liste de candidats manuels et la sélection automatique sous verrou. La validation manuelle après verrou du livreur vérifie l’existence de la même combinaison livreur, état actif et date prévue, sans charger ses commandes. Un conflit correspond à la **même date et heure prévues** avec une commande `ASSIGNEE`, `PRISE_EN_CHARGE` ou `EN_TRANSIT`. Une mission à un autre horaire peut contribuer à la charge prise en compte dans le score.

| Cas | Avant | Après |
| --- | --- | --- |
| Livreur disponible, capacité suffisante et créneau libre | Éligible dans les deux modes | Éligible dans les deux modes |
| Livreur disponible avec mission active au même horaire | Rejeté en manuel, admissible en automatique | Hors de la liste manuelle et du classement automatique, validation manuelle en 422 |
| Candidats éligibles multiples | Classement par score avec charge active | Même calcul sur la population éligible |
| Aucun candidat après application des règles | 422 si absence de candidat selon l’ancien filtre | 422 également lorsque le conflit horaire élimine le dernier candidat |
| Nouvelle tentative sur une commande déjà affectée | Réaffectation refusée | Toujours refusée en 400, affectation conservée |
| Livraison et libération du livreur | Réévaluation de la charge active après transition | Même chaîne et mêmes règles |

Les coefficients, le calcul de classement, la formule tarifaire, les autorisations, l’ordre des verrous, les transactions et le schéma MySQL sont conservés. Les endpoints et leurs DTO restent identiques.

## Correction P2

La liste Commandes utilise le menu contextuel et le détail utilise le menu d’en-tête du même composant `OrderActions`. Le statut `RETOURNEE` rejoint la liste existante pour Annuler. L’action garde la confirmation, le `POST /api/orders/{id}/cancel`, les notifications et l’actualisation de l’écran. Le scénario navigateur vérifie le renoncement dans la boîte, un succès depuis chaque écran et un conflit 409 injecté qui conserve le statut et permet une nouvelle tentative.

Avant, l’API et Thymeleaf permettaient cette annulation. Après, les deux points d’entrée Angular la proposent aussi. Les autres statuts et droits restent identiques. Les historiques d’association gardent la commande, son livreur et ses jalons existants. Les agrégats par **statut courant** reclassent la commande de retournée à annulée, conformément au contrat historique. Cela ne fournit pas un décompte des événements de retour antérieurs. La mission active distincte du même livreur conserve son statut et le livreur reste en livraison. Le tarif enregistré est conservé.

## Matrice des transitions en vigueur

Cette matrice décrit le contrat en place après les corrections P1 et P2. Les permissions ne changent pas. Les rôles ADMIN, MANAGER et OPERATOR exécutent les actions opérationnelles. Déclarer l’échec et retourner relèvent d’ADMIN et MANAGER. USER ne dispose d’aucune mutation de commande.

| Statut de départ | Transition nominale | Annulation REST et service historique | Bouton Annuler Angular / Thymeleaf |
| --- | --- | --- | --- |
| CREEE | ASSIGNEE | ANNULEE | Oui / Oui |
| ASSIGNEE | PRISE_EN_CHARGE | ANNULEE | Oui / Oui |
| PRISE_EN_CHARGE | EN_TRANSIT | ANNULEE | Oui / Oui |
| EN_TRANSIT | LIVREE ou ECHEC_LIVRAISON | ANNULEE | Oui / Oui |
| ECHEC_LIVRAISON | RETOURNEE | ANNULEE | Oui / Oui |
| LIVREE | Aucune | Refus métier 422 | Non / Non |
| RETOURNEE | Aucune hors annulation historique | ANNULEE | Oui / Oui |
| ANNULEE | Aucune progression | Nouvel appel permis, statut ANNULEE | Non / Non |

La matrice est établie à partir des conditions de transition existantes. Les nouveaux scénarios ciblent `RETOURNEE`, les droits et la conservation de l’état des statuts voisins livré et annulé dans le menu.

## Fichiers et non-régression

- `LivreurRepository.java` et `CommandeRepository.java` · filtre commun par horaire et vérification d’existence manuelle.
- `CommandeServiceImpl.java` · passage du créneau et des états actifs à la requête qui précède le classement.
- `SessionSecurityTests.java` · capacités et disponibilités exclues, conflit exact, autre créneau admis, classement entre deux candidats éligibles, refus de réaffectation et conservation des états lorsque le conflit élimine le dernier candidat.
- `AssignmentConcurrencyTests.java` · collision entre demande automatique et manuelle sur deux commandes et un seul livreur capable. Les deux scénarios concurrents existants restent exécutés.
- `order-action-policy.ts` et `order-action-policy.spec.ts` · mise en parité et assertions des quatre rôles.
- `SessionSecurityTests.java` · contrat direct d’annulation, refus anonyme, USER et sans CSRF, historique client, jalons, prix, agrégats livreur et affectation active distincte.
- `OrdersBrowserE2eTests.java` et `returned-orders.browser.mjs` · fixtures H2 et parcours liste/détail avec conflit simulé.
- `MIGRATION_STEP_15_1_1.md` · présent rapport.

## Validation et réserves

Les tests écrivent exclusivement dans les bases H2 en mémoire des suites. Aucun essai concurrent MySQL n’a eu lieu. Les garanties de verrouillage, d’isolation et de coût SQL sur MySQL restent à confirmer séparément dans un environnement autorisé. Aucun compte existant n’a été modifié et aucun déploiement ou push n’a été effectué.

| Contrôle | Référence 15.1 | Étape 15.1.1 |
| --- | --- | --- |
| TypeScript et build de production | Réussis | Réussis |
| Tests Angular | 68 réussis | 70 réussis |
| Chromium | Suites réussies | Suites Maven réussies. Catalogue et layout autonomes réussis. |
| Tests Maven | 26 réussis | 29 réussis, zéro échec, zéro ignoré |

Commandes de validation :

- `cd frontend && npm run typecheck && npm test && npm run build -- --configuration production --base-href /app/`
- `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test`
- Depuis `frontend`, `UI_BASE_URL=http://127.0.0.1:4264 CHROMIUM_NO_SANDBOX=1 npm run test:layout` et la même commande avec `test:ui`. Un serveur Angular local était déjà à l’écoute, utilisé pour les deux suites.

**Verdict final : GO pour l’étape 15.2, perfectionnement UI/UX local.** P1 et P2 sont vérifiés sur H2 et les parcours Chromium concernés passent. La concurrence MySQL reste à vérifier à l’étape 15.4, conformément à l’arbitrage. Les travaux s’arrêtent ici en attente de validation.
